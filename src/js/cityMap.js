// Interaktyvus 3D Vilniaus žemėlapis (MapLibre GL): mokinio žemėlapiui ir organizacijos veiklos vietai.
// Žemėlapio duomenys (pastatai, parkai, upės, gatvės) – mūsų pačių failas public/zemelapis/vilnius-3d.json,
// todėl jokie išoriniai žemėlapių serveriai nesužino, kas žiūri žemėlapį (svarbu mokiniams).
import { Map as MapLibre, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre duomenis ruošia atskirame „darbininke“ (Web Worker). Vite jį sudeda į atskirą failą,
// o čia pasakome, kur jį rasti (kitaip naršyklė jo neranda).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { DATA_URL, VILNIUS_BOUNDS, cityGeoJSON } from './cityData.js';
import { detailedStyle, hasDetailedTiles } from './detailedMapStyle.js';

// Pradinis vaizdas: visas miestas, pasuktas kampu.
export const CITY_VIEW = { center: [25.262, 54.695], zoom: 11.3, pitch: 50, bearing: -12 };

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
 */
function cityStyle(layers) {
  const source = (data) => ({ type: 'geojson', data });
  const zoomWidth = (low, high) => ['interpolate', ['linear'], ['zoom'], 10, low, 16, high];
  return {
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
      {
        id: 'city',
        type: 'line',
        source: 'city',
        paint: { 'line-color': COLORS.city, 'line-width': 2, 'line-opacity': 0.8 },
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

/** Detalus stilius, jei serveryje yra plytelės, kitaip – paprastesnis iš vilnius-3d.json. */
async function chooseStyle() {
  const origin = globalThis.location.origin;
  if (await hasDetailedTiles(origin)) {
    const b = VILNIUS_BOUNDS;
    return detailedStyle(origin, [b.minLng, b.minLat, b.maxLng, b.maxLat]);
  }
  return cityStyle(await loadLayers());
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
 * Sukuria žemėlapį elemente `container`. Grąžina MapLibre žemėlapį, kai jis jau nupieštas.
 * `options` – papildomi MapLibre nustatymai (pvz. kitas pradinis vaizdas).
 * Nepavykus (nėra WebGL ar duomenų) – meta klaidą, kurią puslapis parodo kaip pranešimą.
 */
export async function createCityMap(container, options = {}) {
  if (!supportsWebGL()) throw new Error('webgl');
  setWorkerUrl(workerUrl);
  const map = new MapLibre({
    container,
    style: await chooseStyle(),
    ...CITY_VIEW,
    minZoom: 10,
    maxZoom: 18,
    maxPitch: 70,
    maxBounds: [
      [VILNIUS_BOUNDS.minLng - 0.1, VILNIUS_BOUNDS.minLat - 0.05],
      [VILNIUS_BOUNDS.maxLng + 0.1, VILNIUS_BOUNDS.maxLat + 0.05],
    ],
    attributionControl: { compact: true, customAttribution: OSM_CREDIT },
    fadeDuration: 200, // pavadinimai atsiranda švelniai
    canvasContextAttributes: { antialias: true },
    ...options,
  });
  map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
  await new Promise((resolve) => map.once('load', resolve));
  return map;
}

export { Marker };
