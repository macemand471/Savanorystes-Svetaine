// Mokinio registracija į veiklas: užklausos serveriui ir sprendimas, ką rodyti prie veiklos.
// Teisės (ar mokinys, ar yra sutikimas, ar liko vietų) visada tikrinamos serveryje
// (public/api/mokinys/registracija.php) – čia tik sąsaja.
import { askToLogin, postJson, studentActivityPath } from './auth.js';

/**
 * Ką mokinys gali daryti su veikla:
 *  - 'guest'        – neprisijungęs (mygtukas veda į registraciją)
 *  - 'other'        – prisijungęs ne mokinys (užsirašyti negali)
 *  - 'needsEmail'   – mokinys, bet dar nepatvirtino el. pašto (paskyra neveikia)
 *  - 'needsConsent' – mokinys, bet tėvai dar nedavė sutikimo
 *  - 'needsClass'   – jaunesnis nei 14 m. mokinys, tėvai sutiko, bet jis dar ne patvirtinto mokytojo klasėje
 *  - 'registered'   – jau užsirašęs (gali atsisakyti)
 *  - 'full'         – vietų nebeliko
 *  - 'open'         – gali užsirašyti
 */
export function signupState(item, user, registeredIds) {
  if (!user) return 'guest';
  if (user.role !== 'student') return 'other';
  if (user.emailBlocked) return 'needsEmail';
  if (registeredIds.has(item.id)) return 'registered';
  if (user.consent === 'needsClass') return 'needsClass';
  if (user.consent !== 'ok') return 'needsConsent';
  if ((item.spotsLeft ?? item.spots) <= 0) return 'full';
  return 'open';
}

/** Mokinio veiklos (į kurias užsirašė) arba null, jei nepavyko gauti. */
export async function fetchMyActivities() {
  try {
    const response = await fetch('/api/mokinys/veiklos.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data.activities) ? data.activities : null;
  } catch {
    return null;
  }
}

/**
 * Būsimų organizacijų veiklų, į kurias mokinys užsirašęs, ID rinkinys.
 * Mokyklos veiklų (source 'school') ID – iš kitos lentelės, todėl jų čia nemaišome.
 */
export function upcomingRegisteredIds(activities) {
  return new Set(
    (activities ?? [])
      .filter((a) => a.upcoming && a.status === 'registered' && a.source !== 'school')
      .map((a) => a.id),
  );
}

/**
 * Užsirašo ('register') arba atsisako ('cancel'). Grąžina { ok, spotsLeft } arba
 * { ok: false, error: 'i18n raktas' }.
 */
export async function changeSignup(activityId, action) {
  try {
    const { data } = await postJson('/api/mokinys/registracija.php', { action, activityId });
    if (data.ok) return { ok: true, spotsLeft: data.spotsLeft };
    if (askToLogin(data, studentActivityPath(activityId)))
      return { ok: false, error: 'signup.loginExpired' };
    const known = [
      'signup.full',
      'signup.closed',
      'signup.needsEmail',
      'signup.needsConsent',
      'signup.needsClass',
    ];
    return { ok: false, error: known.includes(data.error) ? data.error : 'signup.failed' };
  } catch {
    return { ok: false, error: 'signup.failed' };
  }
}

/**
 * Kiek valandų mokiniui privaloma: klasės norma, kurią nustatė mokytojas.
 * Kol mokinys neprisijungęs prie klasės – numatyta (fallback) norma.
 */
export function requiredHoursFor(klass, fallback) {
  const hours = Number(klass?.requiredHours);
  return hours > 0 ? hours : fallback;
}

/**
 * Mokinio valandos iš jo veiklų: patvirtintos (confirmed) ir laukiančios patvirtinimo
 * (įvykusios, bet organizacija dar nepatvirtino). Būsimos ir atmestos neskaičiuojamos.
 */
export function hoursFromActivities(activities) {
  let confirmed = 0;
  let pending = 0;
  for (const a of activities ?? []) {
    // Į normą – tik einamųjų mokslo metų valandos (serveris pažymi currentYear: false senesnes).
    if (a.status === 'confirmed' && a.currentYear !== false) confirmed += a.hours;
    else if (a.status === 'registered' && !a.upcoming && !a.cancelled) pending += a.hours;
  }
  return { confirmed, pending };
}
