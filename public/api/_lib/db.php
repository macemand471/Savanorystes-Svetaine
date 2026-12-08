<?php
// Prisijungimas prie duomenų bazės. Naudojimas: $pdo = db();
declare(strict_types=1);

/**
 * Kelias iki config.php. Serveryje api/_lib/ yra public_html viduje, o config.php – trimis
 * aplankais aukščiau (už public_html ribų). Lokaliai tas pats kelias veda į saugyklos šaknį.
 */
function config_path(): string
{
    return dirname(__DIR__, 3) . '/config.php';
}

/** Grąžina vieną bendrą PDO ryšį visai užklausai. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $path = config_path();
    if (!is_file($path)) {
        throw new RuntimeException('Nerastas config.php');
    }
    $config = require $path;

    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_name']);
    $pdo = new PDO($dsn, $config['db_user'], $config['db_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,      // klaida -> išimtis, ne tyli klaida
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, // eilutės kaip ['stulpelis' => reikšmė]
        PDO::ATTR_EMULATE_PREPARES => false,              // tikros paruoštos užklausos
    ]);
    return $pdo;
}
