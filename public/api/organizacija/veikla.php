<?php
// POST /api/organizacija/veikla.php – organizacija tvarko savo veiklą. Užklausa:
//   { action: 'create', draft: true|false, ...formos laukai }      nauja veikla
//   { action: 'update', id: 5, publish: true|false, ...laukai }    pakeisti (juodraštį kartu ir paskelbti)
//   { action: 'publish' | 'cancel' | 'restore' | 'delete', id: 5 } kiti veiksmai
// Atsakymas: { ok: true, activity: {...} } arba { ok: false, errors: { laukas: 'i18n raktas' } }.
// Kurti gali ir dar nepatvirtinta organizacija, bet viešai veiklos rodomos tik patvirtinus.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';
require __DIR__ . '/../_lib/mail_events.php';

const ACTIVITY_ACTIONS = ['create', 'update', 'publish', 'cancel', 'restore', 'delete'];

require_method('POST');
require_csrf();

try {
    $user = require_role('organization');
    require_activities_table();
    $organizationId = organization_id_for($user);
    if ($organizationId === null) {
        json_response(['ok' => false, 'error' => 'role'], 403);
    }

    $input = read_json_body();
    $action = $input['action'] ?? '';
    if (!in_array($action, ACTIVITY_ACTIONS, true)) {
        json_response(['ok' => false], 422);
    }

    if ($action === 'create') {
        $id = create_activity($organizationId, $input);
    } else {
        $id = $input['id'] ?? null;
        $before = is_int($id) ? find_org_activity($id, $organizationId) : null;
        if ($before === null) {
            json_response(['ok' => false], 404); // nėra arba ne šios organizacijos
        }
        change_activity($action, $id, $input);
        if ($action === 'update') {
            notify_activity_changed($before); // perkėlus veiklą užsirašę mokiniai gauna laišką
        }
    }

    $row = find_org_activity($id, $organizationId);
    $registered = registration_counts($organizationId)[$id] ?? 0;
    json_response([
        'ok' => true,
        'activity' => $row === null ? null : org_activity_json($row, $registered),
    ]);
} catch (Throwable $error) {
    log_error('organizacija/veikla.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Patikrina formą; jei yra klaidų – atsako 422 su jomis. Grąžina švarius laukus. */
function checked_fields(array $input): array
{
    [$errors, $fields] = validate_activity($input);
    [$placeError] = validate_activity_place($input);
    if ($placeError !== null) {
        $errors['address'] = $placeError;
    }
    if ($errors) {
        json_response(['ok' => false, 'errors' => $errors], 422);
    }
    return $fields;
}

/**
 * Išsaugo veiklos tašką žemėlapyje (jei serveryje jau paleista migracija 013).
 * Taškas jau patikrintas checked_fields; tuščias – ištrinamas (veikla bus rajono viduryje).
 */
function save_place(int $id, array $input): void
{
    if (!has_migration('013_veiklu_vieta')) {
        return;
    }
    [, $place] = validate_activity_place($input);
    db()->prepare('UPDATE activities SET lat = ?, lng = ? WHERE id = ?')
        ->execute([$place['lat'] ?? null, $place['lng'] ?? null, $id]);
}

function create_activity(int $organizationId, array $input): int
{
    $fields = checked_fields($input);
    $status = ($input['draft'] ?? false) === true ? 'draft' : 'published';
    db()->prepare(
        'INSERT INTO activities
           (organization_id, title, category, district, address, activity_date, start_time,
            spots, hours, description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([$organizationId, ...array_values($fields), $status]);
    $id = (int) db()->lastInsertId();
    save_place($id, $input);
    return $id;
}

/** Visi veiksmai su jau esama veikla. ID jau patikrintas (ši organizacija). */
function change_activity(string $action, int $id, array $input): void
{
    $pdo = db();
    if ($action === 'update') {
        $fields = checked_fields($input);
        $publish = ($input['publish'] ?? false) === true;
        // Paskelbtos veiklos atgal į juodraštį nepaverčiame: status keičiamas tik į 'published'.
        $pdo->prepare(
            "UPDATE activities SET title = ?, category = ?, district = ?, address = ?,
                    activity_date = ?, start_time = ?, spots = ?, hours = ?, description = ?,
                    status = IF(?, 'published', status)
             WHERE id = ?"
        )->execute([...array_values($fields), $publish ? 1 : 0, $id]);
        save_place($id, $input);
    } elseif ($action === 'publish') {
        $pdo->prepare("UPDATE activities SET status = 'published' WHERE id = ?")->execute([$id]);
    } elseif ($action === 'cancel') {
        $cancel = $pdo->prepare(
            "UPDATE activities SET cancelled_at = NOW() WHERE id = ? AND status = 'published' AND cancelled_at IS NULL"
        );
        $cancel->execute([$id]);
        if ($cancel->rowCount() === 1) {
            notify_activity_cancelled($id); // užsirašę mokiniai gauna laišką
        }
    } elseif ($action === 'restore') {
        $restore = $pdo->prepare(
            'UPDATE activities SET cancelled_at = NULL WHERE id = ? AND cancelled_at IS NOT NULL'
        );
        $restore->execute([$id]);
        if ($restore->rowCount() === 1) {
            notify_activity_restored($id);
        }
    } elseif ($action === 'delete') {
        // Trinti galima tik juodraštį: paskelbtą veiklą mokiniai jau galėjo matyti.
        $pdo->prepare("DELETE FROM activities WHERE id = ? AND status = 'draft'")->execute([$id]);
    }
}
