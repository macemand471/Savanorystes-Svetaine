<?php
// GET /api/vartotojas.php – kas dabar prisijungęs: { ok: true, user: {...} | null }.
// Svetainės viršus pagal tai rodo „Prisijungti“ arba vartotojo vardą ir „Atsijungti“.
declare(strict_types=1);

require __DIR__ . '/_lib/auth.php';
require __DIR__ . '/_lib/student.php';

require_method('GET');

try {
    $user = current_user();
    // Organizacijai ir mokytojui pridedame pavadinimą (ir ar organizacija patvirtinta), kad erdvės
    // viršuje nereikėtų rodyti pavyzdinio „[Organizacija]“ ar „[Mokykla]“.
    // Mokiniui – mokykla, klasė ir ar tėvai jau davė sutikimą.
    $details = [];
    if ($user !== null) {
        $details = $user['role'] === 'student'
            ? student_details((int) $user['id'])
            : account_details($user);
    }
    json_response([
        'ok' => true,
        'user' => $user ? public_user($user) + $details : null,
    ]);
} catch (Throwable $error) {
    error_log('vartotojas.php: ' . $error->getCode());
    json_response(['ok' => false], 503);
}
