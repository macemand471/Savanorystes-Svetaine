// Mokinio klasė: prisijungimas prie mokytojo klasės su 6 simbolių kodu (arba QR kodu)
// ir mokytojo sukurtos mokyklos veiklos tai klasei.
// Klasė saugoma duomenų bazėje (/api/mokinys/klase.php); čia – kodo patikra ir užklausos.
import { CODE_ALPHABET } from './progress.js';
import { postJson } from './auth.js';

const CODE_LENGTH = 6;

/** Sutvarko įvestą kodą: didžiosios raidės, be tarpų ir brūkšnelių („k7b 4qx“ -> „K7B4QX“). */
export function normalizeCode(text) {
  return String(text ?? '')
    .toUpperCase()
    .replace(/[\s-]/g, '');
}

/**
 * Patikrina, ar kodas atrodo teisingai (prieš siunčiant serveriui).
 * Grąžina { code } arba { error: 'i18n raktas' }. Ar tokia klasė yra – patikrina serveris.
 */
export function checkCode(text) {
  const code = normalizeCode(text);
  if (code === '') return { error: 'join.error.empty' };
  const validChars = [...code].every((char) => CODE_ALPHABET.includes(char));
  if (code.length !== CODE_LENGTH || !validChars) return { error: 'join.error.format' };
  return { code };
}

/** Kodas iš QR nuorodos (/mokinys?kodas=K7B4QX) arba tuščias tekstas. */
export function codeFromUrl(search = globalThis.location?.search ?? '') {
  return normalizeCode(new URLSearchParams(search).get('kodas') ?? '');
}

/** Mokinio klasė iš serverio { id, name, description, teacher } arba null. */
export async function fetchMyClass(fetcher = globalThis.fetch) {
  try {
    const response = await fetcher('/api/mokinys/klase.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return data.class ?? null;
  } catch {
    return null;
  }
}

/** Prisijungia prie klasės. Grąžina { klass } arba { error: 'i18n raktas' }. */
export async function joinClass(code, post = postJson) {
  try {
    const { data } = await post('/api/mokinys/klase.php', { code });
    if (data.ok && data.class) return { klass: data.class };
    return { error: data.errors?.code ?? data.error ?? 'join.error.failed' };
  } catch {
    return { error: 'join.error.failed' };
  }
}

/** Būsimos mokytojo veiklos šiai klasei, artimiausios pirmos. Praėjusių nerodome. */
export function upcomingClassActivities(classId, activities, today) {
  return activities
    .filter((a) => a.classIds.includes(classId) && a.date >= today && !a.cancelled)
    .sort((a, b) => a.date.localeCompare(b.date));
}
