// Organizacijos veiklos skydelyje (/organizacija): įkėlimas, redagavimas, paskelbimas, atšaukimas.
// Veiklos saugomos duomenų bazėje per /api/organizacija/... Teises tikrina serveris:
// organizacija mato ir keičia tik savo veiklas.
import { postJson } from './auth.js';
import { parseNumber } from './validate.js';

// Formos laukai, kuriuos išsaugome su veikla (kad būtų galima redaguoti).
export const ACTIVITY_FIELDS = [
  'title',
  'category',
  'district',
  'address',
  'date',
  'time',
  'spots',
  'hours',
  'description',
];

/**
 * Organizacijos veiklos iš serverio.
 * Grąžina { activities, needsMigration } arba null, jei serveris nepasiekiamas.
 */
export async function fetchOrgActivities() {
  try {
    const response = await fetch('/api/organizacija/veiklos.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return { activities: data.activities ?? [], needsMigration: data.needsMigration === true };
  } catch {
    return null;
  }
}

/** Formos reikšmės → tai, ką siunčiame serveriui (skaičiai kaip skaičiai, be tarpų kraštuose). */
export function activityPayload(values) {
  return {
    title: values.title.trim(),
    category: values.category,
    district: values.district,
    address: values.address.trim(),
    date: values.date,
    time: values.time,
    spots: Number(values.spots),
    hours: parseNumber(values.hours),
    description: values.description.trim(),
  };
}

/**
 * Vienas veiksmas su veikla serveryje. Grąžina { status, data } kaip postJson:
 * data.activity – veikla po pakeitimo, data.errors – formos klaidos (kai status 422).
 */
export function sendActivityAction(action, body = {}) {
  return postJson('/api/organizacija/veikla.php', { action, ...body });
}

/** Būsena sąrašui: 'cancelled', 'draft', 'upcoming' arba 'past'. */
export function orgListStatus(activity) {
  return activity.cancelled ? 'cancelled' : activity.status;
}

/** Sąrašo tvarka: juodraščiai ir artėjančios viršuje, įvykusios ir atšauktos apačioje. */
export function sortOrgActivities(activities) {
  const order = { draft: 0, upcoming: 0, past: 1, cancelled: 2 };
  return [...activities].sort(
    (a, b) =>
      order[orgListStatus(a)] - order[orgListStatus(b)] ||
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time),
  );
}

/** Skydelio skaičiai: aktyvios veiklos (ne juodraščiai, dar neįvykusios) ir užsiregistravę mokiniai. */
export function orgSummary(activities) {
  const active = activities.filter((a) => a.status === 'upcoming' && !a.cancelled);
  return {
    active: active.length,
    students: active.reduce((total, a) => total + a.registered, 0),
  };
}
