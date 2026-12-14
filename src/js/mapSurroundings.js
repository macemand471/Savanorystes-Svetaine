// Apylinkės aplink Vilnių žemėlapyje. Už miesto ribos neturime (ir nerodome) tikrų detalių,
// todėl vietoj tuščio tamsaus ploto nupiešiame supaprastintą „kraštovaizdį“: miškų ir laukų dėmes,
// tolyn tekančias upes, pagrindinius kelius ir kaimų dėmeles. Viskas blankiau nei mieste,
// be pavadinimų ir pastatų, kad būtų aišku: tai tik fonas, o veiklos – mieste.
// Dėmės sugeneruojamos iš fiksuoto „sėklos“ skaičiaus, todėl kiekvieną kartą atrodo vienodai.
import { pointInRing, ringBounds } from './cityData.js';

// Spalvos – vos šviesesnės už žemėlapio foną (#1b2310), kad apylinkės nekonkuruotų su miestu.
const SURROUNDINGS_COLORS = {
  field: '#1f2914',
  forest: '#243019',
  village: '#2c3523',
  water: '#2a4249',
  road: '#414d30',
};

// Kur upės išteka iš miesto ir kuria kryptimi teka toliau (laipsniais: 0 – į rytus, 90 – į šiaurę).
// Taškai ir `start` (kryptis ties miesto riba) – upių galai faile vilnius-3d.json, kad upė tęstųsi sklandžiai.
// `width` – plotis, palyginus su Nerimi mieste.
const RIVER_EXITS = [
  { at: [25.3693, 54.8281], start: 44, heading: 40, width: 1 }, // Neris atiteka nuo Nemenčinės
  { at: [25.0706, 54.6931], start: 95, heading: 190, width: 1 }, // Neris teka link Vievio
  { at: [25.486, 54.6881], start: -8, heading: -10, width: 0.35 }, // Vilnia atiteka iš rytų
];

// Pagrindiniai keliai iš miesto (apytiksliai: kur kerta miesto ribą ir kuria kryptimi eina).
const ROAD_EXITS = [
  { near: [25.05, 54.665], heading: 200 }, // A1 į Kauną
  { near: [25.07, 54.6], heading: 225 }, // A16 į Prienus
  { near: [25.25, 54.575], heading: 260 }, // A4 į Varėną
  { near: [25.48, 54.655], heading: -20 }, // A3 į Minską
  { near: [25.42, 54.8], heading: 50 }, // į Nemenčinę
  { near: [25.3, 54.832], heading: 80 }, // A14 į Uteną
  { near: [25.19, 54.79], heading: 100 }, // A2 į Panevėžį
];

// Kiek už miesto kraštų dar piešiame apylinkes (laipsniais). Daugiau nei žemėlapį galima pastumti.
const AREA_MARGIN = { lng: 0.6, lat: 0.35 };

// Ilgumos laipsnis Vilniuje trumpesnis už platumos (~0,58 karto), todėl kryptis taisome šiuo skaičiumi.
const LNG_SCALE = 1 / Math.cos((54.69 * Math.PI) / 180);

/** Paprastas atsitiktinių skaičių generatorius su sėkla (mulberry32): tie patys skaičiai kas kartą. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Žingsnis kryptimi `heading` (laipsniais) `distance` platumos laipsnių atstumu. */
function step([lng, lat], heading, distance) {
  const angle = (heading * Math.PI) / 180;
  return [lng + Math.cos(angle) * distance * LNG_SCALE, lat + Math.sin(angle) * distance];
}

/** Netaisyklinga dėmė (miško ar lauko forma) aplink `center`: apskritimas su „banguotu“ kraštu. */
function blob(center, radius, random) {
  const points = 14;
  const wobble = Array.from({ length: 3 }, () => random() * Math.PI * 2);
  const ring = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const r =
      radius *
      (1 +
        0.25 * Math.sin(2 * angle + wobble[0]) +
        0.15 * Math.sin(3 * angle + wobble[1]) +
        0.1 * Math.sin(5 * angle + wobble[2]));
    ring.push([center[0] + Math.cos(angle) * r * LNG_SCALE, center[1] + Math.sin(angle) * r]);
  }
  ring.push(ring[0]); // žiedas uždaromas tuo pačiu tašku
  return ring;
}

/** Ar bent vienas dėmės taškas patenka į miestą (tada ji uždengtų tikrą žemėlapį). */
function touchesCity(ring, city, box) {
  const [[west, south], [east, north]] = box;
  return ring.some(
    ([lng, lat]) =>
      lng > west && lng < east && lat > south && lat < north && pointInRing(lng, lat, city),
  );
}

/** Dėmė, kuri neužlenda į miestą: jei užlenda – mažiname. Jei nepavyksta – null. */
function blobOutsideCity(center, radius, random, city, box) {
  for (let r = radius; r > radius * 0.3; r *= 0.7) {
    const ring = blob(center, r, random);
    if (!touchesCity(ring, city, box)) return ring;
  }
  return null;
}

/**
 * Vingiuota linija (upė ar kelias) nuo `start` kryptimi `heading`.
 * `startHeading` – kryptis pradžioje: linija pamažu pasisuka į `heading`.
 */
function wanderingLine(start, heading, length, turn, random, startHeading = heading) {
  const line = [start];
  let direction = startHeading;
  let point = start;
  for (let travelled = 0; travelled < length; travelled += 0.01) {
    direction += (random() - 0.5) * turn;
    direction += (heading - direction) * 0.15; // neleidžiame nukrypti per toli nuo krypties
    point = step(point, direction, 0.01);
    line.push(point);
  }
  return line;
}

/** Miesto ribos taškas, artimiausias `near` (ten prasideda kelias). */
function nearestEdgePoint(near, city) {
  let best = city[0];
  let bestDistance = Infinity;
  for (const point of city) {
    const distance = Math.hypot((point[0] - near[0]) / LNG_SCALE, point[1] - near[1]);
    if (distance < bestDistance) [best, bestDistance] = [point, distance];
  }
  return best;
}

const featureCollection = (features) => ({ type: 'FeatureCollection', features });
const polygon = (ring, kind) => ({
  type: 'Feature',
  properties: { kind },
  geometry: { type: 'Polygon', coordinates: [ring] },
});
const lineFeature = (coordinates, width = 1) => ({
  type: 'Feature',
  properties: { width },
  geometry: { type: 'LineString', coordinates },
});

/**
 * Sugeneruoja apylinkių duomenis (GeoJSON) aplink miesto ribą `outline`:
 * { areas: miškai, laukai ir kaimai, rivers: upės, roads: keliai }.
 */
export function buildSurroundings(outline) {
  const city = outline.coordinates[0];
  const box = ringBounds(city);
  const [[west, south], [east, north]] = box;
  const random = seededRandom(2026);
  const areas = [];

  // Miškai ir laukai: tinklelis per visas apylinkes, kiekvienoje langelio vietoje – dėmė (arba ne).
  const cell = 0.022; // langelio dydis (platumos laipsniais, ~2,4 km)
  for (let lat = south - AREA_MARGIN.lat; lat < north + AREA_MARGIN.lat; lat += cell) {
    for (let lng = west - AREA_MARGIN.lng; lng < east + AREA_MARGIN.lng; lng += cell * LNG_SCALE) {
      const center = [lng + (random() - 0.5) * cell * LNG_SCALE, lat + (random() - 0.5) * cell];
      const chance = random();
      if (chance > 0.72) continue; // kai kur paliekame tuščią žemę
      const kind = chance < 0.38 ? 'forest' : 'field';
      const ring = blobOutsideCity(center, cell * (0.3 + random() * 0.6), random, city, box);
      if (ring) areas.push(polygon(ring, kind));
    }
  }

  // Keliai, o prie jų – kaimų dėmelės.
  const roads = ROAD_EXITS.map(({ near, heading }) => {
    const line = wanderingLine(nearestEdgePoint(near, city), heading, 0.5, 14, random);
    for (const at of [0.3, 0.55, 0.85]) {
      const center = line[Math.floor(line.length * at)];
      const ring = blobOutsideCity(center, 0.006 + random() * 0.006, random, city, box);
      if (ring) areas.push(polygon(ring, 'village'));
    }
    return lineFeature(line);
  });

  const rivers = RIVER_EXITS.map(({ at, start, heading, width }) =>
    lineFeature(wanderingLine(at, heading, 0.6, 40, random, start), width),
  );

  return {
    areas: featureCollection(areas),
    rivers: featureCollection(rivers),
    roads: featureCollection(roads),
  };
}

/**
 * MapLibre šaltiniai ir sluoksniai apylinkėms. Sluoksnius dedame po miesto duomenimis
 * (iškart virš fono ar uždangos), todėl jie niekada neuždengia paties miesto.
 */
export function surroundingsStyle(outline) {
  const data = buildSurroundings(outline);
  const source = (geojson) => ({ type: 'geojson', data: geojson });
  const area = (kind) => ({
    id: `surroundings-${kind}`,
    type: 'fill',
    source: 'surroundings-areas',
    filter: ['==', ['get', 'kind'], kind],
    paint: { 'fill-color': SURROUNDINGS_COLORS[kind], 'fill-antialias': true },
  });
  return {
    sources: {
      'surroundings-areas': source(data.areas),
      'surroundings-rivers': source(data.rivers),
      'surroundings-roads': source(data.roads),
    },
    layers: [
      area('field'),
      area('forest'),
      area('village'),
      {
        id: 'surroundings-rivers',
        type: 'line',
        source: 'surroundings-rivers',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        // Tokio pat pločio kaip Neris mieste (cityMap.js), kad upė nesusiaurėtų ties riba.
        paint: {
          'line-color': SURROUNDINGS_COLORS.water,
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            10,
            ['*', ['get', 'width'], 3],
            16,
            ['*', ['get', 'width'], 60],
          ],
        },
      },
      {
        id: 'surroundings-roads',
        type: 'line',
        source: 'surroundings-roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': SURROUNDINGS_COLORS.road,
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, 1.4, 15, 11],
        },
      },
    ],
  };
}

/** Įdeda apylinkes į MapLibre stilių iškart po sluoksniu `afterId`. */
export function addSurroundings(style, outline, afterId) {
  const { sources, layers } = surroundingsStyle(outline);
  Object.assign(style.sources, sources);
  const at = style.layers.findIndex((layer) => layer.id === afterId) + 1;
  style.layers.splice(at, 0, ...layers);
  return style;
}
