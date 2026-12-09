<?php
// POST /api/registracija.php – naujos paskyros registracija.
// Rolės: mokinys (student), mokytojas (teacher), organizacija (organization), mokykla (school).
//
// Bandomajame režime (test_mode) viskas patikrinama ir įrašoma transakcijoje, bet pabaigoje
// atšaukiama (rollback), todėl duomenų bazėje nieko nelieka.
declare(strict_types=1);

require __DIR__ . '/_lib/db.php';
require __DIR__ . '/_lib/session.php';
require __DIR__ . '/_lib/validate.php';

require_method('POST');
require_csrf();

$input = read_json_body();
$errors = validate_registration($input);
if ($errors) {
    json_response(['ok' => false, 'errors' => $errors], 422);
}

$role = text_value($input, 'role');
$testing = test_mode();

// Mokinių paskyrų tikrai nesaugome, kol komanda su mokyklomis nesutarė dėl sutikimų (CLAUDE.md).
if ($role === 'student' && !$testing) {
    json_response(['ok' => false, 'errors' => ['role' => 'register.studentsClosed']], 422);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $insertUser = $pdo->prepare(
        'INSERT INTO users (email, password_hash, role, first_name, last_name)
         VALUES (:email, :hash, :role, :first, :last)'
    );
    $insertUser->execute([
        'email' => mb_strtolower(text_value($input, 'email')),
        'hash' => password_hash($input['password'], PASSWORD_DEFAULT),
        'role' => $role,
        'first' => text_value($input, 'firstName'),
        'last' => text_value($input, 'lastName'),
    ]);
    $userId = (int) $pdo->lastInsertId();

    // Kiekviena rolė (išskyrus mokinį) turi savo papildomą lentelę.
    $place = text_value($input, 'placeName');
    $code = text_value($input, 'code');
    if ($role === 'teacher') {
        $pdo->prepare('INSERT INTO teachers (user_id, school_name) VALUES (?, ?)')
            ->execute([$userId, $place]);
    } elseif ($role === 'organization') {
        $pdo->prepare('INSERT INTO organizations (user_id, name, legal_code) VALUES (?, ?, ?)')
            ->execute([$userId, $place, $code]);
    } elseif ($role === 'school') {
        $pdo->prepare('INSERT INTO schools (user_id, name, legal_code) VALUES (?, ?, ?)')
            ->execute([$userId, $place, $code]);
    }

    if ($testing) {
        $pdo->rollBack();
    } else {
        $pdo->commit();
    }
    json_response(['ok' => true, 'test' => $testing]);
} catch (PDOException $error) {
    $pdo->rollBack();
    // 1062 – toks įrašas jau yra (unikalus el. paštas ar kodas).
    if (($error->errorInfo[1] ?? 0) === 1062) {
        $field = str_contains($error->getMessage(), 'email') ? 'email' : 'code';
        $key = $field === 'email' ? 'register.errorEmailTaken' : 'register.errorCodeTaken';
        json_response(['ok' => false, 'errors' => [$field => $key]], 422);
    }
    error_log('registracija.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
