<?php
// POST /api/organizacija/taisykles.php – organizacija sutinka su valandų tvirtinimo taisyklėmis.
// Užklausa: { accept: true }. Atsakymas: { ok: true }. Užtenka vieno karto: įrašome pirmo sutikimo laiką.
declare(strict_types=1);

require __DIR__ . '/../_lib/organizacija.php';

require_method('POST');
require_csrf();

try {
    $user = require_role('organization');
    $organizationId = organization_id_for($user);
    if ($organizationId === null) {
        json_response(['ok' => false, 'error' => 'role'], 403);
    }
    if (!organization_is_approved($organizationId)) {
        json_response(['ok' => false, 'error' => 'notApproved'], 403);
    }
    if ((read_json_body()['accept'] ?? null) !== true) {
        json_response(['ok' => false], 422);
    }
    if (needs_rules($organizationId)) {
        db()->prepare(
            'UPDATE organizations SET rules_accepted_at = NOW() WHERE id = ? AND rules_accepted_at IS NULL'
        )->execute([$organizationId]);
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('organizacija/taisykles.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
