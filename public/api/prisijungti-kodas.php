<?php
// POST /api/prisijungti-kodas.php – antras administratoriaus prisijungimo žingsnis: { code }.
// Kodą el. paštu išsiunčia prisijungti.php, kai slaptažodis teisingas (žr. _lib/admin_code.php).
// Atsakymas: { ok: true, user: { firstName, lastName, role } } arba klaida.
declare(strict_types=1);

require __DIR__ . '/_lib/admin_code.php';
require __DIR__ . '/_lib/validate.php';

require_method('POST');
require_csrf();

$code = preg_replace('/\s+/', '', text_value(read_json_body(), 'code'));
if (!preg_match('/^[0-9]{6}$/', $code)) {
    json_response(['ok' => false, 'errors' => ['code' => 'login.errorCode']], 422);
}

try {
    $user = check_admin_code($code);
    if (is_string($user)) {
        json_response(['ok' => false, 'error' => $user], 401);
    }
    log_in($user);
    json_response(['ok' => true, 'user' => public_user($user)]);
} catch (Throwable $error) {
    log_error('prisijungti-kodas.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
