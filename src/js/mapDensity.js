// Rajonų žemėlapio „tankis“: kuo daugiau veiklų rajone, tuo tamsesnė jo spalva.
// Spalvos – CSS kintamieji --map-density-0 ... --map-density-5 faile home.css.

/** Nuo kiek veiklų rajonas jau tamsiausias (5 ir daugiau – ta pati spalva). */
export const MAX_DENSITY = 5;

/** Suskaičiuoja, kiek veiklų yra kiekviename rajone: { antakalnis: 3, ... }. */
export function countByDistrict(items) {
  const counts = {};
  for (const item of items) {
    if (item.district) counts[item.district] = (counts[item.district] ?? 0) + 1;
  }
  return counts;
}

/**
 * Rajono spalvos lygis pagal veiklų skaičių: 0 veiklų – šviesiausia spalva (0),
 * 1, 2, 3, 4 veiklos – vis tamsesnė, 5 ir daugiau – tamsiausia (5).
 */
export function densityLevel(count) {
  if (!count || count < 0) return 0;
  return Math.min(count, MAX_DENSITY);
}
