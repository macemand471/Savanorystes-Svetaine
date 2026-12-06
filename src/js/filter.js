/**
 * Atrenka veiklas pagal rajoną, sritį ir paieškos tekstą (pasirinkta kalba).
 * Tušti filtrai nieko neatmeta. Rezultatas surikiuotas pagal datą.
 */
export function filterOpportunities(
  items,
  { district = '', category = '', query = '' } = {},
  lang = 'lt',
) {
  const q = query.trim().toLocaleLowerCase(lang);
  return items
    .filter((item) => !district || item.district === district)
    .filter((item) => !category || item.category === category)
    .filter(
      (item) =>
        !q ||
        [item.title[lang], item.organization, item.description[lang]].some((text) =>
          text.toLocaleLowerCase(lang).includes(q),
        ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Paverčia katalogą ({raktas: {lt, en}}) į [raktas, pavadinimas] porų sąrašą, surikiuotą pagal pavadinimą. */
export function catalogOptions(catalog, lang = 'lt') {
  return Object.entries(catalog)
    .map(([key, names]) => [key, names[lang]])
    .sort((a, b) => a[1].localeCompare(b[1], lang));
}

/** Formatuoja ISO datą pagal kalbą, pvz. „2026 m. gruodžio 19 d.“ */
export function formatDate(iso, lang = 'lt') {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'lt-LT', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** Paieškos nuoroda į veiklų puslapį, pvz. „veiklos?query=šunys&district=antakalnis“. Tušti laukai praleidžiami. */
export function searchUrl({ query = '', district = '' } = {}) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('query', query.trim());
  if (district) params.set('district', district);
  const text = params.toString();
  return text ? `veiklos?${text}` : 'veiklos';
}

/** Perskaito paieškos laukus iš adreso. Nežinomas rajonas ignoruojamas. */
export function readSearchParams(search, knownDistricts) {
  const params = new URLSearchParams(search);
  const district = params.get('district') ?? '';
  return {
    query: (params.get('query') ?? '').slice(0, 100),
    district: Object.hasOwn(knownDistricts, district) ? district : '',
  };
}
