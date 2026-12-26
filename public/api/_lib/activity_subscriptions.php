<?php
// „Pranešk man“ (migracija 024): laiškai apie naujas veiklas tiems, kurie paliko el. paštą puslapyje /veiklos.
//
// Kaip veikia:
//   1. Žmogus įrašo el. paštą, o mes išsiunčiame patvirtinimo nuorodą (kad niekas neįrašytų svetimo pašto).
//   2. Patvirtinus cron kartą per dieną, nuo 16 val., išsiunčia vieną laišką su visomis naujomis veiklomis.
//      Jei naujų nėra, laiško nėra.
//   3. Kiekviename laiške yra atsisakymo nuoroda. Atsisakius adresas ištrinamas.
declare(strict_types=1);

require_once __DIR__ . '/mail_queue.php';

const SUBSCRIBE_CONFIRM_HOURS = 48;  // tiek galioja patvirtinimo nuoroda, paskui adresas ištrinamas
const SUBSCRIBER_KEEP_DAYS = 365;    // po tiek dienų adresas ištrinamas (turi sutapti su privatumo politika)
const ANNOUNCE_HOUR = 16;            // po pamokų, Vilniaus laiku
const ANNOUNCE_MAX_LISTED = 10;      // tiek veiklų išvardijame viename laiške

function activity_subscriptions_ready(): bool
{
    return has_migration('024_veiklu_pranesimai');
}

/**
 * Įrašo adresą ir išsiunčia patvirtinimo nuorodą. Jau patvirtintam adresui laiškas toks pat,
 * kad iš atsakymo nebūtų galima sužinoti, kas pranešimus gauna.
 */
function subscribe_to_activities(string $email, string $lang): void
{
    $token = bin2hex(random_bytes(32));
    db()->prepare(
        'INSERT INTO activity_subscribers (email, lang, confirm_token_hash, confirm_expires_at, unsubscribe_token)
         VALUES (?, ?, ?, NOW() + INTERVAL ' . SUBSCRIBE_CONFIRM_HOURS . ' HOUR, ?)
         ON DUPLICATE KEY UPDATE confirm_token_hash = VALUES(confirm_token_hash),
                                 confirm_expires_at = VALUES(confirm_expires_at)'
    )->execute([$email, $lang, hash('sha256', $token), bin2hex(random_bytes(32))]);

    [$subject, $body] = render_mail('activities_confirm', $lang, [
        'hours' => SUBSCRIBE_CONFIRM_HOURS,
        'link' => site_url() . '/pranesimai?patvirtinti=' . $token,
    ]);
    send_mail_after_response($email, $subject, $body);
}

/** Patvirtina adresą. false – nuoroda neteisinga arba nebegalioja. */
function confirm_subscription(string $token): bool
{
    $stmt = db()->prepare(
        'SELECT id FROM activity_subscribers WHERE confirm_token_hash = ? AND confirm_expires_at > NOW()'
    );
    $stmt->execute([hash('sha256', $token)]);
    $id = $stmt->fetchColumn();
    if ($id === false) {
        return false;
    }
    // Patvirtinus iš naujo, saugojimo terminas skaičiuojamas nuo šios dienos.
    db()->prepare('UPDATE activity_subscribers SET confirmed_at = NOW() WHERE id = ?')->execute([$id]);
    return true;
}

/** Ištrina adresą ir jo laiškus eilėje. Jei jau ištrintas – nieko nedaro. */
function cancel_subscription(string $token): void
{
    db()->prepare('DELETE FROM activity_subscribers WHERE unsubscribe_token = ?')->execute([$token]);
}

/** Ištrina laiku nepatvirtintus ir pasenusius adresus. */
function purge_subscribers(): void
{
    if (!activity_subscriptions_ready()) {
        return;
    }
    db()->exec(
        'DELETE FROM activity_subscribers
         WHERE (confirmed_at IS NULL AND confirm_expires_at < NOW())
            OR confirmed_at < NOW() - INTERVAL ' . SUBSCRIBER_KEEP_DAYS . ' DAY'
    );
}

/** Kartą per dieną įrašo į eilę laiškus apie veiklas, apie kurias dar nepranešta. $now – Vilniaus laikas. */
function announce_new_activities(DateTimeImmutable $now): void
{
    if (!activity_subscriptions_ready() || (int) $now->format('G') < ANNOUNCE_HOUR) {
        return;
    }
    $pdo = db();
    $last = $pdo->query('SELECT DATE(MAX(announced_at)) FROM activities')->fetchColumn();
    if ($last === $now->format('Y-m-d')) {
        return; // šiandien jau pranešėme, naujesnės veiklos palauks rytojaus
    }
    // Viskas arba nieko: jei laiškų įrašyti nepavyktų, veiklos liktų nepraneštos ir bandytume po valandos.
    $pdo->beginTransaction();
    try {
        $activities = lock_new_activities($now);
        if ($activities !== []) {
            mark_announced(array_column($activities, 'id'), $now);
            queue_announcements($activities, $now);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
}

/** Viešai matomos (kaip veiklos.php) dar neprasidėjusios veiklos, apie kurias nepranešta. */
function lock_new_activities(DateTimeImmutable $now): array
{
    $stmt = db()->prepare(
        "SELECT a.id, a.title, a.activity_date, a.start_time, a.address, o.name AS organization
         FROM activities a JOIN organizations o ON o.id = a.organization_id
         WHERE a.announced_at IS NULL AND a.status = 'published' AND a.cancelled_at IS NULL
           AND o.approved_at IS NOT NULL AND TIMESTAMP(a.activity_date, a.start_time) > ?
         ORDER BY a.activity_date, a.start_time
         FOR UPDATE"
    );
    $stmt->execute([$now->format('Y-m-d H:i:s')]);
    return $stmt->fetchAll();
}

function mark_announced(array $ids, DateTimeImmutable $now): void
{
    $places = implode(',', array_fill(0, count($ids), '?'));
    db()->prepare("UPDATE activities SET announced_at = ? WHERE id IN ($places)")
        ->execute([$now->format('Y-m-d H:i:s'), ...$ids]);
}

/** Po vieną laišką kiekvienam patvirtintam prenumeratoriui. Išsiunčia cron (send_queued_mail). */
function queue_announcements(array $activities, DateTimeImmutable $now): void
{
    $insert = db()->prepare(
        'INSERT IGNORE INTO email_queue (subscriber_id, to_email, subject, body, dedupe_key) VALUES (?, ?, ?, ?, ?)'
    );
    $subscribers = db()->query(
        'SELECT id, email, lang, unsubscribe_token FROM activity_subscribers WHERE confirmed_at IS NOT NULL'
    )->fetchAll();
    foreach ($subscribers as $row) {
        [$subject, $body] = render_mail('activities_new', $row['lang'], [
            'list' => announcement_list($activities),
            'link' => site_url() . '/veiklos',
            'unsubscribe' => site_url() . '/pranesimai?atsisakyti=' . $row['unsubscribe_token'],
        ]);
        $key = 'new-activities:' . $now->format('Y-m-d') . ':s' . $row['id'];
        $insert->execute([$row['id'], $row['email'], $subject, $body, $key]);
    }
}

/** Veiklų sąrašas laiške lt ir en: pavadinimas, laikas, vieta, organizacija ir nuoroda. */
function announcement_list(array $activities): array
{
    $items = array_map(static fn (array $a): string => $a['title'] . "\n"
        . mail_when($a['activity_date'], $a['start_time']) . ', ' . $a['address'] . "\n"
        . $a['organization'] . "\n"
        . site_url() . '/veiklos?veikla=' . $a['id'], array_slice($activities, 0, ANNOUNCE_MAX_LISTED));
    $text = implode("\n\n", $items);
    $more = count($activities) - count($items);
    if ($more === 0) {
        return ['lt' => $text, 'en' => $text];
    }
    return ['lt' => "$text\n\nIr dar veiklų: $more.", 'en' => "$text\n\nMore activities: $more."];
}
