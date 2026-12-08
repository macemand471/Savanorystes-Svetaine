-- 001: paskyrų pagrindas – vartotojai, organizacijos ir prisijungimo bandymai.
-- Paleisti vieną kartą: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Lokaliai: mysql -u voluntis -p voluntis < database/migrations/001_paskyros.sql

-- Kurie migracijų failai jau paleisti (kad žinotume, ko dar trūksta serveryje).
CREATE TABLE migrations (
  name VARCHAR(100) NOT NULL PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Visi vartotojai: mokiniai, mokytojai, organizacijų atstovai ir komanda (admin).
-- Renkame minimaliai: vardas, pavardė, el. paštas. Slaptažodis tik kaip password_hash() rezultatas.
CREATE TABLE users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'teacher', 'organization', 'admin') NOT NULL,
  first_name VARCHAR(60) NOT NULL,
  last_name VARCHAR(60) NOT NULL,
  email_verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY users_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Organizacijos. Valandas tvirtinti gali tik tada, kai approved_at nėra NULL (patvirtino admin).
CREATE TABLE organizations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,            -- organizacijos atstovo paskyra
  name VARCHAR(150) NOT NULL,
  legal_code CHAR(9) NOT NULL,              -- juridinio asmens kodas (9 skaitmenys)
  approved_at DATETIME NULL,
  approved_by INT UNSIGNED NULL,            -- kuris admin patvirtino
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY organizations_user_unique (user_id),
  UNIQUE KEY organizations_code_unique (legal_code),
  CONSTRAINT organizations_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT organizations_approver_fk FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Nesėkmingi prisijungimo bandymai: pagal juos ribosime spėliojimą (pvz., 5 bandymai per 15 min.).
-- Seni įrašai trinami, todėl čia nėra nieko ilgalaikio.
CREATE TABLE login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  ip VARBINARY(16) NOT NULL,                -- inet_pton() rezultatas
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY login_attempts_email_time (email, attempted_at),
  KEY login_attempts_ip_time (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('001_paskyros');
