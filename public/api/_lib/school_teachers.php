<?php
// Mokyklos mokytojai (migracija 015): mokykla mato mokytojus, kurie registruodamiesi įrašė jos
// pavadinimą, patvirtina juos arba atmeta ir mato tik patvirtintų mokytojų klases.
//
// Mokytojo būsena mokyklos akimis:
//   waiting   – teachers.school_id dar NULL, o įrašytas pavadinimas sutampa su mokyklos pavadinimu;
//   confirmed – school_id = ši mokykla, school_status = 'confirmed' (mokykla mato klases);
//   rejected  – school_id = ši mokykla, school_status = 'rejected' (mokyklai nebesiūlome).
declare(strict_types=1);

require_once __DIR__ . '/classes.php';

/** Ar serveryje jau paleista mokytojų susiejimo migracija (015) ir klasių migracijos. */
function school_teachers_ready(): bool
{
    return classes_ready() && has_migration('015_mokytoju_mokyklos');
}

/** Sustabdo užklausą (409), kol nepaleista migracija 015. */
function require_school_teachers_table(): void
{
    if (!school_teachers_ready()) {
        json_response(['ok' => false, 'error' => 'sch.needsMigration'], 409);
    }
}

/**
 * Prisijungusios mokyklos įrašas { id, name }. Jei komanda mokyklos dar nepatvirtino –
 * 403 { error: 'sch.notApproved' }: nepatvirtinta mokykla mokinių duomenų nemato.
 */
function require_approved_school(array $user): array
{
    $stmt = db()->prepare('SELECT id, name, approved_at FROM schools WHERE user_id = ?');
    $stmt->execute([$user['id']]);
    $school = $stmt->fetch();
    if ($school === false || $school['approved_at'] === null) {
        json_response(['ok' => false, 'error' => 'sch.notApproved'], 403);
    }
    return ['id' => (int) $school['id'], 'name' => $school['name']];
}

/**
 * Mokytojai mokyklos erdvei: laukiantys patvirtinimo (tik vardas) ir patvirtinti (su klasėmis).
 * Atmestų nerodome. Pavadinimą lyginame be tarpų kraštuose; didžiosios/mažosios raidės
 * nesvarbios (taip lygina duomenų bazė).
 */
function school_teachers(array $school): array
{
    $stmt = db()->prepare(
        "SELECT u.id, u.first_name, u.last_name, t.school_status
         FROM teachers t
         JOIN users u ON u.id = t.user_id
         WHERE (t.school_id = :id AND t.school_status = 'confirmed')
            OR (t.school_id IS NULL AND TRIM(t.school_name) = TRIM(:name))
         ORDER BY u.last_name, u.first_name"
    );
    $stmt->execute(['id' => $school['id'], 'name' => $school['name']]);
    $teachers = [];
    foreach ($stmt->fetchAll() as $row) {
        $confirmed = $row['school_status'] === 'confirmed';
        $teachers[] = [
            'id' => (int) $row['id'],
            'name' => $row['first_name'] . ' ' . $row['last_name'],
            'status' => $confirmed ? 'confirmed' : 'waiting',
            // Klases (mokinius ir valandas) rodome tik patvirtintų mokytojų.
            'classes' => $confirmed ? school_view_classes((int) $row['id']) : [],
        ];
    }
    return $teachers;
}

/**
 * Mokytojo klasės mokyklos akimis: tik tai, ko reikia valandų apžvalgai – klasė, norma,
 * mokinio vardas, klasė (5–12) ir patvirtintų valandų suma. Be gimimo metų, sutikimo būsenos,
 * klasės kodo ir prašymų: to mokyklai nereikia (renkame ir rodome minimaliai).
 */
function school_view_classes(int $teacherId): array
{
    return array_map(function (array $class) {
        return [
            'id' => $class['id'],
            'name' => $class['name'],
            'requiredHours' => $class['requiredHours'],
            'students' => array_map(function (array $student) {
                $hours = array_sum(array_column($student['confirmed'], 'hours'));
                return [
                    'name' => $student['name'],
                    'grade' => $student['grade'],
                    'hours' => (float) $hours,
                ];
            }, $class['students']),
        ];
    }, teacher_classes($teacherId));
}

/**
 * Mokyklos sprendimas dėl mokytojo:
 *   confirm – patvirtinti laukiantį mokytoją;
 *   reject  – atmesti laukiantį arba nebematyti jau patvirtinto mokytojo klasių.
 * Grąžina true, jei pavyko (false – tokio mokytojo šiai mokyklai nėra).
 */
function decide_school_teacher(array $school, int $teacherId, string $action): bool
{
    // Laukiantis: dar nesusietas ir įrašė tokį patį pavadinimą.
    $waiting = '(school_id IS NULL AND TRIM(school_name) = TRIM(:name))';
    if ($action === 'confirm') {
        $where = $waiting;
        $status = 'confirmed';
    } else {
        $where = "($waiting OR (school_id = :sid AND school_status = 'confirmed'))";
        $status = 'rejected';
    }
    $params = ['id' => $school['id'], 'status' => $status, 'user' => $teacherId, 'name' => $school['name']];
    if ($action !== 'confirm') {
        $params['sid'] = $school['id'];
    }
    $stmt = db()->prepare(
        "UPDATE teachers SET school_id = :id, school_status = :status, school_decided_at = NOW()
         WHERE user_id = :user AND $where"
    );
    $stmt->execute($params);
    return $stmt->rowCount() === 1;
}
