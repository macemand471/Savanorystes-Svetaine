// Organizacijos veiklos skydelyje (/organizacija): įkėlimas, redagavimas, paskelbimas, atšaukimas.
// Veiklos saugomos duomenų bazėje per /api/organizacija/... Teises tikrina serveris:
// organizacija mato ir keičia tik savo veiklas.
import { postJson } from './auth.js';
import { parseNumber } from './validate.js';
import { t } from './i18n.js';
import { todayIso } from './layout.js';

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
    // Vieta žemėlapyje nebūtina: tuščia – null (veikla bus rajono viduryje).
    lat: values.lat ? Number(values.lat) : null,
    lng: values.lng ? Number(values.lng) : null,
  };
}

/**
 * Vienas veiksmas su veikla serveryje. Grąžina { status, data } kaip postJson:
 * data.activity – veikla po pakeitimo, data.errors – formos klaidos (kai status 422).
 */
export function sendActivityAction(action, body = {}) {
  return postJson('/api/organizacija/veikla.php', { action, ...body });
}

/**
 * Kodėl serveris neišsaugojo veiklos – teksto raktas pranešimui po forma.
 * 403 – paskyra ne organizacija (pvz. administratorius) arba be organizacijos įrašo,
 * 401 – baigėsi prisijungimas, 409 – serveryje nepaleista migracija, kita – bendra klaida.
 */
export function saveErrorKey(status) {
  if (status === 403) return 'nv.errorRole';
  if (status === 401) return 'nv.errorLogin';
  if (status === 409) return 'org.needsMigration';
  return 'org.saveFailed';
}

// Žymos spalva pagal veiklos būseną (klasės iš pages.css).
export const STATUS_BADGE = {
  upcoming: 'progress',
  draft: 'muted',
  past: 'done',
  cancelled: 'rejected',
};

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

/**
 * Skydelio skaičiai: aktyvios veiklos (ne juodraščiai, dar neįvykusios) ir į jas užsiregistravę mokiniai
 * (skydelyje „Užsiregistravę į būsimas“). Įvykusių veiklų dalyviai matomi skiltyje „Laukia patvirtinimo“.
 */
export function orgSummary(activities) {
  const active = activities.filter((a) => a.status === 'upcoming' && !a.cancelled);
  return {
    active: active.length,
    students: active.reduce((total, a) => total + a.registered, 0),
  };
}

const SAMPLE_SPOTS = 10; // kol vietų skaičius neįrašytas

/**
 * Formos reikšmės → bilieto duomenys (kaip createTicket). Kol laukas tuščias, rodome pavyzdinį tekstą,
 * kad organizacija iš karto matytų, kur kas atsiras.
 */
export function previewItem(values, language, organization, verified, today = todayIso()) {
  const title = values.title?.trim() || t('nv.previewSampleTitle', language);
  return {
    category: values.category || 'social',
    date: values.date || today,
    time: values.time || '10:00',
    title: { lt: title, en: title },
    organization: organization || t('nv.previewSampleOrg', language),
    verified,
    address: values.address?.trim() || t('nv.previewSampleAddress', language),
    district: values.district || t('orgs.fieldDistrict', language),
    hours: parseNumber(values.hours) > 0 ? parseNumber(values.hours) : '?',
    spots: Math.round(Number(values.spots)) > 0 ? Math.round(Number(values.spots)) : SAMPLE_SPOTS,
  };
}
