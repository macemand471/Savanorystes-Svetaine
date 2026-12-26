// PMTiles failas -> aplankas su plytelėmis {z}/{x}/{y}.pbf ir metadata.json.
// Taip naršyklei nereikia papildomo npm paketo: MapLibre plyteles skaito tiesiai iš serverio.
// Formato aprašas: https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
// Naudojimas: node scripts/pmtiles-i-aplanka.mjs vilnius.pmtiles public/zemelapis/plyteles
import { mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { keepCityBuildings } from './pastatai-mieste.mjs';

const [city] = JSON.parse(readFileSync('public/zemelapis/vilniaus-ribos.json', 'utf8')).coordinates;

const [input, outDir] = process.argv.slice(2);
const fd = openSync(input, 'r');

/** Nuskaito `length` baitų nuo `offset`. */
function read(offset, length) {
  const buffer = Buffer.alloc(length);
  readSync(fd, buffer, 0, length, offset);
  return buffer;
}

// Antraštė (127 baitai)
const h = read(0, 127);
if (h.toString('latin1', 0, 7) !== 'PMTiles' || h[7] !== 3) throw new Error('Ne PMTiles v3 failas');
const num = (at) => Number(h.readBigUInt64LE(at));
const header = {
  rootOffset: num(8),
  rootLength: num(16),
  metaOffset: num(24),
  metaLength: num(32),
  leafOffset: num(40),
  dataOffset: num(56),
  internalCompression: h[97], // 1 – be suspaudimo, 2 – gzip
  tileCompression: h[98],
};
const unpack = (buffer, compression) => (compression === 2 ? gunzipSync(buffer) : buffer);

/** Kintamo ilgio skaičius (varint) iš buferio; grąžina [reikšmė, kita pozicija]. */
function varint(buffer, pos) {
  let value = 0;
  let shift = 1;
  for (;;) {
    const byte = buffer[pos++];
    value += (byte & 0x7f) * shift;
    if (byte < 0x80) return [value, pos];
    shift *= 128;
  }
}

/** Katalogas -> įrašai { tileId, offset, length, runLength }. */
function readDirectory(offset, length) {
  const buffer = unpack(read(offset, length), header.internalCompression);
  let pos = 0;
  let count;
  [count, pos] = varint(buffer, pos);
  const entries = Array.from({ length: count }, () => ({}));
  let last = 0;
  for (const e of entries) {
    let v;
    [v, pos] = varint(buffer, pos);
    last += v;
    e.tileId = last;
  }
  for (const e of entries) [e.runLength, pos] = varint(buffer, pos);
  for (const e of entries) [e.length, pos] = varint(buffer, pos);
  entries.forEach((e, i) => {
    let v;
    [v, pos] = varint(buffer, pos);
    e.offset = v === 0 && i > 0 ? entries[i - 1].offset + entries[i - 1].length : v - 1;
  });
  return entries;
}

/** Plytelės numeris (Hilberto kreivė) -> [z, x, y]. */
function tileIdToZxy(id) {
  let acc = 0;
  for (let z = 0; z < 32; z++) {
    const size = 4 ** z;
    if (id < acc + size) {
      let t = id - acc;
      let x = 0;
      let y = 0;
      for (let s = 1; s < 2 ** z; s *= 2) {
        const rx = 1 & Math.floor(t / 2);
        const ry = 1 & (t ^ rx);
        if (ry === 0) {
          if (rx === 1) {
            x = s - 1 - x;
            y = s - 1 - y;
          }
          [x, y] = [y, x];
        }
        x += s * rx;
        y += s * ry;
        t = Math.floor(t / 4);
      }
      return [z, x, y];
    }
    acc += size;
  }
  throw new Error('Per didelis plytelės numeris');
}

let written = 0;
function walk(offset, length) {
  for (const e of readDirectory(offset, length)) {
    if (e.runLength === 0) {
      walk(header.leafOffset + e.offset, e.length); // kitas katalogas
      continue;
    }
    const data = unpack(read(header.dataOffset + e.offset, e.length), header.tileCompression);
    for (let k = 0; k < e.runLength; k++) {
      const [z, x, y] = tileIdToZxy(e.tileId + k);
      mkdirSync(`${outDir}/${z}/${x}`, { recursive: true });
      writeFileSync(`${outDir}/${z}/${x}/${y}.pbf`, keepCityBuildings(data, [z, x, y], city));
      written++;
    }
  }
}

mkdirSync(outDir, { recursive: true });
walk(header.rootOffset, header.rootLength);
// Prie aprašo pridedame, ką turi žinoti svetainė (loadTilesInfo faile src/js/detailedMapStyle.js).
const metadata = {
  ...JSON.parse(unpack(read(header.metaOffset, header.metaLength), header.internalCompression)),
  builtAt: new Date().toISOString(),
  cityBuildings: true,
};
writeFileSync(`${outDir}/metadata.json`, JSON.stringify(metadata));
console.log(`Plytelių: ${written}`);
