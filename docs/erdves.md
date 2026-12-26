# Puslapiai ir erdvės

Uždaros erdvės puslapis pažymimas `<body data-area="...">`, meniu ir prieiga aprašyti `AREAS` faile
`src/js/layout.js` (`guardArea`). Prisijungęs vartotojas patenka į savo erdvę, o administratorius gali atidaryti
visas. Tai tik sąsaja: tikrąją apsaugą daro PHP.

## Vieši puslapiai

- `/` – viršuje 3D Vilnius (žr. [zemelapis.md](zemelapis.md)). Kairėje slinkimo juosta su lapeliais
  (`scroll-progress.js`, nuo 1280 px). Šalia „Rasti veiklą rajone“ – „Prisijungti“, matomas tik svečiui
  (`home.js`).
  Prisijungęs vartotojas, atidaręs voluntis.lt, iškart nukreipiamas į savo skydelį (`homeRedirect`, `auth.js`).
  Atėjus per nuorodą pačioje svetainėje (pagal `document.referrer`) nenukreipiama.
- `/veiklos` – tik paskelbtos, neatšauktos, neprasidėjusios ir patvirtintų organizacijų veiklos iš `/api/veiklos.php`.
  Kol jų nėra, rodoma „Kol kas veiklų nėra“. `?category=animals` pažymi sritį.
  Veiklų, savanorių, vartotojų ir mokyklų paieška tinka ir be lietuviškų raidžių („sunys“ randa „šunys“):
  `searchText()`, `src/js/searchText.js`.
  Mygtukas „Išsaugotos“ rodo tik žyme pažymėtas veiklas; jos saugomos tik šioje naršyklėje (`voluntis-saved`)
  ir išvalomos paspaudus „Atsijungti“ (pasibaigus neveiklumo terminui – lieka).
  Svečias, paspaudęs „Užsirašyti“, po registracijos, prisijungimo ar el. pašto patvirtinimo grįžta prie tos pačios
  veiklos (`studentActivityPath()`, `auth.js`; laiško nuorodoje – `&veikla=5`).
  „Dalintis“ (`src/js/share.js`, taip pat mokinio veiklose ir žemėlapyje) siunčia nuorodą `/veiklos?veikla=5`:
  ji atidaro veiklos langą, o jei veiklos nebėra – tai parašo.
- `/mokiniams`, `/mokykloms`, `/mokytojams` (instrukcija trimis etapais), `/organizacijoms`. Mokytojų ir
  organizacijų viršuje – pavyzdžiai su animacija: `src/js/heroDemos.js`, duomenys `src/data/heroDemos.js`.
- `/privatumas`, `/registracija`, `/prisijungti`, `/slaptazodis`, `/tevu-sutikimas`, `/el-pastas`, `/pranesimai`, `404.html`.
- Švarius adresus (`/veiklos` vietoj `/veiklos.html`) ir HTTPS tvarko `public/.htaccess`. Paieškai ir
  pasidalijimui – `public/robots.txt`, `public/sitemap.xml`, `public/og.jpg`.
- Meniu visur – šoninis skydelis po mygtuku „Meniu“, jo apačioje kalba (`src/js/settings.js`). Erdvių punktai
  kompiuteryje matomi ir viršuje (`.h-area-links`). Paskutinis kiekvienos erdvės meniu punktas –
  „Pagrindinis puslapis“ (tik skydelyje).
- Virš kalbos – „Parsisiųsti Voluntis“ (`src/js/installApp.js`): naršyklė įdiegia svetainę, ir
  darbalaukyje atsiranda ikona (`public/manifest.webmanifest`, `public/ikonos/`). Telefonuose
  ir atidarius iš ikonos mygtuko nėra.
- Apačia – `src/data/footer.js`: tik tikri duomenys, be tarpinių tekstų.
- Visi `<select>` automatiškai pakeičiami mūsų sąrašu (`src/js/select.js`). Animacijos – `src/js/motion.js`.

## Mokinys (`/mokinys`)

- Meniu tik trys erdvės punktai: veiklos, žemėlapis, profilis su valandomis (ir bendras „Pagrindinis puslapis“).
- Užsirašo ir atsisako per `/api/mokinys/registracija.php` (tikrinamos laisvos vietos ir sutikimas), savo veiklas
  mato iš `/api/mokinys/veiklos.php`. Atsisakyti gali ir be sutikimo ar klasės, kad vieta neliktų užimta.
- Valandų norma – jo klasės, kurią nustato mokytojas (`requiredHoursFor` faile `src/js/studentSignup.js`).
  Kol mokinys ne klasėje – numatyta iš `src/data/sampleStudent.js`.
- Prie klasės jungiasi kodu arba QR (`/mokinys?kodas=...`). Kodas tik nusiunčia prašymą, jį priima mokytojas.
  Kodas išlieka ir registruojantis. Skiltyje „Mano klasė“ – mokyklos veiklos ir skelbimai.
- Skiltis „Paskyra“ (`src/js/studentAccount.js`): mokinys pats pakeičia mokyklą, klasę (5–12) ir slaptažodį arba
  ištrina paskyrą. Mokyklos ir klasės pakeitimas mokytojo klasės nekeičia: į kitą patenkama tik su kodu.

## Organizacija (`/organizacija`)

- Skydelis, „Nauja veikla“ (3 žingsniai su bilieto peržiūra, `?id=5` – redagavimas), „Patvirtinti valandas“,
  „Savanoriai“. API – `public/api/organizacija/`, lentelės `activities` ir `activity_registrations`.
- Kurti veiklas gali ir nepatvirtinta organizacija, bet viešai jos rodomos ir valandas tvirtinti galima tik tada,
  kai organizaciją patvirtina administratorius.
- „Patvirtinti valandas“ rodo tik paskutinių 12 mėn. veiklas (`VOLUNTEER_KEEP_MONTHS`), senesnių valandų tvirtinti ar
  keisti nebegalima: taip ilgai organizacija mato mokinių vardus pagal privatumo politiką.
- Vienos veiklos puslapis `/organizacija/veikla?id=5` (`organizationActivity.js`, `/api/organizacija/dalyviai.php`),
  atidaromas iš skydelio: informacija, užsirašę mokiniai (vardas, pavardė, klasė) ir valandų patvirtinimas nuo veiklos
  dienos. Mokinių nerodo nepatvirtintai organizacijai, atšauktos veiklos ir praėjus 12 mėn. Dalyvių eilutės ir
  taisyklių langas bendri su „Patvirtinti valandas“ (`orgPeople.js`).
- Prieš pirmą patvirtinimą organizacija sutinka su tvirtinimo taisyklėmis (`organizations.rules_accepted_at`, migracija
  023); be sutikimo serveris atsako 409 `rulesRequired`. Atmesti ir atšaukti galima ir be jo. Kiekvienas sprendimas
  įrašomas į `hours_history`, todėl istorija lieka ir atšaukus. Kol migracija nepaleista, sutikimo neprašoma ir istorijos
  nėra, bet priminimas, taisyklės ir „Patvirtino…“ eilutė rodomi.
- Savanorių sąrašas atsisiunčiamas Excel failu (tik tai, kas matoma sąraše po paieškos ir filtro).
- „Savanoriai“ sąmoningai siaura (BDAR): tik platformos duomenys už 12 mėn., be kontaktų, laisvų pastabų ir savų
  laukų. Kitaip organizacija taptų duomenų valdytoja ir reikėtų duomenų tvarkymo sutarčių.

## Mokytojas (`/mokytojas`)

- „Klasės“, „Mokyklos veiklos“, „Kaip tai veikia“. API – `public/api/mokytojas/`.
- Klasėmis naudojasi tik patvirtintas mokytojas (`teacher_approved()`): jį patvirtina mokykla arba komanda
  `/admin`. Nepatvirtinto mokytojo klasės kodas mokiniui „nerandamas“.
- Klasė: 6 simbolių kodas, QR (`src/js/qr.js`, be paketo), prašymai, mokinių šalinimas, skelbimai, tėvų sutikimo
  būsena, valandos (organizacijų ir mokyklos veiklų kartu), eksportas į Excel arba Word (`xlsx.js`, `docx.js`).
- Eksporto faile dvi dalys: mokinių suvestinė ir „Veiklos el. dienynui“ (`diaryEntries()` faile `progress.js`):
  viena eilutė – viena veikla su organizatoriumi, data, valandomis ir mokiniais, nes taip valandas veda TAMO
  („+Naujas įvertinimas“). Failo importo TAMO instrukcijose nėra, todėl mokytojas įrašus suveda pats.
- Mokyklos veiklas mokytojas kuria savo klasėms ir pats tvirtina jų valandas nuo veiklos pradžios.

## Mokykla (`/mokykla`)

- Naudoja tuos pačius skriptus ir API kaip mokytojo erdvė (`teacher.js`, `teacherActivities.js`), prieigą tikrina
  `require_class_owner()`. Mokyklą patvirtina komanda `/admin`.
- Klases kuria tik mokytojai: mokyklai serveris grąžina 403 `classes.teacherOnly`. Klasės savininkas –
  `classes.teacher_id` (senesnėse klasėse tai gali būti ir mokyklos paskyra).
- Mokykla gali ištrinti savo ir patvirtintų savo mokytojų klases (`/api/mokykla/klase-trinti.php`). Mokiniai lieka
  su paskyromis ir valandomis.
- Mokyklos veiklos lange (mokyklai ir jos patvirtintam mokytojui) – jungiklis „Tik mūsų mokyklos mokiniams“ (`school_wide`, migracija 022). Įjungus veiklą mato
  visi mokyklos ir jos patvirtintų mokytojų klasių mokiniai, išjungus – tik pažymėtos klasės. Kas ką mato, sprendžia
  serveris: `student_sees_activity_sql()` faile `_lib/school_activities.php`.
  Kol migracija nepaleista, veikla įrašoma visoms tuo metu esančioms mokyklos klasėms (vėliau sukurtos jos nemato).
- „Jūsų mokytojai“ (`schoolTeachers.js`): mokytojai, įrašę tokį patį mokyklos pavadinimą. Mokykla juos patvirtina
  arba atmeta. Kiek jų laukia, rodo kortelė „Šiuo metu“ viršuje (mokytojui ten – valandų prašymai). Patvirtintų mokytojų klases mato tik peržiūrai: mokinio vardas, klasė, patvirtintų valandų suma.
- „Pakviesti mokytoją“ (`/api/mokykla/pakviesti.php`, tik patvirtinta mokykla): laiškas su nuoroda
  `/registracija?role=teacher&school=...`, kuri iš anksto įrašo mokyklos pavadinimą. Mokytoją vis tiek reikia
  patvirtinti. Pakviestųjų sąrašo nesaugome. Ribos per parą: 50 laiškų mokyklai ir 2 tam pačiam adresui.
  `/mokykloms` puslapyje – tik pavyzdinis sąrašas ir nuoroda į šią formą.
- „Analitika“ (`schoolAnalytics.js`): tik skaičiai, be mokinių vardų. Ribos – `CLASS_STATUS_LIMITS`
  faile `src/js/progress.js`.

## Administratorius (`/admin`)

- Organizacijų, mokyklų ir mokytojų patvirtinimas, vartotojai, klausimai, „Būsena“ (cron, laiškų eilė, serverio
  klaidos, trūkstamos migracijos). API – `public/api/admin/`, kiekvienas failas `require_role('admin')`.
- Admin paskyra kuriama rankomis: `database/admin-paskyra.sql`. Kitą administratorių ištrinti gali tik
  vyriausiasis (`super_admin_email` faile `config.php`).
