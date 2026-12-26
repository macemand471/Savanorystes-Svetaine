<?php
// El. pašto patvirtinimas (migracija 021): kiekvienas užsiregistravęs paspaudžia nuorodą laiške.
// Registruojantis galima įrašyti svetimą el. paštą, todėl, kol nuoroda nepaspausta:
//   - mokytojo, mokyklos ar organizacijos prašymo nerodome ir negalime patvirtinti (admin/, mokykla/);
//   - naujo mokinio paskyra neveikia (require_verified_student()).
// Kol migracija nepaleista, viskas veikia kaip anksčiau.
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/mail_queue.php';

const VERIFY_ROLES = ['student', 'teacher', 'organization', 'school'];
const VERIFY_VALID_HOURS = 24;
// Mokiniai, užsiregistravę anksčiau, apie patvirtinimą nežinojo: jų tik paprašome, bet paskyros nestabdome,
// kad niekas neprarastų savo valandų.
const STUDENT_VERIFY_FROM = '2026-12-27 00:00:00';

function email_verification_ready(): bool
{
    return has_migration('021_pasto_patvirtinimas');
}

/** Ar vartotojas patvirtino el. paštą. null – patvirtinti nereikia (kita rolė arba nėra migracijos). */
function email_verified(int $userId, string $role): ?bool
{
    if (!email_verification_ready() || !in_array($role, VERIFY_ROLES, true)) {
        return null;
    }
    $stmt = db()->prepare('SELECT email_verified_at IS NOT NULL FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    return (bool) $stmt->fetchColumn();
}

/** Ar mokinio paskyra dar neveikia: el. paštas nepatvirtintas, o užsiregistruota jau galiojant šiai tvarkai. */
function student_email_blocked(int $userId): bool
{
    if (email_verified($userId, 'student') !== false) {
        return false;
    }
    $stmt = db()->prepare('SELECT created_at >= ? FROM users WHERE id = ?');
    $stmt->execute([STUDENT_VERIFY_FROM, $userId]);
    return (bool) $stmt->fetchColumn();
}

/** Prisijungęs mokinys, kurio paskyra jau veikia. Kitaip – 401, 403 „role“ arba 403 „signup.needsEmail“. */
function require_verified_student(): array
{
    $user = require_role('student');
    if (student_email_blocked((int) $user['id'])) {
        json_response(['ok' => false, 'error' => 'signup.needsEmail'], 403);
    }
    return $user;
}

/** Sustabdo užklausą (409), jei paskyros, kurią norima patvirtinti, el. paštas dar nepatvirtintas. */
function require_verified_email(int $userId, string $role): void
{
    if (email_verified($userId, $role) === false) {
        json_response(['ok' => false, 'error' => 'verify.notVerified'], 409);
    }
}

/** Įrašo, kad el. paštas patvirtintas (paspausta nuoroda laiške), ir ištrina panaudotas nuorodas. */
function mark_email_verified(int $userId): void
{
    db()->prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?')
        ->execute([$userId]);
    if (email_verification_ready()) {
        db()->prepare('DELETE FROM email_verifications WHERE user_id = ?')->execute([$userId]);
    }
}

/**
 * Sukuria nuorodą ir išsiunčia laišką, kai naršyklė jau gavo atsakymą.
 * $activityId – veikla, į kurią mokinys norėjo užsirašyti prieš registraciją: patvirtinęs paštą prie jos grįš.
 */
function send_verification(int $userId, ?int $activityId = null): void
{
    $stmt = db()->prepare('SELECT email, role, first_name, lang FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $user = $stmt->fetch();

    db()->exec('DELETE FROM email_verifications WHERE expires_at < NOW()');
    // Žetonas keliauja tik laiške, duomenų bazėje – tik jo maišas (kaip slaptažodžio atkūrime).
    $token = bin2hex(random_bytes(32));
    db()->prepare(
        'INSERT INTO email_verifications (user_id, token_hash, expires_at)
         VALUES (?, ?, NOW() + INTERVAL ' . VERIFY_VALID_HOURS . ' HOUR)'
    )->execute([$userId, hash('sha256', $token)]);

    $template = $user['role'] === 'student' ? 'verify_email_student' : 'verify_email';
    [$subject, $body] = render_mail($template, $user['lang'], [
        'name' => $user['first_name'],
        'hours' => VERIFY_VALID_HOURS,
        'link' => site_url() . '/el-pastas?token=' . $token . ($activityId ? '&veikla=' . $activityId : ''),
    ]);
    send_mail_after_response($user['email'], $subject, $body);
}

/**
 * Prisijungus nepatvirtintam vartotojui, išsiunčia naują nuorodą, jei ankstesnė jau nebegalioja (arba jos
 * nebuvo). Laiško klaida prisijungti netrukdo.
 */
function send_verification_on_login(int $userId, string $role): void
{
    try {
        if (email_verified($userId, $role) !== false) {
            return;
        }
        $stmt = db()->prepare('SELECT COUNT(*) FROM email_verifications WHERE user_id = ? AND expires_at > NOW()');
        $stmt->execute([$userId]);
        if ((int) $stmt->fetchColumn() === 0) {
            send_verification($userId);
        }
    } catch (Throwable $error) {
        log_error('email_verification.php: ' . $error->getCode()); // be vartotojo duomenų
    }
}
