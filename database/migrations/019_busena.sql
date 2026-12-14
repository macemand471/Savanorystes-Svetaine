-- 019: administratoriaus skiltis „Būsena“ (/admin#busena): ar veikia cron ir kokios buvo serverio klaidos.
-- Paleisti vieną kartą po 017: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Abi lentelės be asmens duomenų ir valomos automatiškai po 30 d. (cron public/api/cron/laiskai.php).

-- Vienas įrašas = vienas cron paleidimas. finished_at lieka NULL, jei cron „nulūžo“ nepabaigęs.
CREATE TABLE cron_runs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job VARCHAR(40) NOT NULL,                  -- kuris cron, pvz. 'laiskai'
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  ok TINYINT(1) NULL,                        -- 1 – pavyko, 0 – klaida, NULL – dar vyksta arba nulūžo
  sent INT UNSIGNED NULL,                    -- kiek laiškų išsiuntė
  KEY cron_runs_job_time (job, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Serverio klaidos (tas pats, kas rašoma į PHP klaidų žurnalą per log_error()).
-- message – tik failas ir klaidos kodas, pvz. 'mokinys/klase.php: 23000'. El. pašto adresai užmaskuojami.
CREATE TABLE error_events (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  message VARCHAR(200) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY error_events_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('019_busena');
