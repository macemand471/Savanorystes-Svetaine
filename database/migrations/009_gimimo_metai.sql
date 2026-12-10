-- 009: mokinio gimimo metai. Pagal juos svetainė pati apskaičiuoja, ar mokiniui jau 14 metų
-- (ar sutikimą duoda pats, ar reikia tėvų). Saugome tik metus – ne mėnesį ir ne dieną.
-- Paleisti vieną kartą po 008: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kol ši migracija nepaleista, mokinių registracija uždaryta.

ALTER TABLE students
  ADD COLUMN birth_year SMALLINT UNSIGNED NULL AFTER grade;  -- NULL – užsiregistravo prieš šį pakeitimą

INSERT INTO migrations (name) VALUES ('009_gimimo_metai');
