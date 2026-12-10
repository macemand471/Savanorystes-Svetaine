<?php
// Registracijos formos patikrinimas serveryje. Tos pačios taisyklės kaip src/js/validate.js
// (naršyklės patikrinimu nepasitikime). Klaidos grąžinamos kaip i18n raktai: ['laukas' => 'raktas'].
declare(strict_types=1);

const ROLES = ['student', 'teacher', 'organization', 'school'];
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // password_hash (bcrypt) daugiau nei 72 baitų neskaito

function text_value(array $input, string $key): string
{
    $value = $input[$key] ?? '';
    return is_string($value) ? trim($value) : '';
}

function validate_registration(array $input): array
{
    $errors = [];
    $role = text_value($input, 'role');
    if (!in_array($role, ROLES, true)) {
        $errors['role'] = 'register.errorRole';
    }

    $firstName = text_value($input, 'firstName');
    $lastName = text_value($input, 'lastName');
    if (mb_strlen($firstName) < 2 || mb_strlen($firstName) > 60) {
        $errors['firstName'] = 'register.errorFirstName';
    }
    if (mb_strlen($lastName) < 2 || mb_strlen($lastName) > 60) {
        $errors['lastName'] = 'register.errorLastName';
    }

    $email = text_value($input, 'email');
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'form.errorEmail';
    }

    // Slaptažodžio netrimuojame: tarpai jame leidžiami.
    $password = is_string($input['password'] ?? null) ? $input['password'] : '';
    if (mb_strlen($password) < PASSWORD_MIN || strlen($password) > PASSWORD_MAX) {
        $errors['password'] = 'register.errorPassword';
    }

    // Visos rolės nurodo vietą: mokinys ir mokytojas – mokyklą, organizacija – savo pavadinimą.
    if (in_array($role, ROLES, true)) {
        $place = text_value($input, 'placeName');
        if (mb_strlen($place) < 2 || mb_strlen($place) > 150) {
            $errors['placeName'] = 'register.errorPlaceName';
        }
    }
    if ($role === 'organization' || $role === 'school') {
        if (!preg_match('/^\d{9}$/', text_value($input, 'code'))) {
            $errors['code'] = 'register.errorCode';
        }
    }

    if ($role === 'student') {
        $errors += validate_student_fields($input, $email);
    }

    if (($input['agree'] ?? false) !== true) {
        $errors['agree'] = 'register.errorAgree';
    }
    return $errors;
}

/** Klasės, kuriose mokiniai atlieka socialinę-pilietinę veiklą. */
const STUDENT_GRADES = [5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Mokinio papildomi laukai: klasė (5–12), ar jam jau 14 metų (age: 'over14' | 'under14'),
 * o jaunesniam – tėvų el. paštas (jiems siunčiame sutikimo laišką).
 */
function validate_student_fields(array $input, string $ownEmail): array
{
    $errors = [];
    $grade = $input['grade'] ?? null;
    if (is_string($grade) && ctype_digit($grade)) {
        $grade = (int) $grade;
    }
    if (!in_array($grade, STUDENT_GRADES, true)) {
        $errors['grade'] = 'register.errorGrade';
    }
    $age = text_value($input, 'age');
    if ($age !== 'over14' && $age !== 'under14') {
        $errors['age'] = 'register.errorAge';
    }
    if ($age === 'under14') {
        $parentEmail = mb_strtolower(text_value($input, 'parentEmail'));
        if (strlen($parentEmail) > 254 || !filter_var($parentEmail, FILTER_VALIDATE_EMAIL)) {
            $errors['parentEmail'] = 'form.errorEmail';
        } elseif ($parentEmail === mb_strtolower($ownEmail)) {
            // Tėvų laiškas turi nueiti tėvams, ne pačiam mokiniui.
            $errors['parentEmail'] = 'register.errorParentSame';
        }
    }
    return $errors;
}
