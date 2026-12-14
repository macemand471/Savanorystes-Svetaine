<?php
// GET /api/admin/busena.php – skydelio skiltis „Būsena“: ar veikia cron, kas vyksta laiškų eilėje
// ir kokios buvo serverio klaidos. Tik rolei „admin“. Jokių el. pašto adresų ar laiškų turinio.
// Laikai grąžinami kaip „prieš kiek minučių“ (skaičiuoja duomenų bazė), kad nesimaišytų laiko juostos.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';
require __DIR__ . '/../_lib/mail_queue.php';
require __DIR__ . '/../_lib/status.php';

const ERROR_GROUPS_LIMIT = 20; // kiek skirtingų klaidų rodome sąraše

require_method('GET');

try {
    require_role('admin');
    $pdo = db();

    json_response([
        'ok' => true,
        'cron' => status_ready() ? cron_status($pdo) : null,          // null – migracija 019 nepaleista
        'mail' => mail_queue_ready() ? mail_status($pdo) : null,      // null – migracija 017 nepaleista
        'errors' => status_ready() ? error_status($pdo) : null,
        'smtp' => (string) (config()['smtp_password'] ?? '') !== '', // ar nustatytas Hostinger paštas
    ]);
} catch (Throwable $error) {
    log_error('admin/busena.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Paskutinis cron paleidimas, paskutinis sėkmingas ir kiek kartų per parą jis buvo paleistas. */
function cron_status(PDO $pdo): array
{
    $last = $pdo->query(
        "SELECT TIMESTAMPDIFF(MINUTE, started_at, NOW()) AS minutes_ago, ok, sent,
                TIMESTAMPDIFF(SECOND, started_at, finished_at) AS seconds
         FROM cron_runs WHERE job = 'laiskai' ORDER BY id DESC LIMIT 1"
    )->fetch();
    $lastOk = $pdo->query(
        "SELECT TIMESTAMPDIFF(MINUTE, started_at, NOW()) FROM cron_runs
         WHERE job = 'laiskai' AND ok = 1 ORDER BY id DESC LIMIT 1"
    )->fetchColumn();
    $day = $pdo->query(
        "SELECT COUNT(*) AS runs, COALESCE(SUM(ok = 0 OR ok IS NULL), 0) AS failed
         FROM cron_runs WHERE job = 'laiskai' AND started_at >= NOW() - INTERVAL 1 DAY"
    )->fetch();

    return [
        'last' => $last ? [
            'minutesAgo' => (int) $last['minutes_ago'],
            // ok: true / false, null – nebaigė (dar vyksta arba nulūžo)
            'ok' => $last['ok'] === null ? null : (bool) $last['ok'],
            'sent' => $last['sent'] === null ? null : (int) $last['sent'],
            'seconds' => $last['seconds'] === null ? null : (int) $last['seconds'],
        ] : null,
        'lastOkMinutesAgo' => $lastOk === false ? null : (int) $lastOk,
        'runs24h' => (int) $day['runs'],
        'failed24h' => (int) $day['failed'],
    ];
}

/** Laiškų eilė: kiek laukia, kiek bandoma siųsti iš naujo, kiek nepavyko visai ir kiek išsiųsta per parą. */
function mail_status(PDO $pdo): array
{
    $max = MAIL_MAX_ATTEMPTS;
    $row = $pdo->query(
        "SELECT
           COALESCE(SUM(sent_at IS NULL AND attempts = 0), 0) AS waiting,
           COALESCE(SUM(sent_at IS NULL AND attempts > 0 AND attempts < $max), 0) AS retrying,
           COALESCE(SUM(sent_at IS NULL AND attempts >= $max), 0) AS failed,
           COALESCE(SUM(sent_at >= NOW() - INTERVAL 1 DAY), 0) AS sent24h,
           TIMESTAMPDIFF(MINUTE, MIN(CASE WHEN sent_at IS NULL AND attempts < $max THEN created_at END), NOW())
             AS oldest_minutes
         FROM email_queue"
    )->fetch();

    return [
        'waiting' => (int) $row['waiting'],
        'retrying' => (int) $row['retrying'],
        'failed' => (int) $row['failed'],
        'sent24h' => (int) $row['sent24h'],
        // Kiek minučių laukia seniausias neišsiųstas laiškas (null – tokių nėra).
        'oldestMinutes' => $row['oldest_minutes'] === null ? null : (int) $row['oldest_minutes'],
    ];
}

/** Klaidų skaičius per parą ir savaitę bei dažniausios klaidos (sugrupuotos pagal tekstą). */
function error_status(PDO $pdo): array
{
    $counts = $pdo->query(
        'SELECT COALESCE(SUM(created_at >= NOW() - INTERVAL 1 DAY), 0) AS day, COUNT(*) AS week
         FROM error_events WHERE created_at >= NOW() - INTERVAL 7 DAY'
    )->fetch();
    $groups = $pdo->query(
        'SELECT message, COUNT(*) AS n, TIMESTAMPDIFF(MINUTE, MAX(created_at), NOW()) AS minutes_ago
         FROM error_events WHERE created_at >= NOW() - INTERVAL 7 DAY
         GROUP BY message ORDER BY MAX(created_at) DESC LIMIT ' . ERROR_GROUPS_LIMIT
    )->fetchAll();

    return [
        'day' => (int) $counts['day'],
        'week' => (int) $counts['week'],
        'recent' => array_map(static fn ($r) => [
            'message' => $r['message'],
            'count' => (int) $r['n'],
            'minutesAgo' => (int) $r['minutes_ago'],
        ], $groups),
    ];
}
