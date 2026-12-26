<?php
// Antras prisijungimo žingsnis administratoriui: vienkartinis kodas el. paštu.
//
// Kaip veikia:
//   1. prisijungti.php patikrina slaptažodį, bet administratoriaus dar neprijungia: send_admin_code() išsiunčia kodą.
//   2. prisijungti-kodas.php patikrina kodą (check_admin_code()) ir tik tada iškviečia log_in().
// Kodo maišas laikomas serverio sesijoje, todėl kodas tinka tik toje naršyklėje, kurioje įvestas slaptažodis.
// Kol kodas neįvestas, sesijoje nėra user_id, todėl current_user() tokio žmogaus nelaiko prisijungusiu.
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/mail.php';
require_once __DIR__ . '/mail_templates.php';
require_once __DIR__ . '/rate_limit.php';

const ADMIN_CODE_MINUTES = 10;       // kiek laiko kodas galioja
const ADMIN_CODE_TRIES = 5;          // kiek kartų galima suklysti įvedant vieną kodą
const ADMIN_CODES_PER_HOUR = 10;     // kiek kodų per valandą išsiunčiame vienai paskyrai (riba duomenų bazėje)

/**
 * Išsiunčia kodą ir įsimena jo maišą sesijoje. Grąžina null, jei pavyko, arba klaidos raktą.
 * Laiško laukiame (nesiunčiame jau atsakę), kad administratorius iškart sužinotų, jei jo išsiųsti nepavyko.
 */
function send_admin_code(array $user, string $lang): ?string
{
    if (!admin_code_quota((int) $user['id'])) {
        return 'login.errorTooManyCodes';
    }

    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    [$subject, $body] = render_mail('admin_code', $lang, [
        'name' => $user['first_name'],
        'code' => $code,
        'minutes' => ADMIN_CODE_MINUTES,
        'link' => site_url() . '/slaptazodis',
    ]);
    if (!send_mail($user['email'], $subject, $body)) {
        log_error('admin_code.php: laiško išsiųsti nepavyko');
        return 'login.errorCodeMail';
    }

    start_session();
    session_regenerate_id(true);
    $_SESSION = [
        'admin_code' => [
            'user_id' => (int) $user['id'],
            'pw' => password_fingerprint($user['password_hash']),
            'hash' => password_hash($code, PASSWORD_DEFAULT),
            'expires' => time() + ADMIN_CODE_MINUTES * 60,
            'tries' => 0,
        ],
    ];
    return null;
}

/** Užskaito kodo siuntimą ir grąžina, ar jo dar galima prašyti. Blokuotų prašymų neskaičiuojame. */
function admin_code_quota(int $userId): bool
{
    $bucket = 'admin-code:user:' . $userId;
    if (rate_limited($bucket, ADMIN_CODES_PER_HOUR, 3600)) {
        return false;
    }
    rate_limit_record($bucket);
    // Tikriname dar kartą: tuo pačiu metu galėjo ateiti daug užklausų.
    return !rate_limited($bucket, ADMIN_CODES_PER_HOUR + 1, 3600);
}

/**
 * Patikrina kodą. Grąžina administratorių (su password_hash, kad tiktų log_in()) arba klaidos raktą.
 * Bandymus galima skaičiuoti sesijoje: ištrynus slapuką dingsta ir pats kodas, o naujų kodų skaičių
 * riboja duomenų bazė.
 */
function check_admin_code(string $code): array|string
{
    start_session();
    $pending = $_SESSION['admin_code'] ?? null;
    if (!is_array($pending) || $pending['expires'] < time() || $pending['tries'] >= ADMIN_CODE_TRIES) {
        unset($_SESSION['admin_code']);
        return 'login.errorCodeExpired';
    }
    $_SESSION['admin_code']['tries']++;
    if (!password_verify($code, $pending['hash'])) {
        return 'login.errorCodeWrong';
    }
    unset($_SESSION['admin_code']); // kodas vienkartinis

    // Per tas minutes paskyra galėjo būti ištrinta, o rolė ar slaptažodis – pakeisti.
    $stmt = db()->prepare(
        "SELECT id, email, role, first_name, last_name, password_hash FROM users WHERE id = ? AND role = 'admin'"
    );
    $stmt->execute([$pending['user_id']]);
    $user = $stmt->fetch();
    if (!$user || !hash_equals($pending['pw'], password_fingerprint($user['password_hash']))) {
        return 'login.errorCodeExpired';
    }
    return $user;
}
