<?php
// POST /api/admin/trinti-klausima.php – ištrina klausimą iš lango „Užduoti klausimą“: { id: 3 }.
// Tik rolei „admin“. Pvz., kai klausimas jau atsakytas arba tai šlamštas.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';

require_method('POST');
require_csrf();

try {
    require_role('admin');
    $input = read_json_body();
    $id = $input['id'] ?? null;
    if (!is_int($id) || $id < 1) {
        json_response(['ok' => false], 422);
    }

    $stmt = db()->prepare('DELETE FROM questions WHERE id = ?');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        json_response(['ok' => false], 404);
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('admin/trinti-klausima.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
