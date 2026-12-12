-- 017: automatiniai el. laiškai (patvirtinimai ir priminimai) per Hostinger paštą.
-- Laiškai pirma įrašomi į eilę (email_queue), o išsiunčiami iškart po veiksmo arba per cron
-- (public/api/cron/laiskai.php, kas valandą). Eilė saugo, kad tas pats laiškas nebūtų išsiųstas du kartus.
-- Paleisti vieną kartą po 016: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

-- Kokia kalba rašyti laiškus (pasirinkta registruojantis). Senoms paskyroms – lietuvių.
ALTER TABLE users ADD COLUMN lang ENUM('lt', 'en') NOT NULL DEFAULT 'lt' AFTER last_name;

CREATE TABLE email_queue (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,             -- gavėjas: ištrynus paskyrą, dingsta ir jo laiškai
  to_email VARCHAR(254) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  -- Kas tai per laiškas, pvz. 'remind:a5:u12'. Unikalus, todėl tas pats laiškas įrašomas tik kartą.
  dedupe_key VARCHAR(100) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0, -- po 5 nesėkmingų bandymų nebesiunčiame
  locked_until DATETIME NULL,                -- kol siunčiamas, kitas procesas jo neima
  sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY email_queue_once (dedupe_key),
  KEY email_queue_pending (sent_at, attempts),
  CONSTRAINT email_queue_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('017_laiskai');
