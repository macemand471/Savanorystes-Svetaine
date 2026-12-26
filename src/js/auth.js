// Prisijungimo pagalbininkai: užklausos su CSRF žetonu, kas prisijungęs, atsijungimas.
// Pačios teisės visada tikrinamos serveryje (public/api/_lib/auth.php) – čia tik sąsaja.

import { SAVED_ACTIVITIES_KEY, browserStorage } from './storage.js';

/**
 * Siunčia JSON į /api/... su nauju CSRF žetonu. Grąžina { status, data }.
 * Žetoną imame kiekvieną kartą, nes po prisijungimo ar atsijungimo sesija pasikeičia.
 */
export async function postJson(path, body) {
  const tokenResponse = await fetch('/api/csrf.php', { credentials: 'same-origin' });
  if (!tokenResponse.ok) throw new Error('csrf');
  const { token } = await tokenResponse.json();
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

/**
 * Jei serveris atsakė, kad prisijungimo laikas baigėsi, atidaro prisijungimą, o po jo – `next`.
 * Grąžina, ar taip buvo. Tik ten, kur puslapyje nėra neišsaugotų laukų.
 */
export function askToLogin(data, next, open = (url) => globalThis.location.assign(url)) {
  if (data.error !== 'login') return false;
  open(`/prisijungti?next=${encodeURIComponent(next)}`);
  return true;
}

/** Prisijungęs vartotojas { firstName, lastName, role } arba null (taip pat, jei serveris nepasiekiamas). */
export async function fetchCurrentUser() {
  try {
    const response = await fetch('/api/vartotojas.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return data.user ?? null;
  } catch {
    return null;
  }
}

/**
 * Atjungia ir grąžina, ar pavyko. Kartu išvalo šioje naršyklėje pažymėtas veiklas,
 * kad mokyklos kompiuteryje jų nerastų kitas mokinys.
 */
export async function logOut() {
  try {
    const { data } = await postJson('/api/atsijungti.php', {});
    if (data.ok !== true) return false;
    browserStorage().removeItem(SAVED_ACTIVITIES_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Kur nukreipti po prisijungimo (pvz. /prisijungti?next=/mokytojams).
 * Leidžiame tik savo svetainės adresus („/kelias“), kad nuoroda negalėtų nuvesti į svetimą svetainę.
 */
export function safeNextPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  // Tikriname taip, kaip adresą supras naršyklė: „//blogas.lt“, „/\blogas.lt“ ar „/<tabuliacija>/blogas.lt“
  // jai yra kita svetainė.
  const home = 'https://voluntis.lt';
  try {
    return new URL(value, home).origin === home ? value : '/';
  } catch {
    return '/';
  }
}

/**
 * Klasės kodas, jei mokinys atėjo per mokytojo QR kodą ir buvo nukreiptas prisijungti
 * (next = „/mokinys?kodas=K7B4QX“). Kitu atveju – tuščias tekstas.
 */
export function classCodeFromNext(next) {
  const path = safeNextPath(next);
  const [pathname, query = ''] = path.split('?');
  // /mokinys ir /mokinys/ – tas pats puslapis (serveris kartais prideda pasvirąjį brūkšnį).
  if (pathname !== '/mokinys' && pathname !== '/mokinys/') return '';
  return (new URLSearchParams(query).get('kodas') ?? '').toUpperCase().replace(/[\s-]/g, '');
}

/** Veikla mokinio erdvėje: čia grįžta svečias, kuris norėjo užsirašyti ir pirma turėjo prisijungti. */
export function studentActivityPath(activityId) {
  return `/mokinys/veiklos?veikla=${activityId}`;
}

/**
 * Nuoroda į registraciją. Jei po jos reikia grįžti į mokinio erdvę (klasės QR kodas, pasirinkta veikla),
 * registracija gauna tą patį next ir iškart pažymėtą rolę „mokinys“.
 */
export function registerHref(next) {
  if (!/^\/mokinys([/?]|$)/.test(safeNextPath(next))) return '/registracija';
  return `/registracija?role=student&next=${encodeURIComponent(safeNextPath(next))}`;
}

/**
 * Mokyklos pavadinimas iš kvietimo laiško (/registracija?role=teacher&school=...), kitaip – tuščias tekstas.
 * Nuorodą gali sukurti bet kas, todėl pavadinimas tik įrašomas į lauką: mokytoją vis tiek tvirtina mokykla.
 */
export function invitedSchool(search) {
  const params = new URLSearchParams(search);
  if (params.get('role') !== 'teacher') return '';
  return (params.get('school') ?? '').trim().slice(0, 150);
}

/**
 * Kur eiti ką tik užsiregistravus: į next, jei jis yra tos rolės erdvėje
 * (pvz. mokinys – „/mokinys?kodas=K7B4QX“), kitaip – į rolės pradžią.
 */
export function afterRegisterPath(role, next) {
  const home = homeFor({ role });
  if (typeof next !== 'string' || home === '/') return home;
  const path = safeNextPath(next);
  const inHome = path === home || path.startsWith(`${home}?`) || path.startsWith(`${home}/`);
  return inHome ? path : home;
}

/** Kur vartotojas patenka po prisijungimo, jei nenurodyta kitaip: mokinys, mokytojas, mokykla, organizacija ir admin – į savo erdvę. */
export function homeFor(user) {
  if (user?.role === 'student') return '/mokinys';
  if (user?.role === 'teacher') return '/mokytojas';
  if (user?.role === 'school') return '/mokykla';
  if (user?.role === 'organization') return '/organizacija';
  if (user?.role === 'admin') return '/admin';
  return '/';
}

/**
 * Kur nukreipti prisijungusį, atidariusį pagrindinį puslapį: iškart į jo skydelį.
 * Grąžina null (lieka pagrindiniame), jei jis neprisijungęs arba atėjo paspaudęs nuorodą pačioje
 * svetainėje (pvz. „Pagrindinis puslapis“ meniu ar logotipą) – kitaip jo niekada nepamatytų.
 * `referrer` – document.referrer: tuščias, kai adresas įrašytas ranka ar atidarytas iš žymelių.
 */
export function homeRedirect(user, referrer, origin) {
  const home = homeFor(user);
  if (home === '/') return null;
  const cameFromSite = referrer !== '' && new URL(referrer).origin === origin;
  return cameFromSite ? null : home;
}

/** Mokytojus kviečia tik prisijungusi mokykla savo erdvėje. Kitus nuoroda pirmiausia veda prisijungti. */
export function inviteTeacherHref(user) {
  return user?.role === 'school'
    ? '/mokykla#mokytojai'
    : '/prisijungti?next=%2Fmokykla%23mokytojai';
}

/**
 * Klasę kuria tik prisijungęs mokytojas savo erdvėje (/mokytojas).
 * Neprisijungusį mygtukas veda į prisijungimą, o po jo – į mokytojo erdvę.
 */
export function createClassHref(user) {
  return user?.role === 'teacher' ? '/mokytojas' : '/prisijungti?next=%2Fmokytojas';
}
