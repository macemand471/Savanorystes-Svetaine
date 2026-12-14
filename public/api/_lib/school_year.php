<?php
// Mokslo metai: valandų norma skaičiuojama tik už einamuosius mokslo metus.
// Datos (mėnuo-diena) – config.php: 'school_year_start' (numatyta '09-01') ir 'school_year_end' (numatyta '06-19').
// Komanda turi jas patikrinti kiekvienais metais.
declare(strict_types=1);

require_once __DIR__ . '/config.php';

const DEFAULT_SCHOOL_YEAR_START = '09-01';
const DEFAULT_SCHOOL_YEAR_END = '06-19';

/**
 * Einamųjų mokslo metų pradžia ('Y-m-d'). Nuo rugsėjo 1 d. – šių metų, iki tol – praėjusių metų rugsėjo 1 d.
 * Taip vasarą (po mokslo metų pabaigos) dar matomos praėjusių mokslo metų valandos.
 */
function school_year_start(?DateTimeImmutable $now = null): string
{
    $now ??= new DateTimeImmutable('now', new DateTimeZone('Europe/Vilnius'));
    $start = $now->format('Y') . '-' . school_year_date('school_year_start', DEFAULT_SCHOOL_YEAR_START);
    return $now->format('Y-m-d') >= $start ? $start : ((int) $now->format('Y') - 1) . substr($start, 4);
}

/** Šių kalendorinių metų mokslo metų pabaiga (įspėjimams prieš vasaros atostogas). */
function school_year_end(DateTimeImmutable $now): DateTimeImmutable
{
    $date = $now->format('Y') . '-' . school_year_date('school_year_end', DEFAULT_SCHOOL_YEAR_END);
    return new DateTimeImmutable($date, $now->getTimezone());
}

/** 'MM-DD' iš config.php; netinkama ar nenurodyta reikšmė – numatytoji. */
function school_year_date(string $key, string $default): string
{
    $value = (string) (config()[$key] ?? $default);
    if (!preg_match('/^(\d{2})-(\d{2})$/', $value, $m) || !checkdate((int) $m[1], (int) $m[2], 2001)) {
        return $default;
    }
    return $value;
}
