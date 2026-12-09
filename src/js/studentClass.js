// Mokinio klasė: prisijungimas prie mokytojo klasės su 6 simbolių kodu
// ir mokytojo sukurtos mokyklos veiklos tai klasei.
// Kol klasių nesaugome duomenų bazėje, pasirinkta klasė laikoma šioje naršyklėje (localStorage).
// Mokinio duomenų į duomenų bazę dar nerašome (žr. CLAUDE.md, sutikimas jaunesniems nei 14 m.).
import { CODE_ALPHABET } from './progress.js';

const STORAGE_KEY = 'voluntis.studentClass';
const CODE_LENGTH = 6;

/** Sutvarko įvestą kodą: didžiosios raidės, be tarpų ir brūkšnelių („k7b 4qx“ -> „K7B4QX“). */
export function normalizeCode(text) {
  return String(text ?? '')
    .toUpperCase()
    .replace(/[\s-]/g, '');
}

/**
 * Patikrina kodą ir randa klasę.
 * Grąžina { klass } arba { error: 'i18n raktas' }.
 */
export function findClassByCode(text, classes) {
  const code = normalizeCode(text);
  if (code === '') return { error: 'join.error.empty' };
  const validChars = [...code].every((char) => CODE_ALPHABET.includes(char));
  if (code.length !== CODE_LENGTH || !validChars) return { error: 'join.error.format' };
  const klass = classes.find((c) => c.joinCode === code);
  return klass ? { klass } : { error: 'join.error.notFound' };
}

/** Klasės, prie kurios mokinys prisijungė, id arba null. */
export function loadJoinedClassId(storage = globalThis.localStorage) {
  const id = Number(storage?.getItem(STORAGE_KEY));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function saveJoinedClassId(id, storage = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, String(id));
}

/** Būsimos mokytojo veiklos šiai klasei, artimiausios pirmos. Praėjusių nerodome. */
export function upcomingClassActivities(classId, activities, today) {
  return activities
    .filter((a) => a.classIds.includes(classId) && a.date >= today && !a.cancelled)
    .sort((a, b) => a.date.localeCompare(b.date));
}
