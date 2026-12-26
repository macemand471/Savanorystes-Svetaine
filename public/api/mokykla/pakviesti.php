<?php
// POST /api/mokykla/pakviesti.php – mokykla pakviečia mokytoją el. laišku. Užklausa: { email, lang }.
// Laiške – nuoroda į registraciją su jau įrašytu mokyklos pavadinimu. Kvietimas mokytojo nepatvirtina:
// užsiregistravusį mokytoją mokykla patvirtina kaip visada (mokykla/mokytojas.php).
//
// Laišką Voluntis vardu galima siųsti bet kokiu adresu, todėl:
//   - kviečia tik komandos patvirtinta mokykla, o laiške nėra jokio jos rašomo teksto, tik pavadinimas;
//   - ribojame laiškus ir iš vienos mokyklos, ir tam pačiam adresui.
// Pakviestųjų sąrašo nesaugome: ribojimui parą laikomas tik adreso maišas.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_teachers.php';
require __DIR__ . '/../_lib/rate_limit.php';
require __DIR__ . '/../_lib/validate.php';
require __DIR__ . '/../_lib/mail.php';
require __DIR__ . '/../_lib/mail_templates.php';

const INVITES_PER_SCHOOL_DAY = 50;
const INVITES_PER_EMAIL_DAY = 2; // antras – jei pirmas laiškas pasimetė
const INVITE_WINDOW_SECONDS = 86400;

require_method('POST');
require_csrf();

try {
    $user = require_role('school');
    require_school_teachers_table();
    $school = require_approved_school($user);

    $input = read_json_body();
    $email = mb_strtolower(text_value($input, 'email'));
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(['ok' => false, 'errors' => ['email' => 'form.errorEmail']], 422);
    }
    if (school_has_teacher($school, $email)) {
        json_response(['ok' => false, 'errors' => ['email' => 'sch.inviteAlready']], 422);
    }

    $schoolBucket = 'invite:user:' . $user['id'];
    $emailBucket = 'invite:email:' . hash('sha256', $email);
    if (rate_limited($emailBucket, INVITES_PER_EMAIL_DAY, INVITE_WINDOW_SECONDS)) {
        json_response(['ok' => false, 'errors' => ['email' => 'sch.inviteWait']], 429);
    }
    if (rate_limited($schoolBucket, INVITES_PER_SCHOOL_DAY, INVITE_WINDOW_SECONDS)) {
        json_response(['ok' => false, 'errors' => ['email' => 'sch.inviteLimit']], 429);
    }
    rate_limit_record($schoolBucket);

    [$subject, $body] = render_mail('invite_teacher', text_value($input, 'lang'), [
        'school' => $school['name'],
        'link' => site_url() . '/registracija?role=teacher&school=' . rawurlencode($school['name']),
    ]);
    // Bandomajame režime laiško nesiunčiame (kaip ir registruojantis).
    if (!test_mode() && !send_mail($email, $subject, $body)) {
        log_error('mokykla/pakviesti.php: laiško išsiųsti nepavyko');
        json_response(['ok' => false], 500);
    }
    rate_limit_record($emailBucket);
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('mokykla/pakviesti.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
