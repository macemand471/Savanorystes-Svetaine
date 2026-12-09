<?php
// GET /api/vartotojas.php – kas dabar prisijungęs: { ok: true, user: {...} | null }.
// Svetainės viršus pagal tai rodo „Prisijungti“ arba vartotojo vardą ir „Atsijungti“.
declare(strict_types=1);

require __DIR__ . '/_lib/auth.php';

require_method('GET');

try {
    $user = current_user();
    json_response(['ok' => true, 'user' => $user ? public_user($user) : null]);
} catch (Throwable $error) {
    error_log('vartotojas.php: ' . $error->getCode());
    json_response(['ok' => false], 503);
}
