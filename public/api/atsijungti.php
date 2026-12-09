<?php
// POST /api/atsijungti.php – atsijungimas. Reikia CSRF žetono, kad kita svetainė
// negalėtų mūsų vartotojų atjungti.
declare(strict_types=1);

require __DIR__ . '/_lib/auth.php';

require_method('POST');
require_csrf();

log_out();
json_response(['ok' => true]);
