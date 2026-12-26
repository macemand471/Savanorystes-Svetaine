# Voluntis

Socialinės-pilietinės veiklos platforma Vilniaus mokykloms. 5–12 klasių mokiniai randa savanorystės
veiklas pagal rajoną ir sritį, patikrintos organizacijos jas skelbia ir patvirtina valandas, o
mokytojai mato klasės pažangą ir eksportuoja duomenis į elektroninį dienyną.

Svetainė veikia: https://voluntis.lt.

## Kas jau yra

- Vieši puslapiai lietuvių ir anglų kalbomis, 3D Vilniaus žemėlapis
- Registracija ir prisijungimas mokiniams, mokytojams, mokykloms ir organizacijoms, tėvų sutikimas laišku
- Mokinio, mokytojo, mokyklos, organizacijos ir administratoriaus erdvės
- Veiklos, klasės su kodu, valandų tvirtinimas, eksportas į Excel ir Word
- Automatiniai laiškai ir duomenų trynimas pagal terminus

Plačiau: [puslapiai ir erdvės](docs/erdves.md), [serveris](docs/serveris.md), [žemėlapiai](docs/zemelapis.md).

## Technologijos

- [Vite](https://vite.dev/) su paprastu HTML, CSS ir JavaScript
- [Vitest](https://vitest.dev/) testai, ESLint ir Prettier
- GitHub Actions – patikros kiekvienam pakeitimui
- PHP 8.2+ ir MySQL (MariaDB) – duomenų bazė ir prisijungimai
- [Hostinger](https://www.hostinger.com/) – talpinimas (voluntis.lt)

## Paleidimas

Reikia Node.js 20+ (rekomenduojama 22, žr. `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run lint
npm run format
npm run build      # rezultatas dist/
npm run preview
```

## Duomenų bazė lokaliai

Reikia PHP 8.2+ ir MariaDB/MySQL. Paprasčiausia MariaDB paleisti per Docker:

```bash
docker run -d --name voluntis-db -p 3306:3306 \
  -e MARIADB_ROOT_PASSWORD=root -e MARIADB_DATABASE=voluntis \
  -e MARIADB_USER=voluntis -e MARIADB_PASSWORD=vietinis mariadb:11

# visos migracijos iš eilės (tuščiai bazei)
for file in database/migrations/*.sql; do
  docker exec -i voluntis-db mariadb -uvoluntis -pvietinis voluntis < "$file"
done

cp config.example.php config.php   # ir pakeisk db_host į 127.0.0.1, mail_debug į true
npm run api > api.log 2>&1          # PHP: http://localhost:8000, laiškai ir klaidos – faile api.log
npm run dev                         # svetainė; /api/... perduodama PHP serveriui
```

Patikra: http://localhost:5173/api/busena.php turi atsakyti `{"ok":true,...}`, o `npm run test:api`
patikrina CSRF apsaugą ir registraciją. Registracijos puslapis: http://localhost:5173/registracija.html.
Administratoriaus prisijungimo kodą lokaliai rasi faile `api.log`.

### Bandomasis režimas

Kol `config.php` neparašyta `'test_mode' => false`, registracija veikia bandomajame režime: duomenys patikrinami
ir įrašomi, bet iškart atšaukiami (rollback), todėl duomenų bazėje nieko nelieka. Taip veikia testai. Tikrame
serveryje režimas išjungtas.

## Talpinimas Hostinger

Kiekvienas sujungimas į `main` paleidžia `.github/workflows/deploy-hostinger.yml`: jis sukuria `dist/`
ir šifruotu ryšiu (SSH) įkelia į `public_html`. Kartu įkeliami ir `public/api/` PHP failai.

Duomenų bazė serveryje (vieną kartą):

1. hPanel → **Duomenų bazės → Valdymas**: sukurkite bazę ir vartotoją (stiprus slaptažodis).
2. **Duomenų bazės → Importuoti duomenis** (arba phpMyAdmin → SQL): įkelkite `database/migrations/001_paskyros.sql`, paskui `002_...` ir t. t.
   Kiekvieną naują migracijos failą paleiskite taip pat, po vieną kartą. Lentelė `migrations` rodo, kas jau paleista.
3. **Failų tvarkyklė** → aplankas **virš** `public_html` (`domains/voluntis.lt/`) → sukurkite `config.php`
   pagal `config.example.php` su tikrais duomenimis. Į GitHub jo nekelkite.
4. Patikrinkite: https://voluntis.lt/api/busena.php turi atsakyti `{"ok":true,...}`.

## Struktūra

```
*.html            puslapiai
src/js/           logika: filtrai, vertimai (i18n), pažanga ir eksportas, atvaizdavimas
src/data/         rajonai, sritys, apačios nuorodos ir pavyzdžiai
src/styles/       stiliai
public/api/       PHP: duomenų bazės užklausos (_lib/ – bendros funkcijos)
database/         SQL migracijos (lentelių kūrimas ir pakeitimai)
docs/             kaip veikia erdvės, serveris ir žemėlapiai
tests/            testai
```
