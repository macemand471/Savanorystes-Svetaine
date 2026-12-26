<?php
// Sesija ir CSRF apsauga.
// CSRF žetonas: svetainė jį gauna iš /api/csrf.php ir siunčia antraštėje X-CSRF-Token.
// Kita svetainė šio žetono nežino, todėl negali mūsų vardu siųsti formų.
declare(strict_types=1);

require_once __DIR__ . '/response.php';

const SESSION_NAME = 'voluntis';
// Po tiek laiko be jokio veiksmo prisijungęs vartotojas atjungiamas (current_user(), auth.php).
const SESSION_IDLE_SECONDS = 2 * 60 * 60;

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

/** Pradeda sesiją su saugiais slapuko nustatymais. */
function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name(SESSION_NAME);
    session_set_cookie_params([
        'lifetime' => 0,          // iki naršyklės uždarymo
        'path' => '/',
        'secure' => is_https(),   // serveryje visada HTTPS; lokaliai (http) kitaip neveiktų
        'httponly' => true,       // JavaScript slapuko neperskaito
        'samesite' => 'Lax',
    ]);
    // use_strict_mode: nepriimame sesijos ID, kurio nesukūrė pats serveris.
    // gc_maxlifetime: kad PHP neištrintų sesijos anksčiau, nei baigiasi mūsų terminas.
    session_start(['use_strict_mode' => true, 'gc_maxlifetime' => SESSION_IDLE_SECONDS]);
}

/** Grąžina šios sesijos CSRF žetoną (sukuria, jei dar nėra). */
function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** Sustabdo užklausą (403), jei CSRF žetonas neatsiųstas ar neteisingas. */
function require_csrf(): void
{
    start_session();
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $expected = $_SESSION['csrf'] ?? '';
    if ($expected === '' || !is_string($sent) || !hash_equals($expected, $sent)) {
        json_response(['ok' => false, 'error' => 'csrf'], 403);
    }
}
