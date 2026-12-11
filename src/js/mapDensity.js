// Rajonų žemėlapio „tankis“: kuo daugiau veiklų rajone, tuo tamsesnė jo spalva.
// Spalvos – CSS kintamieji --map-density-0 ... --map-density-4 faile home.css.

/** Kiek spalvų lygių turi žemėlapis (0 – nėra veiklų, 4 – daugiausia). */
export const DENSITY_LEVELS = 5;

/** Suskaičiuoja, kiek veiklų yra kiekviename rajone: { antakalnis: 3, ... }. */
export function countByDistrict(items) {
  const counts = {};
  for (const item of items) {
    if (item.district) counts[item.district] = (counts[item.district] ?? 0) + 1;
  }
  return counts;
}

/**
 * Rajono spalvos lygis pagal veiklų skaičių, lyginant su rajonu, kuriame veiklų daugiausia.
 * 0 – veiklų nėra, 1–4 – kuo daugiau, tuo tamsesnis (daugiausia turintis rajonas visada 4).
 */
export function densityLevel(count, max) {
  if (!count || !max) return 0;
  return Math.max(1, Math.ceil((count / max) * (DENSITY_LEVELS - 1)));
}
