<?php
// POST /api/mokinys/slaptazodis.php – prisijungęs mokinys pakeičia slaptažodį: { currentPassword, password }.
// Kiti jo įrenginiai atjungiami (žr. password_fingerprint), šis lieka prisijungęs.
declare(strict_types=1);

require __DIR__ . '/../_lib/own_password.php';

require_method('POST');
require_csrf();

try {
    $user = require_role('student');
    $input = read_json_body();
    $password = is_string($input['password'] ?? null) ? $input['password'] : '';
    $error = password_error($password, $user['email']);
    if ($error !== null) {
        json_response(['ok' => false, 'errors' => ['password' => $error]], 422);
    }
    require_own_password($user, $input, 'currentPassword');

    $hash = password_hash($password, PASSWORD_DEFAULT);
    db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([$hash, $user['id']]);
    // Anksčiau išsiųstos „Pamiršai slaptažodį?“ nuorodos nebegalioja.
    db()->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL')
        ->execute([$user['id']]);
    log_in(['id' => $user['id'], 'password_hash' => $hash]);
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('mokinys/slaptazodis.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
