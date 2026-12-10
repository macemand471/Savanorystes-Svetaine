<?php
// Bendros funkcijos organizacijos veiklų API failams (api/organizacija/).
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/activity.php';

/** Prisijungusios organizacijos ID (organizations.id) arba null, jei įrašo nėra. */
function organization_id_for(array $user): ?int
{
    $stmt = db()->prepare('SELECT id FROM organizations WHERE user_id = ?');
    $stmt->execute([$user['id']]);
    $id = $stmt->fetchColumn();
    return $id === false ? null : (int) $id;
}

/** Sustabdo užklausą (409), kol serveryje nepaleista veiklų migracija. */
function require_activities_table(): void
{
    if (!has_migration('006_veiklos')) {
        json_response(['ok' => false, 'error' => 'org.needsMigration'], 409);
    }
}

/**
 * Veikla organizacijos skydeliui: kaip viešame sąraše ir dar būsena.
 * status: 'draft' (juodraštis), 'upcoming' (paskelbta, dar neįvyko) arba 'past' (įvyko).
 */
function org_activity_json(array $row): array
{
    $status = $row['status'] === 'draft'
        ? 'draft'
        : ($row['activity_date'] < date('Y-m-d') ? 'past' : 'upcoming');
    return activity_json($row) + [
        'status' => $status,
        'cancelled' => $row['cancelled_at'] !== null,
        'registered' => 0, // registracijų į veiklas dar nėra
    ];
}

/** Viena šios organizacijos veikla arba null (svetimos veiklos nerandamos). */
function find_org_activity(int $activityId, int $organizationId): ?array
{
    $stmt = db()->prepare('SELECT * FROM activities WHERE id = ? AND organization_id = ?');
    $stmt->execute([$activityId, $organizationId]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}
