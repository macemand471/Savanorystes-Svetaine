-- 005: administratorius gali atmesti organizacijos ar mokyklos prašymą ir parašyti priežastį.
-- Paleisti vieną kartą po 004: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kol ši migracija nepaleista, skydelis veikia kaip anksčiau, tik be mygtuko „Atmesti“.

-- rejected_at – kada atmesta (NULL – neatmesta), rejected_by – kuris admin atmetė,
-- rejection_reason – priežastis, kurią matys organizacija (laiške ir savo skydelyje).
ALTER TABLE organizations
  ADD COLUMN rejected_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejected_by INT UNSIGNED NULL AFTER rejected_at,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER rejected_by,
  ADD CONSTRAINT organizations_rejecter_fk FOREIGN KEY (rejected_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE schools
  ADD COLUMN rejected_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejected_by INT UNSIGNED NULL AFTER rejected_at,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER rejected_by,
  ADD CONSTRAINT schools_rejecter_fk FOREIGN KEY (rejected_by) REFERENCES users (id) ON DELETE SET NULL;

INSERT INTO migrations (name) VALUES ('005_atmetimai');
