# Voluntis

Voluntis yra socialinės-pilietinės veiklos platforma Vilniaus (vėliau ir Kauno) mokykloms.
Mokiniai (5–12 klasės) randa savanorystės veiklas, patikrintos organizacijos jas įkelia ir po veiklos
patvirtina valandas, o mokytojai mato visos klasės valandas vienoje vietoje ir perkelia jas į el. dienyną.

Komanda: 2–3 gimnazistai (IB). Dirbame po pamokų, todėl paprastumas svarbiau už „tobulą“ architektūrą.
Rašyk taip, kad kodą suprastų pradedantysis: aiškūs pavadinimai, trumpos funkcijos, komentarai ten,
kur logika nėra akivaizdi. Kai baigi užduotį, trumpai lietuviškai paaiškink, ką pakeitei ir kodėl.

## Kaip dirbame: po vieną žingsnį

- Svetainę kuriame palaipsniui. Pirmas žingsnis – pagrindinis puslapis. Kitus žingsnius pasako komanda.
- Daryk tik tai, ko prašoma dabartinėje užduotyje. Nekurk kitų puslapių ar funkcijų „iš anksto“,
  net jei jos yra plane žemiau.
- Baigęs žingsnį sustok, parodyk, kas padaryta, ir palauk kito nurodymo.
- Jei pastebi, ką dar reikėtų padaryti, pasiūlyk sąrašu pabaigoje, bet nedaryk.

## Dabartinė būsena

- Saugykloje yra statinė Vite svetainė (HTML, CSS, JavaScript) su pavyzdiniais duomenimis:
  pradžia, veiklos su filtrais, mokiniams (`/mokiniams`: kaip tai veikia, sritys, tėvams, DUK), mokykloms, mokytojams (`/mokytojams`: instrukcija 11 žingsnių trimis etapais (Pradžia, Mokiniai, Valandos), kortelės su SVG ikonomis kaip „Mokiniams“, viršuje „Sukurti klasę“ ir dešinėje pavyzdinis mokinių valandų sąrašas su animacija), organizacijoms (viršuje dešinėje – veiklos bilietas su antspaudu „Valandos patvirtintos“; abu pavyzdžiai – `src/js/heroDemos.js`, duomenys `src/data/heroDemos.js`), privatumas. LT/EN vertimai
  `src/js/i18n.js` ir `src/js/messages/` (kiekvieno puslapio tekstai atskirame faile).
- Duomenų bazė veikia Hostinger. Yra registracija (`/registracija`, `public/api/registracija.php`) bandomajame
  režime: duomenys patikrinami, bet atšaukiami (rollback). Režimas – `test_mode` faile `config.php` (numatyta `true`).
  Prisijungimas veikia: `/prisijungti` (`public/api/prisijungti.php`, sesija), atsijungimas viršuje,
  slaptažodžio atkūrimas laišku `/slaptazodis`. Serverio teisių tikrinimas – `public/api/_lib/auth.php`
  (`require_login()`, `require_role()`). Laiškai siunčiami per Hostinger SMTP
  (`public/api/_lib/mail.php`; `mail_from` ir `smtp_password` faile `config.php`).
- Automatiniai laiškai (migracija `017_laiskai.sql`: lentelė `email_queue`, `users.lang`): veiksmas tik įrašo laišką
  į eilę (`queue_mail()` faile `_lib/mail_queue.php`, tekstai lt/en – `_lib/mail_templates.php`), o jis išsiunčiamas,
  kai atsakymas jau grąžintas naršyklei. Patvirtinimai: pasisveikinimas po registracijos, organizacija/mokykla/mokytojas
  patvirtinti, mokinys užsirašė į veiklą, veikla atšaukta, valandos patvirtintos ar atmestos (`_lib/mail_events.php`).
  Priminimai (`_lib/mail_reminders.php`): mokiniui – parą prieš veiklą, organizacijai ir mokytojui – kitą dieną po
  veiklos, jei liko nepatvirtintų valandų; mokytojui ir patvirtintai mokyklai – 2 mėn. prieš vasaros atostogas (`config.php`
  `school_year_end`, pvz. `'06-19'`) vienas laiškas per metus, kurios klasės ir kiek mokinių dar neįvykdė normos
  (`_lib/lagging_reminders.php`, tik skaičiai, be vardų).
  Valandų norma skaičiuojama tik už einamuosius mokslo metus (`_lib/school_year.php`, `config.php`
  `school_year_start`, numatyta `'09-01'`): mokytojo, mokyklos ir mokinio suvestinėse senesnės patvirtintos valandos neįskaitomos. Juos ir nepavykusius laiškus kas valandą siunčia cron
  `public/api/cron/laiskai.php` (tik komandinė eilutė; Hostinger: hPanel -> Cron darbai). Tas pats laiškas
  (`dedupe_key`) siunčiamas tik kartą, eilė išvaloma po 30 d.
- Privatumo politika `/privatumas` (tekstai `src/js/messages/privacy.js`). Duomenų valdytojas – komandos mentorius
  (komanda veikia kaip MMB, ne juridinis asmuo; vėliau – MB). Saugojimo terminus vykdo `public/api/_lib/retention.php`
  per tą patį cron (migracija `018_saugojimas.sql`: `users.last_login_at`, `deletion_warned_at`): mokinio paskyra be
  prisijungimo 12 mėn. ištrinama (įspėjimas prieš 30 d.), klausimai – po 12 mėn. Pakeitus terminą ar pridėjus
  naują duomenį ar išorinę paslaugą, pakeisk ir politikos tekstą.
- Talpinimas: **Hostinger** (domenas voluntis.lt). Kiekvienas sujungimas į `main` paleidžia
  `.github/workflows/deploy-hostinger.yml`: jis sukuria `dist/` ir įkelia per FTP į `public_html`.
  `public/.htaccess` tvarko švarius adresus (`/veiklos` vietoj `/veiklos.html`) ir HTTPS, neegzistuojantis adresas
  rodo `404.html`. Pasidalijimo paveikslėlis – `public/og.jpg` (og: žymos viešų puslapių `<head>`), `public/robots.txt`
  ir `public/sitemap.xml` – paieškos sistemoms. Apačios stulpeliai – `src/data/footer.js` (tik tikri duomenys, be tarpinių tekstų).
- Mokinio erdvė (`mokinys/`): `/mokinys` (profilis su valandomis), `/mokinys/veiklos`, `/mokinys/zemelapis`.
  Meniu ten tik šie trys punktai. Puslapiai pažymėti `<body data-area="student">`, turinį mato tik
  prisijungęs mokinys (`guardArea` faile `src/js/layout.js`). Profilyje – tikros mokinio veiklos ir valandos
  (`/api/mokinys/veiklos.php`), privalomas valandų skaičius – klasės norma, kurią nustato mokytojas
  (`requiredHoursFor` faile `src/js/studentSignup.js`); kol mokinys ne klasėje – numatyta (`src/data/sampleStudent.js`).
- Mokinių registracija (migracijos `008_mokiniai.sql` ir `009_gimimo_metai.sql`, lentelė `students`): mokinys
  nurodo mokyklą, klasę (5–12) ir gimimo metus; svetainė pati apskaičiuoja, ar jam jau 14 m. (tais metais, kai
  sueina 14, dar klausiama, ar gimtadienis jau buvo). Nuo 14 m. sutikimą duoda pats, jaunesnio tėvai gauna laišką ir puslapyje `/tevu-sutikimas`
  paspaudžia „Sutinku“ (arba „Nesutinku“ – paskyra ištrinama). Kol sutikimo nėra, mokinys gali prisijungti,
  bet į veiklas užsirašyti negali; po 14 d. (nuo paskutinio laiško) tokia paskyra ištrinama. Jaunesnis nei 14 m. užsirašyti
  gali tik būdamas ir patvirtinto mokytojo klasėje (`consent_state()`: `pending` / `needsClass` / `ok`); mokytojas mato
  tėvų el. paštą ir gali sutikimą panaikinti (`revokeConsent` faile `/api/mokytojas/mokinys.php`). Logika – `public/api/_lib/student.php`.
  Veiklų puslapyje mokinys užsirašo ar atsisako (`/api/mokinys/registracija.php`, tikrinamos laisvos vietos),
  užsirašę patenka į `activity_registrations` ir organizacija juos mato.
- Organizacijos erdvė (`organizacija/`): `/organizacija` (skydelis: skaičiai, kur laukia valandų patvirtinimas,
  veiklų sąrašas), `/organizacija/nauja-veikla` (forma iš 3 žingsnių su gyva bilieto peržiūra; `?id=5` – redagavimas)
  ir `/organizacija/valandos` (įvykusios veiklos su dalyviais: „Patvirtinti“, „Atmesti“, „Patvirtinti visus“).
  ir `/organizacija/savanoriai` (savanorių CRM: mokiniai, dalyvavę organizacijos veiklose per paskutinius 12 mėn.,
  su paieška, filtrais ir CSV; API `organizacija/savanoriai.php`). CRM sąmoningai siaura (BDAR): tik platformos duomenys
  (vardas, klasė, dalyvavimas, valandos), be kontaktų, laisvų pastabų ir organizacijos sukurtų laukų – kitaip
  organizacija taptų duomenų valdytoja ir reikėtų duomenų tvarkymo sutarčių.
  Meniu ten „Skydelis“, „Nauja veikla“, „Patvirtinti valandas“ ir „Savanoriai“. Puslapiai pažymėti `<body data-area="organization">`,
  turinį mato tik prisijungusi organizacija, ji čia patenka iškart po prisijungimo. Veiklos saugomos duomenų bazėje
  (migracija `006_veiklos.sql`), registracijos ir patvirtintos valandos – lentelėje `activity_registrations`
  (migracija `007_valandos.sql`); API – `public/api/organizacija/`.
- Veiklų puslapis (`/veiklos`, `/mokinys/veiklos`) ir pagrindinio puslapio žemėlapis veiklas ima iš
  `/api/veiklos.php`: tik paskelbtas, neatšauktas, dar neįvykusias ir tik patvirtintų organizacijų.
  Kol veiklų nėra, rodoma „Kol kas veiklų nėra“.
- Mokytojo erdvė (`mokytojas/`): `/mokytojas` (kelios klasės su kodais, mokinių valandos, mokyklos veiklų
  valandų tvirtinimas, CSV eksportas, naujos klasės ir mokyklos veiklos kūrimas) ir `/mokytojas/veiklos`
  (mokytojo sukurtos mokyklos veiklos, migracija `011_mokyklos_veiklos.sql`, API `public/api/mokytojas/mokyklos-*.php`)
  ir `/mokytojas/apie` (aprašymas: kas yra Voluntis, ką daro mokiniai ir mokytojas).
  Meniu ten „Klasės“, „Mokyklos veiklos“ ir „Kaip tai veikia“. Puslapis pažymėtas `<body data-area="teacher">`, turinį mato tik prisijungęs mokytojas,
  jis čia patenka iškart po prisijungimo. Klasės saugomos duomenų bazėje (migracija `010_klases.sql`, lentelė `classes`,
  `students.class_id`): mokytojas kuria klasę, serveris sugeneruoja 6 simbolių kodą, „Rodyti QR kodą“ parodo QR
  (nuoroda `/mokinys?kodas=...`, generatorius `src/js/qr.js` be paketų). Mokinys prisijungia `/mokinys` lange
  „Prisijungti prie klasės“ (`/api/mokinys/klase.php`, 10 neteisingų kodų per 15 min. – palaukti). Su migracija
  `012_klases_prasymai.sql` kodas tik nusiunčia prašymą (`students.requested_class_id`): mokytojas skiltyje „Prašymai“
  jį priima arba atmeta, o mokinių lentelėje gali mokinį pašalinti iš klasės (`/api/mokytojas/mokinys.php`). Mokytojas mato
  savo klasių mokinius su klase, gimimo metais ir tėvų sutikimo būsena (`/api/mokytojas/klases.php`, `klase.php`).
  Klasėmis naudotis (kurti, matyti mokinius, rašyti skelbimus) gali tik patvirtintas mokytojas: jį patvirtina
  mokykla („Jūsų mokytojai“) arba komanda `/admin` skiltyje „Mokytojai“ (`teacher_approved()` faile `_lib/auth.php`,
  migracija `016_saugumas.sql`, `teachers.approved_at`). Nepatvirtinto mokytojo klasės kodas mokiniui „nerandamas“.
  Pavyzdinių klasių nebėra: kol migracija 010 nepaleista, rodomos tik naršyklėje sukurtos klasės arba „Dar neturite klasių“. Mokyklos veiklos (migracija 011):
  mokytojas jas kuria savo klasėms, tų klasių mokiniai užsirašo `/mokinys` skiltyje „Mano klasė“
  (`/api/mokinys/mokyklos-registracija.php`, reikia sutikimo), o nuo veiklos dienos mokytojas skiltyje
  „Laukia patvirtinimo“ patvirtina arba atmeta valandas (`/api/mokytojas/mokyklos-valanda.php`). Valandų suvestinė
  ir CSV rodo organizacijų ir mokyklos veiklų valandas kartu. Klasių skelbimai saugomi duomenų bazėje (migracija `014_klasiu_skelbimai.sql`, `/api/mokytojas/skelbimai.php`,
  mokinys mato savo klasės – `/api/mokinys/skelbimai.php`); pavyzdinėms klasėms – tik naršyklėje.
- Mokyklos erdvė (`mokykla/`): `/mokykla` (klasės) ir `/mokykla/veiklos` (mokyklos veiklos). Meniu ten „Klasės“ ir
  „Mokyklos veiklos“, puslapiai pažymėti `<body data-area="school">`, juos mato tik prisijungusi mokykla (rolė `school`),
  ji čia patenka iškart po prisijungimo. Puslapiai naudoja tuos pačius skriptus ir API kaip mokytojo erdvė
  (`teacher.js`, `teacherActivities.js`, `public/api/mokytojas/`). Naujas klases kuria TIK mokytojai: mokykla mygtuko
  „Nauja klasė“ neturi, serveris jai grąžina 403 `classes.teacherOnly`. Mokykla gali ištrinti savo ir patvirtintų savo mokytojų klases (`/api/mokykla/klase-trinti.php`,
  `src/js/classDelete.js`; mokiniai lieka su paskyromis ir valandomis, tik be klasės). Anksčiau sukurtose savo klasėse mokykla priima mokinius,
  kuria veiklas, kurias mato tik jos klasių mokiniai, ir tvirtina jų valandas. Klasės savininkas – `classes.teacher_id`
  (mokytojo arba mokyklos paskyra). Kurti ir keisti gali tik komandos patvirtinta mokykla (`require_class_owner()`
  faile `_lib/auth.php`), kol nepatvirtinta – rodomas pranešimas. Mokinys savo klasėje mato mokyklos pavadinimą.
  Skiltyje „Jūsų mokytojai“ (`src/js/schoolTeachers.js`, migracija `015_mokytoju_mokyklos.sql`) mokykla mato mokytojus,
  registruodamiesi įrašiusius tokį patį mokyklos pavadinimą, ir juos patvirtina arba atmeta (`teachers.school_id`,
  `school_status`; API `public/api/mokykla/`). Skilties „Klasės“ viršuje – visos mokyklos ir patvirtintų mokytojų klasės
  kortelėmis su filtrais (grupė, būsena) kaip puslapyje „Mokykloms“ (`src/js/schoolClasses.js`, duomenys iš
  `/api/mokykla/analitika.php`); paspaudus mokytojo klasę atsiveria jos lentelė skiltyje „Jūsų mokytojai“. Tik patvirtintų mokytojų klases ji mato, ir tik peržiūrai: mokinio vardas,
  klasė ir patvirtintų valandų suma (be gimimo metų, sutikimo ir klasės kodo). Mokytojas savo erdvėje mato, kad mokykla mato jo klases.
  `/mokykla/analitika` (meniu „Analitika“, `src/js/schoolAnalytics.js`, API `/api/mokykla/analitika.php`): visų mokyklos
  ir patvirtintų mokytojų klasių suvestinė – kiek mokinių įvykdė normą, renka, neturi valandų, patvirtintų valandų suma
  ir vidurkis. Tik skaičiai, be mokinių vardų. Klasės būsenos ribos – `CLASS_STATUS_LIMITS` faile `src/js/progress.js`.
- Administratoriaus erdvė (`admin/`): `/admin` (organizacijų ir mokyklų patvirtinimas, vartotojai su paieška,
  klausimai, nuorodos į visas erdves) ir skiltis „Būsena“ (`/admin#busena`, `/api/admin/busena.php`, migracija
  `019_busena.sql`): ar veikia cron (kiekvienas paleidimas įrašomas į `cron_runs`), laiškų eilė (laukia, kartojami,
  nepavykę, išsiųsta per parą, ar nustatytas SMTP), serverio klaidos per 7 d. (`error_events`) ir sistema (bandomasis
  režimas, PHP, trūkstamos migracijos). Serverio klaidas rašyk per `log_error()` (`_lib/errors.php`, įkeliamas per
  `config.php`), ne `error_log()`: tik failas ir klaidos kodas, be asmens duomenų (el. paštas užmaskuojamas). Puslapis pažymėtas
  `<body data-area="admin">`, jį mato tik rolė `admin`; administratorius gali atidaryti ir visas kitas erdves.
  Duomenys tikri, iš `public/api/admin/` (kiekvienas failas `require_role('admin')`). Admin paskyra kuriama
  rankomis (`database/admin-paskyra.sql`). Pridėjus migraciją, įrašyk ją į `EXPECTED_MIGRATIONS` faile `src/js/admin.js`.
- Viršus (`src/js/layout.js`): visuose puslapiuose meniu – šoninis skydelis po mygtuku „Meniu“ dešinėje
  (viešuose: „Veiklos“, „Mokiniams“, „Mokykloms“, „Mokytojams“, „Organizacijoms“), į pradžią veda logotipas. Skydelio apačioje –
  „Nustatymai“: kalba (LT/EN) (`src/js/settings.js`). Patarimų debesėlių nebėra (pašalinti, per daug trukdė); krumpliaračio mygtuko viršuje nėra.
  Svetainė turi tik tamsią temą (`src/styles/settings.css`). Pagrindiniame puslapyje ir puslapyje „Mokytojams“ kairėje – slinkimo juosta su lapeliais (`src/js/scroll-progress.js`, matoma nuo 1280 px). Erdvėse (mokinio, mokytojo...) erdvės punktai
  kompiuteryje dar matomi ir viršuje (`.h-area-links`).
- Pagrindinio puslapio viršuje – 3D Vilniaus maketas (`src/js/city3d.js`, WebGL 2, be paketų). Duomenys iš OpenStreetMap
  `public/zemelapis/vilnius-3d.json` (pastatai, miškai, upės, ribos). Kamerą (atstumą) keisti `CAMERA_DISTANCE`.
  Mokinio žemėlapis `/mokinys/zemelapis` – interaktyvus 3D Vilnius (MapLibre GL, npm `maplibre-gl`; `src/js/cityMap.js`,
  puslapis `src/js/studentMap.js`), be išorinių žemėlapių serverių. Detalus stilius (`src/js/detailedMapStyle.js`: pastatai
  su aukščiais, gatvių pavadinimai, parkai) naudoja plyteles `/zemelapis/plyteles/{z}/{x}/{y}.pbf` ir šriftus
  `public/zemelapis/fonts/`. Kol kas rodome tik Vilniaus miestą (ne rajoną): plytelėse yra ir rajonas, todėl viskas už
  miesto ribos (`public/zemelapis/vilniaus-ribos.json`, kuria `scripts/miesto-ribos.mjs`) uždengiama, o virš uždangos nupiešiamos sugeneruotos supaprastintos apylinkės (miškai, laukai, keliai be pavadinimų, be upių; `src/js/mapSurroundings.js`), o žemėlapis atsidaro
  rodydamas visą miestą (`showWholeCity` faile `src/js/cityMap.js`). Organizacija tašką gali pažymėti tik mieste. Plyteles (OSM, Protomaps ištrauka) sukuria `scripts/zemelapis.sh` GitHub Actions'e prieš
  įkeliant svetainę (talpykla – kartą per mėnesį); Git'e jų nėra. Be plytelių (lokaliai) – paprastesnis stilius iš
  `vilnius-3d.json`. Kiekviena veikla –
  smeigtukas; paspaudus kamera priskrenda ir atsiranda bilietas su „Registruotis“. Vietą organizacija pažymi formoje
  `/organizacija/nauja-veikla` (`src/js/placePicker.js`, stulpeliai `activities.lat/lng`, migracija `013_veiklu_vieta.sql`);
  be taško veikla rodoma rajono viduryje (`DISTRICT_CENTERS` faile `src/js/cityData.js`). Kol tikrų veiklų nėra,
  žemėlapis tuščias ir parašyta „Kol kas veiklų nėra“ (pavyzdinių veiklų mokiniui nerodome). Įrašius adresą, taškas pats padedamas adreso vietoje: `findAddress` faile `placePicker.js` naudoja `src/js/geocode.js`, kuris iš naršyklės kviečia OpenStreetMap paiešką Nominatim (vienintelė išorinė paslauga, įrašyta į CSP `connect-src`; siunčiamas tik veiklos adresas). Iš Hostinger serverio Nominatim nepasiekiama, todėl ne per PHP.
- Nekeisk karkaso (pvz., nepereik į Next.js ar React).

## Duomenų bazė ir prisijungimai (planas): Hostinger MySQL + PHP

Komanda nusprendė viską laikyti Hostinger, ne Supabase. Nepridėk Supabase ar kitų išorinių paslaugų.

- Duomenų bazė: Hostinger MySQL (MariaDB). Lentelių kūrimas ir pakeitimai – SQL failais
  `database/migrations/` (numeruoti: `001_vartotojai.sql`, `002_...`), kad būtų aišku, kas ir kada pakeista.
- Serverio dalis: paprastas PHP (8.x) be karkaso. Failai `public/api/` (Vite juos nukopijuoja į `dist/api/`),
  pvz., `public/api/prisijungti.php`. Kiekvienas failas atsako JSON formatu.
- Svetainė (JavaScript) kreipiasi į `/api/...` su `fetch`. Lokaliai Vite peradresuoja `/api` į `php -S`.
- PHP ir MySQL pradėsime diegti tik tada, kai komanda paprašys konkretaus žingsnio.
- Composer paketams galioja ta pati taisyklė kaip npm: prieš pridėdamas paklausk ir paaiškink, kodėl.

## Komandos

```bash
npm run dev           # paleisti lokaliai: http://localhost:5173
npm test              # testai (Vitest)
npm run lint          # ESLint
npm run format        # Prettier
npm run build         # rezultatas dist/
```

Prieš sakydamas, kad užduotis baigta, paleisk `npm run lint`, `npm run format:check`, `npm test` ir `npm run build`.
GitHub Actions tikrina tą patį kiekvienam pull request.

## Logotipas ir spalvos

- Logotipas – tik žodis **voluntis** mažosiomis raidėmis, storu geometriniu šriftu:
  pirma raidė „v“ žalia, likusios raidės tamsios, virš „i“ – geltonas apskritas taškas (vietoj įprasto taško).
- Spalvos (jau `src/styles/base.css`): žalia `#1f7a4d`, tamsiai žalia `#155c39`, tekstas `#1c2321`,
  fonas `#f7f8f6`, šviesiai žalias fonas `#eaf4ee`. Akcentas geltonas `#F2B705` (ant geltono tik tamsus tekstas).
- Naudok CSS kintamuosius, ne „įkaltas“ spalvas.

## Dizainas

- Mobile-first: dauguma mokinių naudosis telefonu.
- Prieinamumas (WCAG 2.1 AA): kontrastas ≥ 4.5:1, mygtukai ≥ 44 px, tikri `<button>` / `<a>` / `<label>`,
  `alt` tekstai, veikia su klaviatūra. Platformą naudos ir viešasis sektorius, todėl prieinamumas privalomas.
- Jokių emoji sąsajoje. Ikonos – SVG.
- Visi vartotojui matomi tekstai – per `src/js/i18n.js` (lt ir en), ne tiesiai HTML.
- Tekstai paprasti, suprantami 5 klasės mokiniui. Kreipiamės „tu“ į mokinius ir „jūs“ į mokytojus bei organizacijas.

## Vartotojai ir vaidmenys (planas)

- **mokinys**: prisijungia prie klasės su kodu, randa veiklas, registruojasi, mato savo valandas.
- **mokytojas**: kuria klases (6 simbolių kodas ir QR), mato savo klasių mokinių valandas,
  kuria mokyklos veiklas ir pats jas patvirtina, eksportuoja valandas (CSV) į dienyną.
- **organizacija**: įkelia veiklas, mato užsiregistravusius, po veiklos patvirtina arba atmeta valandas.
  Valandas tvirtinti gali TIK administratoriaus patvirtinta organizacija.
- **mokykla** (mokyklos atstovas): registruojasi su mokyklos kodu, komanda ją patvirtina. Ką mato – nuspręsime vėliau.
- **admin** (komanda): patvirtina organizacijas ir mokyklas.

Refleksijų funkcijos NĖRA ir nekuriame. Jei esamame kode ar tekstuose randi refleksijos paminėjimų,
pašalink juos, kai dirbi su tuo puslapiu.

## Terminai

- socialinė-pilietinė veikla (ne „savanorystės valandos“ oficialiuose tekstuose)
- valandos: patvirtintos = patvirtintos organizacijos arba mokytojo
- Privalomas valandų skaičius pagal klasę nustatomas Bendrųjų ugdymo planų 90 ir 101 punktuose.
  TODO: komanda turi patikrinti tikslius skaičius. Kol nepatikrinta, nekoduok jų „įkaltų“: laikyk konfigūracijoje.
- Sąsajos tekstuose sakome **rajonas** (ne „seniūnija“): „Pasirink rajoną“, „Šiame rajone“. Kode pavadinimai lieka (`district`).
- Vilniaus seniūnijos (21): Antakalnis, Fabijoniškės, Grigiškės, Justiniškės, Karoliniškės, Lazdynai,
  Naujamiestis, Naujininkai, Naujoji Vilnia, Paneriai, Pašilaičiai, Pilaitė, Rasos, Senamiestis, Šeškinė,
  Šnipiškės, Verkiai, Vilkpėdė, Viršuliškės, Žirmūnai, Žvėrynas.

## Saugumas ir privatumas (privaloma, kai bus duomenų bazė)

Tvarkysime nepilnamečių duomenis, o prisijungimą rašome patys, todėl šios taisyklės privalomos:

- **Teisės tikrinamos serveryje.** Kiekvienas PHP failas pirmiausia patikrina, kas prisijungęs ir kokia jo rolė
  (bendra funkcija, pvz., `require_role('teacher')`). Kiekviena užklausa filtruojama pagal prisijungusį vartotoją:
  mokinys mato tik savo duomenis, mokytojas – tik savo klasių mokinius, organizacija – tik savo veiklų registracijas.
  Naršyklės kodu nepasitikime: tai, kas paslėpta sąsajoje, vis tiek turi būti uždrausta serveryje.
- **SQL tik per PDO su paruoštomis užklausomis** (`prepare` + parametrai). Niekada nejunk vartotojo įvesties į SQL eilutę.
- **Slaptažodžiai** tik per `password_hash()` ir `password_verify()`. Niekada nesaugok ir nerašyk į logus atviru tekstu.
- **Sesijos:** slapukas `HttpOnly`, `Secure`, `SameSite=Lax`; po prisijungimo `session_regenerate_id(true)`.
  Duomenis keičiantys veiksmai – tik `POST` su CSRF žetonu.
- **Bandymų ribojimas** (registracija, slaptažodžio atkūrimas, klausimai, klasės kodai, tėvų laiškai) – duomenų bazėje
  (`_lib/rate_limit.php`, lentelė `rate_limits`, migracija 016), ne sesijoje: sesiją apeina kiekvienas, ištrynęs slapuką.
- **Antraštės** (`public/.htaccess`): HSTS ir Content-Security-Policy (tik savo serveris). Pridėjus išorinę paslaugą,
  ją reikia įrašyti į CSP, kitaip naršyklė jos neįkels.
- **Prisijungimo bandymų ribojimas** (pvz., 5 nesėkmingi bandymai – palaukti 15 min.), slaptažodžio atkūrimo
  nuorodos vienkartinės ir galioja ribotą laiką.
- **Saugykla vieša, todėl jokių slaptažodžių ar raktų kode.** Duomenų bazės prisijungimai – faile
  `config.php`, kuris laikomas serveryje **už `public_html` ribų** ir niekada nekeliamas į GitHub.
  Lokaliai – `.env.local` / `config.local.php` (įrašyti į `.gitignore`).
- Klaidos vartotojui rodomos bendros („Kažkas nepavyko“), be SQL ar failų kelių.
- Naršyklėje tekstą iš serverio dedame per `textContent`, ne `innerHTML`.
- Renkame minimaliai: vardas, pavardė, klasė, el. paštas. Jokių asmens kodų, adresų ar telefonų.
- Mokinių duomenų nerašome į logus ir neperduodame analitikos ar reklamos paslaugoms.
- Lietuvoje vaikas pats sutikimą dėl duomenų gali duoti tik nuo 14 m. Komanda nusprendė (2026-12-10):
  jaunesnio nei 14 m. mokinio sutikimą duoda tėvai el. laišku (žr. „Mokinių registracija“ aukščiau).
  Saugome tik gimimo metus (ne mėnesį ar dieną). Organizacija mato tik užsirašiusio mokinio vardą ir pavardę.

## Darbo taisyklės

- Niekada nerašyk tiesiai į `main`. Kiekvienai užduočiai nauja šaka, pvz., `pagrindinis-puslapis`.
- Maži pull request'ai: vienas žingsnis – vienas PR.
- Commit žinutės trumpos, aiškios, lietuviškai: „Atnaujintas pagrindinio puslapio viršus“.
- Prieš pridėdamas naują npm paketą, paklausk ir paaiškink, kodėl jo reikia.
- Jei kažkas neaišku apie mokyklų tvarką ar verslo logiką, klausk, o ne spėk.
