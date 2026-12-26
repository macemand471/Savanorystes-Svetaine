// Detalaus Vilniaus žemėlapio stilius (MapLibre). Duomenys – plytelės iš OpenStreetMap
// (Protomaps schema: earth, landuse, water, roads, buildings, places, pois),
// kurias sukuria scripts/zemelapis.sh ir kurios laikomos mūsų serveryje
// /zemelapis/plyteles/{z}/{x}/{y}.pbf. Šriftai pavadinimams – /zemelapis/fonts/ (Noto Sans, OFL licencija).
// Spalvos – kaip pagrindinio puslapio 3D makete: tamsiai žalias miestas, kreminiai pastatai.

import { addSurroundings } from './mapSurroundings.js';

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
  cityEdge: '#a9c47f',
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

// Sluoksniai, kurių objektai už miesto ribos nerodomi (pastatai ir užrašai būtų virš uždangos).
const CITY_ONLY = ['buildings', 'water-names', 'street-names', 'park-names', 'places'];

/** Didelis stačiakampis aplink miestą: iš jo „iškerpame“ miestą ir gauname uždangą aplink jį. */
function around(ring, margin = 2) {
  const lngs = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  const [w, e] = [Math.min(...lngs) - margin, Math.max(...lngs) + margin];
  const [s, n] = [Math.min(...lats) - margin, Math.max(...lats) + margin];
  return [
    [w, s],
    [e, s],
    [e, n],
    [w, n],
    [w, s],
  ];
}

/** Žiedo plotas su ženklu: teigiamas, kai taškai eina prieš laikrodžio rodyklę. */
function signedArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return sum / 2;
}

/**
 * Rodo tik miestą: uždengia viską už `outline` (GeoJSON daugiakampis), nubrėžia miesto ribą
 * (kaip pagrindinio puslapio makete) ir paslepia pastatus bei užrašus už ribos.
 */
function keepOnlyCity(style, outline, cityBuildings) {
  // Naujose plytelėse pastatų už miesto nebėra (scripts/pastatai-mieste.mjs), todėl jų netikriname. Senose
  // tikriname čia, bet prie ribos tai lėta. „distance“ lygus 0, kai pastatas mieste arba kerta ribą.
  // Užrašai (taškai ir linijos) rodomi tik tada, kai visi yra mieste („within“).
  const inCity = ['==', ['distance', outline], 0];
  const withinCity = ['within', outline];
  for (const layer of style.layers) {
    if (!CITY_ONLY.includes(layer.id)) continue;
    if (layer.id === 'buildings' && cityBuildings) continue;
    layer.filter = ['all', layer.filter, layer.id === 'buildings' ? inCity : withinCity];
  }
  // Skylė turi eiti priešinga kryptimi nei išorinis stačiakampis (kitaip MapLibre jos neišpjauna).
  const ring = outline.coordinates[0];
  const hole = signedArea(ring) > 0 ? [...ring].reverse() : ring;
  style.sources.outside = {
    type: 'geojson',
    data: { type: 'Polygon', coordinates: [around(ring), hole] },
  };
  style.sources.city = { type: 'geojson', data: outline };

  // Toli atitolinus plytelėse kaimyniniai pastatai sujungti į vieną didelį objektą, todėl
  // jo nepavyktų „nukirpti“ ties miesto riba. Ten pastatus rodome plokščius po uždanga
  // (ji juos tiksliai nukerpa), o 3D pastatai išauga tik nuo 15 lygio, kur kiekvienas pastatas atskiras.
  const buildings = style.layers.find((layer) => layer.id === 'buildings');
  buildings.minzoom = 15;
  buildings.paint['fill-extrusion-opacity'] = [
    'interpolate',
    ['linear'],
    ['zoom'],
    15,
    0,
    15.3,
    0.92,
  ];
  const flatBuildings = {
    id: 'buildings-flat',
    type: 'fill',
    source: 'osm',
    'source-layer': 'buildings',
    minzoom: 12.5,
    maxzoom: 15.5,
    filter: ['match', KIND, ['building', 'building_part'], true, false],
    paint: {
      'fill-color': C.buildingLow,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, 0.9, 15, 0.9, 15.3, 0],
    },
  };

  const at = style.layers.indexOf(buildings);
  style.layers.splice(
    at,
    0,
    flatBuildings,
    { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': C.land } },
    // Miesto riba: platus švytėjimas po ja ir ryški linija, kad miestas aiškiai išsiskirtų iš apylinkių.
    {
      id: 'city-glow',
      type: 'line',
      source: 'city',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': C.cityEdge,
        'line-width': byZoom(10, 10, 16, 24),
        'line-blur': byZoom(10, 6, 16, 14),
        'line-opacity': 0.25,
      },
    },
    {
      id: 'city-edge',
      type: 'line',
      source: 'city',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': C.cityEdge,
        'line-width': byZoom(10, 3, 16, 6),
        'line-opacity': 1,
      },
    },
  );
  // Vietoj tuščios uždangos – supaprastintos apylinkės (miškai, laukai, upės, keliai) virš jos.
  return addSurroundings(style, outline, 'outside');
}

/**
 * Visas stilius. `origin` – svetainės adresas (pvz. https://voluntis.lt): MapLibre reikia pilnų adresų.
 * `bounds` – plytelių ribos [vakarai, pietūs, rytai, šiaurė].
 * `outline` – miesto riba (GeoJSON daugiakampis); jei duota, rodomas tik miestas.
 * `tiles` – plytelių aprašas (loadTilesInfo).
 */
export function detailedStyle(origin, bounds, outline = null, tiles = {}) {
  // Versija adrese: atnaujinus žemėlapį naršyklė nemaišo senų plytelių iš talpyklos su naujomis.
  const version = tiles.builtAt ? `?v=${encodeURIComponent(tiles.builtAt)}` : '';
  const style = {
    version: 8,
    glyphs: `${origin}/zemelapis/fonts/{fontstack}/{range}.pbf`,
    sources: {
      osm: {
        type: 'vector',
        tiles: [`${origin}${TILES_PATH}/{z}/{x}/{y}.pbf${version}`],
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
  return outline ? keepOnlyCity(style, outline, tiles.cityBuildings) : style;
}

/**
 * Detalaus žemėlapio plytelių aprašas arba null, jei jų serveryje nėra (jas sukuria scripts/zemelapis.sh):
 * builtAt – kada sukurtos, cityBuildings – ar jose palikti tik miesto pastatai.
 */
export async function loadTilesInfo(origin) {
  try {
    // „no-cache“: naršyklė visada pasitikrina, ar žemėlapis neatnaujintas.
    const response = await fetch(`${origin}${TILES_PATH}/metadata.json`, { cache: 'no-cache' });
    // Kai failo nėra, kūrimo serveris gali grąžinti HTML puslapį, tada json() meta klaidą.
    if (!response.ok) return null;
    const { builtAt, cityBuildings } = await response.json();
    return { builtAt, cityBuildings };
  } catch {
    return null;
  }
}
