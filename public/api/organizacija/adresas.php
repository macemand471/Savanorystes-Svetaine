<?php
// GET /api/organizacija/adresas.php?q=Savanorių pr. 39 – randa adreso vietą Vilniuje.
// Atsakymas: { ok: true, lat: 54.68, lng: 25.25 }
//   arba { ok: false } (404 – adreso nerado), { ok: false, error: 'unavailable' } (503 – paieška neatsakė).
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
const GEOCODE_USER_AGENT = 'Voluntis/1.0 (+https://voluntis.lt)';

require_method('GET');

/**
 * Sutvarko adresą paieškai: „Aguonu g. 9-29“ -> gatvė „Aguonu g.“, namas „9“.
 * Buto numerį (-29, „butas 3“, „bt. 3“) ir „Vilnius“ pabaigoje nuimame – paieška jų nesupranta.
 * Grąžina ['street' => ..., 'house' => ... arba ''].
 */
function split_address(string $address): array
{
    $text = preg_replace('/\s+/u', ' ', trim($address)) ?? '';
    $text = preg_replace('/,?\s*(LT-?)?\d{5}\b/iu', '', $text) ?? $text;                 // pašto kodas
    $text = preg_replace('/,?\s*vilni(us|aus|uje)\b.*$/iu', '', $text) ?? $text;          // miestas
    $text = preg_replace('/,?\s*(butas|bt\.?|but\.)\s*\d+\w*$/iu', '', $text) ?? $text;   // „butas 3“
    if (preg_match('/^(.*?\D)\s*(\d+[a-zA-Z]?)(\s*[-\/]\s*\d+\w*)?\s*$/u', $text, $m)) {
        return ['street' => trim($m[1], " ,"), 'house' => $m[2]];
    }
    return ['street' => trim($text, " ,"), 'house' => ''];
}

/** Atsisiunčia adresą. Pirma per cURL, jei jo nėra – per file_get_contents. null – nepavyko. */
function http_get(string $url): ?string
{
    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_USERAGENT => GEOCODE_USER_AGENT,
            CURLOPT_HTTPHEADER => ['Accept-Language: lt'],
        ]);
        $body = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
        if ($body === false || $status !== 200) {
            error_log('adresas.php: cURL ' . $status . ' ' . curl_error($curl));
            return null;
        }
        return $body;
    }
    $context = stream_context_create([
        'http' => ['timeout' => 6, 'header' => 'User-Agent: ' . GEOCODE_USER_AGENT . "\r\n"],
    ]);
    $body = @file_get_contents($url, false, $context);
    if ($body === false) {
        error_log('adresas.php: file_get_contents nepavyko');
        return null;
    }
    return $body;
}

/**
 * Viena paieška. Grąžina [lat, lng], false (paieška atsakė, bet nerado) arba null (paieška neatsakė).
 */
function nominatim_search(array $params): array|false|null
{
    $params += [
        'format' => 'jsonv2',
        'limit' => 1,
        'countrycodes' => 'lt',
        'viewbox' => GEOCODE_VIEWBOX,
        'bounded' => 1, // ieškoti tik Vilniaus ribose
    ];
    $raw = http_get(GEOCODE_URL . '?' . http_build_query($params));
    if ($raw === null) {
        return null;
    }
    $results = json_decode($raw, true);
    if (!is_array($results)) {
        return null;
    }
    if (!isset($results[0]['lat'], $results[0]['lon'])) {
        return false;
    }
    return [(float) $results[0]['lat'], (float) $results[0]['lon']];
}

/**
 * Bando kelis būdus, kol randa: 1) „gatvė namas, Vilnius“, 2) tas pats su laukais atskirai,
 * 3) tik gatvė (taškas bent gatvėje). Grąžina [lat, lng], false arba null kaip nominatim_search.
 */
function geocode_address(string $address): array|false|null
{
    $parts = split_address($address);
    $street = trim($parts['street'] . ' ' . $parts['house']);
    $attempts = [
        ['q' => $street . ', Vilnius'],
        ['street' => $street, 'city' => 'Vilnius'],
    ];
    if ($parts['house'] !== '') {
        $attempts[] = ['street' => $parts['street'], 'city' => 'Vilnius'];
    }

    $anyAnswer = false;
    foreach ($attempts as $index => $params) {
        if ($index > 0) {
            usleep(1_100_000); // Nominatim: ne dažniau nei 1 užklausa per sekundę
        }
        $result = nominatim_search($params);
        if (is_array($result)) {
            return $result;
        }
        if ($result === null) {
            return $anyAnswer ? false : null; // paieška nebeatsako – nebandome toliau
        }
        $anyAnswer = true;
    }
    return false;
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
        json_response(['ok' => false, 'error' => 'unavailable'], 503);
    }
    if ($point === false) {
        json_response(['ok' => false], 404);
    }
    json_response(['ok' => true, 'lat' => $point[0], 'lng' => $point[1]]);
} catch (Throwable $error) {
    error_log('adresas.php: ' . $error->getCode());
    json_response(['ok' => false, 'error' => 'unavailable'], 500);
}
