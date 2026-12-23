-- 021: el. pašto patvirtinimas (mokytojams, mokykloms ir organizacijoms).
-- Paleisti vieną kartą po 020: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
--
-- Registruojantis galima įrašyti svetimą el. paštą, pvz., tikro mokytojo. Todėl komanda ir mokykla gali patvirtinti
-- tik tą paskyrą, kurios savininkas paspaudė nuorodą laiške. Kada patvirtinta – users.email_verified_at (yra nuo 001).
-- Paskyrų, kurias komanda ar mokykla jau patvirtino, savininkai laiško spausti nebeturi: jos laikomos patikrintomis.

-- Kiekviena eilutė – viena išsiųsta nuoroda. Pačio žetono nesaugome, tik jo SHA-256 maišą.
CREATE TABLE email_verifications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,             -- hash('sha256', žetonas)
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY email_verifications_token_unique (token_hash),
  KEY email_verifications_user (user_id),
  KEY email_verifications_expires (expires_at),
  CONSTRAINT email_verifications_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

UPDATE users u
  LEFT JOIN organizations o ON o.user_id = u.id
  LEFT JOIN schools s ON s.user_id = u.id
  LEFT JOIN teachers t ON t.user_id = u.id
SET u.email_verified_at = NOW()
WHERE u.email_verified_at IS NULL
  AND (o.approved_at IS NOT NULL OR s.approved_at IS NOT NULL OR t.approved_at IS NOT NULL
    OR t.school_status = 'confirmed');

INSERT INTO migrations (name) VALUES ('021_pasto_patvirtinimas');
