<?php
// Bandymų ribojimas duomenų bazėje (migracija 016, lentelė rate_limits).
//
// Naudojimas:
//   if (rate_limited(ip_bucket('register'), 30, 3600)) { ... 429 ... }   // ar jau per daug?
//   rate_limit_record(ip_bucket('register'));                             // užskaityti bandymą
//
// Kol migracija 016 nepaleista, ribojimas tiesiog neveikia (svetainė veikia kaip anksčiau).
declare(strict_types=1);

require_once __DIR__ . '/auth.php';

/** Ar serveryje jau yra lentelė rate_limits. */
function rate_limits_ready(): bool
{
    return has_migration('016_saugumas');
}

/** Bandymų „krepšelis“ pagal lankytojo IP, pvz., 'register:ip:7f000001'. */
function ip_bucket(string $action): string
{
    return $action . ':ip:' . bin2hex(client_ip());
}

/** Ar per paskutines $windowSeconds sekundžių šiame krepšelyje jau $max ar daugiau įrašų. */
function rate_limited(string $bucket, int $max, int $windowSeconds): bool
{
    if (!rate_limits_ready()) {
        return false;
    }
    $stmt = db()->prepare(
        'SELECT COUNT(*) FROM rate_limits WHERE bucket = ? AND created_at > NOW() - INTERVAL ? SECOND'
    );
    $stmt->execute([$bucket, $windowSeconds]);
    return (int) $stmt->fetchColumn() >= $max;
}

/** Užskaito vieną bandymą. Kartu ištrina senesnius nei 1 dienos įrašus. */
function rate_limit_record(string $bucket): void
{
    if (!rate_limits_ready()) {
        return;
    }
    $pdo = db();
    $pdo->exec('DELETE FROM rate_limits WHERE created_at < NOW() - INTERVAL 1 DAY');
    $pdo->prepare('INSERT INTO rate_limits (bucket) VALUES (?)')->execute([$bucket]);
}
