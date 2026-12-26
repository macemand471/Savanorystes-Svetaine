<?php
// GET /api/vartotojas.php – kas dabar prisijungęs: { ok: true, user: {...} | null }.
// ?tyliai=1 – neveiklumo termino nepratęsia (src/js/sessionCheck.js).
// Svetainės viršus pagal tai rodo „Prisijungti“ arba vartotojo vardą ir „Atsijungti“.
declare(strict_types=1);

require __DIR__ . '/_lib/auth.php';
require __DIR__ . '/_lib/student.php';
require_once __DIR__ . '/_lib/email_verification.php';

require_method('GET');

try {
    $user = current_user(!isset($_GET['tyliai']));
    // Organizacijai ir mokytojui pridedame pavadinimą (ir ar organizacija patvirtinta), kad erdvės
    // viršuje nereikėtų rodyti pavyzdinio „[Organizacija]“ ar „[Mokykla]“.
    // Mokiniui – mokykla, klasė ir ar tėvai jau davė sutikimą.
    $details = [];
    if ($user !== null) {
        $details = $user['role'] === 'student'
            ? student_details((int) $user['id'])
                // true – vietoj erdvės rodome tik prašymą patvirtinti el. paštą.
                + ['emailBlocked' => student_email_blocked((int) $user['id'])]
            : account_details($user);
        // null – patvirtinti nereikia, false – erdvėje rodome prašymą patvirtinti.
        $details += ['emailVerified' => email_verified((int) $user['id'], $user['role'])];
    }
    json_response([
        'ok' => true,
        'user' => $user ? public_user($user) + $details : null,
    ]);
} catch (Throwable $error) {
    log_error('vartotojas.php: ' . $error->getCode());
    json_response(['ok' => false], 503);
}
