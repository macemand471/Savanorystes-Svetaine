<?php
// GET /api/admin/apzvalga.php – viskas administratoriaus skydeliui vienu kartu:
// sistemos būsena, skaičiai, organizacijos, mokyklos, vartotojai ir klausimai.
// Tik rolei „admin“ (komanda). Kitiems – 401/403.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';
require_once __DIR__ . '/../_lib/config.php';

const ADMIN_LIST_LIMIT = 200; // kiek naujausių įrašų rodome sąrašuose

require_method('GET');

try {
    $admin = require_role('admin');
    $pdo = db();

    // Kiek vartotojų kiekvienoje rolėje.
    $roles = ['student' => 0, 'teacher' => 0, 'organization' => 0, 'school' => 0, 'admin' => 0];
    foreach ($pdo->query('SELECT role, COUNT(*) AS n FROM users GROUP BY role') as $row) {
        $roles[$row['role']] = (int) $row['n'];
    }

    // Atmetimo stulpeliai atsiranda tik po migracijos 005. Kol jos nėra, jų neskaitome.
    $canReject = has_migration('005_atmetimai');
    $rejectColumns = $canReject ? 'p.rejected_at, p.rejection_reason' : 'NULL AS rejected_at, NULL AS rejection_reason';
    $rejectOrder = $canReject ? 'p.rejected_at IS NOT NULL, ' : '';

    // Organizacijos ir mokyklos: pirmos laukiančios, tada atmestos, tada patvirtintos; viduje – naujausios.
    $places = static function (string $table) use ($pdo, $rejectColumns, $rejectOrder): array {
        // $table – tik mūsų pačių reikšmė ('organizations' arba 'schools'), ne vartotojo įvestis.
        $rows = $pdo->query(
            "SELECT p.id, p.name, p.legal_code, p.created_at, p.approved_at, $rejectColumns,
                    u.first_name, u.last_name, u.email
             FROM $table p JOIN users u ON u.id = p.user_id
             ORDER BY p.approved_at IS NOT NULL, $rejectOrder p.created_at DESC
             LIMIT " . ADMIN_LIST_LIMIT
        )->fetchAll();
        return array_map(static fn ($r) => [
            'id' => (int) $r['id'],
            'name' => $r['name'],
            'code' => $r['legal_code'],
            'contact' => $r['first_name'] . ' ' . $r['last_name'],
            'email' => $r['email'],
            'createdAt' => $r['created_at'],
            'approvedAt' => $r['approved_at'],
            'rejectedAt' => $r['rejected_at'],
            'rejectionReason' => $r['rejection_reason'],
        ], $rows);
    };

    $users = array_map(static fn ($r) => [
        'id' => (int) $r['id'],
        'name' => $r['first_name'] . ' ' . $r['last_name'],
        'email' => $r['email'],
        'role' => $r['role'],
        'createdAt' => $r['created_at'],
    ], $pdo->query(
        'SELECT id, first_name, last_name, email, role, created_at FROM users
         ORDER BY created_at DESC LIMIT ' . ADMIN_LIST_LIMIT
    )->fetchAll());

    $questions = array_map(static fn ($r) => [
        'id' => (int) $r['id'],
        'email' => $r['email'],
        'message' => $r['message'],
        'createdAt' => $r['created_at'],
        'answeredAt' => $r['answered_at'],
    ], $pdo->query(
        'SELECT id, email, message, created_at, answered_at FROM questions
         ORDER BY answered_at IS NOT NULL, created_at DESC LIMIT ' . ADMIN_LIST_LIMIT
    )->fetchAll());

    $migrations = $pdo->query('SELECT name FROM migrations ORDER BY name')->fetchAll(PDO::FETCH_COLUMN);

    json_response([
        'ok' => true,
        'meId' => (int) $admin['id'], // kad skydelis nesiūlytų ištrinti savęs
        'system' => [
            'testMode' => test_mode(),
        'canReject' => $canReject,
            'php' => PHP_VERSION,
            'migrations' => $migrations,
        ],
        'roles' => $roles,
        'organizations' => $places('organizations'),
        'schools' => $places('schools'),
        'users' => $users,
        'questions' => $questions,
    ]);
} catch (Throwable $error) {
    error_log('admin/apzvalga.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
