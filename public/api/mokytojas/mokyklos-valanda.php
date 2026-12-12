<?php
// POST /api/mokytojas/mokyklos-valanda.php – mokytojas patvirtina arba atmeta mokinio valandas
// už savo mokyklos veiklą:  { action: 'confirm' | 'reject', id: 7 }  (id – registracijos ID).
// Galima tik nuo veiklos dienos, tik neatšauktai veiklai ir tik dar nepatvirtintai registracijai.
// Patvirtinus valandos nukopijuojamos iš veiklos – mokytojas jų pakeisti negali.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_activities.php';
require __DIR__ . '/../_lib/mail_events.php';

require_method('POST');
require_csrf();

try {
    $user = require_class_owner(); // mokytojas arba patvirtinta mokykla
    require_school_activities_table();
    $input = read_json_body();
    $action = $input['action'] ?? '';
    $id = $input['id'] ?? null;
    if (!is_int($id) || ($action !== 'confirm' && $action !== 'reject')) {
        json_response(['ok' => false], 422);
    }

    // Vienu UPDATE patikriname viską: veikla šio mokytojo, jau įvyko (ar vyksta šiandien),
    // neatšaukta, o registracija dar laukia sprendimo.
    $stmt = db()->prepare(
        "UPDATE school_activity_registrations r
         JOIN school_activities a ON a.id = r.activity_id
         SET r.status = ?, r.hours = IF(? = 'confirmed', a.hours, NULL), r.decided_at = NOW()
         WHERE r.id = ? AND a.teacher_id = ? AND r.status = 'registered'
           AND a.cancelled_at IS NULL AND a.activity_date <= ?"
    );
    $status = $action === 'confirm' ? 'confirmed' : 'rejected';
    $stmt->execute([$status, $status, $id, $user['id'], date('Y-m-d')]);
    if ($stmt->rowCount() === 0) {
        json_response(['ok' => false], 404);
    }
    notify_school_hours_decided($id);
    json_response(['ok' => true]);
} catch (Throwable $error) {
    error_log('mokytojas/mokyklos-valanda.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
