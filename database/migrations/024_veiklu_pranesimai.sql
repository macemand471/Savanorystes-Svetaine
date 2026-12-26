-- 024: „Pranešk man“ – laiškai apie naujas veiklas tiems, kurie veiklų puslapyje paliko el. paštą.
-- Paleisti vieną kartą po 023: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

-- Vienas įrašas – vienas el. paštas. Paskyros nereikia. Kol nuoroda laiške nepaspausta (confirmed_at NULL),
-- pranešimų nesiunčiame, o nepatvirtintą adresą po 48 val. ištriname. Atsisakius įrašas ištrinamas.
CREATE TABLE activity_subscribers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  lang ENUM('lt', 'en') NOT NULL DEFAULT 'lt',
  confirm_token_hash CHAR(64) NOT NULL,     -- hash('sha256', žetonas), pats žetonas – tik laiške
  confirm_expires_at DATETIME NOT NULL,
  confirmed_at DATETIME NULL,
  -- Atsisakymo nuoroda yra kiekviename laiške, todėl žetoną saugome patį: juo galima tik atsisakyti.
  unsubscribe_token CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY activity_subscribers_email_unique (email),
  UNIQUE KEY activity_subscribers_confirm_unique (confirm_token_hash),
  UNIQUE KEY activity_subscribers_unsubscribe_unique (unsubscribe_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Laiškas eilėje gali būti ir ne vartotojui, o prenumeratoriui. Jam atsisakius dingsta ir jo laiškai.
ALTER TABLE email_queue
  MODIFY user_id INT UNSIGNED NULL,
  ADD COLUMN subscriber_id INT UNSIGNED NULL AFTER user_id,
  ADD CONSTRAINT email_queue_subscriber_fk FOREIGN KEY (subscriber_id)
    REFERENCES activity_subscribers (id) ON DELETE CASCADE;

-- Kada apie veiklą pranešta (Vilniaus laiku). NULL – dar ne.
ALTER TABLE activities ADD COLUMN announced_at DATETIME NULL;

INSERT INTO migrations (name) VALUES ('024_veiklu_pranesimai');
