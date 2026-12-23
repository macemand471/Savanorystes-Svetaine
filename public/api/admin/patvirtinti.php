<?php
// POST /api/admin/patvirtinti.php – patvirtina organizaciją ar mokyklą arba atšaukia patvirtinimą
// (atmesti su priežastimi – admin/atmesti.php):
// { type: 'organization' | 'school' | 'teacher', id: 5, approve: true | false }.
// Mokytojo id – jo vartotojo ID (teachers.user_id), mokytojų patvirtinimui reikia migracijos 016.
// Patvirtinti galima tik paskyrą su patvirtintu el. paštu (kitaip 409 verify.notVerified).
// Tik rolei „admin“. Valandas tvirtinti gali tik patvirtinta organizacija.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';
require __DIR__ . '/../_lib/email_verification.php';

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
    if (($input['type'] ?? '') === 'teacher' && is_int($id) && is_bool($approve)) {
        approve_teacher($id, $approve, (int) $admin['id']);
    }
    if ($table === null || !is_int($id) || $id < 1 || !is_bool($approve)) {
        json_response(['ok' => false], 422);
    }

    if ($approve) {
        $owner = db()->prepare("SELECT u.id, u.role FROM $table p JOIN users u ON u.id = p.user_id WHERE p.id = ?");
        $owner->execute([$id]);
        $account = $owner->fetch();
        if ($account) {
            require_verified_email((int) $account['id'], $account['role']);
        }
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
    if ($approve) {
        notify_place_approved($table, $input['type'], $id);
    }
    json_response(['ok' => true, 'approvedAt' => $row['approved_at']]);
} catch (Throwable $error) {
    log_error('admin/patvirtinti.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Patvirtina mokytoją (arba atšaukia patvirtinimą) ir baigia užklausą. */
function approve_teacher(int $userId, bool $approve, int $adminId): never
{
    if (!has_migration('016_saugumas')) {
        json_response(['ok' => false], 409);
    }
    if ($approve) {
        require_verified_email($userId, 'teacher');
    }
    db()->prepare('UPDATE teachers SET approved_at = ' . ($approve ? 'NOW()' : 'NULL') . ', approved_by = ? WHERE user_id = ?')
        ->execute([$approve ? $adminId : null, $userId]);
    $row = db()->prepare('SELECT approved_at FROM teachers WHERE user_id = ?');
    $row->execute([$userId]);
    $teacher = $row->fetch();
    if (!$teacher) {
        json_response(['ok' => false], 404);
    }
    if ($approve) {
        queue_mail($userId, "approved:teacher:u$userId", 'approved_teacher', [], '/mokytojas');
    }
    json_response(['ok' => true, 'approvedAt' => $teacher['approved_at']]);
}

/** Laiškas organizacijos ar mokyklos atstovui, kad paskyra patvirtinta. */
function notify_place_approved(string $table, string $type, int $id): void
{
    $find = db()->prepare("SELECT user_id, name FROM $table WHERE id = ?");
    $find->execute([$id]);
    $place = $find->fetch();
    if ($place) {
        $userId = (int) $place['user_id'];
        queue_mail($userId, "approved:$type:$id", 'approved_' . $type, ['place' => $place['name']], ROLE_HOME[$type]);
    }
}
