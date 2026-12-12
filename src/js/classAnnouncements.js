// Mokytojo skelbimai klasei: rašo tik mokytojas, klasės mokiniai skaito (/mokinys).
// Tai ne pokalbis: mokiniai atsakyti negali, todėl nereikia moderuoti vaikų žinučių.
// Tikri skelbimai saugomi duomenų bazėje (migracija 014, /api/mokytojas/skelbimai.php ir
// /api/mokinys/skelbimai.php). Kol mokytojo erdvėje rodomos pavyzdinės klasės (nepaleista
// migracija 010), skelbimai pavyzdinėms klasėms laikomi tik šioje naršyklėje (localStorage).
import { postJson } from './auth.js';

const STORAGE_KEY = 'voluntis.classAnnouncements';

export const ANNOUNCEMENT_MAX = 500;

/** Pavyzdinių klasių skelbimai šioje naršyklėje arba tuščias sąrašas (jei nieko nėra ar įrašas sugadintas). */
export function loadAnnouncements(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveAnnouncements(list, storage) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(list));
}

/** Patikrina skelbimo tekstą. Grąžina klaidas: { text: 'i18n raktas' } arba {}. */
export function validateAnnouncement(text = '') {
  const value = String(text).trim();
  if (!value) return { text: 'tch.errorAnnouncementEmpty' };
  if (value.length > ANNOUNCEMENT_MAX) return { text: 'tch.errorAnnouncementLong' };
  return {};
}

/** Išsaugo naują skelbimą klasei. `date` – ISO data (YYYY-MM-DD). Grąžina skelbimą. */
export function addAnnouncement(classId, text, date, storage = globalThis.localStorage) {
  const list = loadAnnouncements(storage);
  const announcement = {
    id: Math.max(0, ...list.map((a) => a.id)) + 1,
    classId,
    text: text.trim(),
    date,
  };
  list.push(announcement);
  saveAnnouncements(list, storage);
  return announcement;
}

/** Ištrina skelbimą. */
export function deleteAnnouncement(id, storage = globalThis.localStorage) {
  saveAnnouncements(
    loadAnnouncements(storage).filter((a) => a.id !== id),
    storage,
  );
}

/** Vienos klasės skelbimai: naujausi viršuje. */
export function announcementsFor(classId, list) {
  return list
    .filter((a) => a.classId === classId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

// ---------- Skelbimai duomenų bazėje (migracija 014) ----------

/**
 * Skelbimai iš serverio: mokytojui – visų jo klasių (/api/mokytojas/skelbimai.php),
 * mokiniui – jo klasės (/api/mokinys/skelbimai.php).
 * Grąžina sąrašą [{ id, classId, text, date }] arba null, jei migracija nepaleista ar serveris nepasiekiamas.
 */
export async function fetchAnnouncements(path, fetcher = globalThis.fetch) {
  try {
    const response = await fetcher(path, { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data.announcements) ? data.announcements : null;
  } catch {
    return null;
  }
}

const TEACHER_API = '/api/mokytojas/skelbimai.php';

/**
 * Paskelbia skelbimą klasei duomenų bazėje.
 * Grąžina { announcement } arba { errors: { text: 'i18n raktas' } }.
 */
export async function postAnnouncement(classId, text, send = postJson) {
  try {
    const { data } = await send(TEACHER_API, { action: 'create', classId, text: text.trim() });
    if (data.ok) return { announcement: data.announcement };
    if (data.errors) return { errors: data.errors };
    const known = ['sch.notApproved', 'tch.notApproved'];
    return { errors: { text: known.includes(data.error) ? data.error : 'tch.saveFailed' } };
  } catch {
    return { errors: { text: 'tch.saveFailed' } };
  }
}

/** Ištrina skelbimą duomenų bazėje. Grąžina true, jei pavyko. */
export async function removeAnnouncement(id, send = postJson) {
  try {
    const { data } = await send(TEACHER_API, { action: 'delete', id });
    return data.ok === true;
  } catch {
    return false;
  }
}
