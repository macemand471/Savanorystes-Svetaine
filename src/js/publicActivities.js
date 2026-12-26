// Viešos veiklos iš duomenų bazės (/api/veiklos.php): veiklų puslapiui ir pagrindinio puslapio
// žemėlapiui. Serveris grąžina tik patvirtintų organizacijų paskelbtas, dar neprasidėjusias veiklas.

/**
 * Serverio veikla → forma, kurią naudoja bilietai, kortelės ir filtrai.
 * Organizacija veiklą rašo viena kalba, todėl tas pats tekstas rodomas ir LT, ir EN.
 */
export function toOpportunity(activity) {
  return {
    ...activity,
    title: { lt: activity.title, en: activity.title },
    description: { lt: activity.description, en: activity.description },
    verified: true, // serveris rodo tik patvirtintų organizacijų veiklas
  };
}

/** Visos viešos veiklos. Grąžina sąrašą arba null, jei serveris nepasiekiamas. */
export async function fetchPublicActivities() {
  try {
    const response = await fetch('/api/veiklos.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data.activities) ? data.activities.map(toOpportunity) : null;
  } catch {
    return null;
  }
}
