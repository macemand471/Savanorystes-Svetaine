<?php
// Bendras JSON atsakymas visiems api/ failams.
declare(strict_types=1);

/** Išsiunčia JSON ir baigia darbą. */
function json_response(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
