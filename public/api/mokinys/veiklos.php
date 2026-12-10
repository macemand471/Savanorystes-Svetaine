<?php
// GET /api/mokinys/veiklos.php – prisijungusio mokinio veiklos, į kurias jis užsirašė, ir jų būsena.
// Atsakymas: { ok: true, activities: [{ id, title, organization, date, time, address, district,
//   hours, status: 'registered' | 'confirmed' | 'rejected', upcoming: true | false }] }.
// Mokinys mato tik savo registracijas.
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';

require_method('GET');

try {
    $user = require_role('student');
    if (!has_migration('006_veiklos') || !has_migration('007_valandos')) {
        json_response(['ok' => true, 'activities' => []]);
    }
    $stmt = db()->prepare(
        'SELECT a.id, a.title, a.activity_date, a.start_time, a.address, a.district, a.hours AS planned,
                a.cancelled_at, o.name AS organization, r.status, r.hours,
                TIMESTAMP(a.activity_date, a.start_time) > ? AS upcoming
         FROM activity_registrations r
         JOIN activities a ON a.id = r.activity_id
         JOIN organizations o ON o.id = a.organization_id
         WHERE r.student_id = ?
         ORDER BY a.activity_date DESC, a.start_time DESC'
    );
    $stmt->execute([date('Y-m-d H:i:s'), $user['id']]);
    $activities = array_map(fn (array $row) => [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'organization' => $row['organization'],
        'date' => $row['activity_date'],
        'time' => substr($row['start_time'], 0, 5),
        'address' => $row['address'],
        'district' => $row['district'],
        // Patvirtintos valandos, o kol nepatvirtinta – kiek žada veikla.
        'hours' => (float) ($row['hours'] ?? $row['planned']),
        'status' => $row['status'],
        'upcoming' => (bool) $row['upcoming'],
        'cancelled' => $row['cancelled_at'] !== null,
    ], $stmt->fetchAll());
    json_response(['ok' => true, 'activities' => $activities]);
} catch (Throwable $error) {
    error_log('mokinys/veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
