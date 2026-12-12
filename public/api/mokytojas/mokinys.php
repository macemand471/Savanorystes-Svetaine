<?php
// POST /api/mokytojas/mokinys.php – mokytojas tvarko savo klasės mokinius. Užklausa:
//   { action: 'approve', studentId: 12 }  priimti mokinio prašymą prisijungti prie klasės
//   { action: 'reject',  studentId: 12 }  atmesti prašymą (mokinys lieka ten, kur buvo)
//   { action: 'remove',  studentId: 12 }  pašalinti mokinį iš klasės
//   { action: 'revokeConsent', studentId: 12 }  panaikinti tėvų sutikimą (jaunesniam nei 14 m.), jei mokytojui
//                                               atrodo, kad sutikimas atėjo ne iš tėvų adreso
// Atsakymas: { ok: true } arba { ok: false } (404 – tokio mokinio ar prašymo šio mokytojo klasėse nėra).
// Mokytojas gali tvarkyti tik savo klasių mokinius: kiekviena užklausa filtruojama pagal teacher_id.
// Pašalinus mokinį jo paskyra ir jau patvirtintos valandos lieka – jis tik nebepriklauso klasei.
declare(strict_types=1);

require __DIR__ . '/../_lib/classes.php';
require __DIR__ . '/../_lib/student.php';

require_method('POST');
require_csrf();

try {
    $user = require_class_owner(); // mokytojas arba patvirtinta mokykla
    require_classes_table();
    $teacherId = (int) $user['id'];
    $input = read_json_body();
    $action = $input['action'] ?? '';
    $studentId = $input['studentId'] ?? null;
    if (!is_int($studentId)) {
        json_response(['ok' => false], 422);
    }

    if ($action === 'approve' || $action === 'reject') {
        if (!class_requests_ready()) {
            json_response(['ok' => false, 'error' => 'classes.needsMigration'], 409);
        }
        // Kurios šio mokytojo klasės prašosi mokinys (null – prašymo nėra arba jis ne šiam mokytojui).
        $find = db()->prepare(
            'SELECT s.requested_class_id FROM students s
             JOIN classes c ON c.id = s.requested_class_id
             WHERE s.user_id = ? AND c.teacher_id = ?'
        );
        $find->execute([$studentId, $teacherId]);
        $classId = $find->fetchColumn();
        if ($classId === false) {
            json_response(['ok' => false], 404);
        }
        // Priimant mokinys pereina į prašytą klasę (ir išeina iš senos, jei tokią turėjo).
        // „AND requested_class_id = ?“ – kad nepriimtume, jei mokinys ką tik pakeitė prašymą.
        $set = $action === 'approve' ? 'class_id = requested_class_id, class_joined_at = NOW(), ' : '';
        $stmt = db()->prepare(
            "UPDATE students SET {$set}requested_class_id = NULL, class_requested_at = NULL
             WHERE user_id = ? AND requested_class_id = ?"
        );
        $stmt->execute([$studentId, (int) $classId]);
    } elseif ($action === 'revokeConsent') {
        // Sutikimas panaikinamas, senoji nuoroda nebegalioja. Mokinys savo profilyje mato „Laukiame tėvų
        // sutikimo“ ir gali iškart išsiųsti naują laišką (consent_sent_at nustatome taip, kad 10 min.
        // laukti nereikėtų). Jei per 14 dienų sutikimo nebus, paskyra ištrinama kaip ir po registracijos.
        $stmt = db()->prepare(
            "UPDATE students s
             JOIN classes c ON c.id = s.class_id
             SET s.consent_at = NULL, s.consent_token_hash = NULL,
                 s.consent_sent_at = NOW() - INTERVAL " . PARENT_MAIL_WAIT_MINUTES . " MINUTE
             WHERE s.user_id = ? AND c.teacher_id = ? AND s.consent_by = 'parent' AND s.consent_at IS NOT NULL"
        );
        $stmt->execute([$studentId, $teacherId]);
    } elseif ($action === 'remove') {
        $stmt = db()->prepare(
            'UPDATE students s
             JOIN classes c ON c.id = s.class_id
             SET s.class_id = NULL, s.class_joined_at = NULL
             WHERE s.user_id = ? AND c.teacher_id = ?'
        );
        $stmt->execute([$studentId, $teacherId]);
    } else {
        json_response(['ok' => false], 422);
    }
    if ($stmt->rowCount() === 0) {
        json_response(['ok' => false], 404); // nėra arba ne šio mokytojo klasėje
    }
    json_response(['ok' => true]);
} catch (Throwable $error) {
    error_log('mokytojas/mokinys.php: ' . $error->getCode());
    json_response(['ok' => false], 500);
}
