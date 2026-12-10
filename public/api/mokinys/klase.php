<?php
// Mokinio klasė.
//   GET  /api/mokinys/klase.php                  -> { ok: true, class: { id, name, description, teacher } | null }
//   POST /api/mokinys/klase.php { code: 'K7B4QX' } -> prisijungti prie klasės (arba pakeisti klasę)
// Klaidos: { ok: false, errors: { code: 'join.error.format' | 'join.error.notFound' } }.
// Prisijungti gali ir mokinys, kurio tėvai dar nedavė sutikimo: klasė – tik ryšys su mokytoju,
// o mokytojas tada mato, kad sutikimo dar laukiama.
declare(strict_types=1);

require __DIR__ . '/../_lib/classes.php';

// Kodų spėliojimo ribojimas: ne daugiau kaip 10 neteisingų kodų per 15 minučių vienai sesijai.
const JOIN_MAX_FAILS = 10;
const JOIN_WINDOW_SECONDS = 15 * 60;

try {
    $user = require_role('student');
    $studentId = (int) $user['id'];
    if (!classes_ready()) {
        json_response(['ok' => false, 'error' => 'join.error.notReady'], 409);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        json_response(['ok' => true, 'class' => student_class($studentId)]);
    }
    require_method('POST');
    require_csrf();

    if (join_blocked()) {
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.tooMany']], 429);
    }
    $code = normalize_class_code(read_json_body()['code'] ?? '');
    if ($code === '') {
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.empty']], 422);
    }
    if (!valid_class_code($code)) {
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.format']], 422);
    }
    $stmt = db()->prepare('SELECT id FROM classes WHERE join_code = ?');
    $stmt->execute([$code]);
    $classId = $stmt->fetchColumn();
    if ($classId === false) {
        record_failed_join();
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.notFound']], 422);
    }

    // Mokinys priklauso vienai klasei: naujas kodas pakeičia ankstesnę klasę.
    db()->prepare(
        'UPDATE students SET class_id = ?, class_joined_at = NOW() WHERE user_id = ?'
    )->execute([(int) $classId, $studentId]);
    json_response(['ok' => true, 'class' => student_class($studentId)]);
} catch (Throwable $error) {
    error_log('mokinys/klase.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Ar per daug neteisingų kodų šioje sesijoje. Seni bandymai po 15 min. pamirštami. */
function join_blocked(): bool
{
    $since = time() - JOIN_WINDOW_SECONDS;
    $fails = array_filter($_SESSION['join_fails'] ?? [], fn ($time) => is_int($time) && $time > $since);
    $_SESSION['join_fails'] = array_values($fails);
    return count($fails) >= JOIN_MAX_FAILS;
}

function record_failed_join(): void
{
    $_SESSION['join_fails'][] = time();
}
