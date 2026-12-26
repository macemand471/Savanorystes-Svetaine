<?php
// POST /api/pranesimai.php – „Pranešk man“ apie naujas veiklas (prisijungti nereikia):
//   { action: 'subscribe', email, ageOk: true, lang }  palikti el. paštą (išsiunčiama patvirtinimo nuoroda)
//   { action: 'confirm', token }                       nuoroda iš laiško /pranesimai?patvirtinti=...
//   { action: 'unsubscribe', token }                   nuoroda iš laiško /pranesimai?atsisakyti=...
declare(strict_types=1);

require __DIR__ . '/_lib/activity_subscriptions.php';
require __DIR__ . '/_lib/session.php';
require __DIR__ . '/_lib/rate_limit.php';
require __DIR__ . '/_lib/validate.php';

const SUBSCRIBE_PER_EMAIL_DAY = 3;  // kad niekas neužverstų svetimo pašto mūsų laiškais
const SUBSCRIBE_PER_IP_HOUR = 40;   // visa klasė gali registruotis iš to paties mokyklos tinklo

require_method('POST');
require_csrf();

try {
    if (!activity_subscriptions_ready()) {
        json_response(['ok' => false], 503); // migracija 024 dar nepaleista
    }
    $input = read_json_body();
    $action = text_value($input, 'action');

    if ($action === 'subscribe') {
        subscribe_from_form($input);
    }
    if ($action === 'confirm') {
        $ok = confirm_subscription(text_value($input, 'token'));
        json_response(['ok' => $ok], $ok ? 200 : 404);
    }
    if ($action === 'unsubscribe') {
        cancel_subscription(text_value($input, 'token'));
        json_response(['ok' => true]); // ir tada, kai adresas jau ištrintas
    }
    json_response(['ok' => false], 422);
} catch (Throwable $error) {
    log_error('pranesimai.php: ' . $error->getCode()); // be el. pašto
    json_response(['ok' => false], 500);
}

/** Patikrina formą (taisyklės kaip src/js/notify.js), ribas ir išsiunčia patvirtinimo laišką. */
function subscribe_from_form(array $input): never
{
    $email = mb_strtolower(text_value($input, 'email'));
    $errors = [];
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'form.errorEmail';
    }
    if (($input['ageOk'] ?? false) !== true) {
        $errors['ageOk'] = 'acts.errorAge';
    }
    if ($errors) {
        json_response(['ok' => false, 'errors' => $errors], 422);
    }

    $emailBucket = 'notify:email:' . substr(hash('sha256', $email), 0, 32); // paties adreso ribojimuose nelaikome
    $ipBucket = ip_bucket('notify');
    if (rate_limited($emailBucket, SUBSCRIBE_PER_EMAIL_DAY, 86400)
        || rate_limited($ipBucket, SUBSCRIBE_PER_IP_HOUR, 3600)) {
        json_response(['ok' => false, 'error' => 'acts.notifyTooMany'], 429);
    }
    rate_limit_record($emailBucket);
    rate_limit_record($ipBucket);
    subscribe_to_activities($email, text_value($input, 'lang') === 'en' ? 'en' : 'lt');
    json_response(['ok' => true]);
}
