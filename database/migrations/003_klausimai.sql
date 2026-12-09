-- 003: klausimai iš pagrindinio puslapio lango „Užduoti klausimą“.
-- Paleisti vieną kartą: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kaip atsakyti: phpMyAdmin atidaryti lentelę questions, parašyti laišką į nurodytą el. paštą
-- ir įrašyti answered_at (kad matytųsi, kurie klausimai jau atsakyti).

CREATE TABLE questions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,       -- kur atsakyti
  message TEXT NOT NULL,             -- iki 2000 simbolių (tikrinama serveryje)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  answered_at DATETIME NULL,         -- NULL – dar neatsakyta
  KEY questions_open (answered_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('003_klausimai');
