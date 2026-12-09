// Organizacijos veiklos skydelyje (/organizacija): įkėlimas, redagavimas, paskelbimas, atšaukimas.
// Kol veiklų nesaugome duomenų bazėje, sąrašas laikomas šioje naršyklėje (localStorage),
// kad įkelta ar pakeista veikla neišnyktų perkrovus puslapį. Pradžioje – pavyzdinės veiklos.
import { sampleOrganization } from '../data/sampleOrganization.js';
import { parseNumber } from './validate.js';

const STORAGE_KEY = 'voluntis.orgActivities';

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

/** Veiklos iš naršyklės. Jei dar nieko neišsaugota ar įrašas sugadintas – pavyzdinės. */
export function loadOrgActivities(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(list)) return list;
  } catch {
    // sugadintas įrašas – grįžtame prie pavyzdinių
  }
  return sampleOrganization.activities.map((a) => ({ ...a }));
}

function saveOrgActivities(list, storage) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(list));
}

/** Formos reikšmės → veiklos laukai (skaičiai kaip skaičiai, tekstai be tarpų kraštuose). */
function fieldsFrom(values) {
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

/** Įkelia naują veiklą: draft = true – juodraštis (mokiniai nemato). Grąžina veiklą. */
export function addOrgActivity(values, draft, storage = globalThis.localStorage) {
  const list = loadOrgActivities(storage);
  const activity = {
    id: Math.max(0, ...list.map((a) => a.id)) + 1,
    ...fieldsFrom(values),
    registered: 0,
    status: draft ? 'draft' : 'upcoming',
  };
  list.push(activity);
  saveOrgActivities(list, storage);
  return activity;
}

/**
 * Pakeičia veiklą. Jei publish = true, juodraštis kartu ir paskelbiamas.
 * Užsiregistravusių skaičius nesikeičia. Grąžina veiklą arba null.
 */
export function updateOrgActivity(id, values, publish, storage = globalThis.localStorage) {
  const list = loadOrgActivities(storage);
  const activity = list.find((a) => a.id === id);
  if (!activity) return null;
  Object.assign(activity, fieldsFrom(values));
  if (publish) activity.status = 'upcoming';
  saveOrgActivities(list, storage);
  return activity;
}

/** Paskelbia juodraštį (mokiniai jį pamatys). */
export function publishOrgActivity(id, storage = globalThis.localStorage) {
  return changeActivity(id, (a) => (a.status = 'upcoming'), storage);
}

/** Atšaukia (true) arba atkuria (false) paskelbtą veiklą. Ji lieka sąraše su žyma „Atšaukta“. */
export function setOrgActivityCancelled(id, cancelled, storage = globalThis.localStorage) {
  return changeActivity(id, (a) => (a.cancelled = cancelled), storage);
}

/** Ištrina juodraštį (jo mokiniai dar nematė, todėl jo laikyti nereikia). */
export function deleteOrgDraft(id, storage = globalThis.localStorage) {
  const list = loadOrgActivities(storage);
  const next = list.filter((a) => !(a.id === id && a.status === 'draft'));
  saveOrgActivities(next, storage);
  return next.length < list.length;
}

function changeActivity(id, change, storage) {
  const list = loadOrgActivities(storage);
  const activity = list.find((a) => a.id === id);
  if (!activity) return null;
  change(activity);
  saveOrgActivities(list, storage);
  return activity;
}

/** Būsena sąrašui: 'cancelled', 'draft', 'upcoming' arba 'past'. */
export function orgListStatus(activity) {
  return activity.cancelled ? 'cancelled' : activity.status;
}

/** Skydelio skaičiai: aktyvios veiklos (ne juodraščiai, dar neįvykusios) ir užsiregistravę mokiniai. */
export function orgSummary(activities) {
  const active = activities.filter((a) => a.status === 'upcoming' && !a.cancelled);
  return {
    active: active.length,
    students: active.reduce((total, a) => total + a.registered, 0),
  };
}
