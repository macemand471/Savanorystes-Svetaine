<?php
// POST /api/organizacija/valanda.php – organizacija patvirtina arba atmeta mokinio valandas. Užklausa:
//   { action: 'confirm' | 'reject' | 'undo', id: 12 }   vienas dalyvis (registracijos id)
//   { action: 'confirmAll', activityId: 5 }             visi dar nepatvirtinti veiklos dalyviai
// Atsakymas: { ok: true, decision: { at, by } | null } (kas ir kada nusprendė, „undo“ atveju null).
// Tvirtinti gali TIK komandos patvirtinta organizacija ir tik savo įvykusių (ar šiandien vykstančių), neatšauktų veiklų dalyvius. Prieš pirmą patvirtinimą ji turi sutikti su
// taisyklėmis (taisykles.php), kitaip – 409 rulesRequired.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';
require __DIR__ . '/../_lib/mail_events.php';

const HOURS_ACTIONS = ['confirm', 'reject', 'undo', 'confirmAll'];

require_method('POST');
require_csrf();

try {
    $user = require_role('organization');
    require_registrations_table();
    $organizationId = organization_id_for($user);
    if ($organizationId === null) {
        json_response(['ok' => false, 'error' => 'role'], 403);
    }
    if (!organization_is_approved($organizationId)) {
        json_response(['ok' => false, 'error' => 'notApproved'], 403);
    }

    $input = read_json_body();
    $action = $input['action'] ?? '';
    if (!in_array($action, HOURS_ACTIONS, true)) {
        json_response(['ok' => false], 422);
    }
    if (in_array($action, ['confirm', 'confirmAll'], true) && needs_rules($organizationId)) {
        json_response(['ok' => false, 'error' => 'rulesRequired'], 409);
    }
    $decision = decision_json(time(), $user['first_name'], $user['last_name']);

    if ($action === 'confirmAll') {
        $activityId = $input['activityId'] ?? null;
        $activity = is_int($activityId) ? find_finished_activity($activityId, $organizationId) : null;
        if ($activity === null) {
            json_response(['ok' => false], 404); // nėra, ne šios organizacijos arba dar neįvyko
        }
        // Kurie dalyviai dar laukia – jiems po patvirtinimo išsiųsime laiškus.
        // FOR UPDATE – kad tarp šios užklausos ir patvirtinimo sąrašas nepasikeistų.
        db()->beginTransaction();
        $waiting = db()->prepare(
            "SELECT id FROM activity_registrations WHERE activity_id = ? AND status = 'registered' FOR UPDATE"
        );
        $waiting->execute([$activityId]);
        $waitingIds = $waiting->fetchAll(PDO::FETCH_COLUMN);
        db()->prepare(
            "UPDATE activity_registrations
             SET status = 'confirmed', hours = ?, decided_at = NOW(), decided_by = ?
             WHERE activity_id = ? AND status = 'registered'"
        )->execute([$activity['hours'], $user['id'], $activityId]);
        log_hours_decision($waitingIds, (int) $user['id'], 'confirmed', $activity['hours']);
        db()->commit();
        notify_hours_decided($waitingIds);
        json_response(['ok' => true, 'decision' => $decision]);
    }

    $registrationId = $input['id'] ?? null;
    $registration = is_int($registrationId) ? find_registration($registrationId) : null;
    $activity = $registration === null
        ? null
        : find_finished_activity((int) $registration['activity_id'], $organizationId);
    if ($activity === null) {
        json_response(['ok' => false], 404);
    }
    db()->beginTransaction();
    decide($action, $registrationId, $activity, (int) $user['id']);
    db()->commit();
    notify_hours_decided([$registrationId]); // „undo“ atveju laiško nėra
    json_response(['ok' => true, 'decision' => $action === 'undo' ? null : $decision]);
} catch (Throwable $error) {
    log_error('organizacija/valanda.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

function find_registration(int $id): ?array
{
    $stmt = db()->prepare('SELECT id, activity_id FROM activity_registrations WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/** Patvirtina (valandos nukopijuojamos iš veiklos), atmeta arba grąžina į „laukia“ ir įrašo tai į istoriją. */
function decide(string $action, int $id, array $activity, int $userId): void
{
    if ($action === 'undo') {
        db()->prepare(
            "UPDATE activity_registrations
             SET status = 'registered', hours = NULL, decided_at = NULL, decided_by = NULL
             WHERE id = ?"
        )->execute([$id]);
        log_hours_decision([$id], $userId, 'undone');
        return;
    }
    $confirmed = $action === 'confirm';
    db()->prepare(
        'UPDATE activity_registrations
         SET status = ?, hours = ?, decided_at = NOW(), decided_by = ?
         WHERE id = ?'
    )->execute([$confirmed ? 'confirmed' : 'rejected', $confirmed ? $activity['hours'] : null, $userId, $id]);
    log_hours_decision(
        [$id],
        $userId,
        $confirmed ? 'confirmed' : 'rejected',
        $confirmed ? $activity['hours'] : null
    );
}
