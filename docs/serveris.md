# Serveris: paskyros, laiškai, duomenys

## `config.php`

Pavyzdys su paaiškinimais – `config.example.php`. Serveryje failas guli `domains/voluntis.lt/config.php`, virš
`public_html`. Ar serveris veikia, kiek migracijų paleista ir ar įjungtas bandomasis režimas, rodo `/api/busena.php`.

`test_mode` numatyta `true`: registracija patikrinama ir atšaukiama (rollback). Taip veikia testai
(`tests/api.sh`). Tikrame serveryje režimas išjungtas, duomenys saugomi.

## Laikas

- Veiklų datos ir laikai – Vilniaus. Juostą visam PHP nustato `_lib/config.php`, todėl „šiandien“ ir „dabar“ imk iš
  PHP (`date()`) ir perduok užklausai kaip parametrą. `CURDATE()` nenaudok: duomenų bazės laikrodis gali būti kitos
  juostos. `NOW()` tinka tik įrašo laikui ir terminams, kai abi pusės – iš duomenų bazės.

## Paskyros

- Rolės: `student`, `teacher`, `organization`, `school`, `admin`. Prisijungimas – `public/api/prisijungti.php`,
  teisės – `_lib/auth.php`, sesija ir CSRF – `_lib/session.php`.
- Administratorius po slaptažodžio dar įveda 6 skaitmenų kodą iš laiško (`_lib/admin_code.php`,
  `prisijungti-kodas.php`). Kodas galioja 10 min., tinka vieną kartą ir tik toje naršyklėje, 5 klaidos jį panaikina,
  per valandą siunčiama iki 10 kodų. Kodo maišas laikomas sesijoje, todėl migracijos nereikia. Jei laiškai neišeina,
  administratorius prisijungti negali: sutvarkyk SMTP arba atšauk (revert) pakeitimą GitHub.
- Slaptažodžio atkūrimo nuoroda (`/slaptazodis`) vienkartinė ir galioja ribotą laiką. Pakeitus slaptažodį,
  kitos to vartotojo sesijos atjungiamos. Laiškas siunčiamas jau atsakius naršyklei, kad pagal laiką nebūtų galima
  sužinoti, kas užsiregistravęs.
- Po 2 val. be veiksmų vartotojas atjungiamas (`SESSION_IDLE_SECONDS`, `_lib/session.php`). Terminą pratęsia kiekviena
  jo užklausa. Atidaryta erdvė kas 5 min. pasitikrina (`src/js/sessionCheck.js`): jei vartotojas ką nors darė,
  terminas pratęsiamas, jei ne – tik patikrinama (`/api/vartotojas.php?tyliai=1`), o pasibaigus atidaromas
  prisijungimas.
- Prisijungimo bandymas užskaitomas prieš tikrinant slaptažodį (`login_attempt_allowed()`), kad ribos neapeitų
  daug vienu metu išsiųstų užklausų. IPv6 adresai ribojami pagal /64 bloką (`client_ip()`).
- Ribos per 15 min. (`LOGIN_...`, `_lib/auth.php`): 5 klaidos paskyrai iš vieno tinklo, 60 – iš vieno tinklo visoms
  paskyroms. Kai paskyra iš visų tinklų surenka 20 klaidų, kiekvienam tinklui lieka 2 bandymai, o savininkas gauna
  laišką (`_lib/login_alert.php`, ne daugiau kaip vieną per dieną). 100 klaidų – kraštutinė paskyros riba. Naujas
  slaptažodis per nuorodą laiške visas paskyros ribas nuima.
- Slaptažodžiui pakeisti ir paskyrai ištrinti mokinys įrašo dabartinį slaptažodį (`require_own_password()`), spėjimai
  ribojami kaip prisijungiant. Pakeitus slaptažodį kiti įrenginiai atjungiami.
- Dažniausi slaptažodžiai atmetami (`weak_password()`, `_lib/validate.php`).
- Atšaukus ar atmetus organizaciją arba mokyklą, ji mokinių nebemato. Mokyklos patvirtinti mokytojai irgi, nebent
  juos patvirtino ir komanda (`teacher_approved()`).
- Visi, kas registruojasi, patvirtina el. paštą vienkartine nuoroda iš laiško (`/el-pastas`, migracija 021,
  `_lib/email_verification.php`), kuri galioja 24 val. Prisijungus su nebegaliojančia nuoroda išsiunčiama nauja.
- Kol mokytojas, mokykla ar organizacija el. pašto nepatvirtino, prašymo nerodome nei komandai, nei mokyklai, ir
  patvirtinti jo negalima. Pati paskyra matoma administratoriaus vartotojų sąraše.
- Kol naujas mokinys el. pašto nepatvirtino, paskyra neveikia: `/api/mokinys/` atsako 403 `signup.needsEmail`
  (`require_verified_student()`). Iki `STUDENT_VERIFY_FROM` užsiregistravusių mokinių tik paprašome.
  Patvirtinti reikia prisijungus, kad svetimo pašto savininkas netyčia nepatvirtintų ne savo paskyros.

## Mokiniai ir tėvų sutikimas (`_lib/student.php`)

- Mokinys nurodo mokyklą, klasę (5–12) ir gimimo metus. Tais metais, kai sueina 14, dar klausiama, ar gimtadienis
  jau buvo.
- Nuo 14 m. sutinka pats. Jaunesnio tėvai gauna laišką ir puslapyje `/tevu-sutikimas` sutinka arba nesutinka
  (tada paskyra ištrinama).
- `consent_state()`: `pending` – laukiama tėvų, `needsClass` – jaunesnis nei 14 m. dar ne patvirtinto mokytojo
  klasėje, `ok` – gali užsirašyti į veiklas.
- Mokinys pats ištrina paskyrą (`/api/mokinys/trinti-paskyra.php`), kartu dingsta ir valandos. Jei jam nėra 14 m.,
  sutikimą davę tėvai gauna laišką (`consenting_parent_email()`). Sutikimo dar nedavusiems nepranešame.
- Mokytojas mato tėvų el. paštą ir gali sutikimą panaikinti (`revokeConsent`, `/api/mokytojas/mokinys.php`).

## Laiškai

- Veiksmas tik įrašo laišką į eilę: `queue_mail()` (`_lib/mail_queue.php`), o jis išsiunčiamas, kai atsakymas jau
  grąžintas naršyklei. Tekstai lt ir en – `_lib/mail_templates.php`. `dedupe_key` neleidžia to paties laiško
  išsiųsti du kartus.
- Perkėlus (kita data, laikas ar vieta), atšaukus ar atkūrus veiklą, laišką gauna visi užsirašę mokiniai. Šie
  laiškai ir patvirtinimai – `_lib/mail_events.php`, priminimai – `_lib/mail_reminders.php`, įspėjimai prieš vasaros
  atostogas – `_lib/lagging_reminders.php` (tik skaičiai, be mokinių vardų).
- „Pranešk man“ (`/veiklos`, migracija 024, `_lib/activity_subscriptions.php`, `/api/pranesimai.php`): paskyros
  nereikia, jaunesni nei 14 m. įrašo tėvų el. paštą. Laiškai prasideda tik patvirtinus nuorodą (`/pranesimai`). Cron
  nuo 16 val. vieną kartą per dieną praneša apie viešai matomas veiklas be `announced_at`. Kiekvienas laiškas turi
  atsisakymo nuorodą, ji ištrina adresą.
- Atmetimo, tėvų sutikimo, slaptažodžio ir mokytojo kvietimo laiškai siunčiami tiesiai (`send_mail()`, `_lib/mail.php`, Hostinger SMTP).
- Cron kas valandą paleidžia `public/api/cron/laiskai.php` (tik komandinė eilutė): priminimai, nepavykę laiškai ir
  duomenų trynimas.

## Mokslo metai

Į normą skaičiuojamos tik einamųjų mokslo metų valandos (`_lib/school_year.php`, `school_year_start` ir
`school_year_end` faile `config.php`). Datas komanda tikrina kasmet.

## Saugojimo terminai (`_lib/retention.php`)

- Mokinio paskyra be prisijungimo 12 mėn. ištrinama, prieš 30 d. – įspėjimas. Be tėvų sutikimo – po 14 d. nuo
  paskutinio laiško. Klausimai – po 12 mėn., laiškų eilė – po 30 d. „Pranešk man“
  adresas – po 12 mėn., nepatvirtintas – po 48 val.
- Mokytojų, mokyklų ir organizacijų paskyrų automatiškai netriname: kartu dingtų mokinių valandos.
- Terminai pažadėti privatumo politikoje, todėl keičiami abiejose vietose. Duomenų valdytojas – suaugęs komandos
  mentorius, nes komanda (MMB) nėra juridinis asmuo.

## Klaidos ir įkėlimas

- `log_error()` (`_lib/errors.php`) įrašo failą ir kodą į `error_events`, jas rodo `/admin` „Būsena“.
- Įkelia `scripts/ikelti.sh` (rsync per SSH): siunčiami tik pakeisti failai, o pašalinti iš saugyklos ištrinami ir
  serveryje, bet tik `dist/` aplankuose. Aukščiausio lygio failą (pvz., `senas.html`) ištrink ranka.
- GitHub Secrets: `HOSTINGER_SSH_HOST`, `_PORT`, `_USER`, `_KEY` (privatus raktas; viešas – hPanel, SSH prieiga).
- Patikrinti neįkeliant: Actions, „Įkėlimas į Hostinger“, „Run workflow“, pažymėk bandymą.
- Klaida „Host key verification failed“ – pasikeitė serverio raktas. Pasitikrink, ar tikrai keitėsi serveris (hPanel),
  ištrink eilutę iš `scripts/hostinger_known_hosts` ir paleisk bandymą: jis parodys naują raktą.
