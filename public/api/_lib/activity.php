<?php
// Veiklos: formos patikrinimas serveryje ir duomenų bazės eilutės pavertimas JSON.
// Taisyklės tos pačios kaip validateActivity faile src/js/validate.js (naršykle nepasitikime).
declare(strict_types=1);

require_once __DIR__ . '/validate.php';

// Raktai tokie patys kaip src/data/catalog.js. Pridėjus naują sritį ar rajoną – pridėti ir čia.
const ACTIVITY_CATEGORIES = ['social', 'animals', 'education', 'environment', 'culture', 'sport'];
const ACTIVITY_DISTRICTS = [
    'antakalnis', 'fabijoniskes', 'grigiskes', 'justiniskes', 'karoliniskes', 'lazdynai',
    'naujamiestis', 'naujininkai', 'naujojivilnia', 'paneriai', 'pasilaiciai', 'pilaite', 'rasos',
    'senamiestis', 'seskine', 'snipiskes', 'verkiai', 'vilkpede', 'virsuliskes', 'zirmunai', 'zverynas',
];
const ACTIVITY_MAX_SPOTS = 500;
// Vilniaus miesto ribos (su atsarga): taškas žemėlapyje turi būti jose. Tokios pat – src/js/cityData.js.
const VILNIUS_BOUNDS = ['minLat' => 54.56, 'maxLat' => 54.84, 'minLng' => 24.95, 'maxLng' => 25.50];
const ACTIVITY_MAX_HOURS = 24;

/** Skaičius iš teksto: priima ir kablelį („2,5“). Netinkamas – null. */
function activity_number(mixed $value): ?float
{
    if (is_int($value) || is_float($value)) {
        return (float) $value;
    }
    if (!is_string($value)) {
        return null;
    }
    $value = str_replace(',', '.', trim($value));
    return is_numeric($value) ? (float) $value : null;
}

/**
 * Patikrina veiklos formą. Grąžina [klaidos, švarūs laukai].
 * Klaidos – i18n raktai kaip naršyklėje: ['title' => 'orgs.errorTitle'].
 */
function validate_activity(array $input): array
{
    $errors = [];
    $title = text_value($input, 'title');
    $category = text_value($input, 'category');
    $district = text_value($input, 'district');
    $address = text_value($input, 'address');
    $date = text_value($input, 'date');
    $time = text_value($input, 'time');
    $spots = activity_number($input['spots'] ?? null);
    $hours = activity_number($input['hours'] ?? null);
    $description = text_value($input, 'description');

    if (mb_strlen($title) < 5 || mb_strlen($title) > 80) {
        $errors['title'] = 'orgs.errorTitle';
    }
    if (!in_array($category, ACTIVITY_CATEGORIES, true)) {
        $errors['category'] = 'orgs.errorCategory';
    }
    if (!in_array($district, ACTIVITY_DISTRICTS, true)) {
        $errors['district'] = 'orgs.errorDistrict';
    }
    if ($address === '' || mb_strlen($address) > 120) {
        $errors['address'] = 'orgs.errorAddress';
    }
    // Data – tikra ir ne praeityje (lyginame kaip tekstą „2026-12-19“).
    $parsed = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d')) {
        $errors['date'] = 'orgs.errorDate';
    }
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) {
        $errors['time'] = 'orgs.errorTime';
    }
    if ($spots === null || floor($spots) !== $spots || $spots < 1 || $spots > ACTIVITY_MAX_SPOTS) {
        $errors['spots'] = 'orgs.errorSpots';
    }
    // Valandos – sveikas skaičius arba pusė valandos (pvz. 1,5).
    if ($hours === null || $hours <= 0 || $hours > ACTIVITY_MAX_HOURS || floor($hours * 2) !== $hours * 2) {
        $errors['hours'] = 'orgs.errorHours';
    }
    if (mb_strlen($description) < 20 || mb_strlen($description) > 1000) {
        $errors['description'] = 'orgs.errorDescription';
    }

    $fields = [
        'title' => $title,
        'category' => $category,
        'district' => $district,
        'address' => $address,
        'activity_date' => $date,
        'start_time' => $time,
        'spots' => (int) $spots,
        'hours' => $hours,
        'description' => $description,
    ];
    return [$errors, $fields];
}

/**
 * Veiklos taškas žemėlapyje (nebūtinas). Grąžina [klaida arba null, ['lat' => ..., 'lng' => ...] arba null].
 * Abu laukai tušti – taško nėra (žemėlapyje veikla bus rajono viduryje).
 */
function validate_activity_place(array $input): array
{
    $lat = $input['lat'] ?? null;
    $lng = $input['lng'] ?? null;
    if (($lat === null || $lat === '') && ($lng === null || $lng === '')) {
        return [null, null];
    }
    $lat = activity_number($lat);
    $lng = activity_number($lng);
    $b = VILNIUS_BOUNDS;
    if ($lat === null || $lng === null || $lat < $b['minLat'] || $lat > $b['maxLat']
        || $lng < $b['minLng'] || $lng > $b['maxLng']) {
        return ['nv.errorPlace', null];
    }
    return [null, ['lat' => round($lat, 6), 'lng' => round($lng, 6)]];
}

/** Duomenų bazės eilutė -> tai, ką gauna svetainė (laukų pavadinimai kaip JavaScript'e). */
function activity_json(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'category' => $row['category'],
        'district' => $row['district'],
        'address' => $row['address'],
        'date' => $row['activity_date'],
        'time' => substr($row['start_time'], 0, 5), // „10:00:00“ -> „10:00“
        'spots' => (int) $row['spots'],
        'hours' => (float) $row['hours'],
        'description' => $row['description'],
        // Taškas žemėlapyje (migracija 013). Kol jo nėra – null.
        'lat' => isset($row['lat']) ? (float) $row['lat'] : null,
        'lng' => isset($row['lng']) ? (float) $row['lng'] : null,
    ];
}
