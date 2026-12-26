<?php
// POST /api/mokinys/tevu-laiskas.php – mokinys dar kartą siunčia sutikimo laišką tėvams:
// { parentEmail, lang }. Galima pataisyti tėvų el. paštą, jei jis buvo įrašytas su klaida.
// Ne dažniau kaip kas 10 minučių, kad nebūtų galima siųsti daug laiškų.
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';
require __DIR__ . '/../_lib/validate.php';

require_method('POST');
require_csrf();

try {
    $user = require_verified_student();
    if (!students_ready()) {
        json_response(['ok' => false, 'error' => 'signup.needsMigration'], 409);
    }
    $student = find_student((int) $user['id']);
    if ($student === null || $student['consent_at'] !== null) {
        json_response(['ok' => false, 'error' => 'consent.notNeeded'], 409);
    }

    $input = read_json_body();
    $parentEmail = mb_strtolower(text_value($input, 'parentEmail'));
    if (strlen($parentEmail) > 254 || !filter_var($parentEmail, FILTER_VALIDATE_EMAIL)) {
        json_response(['ok' => false, 'errors' => ['parentEmail' => 'form.errorEmail']], 422);
    }
    if ($parentEmail === mb_strtolower($user['email'])) {
        json_response(['ok' => false, 'errors' => ['parentEmail' => 'register.errorParentSame']], 422);
    }

    // Laiką lyginame duomenų bazėje (NOW()), kad nesimaišytų PHP ir MySQL laiko juostos.
    $recent = db()->prepare(
        'SELECT COUNT(*) FROM students WHERE user_id = ?
           AND consent_sent_at > NOW() - INTERVAL ' . PARENT_MAIL_WAIT_MINUTES . ' MINUTE'
    );
    $recent->execute([$user['id']]);
    if ((int) $recent->fetchColumn() > 0 || parent_mail_limited($parentEmail)) {
        json_response(['ok' => false, 'error' => 'consent.wait'], 429);
    }

    $lang = text_value($input, 'lang') === 'en' ? 'en' : 'lt';
    $name = $user['first_name'] . ' ' . $user['last_name'];
    if (!send_parent_consent(db(), (int) $user['id'], $name, $parentEmail, $lang)) {
        log_error('mokinys/tevu-laiskas.php: laiško išsiųsti nepavyko');
        json_response(['ok' => false], 500);
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('mokinys/tevu-laiskas.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
