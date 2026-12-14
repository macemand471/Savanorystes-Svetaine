<?php
// POST /api/admin/trinti-atmesta.php – ištrina ATMESTĄ organizaciją ar mokyklą kartu su jos paskyra:
// { type: 'organization' | 'school', id: 5 }. Tik rolei „admin“.
// Trinti galima tik atmestą įrašą (rejected_at nustatytas), kad patvirtintos organizacijos
// netyčia neištrintume. Pirmiausia triname pačią organizaciją ar mokyklą (jos veiklas ir kitus
// duomenis duomenų bazė ištrina pati, ON DELETE CASCADE), tada jos paskyrą.
// Paskyrą triname tik tada, kai jos rolė atitinka tipą (organization / school). Jei įrašas
// susietas su kita paskyra (pvz., bandymui sukurtas su admino paskyra), lieka tik paskyra,
// o organizacija ar mokykla vis tiek dingsta. Anksčiau trynėme tik paskyrą: kai jos rolė buvo
// „admin“, nieko neištrindavome, bet atsakydavome „pavyko“, todėl įrašas grįždavo atnaujinus puslapį.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';

// Kuri lentelė kokiam tipui. Lentelės pavadinimas imamas tik iš šio sąrašo, ne iš užklausos.
const DELETE_TABLES = ['organization' => 'organizations', 'school' => 'schools'];
// Kokios rolės paskyrą galima ištrinti kartu su įrašu.
const DELETE_ROLES = ['organization' => 'organization', 'school' => 'school'];

require_method('POST');
require_csrf();

try {
    require_role('admin');
    if (!has_migration('005_atmetimai')) {
        json_response(['ok' => false], 409);
    }
    $input = read_json_body();
    $type = $input['type'] ?? '';
    $table = DELETE_TABLES[$type] ?? null;
    $id = $input['id'] ?? null;
    if ($table === null || !is_int($id) || $id < 1) {
        json_response(['ok' => false], 422);
    }

    $pdo = db();
    $find = $pdo->prepare("SELECT user_id, rejected_at FROM $table WHERE id = ?");
    $find->execute([$id]);
    $place = $find->fetch();
    if (!$place) {
        json_response(['ok' => false], 404);
    }
    if ($place['rejected_at'] === null) {
        // Neatmestą įrašą trinti galima tik per „Vartotojai“ (su atskiru patvirtinimu).
        json_response(['ok' => false, 'error' => 'adm.deleteNotRejected'], 409);
    }

    // Abu trynimai kartu: arba ištrinama viskas, arba nieko.
    $pdo->beginTransaction();
    $deletePlace = $pdo->prepare("DELETE FROM $table WHERE id = ? AND rejected_at IS NOT NULL");
    $deletePlace->execute([$id]);
    if ($deletePlace->rowCount() === 0) {
        // Kažkas jį ką tik ištrynė ar patvirtino.
        $pdo->rollBack();
        json_response(['ok' => false], 404);
    }
    $pdo->prepare('DELETE FROM users WHERE id = ? AND role = ?')
        ->execute([$place['user_id'], DELETE_ROLES[$type]]);
    $pdo->commit();
    json_response(['ok' => true]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('admin/trinti-atmesta.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
