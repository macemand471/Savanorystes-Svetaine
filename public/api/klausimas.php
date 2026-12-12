<?php
// POST /api/klausimas.php – klausimas iš lango „Užduoti klausimą“: { email, message }.
// Klausimai saugomi lentelėje questions (database/migrations/003_klausimai.sql),
// komanda juos mato phpMyAdmin ir atsako el. paštu.
declare(strict_types=1);

require __DIR__ . '/_lib/db.php';
require __DIR__ . '/_lib/session.php';
require __DIR__ . '/_lib/rate_limit.php';
require __DIR__ . '/_lib/validate.php';

const QUESTION_MIN = 10;
const QUESTION_MAX = 2000;
const QUESTIONS_PER_WINDOW = 3; // tiek klausimų per QUESTION_WINDOW sekundžių vienai sesijai
const QUESTION_WINDOW = 600;
const QUESTIONS_PER_IP_HOUR = 10; // ir iš vieno IP per valandą (sesiją galima apeiti, IP – sunkiau)

require_method('POST');
require_csrf();

$input = read_json_body();
$email = text_value($input, 'email');
$message = text_value($input, 'message');

// Tos pačios taisyklės kaip src/js/contact.js (naršyklės patikrinimu nepasitikime).
$errors = [];
if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'contact.errorEmail';
}
$length = mb_strlen($message);
if ($length < QUESTION_MIN || $length > QUESTION_MAX) {
    $errors['message'] = 'contact.errorMessage';
}
if ($errors) {
    json_response(['ok' => false, 'errors' => $errors], 422);
}

// Paprastas apsaugos nuo šlamšto ribojimas: ne daugiau kaip 3 klausimai per 10 min. vienoje sesijoje.
$now = time();
$recent = array_filter(
    $_SESSION['questions'] ?? [],
    static fn ($time) => is_int($time) && $time > $now - QUESTION_WINDOW
);
if (count($recent) >= QUESTIONS_PER_WINDOW || rate_limited(ip_bucket('question'), QUESTIONS_PER_IP_HOUR, 3600)) {
    json_response(['ok' => false], 429);
}

try {
    db()->prepare('INSERT INTO questions (email, message) VALUES (:email, :message)')
        ->execute(['email' => mb_strtolower($email), 'message' => $message]);
} catch (Throwable $error) {
    error_log('klausimas.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}

$recent[] = $now;
$_SESSION['questions'] = array_values($recent);
rate_limit_record(ip_bucket('question'));
json_response(['ok' => true]);
