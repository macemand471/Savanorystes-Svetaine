<?php
// POST /api/mokytojas/mokyklos-veikla.php – mokytojas kuria, keičia, atšaukia ar atkuria mokyklos veiklą:
//   { action: 'create', title, date, time, hours, spots, classIds: [1, 2] }
//   { action: 'update', id: 5, title, date, time, hours, spots, classIds }
//   { action: 'cancel', id: 5 }    { action: 'restore', id: 5 }
// Mokykla ar jos patvirtintas mokytojas vietoj klasių gali siųsti schoolWide: true – tada veiklą mato visi mokyklos mokiniai (migracija 022).
// Atsakymas: { ok: true, activity: {...} } arba { ok: false, errors: { laukas: 'i18n raktas' } }.
// Mokytojas gali keisti tik savo veiklas. Skirti jas gali savo ir kitoms savo mokyklos klasėms
// (activity_class_choices faile _lib/school_activities.php).
declare(strict_types=1);

require __DIR__ . '/../_lib/school_activities.php';
require __DIR__ . '/../_lib/mail_events.php';

require_method('POST');
require_csrf();

try {
    $user = require_class_owner(); // mokytojas arba patvirtinta mokykla
    require_school_activities_table();
    $teacherId = (int) $user['id'];
    $input = read_json_body();
    $action = $input['action'] ?? '';
    $pdo = db();

    if ($action === 'create' || $action === 'update') {
        $id = null;
        $before = null; // veikla prieš pakeitimą (kuriant naują jos nėra)
        if ($action === 'update') {
            $id = $input['id'] ?? null;
            $before = is_int($id) ? find_school_activity($id, $teacherId) : null;
            if ($before === null) {
                json_response(['ok' => false], 404); // nėra arba ne šio mokytojo
            }
        }
        [$errors, $fields] = validate_school_activity($input, activity_class_ids($user), can_create_school_wide($user));
        if ($errors) {
            json_response(['ok' => false, 'errors' => $errors], 422);
        }
        $pdo->beginTransaction();
        $values = [$fields['title'], $fields['activity_date'], $fields['hours'], $fields['spots']];
        if ($id === null) {
            $pdo->prepare(
                'INSERT INTO school_activities (title, activity_date, hours, spots, teacher_id)
                 VALUES (?, ?, ?, ?, ?)'
            )->execute([...$values, $teacherId]);
            $id = (int) $pdo->lastInsertId();
        } else {
            $pdo->prepare(
                'UPDATE school_activities SET title = ?, activity_date = ?, hours = ?, spots = ?
                 WHERE id = ? AND teacher_id = ?'
            )->execute([...$values, $id, $teacherId]);
        }
        // Pradžios laikas – atskirai, nes stulpelis atsiranda tik po migracijos 020.
        if (school_activity_time_ready()) {
            $pdo->prepare('UPDATE school_activities SET start_time = ? WHERE id = ? AND teacher_id = ?')
                ->execute([$fields['start_time'], $id, $teacherId]);
        }
        // Visai mokyklai ar tik pažymėtoms klasėms – stulpelis atsiranda tik po migracijos 022.
        if (school_wide_ready()) {
            $pdo->prepare('UPDATE school_activities SET school_wide = ? WHERE id = ? AND teacher_id = ?')
                ->execute([(int) $fields['school_wide'], $id, $teacherId]);
        }
        save_activity_classes($id, $fields['classIds']);
        $pdo->commit();
        if ($before !== null) {
            notify_school_activity_changed($before); // perkėlus veiklą užsirašę mokiniai gauna laišką
        }
    } elseif ($action === 'cancel' || $action === 'restore') {
        $id = $input['id'] ?? null;
        if (!is_int($id) || find_school_activity($id, $teacherId) === null) {
            json_response(['ok' => false], 404);
        }
        $change = $pdo->prepare(
            'UPDATE school_activities SET cancelled_at = ' . ($action === 'cancel' ? 'NOW()' : 'NULL') .
            ' WHERE id = ? AND teacher_id = ? AND cancelled_at IS ' . ($action === 'cancel' ? 'NULL' : 'NOT NULL')
        );
        $change->execute([$id, $teacherId]);
        if ($change->rowCount() === 1) { // tikrai pasikeitė – užsirašę mokiniai gauna laišką
            $action === 'cancel' ? notify_school_activity_cancelled($id) : notify_school_activity_restored($id);
        }
    } else {
        json_response(['ok' => false], 422);
    }

    $activity = null;
    foreach (teacher_school_activities($user) as $item) {
        if ($item['id'] === $id) {
            $activity = $item;
        }
    }
    json_response(['ok' => true, 'activity' => $activity]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('mokytojas/mokyklos-veikla.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
