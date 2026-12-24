<?php
// GET /api/organizacija/dalyviai.php?id=5 – viena organizacijos veikla ir į ją užsirašę mokiniai.
// Atsakymas: { ok: true, activity: {...}, participants: [{ id, name, grade, status, hours, decision }],
//   hidden, canDecide, needsRules }.
// hidden – kodėl dalyvių nerodome (žr. participants_hidden) arba null. canDecide – ar jau galima tvirtinti
// valandas (valanda.php tikrina tą patį). Svetima ar nesanti veikla – 404.
//
// Privatumas: tik vardas, pavardė ir klasė. El. pašto, gimimo metų ar mokyklos nerodome.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';

require_method('GET');

try {
    $user = require_role('organization', 'admin');
    require_activities_table();
    $organizationId = organization_id_for($user);
    $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
    $activity = $organizationId !== null && is_int($id) ? find_org_activity($id, $organizationId) : null;
    if ($activity === null) {
        json_response(['ok' => false], 404);
    }

    $hidden = participants_hidden($activity, $organizationId);
    $registered = registration_counts($organizationId)[$id] ?? 0;
    json_response([
        'ok' => true,
        'activity' => org_activity_json($activity, $registered),
        'participants' => $hidden === null ? activity_participants($id) : [],
        'hidden' => $hidden,
        'canDecide' => $hidden === null && find_finished_activity($id, $organizationId) !== null,
        'needsRules' => needs_rules($organizationId),
    ]);
} catch (Throwable $error) {
    log_error('organizacija/dalyviai.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Kodėl šios veiklos dalyvių rodyti negalima, arba null, jei galima. */
function participants_hidden(array $activity, int $organizationId): ?string
{
    if (!has_migration('007_valandos')) {
        return 'migration';
    }
    if (!organization_is_approved($organizationId)) {
        return 'notApproved';
    }
    if ($activity['status'] === 'draft') {
        return 'draft';
    }
    if ($activity['cancelled_at'] !== null) {
        return 'cancelled';
    }
    return $activity['activity_date'] < volunteers_visible_since() ? 'old' : null;
}

/** Į veiklą užsirašę mokiniai pagal pavardę. Klasė – iš lentelės students (migracija 008). */
function activity_participants(int $activityId): array
{
    $hasStudents = has_migration('008_mokiniai');
    $gradeColumn = $hasStudents ? 's.grade' : 'NULL';
    $studentsJoin = $hasStudents ? 'LEFT JOIN students s ON s.user_id = u.id' : '';
    $stmt = db()->prepare(
        "SELECT r.id, r.status, r.hours, u.first_name, u.last_name, $gradeColumn AS grade,
                UNIX_TIMESTAMP(r.decided_at) AS decided_ts,
                d.first_name AS decider_first_name, d.last_name AS decider_last_name
         FROM activity_registrations r
         JOIN users u ON u.id = r.student_id
         $studentsJoin
         LEFT JOIN users d ON d.id = r.decided_by
         WHERE r.activity_id = ?
         ORDER BY u.last_name, u.first_name"
    );
    $stmt->execute([$activityId]);
    return array_map(
        fn (array $row) => participant_json($row)
            + ['grade' => $row['grade'] === null ? null : (int) $row['grade']],
        $stmt->fetchAll()
    );
}
