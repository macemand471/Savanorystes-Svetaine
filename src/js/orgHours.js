// Organizacijos valandų tvirtinimas (/organizacija/valandos): duomenys iš serverio ir skaičiavimai.
// Teises tikrina serveris: organizacija mato ir tvirtina tik savo veiklų dalyvius,
// o tvirtinti gali tik komandos patvirtinta organizacija.
import { postJson } from './auth.js';

/**
 * Įvykusios organizacijos veiklos su dalyviais.
 * Grąžina { activities, needsMigration } arba null, jei serveris nepasiekiamas.
 */
export async function fetchHours() {
  try {
    const response = await fetch('/api/organizacija/valandos.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return { activities: data.activities ?? [], needsMigration: data.needsMigration === true };
  } catch {
    return null;
  }
}

/**
 * Vienas veiksmas serveryje: 'confirm', 'reject', 'undo' (su { id }) arba 'confirmAll' (su { activityId }).
 * Grąžina { status, data } kaip postJson.
 */
export function sendHoursAction(action, body) {
  return postJson('/api/organizacija/valanda.php', { action, ...body });
}

/** Vienos veiklos dalyvių skaičiai: kiek iš viso, patvirtinta, atmesta ir dar laukia. */
export function activityProgress(activity) {
  const count = (status) => activity.participants.filter((p) => p.status === status).length;
  return {
    total: activity.participants.length,
    confirmed: count('confirmed'),
    rejected: count('rejected'),
    waiting: count('registered'),
  };
}

/** Viso puslapio skaičiai viršuje: laukia patvirtinimo, patvirtinta valandų, įvykusių veiklų. */
export function hoursSummary(activities) {
  let waiting = 0;
  let hours = 0;
  for (const activity of activities) {
    waiting += activityProgress(activity).waiting;
    for (const person of activity.participants) {
      if (person.status === 'confirmed') hours += person.hours ?? 0;
    }
  }
  // Valandos gali būti su puse (2,5), todėl suapvaliname iki dešimtųjų.
  return { waiting, hours: Math.round(hours * 10) / 10, activities: activities.length };
}

/** Tvarka: veiklos, kuriose dar kas nors laukia, viršuje; toliau – naujausios pirmos. */
export function sortHoursActivities(activities) {
  return [...activities].sort(
    (a, b) =>
      Number(activityProgress(b).waiting > 0) - Number(activityProgress(a).waiting > 0) ||
      b.date.localeCompare(a.date) ||
      b.time.localeCompare(a.time),
  );
}

/** Pakeičia vieno dalyvio būseną vietoje (kol laukiame serverio, sąsaja atsinaujina iš karto). */
export function applyDecision(activities, participantId, status) {
  return activities.map((activity) => ({
    ...activity,
    participants: activity.participants.map((person) =>
      person.id === participantId
        ? { ...person, status, hours: status === 'confirmed' ? activity.hours : null }
        : person,
    ),
  }));
}
