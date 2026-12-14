<?php
// Cron: kas valandą trina duomenis pagal saugojimo terminus, įrašo priminimus ir išsiunčia laukiančius laiškus.
// Paleidžiamas tik iš komandinės eilutės (Hostinger: hPanel -> Išplėstiniai -> Cron darbai), ne per naršyklę:
//   /usr/bin/php /home/<vartotojas>/domains/voluntis.lt/public_html/api/cron/laiskai.php
// Lokaliai: php public/api/cron/laiskai.php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404); // per naršyklę šio failo „nėra“
    exit;
}

require __DIR__ . '/../_lib/mail_reminders.php';
require __DIR__ . '/../_lib/retention.php';

try {
    if (!mail_queue_ready()) {
        echo "Laiškų eilės dar nėra: paleiskite migraciją 017_laiskai.sql\n";
        exit(0);
    }
    $deleted = run_retention(); // privatumo politikos terminai (_lib/retention.php)
    queue_reminders();
    $sent = send_queued_mail(null, 200);
    purge_old_mail();
    echo "Išsiųsta laiškų: $sent, ištrinta nenaudojamų mokinių paskyrų: $deleted\n";
} catch (Throwable $error) {
    error_log('cron/laiskai.php: ' . $error->getCode());
    exit(1);
}
