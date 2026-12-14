// Pagrindinio puslapio 3D maketo pulsuojantys taškai: po 1–2 ant pastatų stogų kiekviename rajone.
// Jie rodo, kad veiklų yra visame mieste. Tai tik dekoracija, ne tikros veiklos.

// Rajonai, kuriuose dedame po 2 taškus (kituose – po 1).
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
const MIN_GAP = 1000; // mažiausias atstumas tarp bet kurių dviejų taškų (metrais)
const MIN_ROOF_AREA = 250; // m², kad taškas nebūtų ant mažo namelio
const PULSE_SECONDS = 4.8; // vieno pulso trukmė (lėtai)

/** Atsitiktiniai skaičiai su sėkla: kiekvieną kartą tie patys taškai. */
function seededRandom(seed) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * Parenka taškus. spots – pastatai [x, z, aukštis, plotas], districts – [{ name, p: [x, z] }].
 * Grąžina [{ p: [x, z], h: aukštis, phase, speed }].
 */
export function pickDots(spots, districts, seed = 7) {
  const random = seededRandom(seed);
  const dots = [];
  const farFromOthers = (x, z) => dots.every((d) => Math.hypot(d.p[0] - x, d.p[1] - z) >= MIN_GAP);

  for (const { name, p: center } of districts) {
    const want = BUSY_DISTRICTS.includes(name) ? 2 : 1;
    const candidates = spots
      .filter(
        (s) =>
          s[3] > MIN_ROOF_AREA && Math.hypot(s[0] - center[0], s[1] - center[1]) < SEARCH_RADIUS,
      )
      .map((s) => ({ s, order: random() }))
      .sort((a, b) => a.order - b.order);
    let placed = 0;
    for (const { s } of candidates) {
      if (placed >= want) break;
      if (!farFromOthers(s[0], s[1])) continue;
      dots.push({ p: [s[0], s[1]], h: s[2], phase: random() * 6, speed: 0.85 + random() * 0.3 });
      placed++;
    }
  }
  return dots;
}

/**
 * Nupiešia taškus. project(p, y) -> [x, y, ryškumas 0…1] ekrane arba null.
 * still = true (sumažintas judesys) – taškai be žiedų.
 */
export function drawDots(ctx, dots, project, { time, appear, roofScale, still }) {
  if (appear <= 0) return;
  for (const dot of dots) {
    const s = project(dot.p, dot.h * roofScale + 2);
    if (!s) continue;
    const alpha = appear * s[2];
    if (alpha <= 0.02) continue;

    // Žiedas plečiasi ir blėsta
    if (!still) {
      const k = ((time * dot.speed + dot.phase) % PULSE_SECONDS) / PULSE_SECONDS;
      const grow = 1 - (1 - k) * (1 - k);
      ctx.beginPath();
      ctx.arc(s[0], s[1], 5 + grow * 22, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(242,183,5,${0.7 * (1 - k) * alpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // Pats taškas su tamsiu kraštu
    ctx.beginPath();
    ctx.arc(s[0], s[1], 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(242,183,5,${alpha})`;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = `rgba(27,35,16,${0.8 * alpha})`;
    ctx.stroke();
  }
}
