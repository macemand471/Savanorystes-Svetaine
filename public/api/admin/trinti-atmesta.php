<?php
// POST /api/admin/trinti-atmesta.php – ištrina ATMESTĄ organizaciją ar mokyklą kartu su jos paskyra:
// { type: 'organization' | 'school', id: 5 }. Tik rolei „admin“.
// Trinti galima tik atmestą įrašą (rejected_at nustatytas), kad patvirtintos organizacijos
// netyčia neištrintume. Paskyrą ištrynus, duomenų bazė pati ištrina organizaciją ar mokyklą
// ir jos duomenis (ON DELETE CASCADE migracijose).
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';

// Kuri lentelė kokiam tipui. Lentelės pavadinimas imamas tik iš šio sąrašo, ne iš užklausos.
const DELETE_TABLES = ['organization' => 'organizations', 'school' => 'schools'];

require_method('POST');
require_csrf();

try {
    require_role('admin');
    if (!has_migration('005_atmetimai')) {
        json_response(['ok' => false], 409);
    }
    $input = read_json_body();
    $table = DELETE_TABLES[$input['type'] ?? ''] ?? null;
    $id = $input['id'] ?? null;
    if ($table === null || !is_int($id) || $id < 1) {
        json_response(['ok' => false], 422);
    }

    $find = db()->prepare("SELECT user_id, rejected_at FROM $table WHERE id = ?");
    $find->execute([$id]);
    $place = $find->fetch();
    if (!$place) {
        json_response(['ok' => false], 404);
    }
    if ($place['rejected_at'] === null) {
        // Neatmestą įrašą trinti galima tik per „Vartotojai“ (su atskiru patvirtinimu).
        json_response(['ok' => false, 'error' => 'adm.deleteNotRejected'], 409);
    }

    db()->prepare("DELETE FROM users WHERE id = ? AND role <> 'admin'")->execute([$place['user_id']]);
    json_response(['ok' => true]);
} catch (Throwable $error) {
    error_log('admin/trinti-atmesta.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
