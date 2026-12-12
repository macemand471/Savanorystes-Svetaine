// Mokinio 3D žemėlapio logika be naršyklės: kur padėti veiklos smeigtuką ir kaip sujungti
// arti esančius smeigtukus į vieną burbulą su skaičiumi. Atskirai, kad būtų lengva testuoti.
import { DISTRICT_CENTERS, isInVilnius } from './cityData.js';

/** Iš teksto (pvz. ID) – pastovus skaičius nuo 0 iki 1. Ta pati veikla visada gauna tą patį poslinkį. */
function hashUnit(text) {
  let h = 0;
  for (const char of String(text)) h = (h * 31 + char.charCodeAt(0)) % 100003;
  return h / 100003;
}

/**
 * Veiklos vieta žemėlapyje [ilguma, platuma].
 * Jei organizacija pažymėjo tašką – jis. Jei ne – rajono vidurys su mažu poslinkiu,
 * kad kelios to paties rajono veiklos neuždengtų viena kitos. Nežinomas rajonas – null.
 */
export function activityPosition(item) {
  const lat = Number(item.lat);
  const lng = Number(item.lng);
  if (item.lat != null && item.lng != null && isInVilnius(lat, lng)) return [lng, lat];
  const center = DISTRICT_CENTERS[item.district];
  if (!center) return null;
  const angle = hashUnit(item.id) * 2 * Math.PI;
  const radius = 0.002 + hashUnit(`${item.id}r`) * 0.004; // ~150–450 m
  return [center[1] + Math.cos(angle) * radius * 1.7, center[0] + Math.sin(angle) * radius];
}

/** Ar veikla turi tikslų tašką (ne rajono vidurį). */
export const hasExactPlace = (item) =>
  item.lat != null && item.lng != null && isInVilnius(Number(item.lat), Number(item.lng));

/**
 * Sujungia arti ekrane esančius taškus. `points` – [{ item, x, y }] (x, y – pikseliai ekrane).
 * Grąžina grupes [{ items, x, y }]: x, y – grupės vidurys. Kuo mažiau priartinta, tuo daugiau jungiama.
 */
export function clusterPoints(points, radius = 44) {
  const groups = [];
  for (const point of points) {
    const near = groups.find((g) => Math.hypot(g.x - point.x, g.y - point.y) < radius);
    if (near) {
      near.items.push(point.item);
      const n = near.items.length;
      near.x += (point.x - near.x) / n;
      near.y += (point.y - near.y) / n;
    } else {
      groups.push({ items: [point.item], x: point.x, y: point.y });
    }
  }
  return groups;
}

/** ISO data po `days` dienų nuo `today` („2026-12-12“ + 3 -> „2026-12-15“). */
export function addDays(today, days) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Pavyzdinė veikla -> tokia pati forma kaip tikros veiklos (bilietams). */
export function sampleToActivity(sample, today) {
  return { ...sample, date: addDays(today, sample.daysFromNow), verified: true, sample: true };
}

/** Veiklos, kurių sritis pasirinkta (tuščias sąrašas – visos). */
export function filterByCategories(items, selected) {
  return selected.length ? items.filter((item) => selected.includes(item.category)) : items;
}
