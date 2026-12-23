<?php
// GET /api/organizacija/savanoriai.php – organizacijos savanorių sąrašas (savanorių CRM).
// Savanoris = mokinys, užsiregistravęs bent į vieną šios organizacijos veiklą per paskutinius 12 mėnesių.
// Atsakymas: { ok: true, keepMonths: 12, volunteers: [{ key, name, grade, hours, history: [...] }] }.
//
// Privatumas (BDAR): rodome tik tai, ką platforma jau turi – vardą, pavardę, klasę ir dalyvavimą
// šios organizacijos veiklose. El. pašto, gimimo metų, mokyklos ar tėvų kontaktų NERODOME.
// Senesni nei 12 mėn. įrašai į sąrašą nepatenka, todėl savanoris pats „dingsta“ po metų be veiklų.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';

/** Kiek mėnesių organizacija mato savanorį po paskutinės jo veiklos. */
const VOLUNTEER_KEEP_MONTHS = 12;

require_method('GET');

try {
    $user = require_role('organization', 'admin');
    if (!has_migration('006_veiklos') || !has_migration('007_valandos')) {
        json_response(['ok' => true, 'volunteers' => [], 'needsMigration' => true]);
    }
    $organizationId = organization_id_for($user);
    // Atmestai ar dar nepatvirtintai organizacijai mokinių vardų nerodome.
    if ($organizationId === null || !organization_is_approved($organizationId)) {
        json_response(['ok' => true, 'volunteers' => [], 'keepMonths' => VOLUNTEER_KEEP_MONTHS]);
    }

    // Klasė saugoma lentelėje students (migracija 008). Kol jos nėra – klasės nerodome.
    $hasStudents = has_migration('008_mokiniai');
    $gradeColumn = $hasStudents ? 's.grade' : 'NULL';
    $studentsJoin = $hasStudents ? 'LEFT JOIN students s ON s.user_id = u.id' : '';

    $since = date('Y-m-d', strtotime('-' . VOLUNTEER_KEEP_MONTHS . ' months'));
    // Tik paskelbtos, neatšauktos šios organizacijos veiklos per paskutinius 12 mėn. (ir būsimos).
    $stmt = db()->prepare(
        "SELECT r.student_id, r.status, r.hours, u.first_name, u.last_name, $gradeColumn AS grade,
                a.title, a.activity_date, a.hours AS activity_hours
         FROM activity_registrations r
         JOIN activities a ON a.id = r.activity_id
         JOIN users u ON u.id = r.student_id
         $studentsJoin
         WHERE a.organization_id = ? AND a.status = 'published' AND a.cancelled_at IS NULL
           AND a.activity_date >= ?
         ORDER BY a.activity_date DESC, a.start_time DESC"
    );
    $stmt->execute([$organizationId, $since]);

    json_response([
        'ok' => true,
        'keepMonths' => VOLUNTEER_KEEP_MONTHS,
        'volunteers' => group_volunteers($stmt->fetchAll(), date('Y-m-d')),
    ]);
} catch (Throwable $error) {
    log_error('organizacija/savanoriai.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/**
 * Sudeda registracijas pagal mokinį: vienas savanoris – viena eilutė su jo veiklų istorija.
 * Eilutės jau surikiuotos nuo naujausios veiklos, todėl ir istorija bus nuo naujausios.
 * Vidinio mokinio ID naršyklei neduodame: key – tik eilės numeris šiame atsakyme.
 */
function group_volunteers(array $rows, string $today): array
{
    $byStudent = [];
    foreach ($rows as $row) {
        $id = (int) $row['student_id'];
        if (!isset($byStudent[$id])) {
            $byStudent[$id] = [
                'key' => count($byStudent) + 1,
                'name' => trim($row['first_name'] . ' ' . $row['last_name']),
                'grade' => $row['grade'] === null ? null : (int) $row['grade'],
                'history' => [],
            ];
        }
        $byStudent[$id]['history'][] = [
            'title' => $row['title'],
            'date' => $row['activity_date'],
            'state' => registration_state($row['status'], $row['activity_date'], $today),
            'hours' => $row['hours'] === null ? null : (float) $row['hours'],
        ];
    }
    return array_values($byStudent);
}

/**
 * Viena registracija organizacijos akimis:
 * attended – valandos patvirtintos, missed – atmesta (neatėjo), waiting – veikla įvyko, bet dar
 * nepatvirtinta, upcoming – užsiregistravo į būsimą veiklą.
 */
function registration_state(string $status, string $date, string $today): string
{
    if ($status === 'confirmed') {
        return 'attended';
    }
    if ($status === 'rejected') {
        return 'missed';
    }
    return $date <= $today ? 'waiting' : 'upcoming';
}
