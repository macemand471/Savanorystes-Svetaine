<?php
// POST /api/mokinys/profilis.php – mokinys pakeičia savo mokyklą ir klasę: { placeName, grade }.
// Mokytojo klasė ir valandos lieka: kitą mokytojo klasę mokinys pasirenka su kodu (mokinys/klase.php).
declare(strict_types=1);

require __DIR__ . '/../_lib/student.php';
require __DIR__ . '/../_lib/validate.php';

require_method('POST');
require_csrf();

try {
    $user = require_verified_student();
    if (!students_ready()) {
        json_response(['ok' => false, 'error' => 'signup.needsMigration'], 409);
    }
    $input = read_json_body();
    $place = text_value($input, 'placeName');
    $grade = grade_value($input);
    $errors = [];
    if (!valid_place_name($place)) {
        $errors['placeName'] = 'register.errorPlaceName';
    }
    if ($grade === null) {
        $errors['grade'] = 'register.errorGrade';
    }
    if ($errors) {
        json_response(['ok' => false, 'errors' => $errors], 422);
    }

    db()->prepare('UPDATE students SET school_name = ?, grade = ? WHERE user_id = ?')
        ->execute([$place, $grade, $user['id']]);
    json_response(['ok' => true, 'schoolName' => $place, 'grade' => $grade]);
} catch (Throwable $error) {
    log_error('mokinys/profilis.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
