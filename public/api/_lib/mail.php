<?php
// Laiškų siuntimas per Hostinger PHP mail().
// config.php: 'mail_from' – siuntėjo adresas (turi būti sukurta pašto dėžutė voluntis.lt domene),
// 'mail_debug' => true – tik kompiuteryje: laiškas nesiunčiamas, o įrašomas į PHP klaidų žurnalą.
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
    $headers = [
        'From' => 'Voluntis <' . $from . '>',
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => '8bit',
    ];
    return mail($to, mb_encode_mimeheader($subject, 'UTF-8'), $body, $headers, '-f' . $from);
}

/** Svetainės adresas nuorodoms laiškuose. Imame iš config, ne iš užklausos (jos Host galima suklastoti). */
function site_url(): string
{
    return rtrim(config()['site_url'] ?? 'https://voluntis.lt', '/');
}
