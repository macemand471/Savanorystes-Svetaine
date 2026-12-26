<?php
// POST /api/registracija.php – naujos paskyros registracija.
// Rolės: mokinys (student), mokytojas (teacher), organizacija (organization), mokykla (school).
//
// Mokiniui papildomai: mokykla, klasė ir ar jam jau 14 metų. Jaunesnio mokinio tėvams siunčiame
// laišką su nuoroda sutikimui (žr. _lib/student.php).
//
// Bandomajame režime (test_mode) viskas patikrinama ir įrašoma transakcijoje, bet pabaigoje
// atšaukiama (rollback), todėl duomenų bazėje nieko nelieka.
declare(strict_types=1);

require __DIR__ . '/_lib/db.php';
require __DIR__ . '/_lib/session.php';
require __DIR__ . '/_lib/student.php';
require __DIR__ . '/_lib/validate.php';
require_once __DIR__ . '/_lib/email_verification.php';

// Iš vieno IP – ne daugiau kaip 30 registracijų per valandą. Skaičius didokas, nes visa klasė
// mokykloje dažnai jungiasi per tą patį IP, bet daugybės netikrų paskyrų taip nesukursi.
const REGISTER_MAX_PER_IP = 30;
const REGISTER_WINDOW_SECONDS = 3600;

require_method('POST');
require_csrf();

$input = read_json_body();
$errors = validate_registration($input);
if ($errors) {
    json_response(['ok' => false, 'errors' => $errors], 422);
}

if (rate_limited(ip_bucket('register'), REGISTER_MAX_PER_IP, REGISTER_WINDOW_SECONDS)) {
    json_response(['ok' => false, 'error' => 'register.errorTooMany'], 429);
}
rate_limit_record(ip_bucket('register'));

$role = text_value($input, 'role');
$testing = test_mode();

$lang = text_value($input, 'lang') === 'en' ? 'en' : 'lt';

// Mokinių paskyrų nekuriame, kol serveryje nepaleista migracija 008 (lentelė students).
if ($role === 'student' && !students_ready()) {
    json_response(['ok' => false, 'errors' => ['role' => 'register.studentsClosed']], 422);
}

// Tam pačiam tėvų el. paštui – ne daugiau kaip 3 laiškai per parą.
$parentEmailInput = mb_strtolower(text_value($input, 'parentEmail'));
if ($role === 'student' && $parentEmailInput !== '' && parent_mail_limited($parentEmailInput)) {
    json_response(['ok' => false, 'errors' => ['parentEmail' => 'register.errorParentLimit']], 422);
}

$pdo = db();
if ($role === 'student') {
    delete_expired_pending_students($pdo); // senos nepatvirtintos paskyros nebereikalingos
}
$passwordHash = password_hash($input['password'], PASSWORD_DEFAULT);
$pdo->beginTransaction();
try {
    $insertUser = $pdo->prepare(
        'INSERT INTO users (email, password_hash, role, first_name, last_name)
         VALUES (:email, :hash, :role, :first, :last)'
    );
    $insertUser->execute([
        'email' => mb_strtolower(text_value($input, 'email')),
        'hash' => $passwordHash,
        'role' => $role,
        'first' => text_value($input, 'firstName'),
        'last' => text_value($input, 'lastName'),
    ]);
    $userId = (int) $pdo->lastInsertId();
    // Kokia kalba rašyti laiškus (migracija 017).
    if (mail_queue_ready()) {
        $pdo->prepare('UPDATE users SET lang = ? WHERE id = ?')->execute([$lang, $userId]);
    }

    // Kiekviena rolė turi savo papildomą lentelę.
    $place = text_value($input, 'placeName');
    $code = text_value($input, 'code');
    $parentEmail = null;
    if ($role === 'student') {
        // Nuo 14 m. sutikimą duoda pats mokinys (registruodamasis), jaunesniam – tėvai laišku.
        // Amžių apskaičiuojame iš gimimo metų (formą jau patikrino validate_registration).
        $birthYear = birth_year_value($input);
        $group = student_age_group($birthYear, birthday_passed_value($input), (int) date('Y'));
        $self = $group === 'over14';
        $parentEmail = $self ? null : mb_strtolower(text_value($input, 'parentEmail'));
        $pdo->prepare(
            'INSERT INTO students (user_id, school_name, grade, birth_year, consent_by, consent_at)
             VALUES (?, ?, ?, ?, ?, ' . ($self ? 'NOW()' : 'NULL') . ')'
        )->execute([$userId, $place, (int) $input['grade'], $birthYear, $self ? 'self' : 'parent']);
    } elseif ($role === 'teacher') {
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

    // Laišką tėvams siunčiame tik tada, kai paskyra tikrai išsaugota.
    $parentPending = $parentEmail !== null;
    if ($parentPending && !$testing) {
        $childName = text_value($input, 'firstName') . ' ' . text_value($input, 'lastName');
        if (!send_parent_consent($pdo, $userId, $childName, $parentEmail, $lang)) {
            log_error('registracija.php: tėvų laiško išsiųsti nepavyko');
        }
    }
    // Laiškas naujam vartotojui (tik kai paskyra tikrai išsaugota): el. pašto patvirtinimo nuoroda,
    // o kol nepaleista migracija 021 – pasisveikinimas.
    if (!$testing && email_verified($userId, $role) === false) {
        $activityId = $input['activityId'] ?? null;
        send_verification($userId, is_int($activityId) && $activityId > 0 ? $activityId : null);
    } elseif (!$testing) {
        queue_mail($userId, "welcome:u$userId", 'welcome_' . $role, [], ROLE_HOME[$role]);
    }
    // Paskyra sukurta – iškart prijungiame, kad nereikėtų prisijungti dar kartą.
    // Bandomajame režime paskyros nėra, todėl ir prijungti nėra ko.
    if (!$testing) {
        log_in(['id' => $userId, 'password_hash' => $passwordHash]);
    }
    json_response([
        'ok' => true,
        'test' => $testing,
        'parentPending' => $parentPending,
        'loggedIn' => !$testing,
    ]);
} catch (PDOException $error) {
    $pdo->rollBack();
    // 1062 – toks įrašas jau yra (unikalus el. paštas ar kodas).
    if (($error->errorInfo[1] ?? 0) === 1062) {
        $field = str_contains($error->getMessage(), 'email') ? 'email' : 'code';
        $key = $field === 'email' ? 'register.errorEmailTaken' : 'register.errorCodeTaken';
        json_response(['ok' => false, 'errors' => [$field => $key]], 422);
    }
    log_error('registracija.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
