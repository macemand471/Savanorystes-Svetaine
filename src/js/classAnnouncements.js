// Mokytojo skelbimai klasei: rašo tik mokytojas, klasės mokiniai skaito (/mokinys).
// Tai ne pokalbis: mokiniai atsakyti negali, todėl nereikia moderuoti vaikų žinučių.
// Kol skelbimų nesaugome duomenų bazėje, jie laikomi šioje naršyklėje (localStorage).

const STORAGE_KEY = 'voluntis.classAnnouncements';

export const ANNOUNCEMENT_MAX = 500;

/** Visi skelbimai arba tuščias sąrašas (jei nieko nėra ar įrašas sugadintas). */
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
