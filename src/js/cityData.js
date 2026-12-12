// Vilniaus žemėlapio duomenys iš public/zemelapis/vilnius-3d.json (OpenStreetMap, paruošti iš anksto).
// Koordinatės faile – metrais nuo miesto centro (x į rytus, z į pietus), supakuotos base64.
// Šį failą naudoja pagrindinio puslapio 3D maketas (city3d.js) ir mokinio žemėlapis (cityMap.js).

export const DATA_URL = '/zemelapis/vilnius-3d.json';

// Vilniaus miesto savivaldybės riba (GeoJSON daugiakampis). Ją sukuria scripts/miesto-ribos.mjs.
// Mokinio žemėlapyje rodome tik miestą: viskas už šios ribos uždengiama.
export const CITY_OUTLINE_URL = '/zemelapis/vilniaus-ribos.json';

// Koordinačių pradžia (miesto centras) – tokia pati kaip duomenų faile.
export const LON0 = 25.2877;
export const LAT0 = 54.6857;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180); // metrų viename ilgumos laipsnyje
const KY = 110540; // metrų viename platumos laipsnyje

/** Platuma ir ilguma -> [x, z] metrais nuo centro (z didėja į pietus). */
export const toXZ = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KY];

/** [x, z] metrais -> [ilguma, platuma] (tokia tvarka, kokios reikia žemėlapiui ir GeoJSON). */
export const toLngLat = (x, z) => [LON0 + x / KX, LAT0 - z / KY];

// Vilniaus ribos (su atsarga). Tokios pat tikrinamos serveryje (VILNIUS_BOUNDS faile _lib/activity.php).
export const VILNIUS_BOUNDS = { minLat: 54.56, maxLat: 54.84, minLng: 24.95, maxLng: 25.5 };

/** Ar taškas Vilniuje (tik tada jį galima išsaugoti su veikla). */
export function isInVilnius(lat, lng) {
  const b = VILNIUS_BOUNDS;
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= b.minLat &&
    lat <= b.maxLat &&
    lng >= b.minLng &&
    lng <= b.maxLng
  );
}

/** Ar taškas [ilguma, platuma] yra daugiakampio žiede (spindulio metodas). */
export function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[j];
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

/** Žiedo ribos [[vakarai, pietūs], [rytai, šiaurė]]. */
export function ringBounds(ring) {
  const lngs = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

// Rajonų (seniūnijų) vidurio taškai [platuma, ilguma]. Raktai kaip src/data/catalog.js.
// Veikla be tikslaus taško žemėlapyje rodoma savo rajono viduryje.
export const DISTRICT_CENTERS = {
  senamiestis: [54.6795, 25.2885],
  naujamiestis: [54.6805, 25.262],
  zverynas: [54.6935, 25.252],
  snipiskes: [54.6975, 25.281],
  antakalnis: [54.701, 25.32],
  zirmunai: [54.7135, 25.299],
  karoliniskes: [54.683, 25.217],
  virsuliskes: [54.7025, 25.229],
  seskine: [54.7105, 25.247],
  justiniskes: [54.7165, 25.219],
  fabijoniskes: [54.729, 25.25],
  pasilaiciai: [54.734, 25.222],
  pilaite: [54.7065, 25.183],
  lazdynai: [54.67, 25.202],
  naujininkai: [54.664, 25.281],
  rasos: [54.668, 25.315],
  vilkpede: [54.668, 25.247],
  verkiai: [54.735, 25.295],
  naujojivilnia: [54.692, 25.41],
  grigiskes: [54.675, 25.085],
  paneriai: [54.643, 25.19],
};

// ---------- Duomenų išpakavimas ----------

/** base64 eilutė -> tipizuotas masyvas (Int16Array, Uint8Array ir t. t.). */
export function fromBase64(text, Type) {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Type(bytes.buffer);
}

/** Linijų rinkinys: v – taškai (x, z poros), n – kiek taškų kiekvienoje linijoje. */
export const readLines = (layer) => ({
  v: fromBase64(layer.v, Int16Array),
  n: fromBase64(layer.n, Uint16Array),
});

/** Daugiakampiai jau suskaidyti į trikampius: v – taškai, i – trikampių indeksai. */
export function readPolygons(layer) {
  const v = fromBase64(layer.v, Int16Array);
  const IndexType = v.length / 2 < 65536 ? Uint16Array : Uint32Array;
  return { v, i: fromBase64(layer.i, IndexType) };
}

// ---------- GeoJSON žemėlapiui ----------

const collection = (features) => ({ type: 'FeatureCollection', features });

/** Linijos -> GeoJSON MultiLineString (viena „savybė“ visam sluoksniui). */
export function linesToGeoJSON({ v, n }) {
  const lines = [];
  let p = 0;
  for (const count of n) {
    const line = [];
    for (let j = 0; j < count; j++, p++) line.push(toLngLat(v[2 * p], v[2 * p + 1]));
    lines.push(line);
  }
  return collection([
    { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } },
  ]);
}

/** Trikampiai -> GeoJSON MultiPolygon (kiekvienas trikampis – mažas daugiakampis). */
export function trianglesToGeoJSON({ v, i }) {
  const point = (k) => toLngLat(v[2 * k], v[2 * k + 1]);
  const polygons = [];
  for (let t = 0; t + 2 < i.length; t += 3) {
    const a = point(i[t]);
    polygons.push([[a, point(i[t + 1]), point(i[t + 2]), a]]);
  }
  return collection([
    { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polygons } },
  ]);
}

/**
 * Pastatai -> GeoJSON daugiakampiai su aukščiu.
 * v – visų pastatų kontūrų taškai iš eilės, n – kiek taškų turi kiekvienas pastatas, h – aukštis metrais.
 */
export function buildingsToGeoJSON({ v, n, h }) {
  const features = [];
  let p = 0;
  for (let k = 0; k < n.length; k++) {
    const ring = [];
    for (let j = 0; j < n[k]; j++, p++) ring.push(toLngLat(v[2 * p], v[2 * p + 1]));
    if (ring.length < 3) continue;
    ring.push(ring[0]); // GeoJSON žiedas turi baigtis pradžios tašku
    features.push({
      type: 'Feature',
      properties: { h: h[k] },
      geometry: { type: 'Polygon', coordinates: [ring] },
    });
  }
  return collection(features);
}

/** Visas duomenų failas -> sluoksniai žemėlapiui (GeoJSON). */
export function cityGeoJSON(data) {
  return {
    buildings: buildingsToGeoJSON({
      v: fromBase64(data.b.v, Int16Array),
      n: fromBase64(data.b.n, Uint8Array),
      h: fromBase64(data.b.h, Uint8Array),
    }),
    green: trianglesToGeoJSON(readPolygons(data.g)),
    water: trianglesToGeoJSON(readPolygons(data.w)),
    rivers: linesToGeoJSON(readLines(data.r_Neris)),
    vilnia: linesToGeoJSON(readLines(data.r_Vilnia)),
    roads: linesToGeoJSON(readLines(data.s_major)),
    districts: linesToGeoJSON(readLines(data.adm)),
    city: linesToGeoJSON(readLines(data.city)),
  };
}
