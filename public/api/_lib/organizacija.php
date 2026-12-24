<?php
// Bendros funkcijos organizacijos veiklų API failams (api/organizacija/).
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/activity.php';

/** Kiek mėnesių po veiklos organizacija mato jos dalyvius (taip parašyta ir privatumo politikoje). */
const VOLUNTEER_KEEP_MONTHS = 12;

/** Seniausia veiklos data, kurios dalyvius organizacija dar mato. */
function volunteers_visible_since(): string
{
    return date('Y-m-d', strtotime('-' . VOLUNTEER_KEEP_MONTHS . ' months'));
}

/** Prisijungusios organizacijos ID (organizations.id) arba null, jei įrašo nėra. */
function organization_id_for(array $user): ?int
{
    $stmt = db()->prepare('SELECT id FROM organizations WHERE user_id = ?');
    $stmt->execute([$user['id']]);
    $id = $stmt->fetchColumn();
    return $id === false ? null : (int) $id;
}

/** Ar komanda (admin) patvirtino organizaciją. Nepatvirtinta (ar atmesta) mokinių duomenų nemato. */
function organization_is_approved(int $organizationId): bool
{
    $stmt = db()->prepare('SELECT approved_at IS NOT NULL FROM organizations WHERE id = ?');
    $stmt->execute([$organizationId]);
    return (bool) $stmt->fetchColumn();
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
function org_activity_json(array $row, int $registered = 0): array
{
    $status = $row['status'] === 'draft'
        ? 'draft'
        : ($row['activity_date'] < date('Y-m-d') ? 'past' : 'upcoming');
    return activity_json($row) + [
        'status' => $status,
        'cancelled' => $row['cancelled_at'] !== null,
        'registered' => $registered,
    ];
}

/**
 * Kiek mokinių užsiregistravo į kiekvieną šios organizacijos veiklą: [veiklos id => skaičius].
 * Kol serveryje nepaleista migracija 007, registracijų lentelės nėra – grąžiname tuščią sąrašą.
 */
function registration_counts(int $organizationId): array
{
    if (!has_migration('007_valandos')) {
        return [];
    }
    $stmt = db()->prepare(
        "SELECT r.activity_id, COUNT(*) FROM activity_registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE a.organization_id = ? GROUP BY r.activity_id"
    );
    $stmt->execute([$organizationId]);
    return array_map('intval', $stmt->fetchAll(PDO::FETCH_KEY_PAIR));
}

/** Viena šios organizacijos veikla arba null (svetimos veiklos nerandamos). */
function find_org_activity(int $activityId, int $organizationId): ?array
{
    $stmt = db()->prepare('SELECT * FROM activities WHERE id = ? AND organization_id = ?');
    $stmt->execute([$activityId, $organizationId]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

// ---------- Valandų tvirtinimas (migracija 007) ----------

/** Sustabdo užklausą (409), kol serveryje nepaleistos veiklų ir registracijų migracijos. */
function require_registrations_table(): void
{
    if (!has_migration('006_veiklos') || !has_migration('007_valandos')) {
        json_response(['ok' => false, 'error' => 'hours.needsMigration'], 409);
    }
}

/**
 * Šios organizacijos veikla, po kurios jau galima tvirtinti valandas, arba null.
 * Tinka tik paskelbta, neatšaukta veikla, kuri jau įvyko arba vyksta šiandien, bet ne senesnė nei 12 mėn.
 * (senesnių dalyvių organizacija nebemato, todėl ir tvirtinti nebegali).
 */
function find_finished_activity(int $activityId, int $organizationId): ?array
{
    $stmt = db()->prepare(
        "SELECT * FROM activities
         WHERE id = ? AND organization_id = ? AND status = 'published'
           AND cancelled_at IS NULL AND activity_date BETWEEN ? AND ?"
    );
    $stmt->execute([$activityId, $organizationId, volunteers_visible_since(), date('Y-m-d')]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/** Dalyvis valandų puslapiui: tik vardas, pavardė ir būsena (el. pašto nerodome). */
function participant_json(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'name' => trim($row['first_name'] . ' ' . $row['last_name']),
        'status' => $row['status'],
        'hours' => $row['hours'] === null ? null : (float) $row['hours'],
        'decision' => $row['decided_ts'] === null
            ? null
            : decision_json((int) $row['decided_ts'], $row['decider_first_name'], $row['decider_last_name']),
    ];
}

/** Kas ir kada patvirtino ar atmetė. Laikas – UTC, naršyklė parodo jį vartotojo laiku. */
function decision_json(int $timestamp, ?string $firstName, ?string $lastName): array
{
    return [
        'at' => gmdate('Y-m-d\TH:i:s\Z', $timestamp),
        'by' => trim("$firstName $lastName"),
    ];
}

// ---------- Tvirtinimo taisyklės ir istorija (migracija 023) ----------

/** Ar organizacija dar turi sutikti su taisyklėmis. Be migracijos nėra kur įrašyti sutikimo, todėl neprašome. */
function needs_rules(int $organizationId): bool
{
    if (!has_migration('023_tvirtinimo_taisykles')) {
        return false;
    }
    $stmt = db()->prepare('SELECT rules_accepted_at IS NULL FROM organizations WHERE id = ?');
    $stmt->execute([$organizationId]);
    return (bool) $stmt->fetchColumn();
}

/** Įrašo sprendimą į istoriją: action – 'confirmed', 'rejected' arba 'undone'. */
function log_hours_decision(array $registrationIds, int $userId, string $action, mixed $hours = null): void
{
    if (!has_migration('023_tvirtinimo_taisykles')) {
        return;
    }
    $stmt = db()->prepare(
        'INSERT INTO hours_history (registration_id, user_id, action, hours) VALUES (?, ?, ?, ?)'
    );
    foreach ($registrationIds as $id) {
        $stmt->execute([$id, $userId, $action, $hours]);
    }
}
