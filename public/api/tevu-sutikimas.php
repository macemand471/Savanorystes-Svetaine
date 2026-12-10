<?php
// Tėvų sutikimas jaunesnio nei 14 m. mokinio paskyrai (nuoroda iš laiško /tevu-sutikimas?token=...).
//   GET  ?token=...                         -> { ok: true, firstName }  (kieno paskyra)
//   POST { token, answer: 'yes' | 'no' }    -> 'yes' – sutikimas įrašomas, 'no' – paskyra ištrinama
// Nuoroda veikia vieną kartą ir galioja 14 dienų. Prisijungti nereikia: tėvus atpažįstame iš nuorodos.
declare(strict_types=1);

require __DIR__ . '/_lib/student.php';
require __DIR__ . '/_lib/validate.php';

/** Mokinys pagal tėvų nuorodos žetoną arba null (neteisinga, panaudota ar pasibaigusi nuoroda). */
function student_by_token(string $token): ?array
{
    if (!students_ready() || !preg_match('/^[0-9a-f]{64}$/', $token)) {
        return null;
    }
    $stmt = db()->prepare(
        'SELECT s.user_id, u.first_name FROM students s JOIN users u ON u.id = s.user_id
         WHERE s.consent_token_hash = ? AND s.consent_at IS NULL
           AND s.consent_sent_at > NOW() - INTERVAL ' . PARENT_CONSENT_DAYS . ' DAY'
    );
    $stmt->execute([hash('sha256', $token)]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
        $student = student_by_token(is_string($_GET['token'] ?? null) ? $_GET['token'] : '');
        if ($student === null) {
            json_response(['ok' => false, 'error' => 'consent.invalid'], 404);
        }
        // Rodome tik vardą, kad tėvai suprastų, apie kurį vaiką kalbama.
        json_response(['ok' => true, 'firstName' => $student['first_name']]);
    }

    require_method('POST');
    require_csrf();
    $input = read_json_body();
    $answer = text_value($input, 'answer');
    $student = student_by_token(text_value($input, 'token'));
    if ($student === null) {
        json_response(['ok' => false, 'error' => 'consent.invalid'], 404);
    }
    if ($answer === 'yes') {
        db()->prepare(
            'UPDATE students SET consent_at = NOW(), consent_token_hash = NULL WHERE user_id = ?'
        )->execute([$student['user_id']]);
    } elseif ($answer === 'no') {
        // Tėvai nesutiko – vaiko duomenų nelaikome. Kartu ištrinamos ir jo registracijos.
        db()->prepare('DELETE FROM users WHERE id = ? AND role = ?')
            ->execute([$student['user_id'], 'student']);
    } else {
        json_response(['ok' => false], 422);
    }
    json_response(['ok' => true, 'answer' => $answer]);
} catch (Throwable $error) {
    error_log('tevu-sutikimas.php: ' . $error->getCode()); // be vartotojo duomenų
    json_response(['ok' => false], 500);
}
