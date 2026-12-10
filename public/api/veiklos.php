<?php
// GET /api/veiklos.php – viešas veiklų sąrašas veiklų puslapiui ir pagrindinio puslapio žemėlapiui.
// Rodome tik paskelbtas, neatšauktas, dar neįvykusias veiklas ir tik tų organizacijų,
// kurias patvirtino komanda. Prisijungti nereikia.
declare(strict_types=1);

require __DIR__ . '/_lib/db.php';
require __DIR__ . '/_lib/response.php';
require __DIR__ . '/_lib/activity.php';

require_method('GET');

try {
    // Kol serveryje nepaleista migracija 006, veiklų lentelės nėra – grąžiname tuščią sąrašą.
    if (!has_migration('006_veiklos')) {
        json_response(['ok' => true, 'activities' => []]);
    }
    $rows = db()->query(
        "SELECT a.*, o.name AS organization
         FROM activities a
         JOIN organizations o ON o.id = a.organization_id
         WHERE a.status = 'published'
           AND a.cancelled_at IS NULL
           AND a.activity_date >= CURDATE()
           AND o.approved_at IS NOT NULL
         ORDER BY a.activity_date, a.start_time
         LIMIT 500"
    )->fetchAll();
    $activities = array_map(
        fn (array $row) => activity_json($row) + ['organization' => $row['organization']],
        $rows
    );
    json_response(['ok' => true, 'activities' => $activities]);
} catch (Throwable $error) {
    error_log('veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 503);
}
