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

    if ($role === 'teacher' || $role === 'organization' || $role === 'school') {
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

    if (($input['agree'] ?? false) !== true) {
        $errors['agree'] = 'register.errorAgree';
    }
    return $errors;
}
