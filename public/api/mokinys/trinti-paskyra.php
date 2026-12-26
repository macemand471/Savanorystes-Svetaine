<?php
// POST /api/mokinys/trinti-paskyra.php – mokinys ištrina savo paskyrą: { password, lang }.
// Kartu dingsta jo registracijos, valandos, klasė, nuorodos ir laiškų kopijos (ON DELETE CASCADE migracijose).
// Jei mokiniui nėra 14 metų, sutikimą davę tėvai gauna laišką.
declare(strict_types=1);

require __DIR__ . '/../_lib/own_password.php';
require __DIR__ . '/../_lib/student.php';

require_method('POST');
require_csrf();

try {
    // Ne require_verified_student(): ištrinti savo duomenis gali ir nepatvirtinęs el. pašto.
    $user = require_role('student');
    $input = read_json_body();
    require_own_password($user, $input, 'password');
    $parentEmail = students_ready() ? consenting_parent_email((int) $user['id']) : null;
    db()->prepare("DELETE FROM users WHERE id = ? AND role = 'student'")->execute([$user['id']]);
    log_out();
    if ($parentEmail !== null) {
        $name = $user['first_name'] . ' ' . $user['last_name'];
        $lang = text_value($input, 'lang') === 'en' ? 'en' : 'lt';
        if (!send_account_deleted($parentEmail, $name, $lang)) {
            log_error('mokinys/trinti-paskyra.php: laiško tėvams išsiųsti nepavyko'); // paskyra vis tiek ištrinta
        }
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('mokinys/trinti-paskyra.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
