<?php
// GET /api/admin/apzvalga.php – viskas administratoriaus skydeliui vienu kartu:
// sistemos būsena, skaičiai, organizacijos, mokyklos, vartotojai ir klausimai.
// Tik rolei „admin“ (komanda). Kitiems – 401/403.
declare(strict_types=1);

require __DIR__ . '/../_lib/email_verification.php';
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

    $verifyReady = email_verification_ready(); // be migracijos 021 emailVerified – null
    $canReject = has_migration('005_atmetimai');

    // Laukiančio prašymo nerodome, kol žmogus nepatvirtino el. pašto: adresas gali būti svetimas.
    // Pati paskyra matoma vartotojų sąraše.
    $placeFilter = $verifyReady
        ? 'WHERE p.approved_at IS NOT NULL OR u.email_verified_at IS NOT NULL'
            . ($canReject ? ' OR p.rejected_at IS NOT NULL' : '')
        : '';
    $teacherFilter = $verifyReady
        ? "WHERE t.approved_at IS NOT NULL OR u.email_verified_at IS NOT NULL
             OR (t.school_status <=> 'confirmed' AND s.approved_at IS NOT NULL)"
        : '';

    // Atmetimo stulpeliai atsiranda tik po migracijos 005. Kol jos nėra, jų neskaitome.
    $rejectColumns = $canReject ? 'p.rejected_at, p.rejection_reason' : 'NULL AS rejected_at, NULL AS rejection_reason';
    $rejectOrder = $canReject ? 'p.rejected_at IS NOT NULL, ' : '';

    // Organizacijos ir mokyklos: pirmos laukiančios, tada atmestos, tada patvirtintos; viduje – naujausios.
    $places = static function (string $table) use ($pdo, $rejectColumns, $rejectOrder, $verifyReady, $placeFilter): array {
        // $table – tik mūsų pačių reikšmė ('organizations' arba 'schools'), ne vartotojo įvestis.
        $rows = $pdo->query(
            "SELECT p.id, p.name, p.legal_code, p.created_at, p.approved_at, $rejectColumns,
                    u.first_name, u.last_name, u.email, u.email_verified_at
             FROM $table p JOIN users u ON u.id = p.user_id
             $placeFilter
             ORDER BY p.approved_at IS NOT NULL, $rejectOrder p.created_at DESC
             LIMIT " . ADMIN_LIST_LIMIT
        )->fetchAll();
        return array_map(static fn ($r) => [
            'id' => (int) $r['id'],
            'name' => $r['name'],
            'code' => $r['legal_code'],
            'contact' => $r['first_name'] . ' ' . $r['last_name'],
            'email' => $r['email'],
            'emailVerified' => $verifyReady ? $r['email_verified_at'] !== null : null,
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

    // Mokytojai (migracija 016): mokytoju užsiregistruoti gali bet kas, todėl klasėmis naudotis gali tik
    // patvirtintas mokytojas – jį patvirtina mokykla („Jūsų mokytojai“) arba komanda čia.
    $teachers = null;
    if (has_migration('016_saugumas')) {
        $teachers = array_map(static fn ($r) => [
            'id' => (int) $r['user_id'],
            'name' => $r['first_name'] . ' ' . $r['last_name'],
            'school' => $r['school_name'],
            'email' => $r['email'],
            'emailVerified' => $verifyReady ? $r['email_verified_at'] !== null : null,
            'createdAt' => $r['created_at'],
            'approvedAt' => $r['approved_at'],
            'schoolConfirmed' => (bool) $r['school_confirmed'],
        ], $pdo->query(
            // Mokyklos patvirtinimas galioja tik tol, kol patvirtinta pati mokykla (kaip teacher_approved()).
            "SELECT t.user_id, t.school_name, t.approved_at,
                    t.school_status <=> 'confirmed' AND s.approved_at IS NOT NULL AS school_confirmed,
                    u.first_name, u.last_name, u.email, u.email_verified_at, u.created_at
             FROM teachers t JOIN users u ON u.id = t.user_id
             LEFT JOIN schools s ON s.id = t.school_id
             $teacherFilter
             ORDER BY t.approved_at IS NOT NULL OR school_confirmed, u.created_at DESC
             LIMIT " . ADMIN_LIST_LIMIT
        )->fetchAll());
    }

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
        // Tik vyriausiajam administratoriui skydelis siūlo ištrinti kitus administratorius.
        'canDeleteAdmins' => is_super_admin($admin),
        'system' => [
            'testMode' => test_mode(),
        'canReject' => $canReject,
            'php' => PHP_VERSION,
            'migrations' => $migrations,
        ],
        'roles' => $roles,
        'organizations' => $places('organizations'),
        'schools' => $places('schools'),
        'teachers' => $teachers, // null – migracija 016 dar nepaleista
        'users' => $users,
        'questions' => $questions,
    ]);
} catch (Throwable $error) {
    log_error('admin/apzvalga.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
