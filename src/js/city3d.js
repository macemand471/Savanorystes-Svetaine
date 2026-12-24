// Pagrindinio puslapio viršus: pasviręs 3D Vilniaus maketas (WebGL 2).
// Pastatai, miškai, upės ir miesto riba – iš OpenStreetMap, paruošti iš anksto
// faile public/zemelapis/vilnius-3d.json (koordinatės metrais nuo miesto centro).
// Užvedus pelę miestas švelniai pasisuka, o pastatai po pele pakyla ir pagelsta.
// Kiekviename rajone lėtai įsižiebia ir prigęsta keli pastatai (cityLights.js).
// Jei naršyklė neturi WebGL 2, rodome trumpą pranešimą – tekstas ir mygtukai veikia ir be žemėlapio.
import { getLang, t } from './i18n.js';
import { prefersReducedMotion } from './motion.js';
import { districts } from '../data/catalog.js';
import {
  DATA_URL,
  DISTRICT_CENTERS,
  fromBase64,
  readLines,
  readPolygons,
  toXZ,
} from './cityData.js';
import { lightAt, pickLights } from './cityLights.js';
import { createRetry } from './cityRetry.js';
import { protectFromCopy } from './noCopy.js';

// Rajonų (seniūnijų) pavadinimai žemėlapyje. Tikriniai vardai abiem kalbomis vienodi.
const DISTRICT_LABELS = Object.entries(DISTRICT_CENTERS).map(([key, [lat, lon]]) => ({
  name: districts[key].lt,
  p: toXZ(lat, lon),
}));

// ---------- Kameros nustatymai ----------
// Kuo didesnis CAMERA_DISTANCE, tuo toliau kamera ir tuo daugiau miesto matosi.
const CAMERA_DISTANCE = 15500;
const CAMERA_TARGET = [-600, 0, -900]; // į kurį tašką žiūrime (šiek tiek į šiaurės vakarus nuo centro)
const BUILDING_HEIGHT = 3.2; // aukščio daugiklis, kad iš toli pastatai atrodytų trimačiai
// Atstumai (metrais nuo kameros taško), kuriuose sluoksniai pamažu ištirpsta fone.
const FADE_BUILDINGS = [7500, 21000];
const FADE_GROUND = [3000, 24000];
const FADE_LINES = [9000, 22000];
const FADE_LABELS = [9000, 15000];

/** Spalva iš CSS kintamojo (#rrggbb) -> [r, g, b] nuo 0 iki 1. */
function cssColor(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

// ---------- Matricos (4×4, stulpeliais, kaip WebGL) ----------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * Perspektyva. `shiftX` paslenka miestą į šoną (kompiuteryje – į dešinę, kad netrukdytų tekstui),
 * `shiftY` – žemyn (telefone, kad miestas būtų po tekstu). Vienetai: -1…1 ekrano pločio / aukščio.
 */
function perspective(fovY, aspect, near, far, shiftX, shiftY) {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    -shiftX, -shiftY, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]); // prettier-ignore
}

function lookAt(eye, center, up) {
  const z = normalize(sub(eye, center));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]); // prettier-ignore
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  return out;
}

/** Taškas [x, y, z, w] padaugintas iš matricos. */
const transform = (m, v) =>
  [0, 1, 2, 3].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3]);

/** Atvirkštinė matrica (reikia, kad sužinotume, į kurią žemės vietą rodo pelė). */
function invert(a) {
  const o = new Float32Array(16);
  const b00 = a[0] * a[5] - a[1] * a[4];
  const b01 = a[0] * a[6] - a[2] * a[4];
  const b02 = a[0] * a[7] - a[3] * a[4];
  const b03 = a[1] * a[6] - a[2] * a[5];
  const b04 = a[1] * a[7] - a[3] * a[5];
  const b05 = a[2] * a[7] - a[3] * a[6];
  const b06 = a[8] * a[13] - a[9] * a[12];
  const b07 = a[8] * a[14] - a[10] * a[12];
  const b08 = a[8] * a[15] - a[11] * a[12];
  const b09 = a[9] * a[14] - a[10] * a[13];
  const b10 = a[9] * a[15] - a[11] * a[13];
  const b11 = a[10] * a[15] - a[11] * a[14];
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return o;
  det = 1 / det;
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * det;
  o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * det;
  o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * det;
  o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * det;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * det;
  o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * det;
  o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * det;
  o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * det;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * det;
  o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * det;
  o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * det;
  o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * det;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * det;
  o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * det;
  o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * det;
  o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * det;
  return o;
}

// ---------- Šešėliuokliai (shaders) ----------
// Kiekvienas sluoksnis turi mažą programą, kuri nusprendžia jo taškų vietą ir spalvą.
// Bendra taisyklė: kuo toliau nuo kameros taško, tuo labiau spalva susilieja su fonu.

const fade = ([from, to]) => `smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}`;

// Pastatai. Kiekvienas taškas: x, z, aukštis, ar viršus | sienos normalė, ar siena, eilės nr. | centras.
// uProg – kiek pastatų jau „išaugo“ (atsiradimo animacija), uM – pelės vieta žemėje ir stiprumas.
// aL – žiburys: stiprumas ir fazė (0…1), uLit – kiek žiburiai jau įsijungę, uStill – be mirgėjimo.
const VS_BUILDINGS = `#version 300 es
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aC;
layout(location=3) in vec2 aL;
uniform mat4 uVP; uniform vec3 uM; uniform float uProg; uniform float uHx;
uniform float uT; uniform float uLit; uniform float uStill;
out vec3 vN; out float vTop; out float vHov; out vec3 vW; out float vRoof; out float vG; out float vLit;
void main(){
  float ord = aN.w / 32767.0;
  float g = smoothstep(ord * 0.8, ord * 0.8 + 0.2, uProg);
  float d = distance(aC, uM.xy);
  float hov = (1.0 - smoothstep(120.0, 1400.0, d)) * uM.z;
  float wave = max(uStill, 0.5 + 0.5 * sin(uT * (0.68 + 0.24 * aL.y) + aL.y * 12.0));
  vLit = aL.x * uLit * (0.25 + 0.75 * wave);
  float h = aP.z * uHx * g * (1.0 + 1.6 * hov);
  vec3 p = vec3(aP.x, aP.w * h + 0.6, aP.y);
  vRoof = 1.0 - aN.z;
  vN = vRoof > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(vec3(aN.x, 0.0, aN.y) + vec3(1e-4));
  vTop = aP.w; vHov = hov; vW = p; vG = g;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const FS_BUILDINGS = `#version 300 es
precision highp float;
in vec3 vN; in float vTop; in float vHov; in vec3 vW; in float vRoof; in float vG; in float vLit;
uniform vec3 uTarget; uniform vec3 uBg;
out vec4 o;
void main(){
  vec3 L = normalize(vec3(-0.55, 0.78, 0.32));
  float lam = max(dot(vN, L), 0.0);
  vec3 cream = vec3(0.957, 0.949, 0.902);
  vec3 sage = vec3(0.36, 0.42, 0.28);
  vec3 gold = vec3(0.949, 0.718, 0.020);
  vec3 c;
  if (vRoof > 0.5) c = cream * (0.92 + 0.06 * vG);
  else { c = mix(sage, cream * 0.9, lam * 0.9 + 0.08); c *= mix(0.5, 1.0, vTop); }
  c = mix(c, gold, vHov * (vRoof > 0.5 ? 0.9 : 0.5));
  c = mix(c, vRoof > 0.5 ? vec3(1.0, 0.80, 0.22) : gold * 0.85, vLit);
  c = mix(uBg * 1.6, c, 0.35 + 0.65 * vG);
  float f = ${fade(FADE_BUILDINGS)}, distance(vW.xz, uTarget.xz));
  o = vec4(mix(c, uBg, f * 0.9), 1.0);
}`;

// Plokšti sluoksniai ant žemės (žemė, miškai, vanduo, gatvės, ribos).
const VS_FLAT = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec2 aS;
uniform mat4 uVP; uniform float uY;
out vec3 vW; out vec2 vS;
void main(){ vW = vec3(aP.x, uY, aP.y); vS = aS; gl_Position = uVP * vec4(vW, 1.0); }`;

const FS_GROUND = `#version 300 es
precision highp float;
in vec3 vW; uniform vec3 uTarget; uniform vec3 uBg; out vec4 o;
void main(){
  float d = distance(vW.xz, uTarget.xz);
  o = vec4(mix(uBg * 1.3, uBg * 0.8, ${fade(FADE_GROUND)}, d)), 1.0);
}`;

// Miškai: permatoma žalia su eglučių raštu (kaip 2D žemėlapyje).
const FS_FOREST = `#version 300 es
precision highp float;
in vec3 vW; uniform vec3 uTarget; uniform vec3 uBg; out vec4 o;
void main(){
  vec2 q = vW.xz / 160.0; float row = floor(q.y); q.x += mod(row, 2.0) * 0.5;
  vec2 f = fract(q) - 0.5;
  float tri = step(-0.32, f.y) * step(f.y, 0.22) * step(abs(f.x), (f.y + 0.32) * 0.42);
  float fadeOut = 1.0 - ${fade(FADE_GROUND)}, distance(vW.xz, uTarget.xz));
  o = vec4(vec3(0.37, 0.455, 0.21), 0.18 + tri * 0.3 * fadeOut);
}`;

// Vanduo: geltonas su lėtai judančiais atspindžiais.
const FS_WATER = `#version 300 es
precision highp float;
in vec3 vW; uniform float uT; uniform vec3 uTarget; uniform vec3 uBg; out vec4 o;
void main(){
  float s1 = sin(vW.x * 0.021 + vW.z * 0.013 + uT * 1.4);
  float s2 = sin(vW.x * 0.008 - vW.z * 0.019 - uT * 0.9);
  float sh = 0.5 + 0.5 * s1 * s2;
  vec3 c = mix(vec3(0.85, 0.60, 0.02), vec3(1.0, 0.90, 0.48), sh);
  float f = ${fade(FADE_LINES)}, distance(vW.xz, uTarget.xz));
  o = vec4(mix(c, uBg, f * 0.85), 1.0);
}`;

// Upių švytėjimas: plati juosta, kurios šviesa banguoja palei upę.
const VS_GLOW = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aS;
uniform mat4 uVP; out float vSide; out vec2 vS; out vec3 vW;
void main(){ vSide = aP.z; vS = aS; vW = vec3(aP.x, 1.0, aP.y); gl_Position = uVP * vec4(vW, 1.0); }`;

const FS_GLOW = `#version 300 es
precision highp float;
in float vSide; in vec2 vS; in vec3 vW; uniform float uT; uniform float uA; uniform vec3 uTarget; uniform vec3 uBg; out vec4 o;
void main(){
  float a = exp(-vSide * vSide * 3.2) * uA * (0.75 + 0.25 * sin(vS.x * 0.0035 - uT * 1.6));
  a *= 1.0 - ${fade(FADE_LINES)}, distance(vW.xz, uTarget.xz));
  vec3 gold = vec3(0.949, 0.718, 0.020);
  o = vec4(gold * a + uBg * (1.0 - a), 1.0);
}`;

// Linijos (gatvės, rajonų ir miesto ribos). uDash > 0 – punktyras.
const FS_LINES = `#version 300 es
precision highp float;
in vec3 vW; in vec2 vS; uniform vec4 uC; uniform vec3 uTarget; uniform float uDash; out vec4 o;
void main(){
  float a = uC.a * (1.0 - ${fade(FADE_LINES)}, distance(vW.xz, uTarget.xz)));
  if (uDash > 0.0) a *= step(0.45, fract(vS.x / uDash));
  o = vec4(uC.rgb, a);
}`;

// ---------- WebGL pagalbininkai ----------

function createProgram(gl, vertexSource, fragmentSource) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  // Visų kintamųjų (uniform) vietos pagal vardą, pvz. uniforms.uVP.
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
}

/**
 * Sukuria piešiamą objektą. `buffers` – [{ data, attribs: [{ loc, size, type, stride, offset }] }],
 * `indices` – trikampių ar linijų indeksai, `mode` – gl.TRIANGLES arba gl.LINES.
 */
function createMesh(gl, buffers, indices, mode) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (const { data, attribs } of buffers) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const a of attribs) {
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(
        a.loc,
        a.size,
        a.type ?? gl.FLOAT,
        a.normalized ?? false,
        a.stride ?? 0,
        a.offset ?? 0,
      );
    }
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const indexType = indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  return {
    draw() {
      gl.bindVertexArray(vao);
      gl.drawElements(mode, indices.length, indexType, 0);
    },
  };
}

const indexArray = (list, vertexCount) =>
  vertexCount < 65536 ? new Uint16Array(list) : new Uint32Array(list);

/** Linijos -> GL_LINES atkarpos su nueitu atstumu kiekviename taške (punktyrui). */
function lineGeometry(lines) {
  const count = lines.v.length / 2;
  const pos = new Float32Array(count * 2);
  const along = new Float32Array(count * 2);
  const idx = [];
  let start = 0;
  for (const size of lines.n) {
    let length = 0;
    for (let j = 0; j < size; j++) {
      const i = start + j;
      pos[2 * i] = lines.v[2 * i];
      pos[2 * i + 1] = lines.v[2 * i + 1];
      if (j > 0) {
        length += Math.hypot(
          lines.v[2 * i] - lines.v[2 * i - 2],
          lines.v[2 * i + 1] - lines.v[2 * i - 1],
        );
        idx.push(i - 1, i);
      }
      along[2 * i] = length;
    }
    for (let j = 0; j < size; j++) {
      along[2 * (start + j) + 1] = length > 0 ? along[2 * (start + j)] / length : 0;
    }
    start += size;
  }
  return { pos, along, idx: indexArray(idx, count) };
}

/** Upės linija -> plati juosta iš trikampių (švytėjimui). Kryptis – pasroviui. */
function ribbonGeometry(lines, halfWidth) {
  const pos = [];
  const along = [];
  const idx = [];
  let start = 0;
  let base = 0;
  for (const size of lines.n) {
    const pts = [];
    for (let j = 0; j < size; j++)
      pts.push([lines.v[2 * (start + j)], lines.v[2 * (start + j) + 1]]);
    start += size;
    if (size < 2) continue;
    if (pts[0][0] - pts[0][1] < pts[size - 1][0] - pts[size - 1][1]) pts.reverse();
    let length = 0;
    const lengths = [0];
    for (let j = 1; j < size; j++) {
      length += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
      lengths.push(length);
    }
    for (let j = 0; j < size; j++) {
      // Kryptis skaičiuojama per kelis taškus, kad juosta būtų lygi.
      const a = pts[Math.max(j - 3, 0)];
      const c = pts[Math.min(j + 3, size - 1)];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const nx = -(c[1] - a[1]) / l;
      const ny = (c[0] - a[0]) / l;
      const [x, z] = pts[j];
      pos.push(
        x + nx * halfWidth,
        z + ny * halfWidth,
        1,
        x - nx * halfWidth,
        z - ny * halfWidth,
        -1,
      );
      const share = lengths[j] / (length || 1);
      along.push(lengths[j], share, lengths[j], share);
      if (j > 0) {
        const q = base + 2 * (j - 1);
        idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
    base += 2 * size;
  }
  return { pos: new Float32Array(pos), along: new Float32Array(along), idx: indexArray(idx, base) };
}

/**
 * Pastatai -> viena didelė trikampių krūva (stogai + sienos).
 * Kiekvienas taškas – 10 skaičių (Int16): x, z, aukštis, ar viršus | normalė x, z, ar siena, eilės nr. | centras x, z.
 */
function buildingGeometry(b) {
  const count = b.n.length;
  let vertices = 0;
  let indices = 0;
  for (const n of b.n) {
    vertices += 5 * n;
    indices += 3 * (n - 2) + 6 * n;
  }
  const VB = new Int16Array(vertices * 10);
  const spots = []; // [x, z, plotas] – iš jų parenkami žiburiai
  const IB = new Uint32Array(indices);
  let vo = 0; // kiek taškų jau įrašyta
  let io = 0; // kiek indeksų jau įrašyta
  let po = 0; // kuris pastato kampas duomenyse
  let to = 0; // kuris paruoštas stogo trikampis duomenyse
  const put = (vertex, values) => VB.set(values, vertex * 10);

  for (let k = 0; k < count; k++) {
    const n = b.n[k];
    const h = b.h[k];
    const order = Math.round((k / count) * 32767); // pastatai „išauga“ pamažu, ne visi kartu
    let cx = 0;
    let cz = 0;
    let area = 0;
    for (let j = 0; j < n; j++) {
      const x = b.v[2 * (po + j)];
      const z = b.v[2 * (po + j) + 1];
      const next = (j + 1) % n;
      cx += x;
      cz += z;
      area += x * b.v[2 * (po + next) + 1] - b.v[2 * (po + next)] * z;
    }
    cx = Math.round(cx / n);
    cz = Math.round(cz / n);
    const sign = area > 0 ? 1 : -1;
    spots.push([cx, cz, Math.abs(area) / 2]);

    // Stogas
    for (let j = 0; j < n; j++) {
      put(vo + j, [b.v[2 * (po + j)], b.v[2 * (po + j) + 1], h, 1, 0, 0, 0, order, cx, cz]);
    }
    if (b.f[k]) {
      for (let q = 0; q < 3 * (n - 2); q++) IB[io++] = vo + b.t[to++];
    } else {
      for (let j = 1; j < n - 1; j++) IB.set([vo, vo + j, vo + j + 1], (io += 3) - 3);
    }

    // Sienos: kiekvienai kraštinei – keturkampis iš dviejų trikampių
    const wallStart = vo + n;
    for (let j = 0; j < n; j++) {
      const next = (j + 1) % n;
      const ax = b.v[2 * (po + j)];
      const az = b.v[2 * (po + j) + 1];
      const bx = b.v[2 * (po + next)];
      const bz = b.v[2 * (po + next) + 1];
      let nx = sign * (bz - az);
      let nz = -sign * (bx - ax);
      const l = Math.hypot(nx, nz) || 1;
      nx = Math.round((nx / l) * 1000);
      nz = Math.round((nz / l) * 1000);
      const q0 = wallStart + 4 * j;
      const corners = [
        [ax, az, 0],
        [bx, bz, 0],
        [bx, bz, 1],
        [ax, az, 1],
      ];
      corners.forEach(([x, z, top], m) => put(q0 + m, [x, z, h, top, nx, nz, 1, order, cx, cz]));
      IB.set([q0, q0 + 1, q0 + 2, q0, q0 + 2, q0 + 3], io);
      io += 6;
    }
    vo += 5 * n;
    po += n;
  }
  return { VB, IB, spots };
}

/** Kiekvienam pastatų taškui – jo žiburio stiprumas ir fazė (0…255; 4 baitai, nes taip reikia WebGL). */
function lightBuffer(cornerCounts, spots, lights) {
  const total = cornerCounts.reduce((sum, n) => sum + 5 * n, 0); // 5 – kaip buildingGeometry
  const out = new Uint8Array(total * 4);
  let vertex = 0;
  spots.forEach(([x, z], k) => {
    const [strength, phase] = lightAt(x, z, lights);
    const end = vertex + 5 * cornerCounts[k];
    for (; vertex < end; vertex++) out.set([strength * 255, phase * 255], vertex * 4);
  });
  return out;
}

// ---------- Paleidimas ----------

/** Miesto duomenys. Jei nepavyko, kitą kartą siunčiame iš naujo, o pavykus – laikome atmintyje. */
let cityData = null;
async function loadData() {
  if (!cityData) {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(String(response.status));
    cityData = await response.json();
  }
  return cityData;
}

/** Pakeičia canvas nauju tokiu pat: sugedęs canvas liktų juodas ir WebGL jame nebeveiktų. */
function freshCanvas(root, selector) {
  const old = root.querySelector(selector);
  const canvas = old.cloneNode();
  old.replaceWith(canvas);
  return canvas;
}

/**
 * Paleidžia 3D žemėlapį sekcijoje `root` (joje yra canvas[data-city-gl] ir canvas[data-city-labels]).
 * `status` – elementas pranešimams („Kraunamas…“ arba klaida).
 * Sugedus (dingo WebGL kontekstas, neatsisiuntė duomenys) žemėlapis paleidžiamas iš naujo:
 * kelis kartus po pauzės ir kaskart, kai žmogus vėl atslenka iki jo.
 */
export function startCity(root, status) {
  let state = 'loading'; // loading | ready | failed
  let stopDrawing = null;

  const say = (key) => {
    status.dataset.i18n = key;
    status.textContent = key ? t(key, getLang()) : '';
    status.hidden = !key;
  };

  const start = async () => {
    state = 'loading';
    const canvas = freshCanvas(root, '[data-city-gl]');
    const labelCanvas = freshCanvas(root, '[data-city-labels]');
    protectFromCopy(canvas, labelCanvas);
    // Pranešimai iš seno, jau pakeisto canvas mūsų nebedomina.
    const isCurrent = () => canvas.isConnected;
    canvas.addEventListener('webglcontextlost', () => {
      if (isCurrent()) fail('home.city.error');
    });

    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) {
      fail('home.city.noWebgl');
      return;
    }
    say('home.city.loading');
    try {
      const data = await loadData();
      if (!isCurrent()) return;
      stopDrawing = draw(root, canvas, labelCanvas, gl, data);
      state = 'ready';
      say('');
    } catch (error) {
      console.error(error);
      if (isCurrent()) fail('home.city.error');
    }
  };
  const retry = createRetry(start);

  const fail = (key) => {
    state = 'failed';
    stopDrawing?.();
    stopDrawing = null;
    // Vietoj juodo stačiakampio lieka žalias sekcijos fonas.
    freshCanvas(root, '[data-city-gl]');
    freshCanvas(root, '[data-city-labels]');
    const willRetry = retry.later();
    say(willRetry && key === 'home.city.error' ? 'home.city.loading' : key);
  };

  start();
  new IntersectionObserver((entries) => {
    if (entries.at(-1).isIntersecting && state === 'failed') retry.now();
  }).observe(root);
}

/** Piešia miestą, kol iškviečiama grąžinta funkcija (ji sustabdo piešimą). */
function draw(root, canvas, labelCanvas, gl, data) {
  const reduce = prefersReducedMotion();
  const ctx = labelCanvas.getContext('2d');
  const background = cssColor('--city-bg', '#1b2310');

  // Sluoksniai iš duomenų failo
  const b = data.b;
  const cornerCounts = fromBase64(b.n, Uint8Array);
  const buildings = buildingGeometry({
    v: fromBase64(b.v, Int16Array),
    n: cornerCounts,
    h: fromBase64(b.h, Uint8Array),
    f: fromBase64(b.f, Uint8Array),
    t: fromBase64(b.t, Uint8Array),
  });
  const lights = pickLights(buildings.spots, DISTRICT_LABELS);
  const S = gl.SHORT;
  const buildingMesh = createMesh(
    gl,
    [
      {
        data: buildings.VB,
        attribs: [
          { loc: 0, size: 4, type: S, stride: 20, offset: 0 },
          { loc: 1, size: 4, type: S, stride: 20, offset: 8 },
          { loc: 2, size: 2, type: S, stride: 20, offset: 16 },
        ],
      },
      {
        data: lightBuffer(cornerCounts, buildings.spots, lights),
        attribs: [{ loc: 3, size: 2, type: gl.UNSIGNED_BYTE, normalized: true, stride: 4 }],
      },
    ],
    buildings.IB,
    gl.TRIANGLES,
  );

  const polygonMesh = (layer) => {
    const p = readPolygons(layer);
    return createMesh(
      gl,
      [{ data: Float32Array.from(p.v), attribs: [{ loc: 0, size: 2 }] }],
      p.i,
      gl.TRIANGLES,
    );
  };
  const lineMesh = (layer) => {
    const g = lineGeometry(readLines(layer));
    return createMesh(
      gl,
      [
        { data: g.pos, attribs: [{ loc: 0, size: 2 }] },
        { data: g.along, attribs: [{ loc: 1, size: 2 }] },
      ],
      g.idx,
      gl.LINES,
    );
  };
  const ribbonMesh = (layer, halfWidth) => {
    const r = ribbonGeometry(readLines(layer), halfWidth);
    return createMesh(
      gl,
      [
        { data: r.pos, attribs: [{ loc: 0, size: 3 }] },
        { data: r.along, attribs: [{ loc: 1, size: 2 }] },
      ],
      r.idx,
      gl.TRIANGLES,
    );
  };

  const R = 30000; // žemės kvadrato pusė metrais
  const ground = createMesh(
    gl,
    [{ data: new Float32Array([-R, -R, R, -R, R, R, -R, R]), attribs: [{ loc: 0, size: 2 }] }],
    new Uint16Array([0, 1, 2, 0, 2, 3]),
    gl.TRIANGLES,
  );
  const forest = polygonMesh(data.g);
  const water = polygonMesh(data.w);
  const glowNeris = ribbonMesh(data.r_Neris, 420);
  const glowVilnia = ribbonMesh(data.r_Vilnia, 260);
  const districtLines = lineMesh(data.adm);
  const cityLine = lineMesh(data.city);
  const roads = lineMesh(data.s_major);

  const pBuildings = createProgram(gl, VS_BUILDINGS, FS_BUILDINGS);
  const pGround = createProgram(gl, VS_FLAT, FS_GROUND);
  const pForest = createProgram(gl, VS_FLAT, FS_FOREST);
  const pWater = createProgram(gl, VS_FLAT, FS_WATER);
  const pGlow = createProgram(gl, VS_GLOW, FS_GLOW);
  const pLines = createProgram(gl, VS_FLAT, FS_LINES);

  // Pelė: kur ji yra ir ar sekcijoje
  const pointer = { x: 0, y: 0, inside: false };
  const onMove = (event) => {
    const rect = root.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = event.pointerType === 'mouse';
  };
  const onLeave = () => (pointer.inside = false);
  root.addEventListener('pointermove', onMove, { passive: true });
  root.addEventListener('pointerleave', onLeave);

  // Dydis: canvas pikselių tiek, kiek ekrane (ryškiuose ekranuose – iki 2 kartų daugiau)
  let W = 1;
  let H = 1;
  let DPR = 1;
  const resize = () => {
    DPR = Math.min(globalThis.devicePixelRatio || 1, 2);
    W = Math.max(1, root.clientWidth);
    H = Math.max(1, root.clientHeight);
    for (const c of [canvas, labelCanvas]) {
      c.width = Math.round(W * DPR);
      c.height = Math.round(H * DPR);
    }
  };
  resize();
  // Pakeitus canvas dydį, jo vaizdas išsivalo (tampa juodas). Todėl iškart nupiešiame iš naujo,
  // kitaip vienam kadrui sumirga juodai. `frame` aprašyta žemiau, bet čia ji kviečiama tik vėliau.
  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (visible) frame((performance.now() - startTime) / 1000);
  });
  resizeObserver.observe(root);
  // Kai sekcija nematoma (nuslinkus žemyn), nepiešiame – taupome bateriją.
  let visible = true;
  // Greitai nuslinkus ir grįžus pranešimai ateina keli iš karto – galioja paskutinis.
  const visibleObserver = new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
  });
  visibleObserver.observe(root);

  // Kur baigiasi tekstas (pikseliais nuo sekcijos viršaus). Telefone miestas – žemiau jo.
  const copy = root.querySelector('.h-city-copy');
  const copyBottom = () => Math.min(H * 0.75, copy ? copy.offsetTop + copy.offsetHeight : 0);
  // Laisvos vietos vidurys, -1…1 (aukštyn teigiama), kaip to reikia perspektyvai.
  const cityCenterY = () => 1 - (copyBottom() + H) / H;

  const cam = { mx: 0, my: 0, hover: 0, gx: 0, gz: 0 };
  gl.clearColor(...background, 1);
  const startTime = performance.now();

  const setCommon = (p, VP, target, time) => {
    gl.useProgram(p.program);
    const u = p.uniforms;
    gl.uniformMatrix4fv(u.uVP, false, VP);
    if (u.uTarget) gl.uniform3f(u.uTarget, target[0], 0, target[2]);
    if (u.uBg) gl.uniform3f(u.uBg, ...background);
    if (u.uT) gl.uniform1f(u.uT, time);
    if (u.uY) gl.uniform1f(u.uY, 0);
  };

  const frame = (time) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    const aspect = W / H;
    const wide = W >= 900;

    // Kamera švelniai seka pelę; be pelės – lėtai „kvėpuoja“ pirmyn atgal.
    const nx = pointer.inside ? (pointer.x / W) * 2 - 1 : 0;
    const ny = pointer.inside ? (pointer.y / H) * 2 - 1 : 0;
    const ease = reduce ? 1 : 0.06;
    const idle = reduce ? 0 : Math.sin(time * 0.17) * 0.05;
    cam.mx += ((pointer.inside ? nx : idle) - cam.mx) * ease;
    cam.my += (ny - cam.my) * ease;
    cam.hover += ((pointer.inside ? 1 : 0) - cam.hover) * 0.08;
    const yaw = -0.16 + cam.mx * 0.17;
    const elevation = 0.74 - cam.my * 0.08;
    // Telefone miestas piešiamas laisvoje vietoje po tekstu, todėl skaičiuojame pagal jos dydį.
    const free = wide ? H : H - copyBottom();
    const distance = CAMERA_DISTANCE * Math.max(1, (1.45 * free) / W) * (wide ? 1 : H / free);
    const target = [CAMERA_TARGET[0] + cam.mx * 300, 0, CAMERA_TARGET[2] + cam.my * 200];
    const eye = [
      target[0] + distance * Math.cos(elevation) * Math.sin(yaw),
      distance * Math.sin(elevation),
      target[2] + distance * Math.cos(elevation) * Math.cos(yaw),
    ];
    const P = perspective(
      (28 * Math.PI) / 180,
      aspect,
      300,
      90000,
      wide ? 0.3 : 0,
      wide ? 0 : cityCenterY(),
    );
    const VP = multiply(P, lookAt(eye, target, [0, 1, 0]));

    // Į kurią žemės vietą rodo pelė (spindulys nuo ekrano iki žemės y = 0)
    if (pointer.inside) {
      const iv = invert(VP);
      const ndx = (pointer.x / W) * 2 - 1;
      const ndy = 1 - (pointer.y / H) * 2;
      const toWorld = (z) => {
        const v = transform(iv, [ndx, ndy, z, 1]);
        return [v[0] / v[3], v[1] / v[3], v[2] / v[3]];
      };
      const a = toWorld(-1);
      const c = toWorld(1);
      const k = a[1] / (a[1] - c[1]);
      if (k > 0) {
        cam.gx += (a[0] + (c[0] - a[0]) * k - cam.gx) * 0.25;
        cam.gz += (a[2] + (c[2] - a[2]) * k - cam.gz) * 0.25;
      }
    }
    // Pastatų „išaugimas“: per ~2,6 s nuo įsikėlimo
    const grow = reduce ? 1.2 : Math.min(1.2, Math.max(0, (time - 0.25) / 2.6));
    const linesIn = Math.min(1, grow * 1.5);

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    setCommon(pGround, VP, target, time);
    ground.draw();
    setCommon(pForest, VP, target, time);
    forest.draw();

    setCommon(pLines, VP, target, time);
    const u = pLines.uniforms;
    gl.uniform1f(u.uY, 0.5);
    gl.uniform1f(u.uDash, 0);
    gl.uniform4f(u.uC, 0.957, 0.949, 0.902, 0.08);
    roads.draw();
    gl.uniform4f(u.uC, 0.957, 0.949, 0.902, 0.42 * linesIn);
    districtLines.draw();
    gl.uniform4f(u.uC, 0.949, 0.718, 0.02, 0.6 * linesIn);
    gl.uniform1f(u.uDash, 140);
    cityLine.draw();

    setCommon(pWater, VP, target, time);
    water.draw();

    // Švytėjimas: maišome „šviesiausią“ spalvą (MAX), kad juostos nepatamsintų vandens.
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.blendEquation(gl.MAX);
    setCommon(pGlow, VP, target, time);
    gl.uniform1f(pGlow.uniforms.uA, 0.55);
    glowNeris.draw();
    gl.uniform1f(pGlow.uniforms.uA, 0.4);
    glowVilnia.draw();
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);

    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    setCommon(pBuildings, VP, target, time);
    const bu = pBuildings.uniforms;
    gl.uniform3f(bu.uM, cam.gx, cam.gz, cam.hover);
    gl.uniform1f(bu.uProg, grow);
    // Žiburiai įsijungia, kai pastatai jau beveik išaugę
    gl.uniform1f(bu.uLit, reduce ? 1 : Math.min(1, Math.max(0, (time - 2.4) / 1.4)));
    gl.uniform1f(bu.uStill, reduce ? 1 : 0);
    gl.uniform1f(bu.uHx, BUILDING_HEIGHT);
    buildingMesh.draw();

    drawLabels(ctx, VP, target, time, { W, H, DPR, wide });
  };

  let nextFrame = 0;
  const step = () => {
    nextFrame = requestAnimationFrame(step);
    if (visible) frame((performance.now() - startTime) / 1000);
  };
  step();

  return () => {
    cancelAnimationFrame(nextFrame);
    resizeObserver.disconnect();
    visibleObserver.disconnect();
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerleave', onLeave);
  };
}

/** Rajonų pavadinimai – paprastas 2D tekstas virš 3D vaizdo. */
function drawLabels(ctx, VP, target, time, { W, H, DPR, wide }) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const appear = Math.min(1, Math.max(0, (time - 2.2) / 1.2));
  if (appear <= 0) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const project = (p, y) => {
    const c = transform(VP, [p[0], y, p[1], 1]);
    if (c[3] <= 0) return null;
    const x = ((c[0] / c[3]) * 0.5 + 0.5) * W;
    const sy = (0.5 - (c[1] / c[3]) * 0.5) * H;
    if (x < 0 || x > W || sy < 0 || sy > H) return null;
    return [x, sy, Math.hypot(p[0] - target[0], p[1] - target[2])];
  };

  ctx.font = `700 ${wide ? 11 : 10}px "Plus Jakarta Sans", sans-serif`;
  const [near, far] = FADE_LABELS;
  for (const { name, p } of DISTRICT_LABELS) {
    const s = project(p, 120);
    if (!s) continue;
    const a = appear * (1 - Math.min(1, Math.max(0, (s[2] - near) / (far - near))));
    if (a <= 0.02) continue;
    const text = name.toUpperCase().split('').join(String.fromCharCode(8202)); // retesnės raidės
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(27,35,16,${0.75 * a})`;
    ctx.strokeText(text, s[0], s[1]);
    ctx.fillStyle = `rgba(244,242,230,${0.92 * a})`;
    ctx.fillText(text, s[0], s[1]);
  }
}
