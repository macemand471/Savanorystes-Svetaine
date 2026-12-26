<?php
// Registracijos formos patikrinimas serveryje. Tos pačios taisyklės kaip src/js/validate.js
// (naršyklės patikrinimu nepasitikime). Klaidos grąžinamos kaip i18n raktai: ['laukas' => 'raktas'].
declare(strict_types=1);

const ROLES = ['student', 'teacher', 'organization', 'school'];
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // password_hash (bcrypt) daugiau nei 72 baitų neskaito
// Vardas ir pavardė: tik raidės, tarpai, brūkšnelis ir apostrofas. Taip į tėvų laišką
// negalima įrašyti nuorodos ar kito teksto. Ta pati taisyklė – src/js/validate.js (NAME_PATTERN).
const NAME_PATTERN = "/^\\p{L}[\\p{L}\\p{M} '’-]*$/u";

// Dažniausi slaptažodžiai: juos spėliotojai bando pirmiausia. Lyginame mažosiomis raidėmis.
const COMMON_PASSWORDS = [
    '12345678', '123456789', '1234567890', '87654321', '0987654321', '11223344', '123123123', '12341234',
    'password', 'password1', 'password123', 'passw0rd', 'qwertyui', 'qwertyuiop', 'qwerty123', 'qwerty12345',
    '1q2w3e4r', '1qaz2wsx', 'asdfghjk', 'asdfghjkl', 'abcd1234', 'abc12345', 'iloveyou', 'football', 'minecraft',
    'slaptazodis', 'slaptažodis', 'slaptazodis1', 'slaptazodis123', 'mokykla1', 'mokykla123', 'lietuva1',
    'lietuva123', 'vilnius1', 'vilnius123', 'zalgiris', 'žalgiris', 'zalgiris1', 'voluntis', 'voluntis1', 'voluntis123',
];

/** Ar slaptažodį lengva atspėti: dažnas, vienas pasikartojantis simbolis arba tas pats el. paštas. */
function weak_password(string $password, string $email): bool
{
    $lower = mb_strtolower($password);
    $email = mb_strtolower($email);
    return in_array($lower, COMMON_PASSWORDS, true)
        || preg_match('/^(.)\1*$/u', $lower) === 1
        || $lower === $email
        || $lower === strstr($email, '@', true);
}

/** Kodėl naujas slaptažodis netinka (i18n raktas) arba null, jei tinka. */
function password_error(string $password, string $email): ?string
{
    if (mb_strlen($password) < PASSWORD_MIN || strlen($password) > PASSWORD_MAX) {
        return 'register.errorPassword';
    }
    return weak_password($password, $email) ? 'register.errorPasswordWeak' : null;
}

/** Mokyklos ar organizacijos pavadinimas: 2–150 simbolių. */
function valid_place_name(string $place): bool
{
    return mb_strlen($place) >= 2 && mb_strlen($place) <= 150;
}

function valid_name(string $name): bool
{
    return mb_strlen($name) >= 2 && mb_strlen($name) <= 60 && preg_match(NAME_PATTERN, $name) === 1;
}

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
    if (!valid_name($firstName)) {
        $errors['firstName'] = 'register.errorFirstName';
    }
    if (!valid_name($lastName)) {
        $errors['lastName'] = 'register.errorLastName';
    }

    $email = text_value($input, 'email');
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'form.errorEmail';
    }

    // Slaptažodžio netrimuojame: tarpai jame leidžiami.
    $password = is_string($input['password'] ?? null) ? $input['password'] : '';
    $passwordError = password_error($password, $email);
    if ($passwordError !== null) {
        $errors['password'] = $passwordError;
    }

    // Visos rolės nurodo vietą: mokinys ir mokytojas – mokyklą, organizacija – savo pavadinimą.
    if (in_array($role, ROLES, true) && !valid_place_name(text_value($input, 'placeName'))) {
        $errors['placeName'] = 'register.errorPlaceName';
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

// Mokinio amžius pagal gimimo metus: 5 klasėje ~10 m., 12 klasėje ~19 m. (paliekame atsargos).
const STUDENT_MIN_AGE = 9;
const STUDENT_MAX_AGE = 21;
const CONSENT_AGE = 14; // nuo tiek metų vaikas pats duoda sutikimą (Lietuvoje)

/**
 * Ar mokiniui jau 14 metų: 'over14', 'under14' arba null, jei nežinome.
 * Žinome tik gimimo metus, todėl tais metais, kai mokiniui sueina 14, dar klausiame,
 * ar gimtadienis jau buvo ($birthdayPassed: true / false / null – neatsakė).
 */
function student_age_group(int $birthYear, ?bool $birthdayPassed, int $currentYear): ?string
{
    $age = $currentYear - $birthYear;
    if ($age > CONSENT_AGE) {
        return 'over14';
    }
    if ($age < CONSENT_AGE) {
        return 'under14';
    }
    if ($birthdayPassed === null) {
        return null;
    }
    return $birthdayPassed ? 'over14' : 'under14';
}

/** Klasė iš formos (skaičius arba tekstas „8“) arba null, jei tai ne 5–12. */
function grade_value(array $input): ?int
{
    $grade = $input['grade'] ?? null;
    if (is_string($grade) && ctype_digit($grade)) {
        $grade = (int) $grade;
    }
    return in_array($grade, STUDENT_GRADES, true) ? $grade : null;
}

/** Gimimo metai iš formos (skaičius arba tekstas „2012“) arba null. */
function birth_year_value(array $input): ?int
{
    $year = $input['birthYear'] ?? null;
    if (is_string($year) && preg_match('/^\d{4}$/', $year)) {
        $year = (int) $year;
    }
    return is_int($year) ? $year : null;
}

/** Atsakymas „Ar šiais metais jau buvo tavo gimtadienis?“: true / false / null. */
function birthday_passed_value(array $input): ?bool
{
    $answer = text_value($input, 'birthday');
    return $answer === 'yes' ? true : ($answer === 'no' ? false : null);
}

/**
 * Mokinio papildomi laukai: klasė (5–12), gimimo metai (ir, jei reikia, ar gimtadienis jau buvo),
 * o jaunesniam nei 14 m. – tėvų el. paštas (jiems siunčiame sutikimo laišką).
 */
function validate_student_fields(array $input, string $ownEmail): array
{
    $errors = [];
    if (grade_value($input) === null) {
        $errors['grade'] = 'register.errorGrade';
    }

    $currentYear = (int) date('Y');
    $birthYear = birth_year_value($input);
    $group = null;
    if ($birthYear === null || $birthYear > $currentYear - STUDENT_MIN_AGE
        || $birthYear < $currentYear - STUDENT_MAX_AGE) {
        $errors['birthYear'] = 'register.errorBirthYear';
    } else {
        $group = student_age_group($birthYear, birthday_passed_value($input), $currentYear);
        if ($group === null) {
            $errors['birthday'] = 'register.errorBirthday';
        }
    }

    if ($group === 'under14') {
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
