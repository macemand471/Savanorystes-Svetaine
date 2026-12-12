<?php
// GET /api/organizacija/veiklos.php – prisijungusios organizacijos veiklos (ir juodraščiai).
// Organizacija mato tik savo veiklas. Administratorius gali atidaryti skydelį, bet savo veiklų neturi.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';

require_method('GET');

try {
    $user = require_role('organization', 'admin');
    if (!has_migration('006_veiklos')) {
        json_response(['ok' => true, 'activities' => [], 'needsMigration' => true]);
    }
    $organizationId = organization_id_for($user);
    if ($organizationId === null) {
        json_response(['ok' => true, 'activities' => []]);
    }
    $stmt = db()->prepare(
        'SELECT * FROM activities WHERE organization_id = ? ORDER BY activity_date, start_time'
    );
    $stmt->execute([$organizationId]);
    $counts = registration_counts($organizationId);
    $activities = array_map(
        fn (array $row) => org_activity_json($row, $counts[(int) $row['id']] ?? 0),
        $stmt->fetchAll()
    );
    json_response(['ok' => true, 'activities' => $activities]);
} catch (Throwable $error) {
    error_log('organizacija/veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
