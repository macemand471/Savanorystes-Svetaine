<?php
// GET /api/mokyklos.php – patvirtintų mokyklų pavadinimai registracijos formai
// (mokinys pradeda rašyti mokyklos pavadinimą ir gali pasirinkti iš sąrašo).
// Prisijungti nereikia: grąžiname tik mokyklų pavadinimus, jokių asmens duomenų.
// Rodome tik tas mokyklas, kurias patvirtino komanda, kad sąraše neatsirastų netikrų pavadinimų.
declare(strict_types=1);

require __DIR__ . '/_lib/db.php';
require __DIR__ . '/_lib/response.php';

require_method('GET');

try {
    $names = db()->query(
        'SELECT DISTINCT name FROM schools
         WHERE approved_at IS NOT NULL
         ORDER BY name
         LIMIT 1000'
    )->fetchAll(PDO::FETCH_COLUMN);
    json_response(['ok' => true, 'schools' => $names]);
} catch (Throwable $error) {
    // Sąrašo nepavyko gauti – forma vis tiek veikia, mokinys pavadinimą įrašo pats.
    error_log('mokyklos.php: ' . $error->getCode());
    json_response(['ok' => false, 'schools' => []], 503);
}
