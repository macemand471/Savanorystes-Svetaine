-- 012: mokinio prašymas prisijungti prie klasės. Mokinys įveda kodą – mokytojas prašymą priima arba atmeta.
-- Mokytojas taip pat gali pašalinti mokinį iš savo klasės (tam migracijos nereikia: class_id = NULL).
-- Paleisti vieną kartą po 011: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kol ši migracija nepaleista, mokinys su kodu patenka į klasę iš karto (kaip iki šiol).

-- class_id lieka „mokinys tikrai klasėje“, todėl visos esamos užklausos (valandos, veiklos) nesikeičia.
-- requested_class_id – klasė, į kurią mokinys prašosi, bet mokytojas dar nepriėmė.
-- Kol prašymas laukia, mokinys lieka senoje klasėje (jei tokią turėjo).
ALTER TABLE students
  ADD COLUMN requested_class_id INT UNSIGNED NULL AFTER class_joined_at,
  ADD COLUMN class_requested_at DATETIME NULL AFTER requested_class_id,
  ADD CONSTRAINT students_requested_class_fk FOREIGN KEY (requested_class_id) REFERENCES classes (id) ON DELETE SET NULL;

INSERT INTO migrations (name) VALUES ('012_klases_prasymai');
