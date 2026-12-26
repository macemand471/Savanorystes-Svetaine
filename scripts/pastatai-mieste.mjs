// Iš žemėlapio plytelės (Mapbox Vector Tile, protobuf) išmeta pastatus už miesto ribos: jų vis tiek nerodome.
// Anksčiau tai tikrino pati naršyklė, ir prie miesto ribos priartinus tekdavo laukti kelias sekundes.
// Formato aprašas: https://github.com/mapbox/vector-tile-spec/tree/master/2.1
import { pointInRing } from '../src/js/cityData.js';

// Laukų numeriai pagal formato aprašą
const TILE_LAYER = 3;
const LAYER = { name: 1, feature: 2, extent: 5 };
const FEATURE_GEOMETRY = 4;

/** Kintamo ilgio skaičius (varint): [reikšmė, kita pozicija]. */
function readVarint(buffer, pos) {
  let value = 0;
  let scale = 1;
  for (;;) {
    const byte = buffer[pos++];
    value += (byte & 0x7f) * scale;
    if (byte < 0x80) return [value, pos];
    scale *= 128;
  }
}

function varint(value) {
  const bytes = [];
  for (; value > 127; value = Math.floor(value / 128)) bytes.push((value % 128) | 0x80);
  return Buffer.from([...bytes, value]);
}

/** Protobuf laukai: { field, raw – visas laukas, data – tik turinys, value – skaičius }. */
function readFields(buffer) {
  const fields = [];
  let pos = 0;
  while (pos < buffer.length) {
    const start = pos;
    let tag;
    let value = 0;
    let length = 0;
    [tag, pos] = readVarint(buffer, pos);
    const wire = tag % 8;
    if (wire === 0) [value, pos] = readVarint(buffer, pos);
    else if (wire === 1) length = 8;
    else if (wire === 2) [length, pos] = readVarint(buffer, pos);
    else if (wire === 5) length = 4;
    else throw new Error(`Nežinomas protobuf laukas: ${wire}`);
    const data = buffer.subarray(pos, pos + length);
    pos += length;
    fields.push({ field: Math.floor(tag / 8), raw: buffer.subarray(start, pos), data, value });
  }
  return fields;
}

const block = (field, data) => Buffer.concat([varint(field * 8 + 2), varint(data.length), data]);

/** Pastato kontūrai plytelės koordinatėmis: [[[x, y], ...], ...]. */
function readRings(geometry) {
  const rings = [];
  let [pos, x, y] = [0, 0, 0];
  const next = () => {
    let value;
    [value, pos] = readVarint(geometry, pos);
    return value;
  };
  const signed = (n) => (n >>> 1) ^ -(n & 1); // „zigzag“: 0, -1, 1, -2, 2...
  while (pos < geometry.length) {
    const command = next();
    const type = command & 7;
    if (type === 7) continue; // kontūro pabaiga
    for (let i = 0; i < command >> 3; i++) {
      x += signed(next());
      y += signed(next());
      if (type === 1) rings.push([]); // naujas kontūras
      rings.at(-1).push([x, y]);
    }
  }
  return rings;
}

/** Kurioje tiesės a–b pusėje yra p (ženklas). */
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const crosses = (a, b, c, d) =>
  side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;

/** Ar bent dalis kontūro yra mieste (viduje arba kerta ribą). */
export function touchesCity(ring, city) {
  if (ring.some(([lng, lat]) => pointInRing(lng, lat, city))) return true;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    for (let k = 1; k < city.length; k++) {
      if (crosses(ring[j], ring[i], city[k - 1], city[k])) return true;
    }
  }
  return false;
}

/** Plytelė `z/x/y` be pastatų, kurie visi yra už miesto ribos `city` ([[ilguma, platuma], ...]). */
export function keepCityBuildings(tile, [z, x, y], city) {
  const layers = readFields(tile).map((layer) => {
    if (layer.field !== TILE_LAYER) return layer.raw;
    const fields = readFields(layer.data);
    const name = fields.find((f) => f.field === LAYER.name).data.toString('utf8');
    if (name !== 'buildings') return layer.raw;
    const extent = fields.find((f) => f.field === LAYER.extent)?.value ?? 4096;
    const toLngLat = ([px, py]) => {
      const lng = ((x + px / extent) / 2 ** z) * 360 - 180;
      const angle = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / extent)) / 2 ** z)));
      return [lng, (angle * 180) / Math.PI];
    };
    const kept = fields.filter((f) => {
      if (f.field !== LAYER.feature) return true;
      const geometry = readFields(f.data).find((part) => part.field === FEATURE_GEOMETRY);
      return readRings(geometry.data).some((ring) => touchesCity(ring.map(toLngLat), city));
    });
    if (!kept.some((f) => f.field === LAYER.feature)) return Buffer.alloc(0); // nieko neliko
    return block(TILE_LAYER, Buffer.concat(kept.map((f) => f.raw)));
  });
  return Buffer.concat(layers);
}
