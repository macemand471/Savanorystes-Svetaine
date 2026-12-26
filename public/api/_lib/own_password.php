<?php
// Dabartinio slaptažodžio patikra prieš svarbų veiksmą su savo paskyra (naujas slaptažodis, trynimas).
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/validate.php';

/**
 * Sustabdo užklausą, jei slaptažodis ne prisijungusio vartotojo: mokinys galėjo palikti atidarytą paskyrą
 * mokyklos kompiuteryje. Spėjimai ribojami kaip prisijungiant.
 * $field – formos laukas, prie kurio rodoma klaida.
 */
function require_own_password(array $user, array $input, string $field): void
{
    $password = is_string($input[$field] ?? null) ? $input[$field] : '';
    if ($password === '' || strlen($password) > PASSWORD_MAX) {
        json_response(['ok' => false, 'errors' => [$field => 'login.errorPassword']], 422);
    }
    if (!login_attempt_allowed($user['email'])) {
        json_response(['ok' => false, 'error' => 'login.errorTooMany'], 429);
    }
    $stmt = db()->prepare('SELECT password_hash FROM users WHERE id = ?');
    $stmt->execute([$user['id']]);
    if (!password_verify($password, (string) $stmt->fetchColumn())) {
        json_response(['ok' => false, 'errors' => [$field => 'account.errorPassword']], 422);
    }
    clear_failed_logins($user['email']);
}
