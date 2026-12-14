<?php
// POST /api/mokinys/mokyklos-registracija.php – mokinys užsirašo į savo klasės mokyklos veiklą arba atsisako:
//   { action: 'register' | 'cancel', activityId: 5 }
// Galima tik su sutikimu (kaip organizacijų veikloms), tik savo klasės, neatšauktai ir dar neįvykusiai veiklai.
// Po veiklos valandas patvirtina mokytojas (/api/mokytojas/mokyklos-valanda.php).
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';
require __DIR__ . '/../_lib/school_activities.php';
require __DIR__ . '/../_lib/mail_queue.php';

require_method('POST');
require_csrf();

try {
    $user = require_student_with_consent();
    if (!school_activities_ready()) {
        json_response(['ok' => false, 'error' => 'signup.needsMigration'], 409);
    }
    $input = read_json_body();
    $action = $input['action'] ?? '';
    $activityId = $input['activityId'] ?? null;
    if (!is_int($activityId) || ($action !== 'register' && $action !== 'cancel')) {
        json_response(['ok' => false], 422);
    }

    $pdo = db();
    $newSignup = false; // ar mokinys ką tik užsirašė (tada siunčiame patvirtinimo laišką)
    $pdo->beginTransaction();
    // FOR UPDATE: kol skaičiuojame vietas, kitas mokinys tos pačios veiklos neužima.
    $stmt = $pdo->prepare(
        'SELECT a.id, a.spots, a.title, a.activity_date FROM school_activities a
         JOIN school_activity_classes ac ON ac.activity_id = a.id
         JOIN students s ON s.class_id = ac.class_id
         WHERE a.id = ? AND s.user_id = ? AND a.cancelled_at IS NULL AND a.activity_date >= ?
         FOR UPDATE'
    );
    $stmt->execute([$activityId, $user['id'], date('Y-m-d')]);
    $activity = $stmt->fetch();
    if ($activity === false) {
        $pdo->rollBack();
        json_response(['ok' => false, 'error' => 'signup.closed'], 404);
    }

    $countStmt = $pdo->prepare('SELECT COUNT(*) FROM school_activity_registrations WHERE activity_id = ?');
    $count = function () use ($countStmt, $activityId): int {
        $countStmt->execute([$activityId]);
        return (int) $countStmt->fetchColumn();
    };
    if ($action === 'register') {
        $already = $pdo->prepare(
            'SELECT COUNT(*) FROM school_activity_registrations WHERE activity_id = ? AND student_id = ?'
        );
        $already->execute([$activityId, $user['id']]);
        if ((int) $already->fetchColumn() === 0) {
            if ($count() >= (int) $activity['spots']) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'signup.full'], 409);
            }
            $pdo->prepare('INSERT INTO school_activity_registrations (activity_id, student_id) VALUES (?, ?)')
                ->execute([$activityId, $user['id']]);
            $newSignup = true;
        }
    } else {
        $pdo->prepare(
            "DELETE FROM school_activity_registrations
             WHERE activity_id = ? AND student_id = ? AND status = 'registered'"
        )->execute([$activityId, $user['id']]);
    }

    $spotsLeft = max(0, (int) $activity['spots'] - $count());
    $pdo->commit();
    if ($newSignup) {
        queue_mail((int) $user['id'], "signup:s$activityId:u{$user['id']}", 'signup_school', [
            'title' => $activity['title'],
            'when' => $activity['activity_date'],
        ], '/mokinys');
    }
    json_response(['ok' => true, 'registered' => $action === 'register', 'spotsLeft' => $spotsLeft]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('mokinys/mokyklos-registracija.php: ' . $error->getCode()); // be mokinio duomenų
    json_response(['ok' => false], 500);
}
