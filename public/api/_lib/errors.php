<?php
// Serverio klaidų žurnalas. log_error() rašo į PHP klaidų žurnalą (kaip error_log) ir, jei paleista
// migracija 018, dar į lentelę error_events, kad komanda klaidas matytų /admin skiltyje „Būsena“.
// Šis failas įkeliamas per config.php, todėl log_error() galima kviesti iš bet kurio api/ failo.
declare(strict_types=1);

const ERROR_MESSAGE_MAX = 200; // tiek simbolių telpa error_events.message

/**
 * Įrašo klaidą. $message – trumpas aprašas be asmens duomenų, pvz. 'mokinys/klase.php: 23000'.
 * Jei vis tiek pakliūtų el. pašto adresas (pvz., SMTP serverio atsakyme), lentelėje jis užmaskuojamas.
 * Pati funkcija niekada nemeta klaidos: jei duomenų bazė nepasiekiama, lieka tik PHP žurnalas.
 */
function log_error(string $message): void
{
    error_log($message);
    try {
        require_once __DIR__ . '/db.php';
        if (!has_migration('018_busena')) {
            return;
        }
        db()->prepare('INSERT INTO error_events (message) VALUES (?)')
            ->execute([clean_error_message($message)]);
    } catch (Throwable) {
        // Duomenų bazė nepasiekiama – klaida jau įrašyta į PHP žurnalą.
    }
}

/** Užmaskuoja el. pašto adresus ir sutrumpina tekstą, kad tilptų į lentelę. */
function clean_error_message(string $message): string
{
    $masked = preg_replace('/[^\s<>"\'@]+@[^\s<>"\']+/u', '[el. paštas]', $message) ?? '';
    return mb_substr(trim($masked), 0, ERROR_MESSAGE_MAX);
}

/**
 * Lūžusios PHP klaidos (pvz., sintaksės ar atminties) nepatenka į mūsų try/catch.
 * Jas pagauname, kai PHP baigia darbą, ir įrašome tik failą ir eilutę (be klaidos teksto,
 * nes jame gali būti duomenų).
 */
register_shutdown_function(static function (): void {
    $last = error_get_last();
    $fatal = E_ERROR | E_PARSE | E_CORE_ERROR | E_COMPILE_ERROR;
    if ($last !== null && ($last['type'] & $fatal) !== 0) {
        log_error('PHP klaida: ' . basename($last['file']) . ':' . $last['line']);
    }
});
