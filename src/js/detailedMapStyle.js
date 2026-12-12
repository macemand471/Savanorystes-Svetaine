// Detalaus Vilniaus žemėlapio stilius (MapLibre). Duomenys – plytelės iš OpenStreetMap
// (OpenMapTiles schema), kurias sukuria scripts/zemelapis.sh ir kurios laikomos mūsų serveryje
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

// Lietuviškas pavadinimas, jei yra, kitaip – bendras.
const NAME = ['coalesce', ['get', 'name:lt'], ['get', 'name']];

/** Plotis pagal priartinimą: z – priartinimo lygiai, w – pločiai pikseliais. */
const byZoom = (...pairs) => ['interpolate', ['exponential', 1.6], ['zoom'], ...pairs];

/** Gatvių klasės (OpenMapTiles „transportation“ sluoksnis). */
const MAJOR = ['motorway', 'trunk', 'primary'];
const MEDIUM_ROADS = ['secondary', 'tertiary'];
const MINOR = ['minor', 'service', 'track'];

function roadLayer(id, classes, color, width, minzoom = 0) {
  return {
    id,
    type: 'line',
    source: 'osm',
    'source-layer': 'transportation',
    minzoom,
    filter: ['match', ['get', 'class'], classes, true, false],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  };
}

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
      {
        id: 'landuse',
        type: 'fill',
        source: 'osm',
        'source-layer': 'landuse',
        filter: [
          'match',
          ['get', 'class'],
          ['residential', 'suburb', 'neighbourhood'],
          true,
          false,
        ],
        paint: { 'fill-color': C.landuse },
      },
      {
        id: 'landcover',
        type: 'fill',
        source: 'osm',
        'source-layer': 'landcover',
        paint: {
          'fill-color': ['match', ['get', 'class'], 'wood', C.wood, C.green],
          'fill-opacity': 0.9,
        },
      },
      {
        id: 'park',
        type: 'fill',
        source: 'osm',
        'source-layer': 'park',
        paint: { 'fill-color': C.park, 'fill-opacity': 0.8 },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'osm',
        'source-layer': 'water',
        paint: { 'fill-color': C.water },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'osm',
        'source-layer': 'waterway',
        paint: { 'line-color': C.waterLine, 'line-width': byZoom(10, 0.5, 16, 3) },
      },
      roadLayer('roads-minor', MINOR, C.roadMinor, byZoom(12, 0.4, 14, 1.5, 18, 14), 12),
      {
        id: 'paths',
        type: 'line',
        source: 'osm',
        'source-layer': 'transportation',
        minzoom: 14,
        filter: ['==', ['get', 'class'], 'path'],
        paint: { 'line-color': C.roadMinor, 'line-width': 1, 'line-dasharray': [2, 2] },
      },
      {
        id: 'rail',
        type: 'line',
        source: 'osm',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'rail'],
        paint: { 'line-color': C.rail, 'line-width': byZoom(10, 0.6, 16, 2.5) },
      },
      roadLayer('roads-medium', MEDIUM_ROADS, C.roadMajor, byZoom(10, 0.6, 14, 3, 18, 22)),
      roadLayer('roads-major', MAJOR, C.roadMajor, byZoom(10, 1.2, 14, 5, 18, 30)),
      roadLayer('roads-major-top', MAJOR, C.roadTop, byZoom(10, 0.4, 14, 1.2, 18, 4)),
      {
        id: 'buildings',
        type: 'fill-extrusion',
        source: 'osm',
        'source-layer': 'building',
        minzoom: 12.5,
        paint: {
          // Aukštesni pastatai šviesesni – taip lengviau suprasti miesto formą.
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['get', 'render_height'],
            4,
            C.buildingLow,
            45,
            C.buildingHigh,
          ],
          'fill-extrusion-height': ['get', 'render_height'],
          'fill-extrusion-base': ['get', 'render_min_height'],
          // Pastatai švelniai „išauga“, kai priartini – be staigaus šuolio.
          'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, 0.92],
          'fill-extrusion-vertical-gradient': true,
        },
      },
      label(
        'water-names',
        'water_name',
        { 'text-color': C.waterLabel },
        { 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'symbol-placement': 'line' },
        { minzoom: 12 },
      ),
      label(
        'street-names',
        'transportation_name',
        { 'text-color': C.labelMuted },
        {
          'symbol-placement': 'line',
          'text-size': byZoom(13, 10, 17, 14),
          'text-rotation-alignment': 'map',
        },
        { minzoom: 13.5 },
      ),
      label(
        'park-names',
        'park',
        { 'text-color': C.roadTop },
        { 'text-size': 13, 'text-font': MEDIUM },
        { minzoom: 12, filter: ['has', 'name'] },
      ),
      label(
        'places',
        'place',
        { 'text-color': C.label },
        {
          'text-font': MEDIUM,
          'text-size': byZoom(10, 11, 14, 16),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.08,
        },
        {
          filter: [
            'match',
            ['get', 'class'],
            ['suburb', 'quarter', 'neighbourhood', 'town', 'village'],
            true,
            false,
          ],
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
