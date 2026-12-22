# Voluntis

Socialinės-pilietinės veiklos platforma Vilniaus (vėliau ir Kauno) mokykloms, https://voluntis.lt.
Mokiniai (5–12 klasės) randa veiklas, patikrintos organizacijos jas skelbia ir po veiklos patvirtina valandas,
mokytojai mato klasės valandas ir perkelia jas į el. dienyną. Mokykla mato savo mokytojų klases.

Svetainė jau veikia su tikrais vartotojais, tarp jų – nepilnamečiais, ir kiekvienas sujungimas į `main` ją
iškart atnaujina. Komanda – gimnazistai, dirbantys po pamokų, todėl paprastas kodas svarbiau už „tobulą“
architektūrą: aiškūs pavadinimai, trumpos funkcijos, lietuviški komentarai ten, kur logika neakivaizdi.

## Kaip dirbame

- Daryk tai, ko prašoma, ir iki galo. Kitų puslapių ar funkcijų „iš anksto“ nekurk: pastebėtus dalykus
  pasiūlyk trumpu sąrašu pabaigoje.
- Smulkmenas, kurias lengva pakeisti, nuspręsk pats ir pasakyk, ką pasirinkai. Klausk, kai neaiški mokyklų
  tvarka, verslo logika ar vaikų duomenų tvarkymas: čia spėti negalima.
- Vienas žingsnis – viena šaka – vienas pull request. Tiesiai į `main` nerašome, PR sujungia komandos narys.
- Commit žinutės ir PR – lietuviškai, pvz. „Atnaujintas pagrindinio puslapio viršus“.
- Baigęs trumpai lietuviškai paaiškink, kas pasikeitė, kodėl ir kaip tai išbandyti.
- Naujam npm ar Composer paketui ir naujai išorinei paslaugai reikia komandos leidimo: paaiškink, kodėl reikia.

## Technologijos

- Vite, paprastas HTML, CSS ir JavaScript, be karkaso (ne React, ne Next.js). Vienintelis paketas svetainėje –
  `maplibre-gl` (mokinio žemėlapis).
- Serveris: PHP 8.2+ be karkaso (`public/api/`, atsakymai JSON) ir MySQL (MariaDB), viskas Hostinger.
  Supabase ir Vercel nenaudojame (Vercel tik sukuria PR peržiūras, be PHP).
- `.github/workflows/deploy-hostinger.yml` po sujungimo į `main` įkelia `dist/` per FTP. Migracijų jis nepaleidžia.

| Kur                                   | Kas                                                              |
| ------------------------------------- | ---------------------------------------------------------------- |
| `*.html`, `mokinys/`, `mokytojas/`... | puslapiai; naują įrašyk ir į `pages` faile `vite.config.js`      |
| `src/js/`, `src/styles/`              | logika ir stiliai; viršus, meniu ir apačia – `layout.js`         |
| `src/js/messages/`                    | tekstai lt ir en, kiekvieno puslapio atskirame faile (`i18n.js`) |
| `public/api/`                         | PHP; bendros funkcijos – `_lib/`                                 |
| `database/migrations/`                | numeruoti SQL failai                                             |
| `tests/`                              | Vitest testai ir `api.sh` (PHP patikra)                          |

Prieš keisdamas atitinkamą dalį, perskaityk jos aprašymą, o pakeitęs elgesį jį atnaujink:

- [docs/erdves.md](docs/erdves.md) – vieši puslapiai ir mokinio, organizacijos, mokytojo, mokyklos, admin erdvės
- [docs/serveris.md](docs/serveris.md) – paskyros, tėvų sutikimas, laiškai, duomenų trynimas, `config.php`, migracijos
- [docs/zemelapis.md](docs/zemelapis.md) – 3D Vilnius, mokinio žemėlapis, plytelės, adresų paieška

## Komandos

```bash
npm run dev           # svetainė: http://localhost:5173 (/api perduoda PHP serveriui)
npm run api           # PHP serveris: http://localhost:8000 (duomenų bazė – žr. README)
npm run lint
npm run format        # Prettier sutvarko, format:check tik patikrina
npm test              # Vitest
npm run build
npm run test:api      # PHP patikra, reikia veikiančios duomenų bazės
```

Prieš atiduodamas darbą paleisk `lint`, `format:check`, `test` ir `build`. Pakeitęs PHP ar migracijas – ir
`test:api`, jei turi duomenų bazę (GitHub Actions jį paleidžia kiekvienam PR). Naujai logikai pridėk testą.

## Migracijos

Naujas pakeitimas – naujas failas su kitu numeriu, kuris pabaigoje įrašo save į lentelę `migrations`. Jo vardą
įrašyk į `EXPECTED_MIGRATIONS` faile `src/js/admin.js`. Senų failų nekeisk: jie jau paleisti serveryje.
Komanda migracijas paleidžia ranka per phpMyAdmin, dažnai jau po įkėlimo, todėl kodas turi nesulūžti ir be jos
(`has_migration()`), o tu aiškiai parašyk, kad ją reikia paleisti.

## Dizainas

- Pirmiausia telefonui: dauguma mokinių naudosis juo.
- Prieinamumas (WCAG 2.1 AA) privalomas, nes platformą naudos viešasis sektorius: kontrastas ≥ 4.5:1,
  mygtukai ≥ 44 px, tikri `<button>`, `<a>`, `<label>`, `alt` tekstai, viskas veikia klaviatūra.
- Tema tik tamsi. Spalvos ir šriftai – CSS kintamieji: `src/styles/base.css`, tamsios reikšmės –
  `src/styles/settings.css`. Spalvų kodų į kitus failus nerašyk.
- Logotipas – žodis **voluntis** mažosiomis: „v“ žalia, virš „i“ vietoj taško du lapeliai, žalias ir geltonas.
- Ikonos – SVG, be emoji.
- Visi matomi tekstai – per i18n, lt ir en, suprantami 5 klasės mokiniui. Į mokinius kreipiamės „tu“,
  į mokytojus, mokyklas ir organizacijas – „jūs“.

## Terminai

- Oficialiuose tekstuose – „socialinė-pilietinė veikla“, ne „savanorystės valandos“.
- Sąsajoje – „rajonas“, ne „seniūnija“ (kode lieka `district`, sąrašas – `src/data/catalog.js`).
- „Patvirtintos valandos“ – patvirtintos organizacijos, mokytojo arba mokyklos.
- Privalomas valandų skaičius (Bendrųjų ugdymo planų 90 ir 101 p.) komandos dar nepatikrintas, todėl
  nepateik jo kaip fakto ir laikyk nustatymuose, ne kode.
- Refleksijų funkcijos nėra ir nekuriame.

## Saugumas ir privatumas

Tvarkome nepilnamečių duomenis, o prisijungimą rašėme patys, todėl šios taisyklės galioja kiekvienam pakeitimui:

- **Teisės tikrinamos serveryje.** Kiekvienas PHP failas pirmiausia patikrina rolę (`require_role()` ir kt.,
  `_lib/auth.php`) ir filtruoja pagal prisijungusį vartotoją: mokinys mato tik savo duomenis, mokytojas – savo
  klases, organizacija – savo veiklas. Paslėpti sąsajoje nepakanka.
- **SQL** – tik PDO su `prepare` ir parametrais.
- **Slaptažodžiai** – tik `password_hash()` ir `password_verify()`.
- **Sesijos:** slapukas `HttpOnly`, `Secure`, `SameSite=Lax`, po prisijungimo – naujas sesijos id.
  Duomenis keičia tik `POST` su CSRF žetonu (`require_csrf()`).
- **Bandymų ribojimas** (prisijungimas, registracija, kodai, laiškai) – duomenų bazėje (`_lib/rate_limit.php`),
  ne sesijoje: sesiją apeina kiekvienas, ištrynęs slapuką.
- **Saugykla vieša:** slaptažodžiai ir raktai tik `config.php`, kuris serveryje guli virš `public_html`.
- Vartotojui rodome bendrą klaidą („Kažkas nepavyko“), be SQL ir failų kelių. Serverio klaidas rašyk per
  `log_error()`, be asmens duomenų.
- Naršyklėje serverio tekstą dėk per `textContent`, ne `innerHTML`.
- Renkame tik tai, ko reikia: jokių asmens kodų, namų adresų, mokinių telefonų. Iš gimimo datos – tik metai.
  Organizacija mato tik mokinio vardą, pavardę ir klasę. Mokinių duomenų neduodame analitikai ar reklamai.
- Jaunesnio nei 14 m. mokinio sutikimą el. laišku duoda tėvai. Kol jo nėra, mokinys į veiklas užsirašyti negali.
- Naujas renkamas duomuo, saugojimo terminas ar išorinė paslauga – pakeisk ir privatumo politiką
  (`src/js/messages/privacy.js`), o paslaugą įrašyk į CSP (`public/.htaccess`), kitaip naršyklė jos neįkels.
