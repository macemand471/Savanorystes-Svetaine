<?php
// POST /api/el-pastas.php – el. pašto patvirtinimas (tik prisijungus):
//   { action: 'confirm', token }  nuoroda iš laiško (/el-pastas?token=...)
//   { action: 'send' }            išsiųsti nuorodą dar kartą
// Patvirtinti gali tik ta pati prisijungusi paskyra. Kitaip žmogus, kurio paštą kažkas įrašė be jo žinios,
// paspaudęs nuorodą patvirtintų svetimą paskyrą.
declare(strict_types=1);

require __DIR__ . '/_lib/email_verification.php';
require __DIR__ . '/_lib/rate_limit.php';
require __DIR__ . '/_lib/validate.php';

const VERIFY_MAILS_PER_HOUR = 3;

require_method('POST');
require_csrf();

try {
    $user = require_role(...VERIFY_ROLES);
    if (!email_verification_ready()) {
        json_response(['ok' => false], 409);
    }
    $userId = (int) $user['id'];
    $input = read_json_body();
    $action = text_value($input, 'action');

    if (email_verified($userId, $user['role'])) {
        json_response(['ok' => true]); // jau patvirtinta, pvz., nuoroda paspausta antrą kartą
    }

    if ($action === 'confirm') {
        $stmt = db()->prepare('SELECT user_id FROM email_verifications WHERE token_hash = ? AND expires_at > NOW()');
        $stmt->execute([hash('sha256', text_value($input, 'token'))]);
        $ownerId = $stmt->fetchColumn();
        if ($ownerId === false) {
            json_response(['ok' => false, 'error' => 'verify.invalid'], 404);
        }
        if ((int) $ownerId !== $userId) {
            json_response(['ok' => false, 'error' => 'verify.otherAccount'], 403);
        }
        mark_email_verified($userId);
        json_response(['ok' => true]);
    }

    if ($action === 'send') {
        $bucket = 'verify:user:' . $userId;
        if (rate_limited($bucket, VERIFY_MAILS_PER_HOUR, 3600)) {
            json_response(['ok' => false, 'error' => 'verify.tooMany'], 429);
        }
        rate_limit_record($bucket);
        send_verification($userId);
        json_response(['ok' => true]);
    }
    json_response(['ok' => false], 422);
} catch (Throwable $error) {
    log_error('el-pastas.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
