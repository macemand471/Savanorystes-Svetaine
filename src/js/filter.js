import { searchText } from './searchText.js';

/**
 * Atrenka veiklas pagal rajoną, sritį ir paieškos tekstą (pasirinkta kalba).
 * Ieškant tinka ir žodžiai be lietuviškų raidžių. Tušti filtrai nieko neatmeta. Rezultatas surikiuotas pagal datą.
 */
export function filterOpportunities(
  items,
  { district = '', category = '', query = '' } = {},
  lang = 'lt',
) {
  const q = searchText(query);
  return items
    .filter((item) => !district || item.district === district)
    .filter((item) => !category || item.category === category)
    .filter(
      (item) =>
        !q ||
        [item.title[lang], item.organization, item.description[lang]].some((text) =>
          searchText(text).includes(q),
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

/**
 * Sritis iš adreso, pvz. veiklos?category=animals (nuorodos iš puslapio „Mokiniams“).
 * Grąžina sąrašą: [] arba ['animals']. Nežinomą sritį praleidžiame.
 */
export function readCategoryParam(search, knownCategories) {
  const category = new URLSearchParams(search).get('category') ?? '';
  return Object.hasOwn(knownCategories, category) ? [category] : [];
}

// ---------- Veiklų puslapio filtrai ----------

/** Prideda dienų prie ISO datos, pvz. addDays('2026-12-07', 5) → '2026-12-12'. */
export function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Savaitės diena: 1 = pirmadienis … 7 = sekmadienis. */
function weekday(iso) {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
}

/**
 * Ar veiklos data patenka į pasirinktą laikotarpį.
 * `when`: '' (bet kada), 'today', 'weekend' (artimiausias šeštadienis–sekmadienis),
 * 'week' (iki šio sekmadienio), 'month' (iki šio mėnesio pabaigos). `today` – ISO data.
 */
export function matchesWhen(iso, when, today) {
  if (!when) return true;
  if (iso < today) return false;
  const day = weekday(today);
  if (when === 'today') return iso === today;
  if (when === 'week') return iso <= addDays(today, 7 - day);
  if (when === 'month') return iso.slice(0, 7) === today.slice(0, 7);
  if (when === 'weekend') {
    const saturday = day === 7 ? addDays(today, -1) : addDays(today, 6 - day);
    return iso >= saturday && iso <= addDays(saturday, 1);
  }
  return true;
}

/** Trukmės grupė: iki 2 val., 2–4 val. arba visa diena (daugiau nei 4 val.). */
export function durationGroup(hours) {
  if (hours <= 2) return 'short';
  if (hours <= 4) return 'medium';
  return 'day';
}

/**
 * Visi veiklų puslapio filtrai kartu. Tušti filtrai nieko neatmeta.
 * `categories` – pasirinktų sričių sąrašas (bet kuri iš jų tinka).
 * `savedIds` – išsaugotų veiklų ID (Set), kai rodomos tik jos; null – rodomos visos.
 */
export function filterActivities(items, filters = {}, lang = 'lt', today = '2000-01-01') {
  const {
    query = '',
    district = '',
    categories = [],
    when = '',
    duration = '',
    verifiedOnly = false,
    savedIds = null,
  } = filters;
  return filterOpportunities(items, { district, query }, lang)
    .filter((item) => categories.length === 0 || categories.includes(item.category))
    .filter((item) => matchesWhen(item.date, when, today))
    .filter((item) => !duration || durationGroup(item.hours) === duration)
    .filter((item) => !verifiedOnly || item.verified)
    .filter((item) => !savedIds || savedIds.has(item.id));
}

/** Rikiuoja: 'soonest' – artimiausios, 'newest' – naujausiai įkeltos, 'hours' – daugiausia valandų. */
export function sortActivities(items, sort = 'soonest') {
  const byDate = (a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);
  const copy = [...items];
  if (sort === 'newest') return copy.sort((a, b) => b.id - a.id);
  if (sort === 'hours') return copy.sort((a, b) => b.hours - a.hours || byDate(a, b));
  return copy.sort(byDate);
}

/** Kiek filtrų pasirinkta (rodoma ant mygtuko „Filtrai“ telefone). */
export function countActiveFilters({
  categories = [],
  when = '',
  duration = '',
  verifiedOnly,
} = {}) {
  return categories.length + (when ? 1 : 0) + (duration ? 1 : 0) + (verifiedOnly ? 1 : 0);
}
