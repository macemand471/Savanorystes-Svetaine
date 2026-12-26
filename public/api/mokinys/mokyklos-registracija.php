<?php
// POST /api/mokinys/mokyklos-registracija.php – mokinys užsirašo į savo klasės ar visos savo mokyklos veiklą arba atsisako:
//   { action: 'register' | 'cancel', activityId: 5 }
// Užsirašyti galima tik su sutikimu (kaip į organizacijų veiklas), tik į matomą (student_sees_activity_sql), neatšauktą ir dar neprasidėjusią veiklą.
// Atsisakyti galima ir be sutikimo ar klasės: pvz., mokytojas mokinį pašalino iš klasės, o vieta liko užimta.
// Atsisakyti galima tik tol, kol mokytojas dar nepatvirtino ir neatmetė valandų (kitaip – 409 signup.alreadyDecided).
// Po veiklos valandas patvirtina mokytojas (/api/mokytojas/mokyklos-valanda.php).
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';
require __DIR__ . '/../_lib/school_activities.php';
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
    if (!school_activities_ready()) {
        json_response(['ok' => false, 'error' => 'signup.needsMigration'], 409);
    }
    $activityId = $input['activityId'] ?? null;
    if (!is_int($activityId) || ($action !== 'register' && $action !== 'cancel')) {
        json_response(['ok' => false], 422);
    }

    $pdo = db();
    $newSignup = false; // ar mokinys ką tik užsirašė (tada siunčiame patvirtinimo laišką)
    $pdo->beginTransaction();
    // FOR UPDATE: kol skaičiuojame vietas, kitas mokinys tos pačios veiklos neužima.
    // Atsisakant užtenka, kad mokinys būtų užsirašęs: iš klasės pašalintas mokinys veiklos sąraše nebemato.
    $visible = $action === 'cancel'
        ? 'EXISTS (SELECT 1 FROM school_activity_registrations r WHERE r.activity_id = a.id AND r.student_id = s.user_id)'
        : student_sees_activity_sql();
    [$notStarted, $now] = school_activity_not_started_sql();
    $time = school_activity_time_column();
    $stmt = $pdo->prepare(
        "SELECT a.id, a.spots, a.title, a.activity_date, $time FROM school_activities a
         JOIN students s ON $visible
         WHERE a.id = ? AND s.user_id = ? AND a.cancelled_at IS NULL AND $notStarted
         FOR UPDATE"
    );
    $stmt->execute([$activityId, $user['id'], $now]);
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
        $delete = $pdo->prepare(
            "DELETE FROM school_activity_registrations
             WHERE activity_id = ? AND student_id = ? AND status = 'registered'"
        );
        $delete->execute([$activityId, $user['id']]);
        // Nieko neištrynėme, bet registracija yra: mokytojas jau patvirtino ar atmetė valandas.
        // Tada nesakome „Atsisakei“, o paaiškiname, kad atsisakyti nebegalima.
        $decided = $pdo->prepare(
            "SELECT COUNT(*) FROM school_activity_registrations
             WHERE activity_id = ? AND student_id = ? AND status <> 'registered'"
        );
        $decided->execute([$activityId, $user['id']]);
        if ($delete->rowCount() === 0 && (int) $decided->fetchColumn() > 0) {
            $pdo->rollBack();
            json_response(['ok' => false, 'error' => 'signup.alreadyDecided'], 409);
        }
    }

    $spotsLeft = max(0, (int) $activity['spots'] - $count());
    $pdo->commit();
    if ($newSignup) {
        queue_mail((int) $user['id'], "signup:s$activityId:u{$user['id']}", 'signup_school', [
            'title' => $activity['title'],
            'when' => mail_when($activity['activity_date'], $activity['start_time']),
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
