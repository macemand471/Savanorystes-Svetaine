# Voluntis

Socialinės-pilietinės veiklos platforma Vilniaus mokykloms. 5–12 klasių mokiniai randa savanorystės
veiklas pagal rajoną ir sritį, patikrintos organizacijos jas skelbia ir patvirtina valandas, o
mokytojai mato klasės pažangą ir eksportuoja duomenis į elektroninį dienyną.

> Tai pradinė versija (baseline): statinė svetainė su pavyzdiniais duomenimis. Prisijungimų,
> duomenų bazės ir tikro valandų tvirtinimo dar nėra.

## Kas jau yra

- Puslapiai: pradžia, veiklos (filtrai pagal rajoną, sritį ir paiešką), mokytojams (klasės
  pavyzdys su pažanga ir CSV eksportu dienynui), organizacijoms, privatumas (BDAR juodraštis)
- Lietuvių, anglų ir rusų kalbos (kalbos meniu viršuje, pasirinkimas įsimenamas)
- Pritaikyta telefonui, žalia pagrindinė spalva

## Technologijos

- [Vite](https://vite.dev/) su paprastu HTML, CSS ir JavaScript
- [Vitest](https://vitest.dev/) testai, ESLint ir Prettier
- GitHub Actions – patikros kiekvienam pakeitimui
- [Vercel](https://vercel.com/) – talpinimas (`vercel.json`)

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

## Talpinimas Vercel

1. Vercel paskyroje pasirinkite **Add New → Project** ir importuokite šią GitHub saugyklą.
2. Nustatymai nuskaitomi iš `vercel.json` (Vite, `npm run build`, `dist`), nieko keisti nereikia.
3. Kiekvienas pakeitimas `main` šakoje bus paskelbtas automatiškai, o PR gaus peržiūros nuorodą.

## Struktūra

```
*.html            puslapiai
src/js/           logika: filtrai, vertimai (i18n), pažanga ir CSV, atvaizdavimas
src/data/         rajonai, sritys ir pavyzdiniai duomenys
src/styles/       stiliai
tests/            testai
```

## Kas toliau

- Prisijungimas ir rolės (mokinys, mokytojas, organizacija, administratorius)
- Duomenų bazė veikloms, klasėms ir valandoms
- Klasės kūrimas su prisijungimo kodu, registracija į veiklas, refleksijos
- Organizacijų patikrinimas ir valandų tvirtinimas
- BDAR: tėvų / mokyklos sutikimai, duomenų saugojimo terminai, teisininko peržiūra
