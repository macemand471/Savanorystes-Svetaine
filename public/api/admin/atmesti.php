<?php
// POST /api/admin/atmesti.php – atmeta organizacijos ar mokyklos prašymą su priežastimi:
// { type: 'organization' | 'school', id: 5, reason: 'Neradome tokio juridinio asmens kodo.' }.
// Tik rolei „admin“. Atstovui išsiunčiamas laiškas su priežastimi, o organizacija ją mato
// ir savo skydelyje. Vėliau administratorius vis tiek gali prašymą patvirtinti.
declare(strict_types=1);

require __DIR__ . '/../_lib/auth.php';
require_once __DIR__ . '/../_lib/mail.php';

// Kuri lentelė kokiam tipui. Lentelės pavadinimas imamas tik iš šio sąrašo, ne iš užklausos.
const REJECT_TABLES = ['organization' => 'organizations', 'school' => 'schools'];
const REASON_MIN = 5;
const REASON_MAX = 500; // kaip stulpelis rejection_reason

require_method('POST');
require_csrf();

try {
    $admin = require_role('admin');
    if (!has_migration('005_atmetimai')) {
        json_response(['ok' => false, 'error' => 'adm.rejectNeedsMigration'], 409);
    }
    $input = read_json_body();
    $type = $input['type'] ?? '';
    $table = REJECT_TABLES[$type] ?? null;
    $id = $input['id'] ?? null;
    $reason = is_string($input['reason'] ?? null) ? trim($input['reason']) : '';
    if ($table === null || !is_int($id) || $id < 1) {
        json_response(['ok' => false], 422);
    }
    if (mb_strlen($reason) < REASON_MIN || mb_strlen($reason) > REASON_MAX) {
        json_response(['ok' => false, 'error' => 'adm.rejectReasonError'], 422);
    }

    // Atstovo duomenys laiškui. Kartu patikriname, ar toks įrašas iš viso yra.
    $find = db()->prepare(
        "SELECT p.name, u.email, u.first_name FROM $table p JOIN users u ON u.id = p.user_id WHERE p.id = ?"
    );
    $find->execute([$id]);
    $place = $find->fetch();
    if (!$place) {
        json_response(['ok' => false], 404);
    }

    // Atmetus patvirtinimas nuimamas: atmesta organizacija valandų tvirtinti negali.
    db()->prepare(
        "UPDATE $table SET approved_at = NULL, approved_by = NULL,
                rejected_at = NOW(), rejected_by = ?, rejection_reason = ? WHERE id = ?"
    )->execute([$admin['id'], $reason, $id]);

    $emailSent = send_mail(
        $place['email'],
        'Voluntis: prašymas nepatvirtintas',
        rejection_body($place['first_name'], $place['name'], $reason)
    );
    if (!$emailSent) {
        error_log('admin/atmesti.php: laiško išsiųsti nepavyko'); // be adreso ir turinio
    }

    $saved = db()->prepare("SELECT rejected_at FROM $table WHERE id = ?");
    $saved->execute([$id]);
    json_response([
        'ok' => true,
        'rejectedAt' => $saved->fetchColumn(),
        'rejectionReason' => $reason,
        'emailSent' => $emailSent,
    ]);
} catch (Throwable $error) {
    error_log('admin/atmesti.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}

/** Laiškas atstovui: kas atmesta, kodėl ir ką daryti toliau. */
function rejection_body(string $firstName, string $placeName, string $reason): string
{
    return "Sveiki, $firstName,\n\n"
        . "Peržiūrėjome „{$placeName}“ registraciją Voluntis platformoje, bet kol kas jos patvirtinti negalime.\n\n"
        . "Priežastis:\n$reason\n\n"
        . "Jei manote, kad tai klaida, arba norite pataisyti duomenis, atsakykite į šį laišką.\n\n"
        . "Voluntis\n";
}
