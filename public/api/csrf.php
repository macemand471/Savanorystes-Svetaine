<?php
// GET /api/csrf.php – grąžina CSRF žetoną, kurį svetainė siunčia kartu su formomis.
declare(strict_types=1);

require __DIR__ . '/_lib/session.php';

require_method('GET');
json_response(['token' => csrf_token()]);
