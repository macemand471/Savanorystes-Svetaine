# Voluntis

Socialinės-pilietinės veiklos platforma Vilniaus mokykloms. 5–12 klasių mokiniai randa savanorystės
veiklas pagal rajoną ir sritį, patikrintos organizacijos jas skelbia ir patvirtina valandas, o
mokytojai mato klasės pažangą ir eksportuoja duomenis į elektroninį dienyną.

> Tai pradinė versija (baseline): statinė svetainė su pavyzdiniais duomenimis. Prisijungimų,
> duomenų bazės ir tikro valandų tvirtinimo dar nėra.

## Kas jau yra

- Puslapiai: pradžia, veiklos (filtrai pagal rajoną, sritį ir paiešką), mokytojams (klasės
  pavyzdys su pažanga ir CSV eksportu dienynui), organizacijoms, privatumas (BDAR juodraštis)
- Lietuvių ir anglų kalbos (perjungiklis viršuje, pasirinkimas įsimenamas)
- Pritaikyta telefonui, žalia pagrindinė spalva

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

# migracijos – kiekvienas failas iš eilės, po vieną kartą
docker exec -i voluntis-db mariadb -uvoluntis -pvietinis voluntis < database/migrations/001_paskyros.sql
docker exec -i voluntis-db mariadb -uvoluntis -pvietinis voluntis < database/migrations/002_mokyklos_ir_mokytojai.sql

cp config.example.php config.php   # ir pakeisk db_host į 127.0.0.1
npm run api                         # PHP: http://localhost:8000
npm run dev                         # svetainė; /api/... perduodama PHP serveriui
```

Patikra: http://localhost:5173/api/busena.php turi atsakyti `{"ok":true,...}`, o `npm run test:api`
patikrina CSRF apsaugą ir registraciją. Registracijos puslapis: http://localhost:5173/registracija.html.

### Bandomasis režimas

Kol svetainė nepaleista, registracija veikia bandomajame režime: duomenys patikrinami ir įrašomi,
bet iškart atšaukiami (rollback), todėl duomenų bazėje nieko nelieka. Režimas įjungtas, kol
`config.php` neparašyta `'test_mode' => false`. Net ir išjungus, mokinių registracija atmetama,
kol komanda su mokyklomis nesutars dėl sutikimų.

## Talpinimas Hostinger

Kiekvienas sujungimas į `main` paleidžia `.github/workflows/deploy-hostinger.yml`: jis sukuria `dist/`
ir per FTP įkelia į `public_html`. Kartu įkeliami ir `public/api/` PHP failai.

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
src/js/           logika: filtrai, vertimai (i18n), pažanga ir CSV, atvaizdavimas
src/data/         rajonai, sritys ir pavyzdiniai duomenys
src/styles/       stiliai
public/api/       PHP: duomenų bazės užklausos (_lib/ – bendros funkcijos)
database/         SQL migracijos (lentelių kūrimas ir pakeitimai)
tests/            testai
```

## Kas toliau

- Prisijungimas ir rolės (mokinys, mokytojas, organizacija, administratorius)
- Lentelės veikloms, klasėms ir valandoms
- Klasės kūrimas su prisijungimo kodu, registracija į veiklas
- Organizacijų patikrinimas ir valandų tvirtinimas
- BDAR: tėvų / mokyklos sutikimai, duomenų saugojimo terminai, teisininko peržiūra
