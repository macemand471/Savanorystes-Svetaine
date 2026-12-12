// Iš public/zemelapis/vilnius-3d.json ištraukia Vilniaus miesto savivaldybės ribą ir įrašo ją
// mažu GeoJSON failu public/zemelapis/vilniaus-ribos.json. Ją naudoja mokinio žemėlapis:
// viskas už miesto ribos uždengiama, o pastatai ir užrašai ten nerodomi.
// Paleisti (tik pasikeitus vilnius-3d.json): node scripts/miesto-ribos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { readLines, toLngLat } from '../src/js/cityData.js';

const SOURCE = 'public/zemelapis/vilnius-3d.json';
const TARGET = 'public/zemelapis/vilniaus-ribos.json';
const TOLERANCE = 40; // metrais: tiek ribą galima „ištiesinti“ (mažiau taškų, greitesnis žemėlapis)

/** Atstumas nuo taško p iki atkarpos a–b (metrais). */
function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length2 = dx * dx + dz * dz;
  const t = length2
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length2))
    : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}

/** Douglas–Peucker: palieka tik tuos taškus, be kurių linija pasikeistų daugiau nei TOLERANCE. */
function simplify(points) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop();
    let farthest = -1;
    let max = TOLERANCE;
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(points[i], points[from], points[to]);
      if (d > max) [max, farthest] = [d, i];
    }
    if (farthest > 0) {
      keep[farthest] = 1;
      stack.push([from, farthest], [farthest, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const data = JSON.parse(readFileSync(SOURCE, 'utf8'));
const { v, n } = readLines(data.city);
// Ilgiausia linija – miesto riba (kitos, jei yra, – maži gabaliukai).
let start = 0;
let best = { start: 0, count: 0 };
for (const count of n) {
  if (count > best.count) best = { start, count };
  start += count;
}
const points = [];
for (let i = best.start; i < best.start + best.count; i++) points.push([v[2 * i], v[2 * i + 1]]);
if (points[0].join() !== points.at(-1).join()) points.push(points[0]); // uždarome žiedą

const ring = simplify(points).map(([x, z]) => toLngLat(x, z).map((c) => Number(c.toFixed(5))));
const geojson = { type: 'Polygon', coordinates: [ring] };
writeFileSync(TARGET, `${JSON.stringify(geojson)}\n`);
console.log(`${TARGET}: ${points.length} -> ${ring.length} taškų`);
