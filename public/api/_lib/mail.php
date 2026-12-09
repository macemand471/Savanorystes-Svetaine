<?php
// Laiškų siuntimas.
// Pagrindinis būdas – per Hostinger pašto serverį (SMTP), prisijungus prie pašto dėžutės. Tada laiškas
// pasirašomas DKIM ir Gmail jį priima. PHP mail() Gmail dažnai atmeta arba meta į šlamštą, todėl jis
// naudojamas tik tada, kai config.php nėra 'smtp_password'.
//
// config.php:
//   'mail_from'     – siuntėjo adresas (pašto dėžutė voluntis.lt domene, sukurta hPanel -> El. paštai);
//   'smtp_password' – tos dėžutės slaptažodis (tik config.php, niekada ne kode);
//   'smtp_host', 'smtp_port' – nebūtini, numatyta smtp.hostinger.com:465 (SSL);
//   'mail_debug' => true – tik kompiuteryje: laiškas nesiunčiamas, o įrašomas į PHP klaidų žurnalą.
declare(strict_types=1);

require_once __DIR__ . '/config.php';

/** Išsiunčia paprasto teksto laišką. Grąžina, ar pavyko perduoti siuntimui. */
function send_mail(string $to, string $subject, string $body): bool
{
    $config = config();
    if (($config['mail_debug'] ?? false) === true) {
        error_log("LAIŠKAS (mail_debug) kam: $to\n$subject\n$body");
        return true;
    }
    $from = $config['mail_from'] ?? 'no-reply@voluntis.lt';
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || !filter_var($from, FILTER_VALIDATE_EMAIL)) {
        return false;
    }
    $password = (string) ($config['smtp_password'] ?? '');
    if ($password === '') {
        return send_with_php_mail($from, $to, $subject, $body);
    }
    try {
        smtp_send(
            (string) ($config['smtp_host'] ?? 'smtp.hostinger.com'),
            (int) ($config['smtp_port'] ?? 465),
            $from,
            $password,
            $to,
            build_message($from, $to, $subject, $body)
        );
        return true;
    } catch (Throwable $error) {
        error_log('mail.php SMTP: ' . $error->getMessage()); // be gavėjo adreso ir turinio
        return false;
    }
}

/** Atsarginis būdas, kai SMTP nenustatytas. */
function send_with_php_mail(string $from, string $to, string $subject, string $body): bool
{
    $headers = [
        'From' => 'Voluntis <' . $from . '>',
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => '8bit',
    ];
    return mail($to, mb_encode_mimeheader($subject, 'UTF-8'), $body, $headers, '-f' . $from);
}

/** Visas laiškas (antraštės + turinys) SMTP DATA komandai. */
function build_message(string $from, string $to, string $subject, string $body): string
{
    $domain = substr(strrchr($from, '@') ?: '@voluntis.lt', 1);
    $headers = [
        'Date: ' . date('r'),
        'From: Voluntis <' . $from . '>',
        'To: <' . $to . '>',
        'Subject: ' . mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n"),
        'Message-ID: <' . bin2hex(random_bytes(16)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    $text = str_replace(["\r\n", "\r"], "\n", $body);
    $encoded = rtrim(chunk_split(base64_encode(str_replace("\n", "\r\n", $text)), 76, "\r\n"));
    return implode("\r\n", $headers) . "\r\n\r\n" . $encoded;
}

/** Paprastas SMTP klientas: SSL ryšys, AUTH LOGIN, vienas gavėjas. Klaidos atveju meta išimtį. */
function smtp_send(string $host, int $port, string $user, string $password, string $to, string $message): void
{
    $context = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
    $socket = stream_socket_client("ssl://$host:$port", $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $context);
    if ($socket === false) {
        throw new RuntimeException("nepavyko prisijungti prie $host:$port ($errno)");
    }
    stream_set_timeout($socket, 15);
    try {
        smtp_expect($socket, 220);
        smtp_command($socket, 'EHLO ' . (gethostname() ?: 'voluntis.lt'), 250);
        smtp_command($socket, 'AUTH LOGIN', 334);
        smtp_command($socket, base64_encode($user), 334);
        smtp_command($socket, base64_encode($password), 235, 'AUTH');
        smtp_command($socket, 'MAIL FROM:<' . $user . '>', 250);
        smtp_command($socket, 'RCPT TO:<' . $to . '>', [250, 251]);
        smtp_command($socket, 'DATA', 354);
        // Eilutės, prasidedančios tašku, padvigubinamos (SMTP taisyklė).
        $data = preg_replace('/^\./m', '..', $message);
        smtp_command($socket, $data . "\r\n.", 250, 'DATA');
        fwrite($socket, "QUIT\r\n");
    } finally {
        fclose($socket);
    }
}

/** Išsiunčia komandą ir patikrina atsakymo kodą. $label – kas rašoma į žurnalą vietoj komandos. */
function smtp_command($socket, string $command, int|array $expect, ?string $label = null): void
{
    fwrite($socket, $command . "\r\n");
    smtp_expect($socket, $expect, $label ?? strtok($command, ' :'));
}

/** Perskaito (galimai kelių eilučių) atsakymą ir patikrina kodą. */
function smtp_expect($socket, int|array $expect, string $step = 'pradžia'): void
{
    $reply = '';
    while (($line = fgets($socket, 515)) !== false) {
        $reply .= $line;
        if (strlen($line) < 4 || $line[3] === ' ') {
            break;
        }
    }
    $code = (int) substr($reply, 0, 3);
    if (!in_array($code, (array) $expect, true)) {
        throw new RuntimeException("$step: serveris atsakė " . trim(substr($reply, 0, 200)));
    }
}

/** Svetainės adresas nuorodoms laiškuose. Imame iš config, ne iš užklausos (jos Host galima suklastoti). */
function site_url(): string
{
    return rtrim(config()['site_url'] ?? 'https://voluntis.lt', '/');
}
