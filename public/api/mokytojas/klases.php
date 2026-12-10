<?php
// GET /api/mokytojas/klases.php – prisijungusio mokytojo klasės su mokiniais ir jų valandomis.
// Atsakymas: { ok: true, classes: [{ id, name, joinCode, requiredHours, description,
//   students: [{ id, name, grade, birthYear, consent, confirmed: [...] }] }] }
// Kol nepaleista migracija 010 – 409 { error: 'classes.needsMigration' } (svetainė tada rodo pavyzdines klases).
declare(strict_types=1);

require __DIR__ . '/../_lib/classes.php';

require_method('GET');

try {
    // Administratorius gali atidaryti mokytojo erdvę – jam klasių sąrašas tiesiog tuščias.
    $user = require_role('teacher', 'admin');
    require_classes_table();
    json_response(['ok' => true, 'classes' => teacher_classes((int) $user['id'])]);
} catch (Throwable $error) {
    error_log('mokytojas/klases.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
