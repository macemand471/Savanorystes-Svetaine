<?php
// POST /api/mokinys/registracija.php – mokinys užsirašo į veiklą arba atsisako:
//   { action: 'register', activityId: 5 }   užsirašyti (jei dar yra laisvų vietų)
//   { action: 'cancel',   activityId: 5 }   atsisakyti (tik kol veikla dar neprasidėjo)
// Užsirašyti gali tik mokinys, kurio sutikimas jau yra (nuo 14 m. – savo, jaunesnio – tėvų).
// Atsisakyti galima ir be jo: pvz., mokytojas mokinį pašalino iš klasės, o vieta veikloje liko užimta.
// Organizacija užsirašiusius mato savo skydelyje ir po veiklos patvirtina jų valandas.
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';
require_once __DIR__ . '/../_lib/mail_queue.php';

require_method('POST');
require_csrf();

try {
    $user = require_verified_student();
    $input = read_json_body();
    $action = $input['action'] ?? '';
    if ($action !== 'cancel') {
        require_student_with_consent();
    }
    if (!has_migration('006_veiklos') || !has_migration('007_valandos')) {
        json_response(['ok' => false, 'error' => 'signup.needsMigration'], 409);
    }
    $activityId = $input['activityId'] ?? null;
    if (!is_int($activityId) || ($action !== 'register' && $action !== 'cancel')) {
        json_response(['ok' => false], 422);
    }

    $pdo = db();
    $newSignup = false; // ar mokinys ką tik užsirašė (tada siunčiame patvirtinimo laišką)
    $pdo->beginTransaction();
    // FOR UPDATE: kol tikriname vietas, kitas mokinys tos pačios veiklos neužima (eilė užrakinta).
    $activity = open_activity($pdo, $activityId);
    if ($activity === null) {
        $pdo->rollBack();
        json_response(['ok' => false, 'error' => 'signup.closed'], 404);
    }

    if ($action === 'register') {
        $taken = registered_count($pdo, $activityId);
        $already = $pdo->prepare(
            'SELECT COUNT(*) FROM activity_registrations WHERE activity_id = ? AND student_id = ?'
        );
        $already->execute([$activityId, $user['id']]);
        if ((int) $already->fetchColumn() === 0) {
            if ($taken >= (int) $activity['spots']) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'signup.full'], 409);
            }
            $pdo->prepare('INSERT INTO activity_registrations (activity_id, student_id) VALUES (?, ?)')
                ->execute([$activityId, $user['id']]);
            $newSignup = true;
        }
    } else {
        // Atsisakyti galima tik dar nepatvirtintos registracijos.
        $pdo->prepare(
            "DELETE FROM activity_registrations
             WHERE activity_id = ? AND student_id = ? AND status = 'registered'"
        )->execute([$activityId, $user['id']]);
    }

    $spotsLeft = max(0, (int) $activity['spots'] - registered_count($pdo, $activityId));
    $pdo->commit();
    if ($newSignup) {
        queue_mail((int) $user['id'], "signup:a$activityId:u{$user['id']}", 'signup', [
            'title' => $activity['title'],
            'when' => mail_when($activity['activity_date'], $activity['start_time']),
            'address' => $activity['address'],
            'organization' => $activity['organization'],
        ], '/mokinys');
    }
    json_response([
        'ok' => true,
        'registered' => $action === 'register',
        'spotsLeft' => $spotsLeft,
    ]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('mokinys/registracija.php: ' . $error->getCode()); // be mokinio duomenų
    json_response(['ok' => false], 500);
}

/**
 * Veikla, į kurią dar galima užsirašyti ar jos atsisakyti, arba null: paskelbta, neatšaukta,
 * patvirtintos organizacijos ir dar neprasidėjusi.
 */
function open_activity(PDO $pdo, int $activityId): ?array
{
    $stmt = $pdo->prepare(
        "SELECT a.id, a.spots, a.title, a.activity_date, a.start_time, a.address, o.name AS organization
         FROM activities a
         JOIN organizations o ON o.id = a.organization_id
         WHERE a.id = ? AND a.status = 'published' AND a.cancelled_at IS NULL
           AND o.approved_at IS NOT NULL
           AND TIMESTAMP(a.activity_date, a.start_time) > ?
         FOR UPDATE"
    );
    $stmt->execute([$activityId, date('Y-m-d H:i:s')]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/** Kiek mokinių jau užsirašė į veiklą. */
function registered_count(PDO $pdo, int $activityId): int
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM activity_registrations WHERE activity_id = ?');
    $stmt->execute([$activityId]);
    return (int) $stmt->fetchColumn();
}
