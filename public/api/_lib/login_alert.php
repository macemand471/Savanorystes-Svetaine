<?php
// Laiškas paskyros savininkui, kai jo slaptažodį kas nors spėlioja iš daug tinklų (ribos – _lib/auth.php).
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/mail_queue.php';

/**
 * Jei paskyra spėliojama, įrašo savininkui laišką (ne daugiau kaip vieną per dieną).
 * Viskas daroma tik išsiuntus atsakymą naršyklei: kitaip pagal atsakymo laiką būtų galima sužinoti,
 * kas užsiregistravęs.
 */
function alert_login_guessing(string $email): void
{
    register_shutdown_function(static function () use ($email): void {
        finish_browser_response();
        try {
            if (!login_guessing($email)) {
                return;
            }
            $stmt = db()->prepare('SELECT id, role FROM users WHERE email = ?');
            $stmt->execute([$email]);
            $user = $stmt->fetch();
            if ($user) {
                $template = $user['role'] === 'student' ? 'login_guessing_student' : 'login_guessing';
                queue_mail((int) $user['id'], "login-guessing:u{$user['id']}:" . date('Y-m-d'), $template, [], '/slaptazodis');
            }
        } catch (Throwable $error) {
            log_error('login_alert.php: ' . $error->getCode()); // be el. pašto
        }
    });
}
