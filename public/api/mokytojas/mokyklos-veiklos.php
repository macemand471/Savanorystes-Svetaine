<?php
// GET /api/mokytojas/mokyklos-veiklos.php – prisijungusio mokytojo sukurtos mokyklos veiklos.
// Atsakymas: { ok: true, activities: [{ id, title, date, hours, spots, registered, classIds, cancelled }] }
// Kol nepaleista migracija 011 – 409 { error: 'tch.needsMigration' }.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_activities.php';

require_method('GET');

try {
    // Administratorius gali atidaryti mokytojo erdvę – jam sąrašas tiesiog tuščias.
    $user = require_role('teacher', 'admin');
    require_school_activities_table();
    json_response(['ok' => true, 'activities' => teacher_school_activities((int) $user['id'])]);
} catch (Throwable $error) {
    error_log('mokytojas/mokyklos-veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
