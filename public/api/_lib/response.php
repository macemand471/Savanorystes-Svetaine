<?php
// Bendros užklausų ir atsakymų funkcijos visiems api/ failams.
declare(strict_types=1);

// PHP klaidų naršyklei niekada nerodome (jose būna failų kelių ir duomenų bazės vartotojas), tik rašome į žurnalą.
ini_set('display_errors', '0');
ini_set('log_errors', '1');

/** Išsiunčia JSON ir baigia darbą. */
function json_response(array $data, int $status = 200): never
{
    http_response_code($status);
    header_remove('X-Powered-By'); // neskelbiame PHP versijos
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Leidžia tik nurodytą metodą (pvz. 'POST'). Kitaip – 405. */
function require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
        header('Allow: ' . $method);
        json_response(['ok' => false], 405);
    }
}

/** Nuskaito JSON užklausos turinį. Netinkamas ar per didelis turinys – 400. */
function read_json_body(int $maxBytes = 10000): array
{
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw === false || strlen($raw) > $maxBytes) {
        json_response(['ok' => false], 400);
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        json_response(['ok' => false], 400);
    }
    return $data;
}
