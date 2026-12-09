-- Administratoriaus (komandos) paskyros sukūrimas. TAI NE MIGRACIJA: paleisti tik tada,
-- kai reikia naujo administratoriaus. Registracijos puslapyje rolės „admin“ pasirinkti negalima.
--
-- 1. Pakeisk el. paštą, vardą ir pavardę žemiau.
-- 2. hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.
-- 3. Atidaryk voluntis.lt/prisijungti -> „Pamiršai slaptažodį?“, įrašyk tą patį el. paštą
--    ir per laiške gautą nuorodą susikurk slaptažodį. Tada prisijungęs pateksi į /admin.
--
-- Slaptažodžio laukelyje įrašomas „!“: tai ne slaptažodžio maišas, todėl su juo prisijungti
-- neįmanoma, kol slaptažodis nesukurtas per nuorodą laiške. Taip slaptažodis niekur nerašomas atviru tekstu.
--
-- Jei paskyra su tuo el. paštu jau yra (pvz., užsiregistravai kaip mokytojas), vietoj INSERT paleisk:
--   UPDATE users SET role = 'admin' WHERE email = 'tavo@pastas.lt';

INSERT INTO users (email, password_hash, role, first_name, last_name)
VALUES ('tavo@pastas.lt', '!', 'admin', 'Vardas', 'Pavardė');
