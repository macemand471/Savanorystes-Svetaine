-- 011: mokytojo sukurtos mokyklos veiklos ir jų valandos (iki šiol buvo laikomos tik naršyklėje).
-- Mokytojas sukuria veiklą savo klasėms, tų klasių mokiniai į ją užsirašo, o po veiklos
-- mokytojas pats patvirtina arba atmeta kiekvieno mokinio valandas.
-- Paleisti vieną kartą po 010: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

CREATE TABLE school_activities (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT UNSIGNED NOT NULL,            -- kas sukūrė (users.id)
  title VARCHAR(80) NOT NULL,
  activity_date DATE NOT NULL,
  hours DECIMAL(3,1) NOT NULL,                 -- kiek valandų žada veikla (pvz. 1,5)
  spots SMALLINT UNSIGNED NOT NULL,            -- kiek mokinių gali užsirašyti
  cancelled_at DATETIME NULL,                  -- atšaukta (neištriname, kad būtų galima atkurti)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY school_activities_teacher (teacher_id),
  CONSTRAINT school_activities_teacher_fk FOREIGN KEY (teacher_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Kurioms mokytojo klasėms skirta veikla (gali būti kelios).
CREATE TABLE school_activity_classes (
  activity_id INT UNSIGNED NOT NULL,
  class_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (activity_id, class_id),
  CONSTRAINT school_activity_classes_activity_fk FOREIGN KEY (activity_id)
    REFERENCES school_activities (id) ON DELETE CASCADE,
  CONSTRAINT school_activity_classes_class_fk FOREIGN KEY (class_id)
    REFERENCES classes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mokinių registracijos ir mokytojo patvirtintos valandos (kaip activity_registrations organizacijoms).
CREATE TABLE school_activity_registrations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  activity_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,            -- mokinio paskyra (users.id)
  -- registered – užsirašė, confirmed – mokytojas patvirtino, rejected – atmetė
  status ENUM('registered', 'confirmed', 'rejected') NOT NULL DEFAULT 'registered',
  hours DECIMAL(3,1) NULL,                     -- patvirtintos valandos (nukopijuojamos iš veiklos)
  decided_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY school_registrations_once (activity_id, student_id),
  KEY school_registrations_student (student_id),
  CONSTRAINT school_registrations_activity_fk FOREIGN KEY (activity_id)
    REFERENCES school_activities (id) ON DELETE CASCADE,
  CONSTRAINT school_registrations_student_fk FOREIGN KEY (student_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('011_mokyklos_veiklos');
