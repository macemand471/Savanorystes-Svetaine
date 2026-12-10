-- 008: mokinių paskyros ir tėvų sutikimas.
-- Mokinys nuo 14 metų sutikimą duoda pats. Jaunesniam tėvai gauna laišką su nuoroda ir paspaudžia
-- „Sutinku“. Kol sutikimo nėra (consent_at IS NULL), mokinys į veiklas užsirašyti negali,
-- o po 14 dienų tokia nepatvirtinta paskyra ištrinama.
-- Paleisti vieną kartą po 007: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

-- Renkame tik tai, ko reikia: mokykla ir klasė (mokytojui ir organizacijai), kas davė sutikimą.
-- Gimimo datos nesaugome – tik ar mokiniui jau yra 14 metų (consent_by).
CREATE TABLE students (
  user_id INT UNSIGNED NOT NULL PRIMARY KEY,   -- mokinio paskyra (users.id)
  school_name VARCHAR(150) NOT NULL,
  grade TINYINT UNSIGNED NOT NULL,             -- klasė: 5–12
  -- self – mokiniui jau 14 m., sutiko pats; parent – sutikimą duoda tėvai
  consent_by ENUM('self', 'parent') NOT NULL,
  parent_email VARCHAR(254) NULL,              -- tik kai consent_by = 'parent'
  consent_at DATETIME NULL,                    -- kada duotas sutikimas (NULL – laukiame tėvų)
  -- Tėvų nuorodos žetono maišas (pats žetonas keliauja tik laiške). Po sutikimo – NULL.
  consent_token_hash CHAR(64) NULL,
  consent_sent_at DATETIME NULL,               -- kada paskutinį kartą siuntėme laišką tėvams
  UNIQUE KEY students_consent_token (consent_token_hash),
  CONSTRAINT students_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('008_mokiniai');
