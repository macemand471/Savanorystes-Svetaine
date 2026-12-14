<?php
// Sistemos būsena (migracija 019): cron paleidimų įrašai ir senų įrašų valymas.
// Skaito ir rodo – public/api/admin/busena.php.
declare(strict_types=1);

require_once __DIR__ . '/db.php';

const STATUS_KEEP_DAYS = 30; // cron paleidimai ir klaidos laikomi tiek dienų

function status_ready(): bool
{
    return has_migration('019_busena');
}

/** Įrašo, kad cron pradėjo darbą. Grąžina įrašo id (null – migracija 019 dar nepaleista). */
function cron_run_start(string $job): ?int
{
    if (!status_ready()) {
        return null;
    }
    db()->prepare('INSERT INTO cron_runs (job) VALUES (?)')->execute([$job]);
    return (int) db()->lastInsertId();
}

/** Įrašo, kuo cron baigėsi. Niekada nemeta klaidos (jei bazė nepasiekiama – nieko nedaro). */
function cron_run_finish(?int $runId, bool $ok, ?int $sent): void
{
    if ($runId === null) {
        return;
    }
    try {
        db()->prepare('UPDATE cron_runs SET finished_at = NOW(), ok = ?, sent = ? WHERE id = ?')
            ->execute([$ok ? 1 : 0, $sent, $runId]);
    } catch (Throwable) {
        // Įrašas liks „nebaigtas“ – skydelyje tai ir matysis.
    }
}

/** Ištrina senus cron paleidimus ir klaidas (juose asmens duomenų nėra, bet nereikia ir kaupti). */
function purge_old_status(): void
{
    if (!status_ready()) {
        return;
    }
    foreach (['cron_runs' => 'started_at', 'error_events' => 'created_at'] as $table => $column) {
        // $table ir $column – tik mūsų pačių reikšmės, ne vartotojo įvestis.
        db()->exec("DELETE FROM $table WHERE $column < NOW() - INTERVAL " . STATUS_KEEP_DAYS . ' DAY');
    }
}
