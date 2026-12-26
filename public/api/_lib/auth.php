<?php
// Prisijungimas: kas dabar prisijungęs, prisijungimas, atsijungimas ir bandymų ribojimas.
//
// Kiekviename api/ faile, kuriam reikia prisijungusio vartotojo:
//   $user = require_login();             // bet kuris prisijungęs
//   $user = require_role('teacher');     // tik mokytojas (galima kelios rolės)
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

// Spėliojimo ribojimas per 15 minučių. Pagrindinė riba skaičiuojama paskyrai IR tinklui (IP) kartu: kas spėlioja
// svetimą slaptažodį, sustabdo tik save, o savininkas iš kitur prisijungia kaip įprastai.
const LOGIN_MAX_FAILS = 5;            // tai pačiai paskyrai iš to paties tinklo
const LOGIN_MAX_FAILS_IP = 60;        // visoms paskyroms iš vieno tinklo (mokykloje juo naudojasi daug mokinių)
// Kai ta pati paskyra spėliojama iš daug tinklų:
const LOGIN_GUESSING_FROM = 20;       // nuo tiek nesėkmių bandymus lėtiname ir parašome savininkui
const LOGIN_MAX_FAILS_GUESSING = 2;   // tada kiekvienam tinklui lieka tik tiek bandymų
const LOGIN_MAX_FAILS_EMAIL = 100;    // kraštutinė riba paskyrai iš visų tinklų kartu
const LOGIN_WINDOW_MINUTES = 15;

/**
 * Trumpas slaptažodžio maišo „antspaudas“ sesijoje. Pakeitus slaptažodį jis nebesutampa,
 * todėl visos kitos to vartotojo sesijos (pvz., pavogtos) automatiškai atjungiamos.
 */
function password_fingerprint(string $passwordHash): string
{
    return substr(hash('sha256', $passwordHash), 0, 16);
}

/**
 * Prisijungęs vartotojas arba null. Duomenys imami iš duomenų bazės kiekvienai užklausai.
 * Po SESSION_IDLE_SECONDS be užklausų vartotojas atjungiamas. $countsAsActivity = false – tik patikrinti,
 * ar dar prisijungęs, bet termino nepratęsti (kai puslapis pasitikrina pats, be žmogaus veiksmo).
 */
function current_user(bool $countsAsActivity = true): ?array
{
    // Be sesijos slapuko niekas negali būti prisijungęs – naujos sesijos nekuriame.
    if (session_status() !== PHP_SESSION_ACTIVE && !isset($_COOKIE[SESSION_NAME])) {
        return null;
    }
    start_session();
    $id = $_SESSION['user_id'] ?? null;
    if (!is_int($id)) {
        return null;
    }
    $lastSeen = $_SESSION['seen'] ?? time(); // senesnės sesijos šio laiko dar neturi – skaičiuojame nuo dabar
    if (time() - $lastSeen >= SESSION_IDLE_SECONDS) {
        log_out();
        return null;
    }
    $_SESSION['seen'] = $countsAsActivity ? time() : $lastSeen;
    $stmt = db()->prepare(
        'SELECT id, email, role, first_name, last_name, password_hash FROM users WHERE id = ?'
    );
    $stmt->execute([$id]);
    $user = $stmt->fetch();
    $stamp = $_SESSION['pw'] ?? '';
    if (!$user || !is_string($stamp) || !hash_equals(password_fingerprint($user['password_hash']), $stamp)) {
        log_out(); // paskyra ištrinta arba slaptažodis pakeistas
        return null;
    }
    unset($user['password_hash']);
    return $user;
}

/** Sustabdo užklausą (401), jei niekas neprisijungęs. Grąžina vartotoją. */
function require_login(): array
{
    $user = current_user();
    if ($user === null) {
        json_response(['ok' => false, 'error' => 'login'], 401);
    }
    return $user;
}

/** Ar komanda (admin) jau patvirtino šio mokyklos atstovo mokyklą. */
function school_approved(int $userId): bool
{
    $stmt = db()->prepare('SELECT approved_at FROM schools WHERE user_id = ?');
    $stmt->execute([$userId]);
    $approvedAt = $stmt->fetchColumn();
    return $approvedAt !== false && $approvedAt !== null;
}

/**
 * Ar mokytojas patvirtintas: jį patvirtino jo mokykla (migracija 015) arba komanda (migracija 016).
 * Mokytoju užsiregistruoti gali bet kas, todėl nepatvirtintas mokytojas mokinių duomenų nemato,
 * klasių nekuria ir skelbimų vaikams nerašo.
 * Mokyklos patvirtinimas galioja tik tol, kol pati mokykla patvirtinta: komandai atmetus ar ištrynus
 * netikrą mokyklą, jos „patvirtinti“ mokytojai mokinių nebemato.
 */
function teacher_approved(int $userId): bool
{
    $checks = [];
    if (has_migration('015_mokytoju_mokyklos')) {
        $checks[] = "(t.school_status = 'confirmed' AND EXISTS (
            SELECT 1 FROM schools s WHERE s.id = t.school_id AND s.approved_at IS NOT NULL))";
    }
    if (has_migration('016_saugumas')) {
        $checks[] = 't.approved_at IS NOT NULL';
    }
    if ($checks === []) {
        return false; // dar nėra kaip patvirtinti
    }
    // $checks – tik mūsų pačių tekstas, ne vartotojo įvestis.
    $stmt = db()->prepare('SELECT ' . implode(' OR ', $checks) . ' FROM teachers t WHERE t.user_id = ?');
    $stmt->execute([$userId]);
    return (bool) $stmt->fetchColumn();
}

/**
 * Ar klasės savininkas (mokytojas ar mokykla) patvirtintas. Pagal tai mokinys gali prisijungti
 * prie klasės, o savininkas – tvarkyti klases.
 */
function class_owner_approved(int $userId, string $role): bool
{
    if ($role === 'teacher') {
        return teacher_approved($userId);
    }
    return $role === 'school' && school_approved($userId);
}

/**
 * Klasių ir mokyklos veiklų savininkas: mokytojas arba mokykla (mokyklos atstovas).
 * Naujas klases kuria tik mokytojai (žr. mokytojas/klase.php). Mokykla veiklas kurti ir anksčiau
 * sukurtas savo klases keisti gali tik tada, kai ją patvirtino komanda
 * (kaip ir organizacija valandas). Kitaip – 403 { error: 'sch.notApproved' }.
 * Mokytojas – tik tada, kai jį patvirtino mokykla arba komanda. Kitaip – 403 { error: 'tch.notApproved' }.
 * Visi duomenys toliau filtruojami pagal classes.teacher_id = šio vartotojo ID, todėl mokykla
 * mato tik savo klases, o mokytojas – tik savo.
 */
function require_class_owner(): array
{
    $user = require_role('teacher', 'school');
    if ($user['role'] === 'school' && !school_approved((int) $user['id'])) {
        json_response(['ok' => false, 'error' => 'sch.notApproved'], 403);
    }
    if ($user['role'] === 'teacher' && !teacher_approved((int) $user['id'])) {
        json_response(['ok' => false, 'error' => 'tch.notApproved'], 403);
    }
    return $user;
}

/** Sustabdo užklausą (403), jei vartotojo rolė ne viena iš nurodytų. */
function require_role(string ...$roles): array
{
    $user = require_login();
    if (!in_array($user['role'], $roles, true)) {
        json_response(['ok' => false, 'error' => 'role'], 403);
    }
    return $user;
}

/**
 * Ar šis administratorius yra vyriausiasis (tik jis gali ištrinti kitus administratorius).
 * Jo el. paštas įrašomas config.php: 'super_admin_email'. Laikome config.php, ne duomenų bazėje,
 * kad net ir kitas adminas negalėtų savęs paskirti vyriausiuoju. Jei įrašo nėra – vyriausiojo nėra,
 * ir kitų administratorių ištrinti negali niekas.
 */
function is_super_admin(array $user): bool
{
    $email = trim((string) (config()['super_admin_email'] ?? ''));
    return $user['role'] === 'admin'
        && $email !== ''
        && strcasecmp($email, (string) $user['email']) === 0;
}

/** Prijungia vartotoją: nauja sesijos ID (apsauga nuo sesijos „pakišimo“) ir švarūs duomenys. */
function log_in(array $user): void
{
    start_session();
    session_regenerate_id(true);
    // Senas CSRF žetonas taip pat dingsta – svetainė prieš kitą formą pasiims naują.
    $_SESSION = [
        'user_id' => (int) $user['id'],
        'pw' => password_fingerprint($user['password_hash']),
        'seen' => time(),
    ];
    mark_login((int) $user['id']);
}

/**
 * Įrašo prisijungimo laiką ir atšaukia įspėjimą apie trynimą (migracija 018).
 * Pagal šį laiką nenaudojamos mokinių paskyros ištrinamos po 12 mėn. (_lib/retention.php).
 */
function mark_login(int $userId): void
{
    if (!has_migration('018_saugojimas')) {
        return;
    }
    db()->prepare('UPDATE users SET last_login_at = NOW(), deletion_warned_at = NULL WHERE id = ?')
        ->execute([$userId]);
}

/** Atjungia: ištrina sesijos duomenis ir slapuką. */
function log_out(): void
{
    start_session();
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'secure' => $params['secure'],
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_destroy();
}

/** Tai, ką apie vartotoją galima rodyti svetainėje (be el. pašto ir ID). */
function public_user(array $user): array
{
    return [
        'firstName' => $user['first_name'],
        'lastName' => $user['last_name'],
        'role' => $user['role'],
    ];
}

/**
 * Papildoma informacija erdvės viršui: organizacijai – pavadinimas, ar ją patvirtino komanda
 * ir, jei atmetė, kodėl;
 * mokytojui – mokyklos pavadinimas ir ar mokykla jį patvirtino; mokyklai – pavadinimas ir ar ją patvirtino komanda.
 * Kitoms rolėms – nieko.
 */
function account_details(array $user): array
{
    if ($user['role'] === 'organization') {
        // Atmetimo priežastis (migracija 005) – kad organizacija matytų, kodėl jos nepatvirtino.
        $rejectColumns = has_migration('005_atmetimai')
            ? 'rejected_at, rejection_reason'
            : 'NULL AS rejected_at, NULL AS rejection_reason';
        $stmt = db()->prepare("SELECT name, approved_at, $rejectColumns FROM organizations WHERE user_id = ?");
        $stmt->execute([$user['id']]);
        $org = $stmt->fetch();
        $rejected = $org !== false && $org['approved_at'] === null && $org['rejected_at'] !== null;
        return [
            'organizationName' => $org ? $org['name'] : null,
            'organizationApproved' => $org !== false && $org['approved_at'] !== null,
            'organizationRejectionReason' => $rejected ? $org['rejection_reason'] : null,
        ];
    }
    if ($user['role'] === 'teacher') {
        // Ar mokykla patvirtino mokytoją (migracija 015) – tada ji mato jo klases.
        $statusColumn = has_migration('015_mokytoju_mokyklos') ? 'school_status' : 'NULL AS school_status';
        $stmt = db()->prepare("SELECT school_name, $statusColumn FROM teachers WHERE user_id = ?");
        $stmt->execute([$user['id']]);
        $teacher = $stmt->fetch();
        return [
            'schoolName' => $teacher ? $teacher['school_name'] : null,
            'schoolConfirmed' => $teacher !== false && $teacher['school_status'] === 'confirmed',
            // Ar mokytojas jau gali naudotis klasėmis (patvirtino mokykla arba komanda).
            'teacherApproved' => teacher_approved((int) $user['id']),
        ];
    }
    if ($user['role'] === 'school') {
        $stmt = db()->prepare('SELECT name, approved_at FROM schools WHERE user_id = ?');
        $stmt->execute([$user['id']]);
        $school = $stmt->fetch();
        return [
            'schoolName' => $school ? $school['name'] : null,
            'schoolApproved' => $school !== false && $school['approved_at'] !== null,
        ];
    }
    return [];
}

/**
 * Lankytojo IP dvejetaine forma (kaip login_attempts.ip stulpelyje), pagal kurį ribojame bandymus.
 * IPv6 – tik pirma pusė (/64): vienas namų ar mobilus ryšys gauna visą /64 bloką, todėl kitaip
 * ribojimą būtų galima apeiti kiekvienai užklausai pasirinkus kitą adresą.
 */
function client_ip(): string
{
    $ip = inet_pton($_SERVER['REMOTE_ADDR'] ?? '');
    if ($ip === false) {
        return inet_pton('0.0.0.0');
    }
    $isIpv4InIpv6 = str_starts_with($ip, str_repeat("\0", 10) . "\xff\xff"); // ::ffff:1.2.3.4
    return strlen($ip) === 16 && !$isIpv4InIpv6 ? substr($ip, 0, 8) . str_repeat("\0", 8) : $ip;
}

/**
 * Užskaito prisijungimo bandymą PRIEŠ tikrinant slaptažodį ir grąžina, ar jį dar galima tikrinti.
 * Jei bandymą įrašytume tik po patikrinimo, daug vienu metu išsiųstų užklausų spėtų patikrinti
 * slaptažodį anksčiau, nei suveiktų riba. Pavykus prisijungti bandymai ištrinami (clear_failed_logins).
 */
function login_attempt_allowed(string $email): bool
{
    $pdo = db();
    // Seni įrašai nebereikalingi – tvarkomės iš karto.
    $pdo->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 1 DAY');

    $pdo->prepare('INSERT INTO login_attempts (email, ip) VALUES (?, ?)')->execute([$email, client_ip()]);
    $attemptId = (int) $pdo->lastInsertId();

    $accountFails = recent_logins('email = ?', [$email]);
    $maxFails = $accountFails > LOGIN_GUESSING_FROM ? LOGIN_MAX_FAILS_GUESSING : LOGIN_MAX_FAILS;
    $allowed = $accountFails <= LOGIN_MAX_FAILS_EMAIL
        && recent_logins('email = ? AND ip = ?', [$email, client_ip()]) <= $maxFails
        && recent_logins('ip = ?', [client_ip()]) <= LOGIN_MAX_FAILS_IP;
    if (!$allowed) {
        // Užblokuoto bandymo neskaičiuojame, kad blokavimas baigtųsi po 15 min., net jei kas nors vis bando.
        $pdo->prepare('DELETE FROM login_attempts WHERE id = ?')->execute([$attemptId]);
    }
    return $allowed;
}

/** Kiek bandymų per pastarąsias 15 min. $where – tik mūsų pačių tekstas, reikšmės – per $params. */
function recent_logins(string $where, array $params): int
{
    $stmt = db()->prepare(
        "SELECT COUNT(*) FROM login_attempts
         WHERE $where AND attempted_at > NOW() - INTERVAL " . LOGIN_WINDOW_MINUTES . ' MINUTE'
    );
    $stmt->execute($params);
    return (int) $stmt->fetchColumn();
}

/** Ar paskyra dabar spėliojama iš daug tinklų (tada savininkui išsiunčiame laišką). */
function login_guessing(string $email): bool
{
    return recent_logins('email = ?', [$email]) >= LOGIN_GUESSING_FROM;
}

/** Prisijungus ištrina tik šio tinklo bandymus: kitų tinklų spėjimai toliau skaičiuojami. */
function clear_failed_logins(string $email): void
{
    db()->prepare('DELETE FROM login_attempts WHERE email = ? AND ip = ?')->execute([$email, client_ip()]);
}
