// Organizacijos valandų tvirtinimas (/organizacija/valandos): duomenys iš serverio ir skaičiavimai.
// Teises tikrina serveris: organizacija mato ir tvirtina tik savo veiklų dalyvius,
// o tvirtinti gali tik komandos patvirtinta organizacija.
import { postJson } from './auth.js';
import { todayIso } from './layout.js';

/**
 * Įvykusios organizacijos veiklos su dalyviais.
 * Grąžina { activities, needsMigration, needsRules } arba null, jei serveris nepasiekiamas.
 */
export async function fetchHours() {
  try {
    const response = await fetch('/api/organizacija/valandos.php', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    return {
      activities: data.activities ?? [],
      needsMigration: data.needsMigration === true,
      // Organizacija dar nesutiko su tvirtinimo taisyklėmis – prieš pirmą patvirtinimą parodysime langą.
      needsRules: data.needsRules === true,
    };
  } catch {
    return null;
  }
}

/**
 * Viena organizacijos veikla su dalyviais (/organizacija/veikla?id=5).
 * Grąžina { activity, hidden, canDecide, needsRules } (dalyviai – activity.participants),
 * 'notFound', jei tokios veiklos ši organizacija neturi, arba null, jei serveris nepasiekiamas.
 */
export async function fetchActivityPeople(id) {
  try {
    const response = await fetch(`/api/organizacija/dalyviai.php?id=${id}`, {
      credentials: 'same-origin',
    });
    if (response.status === 404) return 'notFound';
    if (!response.ok) return null;
    const data = await response.json();
    return {
      activity: { ...data.activity, participants: data.participants ?? [] },
      hidden: data.hidden ?? null,
      canDecide: data.canDecide === true,
      needsRules: data.needsRules === true,
    };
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

/** Organizacija sutinka su tvirtinimo taisyklėmis. Grąžina, ar serveris tai įrašė. */
export async function acceptRules() {
  try {
    const { status } = await postJson('/api/organizacija/taisykles.php', { accept: true });
    return status === 200;
  } catch {
    return false;
  }
}

/** Sprendimo laikas vartotojo laiku: { date: '2026-12-23', time: '14:41' } (serveris siunčia UTC). */
export function decisionTime(iso) {
  const at = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return { date: todayIso(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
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

/** Pakeičia vieno dalyvio būseną vietoje. decision – { at, by } iš serverio arba null (atšaukus). */
export function applyDecision(activities, participantId, status, decision = null) {
  return activities.map((activity) => ({
    ...activity,
    participants: activity.participants.map((person) =>
      person.id === participantId
        ? { ...person, status, hours: status === 'confirmed' ? activity.hours : null, decision }
        : person,
    ),
  }));
}
