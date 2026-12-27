import * as THREE from 'three';
import { wallSegment } from '../buildings/roofs.js';
import { polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, rnd, sh } from '../core/util.js';
import { std } from '../render/materials.js';
import { mkCanvas } from '../render/paint.mjs';
import { scene } from '../render/renderer.js';
import { toTex } from '../render/textures.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { terrainH } from '../world/terrain.js';
import { lmBar, lmBoxL } from './helpers.js';
import { LOT, LOT_FENCE, LOT_FOOT, LOT_WALL, lotWalls } from './rigas-street.mjs';

/* ---------- the vacant lot at the corner of Viestura iela, Rīgas iela 57 ----------
   Where it lies and how high its fence is: src/landmarks/rigas-street.mjs. Here are the boards with the pictures on them, the posts and the braces
   behind, the wall of grey blocks by the drive, the earth and the rubble within. The pictures are painted here by hand after
   Mapillary photographs of 2020 and 2021 (their composition, not their pixels): along Rīgas iela a steam engine in clouds of
   steam between tongues of fire and a red and white ribbon, for the 160 years of the railway in Daugavpils; along Viestura
   iela bands of blue, red-brown and green with a snail, a mask and a tower. The signatures of the painters are left out. */
const PX = 2048, WIDE = [1270, 1760], TALL = [240, 245], ROOM = 6;   // the pictures in centimetres, one under the other on a canvas PX wide
const K0 = PX / WIDE[0], K1 = PX / WIDE[1], ROW1 = Math.ceil(TALL[0] * K0) + ROOM, PY = ROW1 + Math.ceil(TALL[1] * K1);

// the frame of a line for lmBoxL: u along it, v towards the street
const frame = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0], a[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L, L]; };
const to = (f, u, v) => [f[0] + f[2] * u - f[3] * v, f[1] + f[3] * u + f[2] * v];

function lmRigasLot(G) {
  const WOOD = hb('#675a49'), POST = hb('#4f463b'), STUB = hb('#77716a'), pic = { p: [], n: [], uv: [], i: [] };
  LOT_FENCE.forEach(({ a, b, parts }, side) => {
    const f = frame(a, b), end = parts[parts.length - 1][1];
    for (const [s0, s1, h] of parts) {
      const n = Math.max(1, Math.round((s1 - s0) / 2.5));   // sheets of 2.5 m, a post at each joint
      for (let k = 0; k < n; k++) {
        const u0 = s0 + (s1 - s0) * k / n, u1 = s0 + (s1 - s0) * (k + 1) / n;
        lmBoxL(G, f, u0, u1, -0.02, 0.015, LOT_FOOT - 0.02, h, sh(WOOD, 0.9 + 0.2 * rnd(k + s0, 3)));
        lmBoxL(G, f, u0, !side && u1 === end ? u1 + 0.12 : u1, -0.16, 0.12, -0.25, LOT_FOOT, STUB);   // past the corner, to close it
        for (const y of [0.75, 1.65]) lmBoxL(G, f, u0, u1, -0.07, -0.02, y, y + 0.09, POST);
        lmBoxL(G, f, u0, u0 + 0.09, -0.15, -0.02, 0, h + (rnd(u0, 7) < 0.4 ? 0.1 : -0.04), POST);
        face(pic, f, side, u0, u1, h);
      }
    }
    lmBoxL(G, f, end - 0.09, end, -0.15, -0.02, 0, parts[parts.length - 1][2], POST);
    for (let u = 1.4; u < end; u += 3.6) { const p = to(f, u, -1.2), q = to(f, u, -0.12); lmBar(G, [p[0], 0, p[1]], [q[0], 1.7, q[1]], 0.08, POST); }
  });
  blocks(G); rubble(G);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pic.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pic.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pic.uv, 2)); g.setIndex(pic.i);
  const t = toTex(paint(), true, false); t.minFilter = THREE.LinearMipmapLinearFilter;
  const m = new THREE.Mesh(g, std({ map: t, roughness: 0.9, metalness: 0 }, 'lm-vr-tact')); m.receiveShadow = true; scene.add(m);
  for (const [ax, az, bx, bz, half, h] of lotWalls()) {   // stopped by it, over it by a climb
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2), P = k => [ax + (bx - ax) * k / n, az + (bz - az) * k / n];
    for (let k = 0; k < n; k++) { const p = P(k), q = P(k + 1); wallSegment(p[0], p[1], q[0], q[1], half, Math.max(terrainH(...p), terrainH(...q)) + h, -Infinity, WALL_TAG); }
  }
}

// a sheet with its share of the picture: the stub under the boards, its ledge, the boards
function face(pic, f, side, u0, u1, h) {
  const U = u => u * 100 / WIDE[side], V = y => { const row = side ? ROW1 : 0, k = side ? K1 : K0; return 1 - (row + Math.max(0.5, TALL[side] - y * 100) * k) / PY; };
  const out = [-f[3], 0, f[2]], quad = (y0, v0, y1, v1, n) => {
    const k = pic.p.length / 3;
    for (const [u, y, v] of [[u0, y0, v0], [u1, y0, v0], [u1, y1, v1], [u0, y1, v1]]) { const p = to(f, u, v); pic.p.push(p[0], y, p[1]); pic.n.push(...n); pic.uv.push(U(u), V(Math.max(0.02, y) + (n[1] ? (0.12 - v) * 0.5 : 0))); }
    pic.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  quad(-0.25, 0.125, LOT_FOOT + 0.004, 0.125, out); quad(LOT_FOOT + 0.004, 0.125, LOT_FOOT + 0.004, 0.02, [0, 1, 0]); quad(LOT_FOOT, 0.02, h, 0.02, out);
}

// the wall by the drive: grey blocks laid dry, seven courses, some gone from the top one
function blocks(G) {
  const f = frame(LOT[0], LOT[3]), ROWS = 7, H = LOT_WALL.h / ROWS, W = 0.58, C = hb('#85827c'), n = Math.floor(f[4] / W), w = LOT_WALL.half;
  lmBoxL(G, f, 0.02, f[4], -w + 0.02, w - 0.02, -0.2, LOT_WALL.h - H, sh(C, 0.42));
  for (let j = 0; j < ROWS; j++) for (let i = 0; i <= n; i++) {
    if (j === ROWS - 1 && rnd(i, 71) < 0.22) continue;
    const u0 = Math.max(0, (i - (j & 1 ? 0.5 : 0)) * W), u1 = Math.min(f[4], u0 + (i === 0 && j & 1 ? W / 2 : W) - 0.012); if (u1 - u0 < 0.08) continue;
    const e = 0.02 * rnd(i * 7 + j, 73), q = sh(C, 0.78 + 0.36 * rnd(i * 13 + j * 5, 79));
    lmBoxL(G, f, u0, u1, -w - e, w + e, j * H + (j ? 0.01 : -0.2), (j + 1) * H, q, false);
  }
}

// broken bricks and pieces of concrete on the earth: three heaps (across from the drive, away from Rīgas iela, how far they reach) and single ones
function rubble(G) {
  const f = frame(LOT[0], LOT[1]), COLS = ['#928d84', '#7b6355', '#a09b92', '#7d574b', '#78726a'].map(hb);
  const HEAPS = [[8.9, 6.6, 1.7], [2.2, 3.4, 1.3], [6.2, 11.4, 1.5]];
  const piece = (u, v, y, size, k) => {
    const p = to(f, u, -v), a = rnd(k, 11) * 6.28, l = size * (0.6 + rnd(k, 13)), b = size * (0.35 + 0.4 * rnd(k, 17));
    lmBoxL(G, [p[0], p[1], Math.cos(a), Math.sin(a)], -l, l, -b, b, y - 0.06, y + size * (0.4 + 0.5 * rnd(k, 19)), COLS[Math.floor(rnd(k, 23) * COLS.length)], false);
  };
  let k = 1;
  for (const [u, v, r] of HEAPS) for (let i = 0; i < 16; i++, k++) { const d = Math.sqrt(rnd(k, 29)) * r, a = rnd(k, 31) * 6.28; piece(u + Math.cos(a) * d, v + Math.sin(a) * d, 0.28 * (1 - d / r), 0.09 + 0.15 * rnd(k, 37), k); }
  for (let i = 0; i < 30; i++, k++) piece(0.8 + 11 * rnd(k, 41), 0.8 + 13 * rnd(k, 43), 0, 0.05 + 0.07 * rnd(k, 47), k);
}

/* the earth within, in the sheet of the paving (src/landmarks/rigas.js floors): squares of a metre, each corner its own colour; by the wall of
   blocks and towards the yards the grass comes in. The strip along Viestura iela and the drive between the lot and the house 55 */
function lotFloor(b) {
  const EARTH = ['#6d6152', '#7d7262', '#5d5144', '#8a8071'].map(hb), NU = 12, NV = 14;
  // rough: the squares are torn, their inner corners off by up to so many metres
  const grid = (A, B, C, D, nu, nv, tone, skip, rough = 0) => {
    const at = (i, j) => { const k = i + j * 37, u = (i + (i % nu ? rough * (rnd(k, 65) - 0.5) : 0)) / nu, v = (j + (j ? rough * (rnd(k, 69) - 0.5) : 0)) / nv, x = (A[0] * (1 - u) + B[0] * u) * (1 - v) + (D[0] * (1 - u) + C[0] * u) * v, z = (A[1] * (1 - u) + B[1] * u) * (1 - v) + (D[1] * (1 - u) + C[1] * u) * v, q = b.vert(x, 0, z, 0, 1, 0, tone(i, j)); b.laid(q, x, z, LAY.FLAT); return q; };
    const V = []; for (let j = 0; j <= nv; j++) V.push(Array.from({ length: nu + 1 }, (_, i) => at(i, j)));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (!skip(i, j, 0)) b.triUp(V[j][i], V[j][i + 1], V[j + 1][i + 1]); if (!skip(i, j, 1)) b.triUp(V[j][i], V[j + 1][i + 1], V[j + 1][i]); }
  };
  grid(...LOT, NU, NV, (i, j) => sh(EARTH[Math.floor(rnd(i + j * 31, 51) * 4)], 0.9 + 0.2 * rnd(i * 5 + j, 53)), (i, j, k) => (j > NV - 4 && rnd(i + j * 17 + k * 311, 57) < 0.3 * (j - NV + 4)) || (i === 0 && k && rnd(j, 59) < 0.6), 0.8);
  const SAND = ['#94866f', '#a1937b', '#887b67'].map(hb);
  // the asphalt between the fence and the walk of Viestura iela, down to the ground beside it
  const V = LOT_FENCE[1], f = frame(V.a, V.b), TAR = hb('#7d7b78');
  grid(to(f, -0.1, 0.05), to(f, -0.1, 1.5), to(f, f[4], 1.5), to(f, f[4], 0.05), 1, 9, (i, j) => sh(TAR, 0.92 + 0.12 * rnd(i + j * 3, 67)), () => false);
  grid([-1107.1, 1058.1], LOT[0], LOT[3], [-1114.1, 1047.1], 3, 14, (i, j) => sh(SAND[Math.floor(rnd(i + j * 7, 61) * 3)], 0.95 + 0.1 * rnd(i * 3 + j, 63)), () => false);
}

/* ---- the pictures ----
   In centimetres from the upper left corner of each, as seen from its street. */
function paint() {
  const cv = mkCanvas(PX, PY), g = cv.getContext('2d'); g.lineCap = g.lineJoin = 'round';
  for (const [row, k, w, h, draw] of [[0, K0, WIDE[0], TALL[0], engine], [ROW1, K1, WIDE[1], TALL[1], bands]]) {
    g.save(); g.translate(0, row); g.beginPath(); g.rect(0, 0, PX, h * k + (row ? 0 : ROOM / 2)); g.clip(); g.scale(k, k); draw(g, w, h); wear(g, w, h, row + 1); g.restore();
  }
  return cv;
}
const area = (g, col, d) => { g.fillStyle = col; g.fill(new Path2D(d)); };
const ink = (g, col, w, d) => { g.strokeStyle = col; g.lineWidth = w; g.stroke(new Path2D(d)); };
const disc = (g, col, x, y, rx, ry = rx) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
const ring = (g, col, w, x, y, rx, ry = rx, a0 = 0, a1 = 7) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, rx, ry, 0, a0, a1); g.stroke(); };
// a puff of steam: white with a grey rim on its lower side
function puff(g, x, y, r, k) { disc(g, '#f5f4f0', x, y, r, r * 0.9); ring(g, `rgba(70,72,76,${0.25 + 0.35 * rnd(k, 3)})`, 1.6, x, y, r, r * 0.9, 0.2 + rnd(k, 5), 2.8 + rnd(k, 7)); ring(g, 'rgba(120,122,126,0.35)', 1.2, x - r * 0.1, y - r * 0.1, r * 0.6, r * 0.5, 0.4, 2.6); }

function engine(g, W, H) {
  g.fillStyle = '#f0eee8'; g.fillRect(0, 0, W, H);
  // smoke along the top, blown back from the chimney
  for (let i = 0; i < 46; i++) puff(g, 420 + 470 * rnd(i, 81), 4 + 46 * rnd(i, 83), 10 + 20 * rnd(i, 85), i);
  // the station: a grey shed, an ochre house with arches
  area(g, '#8e8f90', 'M292 158 L352 66 L372 70 L360 160 Z'); for (let i = 0; i < 7; i++) ink(g, '#5e6062', 1.4, `M${300 + i * 9} ${148 - i * 12} L${362 + i} ${152 - i * 12}`);
  area(g, '#d59a2f', 'M358 88 L446 84 L446 158 L356 160 Z'); area(g, '#4f5254', 'M350 90 L372 58 L436 56 L454 86 Z'); for (const x of [372, 398, 424]) area(g, '#2c2a2a', `M${x - 8} 158 L${x - 8} 118 Q${x} 100 ${x + 8} 118 L${x + 8} 158 Z`);
  // the ochre bank under the engine
  area(g, '#c88b3a', 'M520 240 Q640 206 800 214 T1100 206 L1270 226 L1270 240 Z'); for (let i = 0; i < 240; i++) disc(g, ['#e0b062', '#9a6426', '#f0d9a6', '#7c4d20'][i & 3], 540 + 700 * rnd(i, 87), 216 + 24 * rnd(i, 89), 2 + 4 * rnd(i, 91), 1.5 + 2 * rnd(i, 93));
  // the fire: ribbons that start in curls on the left and thin out under the wheels
  const FIRE = ['#a81a14', '#e4581c', '#f2a63c', '#f7ead3', '#cf2a19', '#ee7a22', '#f8f1e2', '#d9421b'];
  for (let i = 0; i < 30; i++) { const t = i / 29, y = -10 + 250 * t; ink(g, FIRE[i % 8], 13 - 5 * t, `M-10 ${y} C70 ${y - 60 + 40 * t} 120 ${y + 70 - 50 * t} ${190 + 60 * t} ${118 + 100 * t} S${350 + 50 * t} ${110 + 95 * t} ${440 + 40 * t} ${182 + 42 * t} S${620} ${188 + 40 * t} ${690 + 60 * t} ${200 + 26 * t}`); }
  for (const [x, y, r] of [[40, 66, 34], [96, 196, 26], [262, 176, 22]]) for (let k = 0; k < 4; k++) ring(g, FIRE[(k * 3 + 1) % 8], r / 5, x, y, r * (1 - k * 0.22), r * (0.9 - k * 0.2), 0.6 + k * 0.4, 5.6);
  // the cars, smaller and smaller
  for (const [x0, x1, y0, y1, d] of [[462, 494, 96, 128, 3], [494, 540, 90, 134, 5], [540, 604, 80, 144, 8]]) {
    area(g, '#55585b', `M${x0} ${y0 + d} L${x1} ${y0} L${x1} ${y1} L${x0} ${y1 - d * 0.4} Z`); area(g, '#26282a', `M${x0 - 1} ${y0 + d + 2} L${x1 + 1} ${y0 + 2} L${x1 + 1} ${y0 - d} L${x0 - 1} ${y0} Z`);
    for (let k = 0; k < 4; k++) { const x = x0 + (x1 - x0) * (k + 0.25) / 4, w = (x1 - x0) / 8, q = y0 + d * (1 - (x - x0) / (x1 - x0)); area(g, '#e8e6df', `M${x} ${q + 10} h${w} v${d + 6} h${-w} Z`); } ink(g, '#1d1f21', 1.6, `M${x0} ${y1 - d} L${x1} ${y1 - d * 0.6}`);
  }
  // the engine: the cab, the boiler with its bands and domes, the running board, the round face with the lamp over it
  const iron = g.createLinearGradient(0, 62, 0, 172); iron.addColorStop(0, '#2b2d30'); iron.addColorStop(0.22, '#8d9194'); iron.addColorStop(0.36, '#d6d8d8'); iron.addColorStop(0.55, '#5a5e62'); iron.addColorStop(1, '#17181a');
  area(g, '#34373a', 'M600 74 L668 66 L668 168 L600 160 Z'); area(g, '#1a1b1d', 'M592 72 Q632 52 678 62 L678 72 L592 82 Z'); area(g, '#dfe0dc', 'M612 92 L652 88 L652 116 L612 118 Z'); ink(g, '#1a1b1d', 3, 'M632 90 V118');
  area(g, iron, 'M664 86 Q800 66 922 60 L926 176 Q800 172 664 160 Z'); for (const [x, t, q] of [[706, 80, 163], [752, 74, 167], [800, 69, 170], [852, 65, 173]]) ink(g, '#1b1c1e', 3, `M${x} ${t} Q${x + 9} ${(t + q) / 2} ${x} ${q}`);
  disc(g, '#3f4245', 728, 74, 17, 16); disc(g, '#b9bcbd', 723, 69, 6, 5); disc(g, '#3f4245', 790, 66, 15, 15); disc(g, '#b9bcbd', 786, 61, 5, 5);
  area(g, '#232527', 'M852 68 L856 30 L846 22 L892 18 L884 28 L888 64 Z'); ink(g, '#a5a8aa', 2.5, 'M862 34 L860 62');
  ink(g, '#17181a', 6, 'M664 164 Q800 176 930 184'); ink(g, '#c9cbca', 2, 'M664 161 Q800 173 930 181');
  for (const [x, y, r] of [[690, 190, 25], [748, 194, 27], [812, 198, 28], [872, 206, 19]]) { disc(g, '#1c1d1f', x, y, r); disc(g, '#e9e7e0', x, y, r - 5); ring(g, '#1c1d1f', 3, x, y, r * 0.3); for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.3; ink(g, '#2a2c2e', 2.4, `M${x} ${y} L${x + Math.cos(a) * (r - 4)} ${y + Math.sin(a) * (r - 4)}`); } }
  ink(g, '#6e7376', 7, 'M690 196 L812 204'); ink(g, '#1b1c1e', 1.6, 'M690 192 L812 200');
  disc(g, '#1a1b1d', 932, 118, 56, 61); disc(g, '#c9ccca', 930, 118, 50, 55); disc(g, '#2b2d30', 930, 118, 43, 48); disc(g, '#dcdedb', 930, 118, 38, 43); disc(g, '#3a3d40', 930, 118, 22, 25); disc(g, '#e9e9e4', 930, 118, 16, 18); ring(g, '#1a1b1d', 3, 930, 118, 9, 11);
  for (let k = 0; k < 14; k++) { const a = k * 0.449; disc(g, '#f3f3ee', 930 + Math.cos(a) * 46, 118 + Math.sin(a) * 51, 2.6); }
  area(g, '#1f2123', 'M936 26 h40 v30 h-40 Z'); disc(g, '#f2efdf', 972, 41, 14, 15); ring(g, '#1f2123', 3.5, 972, 41, 14, 15);
  area(g, '#2a2c2f', 'M884 172 L1002 166 L1006 190 L888 200 Z'); for (const x of [906, 988]) { disc(g, '#17181a', x, 182, 11, 12); disc(g, '#aeb2b3', x - 2, 180, 6, 7); }
  area(g, '#1c1d1f', 'M890 200 L1002 190 L978 232 L916 238 Z'); for (let k = 0; k < 7; k++) ink(g, '#dcdcd6', 3, `M${900 + k * 14.5} ${201 - k * 1.3} L${921 + k * 8.6} ${234 - k * 0.7}`);
  for (let i = 0; i < 30; i++) puff(g, 600 + 270 * rnd(i, 95), 190 + 38 * rnd(i, 97), 11 + 14 * rnd(i, 99), i + 60);
  // the red and white ribbon with a blue lily, the rails running out under it
  area(g, '#bd141d', 'M1000 240 Q1052 186 1010 112 Q1060 30 1130 -4 L1274 -4 L1274 196 Q1140 190 1000 240 Z'); area(g, '#f2efe8', 'M1008 108 Q1120 84 1274 22 L1274 86 Q1140 128 1026 142 Z');
  lily(g, 1128, 104, 1.02);
  area(g, '#8a5a2a', 'M1000 240 Q1130 186 1274 200 L1274 244 L1000 244 Z'); for (const d of [0, 17]) { ink(g, '#3a3634', 7, `M980 ${214 + d * 0.6} L1274 ${226 + d}`); ink(g, '#d9d7d0', 2.6, `M980 ${212 + d * 0.6} L1274 ${224 + d}`); }
  // the words
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [t, y, s, w] of [['DZELZCEĻAM', 42, 44, 250], ['DAUGAVPILĪ', 86, 44, 236], ['160', 136, 54, 100]]) { g.font = `900 ${s}px Georgia, "Times New Roman", serif`; g.strokeStyle = '#7d2417'; g.lineWidth = 9; g.strokeText(t, 186, y, w); g.fillStyle = '#fbf8f1'; g.fillText(t, 186, y, w); }
}
function lily(g, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k);
  const D = ['M0 -82 C26 -50 24 -16 8 16 L-8 16 C-24 -16 -26 -50 0 -82 Z', 'M12 16 C14 -20 34 -48 58 -40 C78 -32 74 -4 54 0 C60 -14 48 -24 38 -14 C28 -4 26 8 24 16 Z', 'M-12 16 C-14 -20 -34 -48 -58 -40 C-78 -32 -74 -4 -54 0 C-60 -14 -48 -24 -38 -14 C-28 -4 -26 8 -24 16 Z', 'M-32 18 H32 V32 H-32 Z', 'M0 76 C16 60 14 46 7 34 H-7 C-14 46 -16 60 0 76 Z', 'M11 34 C20 48 34 48 36 62 C24 66 14 56 11 34 Z', 'M-11 34 C-20 48 -34 48 -36 62 C-24 66 -14 56 -11 34 Z'];
  for (const d of D) ink(g, '#e9f4f8', 12, d); for (const d of D) { area(g, '#2597c9', d); ink(g, '#0d5f8c', 2.2, d); } ink(g, '#bfe6f4', 3, 'M0 -62 V8'); g.restore();
}

function bands(g, W, H) {
  const q = g.createLinearGradient(0, 0, 0, H);
  for (const [t, c] of [[0, '#38506d'], [0.3, '#33475f'], [0.4, '#594550'], [0.46, '#7d4f43'], [0.65, '#774a3f'], [0.69, '#33614e'], [1, '#274f41']]) q.addColorStop(t, c);
  g.fillStyle = q; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { const x = W * rnd(i, 101), y = 12 + 62 * rnd(i, 103), r = 18 + 34 * rnd(i, 105), c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, 'rgba(205,216,226,0.2)'); c.addColorStop(1, 'rgba(205,216,226,0)'); g.fillStyle = c; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const GREY = '#a5a097', INK = '#1b1a19';
  // the snail, cut by the corner of the fence
  const shell = 'M-10 24 C64 20 112 74 108 136 C106 172 92 190 84 200 L128 212 L132 222 L-10 224 Z'; area(g, GREY, shell); ink(g, INK, 5, shell);
  for (let k = 0; k < 5; k++) ink(g, INK, 4, `M${20 + k * 5} ${78 - k * 9} C${60 + k * 7} ${82 - k * 8} ${84 + k * 4} ${108 - k * 5} ${88 + k * 4} ${142 - k * 4}`);
  g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); for (let a = 0; a < 13; a += 0.2) { const r = 3 + a * 3.6; g.lineTo(28 + Math.cos(a) * r, 138 + Math.sin(a) * r * 0.95); } g.stroke(); ink(g, INK, 4, 'M-10 198 Q50 206 92 198');
  // the mask with its curls
  const mask = 'M206 66 C232 48 262 58 268 84 C286 100 284 142 272 164 C262 196 236 204 220 192 C204 178 214 160 206 144 C190 126 192 86 206 66 Z'; area(g, GREY, mask); ink(g, INK, 5, mask);
  for (let k = 0; k < 4; k++) ink(g, INK, 4, `M${204 + k * 3} ${98 - k * 12} C${222 + k * 6} ${88 - k * 8} ${244 + k * 5} ${92 - k * 9} ${262 + k * 2} ${104 - k * 8}`);
  for (const [x, y, r] of [[226, 124, 9], [240, 172, 14], [262, 138, 8]]) { ring(g, INK, 4, x, y, r); disc(g, INK, x, y, r * 0.35); } ink(g, INK, 4, 'M236 128 Q256 140 240 154 Q226 160 220 150');
  // the tower in tiers
  let y = 40; for (const [w, h] of [[8, 26], [14, 22], [22, 26], [26, 26], [30, 30], [30, 26], [34, 28]]) { const d = `M${420 - w / 2} ${y + h} L${420 - w / 2 + 2} ${y + 5} Q420 ${y - 4} ${420 + w / 2 - 2} ${y + 5} L${420 + w / 2} ${y + h} Z`; area(g, GREY, d); ink(g, INK, 4, d); if (w > 20) ink(g, INK, 2.6, `M${420 - w / 4} ${y + 10} V${y + h - 4} M420 ${y + 9} V${y + h - 4} M${420 + w / 4} ${y + 10} V${y + h - 4}`); y += h; }
  // the sheets put in later, unpainted; the door; the old boards at the end
  const chips = (x0, x1, y0, y1, c) => { g.fillStyle = c; g.fillRect(x0, y0, x1 - x0, y1 - y0); for (let i = 0; i < (x1 - x0) * (y1 - y0) / 40; i++) { g.save(); g.translate(x0 + (x1 - x0) * rnd(i, 107), y0 + (y1 - y0) * rnd(i, 109)); g.rotate(rnd(i, 111) * 3); g.fillStyle = ['rgba(210,170,110,0.35)', 'rgba(70,45,20,0.3)', 'rgba(240,205,150,0.25)'][i % 3]; g.fillRect(-4, -1, 8, 2); g.restore(); } ink(g, 'rgba(20,16,12,0.7)', 2, `M${x0} ${y0} H${x1} V${y1} H${x0} Z`); };
  chips(730, 840, 0, 150, '#a27c49'); chips(850, 940, 30, 92, '#8c6a40'); chips(1562, 1762, 0, 245, '#65523f'); chips(330, 372, 66, 86, '#8c6338'); chips(870, 892, 160, 214, '#86603a');
  area(g, '#2b2a29', 'M1062 66 H1152 V222 H1062 Z'); ink(g, '#111', 3, 'M1062 66 H1152 V222 H1062 Z'); for (const [r, yy] of [[13, 118], [18, 150]]) ring(g, '#8f8b83', 4, 1107, yy, r); ink(g, '#8f8b83', 4, 'M1088 180 H1126 M1092 180 V206 M1122 180 V206 M1107 100 V88');
}
// the joints of the sheets, scratches, the dirt splashed up from the ground
function wear(g, W, H, seed) {
  for (let x = 125; x < W; x += 125) ink(g, 'rgba(25,20,16,0.45)', 1.6, `M${x} 0 V${H - 26}`); ink(g, 'rgba(25,20,16,0.55)', 2, `M0 ${H - 27} H${W}`);
  for (let i = 0; i < 60; i++) { const x = W * rnd(i, 113 + seed), y = H * rnd(i, 117 + seed), l = 5 + 22 * rnd(i, 119); ink(g, i & 1 ? 'rgba(30,24,20,0.28)' : 'rgba(235,230,220,0.2)', 0.8 + rnd(i, 121), `M${x} ${y} l${l * (rnd(i, 123) - 0.5)} ${l}`); }
  const q = g.createLinearGradient(0, H - 46, 0, H); q.addColorStop(0, 'rgba(70,58,46,0)'); q.addColorStop(1, 'rgba(70,58,46,0.55)'); g.fillStyle = q; g.fillRect(0, H - 46, W, 46);
}

export { lmRigasLot, lotFloor };
