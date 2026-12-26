<?php
// Mokinių paskyros (migracija 008): tėvų sutikimas ir patikrinimai prieš registraciją į veiklas.
//
// Lietuvoje vaikas pats sutikimą dėl savo duomenų gali duoti tik nuo 14 metų. Jaunesniam mokiniui
// tėvai gauna laišką su vienkartine nuoroda (/tevu-sutikimas?token=...). Kol jie nepaspaudė
// „Sutinku“, mokinys gali prisijungti ir žiūrėti veiklas, bet užsirašyti į jas negali.
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/email_verification.php';
require_once __DIR__ . '/mail.php';
require_once __DIR__ . '/rate_limit.php';

const PARENT_CONSENT_DAYS = 14;        // tiek galioja nuoroda; po to nepatvirtinta paskyra ištrinama
const PARENT_MAIL_WAIT_MINUTES = 10;   // laišką tėvams iš naujo galima siųsti ne dažniau
const PARENT_MAILS_PER_DAY = 3;        // vienu tėvų adresu – ne daugiau laiškų per parą (iš visų paskyrų)

/** Ar serveryje jau paleistos mokinių migracijos (008 ir 009). Be jų mokinių paskyrų nekuriame. */
function students_ready(): bool
{
    return has_migration('008_mokiniai') && has_migration('009_gimimo_metai');
}

/** Mokinio įrašas (mokykla, klasė, sutikimas) arba null. */
function find_student(int $userId): ?array
{
    $stmt = db()->prepare(
        'SELECT school_name, grade, consent_by, parent_email, consent_at, consent_sent_at
         FROM students WHERE user_id = ?'
    );
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/**
 * Ar mokinys yra patvirtinto mokytojo (ar mokyklos) klasėje. Tai antra jaunesnio nei 14 m. mokinio
 * sutikimo patikra: mokytojas pažįsta savo mokinius, mato, kokiu adresu atėjo tėvų sutikimas,
 * ir gali jį panaikinti, jei adresas atrodo ne tėvų (/api/mokytojas/mokinys.php, revokeConsent).
 */
function student_in_approved_class(int $userId): bool
{
    if (!has_migration('010_klases')) {
        return false;
    }
    $stmt = db()->prepare(
        'SELECT c.teacher_id, u.role FROM students s
         JOIN classes c ON c.id = s.class_id
         JOIN users u ON u.id = c.teacher_id
         WHERE s.user_id = ?'
    );
    $stmt->execute([$userId]);
    $owner = $stmt->fetch();
    return $owner !== false && class_owner_approved((int) $owner['teacher_id'], $owner['role']);
}

/**
 * Sutikimo būsena:
 *  - 'pending'    – jaunesnio nei 14 m. mokinio tėvai dar nepaspaudė „Sutinku“;
 *  - 'needsClass' – tėvai sutiko, bet mokinys dar ne patvirtinto mokytojo klasėje;
 *  - 'ok'         – gali užsirašyti į veiklas (nuo 14 m. – iškart).
 */
function consent_state(array $student, int $userId): string
{
    if ($student['consent_at'] === null) {
        return 'pending';
    }
    if ($student['consent_by'] === 'parent' && !student_in_approved_class($userId)) {
        return 'needsClass';
    }
    return 'ok';
}

/** Ką apie mokinį rodome jo paties erdvėje. consent: 'ok', 'pending' arba 'needsClass' (žr. consent_state). */
function student_details(int $userId): array
{
    if (!students_ready()) {
        return [];
    }
    $student = find_student($userId);
    if ($student === null) {
        return [];
    }
    return [
        'schoolName' => $student['school_name'],
        'grade' => (int) $student['grade'],
        'consent' => consent_state($student, $userId),
        // Tėvų el. paštą rodome tik pačiam mokiniui, kad pamatytų, ar neįsivėlė klaida.
        'parentEmail' => $student['consent_at'] === null ? $student['parent_email'] : null,
    ];
}

/**
 * Sustabdo užklausą, jei prisijungęs ne mokinys, jo el. paštas nepatvirtintas, jo tėvai dar nedavė sutikimo arba
 * (jaunesniam nei 14 m.) jis dar ne patvirtinto mokytojo klasėje. Grąžina vartotoją.
 */
function require_student_with_consent(): array
{
    $user = require_verified_student();
    if (!students_ready()) {
        json_response(['ok' => false, 'error' => 'signup.needsMigration'], 409);
    }
    $student = find_student((int) $user['id']);
    $state = $student === null ? 'pending' : consent_state($student, (int) $user['id']);
    if ($state === 'pending') {
        json_response(['ok' => false, 'error' => 'signup.needsConsent'], 403);
    }
    if ($state === 'needsClass') {
        json_response(['ok' => false, 'error' => 'signup.needsClass'], 403);
    }
    return $user;
}

/**
 * Ar šiuo adresu tėvams per parą jau išsiųsta per daug laiškų. Saugo nuo to, kad kas nors,
 * kurdamas daug paskyrų, Voluntis vardu siuntinėtų laiškus svetimam žmogui.
 */
function parent_mail_limited(string $parentEmail): bool
{
    return rate_limited(parent_mail_bucket($parentEmail), PARENT_MAILS_PER_DAY, 24 * 3600);
}

/** Krepšelis pagal tėvų el. paštą. Saugome tik maišą, ne patį adresą. */
function parent_mail_bucket(string $parentEmail): string
{
    return 'parent:' . hash('sha256', mb_strtolower($parentEmail));
}

/**
 * Sukuria naują tėvų nuorodą ir išsiunčia laišką. Senoji nuoroda nebegalioja.
 * Grąžina, ar laišką pavyko išsiųsti.
 */
function send_parent_consent(PDO $pdo, int $userId, string $childName, string $parentEmail, string $lang): bool
{
    // Žetonas keliauja tik laiške, duomenų bazėje – tik jo maišas (kaip slaptažodžio atkūrime).
    $token = bin2hex(random_bytes(32));
    $pdo->prepare(
        'UPDATE students SET parent_email = ?, consent_token_hash = ?, consent_sent_at = NOW()
         WHERE user_id = ?'
    )->execute([$parentEmail, hash('sha256', $token), $userId]);

    $link = site_url() . '/tevu-sutikimas?token=' . $token;
    rate_limit_record(parent_mail_bucket($parentEmail));
    return send_mail($parentEmail, parent_mail_subject($lang), parent_mail_body($lang, $childName, $link));
}

/**
 * Ištrina mokinių paskyras, kurių tėvai per 14 dienų nuo paskutinio laiško nedavė sutikimo:
 * be sutikimo vaiko duomenų ilgiau nelaikome. (Skaičiuojame nuo laiško, nes mokytojui panaikinus
 * sutikimą mokinys turi gauti 14 dienų naujam tėvų laiškui.)
 */
function delete_expired_pending_students(PDO $pdo): void
{
    $pdo->exec(
        'DELETE u FROM users u JOIN students s ON s.user_id = u.id
         WHERE s.consent_at IS NULL
           AND COALESCE(s.consent_sent_at, u.created_at) < NOW() - INTERVAL ' . PARENT_CONSENT_DAYS . ' DAY'
    );
}

/**
 * Tėvų, davusių sutikimą, el. paštas, kol vaikui dar nėra 14 metų, arba null.
 * Žinome tik gimimo metus, todėl tais metais, kai sueina 14, tėvams dar pranešame.
 */
function consenting_parent_email(int $userId): ?string
{
    $stmt = db()->prepare(
        "SELECT parent_email FROM students
         WHERE user_id = ? AND consent_by = 'parent' AND consent_at IS NOT NULL
           AND (birth_year IS NULL OR birth_year >= ?)"
    );
    $stmt->execute([$userId, (int) date('Y') - CONSENT_AGE]);
    return $stmt->fetchColumn() ?: null;
}

/** Praneša tėvams, kad vaikas pats ištrynė paskyrą. Eilės (queue_mail) nenaudojame: ji ištrinama su paskyra. */
function send_account_deleted(string $parentEmail, string $childName, string $lang): bool
{
    if ($lang === 'en') {
        return send_mail(
            $parentEmail,
            'Voluntis: your child deleted their account',
            "Hello,\n\n"
                . "$childName deleted their Voluntis account. You gave consent for this account, so we are letting "
                . "you know.\n\n"
                . "The account, activities and hours are deleted and cannot be restored. You do not need to do "
                . "anything. To come back, your child can sign up again, and we will ask for your consent again.\n\n"
                . "Voluntis\n"
        );
    }
    return send_mail(
        $parentEmail,
        'Voluntis: jūsų vaikas ištrynė paskyrą',
        "Sveiki,\n\n"
            . "$childName ištrynė savo Voluntis paskyrą. Jūs davėte sutikimą dėl šios paskyros, todėl jums "
            . "pranešame.\n\n"
            . "Paskyra, veiklos ir valandos ištrintos, atkurti jų negalima. Jums nieko daryti nereikia. Jei vaikas "
            . "norės grįžti, galės užsiregistruoti iš naujo, ir mes vėl paprašysime jūsų sutikimo.\n\n"
            . "Voluntis\n"
    );
}

function parent_mail_subject(string $lang): string
{
    return $lang === 'en'
        ? 'Voluntis: your child wants to sign up'
        : 'Voluntis: jūsų vaikas nori užsiregistruoti';
}

function parent_mail_body(string $lang, string $childName, string $link): string
{
    $days = PARENT_CONSENT_DAYS;
    if ($lang === 'en') {
        return "Hello,\n\n"
            . "$childName signed up on Voluntis, a platform where Vilnius students find social and civic "
            . "activities and collect their hours. Because $childName is under 14, we need your consent.\n\n"
            . "We keep only: first and last name, school, grade, year of birth and email address. Organisations see "
            . "only the name and grade of a student who signs up for their activity.\n\n"
            . "To agree (or to refuse), open this link:\n\n$link\n\n"
            . "If you do nothing, the account will be deleted after $days days.\n\n"
            . "Voluntis\n";
    }
    return "Sveiki,\n\n"
        . "$childName užsiregistravo Voluntis – platformoje, kur Vilniaus mokiniai randa socialinės-pilietinės "
        . "veiklos ir renka valandas. Jūsų vaikui dar nėra 14 metų, todėl reikia jūsų sutikimo.\n\n"
        . "Saugome tik: vardą, pavardę, mokyklą, klasę, gimimo metus ir el. paštą. Organizacijos mato tik "
        . "į jų veiklą užsirašiusio mokinio vardą, pavardę ir klasę.\n\n"
        . "Sutikti (arba nesutikti) galite čia:\n\n$link\n\n"
        . "Jei nieko nedarysite, po $days dienų paskyra bus ištrinta.\n\n"
        . "Voluntis\n";
}
