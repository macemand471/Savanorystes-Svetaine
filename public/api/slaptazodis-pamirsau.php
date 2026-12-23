<?php
// POST /api/slaptazodis-pamirsau.php – „Pamiršai slaptažodį?“: { email, lang }.
// Jei toks vartotojas yra, jam išsiunčiama vienkartinė nuoroda (galioja 1 valandą).
// Atsakymas visada tas pats ({ ok: true }), kad nebūtų galima sužinoti, kas užsiregistravęs.
declare(strict_types=1);

require __DIR__ . '/_lib/auth.php';
require __DIR__ . '/_lib/mail_queue.php';
require __DIR__ . '/_lib/rate_limit.php';
require __DIR__ . '/_lib/validate.php';

const RESET_VALID_MINUTES = 60;
const RESETS_PER_USER_HOUR = 3;  // daugiau laiškų tam pačiam žmogui per valandą nesiunčiame
const RESETS_PER_SESSION = 3;    // ir ne daugiau kaip 3 prašymai per 10 min. iš vienos sesijos
const RESET_SESSION_WINDOW = 600;
const RESETS_PER_IP_HOUR = 20;   // ir ne daugiau kaip 20 per valandą iš vieno IP (sesiją galima apeiti)

require_method('POST');
require_csrf();

$input = read_json_body();
$email = mb_strtolower(text_value($input, 'email'));
$lang = text_value($input, 'lang') === 'en' ? 'en' : 'lt';
if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(['ok' => false, 'errors' => ['email' => 'form.errorEmail']], 422);
}

$now = time();
$recent = array_filter(
    $_SESSION['resets'] ?? [],
    static fn ($time) => is_int($time) && $time > $now - RESET_SESSION_WINDOW
);
if (count($recent) >= RESETS_PER_SESSION || rate_limited(ip_bucket('reset'), RESETS_PER_IP_HOUR, 3600)) {
    json_response(['ok' => false, 'error' => 'reset.errorTooMany'], 429);
}
$recent[] = $now;
$_SESSION['resets'] = array_values($recent);
rate_limit_record(ip_bucket('reset'));

try {
    $pdo = db();
    $stmt = $pdo->prepare('SELECT id, email, first_name FROM users WHERE email = ?');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if ($user) {
        $count = $pdo->prepare(
            'SELECT COUNT(*) FROM password_resets WHERE user_id = ? AND created_at > NOW() - INTERVAL 1 HOUR'
        );
        $count->execute([$user['id']]);
        if ((int) $count->fetchColumn() < RESETS_PER_USER_HOUR) {
            // Žetonas keliauja tik laiške, duomenų bazėje – tik jo maišas.
            $token = bin2hex(random_bytes(32));
            $pdo->prepare(
                'INSERT INTO password_resets (user_id, token_hash, expires_at)
                 VALUES (?, ?, NOW() + INTERVAL ' . RESET_VALID_MINUTES . ' MINUTE)'
            )->execute([$user['id'], hash('sha256', $token)]);

            $link = site_url() . '/slaptazodis?token=' . $token;
            send_reset_after_response($user['email'], reset_subject($lang), reset_body($lang, $user['first_name'], $link));
        }
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    log_error('slaptazodis-pamirsau.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}

/**
 * Išsiunčia laišką, kai naršyklė jau gavo atsakymą. Pašto serveris atsako tik po sekundės ar kelių,
 * todėl laukiant pagal atsakymo laiką būtų galima sužinoti, kas užsiregistravęs.
 * Į eilę (queue_mail) nededame, nes joje laiško tekstas su nuoroda liktų duomenų bazėje.
 */
function send_reset_after_response(string $to, string $subject, string $body): void
{
    register_shutdown_function(static function () use ($to, $subject, $body): void {
        finish_browser_response();
        if (!send_mail($to, $subject, $body)) {
            log_error('slaptazodis-pamirsau.php: laiško išsiųsti nepavyko');
        }
    });
}

function reset_subject(string $lang): string
{
    return $lang === 'en' ? 'Voluntis: reset your password' : 'Voluntis: naujas slaptažodis';
}

function reset_body(string $lang, string $name, string $link): string
{
    if ($lang === 'en') {
        return "Hello, $name,\n\n"
            . "Someone asked to reset your Voluntis password. To choose a new one, open this link:\n\n"
            . "$link\n\n"
            . "The link works once and expires in 1 hour.\n"
            . "If it wasn't you, just ignore this email: your password stays the same.\n\n"
            . "Voluntis\n";
    }
    return "Sveiki, $name,\n\n"
        . "Gavome prašymą pakeisti jūsų Voluntis slaptažodį. Naują slaptažodį galite susikurti čia:\n\n"
        . "$link\n\n"
        . "Nuoroda veikia vieną kartą ir galioja 1 valandą.\n"
        . "Jei to neprašėte, tiesiog ignoruokite šį laišką: slaptažodis liks tas pats.\n\n"
        . "Voluntis\n";
}
