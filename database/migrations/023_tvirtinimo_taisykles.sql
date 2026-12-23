-- 023: valandų tvirtinimo taisyklės ir istorija. Prieš pirmą patvirtinimą organizacija sutinka su taisyklėmis
-- (tvirtina tik tikrai dalyvavusius mokinius ir už tai atsako), o sistema įrašo kiekvieną sprendimą,
-- kad ir atšaukus valandas būtų aišku, kas ir kada jas buvo patvirtinęs.
-- Paleisti vieną kartą po 022: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

-- Kada organizacija sutiko su taisyklėmis (NULL – dar nesutiko, todėl tvirtinti negali).
ALTER TABLE organizations ADD COLUMN rules_accepted_at DATETIME NULL;

-- Kiekviena eilutė – vienas organizacijos sprendimas. Ištrynus mokinio paskyrą dingsta ir jo istorija.
CREATE TABLE hours_history (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  registration_id INT UNSIGNED NOT NULL,    -- kurio mokinio registracija (activity_registrations.id)
  user_id INT UNSIGNED NULL,                -- kas nusprendė (organizacijos paskyra)
  -- confirmed – patvirtino, rejected – atmetė, undone – atšaukė ankstesnį sprendimą
  action ENUM('confirmed', 'rejected', 'undone') NOT NULL,
  hours DECIMAL(3,1) NULL,                  -- kiek valandų patvirtino (kitais atvejais NULL)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY hours_history_registration (registration_id),
  CONSTRAINT hours_history_registration_fk FOREIGN KEY (registration_id)
    REFERENCES activity_registrations (id) ON DELETE CASCADE,
  CONSTRAINT hours_history_user_fk FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('023_tvirtinimo_taisykles');
