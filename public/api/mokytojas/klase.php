<?php
// POST /api/mokytojas/klase.php – mokytojas kuria arba keičia savo klasę. Užklausa:
//   { action: 'create', name: '7b' }                                       nauja klasė su kodu
//   { action: 'update', id: 3, name, requiredHours: 10, description: '' }  pakeisti
// Atsakymas: { ok: true, class: {...} } arba { ok: false, errors: { laukas: 'i18n raktas' } }.
// Kodą sugeneruoja serveris. Mokytojas gali keisti tik savo klases.
// Naujas klases kuria TIK mokytojai. Mokykla gali tvarkyti anksčiau sukurtas savo klases, bet naujų nekuria
// (403 { error: 'classes.teacherOnly' }).
declare(strict_types=1);

require __DIR__ . '/../_lib/classes.php';

require_method('POST');
require_csrf();

try {
    $user = require_class_owner(); // mokytojas arba patvirtinta mokykla
    require_classes_table();
    $teacherId = (int) $user['id'];
    $input = read_json_body();
    $action = $input['action'] ?? '';

    if ($action === 'create') {
        if ($user['role'] !== 'teacher') {
            json_response(['ok' => false, 'error' => 'classes.teacherOnly'], 403);
        }
        [$errors, $fields] = validate_class($input, false);
        if ($errors) {
            json_response(['ok' => false, 'errors' => $errors], 422);
        }
        $id = create_class($teacherId, $fields['name']);
    } elseif ($action === 'update') {
        $id = $input['id'] ?? null;
        if (!is_int($id) || find_teacher_class($id, $teacherId) === null) {
            json_response(['ok' => false], 404); // nėra arba ne šio mokytojo
        }
        [$errors, $fields] = validate_class($input, true);
        if ($errors) {
            json_response(['ok' => false, 'errors' => $errors], 422);
        }
        db()->prepare(
            'UPDATE classes SET name = ?, required_hours = ?, description = ?
             WHERE id = ? AND teacher_id = ?'
        )->execute([$fields['name'], $fields['requiredHours'], $fields['description'], $id, $teacherId]);
    } else {
        json_response(['ok' => false], 422);
    }

    json_response(['ok' => true, 'class' => class_json(find_teacher_class($id, $teacherId))]);
} catch (Throwable $error) {
    log_error('mokytojas/klase.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
