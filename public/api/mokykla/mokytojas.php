<?php
// POST /api/mokykla/mokytojas.php – mokykla patvirtina arba atmeta mokytoją. Užklausa:
//   { action: 'confirm', teacherId: 7 }  patvirtinti: mokykla matys mokytojo klases
//   { action: 'reject',  teacherId: 7 }  atmesti laukiantį arba nebematyti patvirtinto mokytojo klasių
// Patvirtinti galima tik mokytoją, kuris patvirtino savo el. paštą (kitaip 404).
// Atsakymas: { ok: true } arba 404, jei tokio mokytojo šiai mokyklai nėra (pvz., įrašė kitą mokyklą).
declare(strict_types=1);

require __DIR__ . '/../_lib/school_teachers.php';
require __DIR__ . '/../_lib/email_verification.php';

require_method('POST');
require_csrf();

try {
    $user = require_role('school');
    require_school_teachers_table();
    $school = require_approved_school($user);
    $input = read_json_body();
    $action = $input['action'] ?? '';
    $teacherId = $input['teacherId'] ?? null;
    if (!in_array($action, ['confirm', 'reject'], true) || !is_int($teacherId)) {
        json_response(['ok' => false], 422);
    }
    // Kol mokytojas nepatvirtino el. pašto, adresas gali būti svetimas (sąraše mygtuko tada nėra).
    if ($action === 'confirm' && email_verified($teacherId, 'teacher') === false) {
        json_response(['ok' => false], 404);
    }
    if (!decide_school_teacher($school, $teacherId, $action)) {
        json_response(['ok' => false], 404);
    }
    if ($action === 'confirm') {
        queue_mail($teacherId, "approved:teacher:u$teacherId", 'approved_teacher', [], '/mokytojas');
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('mokykla/mokytojas.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
