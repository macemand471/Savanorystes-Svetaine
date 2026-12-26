<?php
// GET /api/mokinys/skelbimai.php – mokytojo skelbimai mokinio klasei, naujausi viršuje.
// Atsakymas: { ok: true, announcements: [{ id, classId, text, date }] }.
// Mokinys mato tik savo klasės skelbimus. Be klasės ar kol nepaleista migracija 014 – tuščias sąrašas.
declare(strict_types=1);

require __DIR__ . '/../_lib/announcements.php';
require __DIR__ . '/../_lib/email_verification.php';

require_method('GET');

try {
    $user = require_verified_student();
    if (!announcements_ready()) {
        json_response(['ok' => true, 'announcements' => []]);
    }
    json_response(['ok' => true, 'announcements' => student_announcements((int) $user['id'])]);
} catch (Throwable $error) {
    log_error('mokinys/skelbimai.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
