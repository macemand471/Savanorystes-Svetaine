<?php
// GET /api/mokinys/veiklos.php – prisijungusio mokinio veiklos, į kurias jis užsirašė, ir jų būsena.
// Atsakymas: { ok: true, activities: [{ id, title, organization, date, time, address, district,
//   hours, status: 'registered' | 'confirmed' | 'rejected', upcoming: true | false, source }] }.
// source: 'organization' – organizacijos veikla, 'school' – mokytojo mokyklos veikla (migracija 011).
// currentYear: ar veikla vyko einamaisiais mokslo metais (tik tokios valandos skaičiuojamos į normą).
// Mokinys mato tik savo registracijas.
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';
require __DIR__ . '/../_lib/school_activities.php';
require_once __DIR__ . '/../_lib/school_year.php';

require_method('GET');

try {
    $user = require_verified_student();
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
        'source' => 'organization',
    ], $stmt->fetchAll());
    $activities = array_merge($activities, school_registrations((int) $user['id']));
    $yearStart = school_year_start();
    foreach ($activities as &$activity) {
        $activity['currentYear'] = $activity['date'] >= $yearStart;
    }
    unset($activity);
    // Naujausios viršuje (organizacijų ir mokyklos veiklos kartu).
    usort($activities, fn (array $a, array $b) => strcmp($b['date'] . $b['time'], $a['date'] . $a['time']));
    json_response(['ok' => true, 'activities' => $activities]);
} catch (Throwable $error) {
    log_error('mokinys/veiklos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Mokinio mokyklos veiklos (užsirašė, patvirtinta ar atmesta). Kol nepaleista 011 – tuščias sąrašas. */
function school_registrations(int $studentId): array
{
    if (!school_activities_ready()) {
        return [];
    }
    [$notStarted, $now] = school_activity_not_started_sql();
    $stmt = db()->prepare(
        'SELECT a.id, a.title, a.activity_date, ' . school_activity_time_column() . ",
                a.hours AS planned, a.cancelled_at, r.status, r.hours, $notStarted AS upcoming
         FROM school_activity_registrations r
         JOIN school_activities a ON a.id = r.activity_id
         WHERE r.student_id = ?"
    );
    $stmt->execute([$now, $studentId]);
    return array_map(fn (array $row) => [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'organization' => '',
        'date' => $row['activity_date'],
        'time' => school_activity_time_text($row['start_time']) ?? '',
        'address' => '',
        'district' => '',
        'hours' => (float) ($row['hours'] ?? $row['planned']),
        'status' => $row['status'],
        'upcoming' => (bool) $row['upcoming'],
        'cancelled' => $row['cancelled_at'] !== null,
        'source' => 'school',
    ], $stmt->fetchAll());
}
