<?php
// El. pašto patvirtinimas (migracija 021): mokytojas, mokykla ar organizacija paspaudžia nuorodą laiške.
// Registruojantis galima įrašyti svetimą el. paštą, todėl nepatvirtintos paskyros negali patvirtinti
// nei komanda (admin/patvirtinti.php), nei mokykla (mokykla/mokytojas.php).
// Kol migracija nepaleista, viskas veikia kaip anksčiau.
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/mail_queue.php';

const VERIFY_ROLES = ['teacher', 'organization', 'school']; // mokiniams patvirtinimo nereikia
const VERIFY_VALID_DAYS = 7;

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

/** Sukuria nuorodą ir išsiunčia laišką, kai naršyklė jau gavo atsakymą. */
function send_verification(int $userId): void
{
    $stmt = db()->prepare('SELECT email, first_name, lang FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $user = $stmt->fetch();

    db()->exec('DELETE FROM email_verifications WHERE expires_at < NOW()');
    // Žetonas keliauja tik laiške, duomenų bazėje – tik jo maišas (kaip slaptažodžio atkūrime).
    $token = bin2hex(random_bytes(32));
    db()->prepare(
        'INSERT INTO email_verifications (user_id, token_hash, expires_at)
         VALUES (?, ?, NOW() + INTERVAL ' . VERIFY_VALID_DAYS . ' DAY)'
    )->execute([$userId, hash('sha256', $token)]);

    [$subject, $body] = render_mail('verify_email', $user['lang'], [
        'name' => $user['first_name'],
        'days' => VERIFY_VALID_DAYS,
        'link' => site_url() . '/el-pastas?token=' . $token,
    ]);
    send_mail_after_response($user['email'], $subject, $body);
}
