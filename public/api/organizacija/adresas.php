<?php
// GET /api/organizacija/adresas.php?q=Savanorių pr. 39 – randa adreso vietą Vilniuje.
// Atsakymas: { ok: true, lat: 54.68, lng: 25.25 } arba { ok: false } (nerasta, 404).
//
// Naudoja „Nominatim“ – nemokamą OpenStreetMap adresų paiešką (tie patys duomenys kaip mūsų žemėlapio).
// Naršyklė jos tiesiogiai nekviečia (svetainės saugumo taisyklės leidžia jungtis tik prie voluntis.lt),
// todėl užklausą siunčia serveris. Nominatim taisyklės: prisistatyti (User-Agent) ir ne dažniau
// nei 1 užklausa per sekundę, todėl ribojame bandymus ir kviečiame tik pabaigus rašyti adresą.
// Siunčiamas tik veiklos adresas (ne asmens duomenys).
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';
require __DIR__ . '/../_lib/response.php';
require __DIR__ . '/../_lib/rate_limit.php';

// Vilniaus ribos – tokios pat kaip VILNIUS_BOUNDS faile _lib/activity.php ir src/js/cityData.js.
const GEOCODE_VIEWBOX = '24.95,54.84,25.5,54.56'; // kairė, viršus, dešinė, apačia
const GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';

require_method('GET');

/** Paklausia Nominatim. Grąžina [lat, lng] arba null, jei nerasta ar paslauga neatsakė. */
function geocode_address(string $address): ?array
{
    $url = GEOCODE_URL . '?' . http_build_query([
        'q' => $address . ', Vilnius',
        'format' => 'jsonv2',
        'limit' => 1,
        'countrycodes' => 'lt',
        'viewbox' => GEOCODE_VIEWBOX,
        'bounded' => 1, // ieškoti tik Vilniaus ribose
        'accept-language' => 'lt',
    ]);
    $context = stream_context_create([
        'http' => [
            'timeout' => 6,
            'header' => "User-Agent: Voluntis/1.0 (+https://voluntis.lt)\r\n",
        ],
    ]);
    $raw = @file_get_contents($url, false, $context);
    if ($raw === false) {
        return null;
    }
    $results = json_decode($raw, true);
    if (!is_array($results) || !isset($results[0]['lat'], $results[0]['lon'])) {
        return null;
    }
    return [(float) $results[0]['lat'], (float) $results[0]['lon']];
}

try {
    $user = require_role('organization', 'admin');

    $address = trim((string) ($_GET['q'] ?? ''));
    $length = mb_strlen($address);
    if ($length < 3 || $length > 200) {
        json_response(['ok' => false], 422);
    }

    // Ne daugiau nei 60 paieškų per valandą vienam vartotojui.
    $bucket = 'geocode:user:' . (int) $user['id'];
    if (rate_limited($bucket, 60, 3600)) {
        json_response(['ok' => false, 'error' => 'rate'], 429);
    }
    rate_limit_record($bucket);

    $point = geocode_address($address);
    if ($point === null) {
        json_response(['ok' => false], 404);
    }
    json_response(['ok' => true, 'lat' => $point[0], 'lng' => $point[1]]);
} catch (Throwable $error) {
    error_log('adresas.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
