// Mokinio 3D žemėlapio logika be naršyklės: kur padėti veiklos smeigtuką, kaip veiklas paversti
// žemėlapio taškais ir kokių sričių bilietėlius rodyti juostelėje. Atskirai, kad būtų lengva testuoti.
import { categories } from '../data/catalog.js';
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

/** Veiklos -> GeoJSON taškai žemėlapiui. `entries` – [{ item, position }], position – [ilguma, platuma]. */
export function activityFeatures(entries) {
  return entries.map(({ item, position }) => ({
    type: 'Feature',
    properties: { id: String(item.id), category: item.category },
    geometry: { type: 'Point', coordinates: position },
  }));
}

/**
 * Kurių sričių veiklų yra grupėje – po vieną bilietėlį juostelėje (katalogo tvarka).
 * `counts` – { social: 2, sport: 1, ... } (MapLibre grupės savybės).
 */
export function categoriesIn(counts) {
  return Object.keys(categories).filter((key) => counts[key] > 0);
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
