<?php
// Patikra, ar svetainė pasiekia duomenų bazę: GET /api/busena.php
// Atsako tik „ok“ arba „klaida“ – jokių detalių, kurios padėtų įsilaužėliui.
declare(strict_types=1);

require __DIR__ . '/_lib/db.php';
require __DIR__ . '/_lib/response.php';

try {
    $applied = db()->query('SELECT COUNT(*) FROM migrations')->fetchColumn();
    json_response(['ok' => true, 'migrations' => (int) $applied]);
} catch (Throwable $error) {
    // Tikra priežastis – tik serverio klaidų žurnale.
    error_log('busena.php: ' . $error->getMessage());
    json_response(['ok' => false], 503);
}
