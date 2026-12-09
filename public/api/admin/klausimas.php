<?php
// POST /api/admin/klausimas.php – pažymi klausimą atsakytu arba vėl neatsakytu:
// { id: 3, answered: true | false }. Tik rolei „admin“.
// Pats atsakymas rašomas el. paštu (mygtukas „Atsakyti laišku“ skydelyje).
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';

require_method('POST');
require_csrf();

try {
    require_role('admin');
    $input = read_json_body();
    $id = $input['id'] ?? null;
    $answered = $input['answered'] ?? null;
    if (!is_int($id) || $id < 1 || !is_bool($answered)) {
        json_response(['ok' => false], 422);
    }

    db()->prepare('UPDATE questions SET answered_at = IF(?, NOW(), NULL) WHERE id = ?')
        ->execute([$answered ? 1 : 0, $id]);

    $row = db()->prepare('SELECT answered_at FROM questions WHERE id = ?');
    $row->execute([$id]);
    $question = $row->fetch();
    if (!$question) {
        json_response(['ok' => false], 404);
    }
    json_response(['ok' => true, 'answeredAt' => $question['answered_at']]);
} catch (Throwable $error) {
    error_log('admin/klausimas.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
