<?php
// Įspėjimai apie atsiliekančius mokinius prieš vasaros atostogas. Juos įrašo cron (public/api/cron/laiskai.php).
//
// Kada: likus LAGGING_NOTICE_MONTHS mėnesiams iki mokslo metų pabaigos (data config.php 'school_year_end',
// pvz. '06-19' – birželio 19 d.). Laiškas siunčiamas vieną kartą per metus: pirmu cron paleidimu
// tame laikotarpyje nuo 10 val. (jei cron tą dieną neveikė, išsiųs vėliau, bet tik iki mokslo metų pabaigos).
//
// Kam ir ką:
//   - mokytojui: kiekvienos jo klasės skaičiai – kiek mokinių dar neįvykdė valandų normos;
//   - mokyklos administracijai (patvirtintai mokyklai): kurios klasės atsilieka (tokie pat skaičiai kaip /mokykla/analitika).
// Laiške tik klasių pavadinimai ir skaičiai, be mokinių vardų: el. laiškas mažiau saugus už platformą,
// o kas tiksliai atsilieka, mokytojas mato prisijungęs.
declare(strict_types=1);

require_once __DIR__ . '/mail_queue.php';
require_once __DIR__ . '/school_teachers.php';

const LAGGING_NOTICE_MONTHS = 2;           // kiek mėnesių iki mokslo metų pabaigos įspėjame
const LAGGING_NOTICE_HOUR = 10;            // siunčiame darbo metu, ne naktį
const DEFAULT_SCHOOL_YEAR_END = '06-19';   // jei config.php nenurodyta (komanda turi patikrinti datą)

/** Įrašo įspėjimus mokytojams ir mokykloms, jei dabar tam tinkamas laikas. */
function queue_lagging_reminders(?DateTimeImmutable $now = null): void
{
    if (!mail_queue_ready() || !classes_ready()) {
        return;
    }
    $now ??= new DateTimeImmutable('now', new DateTimeZone(REMINDER_TIME_ZONE));
    $yearEnd = lagging_notice_year_end($now);
    if ($yearEnd === null) {
        return;
    }
    $vars = ['date' => $yearEnd->format('Y-m-d'), 'days' => (string) days_until($now, $yearEnd)];
    remind_teachers_about_lagging($yearEnd, $vars);
    remind_schools_about_lagging($yearEnd, $vars);
}

/**
 * Mokslo metų pabaigos data, jei dabar – įspėjimo laikotarpis (nuo pabaiga − 2 mėn. iki pabaigos),
 * kitaip null.
 */
function lagging_notice_year_end(DateTimeImmutable $now): ?DateTimeImmutable
{
    if ((int) $now->format('G') < LAGGING_NOTICE_HOUR) {
        return null;
    }
    $yearEnd = school_year_end($now);
    $from = $yearEnd->modify('-' . LAGGING_NOTICE_MONTHS . ' months');
    $today = $now->format('Y-m-d');
    return $today >= $from->format('Y-m-d') && $today < $yearEnd->format('Y-m-d') ? $yearEnd : null;
}

/** Šių kalendorinių metų mokslo metų pabaiga iš config.php ('MM-DD'). Netinkama reikšmė – numatytoji. */
function school_year_end(DateTimeImmutable $now): DateTimeImmutable
{
    $value = (string) (config()['school_year_end'] ?? DEFAULT_SCHOOL_YEAR_END);
    if (!preg_match('/^(\d{2})-(\d{2})$/', $value, $m) || !checkdate((int) $m[1], (int) $m[2], 2000)) {
        $value = DEFAULT_SCHOOL_YEAR_END;
    }
    return new DateTimeImmutable($now->format('Y') . '-' . $value, $now->getTimezone());
}

/** Mokytojams: kiekvienas mokytojas su atsiliekančiais mokiniais gauna vieną laišką. */
function remind_teachers_about_lagging(DateTimeImmutable $yearEnd, array $vars): void
{
    // Tik mokytojai, kurie turi klasių. Mokyklų senos klasės patenka į mokyklos laišką.
    $teachers = db()->query(
        "SELECT DISTINCT c.teacher_id FROM classes c JOIN users u ON u.id = c.teacher_id WHERE u.role = 'teacher'"
    )->fetchAll(PDO::FETCH_COLUMN);
    foreach ($teachers as $teacherId) {
        $lines = [];
        foreach (teacher_classes((int) $teacherId) as $class) {
            $hours = array_map(
                fn (array $student) => (float) array_sum(array_column($student['confirmed'], 'hours')),
                $class['students']
            );
            $stats = class_analytics($class['name'], null, $class['requiredHours'], $hours);
            if (class_is_lagging($stats)) {
                $lines[] = lagging_line($stats);
            }
        }
        if ($lines !== []) {
            queue_mail((int) $teacherId, lagging_key('t', (int) $teacherId, $yearEnd), 'remind_lagging_teacher',
                ['classes' => implode("\n", $lines)] + $vars, '/mokytojas');
        }
    }
}

/** Mokyklų administracijai: kurios mokyklos klasės atsilieka. Tik komandos patvirtintos mokyklos. */
function remind_schools_about_lagging(DateTimeImmutable $yearEnd, array $vars): void
{
    $schools = db()->query('SELECT id, name, user_id FROM schools WHERE approved_at IS NOT NULL')->fetchAll();
    foreach ($schools as $row) {
        $school = ['id' => (int) $row['id'], 'name' => $row['name']];
        $lines = [];
        foreach (school_analytics($school, (int) $row['user_id']) as $stats) {
            if (class_is_lagging($stats)) {
                $lines[] = lagging_line($stats);
            }
        }
        if ($lines !== []) {
            queue_mail((int) $row['user_id'], lagging_key('s', (int) $row['user_id'], $yearEnd), 'remind_lagging_school',
                ['classes' => implode("\n", $lines)] + $vars, '/mokykla/analitika');
        }
    }
}

/** Ar klasėje yra mokinių, kurie dar neįvykdė normos. */
function class_is_lagging(array $stats): bool
{
    return $stats['students'] > 0 && $stats['done'] < $stats['students'];
}

/**
 * Viena laiško eilutė be žodžių, kad tiktų abiem kalboms (paaiškinimas – šablone):
 * „8a (Jonas Jonaitis): 5 / 24, 0 val. – 2“.
 */
function lagging_line(array $stats): string
{
    $name = $stats['owner'] !== null ? "{$stats['name']} ({$stats['owner']})" : $stats['name'];
    $behind = $stats['students'] - $stats['done'];
    return "- $name: $behind / {$stats['students']}, 0 h – {$stats['notStarted']}";
}

/** Kiek dienų liko iki mokslo metų pabaigos. */
function days_until(DateTimeImmutable $now, DateTimeImmutable $yearEnd): int
{
    return $now->setTime(0, 0)->diff($yearEnd)->days;
}

/** Unikalus raktas: vienas laiškas gavėjui per mokslo metus. */
function lagging_key(string $kind, int $userId, DateTimeImmutable $yearEnd): string
{
    return "lagging:{$kind}{$userId}:" . $yearEnd->format('Y');
}
