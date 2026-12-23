<?php
// Mokyklos veiklos (migracija 011): mokytojas ar mokykla jas kuria savo mokyklos klasėms
// (ir kitų tos mokyklos mokytojų klasėms), mokiniai užsirašo, o po veiklos valandas patvirtina
// mokinio klasės mokytojas. Mokytojas mato ir keičia tik savo veiklas, mokinys mato tik savo klasės
// ir visai jo mokyklai skirtas veiklas (migracija 022).
declare(strict_types=1);

require_once __DIR__ . '/classes.php';
require_once __DIR__ . '/activity.php';

/** Ar serveryje jau paleista mokyklos veiklų migracija (011). */
function school_activities_ready(): bool
{
    return classes_ready() && has_migration('011_mokyklos_veiklos');
}

/** Ar jau paleista migracija 020 (veiklos pradžios laikas). Iki tol laikas tiesiog neišsaugomas. */
function school_activity_time_ready(): bool
{
    return has_migration('020_mokyklos_veiklu_laikas');
}

/**
 * Ar jau paleista migracija 022 (veikla visai mokyklai). Iki tol jungiklis irgi veikia, tik veikla įrašoma
 * visoms tuo metu esančioms mokyklos klasėms, todėl vėliau sukurtos klasės jos nemato.
 */
function school_wide_ready(): bool
{
    return has_migration('022_veikla_visai_mokyklai');
}

/** SQL stulpelis: ar veikla skirta visai mokyklai. Kol migracija 022 nepaleista – visada 0. */
function school_wide_column(): string
{
    return school_wide_ready() ? 'a.school_wide' : '0 AS school_wide';
}

/** Ar vartotojas gali skirti veiklą visai mokyklai: patvirtinta mokykla arba jos patvirtintas mokytojas. */
function can_create_school_wide(array $user): bool
{
    return in_array($user['role'], ['school', 'teacher'], true) && user_school_id($user) !== null;
}

/**
 * SQL sąlyga „mokinys (students s) gali matyti veiklą (school_activities a)“. Ją naudoja ir sąrašas, ir registracija.
 * Mokinys mato veiklą, jei pažymėta jo klasė arba veikla skirta visai mokyklai ir jo klasė yra tos mokyklos:
 * pačios mokyklos arba jos patvirtinto mokytojo. Veiklos mokykla – ta, kuri veiklą sukūrė arba patvirtino ją
 * sukūrusį mokytoją. Jei mokykla mokytojo nebepatvirtina, veiklą mato tik jo paties klasės. Mokinio įrašytu mokyklos pavadinimu nepasitikime –
 * jį gali parašyti bet kas, o į klasę mokinį priima mokytojas.
 */
function student_sees_activity_sql(): string
{
    $chosenClass = 'EXISTS (SELECT 1 FROM school_activity_classes ac
                            WHERE ac.activity_id = a.id AND ac.class_id = s.class_id)';
    if (!school_wide_ready()) {
        return $chosenClass;
    }
    return "($chosenClass OR (a.school_wide = 1 AND EXISTS (
                SELECT 1 FROM classes c
                LEFT JOIN teachers creator ON creator.user_id = a.teacher_id AND creator.school_status = 'confirmed'
                LEFT JOIN schools sc ON (sc.user_id = a.teacher_id OR sc.id = creator.school_id)
                                    AND sc.approved_at IS NOT NULL
                LEFT JOIN teachers t ON t.user_id = c.teacher_id AND t.school_status = 'confirmed'
                WHERE c.id = s.class_id
                  AND (c.teacher_id = a.teacher_id OR c.teacher_id = sc.user_id OR t.school_id = sc.id))))";
}

/** SQL stulpelis laikui: tikras start_time arba NULL, kol migracija 020 nepaleista. */
function school_activity_time_column(): string
{
    return school_activity_time_ready() ? 'a.start_time' : 'NULL AS start_time';
}

/**
 * SQL sąlyga „veikla dar neprasidėjo“ ir jos parametras: [sąlyga, parametras].
 * Su pradžios laiku (migracija 020) lyginame datą ir laiką, todėl į 9:00 veiklą 10:00 jau nebeužsirašysi.
 * Senoms veikloms be laiko (ir kol 020 nepaleista) lyginame tik datą: iki dienos pabaigos.
 */
function school_activity_not_started_sql(): array
{
    if (school_activity_time_ready()) {
        return ["TIMESTAMP(a.activity_date, COALESCE(a.start_time, '23:59:59')) > ?", date('Y-m-d H:i:s')];
    }
    return ['a.activity_date >= ?', date('Y-m-d')];
}

/** Sustabdo užklausą (409), kol nepaleista migracija 011. */
function require_school_activities_table(): void
{
    if (!school_activities_ready()) {
        json_response(['ok' => false, 'error' => 'tch.needsMigration'], 409);
    }
}

/**
 * Patikrina mokyklos veiklos formą. Grąžina [klaidos, švarūs laukai].
 * Taisyklės kaip validateSchoolActivity faile src/js/validate.js.
 * Klasės turi būti iš $allowedIds (žr. activity_class_choices) – kitos klasės ID laikomas klaida.
 * Jei veikla skirta visai mokyklai (schoolWide), klasių žymėti nereikia. $canSchoolWide – ar vartotojui tai leidžiama.
 */
function validate_school_activity(array $input, array $allowedIds, bool $canSchoolWide): array
{
    $errors = [];
    $title = text_value($input, 'title');
    $date = text_value($input, 'date');
    $time = text_value($input, 'time');
    $hours = activity_number($input['hours'] ?? null);
    $spots = activity_number($input['spots'] ?? null);

    if (mb_strlen($title) < 5 || mb_strlen($title) > 80) {
        $errors['title'] = 'orgs.errorTitle';
    }
    $parsed = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d')) {
        $errors['date'] = 'orgs.errorDate';
    }
    // Pradžios laikas „HH:MM“ (24 val.), pvz. „14:30“.
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) {
        $errors['time'] = 'orgs.errorTime';
    }
    if ($hours === null || $hours <= 0 || $hours > ACTIVITY_MAX_HOURS || floor($hours * 2) !== $hours * 2) {
        $errors['hours'] = 'orgs.errorHours';
    }
    if ($spots === null || floor($spots) !== $spots || $spots < 1 || $spots > ACTIVITY_MAX_SPOTS) {
        $errors['spots'] = 'orgs.errorSpots';
    }

    $schoolWide = $canSchoolWide && ($input['schoolWide'] ?? false) === true;
    $classIds = $input['classIds'] ?? null;
    $valid = is_array($classIds) && $classIds !== [] && count($classIds) <= 50;
    foreach ($valid ? $classIds : [] as $id) {
        if (!is_int($id) || !in_array($id, $allowedIds, true)) {
            $valid = false;
        }
    }
    if ($schoolWide && !school_wide_ready()) {
        // Be migracijos 022 „visa mokykla“ – visos dabartinės jos klasės. Kai klasių dar nėra, skirti nėra kam.
        $classIds = $allowedIds;
        $valid = $allowedIds !== [];
        if (!$valid) {
            $errors['classIds'] = 'sch.errorNoClasses';
        }
    } elseif ($schoolWide) {
        $classIds = [];
    } elseif (!$valid) {
        $errors['classIds'] = 'tch.errorClasses';
    }

    $fields = [
        'title' => $title,
        'activity_date' => $date,
        'start_time' => $time,
        'hours' => $hours,
        'spots' => (int) $spots,
        'school_wide' => $schoolWide,
        'classIds' => $valid ? array_values(array_unique($classIds)) : [],
    ];
    return [$errors, $fields];
}

/**
 * Kurios mokyklos (schools.id) klases vartotojas mato veiklos formoje:
 * mokyklai – jos pačios, mokytojui – tos, kuri jį patvirtino. null – mokyklos nėra arba komanda jos
 * nepatvirtino (tada matomos tik savos klasės).
 */
function user_school_id(array $user): ?int
{
    if (!has_migration('015_mokytoju_mokyklos')) {
        return null; // dar nėra ryšio tarp mokytojų ir mokyklų
    }
    if ($user['role'] === 'school') {
        $stmt = db()->prepare('SELECT id FROM schools WHERE user_id = ? AND approved_at IS NOT NULL');
    } else {
        $stmt = db()->prepare(
            "SELECT s.id FROM teachers t JOIN schools s ON s.id = t.school_id
             WHERE t.user_id = ? AND t.school_status = 'confirmed' AND s.approved_at IS NOT NULL"
        );
    }
    $stmt->execute([$user['id']]);
    $id = $stmt->fetchColumn();
    return $id === false || $id === null ? null : (int) $id;
}

/**
 * Klasės, kurioms vartotojas gali skirti mokyklos veiklą: savo klasės ir visos jo mokyklos klasės
 * (mokyklos paskyros ir mokyklos patvirtintų mokytojų). Pirma savos, paskui kitos pagal pavadinimą.
 * Grąžina [{ id, name, initials }]: klasės pavadinimas ir jos mokytojo inicialai (pvz. „J M“), kad dvi „11d“
 * būtų galima atskirti. Mokyklos sukurtai klasei initials – null. Jokių mokinių duomenų.
 */
function activity_class_choices(array $user): array
{
    $me = (int) $user['id'];
    $schoolId = user_school_id($user);
    if ($schoolId === null) {
        $stmt = db()->prepare(
            'SELECT c.id, c.name, c.teacher_id, u.first_name, u.last_name, NULL AS school_id
             FROM classes c JOIN users u ON u.id = c.teacher_id
             WHERE c.teacher_id = ?'
        );
        $stmt->execute([$me]);
    } else {
        $stmt = db()->prepare(
            "SELECT c.id, c.name, c.teacher_id, u.first_name, u.last_name, s.id AS school_id
             FROM classes c
             JOIN users u ON u.id = c.teacher_id
             LEFT JOIN schools s ON s.user_id = c.teacher_id
             LEFT JOIN teachers t ON t.user_id = c.teacher_id
             WHERE c.teacher_id = ? OR s.id = ? OR (t.school_id = ? AND t.school_status = 'confirmed')"
        );
        $stmt->execute([$me, $schoolId, $schoolId]);
    }
    $rows = $stmt->fetchAll();
    // Savos klasės pirmos, toliau pagal pavadinimą.
    usort($rows, fn ($a, $b) => [(int) $a['teacher_id'] !== $me, $a['name']] <=> [(int) $b['teacher_id'] !== $me, $b['name']]);
    return array_map(fn (array $row) => [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'initials' => ($row['school_id'] ?? null) !== null
            ? null
            : teacher_initials($row['first_name'], $row['last_name']),
    ], $rows);
}

/** Vardo ir pavardės pirmosios raidės su tarpu: „Jonas Matulis“ -> „J M“. */
function teacher_initials(string $firstName, string $lastName): string
{
    return mb_strtoupper(mb_substr(trim($firstName), 0, 1) . ' ' . mb_substr(trim($lastName), 0, 1));
}

/** Tik klasių ID iš activity_class_choices (serverio patikrai). */
function activity_class_ids(array $user): array
{
    return array_column(activity_class_choices($user), 'id');
}

/** Mokytojo veikla pagal ID arba null, jei jos nėra ar ji ne šio mokytojo. */
function find_school_activity(int $activityId, int $teacherId): ?array
{
    $stmt = db()->prepare('SELECT * FROM school_activities WHERE id = ? AND teacher_id = ?');
    $stmt->execute([$activityId, $teacherId]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/** Įrašo, kurioms klasėms skirta veikla (senas sąrašas pakeičiamas nauju). */
function save_activity_classes(int $activityId, array $classIds): void
{
    db()->prepare('DELETE FROM school_activity_classes WHERE activity_id = ?')->execute([$activityId]);
    $insert = db()->prepare('INSERT INTO school_activity_classes (activity_id, class_id) VALUES (?, ?)');
    foreach ($classIds as $classId) {
        $insert->execute([$activityId, $classId]);
    }
}

/** Visos mokytojo mokyklos veiklos su klasėmis ir užsirašiusiųjų skaičiumi. */
function teacher_school_activities(array $user): array
{
    $stmt = db()->prepare(
        'SELECT a.id, a.title, a.activity_date, ' . school_activity_time_column() . ', a.hours, a.spots, ' . school_wide_column() . ', a.cancelled_at,
                (SELECT COUNT(*) FROM school_activity_registrations r WHERE r.activity_id = a.id) AS registered,
                (SELECT GROUP_CONCAT(ac.class_id) FROM school_activity_classes ac WHERE ac.activity_id = a.id) AS class_ids
         FROM school_activities a
         WHERE a.teacher_id = ?
         ORDER BY a.activity_date, a.id'
    );
    $stmt->execute([$user['id']]);
    $activities = array_map('school_activity_json', $stmt->fetchAll());
    if (school_wide_ready() || !can_create_school_wide($user)) {
        return $activities;
    }
    // Be migracijos 022: veikla skirta visai mokyklai, jei pažymėtos visos dabartinės jos klasės.
    $all = activity_class_ids($user);
    return array_map(fn (array $activity) => [
        ...$activity,
        'schoolWide' => $all !== [] && array_diff($all, $activity['classIds']) === [],
    ], $activities);
}

/**
 * Mokyklos patvirtintų mokytojų sukurtos mokyklos veiklos – mokyklai tik peržiūrai (keisti ir tvirtinti
 * valandas gali tik veiklą sukūręs mokytojas). Kaip teacher_school_activities, tik su mokytojo vardu (teacher).
 */
function school_teachers_activities(array $user): array
{
    $schoolId = $user['role'] === 'school' ? user_school_id($user) : null;
    if ($schoolId === null) {
        return [];
    }
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, " . school_activity_time_column() . ", a.hours, a.spots, " . school_wide_column() . ", a.cancelled_at,
                u.first_name, u.last_name,
                (SELECT COUNT(*) FROM school_activity_registrations r WHERE r.activity_id = a.id) AS registered,
                (SELECT GROUP_CONCAT(ac.class_id) FROM school_activity_classes ac WHERE ac.activity_id = a.id) AS class_ids
         FROM school_activities a
         JOIN teachers t ON t.user_id = a.teacher_id
         JOIN users u ON u.id = a.teacher_id
         WHERE t.school_id = ? AND t.school_status = 'confirmed'
         ORDER BY a.activity_date, a.id"
    );
    $stmt->execute([$schoolId]);
    return array_map(fn (array $row) => school_activity_json($row) + [
        'teacher' => $row['first_name'] . ' ' . $row['last_name'],
    ], $stmt->fetchAll());
}

/** Duomenų bazės eilutė -> tai, ką gauna svetainė (laukai kaip src/js/schoolActivities.js). */
function school_activity_json(array $row): array
{
    $classIds = $row['class_ids'] ?? '';
    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'date' => $row['activity_date'],
        'time' => school_activity_time_text($row['start_time'] ?? null),
        'hours' => (float) $row['hours'],
        'spots' => (int) $row['spots'],
        'registered' => (int) ($row['registered'] ?? 0),
        'classIds' => $classIds === '' || $classIds === null ? [] : array_map('intval', explode(',', $classIds)),
        'schoolWide' => (bool) $row['school_wide'],
        'cancelled' => $row['cancelled_at'] !== null,
    ];
}

/** Laikas svetainei: „14:30:00“ -> „14:30“, tuščias -> null (senos veiklos be laiko). */
function school_activity_time_text(?string $time): ?string
{
    return $time === null ? null : substr($time, 0, 5);
}
