<?php
// Prisijungimas prie duomenų bazės. Naudojimas: $pdo = db();
declare(strict_types=1);

require_once __DIR__ . '/config.php';

/** Grąžina vieną bendrą PDO ryšį visai užklausai. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $config = config();
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_name']);
    $pdo = new PDO($dsn, $config['db_user'], $config['db_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,      // klaida -> išimtis, ne tyli klaida
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, // eilutės kaip ['stulpelis' => reikšmė]
        PDO::ATTR_EMULATE_PREPARES => false,              // tikros paruoštos užklausos
    ]);
    return $pdo;
}

/**
 * Ar serveryje jau paleista migracija (pvz., '005_atmetimai'). Naudojame, kad nauji stulpeliai
 * nebūtų skaitomi, kol komanda dar nepaleido SQL failo: tada svetainė veikia kaip anksčiau.
 */
function has_migration(string $name): bool
{
    static $applied = null;
    if ($applied === null) {
        $applied = db()->query('SELECT name FROM migrations')->fetchAll(PDO::FETCH_COLUMN);
    }
    return in_array($name, $applied, true);
}
