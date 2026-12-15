<?php
// GET /api/mokinys/mokyklos-veiklos.php – dar neprasidėjusios mokyklos veiklos mokinio klasei.
// Atsakymas: { ok: true, activities: [{ id, title, date, time, hours, spotsLeft, registered }] }.
// Mokinys mato tik savo klasės veiklas. Be klasės ar kol nepaleista migracija 011 – tuščias sąrašas.
declare(strict_types=1);

require __DIR__ . '/../_lib/school_activities.php';

require_method('GET');

try {
    $user = require_role('student');
    if (!school_activities_ready()) {
        json_response(['ok' => true, 'activities' => []]);
    }
    [$notStarted, $now] = school_activity_not_started_sql();
    $stmt = db()->prepare(
        'SELECT a.id, a.title, a.activity_date, ' . school_activity_time_column() . ', a.hours, a.spots,
                (SELECT COUNT(*) FROM school_activity_registrations r WHERE r.activity_id = a.id) AS taken,
                EXISTS (SELECT 1 FROM school_activity_registrations r
                        WHERE r.activity_id = a.id AND r.student_id = s.user_id) AS registered
         FROM students s
         JOIN school_activity_classes ac ON ac.class_id = s.class_id
         JOIN school_activities a ON a.id = ac.activity_id
         WHERE s.user_id = ? AND a.cancelled_at IS NULL AND ' . $notStarted . '
         ORDER BY a.activity_date, start_time, a.id'
    );
    $stmt->execute([$user['id'], $now]);
    $activities = array_map(fn (array $row) => [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'date' => $row['activity_date'],
        'time' => school_activity_time_text($row['start_time']),
        'hours' => (float) $row['hours'],
        'spotsLeft' => max(0, (int) $row['spots'] - (int) $row['taken']),
        'registered' => (bool) $row['registered'],
    ], $stmt->fetchAll());
    json_response(['ok' => true, 'activities' => $activities]);
} catch (Throwable $error) {
    log_error('mokinys/mokyklos-veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
