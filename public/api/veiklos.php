<?php
// GET /api/veiklos.php – viešas veiklų sąrašas veiklų puslapiui ir pagrindinio puslapio žemėlapiui.
// Rodome tik paskelbtas, neatšauktas, dar neprasidėjusias veiklas ir tik tų organizacijų,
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
    // Kiek vietų dar laisva: veiklos vietos minus užsirašę mokiniai (lentelė iš migracijos 007).
    $taken = has_migration('007_valandos')
        ? '(SELECT COUNT(*) FROM activity_registrations r WHERE r.activity_id = a.id)'
        : '0';
    $stmt = db()->prepare(
        "SELECT a.*, o.name AS organization, $taken AS taken
         FROM activities a
         JOIN organizations o ON o.id = a.organization_id
         WHERE a.status = 'published'
           AND a.cancelled_at IS NULL
           AND TIMESTAMP(a.activity_date, a.start_time) > ?
           AND o.approved_at IS NOT NULL
         ORDER BY a.activity_date, a.start_time
         LIMIT 500"
    );
    $stmt->execute([date('Y-m-d H:i:s')]); // Vilniaus laikas; NOW() būtų duomenų bazės serverio laikas
    $activities = array_map(
        fn (array $row) => activity_json($row) + [
            'organization' => $row['organization'],
            'spotsLeft' => max(0, (int) $row['spots'] - (int) $row['taken']),
        ],
        $stmt->fetchAll()
    );
    json_response(['ok' => true, 'activities' => $activities]);
} catch (Throwable $error) {
    log_error('veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 503);
}
