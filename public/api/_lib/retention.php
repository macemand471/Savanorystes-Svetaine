<?php
// Duomenų saugojimo terminai – tai, ką žada privatumo politika (/privatumas, src/js/messages/privacy.js).
// Pakeitus terminą čia, pakeisk ir politikos tekstą.
//
// Kas trinama automatiškai (kviečia cron public/api/cron/laiskai.php):
//   - mokinio paskyra, į kurią 12 mėn. niekas neprisijungė (prieš 30 d. – įspėjimas laišku);
//   - mokinio paskyra be tėvų sutikimo po 14 d. (delete_expired_pending_students, _lib/student.php);
//   - klausimai iš formos po 12 mėn.;
//   - „Pranešk man“ adresai: nepatvirtinti po 48 val., patvirtinti po 12 mėn. (_lib/activity_subscriptions.php).
// Kartu su paskyra duomenų bazė ištrina ir mokinio registracijas bei valandas (ON DELETE CASCADE).
// Mokytojų, mokyklų ir organizacijų paskyrų automatiškai netriname: kartu dingtų ir mokinių valandos.
// Prisijungimo bandymai (1 d.), ribojimai (1 d.) ir laiškų eilė (30 d.) valomi savo failuose.
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/mail_queue.php';
require_once __DIR__ . '/student.php';
require_once __DIR__ . '/activity_subscriptions.php';

const STUDENT_INACTIVE_DAYS = 365;  // po tiek dienų be prisijungimo mokinio paskyra ištrinama
const DELETION_WARNING_DAYS = 30;   // tiek dienų prieš trynimą išsiunčiamas įspėjimas
const QUESTION_KEEP_DAYS = 365;     // klausimai iš formos

function retention_ready(): bool
{
    return has_migration('018_saugojimas');
}

/** Paleidžia visus trynimus. Grąžina, kiek mokinių paskyrų ištrinta. */
function run_retention(): int
{
    $pdo = db();
    delete_expired_pending_students($pdo);
    $pdo->exec('DELETE FROM questions WHERE created_at < NOW() - INTERVAL ' . QUESTION_KEEP_DAYS . ' DAY');
    purge_subscribers();
    if (!retention_ready()) {
        return 0;
    }
    warn_inactive_students($pdo);
    return delete_inactive_students($pdo);
}

/** Mokiniams, kurių paskyra bus ištrinta po 30 d., įrašo įspėjimo laišką į eilę. */
function warn_inactive_students(PDO $pdo): void
{
    $warnAfter = STUDENT_INACTIVE_DAYS - DELETION_WARNING_DAYS;
    $rows = $pdo->query(
        "SELECT id FROM users
         WHERE role = 'student' AND deletion_warned_at IS NULL
           AND COALESCE(last_login_at, created_at) < NOW() - INTERVAL $warnAfter DAY"
    )->fetchAll(PDO::FETCH_COLUMN);
    $mark = $pdo->prepare('UPDATE users SET deletion_warned_at = NOW() WHERE id = ?');
    foreach ($rows as $id) {
        $id = (int) $id;
        $mark->execute([$id]);
        // Raktas su data: jei mokinys prisijungs ir vėl ilgai nesinaudos, gaus naują įspėjimą.
        queue_mail($id, 'delete_warn:u' . $id . ':' . date('Y-m-d'), 'deletion_warning', [
            'days' => DELETION_WARNING_DAYS,
        ], '/prisijungti');
    }
}

/** Ištrina mokinių paskyras, kurios nenaudojamos 12 mėn. ir kurioms įspėjimas išsiųstas prieš 30 d. */
function delete_inactive_students(PDO $pdo): int
{
    return (int) $pdo->exec(
        "DELETE FROM users
         WHERE role = 'student'
           AND deletion_warned_at < NOW() - INTERVAL " . DELETION_WARNING_DAYS . ' DAY
           AND COALESCE(last_login_at, created_at) < NOW() - INTERVAL ' . STUDENT_INACTIVE_DAYS . ' DAY'
    );
}
