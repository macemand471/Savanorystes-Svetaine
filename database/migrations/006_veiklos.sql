-- 006: organizacijų veiklos. Organizacija pati jas kuria savo skydelyje (/organizacija),
-- o veiklų puslapis ir pagrindinio puslapio žemėlapis jas rodo (tik patvirtintų organizacijų).
-- Paleisti vieną kartą po 005: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

CREATE TABLE activities (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id INT UNSIGNED NOT NULL,    -- kuri organizacija įkėlė
  title VARCHAR(80) NOT NULL,
  category VARCHAR(20) NOT NULL,            -- raktas iš src/data/catalog.js, pvz. 'animals'
  district VARCHAR(20) NOT NULL,            -- rajono raktas, pvz. 'antakalnis'
  address VARCHAR(120) NOT NULL,
  activity_date DATE NOT NULL,
  start_time TIME NOT NULL,
  spots SMALLINT UNSIGNED NOT NULL,         -- kiek mokinių gali dalyvauti
  hours DECIMAL(3,1) NOT NULL,              -- kiek valandų bus įskaityta, pvz. 2.5
  description VARCHAR(1000) NOT NULL,
  -- draft – juodraštis (mato tik organizacija), published – paskelbta (mato visi)
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  cancelled_at DATETIME NULL,               -- atšaukta veikla lieka organizacijos sąraše
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY activities_public (status, activity_date),
  CONSTRAINT activities_organization_fk FOREIGN KEY (organization_id)
    REFERENCES organizations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO migrations (name) VALUES ('006_veiklos');
