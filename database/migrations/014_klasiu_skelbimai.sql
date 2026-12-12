-- 014: mokytojo skelbimai klasei. Rašo tik klasės savininkas (mokytojas arba mokykla), skaito klasės mokiniai.
-- Tai ne pokalbis: mokiniai atsakyti negali, todėl vaikų žinučių moderuoti nereikia.
-- Paleisti vieną kartą po 013: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kol ši migracija nepaleista, mokytojas skelbimų paskelbti negali, o mokinys jų nemato.

CREATE TABLE class_announcements (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  class_id INT UNSIGNED NOT NULL,              -- kuriai klasei (classes.id)
  body VARCHAR(500) NOT NULL,                  -- skelbimo tekstas (iki 500 simbolių, kaip naršyklėje)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY class_announcements_class (class_id, created_at),
  -- Ištrynus klasę, jos skelbimai ištrinami kartu.
  CONSTRAINT class_announcements_class_fk FOREIGN KEY (class_id) REFERENCES classes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('014_klasiu_skelbimai');
