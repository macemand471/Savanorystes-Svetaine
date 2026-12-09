-- 004: slaptažodžio atkūrimo nuorodos (prisijungimui ir „Pamiršai slaptažodį?“).
-- Paleisti vieną kartą po 003: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

-- Kiekviena eilutė – viena išsiųsta nuoroda. Pačio žetono nesaugome: tik jo SHA-256 maišą,
-- todėl net matydamas lentelę niekas negali pasinaudoti nuoroda.
-- Nuoroda vienkartinė (used_at) ir galioja ribotą laiką (expires_at, 1 valanda).
CREATE TABLE password_resets (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,             -- hash('sha256', žetonas)
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,                    -- NULL – dar nepanaudota
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY password_resets_token_unique (token_hash),
  KEY password_resets_user_time (user_id, created_at),
  CONSTRAINT password_resets_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('004_slaptazodzio_atkurimas');
