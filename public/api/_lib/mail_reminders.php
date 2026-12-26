<?php
// Priminimai, kuriuos kas valandą įrašo cron (public/api/cron/laiskai.php):
//   - mokiniui: likus mažiau nei parai iki organizacijos veiklos (ir dieną prieš mokyklos veiklą, nuo 16 val.);
//   - organizacijai ir mokytojui: kitą dieną po veiklos (nuo 10 val.), jei dar liko nepatvirtintų valandų;
//   - palikusiems el. paštą „Pranešk man“: kartą per dieną apie naujas veiklas (_lib/activity_subscriptions.php);
//   - mokytojui ir mokyklai: 2 mėn. prieš vasaros atostogas – kas dar nesurinko valandų (_lib/lagging_reminders.php).
// Kiekvienas priminimas turi savo raktą, todėl net kas valandą paleistas cron jo nesiunčia antrą kartą.
declare(strict_types=1);

require_once __DIR__ . '/mail_queue.php';
require_once __DIR__ . '/school_activities.php';
require_once __DIR__ . '/lagging_reminders.php';
require_once __DIR__ . '/activity_subscriptions.php';

const REMINDER_TIME_ZONE = 'Europe/Vilnius'; // veiklų laikai įvesti Vilniaus laiku
const SCHOOL_REMINDER_HOUR = 16;            // mokyklos veiklas primename išvakarėse po pamokų
const HOURS_REMINDER_HOUR = 10;             // valandų priminimas organizacijai darbo metu
const HOURS_REMINDER_MAX_DAYS = 7;          // senesnių veiklų nebeprimename (kad nesiųstume pirmą kartą paleidus)

/** Įrašo į eilę visus šiuo metu reikalingus priminimus. */
function queue_reminders(?DateTimeImmutable $now = null): void
{
    if (!mail_queue_ready()) {
        return;
    }
    $now ??= new DateTimeImmutable('now', new DateTimeZone(REMINDER_TIME_ZONE));
    if (has_migration('007_valandos')) {
        remind_students_about_activities($now);
        remind_organizations_about_hours($now);
    }
    if (has_migration('011_mokyklos_veiklos')) {
        remind_students_about_school_activities($now);
        remind_teachers_about_hours($now);
    }
    queue_lagging_reminders($now);
    announce_new_activities($now);
}

/** Mokiniams: organizacijos veikla prasideda per artimiausią parą. */
function remind_students_about_activities(DateTimeImmutable $now): void
{
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, a.start_time, a.address, o.name AS organization, r.student_id
         FROM activity_registrations r
         JOIN activities a ON a.id = r.activity_id
         JOIN organizations o ON o.id = a.organization_id
         WHERE r.status = 'registered' AND a.status = 'published' AND a.cancelled_at IS NULL
           AND TIMESTAMP(a.activity_date, a.start_time) BETWEEN ? AND ?
           AND r.created_at < NOW() - INTERVAL 6 HOUR" // ką tik užsirašęs jau gavo patvirtinimą su data
    );
    $stmt->execute([$now->format('Y-m-d H:i:s'), $now->modify('+24 hours')->format('Y-m-d H:i:s')]);
    foreach ($stmt->fetchAll() as $row) {
        queue_mail((int) $row['student_id'], "remind:a{$row['id']}:u{$row['student_id']}", 'remind_activity', [
            'title' => $row['title'],
            'when' => mail_when($row['activity_date'], $row['start_time']),
            'address' => $row['address'],
            'organization' => $row['organization'],
        ], '/mokinys');
    }
}

/** Mokiniams: mokyklos veikla rytoj (siunčiame nuo 16 val.). */
function remind_students_about_school_activities(DateTimeImmutable $now): void
{
    if ((int) $now->format('G') < SCHOOL_REMINDER_HOUR) {
        return;
    }
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, " . school_activity_time_column() . ", r.student_id
         FROM school_activity_registrations r
         JOIN school_activities a ON a.id = r.activity_id
         WHERE r.status = 'registered' AND a.cancelled_at IS NULL AND a.activity_date = ?"
    );
    $stmt->execute([$now->modify('+1 day')->format('Y-m-d')]);
    foreach ($stmt->fetchAll() as $row) {
        queue_mail((int) $row['student_id'], "remind:s{$row['id']}:u{$row['student_id']}", 'remind_school_activity', [
            'title' => $row['title'],
            'when' => mail_when($row['activity_date'], $row['start_time']),
        ], '/mokinys');
    }
}

/** Organizacijoms: veikla įvyko (vakar ar anksčiau), bet dar yra nepatvirtintų valandų. */
function remind_organizations_about_hours(DateTimeImmutable $now): void
{
    if ((int) $now->format('G') < HOURS_REMINDER_HOUR) {
        return;
    }
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, a.start_time, o.user_id, COUNT(*) AS waiting
         FROM activities a
         JOIN organizations o ON o.id = a.organization_id
         JOIN activity_registrations r ON r.activity_id = a.id AND r.status = 'registered'
         WHERE a.cancelled_at IS NULL AND o.approved_at IS NOT NULL
           AND a.activity_date BETWEEN ? AND ?
         GROUP BY a.id, a.title, a.activity_date, a.start_time, o.user_id"
    );
    $stmt->execute(hours_reminder_dates($now));
    foreach ($stmt->fetchAll() as $row) {
        queue_mail((int) $row['user_id'], "remind-hours:a{$row['id']}", 'remind_hours', [
            'title' => $row['title'],
            'when' => mail_when($row['activity_date'], $row['start_time']),
            'count' => $row['waiting'],
        ], '/organizacija/valandos');
    }
}

/** Mokytojams (ir mokykloms): jų klasių mokiniai dalyvavo įvykusioje mokyklos veikloje, bet valandos dar nepatvirtintos. */
function remind_teachers_about_hours(DateTimeImmutable $now): void
{
    if ((int) $now->format('G') < HOURS_REMINDER_HOUR) {
        return;
    }
    // Valandas tvirtina mokinio klasės mokytojas, todėl priminimą gauna jis (ne būtinai veiklos kūrėjas).
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, c.teacher_id, u.role, COUNT(*) AS waiting
         FROM school_activities a
         JOIN school_activity_registrations r ON r.activity_id = a.id AND r.status = 'registered'
         JOIN students s ON s.user_id = r.student_id
         JOIN classes c ON c.id = s.class_id
         JOIN users u ON u.id = c.teacher_id
         WHERE a.cancelled_at IS NULL AND a.activity_date BETWEEN ? AND ?
         GROUP BY a.id, a.title, a.activity_date, c.teacher_id, u.role"
    );
    $stmt->execute(hours_reminder_dates($now));
    foreach ($stmt->fetchAll() as $row) {
        queue_mail((int) $row['teacher_id'], "remind-hours:s{$row['id']}:u{$row['teacher_id']}", 'remind_hours', [
            'title' => $row['title'],
            'when' => $row['activity_date'],
            'count' => $row['waiting'],
        ], $row['role'] === 'school' ? '/mokykla' : '/mokytojas');
    }
}

/** [nuo, iki] – veiklos, įvykusios per pastarąsias kelias dienas, bet ne šiandien. */
function hours_reminder_dates(DateTimeImmutable $now): array
{
    return [
        $now->modify('-' . HOURS_REMINDER_MAX_DAYS . ' days')->format('Y-m-d'),
        $now->modify('-1 day')->format('Y-m-d'),
    ];
}
