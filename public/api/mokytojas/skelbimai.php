<?php
// Mokytojo skelbimai klasėms.
//   GET  /api/mokytojas/skelbimai.php                         -> { ok: true, announcements: [{ id, classId, text, date }] }
//   POST { action: 'create', classId: 3, text: '...' }        -> { ok: true, announcement: {...} }
//   POST { action: 'delete', id: 7 }                          -> { ok: true }
// Klaidos: { ok: false, errors: { text: 'i18n raktas' } } (422), 404 – klasė ar skelbimas ne šio mokytojo.
// Kol nepaleista migracija 014 – 409 { error: 'announcements.needsMigration' }.
// Mokykla (mokyklos erdvė /mokykla) naudoja tą patį failą ir mato tik savo klasių skelbimus.
declare(strict_types=1);

require __DIR__ . '/../_lib/announcements.php';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        // Administratorius gali atidaryti erdvę – jam sąrašas tiesiog tuščias (jis klasių neturi).
        $user = require_role('teacher', 'school', 'admin');
        require_announcements_table();
        json_response(['ok' => true, 'announcements' => teacher_announcements((int) $user['id'])]);
    }

    require_method('POST');
    require_csrf();
    $user = require_class_owner(); // mokytojas arba patvirtinta mokykla
    require_announcements_table();
    $teacherId = (int) $user['id'];
    $input = read_json_body();
    $action = $input['action'] ?? '';

    if ($action === 'create') {
        $classId = $input['classId'] ?? null;
        if (!is_int($classId) || find_teacher_class($classId, $teacherId) === null) {
            json_response(['ok' => false], 404); // nėra arba ne šio mokytojo klasė
        }
        [$errors, $text] = validate_announcement($input['text'] ?? null);
        if ($errors) {
            json_response(['ok' => false, 'errors' => $errors], 422);
        }
        db()->prepare('INSERT INTO class_announcements (class_id, body) VALUES (?, ?)')
            ->execute([$classId, $text]);
        $stmt = db()->prepare(
            'SELECT id, class_id, body, UNIX_TIMESTAMP(created_at) AS created_ts
             FROM class_announcements WHERE id = ?'
        );
        $stmt->execute([(int) db()->lastInsertId()]);
        json_response(['ok' => true, 'announcement' => announcement_json($stmt->fetch())]);
    }

    if ($action === 'delete') {
        $id = $input['id'] ?? null;
        if (!is_int($id)) {
            json_response(['ok' => false], 422);
        }
        // Triname tik tada, kai skelbimas priklauso šio mokytojo klasei.
        $stmt = db()->prepare(
            'DELETE a FROM class_announcements a
             JOIN classes c ON c.id = a.class_id
             WHERE a.id = ? AND c.teacher_id = ?'
        );
        $stmt->execute([$id, $teacherId]);
        if ($stmt->rowCount() === 0) {
            json_response(['ok' => false], 404);
        }
        json_response(['ok' => true]);
    }

    json_response(['ok' => false], 422);
} catch (Throwable $error) {
    log_error('mokytojas/skelbimai.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
