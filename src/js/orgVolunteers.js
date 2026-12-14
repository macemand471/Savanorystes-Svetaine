// Organizacijos savanorių sąrašas (/organizacija/savanoriai): duomenys iš serverio ir skaičiavimai.
// Serveris grąžina tik šios organizacijos veiklų dalyvius per paskutinius 12 mėn., be kontaktų.
import { toCsv } from './progress.js';

/**
 * Savanorių sąrašas iš serverio.
 * Grąžina { volunteers, keepMonths, needsMigration } arba null, jei serveris nepasiekiamas.
 */
export async function fetchVolunteers() {
  try {
    const response = await fetch('/api/organizacija/savanoriai.php', {
      credentials: 'same-origin',
    });
    if (!response.ok) return null;
    const data = await response.json();
    return {
      volunteers: (data.volunteers ?? []).map(withTotals),
      keepMonths: data.keepMonths ?? 12,
      needsMigration: data.needsMigration === true,
    };
  } catch {
    return null;
  }
}

/** Suskaičiuoja vieno savanorio skaičius iš jo veiklų istorijos (naujausia veikla – pirma). */
export function withTotals(volunteer) {
  const count = (state) => volunteer.history.filter((item) => item.state === state).length;
  const hours = volunteer.history.reduce(
    (sum, item) => sum + (item.state === 'attended' ? (item.hours ?? 0) : 0),
    0,
  );
  return {
    ...volunteer,
    attended: count('attended'),
    missed: count('missed'),
    waiting: count('waiting'),
    upcoming: count('upcoming'),
    // Valandos gali būti su puse (2,5), todėl suapvaliname iki dešimtųjų.
    hours: Math.round(hours * 10) / 10,
    last: volunteer.history[0] ?? null,
  };
}

/** Viršaus skaičiai: kiek savanorių, kiek jų grįžo bent antrą kartą ir kiek valandų patvirtinta. */
export function volunteerSummary(volunteers) {
  const hours = volunteers.reduce((sum, v) => sum + v.hours, 0);
  return {
    total: volunteers.length,
    returning: volunteers.filter((v) => v.attended >= 2).length,
    hours: Math.round(hours * 10) / 10,
  };
}

/**
 * Filtrai: 'all' – visi, 'returning' – dalyvavo bent 2 kartus, 'waiting' – laukia valandų
 * patvirtinimo, 'upcoming' – užsiregistravę į būsimą veiklą.
 */
const FILTERS = {
  all: () => true,
  returning: (v) => v.attended >= 2,
  waiting: (v) => v.waiting > 0,
  upcoming: (v) => v.upcoming > 0,
};

export const FILTER_KEYS = Object.keys(FILTERS);
export const SORT_KEYS = ['recent', 'name', 'hours'];

/** Paieška pagal vardą ir pavardę, nekreipiant dėmesio į didžiąsias raides ir lietuviškas raides. */
function simplify(text) {
  return text.toLocaleLowerCase('lt').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function filterVolunteers(volunteers, { query = '', filter = 'all' } = {}) {
  const needle = simplify(query.trim());
  const keep = FILTERS[filter] ?? FILTERS.all;
  return volunteers.filter((v) => keep(v) && (!needle || simplify(v.name).includes(needle)));
}

/** Rikiavimas: 'recent' – paskutinė veikla naujausia, 'name' – pagal vardą, 'hours' – daugiausia valandų. */
export function sortVolunteers(volunteers, sort = 'recent') {
  const byName = (a, b) => a.name.localeCompare(b.name, 'lt');
  const compare = {
    recent: (a, b) => (b.last?.date ?? '').localeCompare(a.last?.date ?? '') || byName(a, b),
    name: byName,
    hours: (a, b) => b.hours - a.hours || byName(a, b),
  }[sort];
  return [...volunteers].sort(compare ?? byName);
}

/** Skaičius su lietuvišku kableliu (12,5), kad Excel jo nepaverstų data. */
function csvNumber(value) {
  return String(value).replace('.', ',');
}

/** CSV be kontaktų: vardas, klasė, kiek kartų dalyvavo, neatėjo, valandos, paskutinė veikla. */
export function volunteersToCsv(volunteers, headers) {
  return toCsv([
    headers,
    ...volunteers.map((v) => [
      v.name,
      v.grade ?? '',
      v.attended,
      v.missed,
      csvNumber(v.hours),
      v.last?.date ?? '',
      v.last?.title ?? '',
    ]),
  ]);
}
