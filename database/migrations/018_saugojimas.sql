-- 018: duomenų saugojimo terminai (privatumo politika, /privatumas).
-- Mokinio paskyra, į kurią 12 mėn. niekas neprisijungė, ištrinama. Prieš 30 d. mokinys gauna įspėjimą laišku.
-- Trina cron (public/api/cron/laiskai.php, kas valandą), logika – public/api/_lib/retention.php.
-- Paleisti vieną kartą po 017: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

-- Kada paskutinį kartą prisijungta. Esamoms paskyroms – dabar, kad niekas nebūtų ištrintas iškart.
ALTER TABLE users ADD COLUMN last_login_at DATETIME NULL AFTER created_at;
UPDATE users SET last_login_at = NOW();

-- Kada išsiųstas įspėjimas apie trynimą. Prisijungus išvaloma.
ALTER TABLE users ADD COLUMN deletion_warned_at DATETIME NULL AFTER last_login_at;

INSERT INTO migrations (name) VALUES ('018_saugojimas');
