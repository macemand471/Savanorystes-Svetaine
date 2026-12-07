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
  pradžia, veiklos su filtrais, mokykloms, mokytojams, organizacijoms, privatumas. LT/EN/RU vertimai
  `src/js/i18n.js` ir `src/js/messages/` (kiekvieno puslapio tekstai atskirame faile, rusiški – `ru.js`).
- Prisijungimų ir duomenų bazės dar nėra.
- Talpinimas: Vercel. Duomenų bazė ir prisijungimai vėliau: Supabase.
- Nekeisk karkaso (pvz., nepereik į Next.js ar React) ir nepridėk Supabase, kol komanda to aiškiai nepaprašo.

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
- Visi vartotojui matomi tekstai – per `src/js/i18n.js` (lt, en ir ru), ne tiesiai HTML.
- Tekstai paprasti, suprantami 5 klasės mokiniui. Kreipiamės „tu“ į mokinius ir „jūs“ į mokytojus bei organizacijas.

## Vartotojai ir vaidmenys (planas)

- **mokinys**: prisijungia prie klasės su kodu, randa veiklas, registruojasi, mato savo valandas.
- **mokytojas**: kuria klases (6 simbolių kodas ir QR), mato savo klasių mokinių valandas,
  kuria mokyklos veiklas ir pats jas patvirtina, eksportuoja valandas (CSV) į dienyną.
- **organizacija**: įkelia veiklas, mato užsiregistravusius, po veiklos patvirtina arba atmeta valandas.
  Valandas tvirtinti gali TIK administratoriaus patvirtinta organizacija.
- **admin** (komanda): patvirtina organizacijas.

Refleksijų funkcijos NĖRA ir nekuriame. Jei esamame kode ar tekstuose randi refleksijos paminėjimų,
pašalink juos, kai dirbi su tuo puslapiu.

## Terminai

- socialinė-pilietinė veikla (ne „savanorystės valandos“ oficialiuose tekstuose)
- valandos: patvirtintos = patvirtintos organizacijos arba mokytojo
- Privalomas valandų skaičius pagal klasę nustatomas Bendrųjų ugdymo planų 90 ir 101 punktuose.
  TODO: komanda turi patikrinti tikslius skaičius. Kol nepatikrinta, nekoduok jų „įkaltų“: laikyk konfigūracijoje.
- Vilniaus seniūnijos (21): Antakalnis, Fabijoniškės, Grigiškės, Justiniškės, Karoliniškės, Lazdynai,
  Naujamiestis, Naujininkai, Naujoji Vilnia, Paneriai, Pašilaičiai, Pilaitė, Rasos, Senamiestis, Šeškinė,
  Šnipiškės, Verkiai, Vilkpėdė, Viršuliškės, Žirmūnai, Žvėrynas.

## Saugumas ir privatumas (privaloma, kai bus Supabase)

Tvarkysime nepilnamečių duomenis, todėl:

- Kiekviena lentelė turi įjungtą RLS ir aiškias politikas.
- Mokinys mato tik savo duomenis. Mokytojas mato tik savo klasių mokinius. Organizacija mato tik savo veiklų registracijas.
- Saugykla vieša, todėl jokių slaptažodžių ar raktų kode. Raktai tik Vercel nustatymuose ir `.env.local`,
  kuris niekada nekeliamas į GitHub. `service_role` raktas niekada nepatenka į naršyklės kodą.
- Renkame minimaliai: vardas, pavardė, klasė, el. paštas. Jokių asmens kodų, adresų ar telefonų.
- Mokinių duomenų nerašome į logus ir neperduodame analitikos ar reklamos paslaugoms.

## Darbo taisyklės

- Niekada nerašyk tiesiai į `main`. Kiekvienai užduočiai nauja šaka, pvz., `pagrindinis-puslapis`.
- Maži pull request'ai: vienas žingsnis – vienas PR.
- Commit žinutės trumpos, aiškios, lietuviškai: „Atnaujintas pagrindinio puslapio viršus“.
- Prieš pridėdamas naują npm paketą, paklausk ir paaiškink, kodėl jo reikia.
- Jei kažkas neaišku apie mokyklų tvarką ar verslo logiką, klausk, o ne spėk.
