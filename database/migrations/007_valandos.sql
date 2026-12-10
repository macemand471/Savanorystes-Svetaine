-- 007: mokinių registracijos į veiklas ir organizacijos patvirtintos valandos.
-- Organizacija puslapyje /organizacija/valandos mato įvykusias savo veiklas ir jų dalyvius,
-- o po veiklos patvirtina arba atmeta kiekvieno mokinio valandas.
-- Kol nesutarta dėl jaunesnių nei 14 m. mokinių sutikimo, tikrų registracijų čia nerašome (lentelė tuščia).
-- Paleisti vieną kartą po 006: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

CREATE TABLE activity_registrations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  activity_id INT UNSIGNED NOT NULL,         -- į kurią veiklą užsiregistravo
  student_id INT UNSIGNED NOT NULL,          -- mokinio paskyra (users.id)
  -- registered – užsiregistravo (laukia patvirtinimo po veiklos),
  -- confirmed – organizacija patvirtino valandas, rejected – atmetė (pvz. mokinys neatėjo)
  status ENUM('registered', 'confirmed', 'rejected') NOT NULL DEFAULT 'registered',
  hours DECIMAL(3,1) NULL,                   -- patvirtintos valandos (nukopijuojamos iš veiklos)
  decided_at DATETIME NULL,                  -- kada patvirtinta ar atmesta
  decided_by INT UNSIGNED NULL,              -- kas patvirtino (organizacijos paskyra)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY registrations_once (activity_id, student_id),
  KEY registrations_student (student_id),
  CONSTRAINT registrations_activity_fk FOREIGN KEY (activity_id)
    REFERENCES activities (id) ON DELETE CASCADE,
  CONSTRAINT registrations_student_fk FOREIGN KEY (student_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT registrations_decider_fk FOREIGN KEY (decided_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('007_valandos');
