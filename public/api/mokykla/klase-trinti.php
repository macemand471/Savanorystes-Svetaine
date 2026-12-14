<?php
// POST /api/mokykla/klase-trinti.php – mokykla ištrina klasę. Užklausa: { classId: 3 }
// Mokykla gali ištrinti savo klasę arba patvirtinto savo mokytojo klasę (school_can_delete_class()).
// Mokiniai lieka su paskyromis ir valandomis, tik nebebūna jokioje klasėje.
// Atsakymas: { ok: true } arba 404, jei tokios klasės šiai mokyklai nėra (pvz., kitos mokyklos).
// Nepatvirtinta mokykla – 403 { error: 'sch.notApproved' }.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_teachers.php';

require_method('POST');
require_csrf();

try {
    $user = require_role('school');
    require_classes_table();
    $school = require_approved_school($user);
    $classId = read_json_body()['classId'] ?? null;
    if (!is_int($classId)) {
        json_response(['ok' => false], 422);
    }
    if (!school_can_delete_class($school, (int) $user['id'], $classId)) {
        json_response(['ok' => false], 404);
    }
    delete_class($classId);
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('mokykla/klase-trinti.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
