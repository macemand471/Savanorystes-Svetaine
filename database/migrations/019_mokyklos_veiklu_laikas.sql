-- 019: mokyklos veiklos pradžios laikas (kelinta valanda prasideda), pvz. 14:30.
-- Senoms veikloms laikas lieka tuščias (NULL), kol mokytojas jų neredaguoja.
-- Paleisti vieną kartą po 018: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

ALTER TABLE school_activities ADD COLUMN start_time TIME NULL AFTER activity_date;

INSERT INTO migrations (name) VALUES ('019_mokyklos_veiklu_laikas');
