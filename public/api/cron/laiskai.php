<?php
// Cron: kas valandą trina duomenis pagal saugojimo terminus, įrašo priminimus ir išsiunčia laukiančius laiškus.
// Paleidžiamas tik iš komandinės eilutės (Hostinger: hPanel -> Išplėstiniai -> Cron darbai), ne per naršyklę:
//   /usr/bin/php /home/<vartotojas>/domains/voluntis.lt/public_html/api/cron/laiskai.php
// Lokaliai: php public/api/cron/laiskai.php
// Kiekvienas paleidimas įrašomas į cron_runs (migracija 019), kad /admin skiltyje „Būsena“ matytųsi, ar cron veikia.
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404); // per naršyklę šio failo „nėra“
    exit;
}

require __DIR__ . '/../_lib/mail_reminders.php';
require __DIR__ . '/../_lib/retention.php';
require __DIR__ . '/../_lib/status.php';

$runId = null;
try {
    $runId = cron_run_start('laiskai');
    if (!mail_queue_ready()) {
        echo "Laiškų eilės dar nėra: paleiskite migraciją 017_laiskai.sql\n";
        cron_run_finish($runId, true, 0);
        exit(0);
    }
    $deleted = run_retention(); // privatumo politikos terminai (_lib/retention.php)
    queue_reminders();
    $sent = send_queued_mail(null, 200);
    purge_old_mail();
    purge_old_status();
    cron_run_finish($runId, true, $sent);
    echo "Išsiųsta laiškų: $sent, ištrinta nenaudojamų mokinių paskyrų: $deleted\n";
} catch (Throwable $error) {
    log_error('cron/laiskai.php: ' . $error->getCode());
    cron_run_finish($runId, false, null);
    exit(1);
}
