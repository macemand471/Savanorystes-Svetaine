<?php
// GET /api/mokytojas/klases.php – prisijungusio mokytojo klasės su mokiniais ir jų valandomis.
// Atsakymas: { ok: true, classes: [{ id, name, joinCode, requiredHours, description,
//   students: [{ id, name, grade, birthYear, consent, confirmed: [...] }] }] }
// Nepatvirtintam mokytojui – 403 { error: 'tch.notApproved' }.
// Kol nepaleista migracija 010 – 409 { error: 'classes.needsMigration' } (svetainė tada rodo pavyzdines klases).
declare(strict_types=1);

require __DIR__ . '/../_lib/classes.php';

require_method('GET');

try {
    // Mokykla (mokyklos erdvė /mokykla) naudoja tuos pačius failus ir mato tik savo klases.
    // Administratorius gali atidaryti erdvę – jam klasių sąrašas tiesiog tuščias.
    $user = require_role('teacher', 'school', 'admin');
    require_classes_table();
    // Nepatvirtintas mokytojas mokinių nemato (svetainė tada rodo pavyzdines klases ir pranešimą).
    if ($user['role'] === 'teacher' && !teacher_approved((int) $user['id'])) {
        json_response(['ok' => false, 'error' => 'tch.notApproved'], 403);
    }
    // Nepatvirtintai mokyklai (ar kai komanda patvirtinimą atšaukė) – tuščias sąrašas.
    if ($user['role'] === 'school' && !school_approved((int) $user['id'])) {
        json_response(['ok' => true, 'classes' => []]);
    }
    json_response(['ok' => true, 'classes' => teacher_classes((int) $user['id'])]);
} catch (Throwable $error) {
    log_error('mokytojas/klases.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
