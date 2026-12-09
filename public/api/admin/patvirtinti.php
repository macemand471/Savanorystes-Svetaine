<?php
// POST /api/admin/patvirtinti.php – patvirtina organizaciją ar mokyklą arba atšaukia patvirtinimą
// (atmesti su priežastimi – admin/atmesti.php):
// { type: 'organization' | 'school', id: 5, approve: true | false }.
// Tik rolei „admin“. Valandas tvirtinti gali tik patvirtinta organizacija.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';

// Kuri lentelė kokiam tipui. Lentelės pavadinimas imamas tik iš šio sąrašo, ne iš užklausos.
const APPROVE_TABLES = ['organization' => 'organizations', 'school' => 'schools'];

require_method('POST');
require_csrf();

try {
    $admin = require_role('admin');
    $input = read_json_body();
    $table = APPROVE_TABLES[$input['type'] ?? ''] ?? null;
    $id = $input['id'] ?? null;
    $approve = $input['approve'] ?? null;
    if ($table === null || !is_int($id) || $id < 1 || !is_bool($approve)) {
        json_response(['ok' => false], 422);
    }

    if ($approve) {
        db()->prepare("UPDATE $table SET approved_at = NOW(), approved_by = ? WHERE id = ?")
            ->execute([$admin['id'], $id]);
        // Jei prašymas anksčiau buvo atmestas, patvirtinus atmetimas nuimamas.
        if (has_migration('005_atmetimai')) {
            db()->prepare(
                "UPDATE $table SET rejected_at = NULL, rejected_by = NULL, rejection_reason = NULL WHERE id = ?"
            )->execute([$id]);
        }
    } else {
        db()->prepare("UPDATE $table SET approved_at = NULL, approved_by = NULL WHERE id = ?")
            ->execute([$id]);
    }

    // Ar toks įrašas iš viso yra (rowCount gali būti 0 ir tada, kai niekas nepasikeitė).
    $exists = db()->prepare("SELECT approved_at FROM $table WHERE id = ?");
    $exists->execute([$id]);
    $row = $exists->fetch();
    if (!$row) {
        json_response(['ok' => false], 404);
    }
    json_response(['ok' => true, 'approvedAt' => $row['approved_at']]);
} catch (Throwable $error) {
    error_log('admin/patvirtinti.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
