<?php
// Mokinio klasė.
//   GET  /api/mokinys/klase.php                  -> { ok: true, class: {...} | null, request: {...} | null }
//   POST /api/mokinys/klase.php { code: 'K7B4QX' } -> prašymas prisijungti prie klasės (arba pakeisti klasę)
// Su migracija 012 kodas tik nusiunčia prašymą: į klasę mokinys patenka, kai mokytojas jį priima
// (request – klasė, kurios prašoma, { id, name, teacher }). Be migracijos 012 – patenka iš karto.
// Klaidos: { ok: false, errors: { code: 'join.error.format' | 'join.error.notFound' } }.
// Prisijungti gali ir mokinys, kurio tėvai dar nedavė sutikimo: klasė – tik ryšys su mokytoju,
// o mokytojas tada mato, kad sutikimo dar laukiama.
declare(strict_types=1);

require __DIR__ . '/../_lib/classes.php';
require __DIR__ . '/../_lib/email_verification.php';
require __DIR__ . '/../_lib/rate_limit.php';

// Kodų spėliojimo ribojimas: ne daugiau kaip 10 neteisingų kodų per 15 minučių vienam mokiniui
// (duomenų bazėje, migracija 016) ir 30 – iš vieno IP. Be migracijos 016 – kaip anksčiau, sesijoje.
const JOIN_MAX_FAILS = 10;
const JOIN_MAX_FAILS_IP = 30;
const JOIN_WINDOW_SECONDS = 15 * 60;

try {
    $user = require_verified_student();
    $studentId = (int) $user['id'];
    if (!classes_ready()) {
        json_response(['ok' => false, 'error' => 'join.error.notReady'], 409);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        json_response(['ok' => true] + my_class_state($studentId));
    }
    require_method('POST');
    require_csrf();

    if (join_blocked($studentId)) {
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.tooMany']], 429);
    }
    $code = normalize_class_code(read_json_body()['code'] ?? '');
    if ($code === '') {
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.empty']], 422);
    }
    if (!valid_class_code($code)) {
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.format']], 422);
    }
    // Klasė ir jos savininkas. Nepatvirtinto mokytojo (ar mokyklos) klasės mokiniui „nėra“:
    // taip nepažįstamas žmogus, užsiregistravęs mokytoju, negali surinkti vaikų į savo klasę.
    $stmt = db()->prepare(
        'SELECT c.id, c.teacher_id, u.role FROM classes c JOIN users u ON u.id = c.teacher_id WHERE c.join_code = ?'
    );
    $stmt->execute([$code]);
    $class = $stmt->fetch();
    if ($class === false || !class_owner_approved((int) $class['teacher_id'], $class['role'])) {
        record_failed_join($studentId);
        json_response(['ok' => false, 'errors' => ['code' => 'join.error.notFound']], 422);
    }

    $classId = (int) $class['id'];
    $current = student_class($studentId);
    if ($current !== null && $current['id'] === $classId) {
        // Jau šioje klasėje: nieko nekeičiame, tik atšaukiame kitą laukiantį prašymą.
        if (class_requests_ready()) {
            db()->prepare(
                'UPDATE students SET requested_class_id = NULL, class_requested_at = NULL WHERE user_id = ?'
            )->execute([$studentId]);
        }
    } elseif (class_requests_ready()) {
        // Prašymas mokytojui. Mokinys lieka senoje klasėje, kol mokytojas priims (naujas prašymas pakeičia seną).
        db()->prepare(
            'UPDATE students SET requested_class_id = ?, class_requested_at = NOW() WHERE user_id = ?'
        )->execute([$classId, $studentId]);
    } else {
        // Be migracijos 012: mokinys priklauso vienai klasei, naujas kodas pakeičia ankstesnę klasę.
        db()->prepare(
            'UPDATE students SET class_id = ?, class_joined_at = NOW() WHERE user_id = ?'
        )->execute([$classId, $studentId]);
    }
    json_response(['ok' => true] + my_class_state($studentId));
} catch (Throwable $error) {
    log_error('mokinys/klase.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Mokinio klasė ir laukiantis prašymas (atsakymui svetainei). */
function my_class_state(int $studentId): array
{
    return ['class' => student_class($studentId), 'request' => student_class_request($studentId)];
}

/** Ar per daug neteisingų kodų: šiam mokiniui, iš šio IP arba (be migracijos 016) šioje sesijoje. */
function join_blocked(int $studentId): bool
{
    if (rate_limits_ready()) {
        return rate_limited('join:user:' . $studentId, JOIN_MAX_FAILS, JOIN_WINDOW_SECONDS)
            || rate_limited(ip_bucket('join'), JOIN_MAX_FAILS_IP, JOIN_WINDOW_SECONDS);
    }
    $since = time() - JOIN_WINDOW_SECONDS;
    $fails = array_filter($_SESSION['join_fails'] ?? [], fn ($time) => is_int($time) && $time > $since);
    $_SESSION['join_fails'] = array_values($fails);
    return count($fails) >= JOIN_MAX_FAILS;
}

function record_failed_join(int $studentId): void
{
    if (rate_limits_ready()) {
        rate_limit_record('join:user:' . $studentId);
        rate_limit_record(ip_bucket('join'));
        return;
    }
    $_SESSION['join_fails'][] = time();
}
