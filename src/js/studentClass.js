// Mokinio klasė: prisijungimas prie mokytojo klasės su 6 simbolių kodu (arba QR kodu)
// ir mokytojo sukurtos mokyklos veiklos tai klasei (užsirašymas į jas).
// Klasė ir veiklos saugomos duomenų bazėje; čia – kodo patikra ir užklausos.
import { CODE_ALPHABET } from './progress.js';
import { askToLogin, postJson } from './auth.js';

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

/**
 * Mokinio klasė ir laukiantis prašymas iš serverio:
 * { klass: { id, name, description, teacher } | null, request: { id, name, teacher } | null }.
 * request – klasė, į kurią mokinys prašėsi, bet mokytojas dar nepriėmė.
 */
export async function fetchMyClass(fetcher = globalThis.fetch) {
  const none = { klass: null, request: null };
  try {
    const response = await fetcher('/api/mokinys/klase.php', { credentials: 'same-origin' });
    if (!response.ok) return none;
    const data = await response.json();
    return { klass: data.class ?? null, request: data.request ?? null };
  } catch {
    return none;
  }
}

/**
 * Siunčia klasės kodą. Mokytojas turi priimti prašymą, todėl dažniausiai grįžta request
 * (klasė, kurios prašoma). Grąžina { klass, request } arba { error: 'i18n raktas' }.
 */
export async function joinClass(code, post = postJson) {
  try {
    const { data } = await post('/api/mokinys/klase.php', { code });
    if (data.ok) return { klass: data.class ?? null, request: data.request ?? null };
    if (askToLogin(data, `/mokinys?kodas=${code}`)) return { error: 'signup.loginExpired' };
    return { error: data.errors?.code ?? data.error ?? 'join.error.failed' };
  } catch {
    return { error: 'join.error.failed' };
  }
}

/**
 * Būsimos mokytojo veiklos mokinio klasei (artimiausios pirmos):
 * [{ id, title, date, time, hours, spotsLeft, registered }]. time – „14:30“ arba null. Nepavykus – tuščias sąrašas.
 */
export async function fetchClassActivities(fetcher = globalThis.fetch) {
  try {
    const response = await fetcher('/api/mokinys/mokyklos-veiklos.php', {
      credentials: 'same-origin',
    });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data.activities) ? data.activities : [];
  } catch {
    return [];
  }
}

/**
 * Užsirašo ('register') į mokyklos veiklą arba atsisako ('cancel').
 * Grąžina { ok: true, spotsLeft } arba { ok: false, error: 'i18n raktas' }.
 */
export async function changeSchoolSignup(activityId, action, post = postJson) {
  try {
    const { data } = await post('/api/mokinys/mokyklos-registracija.php', { action, activityId });
    if (data.ok) return { ok: true, spotsLeft: data.spotsLeft };
    if (askToLogin(data, '/mokinys')) return { ok: false, error: 'signup.loginExpired' };
    const known = [
      'signup.full',
      'signup.closed',
      'signup.alreadyDecided',
      'signup.needsEmail',
      'signup.needsConsent',
      'signup.needsClass',
    ];
    return { ok: false, error: known.includes(data.error) ? data.error : 'signup.failed' };
  } catch {
    return { ok: false, error: 'signup.failed' };
  }
}
