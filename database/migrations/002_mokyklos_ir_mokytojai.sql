-- 002: rolė „mokykla“, mokyklų ir mokytojų lentelės (registracijai).
-- Paleisti vieną kartą po 001 (hPanel -> Duomenų bazės -> Importuoti duomenis arba phpMyAdmin -> SQL).

-- Nauja rolė: mokyklos atstovas (pvz., direktoriaus pavaduotojas).
ALTER TABLE users
  MODIFY role ENUM('student', 'teacher', 'organization', 'school', 'admin') NOT NULL;

-- Mokyklos. Kaip ir organizacijas, jas patvirtina komanda (admin).
CREATE TABLE schools (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,            -- mokyklos atstovo paskyra
  name VARCHAR(150) NOT NULL,
  legal_code CHAR(9) NOT NULL,              -- mokyklos (juridinio asmens) kodas, 9 skaitmenys
  approved_at DATETIME NULL,
  approved_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY schools_user_unique (user_id),
  UNIQUE KEY schools_code_unique (legal_code),
  CONSTRAINT schools_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT schools_approver_fk FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mokytojai: kurioje mokykloje dirba. Kol mokyklos dar neužsiregistravusios, saugome pavadinimą tekstu.
CREATE TABLE teachers (
  user_id INT UNSIGNED NOT NULL PRIMARY KEY,
  school_name VARCHAR(150) NOT NULL,
  CONSTRAINT teachers_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('002_mokyklos_ir_mokytojai');
