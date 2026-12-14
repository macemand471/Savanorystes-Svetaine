// QR kodas be papildomų paketų: paverčia trumpą tekstą (pvz. nuorodą su klasės kodu)
// į juodų ir baltų langelių lentelę, o iš jos – SVG paveikslėlį.
//
// Kad kodas būtų paprastas, palaikome tik tai, ko mums reikia:
// - teksto režimas „baitai“ (UTF-8), klaidų taisymo lygis L (atkuria ~7 % sugadintų langelių);
// - versijos 1–4 (21×21 – 33×33 langeliai, iki 78 baitų teksto). Joms užtenka vieno klaidų taisymo bloko.
// Viskas pagal standartą ISO/IEC 18004; komentaruose paaiškinta, kas ir kodėl.

// Kiek duomenų ir klaidų taisymo baitų turi kiekviena versija (lygis L).
const VERSIONS = [
  null,
  { data: 19, ec: 7 },
  { data: 34, ec: 10 },
  { data: 55, ec: 15 },
  { data: 80, ec: 20 },
];
const MAX_VERSION = VERSIONS.length - 1;

// ---------- Galua lauko GF(256) aritmetika klaidų taisymui (Reed–Solomon) ----------

// EXP[i] = 2^i, LOG[x] = i. Su šiomis lentelėmis daugyba virsta sudėtimi.
const EXP = new Array(512);
const LOG = new Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d; // QR standarto polinomas
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}

function multiply(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

/** Klaidų taisymo baitai: duomenų polinomo liekana, padalijus iš generatoriaus. */
export function errorCorrection(data, count) {
  // Generatorius (x - 2^0)(x - 2^1)...(x - 2^(count-1)), koeficientai nuo aukščiausio laipsnio.
  let generator = [1];
  for (let i = 0; i < count; i++) {
    const next = new Array(generator.length + 1).fill(0);
    generator.forEach((coef, j) => {
      next[j] ^= coef;
      next[j + 1] ^= multiply(coef, EXP[i]);
    });
    generator = next;
  }
  const result = new Array(count).fill(0);
  for (const byte of data) {
    const factor = byte ^ result.shift();
    result.push(0);
    for (let i = 0; i < count; i++) result[i] ^= multiply(generator[i + 1], factor);
  }
  return result;
}

// ---------- Duomenų baitai ----------

/** Mažiausia versija, į kurią telpa tekstas (arba klaida, jei per ilgas). */
function chooseVersion(byteLength) {
  for (let version = 1; version <= MAX_VERSION; version++) {
    // 4 bitai režimui + 8 bitai ilgiui = 1,5 baito
    if (byteLength + 2 <= VERSIONS[version].data) return version;
  }
  throw new Error('QR: tekstas per ilgas');
}

/** Režimas „baitai“, teksto ilgis, pats tekstas, pabaiga ir užpildymas iki reikiamo ilgio. */
function dataCodewords(bytes, version) {
  const bits = [];
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  const capacity = VERSIONS[version].data * 8;
  push(0b0100, 4); // režimas „baitai“
  push(bytes.length, 8);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacity - bits.length)); // pabaigos ženklas
  while (bits.length % 8 !== 0) bits.push(0);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
  }
  // Likusi vieta užpildoma pakaitomis 0xEC ir 0x11 (taip reikalauja standartas).
  for (let pad = 0xec; codewords.length < VERSIONS[version].data; pad ^= 0xec ^ 0x11) {
    codewords.push(pad);
  }
  return codewords;
}

// ---------- Langelių lentelė ----------

/** Tuščia lentelė: modules – spalva (true – juodas), reserved – ar langelis jau „užimtas“ rašmenų. */
function emptyGrid(size) {
  const make = () => Array.from({ length: size }, () => new Array(size).fill(false));
  return { size, modules: make(), reserved: make() };
}

function setFixed(grid, row, col, dark) {
  grid.modules[row][col] = dark;
  grid.reserved[row][col] = true;
}

/** Didysis kampo kvadratas (7×7) su baltu rėmeliu aplink. */
function drawFinder(grid, top, left) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const row = top + r;
      const col = left + c;
      if (row < 0 || col < 0 || row >= grid.size || col >= grid.size) continue;
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3)); // 0 – centras, 4 – baltas rėmelis
      setFixed(grid, row, col, ring !== 2 && ring !== 4);
    }
  }
}

/** Mažas lygiavimo kvadratas (5×5), nuo 2 versijos – apatiniame dešiniajame kampe. */
function drawAlignment(grid, center) {
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      setFixed(grid, center + r, center + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    }
  }
}

/** Visi pastovūs rašmenys: kampai, laiko juostos, lygiavimo kvadratas, tamsus langelis. */
function drawPatterns(grid, version) {
  const { size } = grid;
  drawFinder(grid, 0, 0);
  drawFinder(grid, 0, size - 7);
  drawFinder(grid, size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    setFixed(grid, 6, i, i % 2 === 0); // laiko juostos: juodas, baltas, juodas...
    setFixed(grid, i, 6, i % 2 === 0);
  }
  if (version >= 2) drawAlignment(grid, size - 7);
  drawFormat(grid, 0); // rezervuojame vietą; tikrą formatą įrašysime parinkę kaukę
}

/**
 * Formato informacija: klaidų taisymo lygis (L) ir kaukės numeris, apsaugoti BCH kodu.
 * Įrašoma du kartus (prie viršutinio kairiojo kampo ir prie kitų dviejų).
 */
function drawFormat(grid, mask) {
  const { size } = grid;
  const data = (0b01 << 3) | mask; // 01 – lygis L
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i) => ((bits >>> i) & 1) === 1;

  // Pirma kopija – aplink viršutinį kairįjį kampą (row, col).
  for (let i = 0; i <= 5; i++) setFixed(grid, i, 8, bit(i));
  setFixed(grid, 7, 8, bit(6));
  setFixed(grid, 8, 8, bit(7));
  setFixed(grid, 8, 7, bit(8));
  for (let i = 9; i < 15; i++) setFixed(grid, 8, 14 - i, bit(i));
  // Antra kopija – prie viršutinio dešiniojo ir apatinio kairiojo kampų.
  for (let i = 0; i < 8; i++) setFixed(grid, 8, size - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) setFixed(grid, size - 15 + i, 8, bit(i));
  setFixed(grid, size - 8, 8, true); // visada juodas langelis
}

/** Duomenų bitai surašomi „zigzagu“ po du stulpelius iš dešinės, aukštyn ir žemyn pakaitomis. */
function drawData(grid, codewords) {
  const { size } = grid;
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // vertikalios laiko juostos stulpelį praleidžiame
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        if (grid.reserved[row][col]) continue;
        const byte = codewords[index >>> 3] ?? 0;
        grid.modules[row][col] = ((byte >>> (7 - (index & 7))) & 1) === 1;
        index++;
      }
    }
  }
}

// 8 kaukės: jos „sumaišo“ langelius, kad nebūtų didelių vienos spalvos plotų.
const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function applyMask(grid, mask) {
  for (let r = 0; r < grid.size; r++) {
    for (let c = 0; c < grid.size; c++) {
      if (!grid.reserved[r][c] && MASKS[mask](r, c)) grid.modules[r][c] = !grid.modules[r][c];
    }
  }
}

/** „Bauda“ pagal standartą: kuo mažesnė, tuo lengviau kodą nuskaityti. Renkamės geriausią kaukę. */
export function penalty(modules) {
  const size = modules.length;
  let score = 0;
  const lines = [];
  for (let i = 0; i < size; i++) {
    lines.push(modules[i]);
    lines.push(modules.map((row) => row[i]));
  }
  const finderLike = [true, false, true, true, true, false, true];
  for (const line of lines) {
    // 1. Penki ar daugiau vienodų langelių iš eilės.
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) {
        run++;
      } else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    // 3. Rašmuo, panašus į kampo kvadratą (1:1:3:1:1), su 4 baltais langeliais šone.
    for (let i = 0; i + 7 <= size; i++) {
      if (!finderLike.every((dark, k) => line[i + k] === dark)) continue;
      const lightBefore = [1, 2, 3, 4].every((k) => i - k < 0 || !line[i - k]);
      const lightAfter = [0, 1, 2, 3].every((k) => i + 7 + k >= size || !line[i + 7 + k]);
      if (lightBefore || lightAfter) score += 40;
    }
  }
  // 2. Kiekvienas 2×2 vienos spalvos kvadratas.
  for (let r = 0; r + 1 < size; r++) {
    for (let c = 0; c + 1 < size; c++) {
      const color = modules[r][c];
      if (modules[r][c + 1] === color && modules[r + 1][c] === color) {
        if (modules[r + 1][c + 1] === color) score += 3;
      }
    }
  }
  // 4. Juodų ir baltų langelių santykis turėtų būti arti 50 %.
  const dark = modules.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
  return score;
}

/**
 * Tekstas -> QR langeliai: kvadratinis masyvas, true – juodas langelis.
 * Klaida, jei tekstas ilgesnis nei 78 baitai.
 */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const version = chooseVersion(bytes.length);
  const data = dataCodewords(bytes, version);
  const codewords = [...data, ...errorCorrection(data, VERSIONS[version].ec)];

  let best = null;
  for (let mask = 0; mask < MASKS.length; mask++) {
    const grid = emptyGrid(17 + version * 4);
    drawPatterns(grid, version);
    drawData(grid, codewords);
    applyMask(grid, mask);
    drawFormat(grid, mask);
    const score = penalty(grid.modules);
    if (!best || score < best.score) best = { score, modules: grid.modules };
  }
  return best.modules;
}

/**
 * SVG QR kodas (juodi langeliai ant balto fono su 4 langelių balta parašte – be jos telefonai
 * kodo dažnai neatpažįsta). Grąžina <svg> elementą; label – tekstas ekrano skaitytuvams.
 */
export function qrSvg(text, label, doc = globalThis.document) {
  const modules = qrMatrix(text);
  const quiet = 4;
  const total = modules.length + quiet * 2;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${total} ${total}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const background = doc.createElementNS(ns, 'rect');
  background.setAttribute('width', String(total));
  background.setAttribute('height', String(total));
  background.setAttribute('fill', '#fff');
  // Visi juodi langeliai – vienas kelias (path): „M x y h1 v1 h-1 z“ kiekvienam langeliui.
  let d = '';
  modules.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (dark) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    });
  });
  const path = doc.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#000');
  svg.append(background, path);
  return svg;
}

/** PNG paveikslėlio matmenys: kiek pikselių vienam langeliui ir vietos užrašui apačioje. */
export const QR_PNG = { cell: 24, quiet: 4, captionHeight: 120 };

/**
 * QR kodas kaip PNG failas (Blob) spausdinti ar įdėti į skaidrę, Word ar Google dokumentą
 * (SVG ten dažnai neįsideda). Po kodu – užrašas, pvz. „7A · kodas K7B4QX“,
 * kad mokiniai be kameros galėtų kodą įvesti ranka.
 */
export function qrPngBlob(text, caption, doc = globalThis.document) {
  const modules = qrMatrix(text);
  const { cell, quiet, captionHeight } = QR_PNG;
  const size = (modules.length + quiet * 2) * cell;
  const canvas = doc.createElement('canvas');
  canvas.width = size;
  canvas.height = size + captionHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  modules.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (dark) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    });
  });
  ctx.font = `700 ${Math.round(captionHeight * 0.4)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, size / 2, size + captionHeight * 0.35, size - cell * 2);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG nepavyko'))),
      'image/png',
    );
  });
}

/** Failo pavadinimas be tarpų ir keistų simbolių: „7 A klasė“ -> „voluntis-7-a-klase-qr.png“. */
export function qrFileName(className) {
  const safe = String(className ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `voluntis-${safe || 'klase'}-qr.png`;
}
