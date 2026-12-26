// Neveiklumo terminas: serveris atjungia po 2 val. be veiksmų (SESSION_IDLE_SECONDS, _lib/session.php).
// Atidaryta erdvė kas kelias minutes pasitikrina, ar dar prisijungta, kad mokinių duomenys neliktų
// ekrane bendrame kompiuteryje, o ilgai pildančio formą vartotojo serveris neatjungtų.

export const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchmove'];

/**
 * Ar serveris tikrai atsakė, kad niekas neprisijungęs. Dingus ryšiui – false, kad puslapis neišmestų be reikalo.
 * `active` – ar vartotojas nuo praėjusio karto ką nors darė: tik tada terminas pratęsiamas.
 */
export async function sessionEnded(active) {
  try {
    const response = await fetch(`/api/vartotojas.php${active ? '' : '?tyliai=1'}`, {
      credentials: 'same-origin',
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data.ok === true && data.user === null;
  } catch {
    return false;
  }
}

/** Tikrina kas 5 min. ir grįžus į kortelę. Pasibaigus sesijai kviečia `onEnd`. */
export function setupSessionCheck(onEnd) {
  let active = false;
  for (const name of ACTIVITY_EVENTS) {
    document.addEventListener(name, () => (active = true), { passive: true, capture: true });
  }
  const check = async () => {
    const wasActive = active;
    active = false;
    if (await sessionEnded(wasActive)) onEnd();
  };
  setInterval(check, CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}
