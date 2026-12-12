// Detalaus Vilniaus žemėlapio stilius (MapLibre). Duomenys – plytelės iš OpenStreetMap
// (Protomaps schema: earth, landuse, water, roads, buildings, places, pois),
// kurias sukuria scripts/zemelapis.sh ir kurios laikomos mūsų serveryje
// /zemelapis/plyteles/{z}/{x}/{y}.pbf. Šriftai pavadinimams – /zemelapis/fonts/ (Noto Sans, OFL licencija).
// Spalvos – kaip pagrindinio puslapio 3D makete: tamsiai žalias miestas, kreminiai pastatai.

export const TILES_PATH = '/zemelapis/plyteles';

const C = {
  land: '#1b2310',
  landuse: '#212b15',
  green: '#2b3a1a',
  wood: '#26351a',
  park: '#33461f',
  water: '#2c4a52',
  waterLine: '#3f6670',
  roadMinor: '#3a4628',
  roadMajor: '#5a6b3a',
  roadTop: '#b4c97c',
  rail: '#4d5640',
  buildingLow: '#6f7a55',
  buildingHigh: '#f4f2e6',
  label: '#ecebe0',
  labelMuted: '#c4cbae',
  labelHalo: '#13170d',
  waterLabel: '#9cc3ee',
};

const REGULAR = ['Noto Sans Regular'];
const MEDIUM = ['Noto Sans Medium'];

// Objekto rūšis (senesniuose Protomaps failuose ji vadinosi „pmap:kind“).
const KIND = ['coalesce', ['get', 'kind'], ['get', 'pmap:kind']];

// Lietuviškas pavadinimas, jei yra, kitaip – bendras.
const NAME = ['coalesce', ['get', 'name:lt'], ['get', 'name']];

/** Plotis pagal priartinimą: z – priartinimo lygiai, w – pločiai pikseliais. */
const byZoom = (...pairs) => ['interpolate', ['exponential', 1.6], ['zoom'], ...pairs];

/** Gatvių rūšys (Protomaps „roads“ sluoksnio „kind“). */
const MAJOR = ['highway', 'major_road'];

function roadLayer(id, kinds, color, width, minzoom = 0) {
  return {
    id,
    type: 'line',
    source: 'osm',
    'source-layer': 'roads',
    minzoom,
    filter: ['match', KIND, kinds, true, false],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  };
}

/** Užrašų sluoksnis. Pavadinimai – iš OSM, todėl lietuviški. */
function label(id, sourceLayer, paint, layout, extra = {}) {
  return {
    id,
    type: 'symbol',
    source: 'osm',
    'source-layer': sourceLayer,
    layout: { 'text-field': NAME, 'text-font': REGULAR, 'text-max-width': 8, ...layout },
    paint: { 'text-halo-color': C.labelHalo, 'text-halo-width': 1.6, ...paint },
    ...extra,
  };
}

/** Plotų sluoksnis pagal „kind“ (pvz. parkai, miškai). */
function areaLayer(id, sourceLayer, kinds, color, opacity = 1) {
  return {
    id,
    type: 'fill',
    source: 'osm',
    'source-layer': sourceLayer,
    filter: ['match', KIND, kinds, true, false],
    paint: { 'fill-color': color, 'fill-opacity': opacity },
  };
}

/**
 * Visas stilius. `origin` – svetainės adresas (pvz. https://voluntis.lt): MapLibre reikia pilnų adresų.
 * `bounds` – plytelių ribos [vakarai, pietūs, rytai, šiaurė].
 */
export function detailedStyle(origin, bounds) {
  return {
    version: 8,
    glyphs: `${origin}/zemelapis/fonts/{fontstack}/{range}.pbf`,
    sources: {
      osm: {
        type: 'vector',
        tiles: [`${origin}${TILES_PATH}/{z}/{x}/{y}.pbf`],
        minzoom: 0,
        maxzoom: 15, // toliau priartinus MapLibre pats padidina 15 lygio plyteles
        bounds,
      },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': C.land } },
      areaLayer('residential', 'landuse', ['residential', 'neighbourhood'], C.landuse),
      areaLayer(
        'grass',
        'landuse',
        ['grass', 'grassland', 'meadow', 'farmland', 'allotments', 'cemetery', 'village_green'],
        C.green,
        0.9,
      ),
      areaLayer(
        'wood',
        'landuse',
        ['forest', 'wood', 'scrub', 'nature_reserve', 'protected_area', 'national_park'],
        C.wood,
      ),
      areaLayer(
        'parks',
        'landuse',
        ['park', 'garden', 'playground', 'recreation_ground', 'golf_course'],
        C.park,
        0.9,
      ),
      {
        id: 'water',
        type: 'fill',
        source: 'osm',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': C.water },
      },
      {
        id: 'water-lines',
        type: 'line',
        source: 'osm',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'LineString'],
        paint: { 'line-color': C.waterLine, 'line-width': byZoom(10, 0.5, 16, 3) },
      },
      {
        id: 'paths',
        type: 'line',
        source: 'osm',
        'source-layer': 'roads',
        minzoom: 14,
        filter: ['==', KIND, 'path'],
        paint: { 'line-color': C.roadMinor, 'line-width': 1, 'line-dasharray': [2, 2] },
      },
      roadLayer(
        'roads-minor',
        ['minor_road', 'other'],
        C.roadMinor,
        byZoom(12, 0.4, 14, 1.5, 18, 14),
        12,
      ),
      {
        id: 'rail',
        type: 'line',
        source: 'osm',
        'source-layer': 'roads',
        filter: ['==', KIND, 'rail'],
        paint: { 'line-color': C.rail, 'line-width': byZoom(10, 0.6, 16, 2.5) },
      },
      roadLayer('roads-medium', ['medium_road'], C.roadMajor, byZoom(10, 0.6, 14, 3, 18, 22)),
      roadLayer('roads-major', MAJOR, C.roadMajor, byZoom(10, 1.2, 14, 5, 18, 30)),
      roadLayer('roads-major-top', MAJOR, C.roadTop, byZoom(10, 0.4, 14, 1.2, 18, 4)),
      {
        id: 'buildings',
        type: 'fill-extrusion',
        source: 'osm',
        'source-layer': 'buildings',
        minzoom: 12.5,
        filter: ['match', KIND, ['building', 'building_part'], true, false],
        paint: {
          // Aukštesni pastatai šviesesni – taip lengviau suprasti miesto formą.
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'height'], 8],
            4,
            C.buildingLow,
            45,
            C.buildingHigh,
          ],
          // Jei aukštis nežinomas – maždaug 3 aukštai.
          'fill-extrusion-height': ['coalesce', ['get', 'height'], 9],
          'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
          // Pastatai švelniai „išauga“, kai priartini – be staigaus šuolio.
          'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, 0.92],
          'fill-extrusion-vertical-gradient': true,
        },
      },
      label(
        'water-names',
        'water',
        { 'text-color': C.waterLabel },
        { 'text-size': 13, 'symbol-placement': 'line' },
        { minzoom: 12, filter: ['all', ['has', 'name'], ['==', ['geometry-type'], 'LineString']] },
      ),
      label(
        'street-names',
        'roads',
        { 'text-color': C.labelMuted },
        {
          'symbol-placement': 'line',
          'text-size': byZoom(13, 10, 17, 14),
          'text-rotation-alignment': 'map',
        },
        { minzoom: 13.5, filter: ['has', 'name'] },
      ),
      label(
        'park-names',
        'pois',
        { 'text-color': C.roadTop },
        { 'text-size': 13, 'text-font': MEDIUM },
        {
          minzoom: 12,
          filter: ['match', KIND, ['park', 'forest', 'nature_reserve', 'garden'], true, false],
        },
      ),
      label(
        'places',
        'places',
        { 'text-color': C.label },
        {
          'text-font': MEDIUM,
          'text-size': byZoom(10, 11, 14, 16),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.08,
        },
        {
          filter: ['match', KIND, ['neighbourhood', 'macrohood', 'locality'], true, false],
        },
      ),
    ],
  };
}

/** Ar serveryje yra detalaus žemėlapio plytelės (jas sukuria scripts/zemelapis.sh). */
export async function hasDetailedTiles(origin) {
  try {
    const response = await fetch(`${origin}${TILES_PATH}/metadata.json`);
    // Kai failo nėra, kūrimo serveris gali grąžinti HTML puslapį, todėl tikriname ir tipą.
    return response.ok && (response.headers.get('content-type') ?? '').includes('json');
  } catch {
    return false;
  }
}
