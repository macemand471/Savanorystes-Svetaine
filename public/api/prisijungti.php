<?php
// POST /api/prisijungti.php – prisijungimas: { email, password, lang }.
// Atsakymas: { ok: true, user: { firstName, lastName, role } } arba klaida.
// Administratoriui – { ok: true, codeRequired: true }: jis dar turi įvesti kodą iš laiško (prisijungti-kodas.php).
// Neteisingas el. paštas ir neteisingas slaptažodis atsako vienodai, kad nebūtų galima
// sužinoti, kas užsiregistravęs.
declare(strict_types=1);

require __DIR__ . '/_lib/admin_code.php';
require __DIR__ . '/_lib/email_verification.php';
require __DIR__ . '/_lib/login_alert.php';
require __DIR__ . '/_lib/validate.php';

require_method('POST');
require_csrf();

$input = read_json_body();
$email = mb_strtolower(text_value($input, 'email'));
$password = is_string($input['password'] ?? null) ? $input['password'] : '';

$errors = [];
if ($email === '' || strlen($email) > 254) {
    $errors['email'] = 'form.errorEmail';
}
if ($password === '' || strlen($password) > PASSWORD_MAX) {
    $errors['password'] = 'login.errorPassword';
}
if ($errors) {
    json_response(['ok' => false, 'errors' => $errors], 422);
}

try {
    if (!login_attempt_allowed($email)) {
        json_response(['ok' => false, 'error' => 'login.errorTooMany'], 429);
    }

    $stmt = db()->prepare(
        'SELECT id, email, role, first_name, last_name, password_hash FROM users WHERE email = ?'
    );
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    // Kai vartotojo nėra, slaptažodį vis tiek sumaišome: atsakymas užtrunka tiek pat, todėl pagal laiką
    // neatspėsi, kurie el. paštai užregistruoti (net jei nauja PHP versija maišo lėčiau).
    if (!$user) {
        password_hash($password, PASSWORD_DEFAULT);
    }
    if (!$user || !password_verify($password, $user['password_hash'])) {
        alert_login_guessing($email);
        json_response(['ok' => false, 'error' => 'login.errorWrong'], 401);
    }

    // Jei PHP pradėjo naudoti stipresnį maišymo būdą, atnaujiname slaptažodžio maišą.
    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        $user['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            ->execute([$user['password_hash'], $user['id']]);
    }

    clear_failed_logins($email);
    if ($user['role'] === 'admin') {
        $error = send_admin_code($user, text_value($input, 'lang'));
        if ($error !== null) {
            json_response(['ok' => false, 'error' => $error], $error === 'login.errorCodeMail' ? 503 : 429);
        }
        json_response(['ok' => true, 'codeRequired' => true]);
    }
    log_in($user);
    send_verification_on_login((int) $user['id'], $user['role']);
    json_response(['ok' => true, 'user' => public_user($user)]);
} catch (Throwable $error) {
    log_error('prisijungti.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
