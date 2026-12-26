<?php
// Nustatymai iš config.php (jis laikomas už public_html ribų ir nekeliamas į GitHub).
declare(strict_types=1);

require_once __DIR__ . '/errors.php'; // log_error() – visiems api/ failams

// Veiklų datos ir laikai įvesti Vilniaus laiku, o serverio laikrodis gali rodyti kitos juostos laiką.
// Todėl PHP „dabar“ ir „šiandien“ (date(), new DateTimeImmutable()) visur yra Vilniaus.
date_default_timezone_set('Europe/Vilnius');

/**
 * Kelias iki config.php. Serveryje api/_lib/ yra public_html viduje, o config.php – trimis
 * aplankais aukščiau (už public_html ribų). Lokaliai tas pats kelias veda į saugyklos šaknį.
 */
function config_path(): string
{
    return dirname(__DIR__, 3) . '/config.php';
}

/** Visi nustatymai kaip masyvas. Nuskaitomi vieną kartą. */
function config(): array
{
    static $config = null;
    if ($config === null) {
        $path = config_path();
        if (!is_file($path)) {
            throw new RuntimeException('Nerastas config.php');
        }
        $config = require $path;
    }
    return $config;
}

/**
 * Bandomasis režimas: registracija patikrinama ir įrašoma, bet iškart atšaukiama (rollback),
 * todėl duomenų bazėje nieko nelieka. Įjungtas, kol config.php neparašyta 'test_mode' => false.
 */
function test_mode(): bool
{
    return (config()['test_mode'] ?? true) !== false;
}
