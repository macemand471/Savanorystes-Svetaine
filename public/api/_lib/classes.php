<?php
// Mokytojų klasės (migracija 010): klasės kodas, mokytojo klasės su mokiniais, mokinio klasė.
//
// Kodas – 6 simboliai be lengvai supainiojamų (nėra O ir 0, I, 1 ir L), kaip src/js/progress.js.
// Jį sugeneruoja serveris, ne naršyklė, kad du mokytojai negautų to paties kodo.
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/school_year.php';

const CLASS_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CLASS_CODE_LENGTH = 6;
const CLASS_NAME_MAX = 10;
const CLASS_HOURS_MAX = 200;
const CLASS_DESCRIPTION_MAX = 300;

/** Ar serveryje jau paleista klasių migracija (010). */
function classes_ready(): bool
{
    return has_migration('008_mokiniai') && has_migration('010_klases');
}

/**
 * Ar paleista prašymų migracija (012). Be jos mokinys su kodu patenka į klasę iš karto,
 * su ja – nusiunčia prašymą, kurį mokytojas priima arba atmeta.
 */
function class_requests_ready(): bool
{
    return classes_ready() && has_migration('012_klases_prasymai');
}

/** Sustabdo užklausą (409), kol nepaleista klasių migracija. */
function require_classes_table(): void
{
    if (!classes_ready()) {
        json_response(['ok' => false, 'error' => 'classes.needsMigration'], 409);
    }
}

/** Atsitiktinis kodas. random_int – kriptografiškai saugus, kodo neįmanoma nuspėti. */
function random_class_code(): string
{
    $code = '';
    for ($i = 0; $i < CLASS_CODE_LENGTH; $i++) {
        $code .= CLASS_CODE_ALPHABET[random_int(0, strlen(CLASS_CODE_ALPHABET) - 1)];
    }
    return $code;
}

/** Sutvarko įvestą kodą: didžiosios raidės, be tarpų ir brūkšnelių (kaip normalizeCode naršyklėje). */
function normalize_class_code(mixed $value): string
{
    return is_string($value) ? strtoupper(preg_replace('/[\s-]/', '', $value)) : '';
}

/** Ar kodas atrodo teisingai (6 leistini simboliai). */
function valid_class_code(string $code): bool
{
    $chars = preg_quote(CLASS_CODE_ALPHABET, '/');
    return preg_match('/^[' . $chars . ']{' . CLASS_CODE_LENGTH . '}$/', $code) === 1;
}

/**
 * Patikrina klasės formą. Grąžina [klaidos, švarūs laukai].
 * $withDetails – ar tikriname ir normą bei aprašymą (redaguojant), ar tik pavadinimą (kuriant).
 * Klaidų raktai tie patys kaip naršyklėje (src/js/validate.js).
 */
function validate_class(array $input, bool $withDetails): array
{
    $errors = [];
    $name = is_string($input['name'] ?? null) ? trim($input['name']) : '';
    if ($name === '' || mb_strlen($name) > CLASS_NAME_MAX) {
        $errors['className'] = 'teachers.errorClass';
    }
    $fields = ['name' => $name];
    if ($withDetails) {
        $hours = $input['requiredHours'] ?? null;
        // Norma – daugiau nei 0 ir ne daugiau kaip 200, sveikas skaičius arba su puse valandos (10 arba 12,5).
        $isNumber = is_int($hours) || is_float($hours);
        if (!$isNumber || $hours <= 0 || $hours > CLASS_HOURS_MAX || fmod($hours * 2, 1) !== 0.0) {
            $errors['requiredHours'] = 'tch.errorNorm';
        }
        $description = is_string($input['description'] ?? null) ? trim($input['description']) : '';
        if (mb_strlen($description) > CLASS_DESCRIPTION_MAX) {
            $errors['description'] = 'tch.errorClassDescription';
        }
        $fields += ['requiredHours' => $isNumber ? (float) $hours : 0.0, 'description' => $description];
    }
    return [$errors, $fields];
}

/** Sukuria klasę su nauju unikaliu kodu. Grąžina naujos klasės ID. */
function create_class(int $teacherId, string $name): int
{
    $insert = db()->prepare('INSERT INTO classes (teacher_id, name, join_code) VALUES (?, ?, ?)');
    // Kodų yra ~887 mln., tad sutapimas labai retas. Jei vis dėlto sutapo – bandome kitą.
    for ($attempt = 0; $attempt < 5; $attempt++) {
        try {
            $insert->execute([$teacherId, $name, random_class_code()]);
            return (int) db()->lastInsertId();
        } catch (PDOException $error) {
            if ($error->getCode() !== '23000') { // 23000 – toks kodas jau yra
                throw $error;
            }
        }
    }
    throw new RuntimeException('class code');
}

/** Mokytojo klasė pagal ID arba null, jei jos nėra ar ji ne šio mokytojo. */
function find_teacher_class(int $classId, int $teacherId): ?array
{
    $stmt = db()->prepare(
        'SELECT id, name, join_code, required_hours, description
         FROM classes WHERE id = ? AND teacher_id = ?'
    );
    $stmt->execute([$classId, $teacherId]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/** Klasė svetainei. Mokiniai pridedami atskirai (teacher_classes). */
function class_json(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'joinCode' => $row['join_code'],
        'requiredHours' => (float) $row['required_hours'],
        'description' => $row['description'],
    ];
}

/**
 * Visos mokytojo klasės su mokiniais ir jų patvirtintomis valandomis.
 * Mokytojas mato tik savo klasių mokinius: filtruojame pagal teacher_id.
 * Patvirtintos valandos – tik einamųjų mokslo metų (school_year_start()), nes norma galioja metams.
 */
function teacher_classes(int $teacherId): array
{
    $stmt = db()->prepare(
        'SELECT id, name, join_code, required_hours, description
         FROM classes WHERE teacher_id = ? ORDER BY name, id'
    );
    $stmt->execute([$teacherId]);
    $classes = [];
    foreach ($stmt->fetchAll() as $row) {
        $classes[(int) $row['id']] = class_json($row) + ['students' => [], 'pending' => [], 'requests' => []];
    }
    if ($classes === []) {
        return [];
    }

    if (class_requests_ready()) {
        add_class_requests($classes, $teacherId);
    }

    // Mokiniai: vardas, klasė (5–12), gimimo metai ir ar jau yra sutikimas.
    $stmt = db()->prepare(
        'SELECT u.id, u.first_name, u.last_name, s.class_id, s.grade, s.birth_year, s.consent_at,
                s.consent_by, s.parent_email
         FROM students s
         JOIN users u ON u.id = s.user_id
         JOIN classes c ON c.id = s.class_id
         WHERE c.teacher_id = ?
         ORDER BY u.last_name, u.first_name'
    );
    $stmt->execute([$teacherId]);
    $students = [];
    foreach ($stmt->fetchAll() as $row) {
        $students[(int) $row['id']] = (int) $row['class_id'];
        $classes[(int) $row['class_id']]['students'][(int) $row['id']] = [
            'id' => (int) $row['id'],
            'name' => $row['first_name'] . ' ' . $row['last_name'],
            'grade' => (int) $row['grade'],
            'birthYear' => $row['birth_year'] === null ? null : (int) $row['birth_year'],
            'consent' => $row['consent_at'] === null ? 'pending' : 'ok',
            'parentEmail' => parent_email_for_teacher($row),
            'confirmed' => [],
        ];
    }

    // Organizacijų patvirtintos valandos (jei veiklų migracijos jau paleistos).
    if ($students !== [] && has_migration('007_valandos')) {
        $stmt = db()->prepare(
            "SELECT r.student_id, r.hours, a.title, a.activity_date, o.name AS organization
             FROM activity_registrations r
             JOIN activities a ON a.id = r.activity_id
             JOIN organizations o ON o.id = a.organization_id
             JOIN students s ON s.user_id = r.student_id
             JOIN classes c ON c.id = s.class_id
             WHERE c.teacher_id = ? AND r.status = 'confirmed' AND a.activity_date >= ?"
        );
        $stmt->execute([$teacherId, school_year_start()]); // norma – tik už einamuosius mokslo metus
        foreach ($stmt->fetchAll() as $row) {
            $studentId = (int) $row['student_id'];
            $classes[$students[$studentId]]['students'][$studentId]['confirmed'][] = [
                'source' => 'organization',
                // Tas pats pavadinimas abiem kalbom: tai organizacijos įrašytas tekstas.
                'organization' => ['lt' => $row['organization'], 'en' => $row['organization']],
                'activity' => ['lt' => $row['title'], 'en' => $row['title']],
                'date' => $row['activity_date'],
                'hours' => (float) $row['hours'],
            ];
        }
    }

    if ($students !== [] && has_migration('011_mokyklos_veiklos')) {
        add_school_hours($classes, $students, $teacherId);
    }

    // JSON'e – sąrašai, ne objektai su ID raktais.
    return array_values(array_map(function (array $class) {
        $class['students'] = array_values($class['students']);
        return $class;
    }, $classes));
}

/**
 * Tėvų el. paštas mokytojui: tik jaunesnio nei 14 m. mokinio (sutikimą davė tėvai), kad mokytojas
 * galėtų pastebėti, jei sutikimas atėjo ne iš tėvų adreso (pvz., „lukas2013@...“). Kitiems – null.
 */
function parent_email_for_teacher(array $row): ?string
{
    return $row['consent_by'] === 'parent' ? $row['parent_email'] : null;
}

/**
 * Mokinių prašymai prisijungti prie mokytojo klasių (migracija 012): vardas, klasė, gimimo metai,
 * sutikimo būsena ir kada prašė. Seniausi prašymai – pirmi.
 */
function add_class_requests(array &$classes, int $teacherId): void
{
    $stmt = db()->prepare(
        'SELECT u.id, u.first_name, u.last_name, s.requested_class_id, s.grade, s.birth_year,
                s.consent_at, s.consent_by, s.parent_email, s.class_requested_at
         FROM students s
         JOIN users u ON u.id = s.user_id
         JOIN classes c ON c.id = s.requested_class_id
         WHERE c.teacher_id = ?
         ORDER BY s.class_requested_at, u.id'
    );
    $stmt->execute([$teacherId]);
    foreach ($stmt->fetchAll() as $row) {
        $classes[(int) $row['requested_class_id']]['requests'][] = [
            'id' => (int) $row['id'],
            'name' => $row['first_name'] . ' ' . $row['last_name'],
            'grade' => (int) $row['grade'],
            'birthYear' => $row['birth_year'] === null ? null : (int) $row['birth_year'],
            'consent' => $row['consent_at'] === null ? 'pending' : 'ok',
            'parentEmail' => parent_email_for_teacher($row),
            'requestedAt' => $row['class_requested_at'] === null ? null : substr($row['class_requested_at'], 0, 10),
        ];
    }
}

/**
 * Mokyklos veiklų valandos (migracija 011):
 *  - confirmed: mokytojo jau patvirtintos mokinio valandos (source 'school');
 *  - pending: šio mokytojo klasių mokiniai, dalyvavę įvykusiose mokyklos veiklose (bet kurio mokyklos
 *    mokytojo ar mokyklos sukurtose), kurių valandos dar laukia patvirtinimo. Tvirtina klasės mokytojas.
 * $students – mokinio ID => klasės ID (tik šio mokytojo klasių mokiniai).
 */
function add_school_hours(array &$classes, array $students, int $teacherId): void
{
    $stmt = db()->prepare(
        "SELECT r.id, r.student_id, r.status, COALESCE(r.hours, a.hours) AS hours, a.title,
                a.activity_date, a.teacher_id, a.cancelled_at
         FROM school_activity_registrations r
         JOIN school_activities a ON a.id = r.activity_id
         JOIN students s ON s.user_id = r.student_id
         JOIN classes c ON c.id = s.class_id
         WHERE c.teacher_id = ?
           AND (r.status = 'registered' OR (r.status = 'confirmed' AND a.activity_date >= ?))
         ORDER BY a.activity_date, r.id"
    );
    // Patvirtintos – tik einamųjų mokslo metų; laukiančios patvirtinimo – visos.
    $stmt->execute([$teacherId, school_year_start()]);
    $today = date('Y-m-d');
    foreach ($stmt->fetchAll() as $row) {
        $studentId = (int) $row['student_id'];
        $classId = $students[$studentId];
        $record = [
            // Mokytojo įrašytas pavadinimas – tas pats abiem kalbom.
            'activity' => ['lt' => $row['title'], 'en' => $row['title']],
            'date' => $row['activity_date'],
            'hours' => (float) $row['hours'],
        ];
        if ($row['status'] === 'confirmed') {
            $classes[$classId]['students'][$studentId]['confirmed'][] = ['source' => 'school'] + $record;
        } elseif ($row['cancelled_at'] === null && $row['activity_date'] <= $today) {
            $classes[$classId]['pending'][] = ['id' => (int) $row['id'], 'studentId' => $studentId] + $record;
        }
    }
}

/**
 * Kas veda klasę, mokinio akimis: mokytojo vardas ir pavardė arba, jei klasę sukūrė mokykla
 * (mokyklos erdvėje), mokyklos pavadinimas.
 */
function class_owner_name(array $row): string
{
    return $row['school_name'] ?? ($row['first_name'] . ' ' . $row['last_name']);
}

/** Mokinio klasė (pavadinimas, aprašymas, valandų norma, mokytojas) arba null, jei prie klasės neprisijungęs. */
function student_class(int $studentId): ?array
{
    $stmt = db()->prepare(
        'SELECT c.id, c.name, c.description, c.required_hours, u.first_name, u.last_name, sc.name AS school_name
         FROM students s
         JOIN classes c ON c.id = s.class_id
         JOIN users u ON u.id = c.teacher_id
         LEFT JOIN schools sc ON sc.user_id = c.teacher_id
         WHERE s.user_id = ?'
    );
    $stmt->execute([$studentId]);
    $row = $stmt->fetch();
    if ($row === false) {
        return null;
    }
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'description' => $row['description'],
        'requiredHours' => (float) $row['required_hours'],
        'teacher' => class_owner_name($row),
    ];
}

/**
 * Klasė, į kurią mokinys prašosi, bet mokytojas dar nepriėmė (migracija 012), arba null.
 * Grąžina { id, name, teacher } – be aprašymo ir veiklų, nes mokinys klasėje dar nėra.
 */
function student_class_request(int $studentId): ?array
{
    if (!class_requests_ready()) {
        return null;
    }
    $stmt = db()->prepare(
        'SELECT c.id, c.name, u.first_name, u.last_name, sc.name AS school_name
         FROM students s
         JOIN classes c ON c.id = s.requested_class_id
         JOIN users u ON u.id = c.teacher_id
         LEFT JOIN schools sc ON sc.user_id = c.teacher_id
         WHERE s.user_id = ?'
    );
    $stmt->execute([$studentId]);
    $row = $stmt->fetch();
    if ($row === false) {
        return null;
    }
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'teacher' => class_owner_name($row),
    ];
}
