// Interaktyvus 3D Vilniaus žemėlapis (MapLibre GL): mokinio žemėlapiui ir organizacijos veiklos vietai.
// Žemėlapio duomenys (pastatai, parkai, upės, gatvės) – mūsų pačių failas public/zemelapis/vilnius-3d.json,
// todėl jokie išoriniai žemėlapių serveriai nesužino, kas žiūri žemėlapį (svarbu mokiniams).
import { Map as MapLibre, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre duomenis ruošia atskirame „darbininke“ (Web Worker). Vite jį sudeda į atskirą failą,
// o čia pasakome, kur jį rasti (kitaip naršyklė jo neranda).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { CITY_OUTLINE_URL, DATA_URL, VILNIUS_BOUNDS, cityGeoJSON, ringBounds } from './cityData.js';
import { detailedStyle, loadTilesInfo } from './detailedMapStyle.js';
import { addSurroundings } from './mapSurroundings.js';
import { getLang, t } from './i18n.js';
import { protectFromCopy } from './noCopy.js';

// Pradinis vaizdas: visas miestas, pasuktas kampu (tikslų priartinimą parenka showWholeCity).
export const CITY_VIEW = { center: [25.262, 54.695], zoom: 11.3, pitch: 50, bearing: -12 };

// Kiek už miesto ribos dar galima pastumti žemėlapį (laipsniais). MapLibre neleidžia, kad
// ekrane matytųsi kas nors už šių ribų, todėl pakreiptam vaizdui reikia nemažos atsargos.
const BOUNDS_MARGIN = { lng: 0.35, lat: 0.2 };

// Spalvos – kaip pagrindinio puslapio 3D makete (tamsiai žalias miestas, kreminiai pastatai).
const COLORS = {
  background: '#1b2310',
  green: '#34431f',
  water: '#2c4a52',
  river: '#3f6670',
  road: '#4a5a30',
  district: '#5d6d3c',
  city: '#a9c47f',
  buildingLow: '#6f7a55',
  buildingHigh: '#f4f2e6',
};

/**
 * Paprastesnis stilius iš vilnius-3d.json – naudojamas, kai serveryje dar nėra detalaus žemėlapio
 * plytelių (pvz. lokaliai be scripts/zemelapis.sh). Be tekstų sluoksnių.
 * `outline` – miesto riba: jei yra, aplink miestą nupiešiamos supaprastintos apylinkės.
 */
function cityStyle(layers, outline) {
  const source = (data) => ({ type: 'geojson', data });
  const zoomWidth = (low, high) => ['interpolate', ['linear'], ['zoom'], 10, low, 16, high];
  const style = {
    version: 8,
    sources: {
      green: source(layers.green),
      water: source(layers.water),
      rivers: source(layers.rivers),
      vilnia: source(layers.vilnia),
      roads: source(layers.roads),
      districts: source(layers.districts),
      city: source(layers.city),
      buildings: source(layers.buildings),
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': COLORS.background } },
      // Trikampiai sujungti be kraštų, kad nesimatytų siūlių tarp jų.
      {
        id: 'green',
        type: 'fill',
        source: 'green',
        paint: { 'fill-color': COLORS.green, 'fill-antialias': false },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'water',
        paint: { 'fill-color': COLORS.water, 'fill-antialias': false },
      },
      {
        id: 'river-neris',
        type: 'line',
        source: 'rivers',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.river, 'line-width': zoomWidth(3, 60) },
      },
      {
        id: 'river-vilnia',
        type: 'line',
        source: 'vilnia',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.river, 'line-width': zoomWidth(1.5, 20) },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.road, 'line-width': zoomWidth(0.8, 10) },
      },
      {
        id: 'districts',
        type: 'line',
        source: 'districts',
        paint: {
          'line-color': COLORS.district,
          'line-width': 1.2,
          'line-dasharray': [3, 3],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, 1, 15, 0.3],
        },
      },
      // Miesto riba: platus švytėjimas po ja ir ryški linija, kad miestas aiškiai išsiskirtų iš apylinkių.
      {
        id: 'city-glow',
        type: 'line',
        source: 'city',
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': COLORS.city,
          'line-width': zoomWidth(10, 24),
          'line-blur': zoomWidth(6, 14),
          'line-opacity': 0.25,
        },
      },
      {
        id: 'city',
        type: 'line',
        source: 'city',
        layout: { 'line-join': 'round' },
        paint: { 'line-color': COLORS.city, 'line-width': zoomWidth(3, 6), 'line-opacity': 1 },
      },
      {
        id: 'buildings',
        type: 'fill-extrusion',
        source: 'buildings',
        paint: {
          // Aukštesni pastatai šviesesni – taip lengviau suprasti miesto formą.
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['get', 'h'],
            3,
            COLORS.buildingLow,
            40,
            COLORS.buildingHigh,
          ],
          'fill-extrusion-height': ['*', ['get', 'h'], 1.4],
          'fill-extrusion-opacity': 0.92,
        },
      },
    ],
  };
  return outline ? addSurroundings(style, outline, 'background') : style;
}

// Duomenų failą parsisiunčiame vieną kartą, net jei puslapyje yra keli žemėlapiai.
let layersPromise = null;
function loadLayers() {
  layersPromise ??= fetch(DATA_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(cityGeoJSON);
  return layersPromise;
}

const OSM_CREDIT =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';

/** Miesto riba (GeoJSON daugiakampis) arba null, jei failo nepavyko gauti. */
let outlinePromise = null;
function loadOutline() {
  outlinePromise ??= fetch(CITY_OUTLINE_URL)
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
  return outlinePromise;
}

/**
 * Detalus stilius, jei serveryje yra plytelės, kitaip – paprastesnis iš vilnius-3d.json.
 * Detaliose plytelėse yra ir Vilniaus rajonas, todėl jame uždengiame viską už miesto ribos.
 */
async function chooseStyle(outline) {
  const origin = globalThis.location.origin;
  const tiles = await loadTilesInfo(origin);
  if (tiles) {
    const b = VILNIUS_BOUNDS;
    return detailedStyle(origin, [b.minLng, b.minLat, b.maxLng, b.maxLat], outline, tiles);
  }
  return cityStyle(await loadLayers(), outline);
}

/** Miesto ribos [[vakarai, pietūs], [rytai, šiaurė]] (be ribos failo – apytikslės). */
function cityBounds(outline) {
  if (outline) return ringBounds(outline.coordinates[0]);
  const b = VILNIUS_BOUNDS;
  return [
    [b.minLng, b.minLat],
    [b.maxLng, b.maxLat],
  ];
}

/** Ar visi taškai matomi žemėlapyje (su `margin` pikselių atsarga nuo kraštų). */
function allVisible(map, points, margin) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  return points.every((point) => {
    const { x, y } = map.project(point);
    return x >= margin && x <= width - margin && y >= margin && y <= height - margin;
  });
}

/**
 * Vaizdas, kuriame matosi visas miestas, pasuktas kampu (kaip pagrindinio puslapio makete).
 * Pakreiptame vaizde artimas miesto kraštas atrodo didesnis, todėl priartinimą parenkame bandydami:
 * mažiname, kol visa miesto riba telpa ekrane.
 */
function wholeCityView(map) {
  const [[west, south], [east, north]] = map.cityBounds;
  const points = map.cityOutline?.coordinates[0] ?? [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
  ];
  const view = {
    center: [(west + east) / 2, (south + north) / 2],
    zoom: 14,
    bearing: CITY_VIEW.bearing,
    pitch: CITY_VIEW.pitch,
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
  };
  const saved = {
    center: map.getCenter(),
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
    padding: map.getPadding(),
  };
  const minZoom = map.getMinZoom();
  map.setMinZoom(0); // kad bandymų metu žemėlapis leistų atitolinti
  map.jumpTo(view);
  while (view.zoom > 6 && !allVisible(map, points, 16)) {
    view.zoom -= 0.1;
    map.jumpTo(view);
  }
  map.jumpTo(saved); // tik skaičiavome: grąžiname, kaip buvo
  map.setMinZoom(minZoom);
  return view;
}

/**
 * Parodo visą miestą. `options` – papildomi flyTo nustatymai (pvz. duration).
 * Grąžina vaizdą (centras, priartinimas, kampai).
 */
export function showWholeCity(map, options = {}) {
  const view = wholeCityView(map);
  if (options.duration === 0) map.jumpTo(view);
  else map.flyTo({ ...view, ...options });
  return view;
}

// Kiek mokinio žemėlapis atsidaro arčiau nei visas miestas (1 – dvigubai arčiau).
const START_ZOOM_IN = 0.6;

/** Pradinis mokinio žemėlapio vaizdas: šiek tiek arčiau miesto centro. Visą miestą galima atitolinti. */
export function showStartView(map) {
  map.jumpTo({ center: CITY_VIEW.center, zoom: map.getZoom() + START_ZOOM_IN });
}

/** Ar naršyklė gali piešti 3D (WebGL 2). Jei ne – rodome pranešimą vietoj žemėlapio. */
export function supportsWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/**
 * MapLibre mygtukų ir pranešimų tekstai mūsų kalba (be jų ekrano skaitytuvas skaito „Zoom in“).
 * Kalba parenkama kuriant žemėlapį.
 */
export function mapLocale(lang) {
  const keys = {
    'NavigationControl.ZoomIn': 'map.zoomIn',
    'NavigationControl.ZoomOut': 'map.zoomOut',
    'NavigationControl.ResetBearing': 'map.resetBearing',
    'AttributionControl.ToggleAttribution': 'map.toggleAttribution',
    'Map.Title': 'map.title',
    'Marker.Title': 'map.marker',
  };
  return Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, t(key, lang)]));
}

/**
 * Sukuria žemėlapį elemente `container`. Grąžina MapLibre žemėlapį, kai jis jau nupieštas.
 * `options` – papildomi MapLibre nustatymai (pvz. kitas pradinis vaizdas).
 * Nepavykus (nėra WebGL ar duomenų) – meta klaidą, kurią puslapis parodo kaip pranešimą.
 */
export async function createCityMap(container, options = {}) {
  if (!supportsWebGL()) throw new Error('webgl');
  setWorkerUrl(workerUrl);
  const outline = await loadOutline();
  const [[west, south], [east, north]] = cityBounds(outline);
  const map = new MapLibre({
    container,
    style: await chooseStyle(outline),
    ...CITY_VIEW,
    minZoom: 6, // tikslią ribą nustatome, kai žinome, kiek reikia visam miestui
    maxZoom: 18,
    maxPitch: 70,
    // Žemėlapio nepastumsi toli nuo miesto – kitur vis tiek nieko nėra.
    maxBounds: [
      [west - BOUNDS_MARGIN.lng, south - BOUNDS_MARGIN.lat],
      [east + BOUNDS_MARGIN.lng, north + BOUNDS_MARGIN.lat],
    ],
    attributionControl: { compact: true, customAttribution: OSM_CREDIT },
    fadeDuration: 200, // pavadinimai atsiranda švelniai
    canvasContextAttributes: { antialias: true },
    locale: mapLocale(getLang()),
    ...options,
  });
  map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
  protectFromCopy(map.getCanvas());
  map.cityOutline = outline; // kad kiti failai galėtų patikrinti, ar taškas mieste
  map.cityBounds = [
    [west, south],
    [east, north],
  ];
  await new Promise((resolve) => map.once('load', resolve));
  // Jei puslapis nenurodė kitos vietos – iš karto visas miestas (kaip pagrindiniame puslapyje).
  if (!options.center) {
    const view = showWholeCity(map, { duration: 0 });
    // Atitolinti galima tik šiek tiek daugiau nei visas miestas.
    map.setMinZoom(Math.max(6, view.zoom - 0.6));
  }
  return map;
}

export { Marker };
