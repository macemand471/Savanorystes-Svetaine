-- 010: mokytojų klasės su 6 simbolių kodu. Mokinys prisijungia prie klasės su kodu (arba QR).
-- Paleisti vieną kartą po 009: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kol ši migracija nepaleista, mokytojo erdvėje rodomos pavyzdinės klasės, o mokinys prie klasės prisijungti negali.

CREATE TABLE classes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT UNSIGNED NOT NULL,            -- mokytojo paskyra (users.id)
  name VARCHAR(10) NOT NULL,                   -- pvz. „7b“
  -- Kodas, kurį mokiniai įveda (arba nuskaito QR). Be panašių simbolių: nėra O/0, I/1, L.
  join_code CHAR(6) NOT NULL,
  required_hours DECIMAL(4,1) NOT NULL DEFAULT 10.0, -- valandų norma (kol kas mokytojas įrašo pats)
  description VARCHAR(300) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY classes_join_code (join_code),
  KEY classes_teacher (teacher_id),
  CONSTRAINT classes_teacher_fk FOREIGN KEY (teacher_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mokinys priklauso vienai klasei. Ištrynus klasę mokinio paskyra lieka, tik be klasės.
-- Per šį ryšį mokytojas mato savo klasės mokinius (vardą, klasę, gimimo metus), todėl ateityje
-- galės padėti patikrinti, ar mokinio paskyra tikra ir amžius nurodytas teisingai.
ALTER TABLE students
  ADD COLUMN class_id INT UNSIGNED NULL AFTER birth_year,
  ADD COLUMN class_joined_at DATETIME NULL AFTER class_id,
  ADD CONSTRAINT students_class_fk FOREIGN KEY (class_id) REFERENCES classes (id) ON DELETE SET NULL;

INSERT INTO migrations (name) VALUES ('010_klases');
