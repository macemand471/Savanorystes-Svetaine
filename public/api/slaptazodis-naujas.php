<?php
// POST /api/slaptazodis-naujas.php – naujas slaptažodis pagal nuorodą iš laiško: { token, password }.
// Nuoroda vienkartinė: panaudojus ją (ir visas kitas to vartotojo nuorodas) daugiau neveikia.
// Pakeitus slaptažodį, visos senos to vartotojo sesijos atjungiamos (žr. password_fingerprint).
declare(strict_types=1);

require __DIR__ . '/_lib/email_verification.php';
require __DIR__ . '/_lib/validate.php';

require_method('POST');
require_csrf();

$input = read_json_body();
$token = text_value($input, 'token');
$password = is_string($input['password'] ?? null) ? $input['password'] : '';

if (!preg_match('/^[0-9a-f]{64}$/', $token)) {
    json_response(['ok' => false, 'error' => 'reset.errorLink'], 422);
}
if (mb_strlen($password) < PASSWORD_MIN || strlen($password) > PASSWORD_MAX) {
    json_response(['ok' => false, 'errors' => ['password' => 'register.errorPassword']], 422);
}

$pdo = db();
try {
    $pdo->beginTransaction();
    // FOR UPDATE: jei ta pati nuoroda paspausta du kartus vienu metu, antra užklausa palauks
    // ir pamatys, kad nuoroda jau panaudota.
    $stmt = $pdo->prepare(
        'SELECT r.user_id, u.email FROM password_resets r JOIN users u ON u.id = r.user_id
         WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW()
         FOR UPDATE'
    );
    $stmt->execute([hash('sha256', $token)]);
    $reset = $stmt->fetch();
    if (!$reset) {
        $pdo->rollBack();
        json_response(['ok' => false, 'error' => 'reset.errorLink'], 422);
    }
    if (weak_password($password, $reset['email'])) {
        $pdo->rollBack(); // nuoroda lieka galioti, galima įrašyti kitą slaptažodį
        json_response(['ok' => false, 'errors' => ['password' => 'register.errorPasswordWeak']], 422);
    }

    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        ->execute([password_hash($password, PASSWORD_DEFAULT), $reset['user_id']]);
    $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL')
        ->execute([$reset['user_id']]);
    // Nauju slaptažodžiu galima jungtis iš karto, net jei anksčiau buvo per daug bandymų.
    $pdo->prepare('DELETE FROM login_attempts WHERE email = ?')->execute([$reset['email']]);
    mark_email_verified((int) $reset['user_id']); // nuorodą gavo laišku, vadinasi, paštas tikrai jo
    $pdo->commit();
    json_response(['ok' => true]);
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('slaptazodis-naujas.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
