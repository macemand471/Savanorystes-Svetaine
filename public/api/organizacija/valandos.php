<?php
// GET /api/organizacija/valandos.php – įvykusios organizacijos veiklos ir jų dalyviai valandoms tvirtinti.
// Atsakymas: { ok: true, activities: [{ ...veikla, participants: [{ id, name, status, hours, decision }] }],
//   needsRules }. needsRules – organizacija dar nesutiko su tvirtinimo taisyklėmis (taisykles.php).
// Rodomos tik paskutinių 12 mėn. veiklos: ilgiau organizacija mokinių vardų nemato (privatumo politika).
// Organizacija mato tik savo veiklų registracijas. Administratorius gali atidaryti puslapį, bet veiklų neturi.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';

require_method('GET');

try {
    $user = require_role('organization', 'admin');
    if (!has_migration('006_veiklos') || !has_migration('007_valandos')) {
        json_response(['ok' => true, 'activities' => [], 'needsMigration' => true]);
    }
    $organizationId = organization_id_for($user);
    // Atmestai ar dar nepatvirtintai organizacijai mokinių vardų nerodome.
    if ($organizationId === null || !organization_is_approved($organizationId)) {
        json_response(['ok' => true, 'activities' => []]);
    }

    // Veiklos, kurios jau įvyko arba vyksta šiandien (naujausios viršuje).
    $stmt = db()->prepare(
        "SELECT * FROM activities
         WHERE organization_id = ? AND status = 'published' AND cancelled_at IS NULL
           AND activity_date BETWEEN ? AND ?
         ORDER BY activity_date DESC, start_time DESC"
    );
    $since = volunteers_visible_since();
    $stmt->execute([$organizationId, $since, date('Y-m-d')]);
    $activities = $stmt->fetchAll();

    // Visų šių veiklų dalyviai viena užklausa, tada sudedame juos prie veiklų.
    $stmt = db()->prepare(
        'SELECT r.id, r.activity_id, r.status, r.hours, u.first_name, u.last_name,
                UNIX_TIMESTAMP(r.decided_at) AS decided_ts,
                d.first_name AS decider_first_name, d.last_name AS decider_last_name
         FROM activity_registrations r
         JOIN activities a ON a.id = r.activity_id
         JOIN users u ON u.id = r.student_id
         LEFT JOIN users d ON d.id = r.decided_by
         WHERE a.organization_id = ? AND a.activity_date >= ?
         ORDER BY u.last_name, u.first_name'
    );
    $stmt->execute([$organizationId, $since]);
    $byActivity = [];
    foreach ($stmt->fetchAll() as $row) {
        $byActivity[(int) $row['activity_id']][] = participant_json($row);
    }

    $result = array_map(function (array $row) use ($byActivity): array {
        $participants = $byActivity[(int) $row['id']] ?? [];
        return org_activity_json($row, count($participants)) + ['participants' => $participants];
    }, $activities);
    json_response([
        'ok' => true,
        'activities' => $result,
        'needsRules' => needs_rules($organizationId),
    ]);
} catch (Throwable $error) {
    log_error('organizacija/valandos.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
