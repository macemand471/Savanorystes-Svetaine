<?php
// Klasių skelbimai (migracija 014): klasės savininkas (mokytojas arba mokykla) rašo, klasės mokiniai skaito.
// Visos užklausos filtruojamos pagal prisijungusį vartotoją: mokytojas mato ir trina tik savo klasių
// skelbimus, mokinys mato tik savo klasės skelbimus.
declare(strict_types=1);

require_once __DIR__ . '/classes.php';

const ANNOUNCEMENT_MAX = 500; // toks pat kaip ANNOUNCEMENT_MAX faile src/js/classAnnouncements.js

/** Ar serveryje jau paleista skelbimų migracija (014). */
function announcements_ready(): bool
{
    return classes_ready() && has_migration('014_klasiu_skelbimai');
}

/** Sustabdo užklausą (409), kol nepaleista migracija 014. */
function require_announcements_table(): void
{
    if (!announcements_ready()) {
        json_response(['ok' => false, 'error' => 'announcements.needsMigration'], 409);
    }
}

/**
 * Patikrina skelbimo tekstą. Grąžina [klaidos, švarus tekstas].
 * Klaidų raktai tie patys kaip validateAnnouncement naršyklėje.
 */
function validate_announcement(mixed $text): array
{
    $value = is_string($text) ? trim($text) : '';
    if ($value === '') {
        return [['text' => 'tch.errorAnnouncementEmpty'], ''];
    }
    if (mb_strlen($value) > ANNOUNCEMENT_MAX) {
        return [['text' => 'tch.errorAnnouncementLong'], ''];
    }
    return [[], $value];
}

/** Skelbimas svetainei: { id, classId, text, date }. date – YYYY-MM-DD. */
function announcement_json(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'classId' => (int) $row['class_id'],
        'text' => $row['body'],
        'date' => date('Y-m-d', (int) $row['created_ts']),
    ];
}

/** Visų mokytojo (ar mokyklos) klasių skelbimai, naujausi viršuje. */
function teacher_announcements(int $teacherId): array
{
    $stmt = db()->prepare(
        'SELECT a.id, a.class_id, a.body, UNIX_TIMESTAMP(a.created_at) AS created_ts
         FROM class_announcements a
         JOIN classes c ON c.id = a.class_id
         WHERE c.teacher_id = ?
         ORDER BY a.created_at DESC, a.id DESC'
    );
    $stmt->execute([$teacherId]);
    return array_map('announcement_json', $stmt->fetchAll());
}

/** Mokinio klasės skelbimai (tik tos klasės, kurioje jis tikrai yra), naujausi viršuje. */
function student_announcements(int $studentId): array
{
    $stmt = db()->prepare(
        'SELECT a.id, a.class_id, a.body, UNIX_TIMESTAMP(a.created_at) AS created_ts
         FROM students s
         JOIN class_announcements a ON a.class_id = s.class_id
         WHERE s.user_id = ?
         ORDER BY a.created_at DESC, a.id DESC'
    );
    $stmt->execute([$studentId]);
    return array_map('announcement_json', $stmt->fetchAll());
}
