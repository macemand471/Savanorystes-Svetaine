<?php
// GET /api/mokykla/mokytojai.php – mokyklos mokytojai ir patvirtintų mokytojų klasės.
// Atsakymas: { ok: true, teachers: [{ id, name, status: 'waiting'|'confirmed',
//   classes: [{ id, name, requiredHours, students: [{ name, grade, hours }] }] }] }
// Mato tik komandos patvirtinta mokykla (kitaip 403 sch.notApproved). Administratorius gali atidaryti
// mokyklos erdvę – jam sąrašas tuščias. Kol nepaleista migracija 015 – 409 { error: 'sch.needsMigration' }.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_teachers.php';
require __DIR__ . '/../_lib/email_verification.php';

require_method('GET');

try {
    $user = require_role('school', 'admin');
    require_school_teachers_table();
    if ($user['role'] === 'admin') {
        json_response(['ok' => true, 'teachers' => []]);
    }
    $school = require_approved_school($user);
    // Laukiančio mokytojo nerodome, kol jis nepatvirtino el. pašto: adresas gali būti svetimas.
    $teachers = array_values(array_filter(
        school_teachers($school),
        static fn (array $teacher) => $teacher['status'] === 'confirmed'
            || email_verified($teacher['id'], 'teacher') !== false
    ));
    json_response(['ok' => true, 'teachers' => $teachers]);
} catch (Throwable $error) {
    log_error('mokykla/mokytojai.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
