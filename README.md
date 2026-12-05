# Savanorystės svetainė

Svetainė, kurioje savanoriai randa veiklų savo mieste, o organizacijos gali paskelbti, kur reikia
pagalbos.

> Tai pradinė projekto versija (baseline). Veiklų duomenys kol kas yra pavyzdiniai, o kontaktų
> forma dar nieko nesiunčia.

## Technologijos

- [Vite](https://vite.dev/) – kūrimo serveris ir statinės svetainės surinkimas
- Paprastas HTML, CSS ir JavaScript (be karkaso)
- [Vitest](https://vitest.dev/) – testai
- ESLint ir Prettier – kodo kokybė ir formatavimas
- GitHub Actions – automatinės patikros kiekvienam pakeitimui

## Paleidimas

Reikia Node.js 20 ar naujesnės versijos (rekomenduojama 22, žr. `.nvmrc`).

```bash
npm install
npm run dev        # kūrimo serveris http://localhost:5173
npm test           # testai
npm run lint       # ESLint
npm run format     # Prettier formatavimas
npm run build      # surinkta svetainė į dist/
npm run preview    # peržiūrėti surinktą svetainę
```

## Struktūra

```
index.html, veiklos.html, apie.html, kontaktai.html   puslapiai
src/js/        logika (filtrai, kortelių atvaizdavimas)
src/data/      pavyzdiniai veiklų duomenys
src/styles/    stiliai
public/        statiniai failai (favicon)
tests/         testai
```

## Kas toliau

- Tikri veiklų duomenys (CMS, duomenų bazė ar JSON failas)
- Kontaktų formos siuntimas
- Organizacijų registracija ir veiklų skelbimas
- Svetainės talpinimas (pvz. GitHub Pages ar Netlify)
