<?php
// POST /api/admin/trinti-vartotoja.php – ištrina vartotojo paskyrą: { id: 5 }. Tik rolei „admin“.
// Kartu su paskyra duomenų bazė pati ištrina jos organizaciją ar mokyklą, mokytojo įrašą ir
// slaptažodžio atkūrimo nuorodas (ON DELETE CASCADE migracijose). Ištrinti galima ir organizaciją
// ar mokyklą su visais jos duomenimis, todėl skydelis prieš tai paprašo patvirtinti.
// Savęs ištrinti negalima, kad komanda netyčia neliktų be administratoriaus.
// Kito administratoriaus ištrinti gali tik vyriausiasis administratorius (config.php 'super_admin_email').
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';

require_method('POST');
require_csrf();

try {
    $admin = require_role('admin');
    $input = read_json_body();
    $id = $input['id'] ?? null;
    if (!is_int($id) || $id < 1) {
        json_response(['ok' => false], 422);
    }
    if ($id === (int) $admin['id']) {
        json_response(['ok' => false, 'error' => 'adm.deleteSelf'], 422);
    }

    $pdo = db();
    $roleStmt = $pdo->prepare('SELECT role FROM users WHERE id = ?');
    $roleStmt->execute([$id]);
    $role = $roleStmt->fetchColumn();
    if ($role === false) {
        json_response(['ok' => false], 404);
    }
    if ($role === 'admin' && !is_super_admin($admin)) {
        json_response(['ok' => false, 'error' => 'adm.deleteAdmin'], 403);
    }

    $stmt = $pdo->prepare('DELETE FROM users WHERE id = ?');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        json_response(['ok' => false], 404);
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    error_log('admin/trinti-vartotoja.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
