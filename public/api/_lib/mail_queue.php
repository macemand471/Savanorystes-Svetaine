<?php
// Automatinių laiškų eilė (migracija 017, lentelė email_queue).
//
// Kaip veikia:
//   1. Veiksmas (pvz., organizacija patvirtina valandas) iškviečia queue_mail(): laiškas įrašomas į eilę.
//   2. Kai naršyklė jau gavo atsakymą, tas pats PHP procesas išsiunčia savo eilės laiškus
//      (todėl mygtukas nelaukia, kol prisijungsime prie pašto serverio).
//   3. Cron kas valandą (public/api/cron/laiskai.php) įrašo priminimus ir išsiunčia viską, kas liko
//      (pvz., jei pašto serveris tuo metu neatsakė).
// dedupe_key unikalus, todėl tas pats laiškas niekada neįrašomas du kartus.
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/mail.php';
require_once __DIR__ . '/mail_templates.php';

const MAIL_MAX_ATTEMPTS = 5;      // po tiek nesėkmių laiško nebesiunčiame
const MAIL_LOCK_MINUTES = 10;     // kiek laiko laiškas „užimtas“ siuntėjo
const MAIL_KEEP_DAYS = 30;        // išsiųsti laiškai eilėje laikomi tiek dienų, paskui ištrinami

// Kiekvienos rolės erdvė – kur veda nuoroda laiške.
const ROLE_HOME = [
    'student' => '/mokinys',
    'teacher' => '/mokytojas',
    'organization' => '/organizacija',
    'school' => '/mokykla',
];

function mail_queue_ready(): bool
{
    return has_migration('017_laiskai');
}

/**
 * Įrašo laišką vartotojui į eilę. Klaida niekada nesugadina paties veiksmo: laiškas nėra svarbesnis
 * už, pvz., patvirtintas valandas, todėl išimtis tik įrašoma į žurnalą.
 *
 * @param string $key      unikalus laiško raktas, pvz. 'signup:a5:u12'
 * @param string $linkPath kur veda nuoroda laiške, pvz. '/mokinys'
 */
function queue_mail(int $userId, string $key, string $template, array $vars, string $linkPath): void
{
    try {
        if (!mail_queue_ready()) {
            return;
        }
        $user = db()->prepare('SELECT email, first_name, lang FROM users WHERE id = ?');
        $user->execute([$userId]);
        $row = $user->fetch();
        if (!$row) {
            return;
        }
        $vars += ['name' => $row['first_name'], 'link' => site_url() . $linkPath];
        [$subject, $body] = render_mail($template, $row['lang'], $vars);
        $insert = db()->prepare(
            'INSERT IGNORE INTO email_queue (user_id, to_email, subject, body, dedupe_key) VALUES (?, ?, ?, ?, ?)'
        );
        $insert->execute([$userId, $row['email'], $subject, $body, $key]);
        if ($insert->rowCount() === 1) {
            send_after_response((int) db()->lastInsertId());
        }
    } catch (Throwable $error) {
        log_error('mail_queue.php: ' . $error->getCode()); // be adreso ir turinio
    }
}

/** Įsimena laišką ir (vieną kartą) paprašo PHP jį išsiųsti, kai atsakymas jau išsiųstas naršyklei. */
function send_after_response(int $id): void
{
    static $ids = null;
    if ($ids === null) {
        $ids = new ArrayObject();
        register_shutdown_function(function () use ($ids): void {
            finish_browser_response();
            send_queued_mail($ids->getArrayCopy());
        });
    }
    $ids[] = $id;
}

/**
 * Išsiunčia laišką iškart po atsakymo naršyklei, neįrašydama jo į eilę. Tinka laiškams su slapta nuoroda:
 * eilėje jų tekstas liktų duomenų bazėje.
 */
function send_mail_after_response(string $to, string $subject, string $body): void
{
    register_shutdown_function(static function () use ($to, $subject, $body): void {
        finish_browser_response();
        if (!send_mail($to, $subject, $body)) {
            log_error(basename($_SERVER['SCRIPT_NAME'] ?? '') . ': laiško išsiųsti nepavyko');
        }
    });
}

/** Atiduoda atsakymą naršyklei ir leidžia PHP dirbti toliau (Hostinger – LiteSpeed). */
function finish_browser_response(): void
{
    ignore_user_abort(true);
    // Atrakiname sesiją, kitaip kita to paties žmogaus užklausa lauktų, kol išsiųsime laišką.
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }
    if (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
    } elseif (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    }
}

/**
 * Išsiunčia laukiančius laiškus. $ids – tik šie (null – visi, kaip cron). Grąžina, kiek išsiųsta.
 * Prieš siųsdami laišką „užrakiname“, kad cron ir naršyklės užklausa jo neišsiųstų abu.
 */
function send_queued_mail(?array $ids = null, int $limit = 100): int
{
    if (!mail_queue_ready() || $ids === []) {
        return 0;
    }
    $where = 'sent_at IS NULL AND attempts < ' . MAIL_MAX_ATTEMPTS
        . ' AND (locked_until IS NULL OR locked_until < NOW())';
    $params = [];
    if ($ids !== null) {
        $where .= ' AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')';
        $params = array_values($ids);
    }
    $pending = db()->prepare("SELECT id, to_email, subject, body FROM email_queue WHERE $where ORDER BY id LIMIT $limit");
    $pending->execute($params);

    $claim = db()->prepare(
        'UPDATE email_queue SET attempts = attempts + 1,
                locked_until = NOW() + INTERVAL ' . MAIL_LOCK_MINUTES . " MINUTE
         WHERE id = ? AND $where"
    );
    $done = db()->prepare('UPDATE email_queue SET sent_at = NOW(), locked_until = NULL WHERE id = ?');
    $sent = 0;
    foreach ($pending->fetchAll() as $mail) {
        $claim->execute([$mail['id'], ...$params]);
        if ($claim->rowCount() !== 1) {
            continue; // kitas procesas jį jau siunčia
        }
        if (send_mail($mail['to_email'], $mail['subject'], $mail['body'])) {
            $done->execute([$mail['id']]);
            $sent++;
        }
        // Nepavyko – lieka eilėje, cron bandys vėl, kai baigsis užraktas.
    }
    return $sent;
}

/** Ištrina senus laiškus (ir tuos, kurių nepavyko išsiųsti), kad eilėje nesikauptų asmens duomenys. */
function purge_old_mail(): void
{
    db()->prepare(
        'DELETE FROM email_queue WHERE created_at < NOW() - INTERVAL ' . MAIL_KEEP_DAYS . ' DAY'
    )->execute();
}
