<?php
// Laiškai mokiniams, kai organizacija ar mokytojas kažką pakeičia: perkelia, atšaukia ar atkuria veiklą,
// patvirtina ar atmeta valandas.
// Laiškai tik įrašomi į eilę (_lib/mail_queue.php) ir išsiunčiami, kai atsakymas jau grąžintas naršyklei.
declare(strict_types=1);

require_once __DIR__ . '/mail_queue.php';
require_once __DIR__ . '/school_activities.php';

/**
 * Laiško rakto pabaiga pagal laiką: ta pati veikla gali būti perkelta, atšaukta ar atkurta kelis kartus,
 * ir kiekvieną kartą mokinys turi gauti naują laišką.
 */
function mail_moment(): string
{
    return ':' . time();
}

/** Organizacijos veikla atšaukta – laiškas visiems užsirašiusiems. */
function notify_activity_cancelled(int $activityId): void
{
    $stmt = db()->prepare(
        "SELECT a.title, a.activity_date, a.start_time, r.student_id
         FROM activity_registrations r JOIN activities a ON a.id = r.activity_id
         WHERE a.id = ? AND r.status = 'registered'"
    );
    $stmt->execute([$activityId]);
    foreach ($stmt->fetchAll() as $row) {
        queue_mail((int) $row['student_id'], "cancelled:a$activityId:u{$row['student_id']}" . mail_moment(), 'cancelled', [
            'title' => $row['title'],
            'when' => mail_when($row['activity_date'], $row['start_time']),
        ], '/veiklos');
    }
}

/** Mokyklos veikla atšaukta – laiškas visiems užsirašiusiems. */
function notify_school_activity_cancelled(int $activityId): void
{
    $stmt = db()->prepare(
        "SELECT a.title, a.activity_date, " . school_activity_time_column() . ", r.student_id
         FROM school_activity_registrations r JOIN school_activities a ON a.id = r.activity_id
         WHERE a.id = ? AND r.status = 'registered'"
    );
    $stmt->execute([$activityId]);
    foreach ($stmt->fetchAll() as $row) {
        queue_mail((int) $row['student_id'], "cancelled:s$activityId:u{$row['student_id']}" . mail_moment(), 'cancelled', [
            'title' => $row['title'],
            'when' => mail_when($row['activity_date'], $row['start_time']),
        ], '/mokinys');
    }
}

/**
 * Organizacijos veikla perkelta (kita data, laikas ar vieta) – laiškas visiems užsirašiusiems.
 * $before – veiklos eilutė prieš pakeitimą. Jei nepasikeitė nei laikas, nei vieta, laiškų nėra.
 */
function notify_activity_changed(array $before): void
{
    $rows = activity_signups((int) $before['id']);
    if ($before['cancelled_at'] === null && $rows !== [] && activity_moved($before, $rows[0])) {
        queue_activity_mails($rows, 'changed', 'a');
    }
}

/** Atšaukta organizacijos veikla atkurta – laiškas visiems užsirašiusiems. */
function notify_activity_restored(int $activityId): void
{
    queue_activity_mails(activity_signups($activityId), 'restored', 'a');
}

/** Mokyklos veikla perkelta (kita data ar laikas) – laiškas visiems užsirašiusiems. $before – eilutė prieš pakeitimą. */
function notify_school_activity_changed(array $before): void
{
    $rows = school_activity_signups((int) $before['id']);
    if ($before['cancelled_at'] === null && $rows !== [] && activity_moved($before, $rows[0])) {
        queue_activity_mails($rows, 'changed', 's');
    }
}

/** Atšaukta mokyklos veikla atkurta – laiškas visiems užsirašiusiems. */
function notify_school_activity_restored(int $activityId): void
{
    queue_activity_mails(school_activity_signups($activityId), 'restored', 's');
}

/** Į dar neįvykusią organizacijos veiklą užsirašę mokiniai kartu su dabartiniais veiklos duomenimis. */
function activity_signups(int $activityId): array
{
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, a.start_time, a.address, r.student_id
         FROM activity_registrations r JOIN activities a ON a.id = r.activity_id
         WHERE a.id = ? AND r.status = 'registered' AND a.activity_date >= ?"
    );
    $stmt->execute([$activityId, date('Y-m-d')]);
    return $stmt->fetchAll();
}

/** Tas pats mokyklos veiklai (vietos ji neturi). */
function school_activity_signups(int $activityId): array
{
    $stmt = db()->prepare(
        'SELECT a.id, a.title, a.activity_date, ' . school_activity_time_column() . ", r.student_id
         FROM school_activity_registrations r JOIN school_activities a ON a.id = r.activity_id
         WHERE a.id = ? AND r.status = 'registered' AND a.activity_date >= ?"
    );
    $stmt->execute([$activityId, date('Y-m-d')]);
    return $stmt->fetchAll();
}

/** Ar pasikeitė tai, dėl ko mokinys galėtų nuvykti ne tada ar ne ten: data, laikas ar vieta. */
function activity_moved(array $before, array $after): bool
{
    foreach (['activity_date', 'start_time', 'address'] as $field) {
        if (($before[$field] ?? null) !== ($after[$field] ?? null)) {
            return true;
        }
    }
    return false;
}

/** Laiškas kiekvienam užsirašiusiam mokiniui su dabartine veiklos data, laiku ir (jei yra) vieta. */
function queue_activity_mails(array $rows, string $template, string $kind): void
{
    foreach ($rows as $row) {
        $address = $row['address'] ?? '';
        $key = "$template:$kind{$row['id']}:u{$row['student_id']}" . mail_moment();
        queue_mail((int) $row['student_id'], $key, $template, [
            'title' => $row['title'],
            'when' => mail_when($row['activity_date'], $row['start_time']),
            'place' => $address === '' ? '' : ['lt' => "\nKur: $address", 'en' => "\nWhere: $address"],
        ], '/mokinys');
    }
}

/** Organizacija patvirtino ar atmetė valandas – laiškas kiekvienam mokiniui (pagal registracijų ID). */
function notify_hours_decided(array $registrationIds): void
{
    if ($registrationIds === []) {
        return;
    }
    $stmt = db()->prepare(
        'SELECT r.id, r.student_id, r.status, r.hours, a.title, o.name AS organization
         FROM activity_registrations r
         JOIN activities a ON a.id = r.activity_id
         JOIN organizations o ON o.id = a.organization_id
         WHERE r.id IN (' . implode(',', array_fill(0, count($registrationIds), '?')) . ')'
    );
    $stmt->execute(array_values($registrationIds));
    foreach ($stmt->fetchAll() as $row) {
        queue_hours_mail($row, 'a', $row['organization']);
    }
}

/** Mokytojas (ar mokykla) patvirtino ar atmetė mokyklos veiklos valandas. */
function notify_school_hours_decided(int $registrationId): void
{
    $stmt = db()->prepare(
        'SELECT r.id, r.student_id, r.status, r.hours, a.title
         FROM school_activity_registrations r JOIN school_activities a ON a.id = r.activity_id
         WHERE r.id = ?'
    );
    $stmt->execute([$registrationId]);
    $row = $stmt->fetch();
    if ($row) {
        queue_hours_mail($row, 's', ['lt' => 'Mokytojas', 'en' => 'Your teacher']);
    }
}

/**
 * Vienas valandų laiškas. Raktas turi ir būseną, todėl, jei sprendimas pakeistas (atmesta -> patvirtinta),
 * mokinys gauna naują laišką, o tas pats sprendimas antrą kartą nesiunčiamas.
 */
function queue_hours_mail(array $row, string $kind, string|array $who): void
{
    if ($row['status'] === 'registered') {
        return; // sprendimas atšauktas – nieko nesiunčiame
    }
    $confirmed = $row['status'] === 'confirmed';
    queue_mail((int) $row['student_id'], "hours:$kind{$row['id']}:{$row['status']}", $confirmed ? 'hours_confirmed' : 'hours_rejected', [
        'title' => $row['title'],
        'who' => $who,
        'hours' => (float) $row['hours'],
    ], '/mokinys');
}
