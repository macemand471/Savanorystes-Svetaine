<?php
// GET /api/mokykla/analitika.php – mokyklos analitika: visų mokyklos klasių valandų suvestinė.
// Atsakymas: { ok: true, classes: [{ id, name, owner, requiredHours, students, done, inProgress,
//   notStarted, hours }] }. owner – mokytojo vardas arba null (klasę sukūrė pati mokykla).
// Tik skaičiai, be mokinių vardų. Mato tik komandos patvirtinta mokykla (kitaip 403 sch.notApproved).
// Administratorius gali atidaryti mokyklos erdvę – jam sąrašas tuščias.
// Kol nepaleista klasių migracija – 409 { error: 'classes.needsMigration' }.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_teachers.php';

require_method('GET');

try {
    $user = require_role('school', 'admin');
    require_classes_table();
    if ($user['role'] === 'admin') {
        json_response(['ok' => true, 'classes' => []]);
    }
    $school = require_approved_school($user);
    json_response(['ok' => true, 'classes' => school_analytics($school, (int) $user['id'])]);
} catch (Throwable $error) {
    log_error('mokykla/analitika.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
