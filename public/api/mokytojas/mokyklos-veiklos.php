<?php
// GET /api/mokytojas/mokyklos-veiklos.php – prisijungusio mokytojo sukurtos mokyklos veiklos.
// Atsakymas: { ok: true, activities: [{ id, title, date, hours, spots, registered, classIds, schoolWide, cancelled }],
//   classes: [{ id, name, initials }] } – klasės, kurioms galima skirti veiklą (ir kitų mokyklos mokytojų).
// canSchoolWide – ar rodyti jungiklį „visai mokyklai“ (patvirtintai mokyklai ir jos mokytojui, kai paleista migracija 022).
// Mokyklai dar teacherActivities: jos patvirtintų mokytojų veiklos (tik peržiūrai, su mokytojo vardu teacher).
// Kol nepaleista migracija 011 – 409 { error: 'tch.needsMigration' }.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_activities.php';

require_method('GET');

try {
    // Mokykla (mokyklos erdvė /mokykla) naudoja tuos pačius failus ir mato tik savo klases.
    // Administratorius gali atidaryti erdvę – jam sąrašas tiesiog tuščias.
    $user = require_role('teacher', 'school', 'admin');
    require_school_activities_table();
    json_response([
        'ok' => true,
        'activities' => teacher_school_activities((int) $user['id']),
        'classes' => $user['role'] === 'admin' ? [] : activity_class_choices($user),
        'canSchoolWide' => can_create_school_wide($user),
        'teacherActivities' => school_teachers_activities($user),
    ]);
} catch (Throwable $error) {
    log_error('mokytojas/mokyklos-veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
