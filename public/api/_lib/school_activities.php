<?php
// Mokyklos veiklos (migracija 011): mokytojas jas kuria savo klasėms, mokiniai užsirašo,
// o po veiklos mokytojas pats patvirtina valandas.
// Mokytojas mato ir keičia tik savo veiklas, mokinys mato tik savo klasės veiklas.
declare(strict_types=1);

require_once __DIR__ . '/classes.php';
require_once __DIR__ . '/activity.php';

/** Ar serveryje jau paleista mokyklos veiklų migracija (011). */
function school_activities_ready(): bool
{
    return classes_ready() && has_migration('011_mokyklos_veiklos');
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
 * Klasės turi būti šio mokytojo – svetimos klasės ID laikomas klaida.
 */
function validate_school_activity(array $input, int $teacherId): array
{
    $errors = [];
    $title = text_value($input, 'title');
    $date = text_value($input, 'date');
    $hours = activity_number($input['hours'] ?? null);
    $spots = activity_number($input['spots'] ?? null);

    if (mb_strlen($title) < 5 || mb_strlen($title) > 80) {
        $errors['title'] = 'orgs.errorTitle';
    }
    $parsed = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d')) {
        $errors['date'] = 'orgs.errorDate';
    }
    if ($hours === null || $hours <= 0 || $hours > ACTIVITY_MAX_HOURS || floor($hours * 2) !== $hours * 2) {
        $errors['hours'] = 'orgs.errorHours';
    }
    if ($spots === null || floor($spots) !== $spots || $spots < 1 || $spots > ACTIVITY_MAX_SPOTS) {
        $errors['spots'] = 'orgs.errorSpots';
    }

    $classIds = $input['classIds'] ?? null;
    $own = array_column(teacher_class_rows($teacherId), 'id');
    $own = array_map('intval', $own);
    $valid = is_array($classIds) && $classIds !== [] && count($classIds) <= 50;
    foreach ($valid ? $classIds : [] as $id) {
        if (!is_int($id) || !in_array($id, $own, true)) {
            $valid = false;
        }
    }
    if (!$valid) {
        $errors['classIds'] = 'tch.errorClasses';
    }

    $fields = [
        'title' => $title,
        'activity_date' => $date,
        'hours' => $hours,
        'spots' => (int) $spots,
        'classIds' => $valid ? array_values(array_unique($classIds)) : [],
    ];
    return [$errors, $fields];
}

/** Mokytojo klasių ID ir pavadinimai. */
function teacher_class_rows(int $teacherId): array
{
    $stmt = db()->prepare('SELECT id, name FROM classes WHERE teacher_id = ?');
    $stmt->execute([$teacherId]);
    return $stmt->fetchAll();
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
function teacher_school_activities(int $teacherId): array
{
    $stmt = db()->prepare(
        'SELECT a.id, a.title, a.activity_date, a.hours, a.spots, a.cancelled_at,
                (SELECT COUNT(*) FROM school_activity_registrations r WHERE r.activity_id = a.id) AS registered,
                (SELECT GROUP_CONCAT(ac.class_id) FROM school_activity_classes ac WHERE ac.activity_id = a.id) AS class_ids
         FROM school_activities a
         WHERE a.teacher_id = ?
         ORDER BY a.activity_date, a.id'
    );
    $stmt->execute([$teacherId]);
    return array_map('school_activity_json', $stmt->fetchAll());
}

/** Duomenų bazės eilutė -> tai, ką gauna svetainė (laukai kaip src/js/schoolActivities.js). */
function school_activity_json(array $row): array
{
    $classIds = $row['class_ids'] ?? '';
    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'date' => $row['activity_date'],
        'hours' => (float) $row['hours'],
        'spots' => (int) $row['spots'],
        'registered' => (int) ($row['registered'] ?? 0),
        'classIds' => $classIds === '' || $classIds === null ? [] : array_map('intval', explode(',', $classIds)),
        'cancelled' => $row['cancelled_at'] !== null,
    ];
}
