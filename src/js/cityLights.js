// Pagrindinio puslapio 3D maketo žiburiai: kiekviename rajone 1–2 vietose lėtai įsižiebia ir prigęsta
// keli pastatai. Jie rodo, kad veiklų yra visame mieste. Tai tik dekoracija, ne tikros veiklos.

// Rajonai, kuriuose dedame po 2 žiburius (kituose – po 1).
const BUSY_DISTRICTS = [
  'Naujamiestis',
  'Senamiestis',
  'Žirmūnai',
  'Šnipiškės',
  'Antakalnis',
  'Vilkpėdė',
  'Naujininkai',
  'Lazdynai',
];
const SEARCH_RADIUS = 1100; // metrais nuo rajono vidurio
const MIN_GAP = 1000; // mažiausias atstumas tarp bet kurių dviejų žiburių (metrais)
const MIN_ROOF_AREA = 250; // m², kad žiburio vidurys nebūtų mažas namelis
const RADIUS = [190, 280]; // kokiu spinduliu (metrais) aplink vidurį šviečia pastatai

/** Atsitiktiniai skaičiai su sėkla: kiekvieną kartą tie patys žiburiai. */
function seededRandom(seed) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * Parenka žiburių vietas. spots – pastatai [x, z, plotas], districts – [{ name, p: [x, z] }].
 * Grąžina [{ p: [x, z], radius, phase: 0…1 }]; phase – kad visi žiburiai neįsižiebtų kartu.
 */
export function pickLights(spots, districts, seed = 7) {
  const random = seededRandom(seed);
  const lights = [];
  const farFromOthers = (x, z) =>
    lights.every((d) => Math.hypot(d.p[0] - x, d.p[1] - z) >= MIN_GAP);

  for (const { name, p: center } of districts) {
    const want = BUSY_DISTRICTS.includes(name) ? 2 : 1;
    const candidates = spots
      .filter(
        (s) =>
          s[2] > MIN_ROOF_AREA && Math.hypot(s[0] - center[0], s[1] - center[1]) < SEARCH_RADIUS,
      )
      .map((s) => ({ s, order: random() }))
      .sort((a, b) => a.order - b.order);
    let placed = 0;
    for (const { s } of candidates) {
      if (placed >= want) break;
      if (!farFromOthers(s[0], s[1])) continue;
      const radius = RADIUS[0] + random() * (RADIUS[1] - RADIUS[0]);
      lights.push({ p: [s[0], s[1]], radius, phase: random() });
      placed++;
    }
  }
  return lights;
}

/**
 * Kiek pastatas, kurio vidurys (x, z), priklauso žiburiui: [stiprumas 0…1, phase 0…1].
 * Žiburio viduryje – 1, į kraštą silpnėja iki 0.
 */
export function lightAt(x, z, lights) {
  for (const { p, radius, phase } of lights) {
    const share = Math.hypot(p[0] - x, p[1] - z) / radius;
    if (share < 1) return [Math.min(1, (1 - share) / 0.45), phase];
  }
  return [0, 0];
}
