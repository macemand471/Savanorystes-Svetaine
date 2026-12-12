-- 015: mokytojas tikrai susietas su mokykla. Iki šiol mokytojo mokykla buvo tik tekstas
-- (teachers.school_name), todėl mokykla negalėjo matyti savo mokytojų klasių.
-- Paleisti vieną kartą po 014: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- Kol ši migracija nepaleista, mokyklos erdvėje skiltis „Jūsų mokytojai“ rodo pranešimą, kad jos dar nėra.
--
-- Kaip susiejama: mokykla mato mokytojus, kurie registruodamiesi įrašė tokį patį mokyklos pavadinimą,
-- ir pati juos patvirtina arba atmeta. Tik patvirtintų mokytojų klases (mokinius ir valandas) mokykla mato.
-- Taip svetima mokykla nemato mokinių vien todėl, kad mokytojas suklydo rašydamas pavadinimą.

ALTER TABLE teachers
  -- Mokykla (schools.id), kuri patvirtino arba atmetė šį mokytoją. NULL – dar niekas nesprendė.
  ADD COLUMN school_id INT UNSIGNED NULL AFTER school_name,
  -- confirmed – mokykla patvirtino (mato klases), rejected – atmetė (nebesiūlome jai iš naujo).
  ADD COLUMN school_status ENUM('confirmed', 'rejected') NULL AFTER school_id,
  ADD COLUMN school_decided_at DATETIME NULL AFTER school_status,
  ADD KEY teachers_school (school_id),
  ADD CONSTRAINT teachers_school_fk FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE SET NULL;

INSERT INTO migrations (name) VALUES ('015_mokytoju_mokyklos');
