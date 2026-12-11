// Prisijungimo pagalbininkai: užklausos su CSRF žetonu, kas prisijungęs, atsijungimas.
// Pačios teisės visada tikrinamos serveryje (public/api/_lib/auth.php) – čia tik sąsaja.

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

/** Atjungia ir grąžina, ar pavyko. */
export async function logOut() {
  try {
    const { data } = await postJson('/api/atsijungti.php', {});
    return data.ok === true;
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
  if (value.startsWith('//') || value.includes('\\')) return '/';
  return value;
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
 * Klasę kuria tik prisijungęs mokytojas savo erdvėje (/mokytojas).
 * Neprisijungusį mygtukas veda į prisijungimą, o po jo – į mokytojo erdvę.
 */
export function createClassHref(user) {
  return user?.role === 'teacher' ? '/mokytojas' : '/prisijungti?next=%2Fmokytojas';
}
