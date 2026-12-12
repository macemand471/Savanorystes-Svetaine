-- 016: saugumo pataisymai.
-- Paleisti vieną kartą po 015: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
--
-- 1) Mokytojo patvirtinimas. Mokytoju užsiregistruoti gali bet kas, todėl klases kurti, mokinius matyti
--    ir skelbimus rašyti mokytojas gali tik tada, kai jį patvirtino jo mokykla (teachers.school_status,
--    migracija 015) ARBA Voluntis komanda (admin) – stulpelis approved_at. Antras kelias reikalingas
--    mokytojams, kurių mokykla dar neužsiregistravusi Voluntis.
-- 2) Bandymų ribojimas duomenų bazėje (registracija, slaptažodžio atkūrimas, klausimai, klasės kodai).
--    Iki šiol dalis ribojimų buvo sesijoje, o ją apeina kiekvienas, kas ištrina slapuką.

ALTER TABLE teachers
  ADD COLUMN approved_at DATETIME NULL,
  ADD COLUMN approved_by INT UNSIGNED NULL,               -- kuris admin patvirtino
  ADD CONSTRAINT teachers_approver_fk FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

-- Vienas įrašas = vienas veiksmas (pvz., registracija iš vieno IP). bucket – veiksmas ir kas jį darė,
-- pvz., 'register:ip:7f000001' arba 'join:user:15'. Seni įrašai (vyresni nei 1 diena) trinami automatiškai.
CREATE TABLE rate_limits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  bucket VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY rate_limits_bucket_time (bucket, created_at),
  KEY rate_limits_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('016_saugumas');
