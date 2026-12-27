import * as THREE from 'three';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { GB, box, polyA } from '../core/geometry.js';
import { hb, rnd, sh } from '../core/util.js';
import { std } from '../render/materials.js';
import { U, scene } from '../render/renderer.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { TX } from '../transit/transit.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { M_MARK } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { LM_TREES } from './core.js';
import { record } from './fuel.js';
import { level } from './fuel-mesh.js';
import { lmBar, lmLathe } from './helpers.js';
import { BD_U, BD_V, BOOM, FENCE_H, TOWER, bdAt as at, bdUV, borderWorld, fencePieces, forest } from './border-plan.mjs';

/* ---------- the quarantine post at the edge of the map, 18. novembra iela ----------
   What stands where, the line and the wood: border-plan.mjs. Here it is drawn and made solid for the page: concrete blocks,
   sandbags, booms, floodlights and boards before the line, a watchtower with a searchlight, a truck and tents behind it, the
   wire fence between the trees. The marksman on the tower is drawn only, the server shoots (server/border.mjs); whom he and
   his searchlight look at is said by src/game/border.js (watch). All of it is invented. */
const CONC = hb('#a9a69e'), WHITE = hb('#e4e2dc'), RED = hb('#b3261e'), STEEL = hb('#7d8489'), DARK = hb('#262a2c'), OLIVE = hb('#535a3c'), CANVAS = hb('#5d6246'), WOOD = hb('#7a6346'), RUST = hb('#6b4a38'), YELLOW = hb('#d9a514'), RUBBER = hb('#1b1c1d'), PANE = hb('#31424a');
const WET = { block: 3, stack: 3, bags: 3, booth: 5, truck: 5, board: 5, tent: 5, crate: 5 };   // the kind of a solid in BLD: what a bullet throws out of it (src/game/impacts.js)

const P3 = (u, y, v) => { const [x, z] = at(u, v); return [x, y, z]; };
let G = null;   // the builder of the plain things
const put = (u, v, a, b, y0, y1, c) => { const [x, z] = at(u, v); box(G, x, z, ...BD_U, a, b, y0, y1, c); };
const bar = (p, q, w, c) => lmBar(G, P3(...p), P3(...q), w, c);
/* A body of one profile drawn along a line: prof [[half width, height], …] from the foot up, from s0 to s1 along (ux, uz)
   through (cx, cz), its colour by its share of the length */
function extrude(cx, cz, ux, uz, s0, s1, prof, y0, col) {
  const p = (s, w, y) => [cx + ux * s - uz * w, y0 + y, cz + uz * s + ux * w], N = prof.length;
  for (const q of [-1, 1]) for (let i = 1; i < N; i++) { const [a, ya] = prof[i - 1], [b, yb] = prof[i], h = yb - ya, d = a - b; polyA(G, [p(s0, q * a, ya), p(s1, q * a, ya), p(s1, q * b, yb), p(s0, q * b, yb)], d > h ? sh(col, 1.04) : col, -uz * q * h, d, ux * q * h); }
  const [t, yt] = prof[N - 1]; polyA(G, [p(s0, -t, yt), p(s1, -t, yt), p(s1, t, yt), p(s0, t, yt)], sh(col, 1.07), 0, 1, 0);
  for (const [s, q] of [[s0, -1], [s1, 1]]) for (let i = 1; i < N; i++) { const [a, ya] = prof[i - 1], [b, yb] = prof[i]; polyA(G, [p(s, -a, ya), p(s, a, ya), p(s, b, yb), p(s, -b, yb)], sh(col, 0.93), ux * q, 0, uz * q); }
}
const JERSEY = [[0.3, 0], [0.3, 0.08], [0.17, 0.27], [0.1, 0.85]], BAG = [[0.1, 0], [0.17, 0.045], [0.17, 0.11], [0.1, 0.155]];
// a concrete barrier; look 1: painted in red and white
function jersey(o, y, look) {
  const n = look ? 4 : 1, L = 2 * o.ha - 0.04, t = 0.9 + 0.16 * rnd(o.no, 5);
  for (let k = 0; k < n; k++) extrude(o.cx, o.cz, o.ux, o.uz, -L / 2 + L * k / n, -L / 2 + L * (k + 1) / n, JERSEY, y, sh(look ? k % 2 ? WHITE : RED : CONC, t));
}
const DRAW = {
  block: o => jersey(o, 0, o.look),
  stack: o => { jersey(o, 0, 0); jersey(o, 0.85, 0); },
  bags(o) {
    const rows = Math.round(o.ht / 0.15);
    for (let r = 0; r < rows; r++) for (const q of [-1, 1]) {
      const off = r % 2 ? 0.24 : 0, n = Math.floor((2 * o.ha) / 0.5);
      for (let k = 0; k < n + (r % 2 ? 0 : 1); k++) {
        const s = Math.min(o.ha - 0.22, -o.ha + 0.24 + off + k * 0.5), i = o.no * 97 + r * 13 + k * 5 + q, w = q * 0.165 + 0.02 * (rnd(i, 3) - 0.5);
        extrude(o.cx + o.ux * s - o.uz * w, o.cz + o.uz * s + o.ux * w, o.ux, o.uz, -0.25, 0.25, BAG, r * 0.148, sh(hb('#a39470'), 0.84 + 0.28 * rnd(i, 7)));
      }
    }
  },
  booth(o) {
    const { u, v, ha: a, hb: b } = o; put(u, v, a, b, 0, 0.14, CONC); put(u, v, a - 0.05, b - 0.05, 0.14, 1.05, WHITE); put(u, v, a - 0.05, b - 0.05, 2.05, 2.4, WHITE); put(u, v, a - 0.11, b - 0.11, 1.05, 2.05, PANE);
    for (const s of [-1, 1]) for (const q of [-1, 1]) put(u + s * (a - 0.1), v + q * (b - 0.1), 0.06, 0.06, 1.05, 2.05, WHITE);
    put(u, v, a + 0.18, b + 0.18, 2.4, 2.54, STEEL); for (let k = 0; k < 6; k++) put(u - a + a * (2 * k + 1) / 6, v - b + 0.04, a / 6, 0.012, 0.16, 0.5, k % 2 ? DARK : YELLOW);
    put(u + a - 0.04, v + 0.2, 0.012, 0.42, 0.16, 2.12, OLIVE); addLight(...P3(u, 2.35, v - b - 0.1), 2);
  },
  mast(o) {
    const [x, z] = [o.cx, o.cz], q = Math.sign(o.v); lmLathe(G, x, z, 0, [[0.16, 0], [0.12, 0.4], [0.06, o.ht]], 8, STEEL); put(o.u, o.v, 0.45, 0.45, 0, 0.35, CONC); bar([o.u - 0.8, o.ht - 0.1, o.v], [o.u + 0.8, o.ht - 0.1, o.v], 0.09, STEEL);
    for (const d of [-0.65, 0, 0.65]) { put(o.u + d, o.v - q * 0.12, 0.22, 0.09, o.ht - 0.38, o.ht - 0.04, DARK); lamp(o.u + d, o.ht - 0.35, o.v - q * 0.23); }
    for (const d of [-0.6, 0.6]) addLight(...P3(o.u + d, o.ht - 0.35, o.v - q * 0.3), 0, Math.atan2(-q * BD_V[1], -q * BD_V[0]));
  },
  flag(o) {
    lmLathe(G, o.cx, o.cz, 0, [[0.055, 0], [0.03, o.ht], [0.05, o.ht + 0.02], [0, o.ht + 0.08]], 7, WHITE);
    const lv = o.no % 2 === 0, W = 1.8, H = 1.1, N = 6, wave = s => 0.13 * Math.sin(s * 4.2 + o.no) * s / W, y1 = o.ht - 0.08;
    // the flag of Latvia; the signal flag L, quartered in yellow and black: a ship under quarantine
    const cell = (s0, s1, y0, y, c) => { const p = (s, h) => P3(o.u - 0.04 - s, h - 0.12 * s, o.v + wave(s)); for (const q of [-1, 1]) polyA(G, [p(s0, y0), p(s1, y0), p(s1, y), p(s0, y)], c, BD_V[0] * q, 0, BD_V[1] * q); };
    for (let k = 0; k < N; k++) { const a = W * k / N, b = W * (k + 1) / N; for (const [f0, f1, c] of lv ? [[0, 0.4, '#8f1f2f'], [0.4, 0.6, '#f0eeea'], [0.6, 1, '#8f1f2f']] : [[0, 0.5, k < N / 2 ? '#16181a' : '#e8c21c'], [0.5, 1, k < N / 2 ? '#e8c21c' : '#16181a']]) cell(a, b, y1 - H + H * f0, y1 - H + H * f1, hb(c)); }
  },
  board(o) {
    const stop = o.look === 'stop', w = o.ha, y0 = 1.5; for (const s of [-1, 1]) put(o.u + 0.06, o.v + s * (w - 0.15), 0.05, 0.05, 0, o.ht, STEEL); put(o.u, o.v, 0.035, w, y0, o.ht, STEEL);
    plate(o.look, o.u - 0.042, o.v, w - 0.03, y0 + 0.03, o.ht - 0.03, o.base); if (stop) for (const s of [-0.9, 0.9]) { bar([o.u, o.ht, o.v + s], [o.u - 0.8, o.ht + 0.3, o.v + s], 0.04, STEEL); put(o.u - 0.85, o.v + s, 0.1, 0.2, o.ht + 0.18, o.ht + 0.32, DARK); addLight(...P3(o.u - 0.9, o.ht + 0.15, o.v + s), 2); }
  },
  truck(o) {
    const { u, v, ha: a, hb: b } = o, X = d => u - a + d;   // the cab towards the city
    put(u, v, a - 0.15, 0.45, 0.72, 0.98, DARK); put(X(0.12), v, 0.12, b - 0.02, 0.55, 0.88, DARK);
    put(X(0.75), v, 0.6, 0.85, 0.95, 1.62, OLIVE); put(X(0.75), v, 0.55, 0.8, 1.62, 1.7, sh(OLIVE, 1.05)); for (const s of [-1, 1]) { put(X(0.85), v + s * (b - 0.2), 0.72, 0.2, 1.04, 1.2, OLIVE); put(X(0.14), v + s * 0.68, 0.03, 0.12, 1.14, 1.38, hb('#d8d4c4')); }
    put(X(0.14), v, 0.02, 0.5, 1.05, 1.5, DARK); put(X(2.05), v, 0.75, b - 0.06, 0.95, 1.7, OLIVE); put(X(2.1), v, 0.68, b - 0.13, 1.7, 2.32, PANE); put(X(2.1), v, 0.74, b - 0.08, 2.32, 2.45, sh(OLIVE, 0.95)); for (const s of [-1, 1]) for (const d of [1.44, 2.76]) put(X(d), v + s * (b - 0.14), 0.05, 0.05, 1.7, 2.34, OLIVE);
    // the body: boards, over them a canvas on hoops
    const u0 = X(3.0), u1 = X(7.35); put((u0 + u1) / 2, v, (u1 - u0) / 2, b, 1.05, 1.6, sh(OLIVE, 0.96)); const [cx, cz] = at((u0 + u1) / 2, v); extrude(cx, cz, ...BD_U, -(u1 - u0) / 2 + 0.03, (u1 - u0) / 2 - 0.03, [[b - 0.04, 0], [b - 0.06, 0.85], [b - 0.28, 1.16], [0.5, 1.29]], 1.6, CANVAS);
    for (const d of [0.95, 4.5, 5.85]) for (const s of [-1, 1]) wheel(X(d), v + s * (b - 0.2), 0.52, 0.17);
  },
  tent(o) {
    const { ha: a, hb: b, u, v } = o; extrude(o.cx, o.cz, ...BD_U, -a, a, [[b, 0], [b - 0.08, 1.55], [0.06, o.ht]], 0, CANVAS); put(u - a - 0.01, v, 0.02, 0.55, 0, 1.75, sh(CANVAS, 0.55));
    for (const s of [-1, 1]) for (let k = 0; k <= 4; k++) { const d = -a + a * k / 2; bar([u + d, 1.55, v + s * (b - 0.08)], [u + d, 0, v + s * (b + 1.0)], 0.018, hb('#c9c3ae')); }
  },
  gen: o => { put(o.u, o.v, o.ha, o.hb, 0.12, 0.2, DARK); put(o.u, o.v, o.ha - 0.03, o.hb - 0.03, 0.2, 1.2, YELLOW); put(o.u, o.v, o.ha, o.hb, 1.2, 1.28, DARK); for (let k = 0; k < 6; k++) put(o.u - 0.3, o.v - o.hb + 0.02, 0.45, 0.012, 0.4 + k * 0.1, 0.45 + k * 0.1, DARK); bar([o.u + 0.8, 1.25, o.v], [o.u + 0.8, 1.7, o.v], 0.09, STEEL); },
  crate: o => { const n = o.ht > 0.8 ? 2 : 1, h = o.ht / n; for (let k = 0; k < n; k++) { put(o.u, o.v, o.ha - 0.04 * k, o.hb - 0.04 * k, k * h, (k + 1) * h - 0.015, k ? WOOD : OLIVE); for (const s of [-0.5, 0.5]) put(o.u + s * o.ha, o.v, 0.035, o.hb + 0.015, k * h, (k + 1) * h, sh(k ? WOOD : OLIVE, 0.8)); } },
  hog: o => { const r = 0.72, c = 0.58; for (const [a, b] of [[0, 1], [2.1, 1], [4.2, 1]]) bar([o.u - r * Math.cos(a) * 0.8, 0.02, o.v - r * Math.sin(a) * 0.8], [o.u + r * Math.cos(a) * 0.8, 2 * c * b, o.v + r * Math.sin(a) * 0.8], 0.11, RUST); },
  leg: () => {},
};
function wheel(u, v, r, w) {
  const n = 12, p = (k, q) => { const t = k * 2 * Math.PI / n; return P3(u + r * Math.cos(t), r + r * Math.sin(t), v + q * w); };
  for (let k = 0; k < n; k++) { const t = (k + 0.5) * 2 * Math.PI / n; polyA(G, [p(k, -1), p(k + 1, -1), p(k + 1, 1), p(k, 1)], RUBBER, BD_U[0] * Math.cos(t), Math.sin(t), BD_U[1] * Math.cos(t)); for (const q of [-1, 1]) polyA(G, [P3(u, r, v + q * w), p(k, q), p(k + 1, q)], k % 2 ? RUBBER : sh(RUBBER, 1.3), BD_V[0] * q, 0, BD_V[1] * q); }
  for (const q of [-1, 1]) put(u, v + q * (w + 0.01), 0.2, 0.012, r - 0.2, r + 0.2, OLIVE);
}

// the watchtower: four legs, braces, a cabin of boards with a roof, the ladder behind
function tower(T, foot) {
  const { u, v, half: h, floor: f, wall: w, roof: r } = TOWER, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [u + a * h, v + b * h]);
  level(foot, () => {
    C.forEach(([a, b], i) => {
      const [c, d] = C[(i + 1) % 4]; put(a, b, 0.11, 0.11, 0, r, WOOD);
      for (const [y0, y1] of [[0.4, f / 2], [f / 2, f - 0.3]]) { bar([a, y0, b], [c, y1, d], 0.09, WOOD); bar([c, y0, d], [a, y1, b], 0.09, WOOD); } bar([a, f / 2, b], [c, f / 2, d], 0.1, WOOD);
    });
    put(u, v, h + 0.35, h + 0.35, f - 0.2, f, sh(WOOD, 0.85));
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const y = f + 0.05 + k * 0.21; put(u + s * (h + 0.14), v, 0.03, h + 0.17, y, y + 0.19, sh(WOOD, 0.9 + 0.2 * rnd(k, s + 3))); if (s > 0 || k < 5) put(u, v + s * (h + 0.14), h + 0.17, 0.03, y, y + 0.19, sh(WOOD, 0.9 + 0.2 * rnd(k, s + 9))); }
    const top = [u, r + 0.75, v], E = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [u + a * (h + 0.6), r, v + b * (h + 0.6)]);
    E.forEach((e, i) => { const g = E[(i + 1) % 4], nu = (e[0] + g[0]) / 2 - u, nv = (e[2] + g[2]) / 2 - v; polyA(G, [e, g, top].map(p => P3(...p)), sh(OLIVE, 0.9), BD_U[0] * nu + BD_V[0] * nv, 1.4, BD_U[1] * nu + BD_V[1] * nv); }); polyA(G, E.map(p => P3(...p)), sh(WOOD, 0.5), 0, -1, 0);
    for (const s of [-0.24, 0.24]) bar([u + h + 0.95, 0, v + s], [u + h + 0.4, f + 0.9, v + s], 0.06, STEEL); for (let y = 0.3; y < f + 0.6; y += 0.32) { const t = u + h + 0.95 - 0.55 * y / (f + 0.9); bar([t, y, v - 0.24], [t, y, v + 0.24], 0.035, STEEL); }
  });
}

/* ---- the boards, the fence, the lamps: meshes of their own ---- */
const quads = () => ({ p: [], n: [], uv: [], i: [] });
function quad(Q, pts, n, uv) { const k = Q.p.length / 3; for (const [x, y, z] of pts) { Q.p.push(x, y, z); Q.n.push(...n); } Q.uv.push(...uv); Q.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
const made = Q => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Q.uv, 2)); g.setIndex(Q.i); return g; };
let plates = null, wire = null, glass = null;
const over = (base, x, y, z) => [x, base + y - terrainH(x, z), z];   // the ground lifts what is drawn
/* The boards in one picture of 1024 × 640: [x, y, w, h] of each. They are read from the city, looking along +u */
const SIGN = { stop: [0, 0, 1024, 640 * 0.62], ahead: [0, 400, 230, 240], small: [240, 400, 320, 240] }, SW = 1024, SH = 640;
function plate(name, u, v, half, y0, y1, base) {
  const [x, y, w, h] = SIGN[name], a = x / SW, b = (x + w) / SW, t = 1 - y / SH, f = 1 - (y + h) / SH, p = (s, k) => { const [X, Z] = at(u, v + s); return over(base, X, k, Z); };
  quad(plates, [p(-half, y0), p(half, y0), p(half, y1), p(-half, y1)], [-BD_U[0], 0, -BD_U[1]], [a, f, b, f, b, t, a, t]);
}
function paintSigns() {
  const cv = mkCanvas(SW, SH), g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const text = (s, x, y, size, col, w) => { g.font = `900 ${size}px "Arial Narrow", Arial, sans-serif`; g.fillStyle = col; g.fillText(s, x, y, w); };
  { const [, , w, h] = SIGN.stop; g.fillStyle = '#e6c117'; g.fillRect(0, 0, w, h); g.fillStyle = '#15171a'; for (let k = -1; k < 24; k++) for (const y of [0, h - 34]) { g.beginPath(); g.moveTo(k * 48, y + 34); g.lineTo(k * 48 + 24, y + 34); g.lineTo(k * 48 + 48, y); g.lineTo(k * 48 + 24, y); g.fill(); }
    g.fillStyle = '#b3211b'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; g.lineTo(150 + 104 * Math.cos(a), h / 2 + 104 * Math.sin(a)); } g.fill(); text('STOP', 150, h / 2 + 4, 74, '#f4f2ec', 180);
    text('KARANTĪNA', 640, 104, 124, '#15171a', 690); text('PILSĒTA SLĒGTA', 640, 206, 74, '#b3211b', 690); text('AIZ LĪNIJAS ATKLĀJ UGUNI', 640, 304, 64, '#15171a', 690); }
  { const [x, y, w, h] = SIGN.ahead; g.fillStyle = '#e9e7e1'; g.fillRect(x, y, w, h); g.fillStyle = '#b3211b'; g.beginPath(); g.moveTo(x + w / 2, y + 10); g.lineTo(x + w - 34, y + 142); g.lineTo(x + 34, y + 142); g.fill(); g.fillStyle = '#f3d021'; g.beginPath(); g.moveTo(x + w / 2, y + 42); g.lineTo(x + w - 62, y + 128); g.lineTo(x + 62, y + 128); g.fill(); text('!', x + w / 2, y + 98, 64, '#15171a'); text('KARANTĪNA', x + w / 2, y + 172, 40, '#15171a', w - 20); text('100 m', x + w / 2, y + 212, 38, '#15171a'); }
  { const [x, y, w, h] = SIGN.small; g.fillStyle = '#e6c117'; g.fillRect(x, y, w, h); g.strokeStyle = '#15171a'; g.lineWidth = 9; g.strokeRect(x + 10, y + 10, w - 20, h - 20); text('KARANTĪNA', x + w / 2, y + 66, 54, '#15171a', w - 44); text('NEŠĶĒRSOT!', x + w / 2, y + 128, 46, '#b3211b', w - 44); text('SNAIPERIS', x + w / 2, y + 188, 50, '#15171a', w - 44); }
  g.globalAlpha = 0.16; for (let k = 0; k < 420; k++) { g.fillStyle = k % 3 ? '#3a3024' : '#f5f0e4'; g.fillRect(SW * rnd(k, 31), SH * rnd(k, 33), 2 + 26 * rnd(k, 35) ** 3, 1 + 9 * rnd(k, 37) ** 2); }
  return cv;
}
// the wire: under CHAIN a mesh of diamonds, over it the coils of barbed wire; a metre across is 170 px
const CHAIN = 0.75;
function paintWire() {
  const cv = mkCanvas(512, 512), g = cv.getContext('2d'), h = 512 * CHAIN, d = 512 / 24; g.lineCap = 'round';
  g.save(); g.beginPath(); g.rect(0, 512 - h, 512, h); g.clip(); g.strokeStyle = '#a2a8aa'; g.lineWidth = 3.1; g.beginPath(); for (let k = -24; k < 48; k++) { g.moveTo(k * d, 512); g.lineTo(k * d + h, 512 - h); g.moveTo(k * d, 512 - h); g.lineTo(k * d + h, 512); } g.stroke(); g.restore();
  g.save(); g.beginPath(); g.rect(0, 0, 512, 512 - h - 2); g.clip(); g.lineWidth = 3.4; const m = (512 - h) / 2; for (let k = -1; k < 9; k++) { g.strokeStyle = k % 2 ? '#9da3a4' : '#b9bdbc'; g.beginPath(); g.ellipse(k * 64 + 32, m, 50, m - 5, 0.12, 0, 7); g.stroke(); }
  g.fillStyle = '#c4c8c7'; for (let k = 0; k < 96; k++) { const a = rnd(k, 41) * 6.28, x = (k % 8) * 64 + 32 + 50 * Math.cos(a), y = m + (m - 5) * Math.sin(a); g.fillRect(x - 6, y - 1.5, 12, 3); g.fillRect(x - 1.5, y - 6, 3, 12); } g.restore(); return cv;
}
// a coil of barbed wire along a line at the height y: two leaves crossed
function coil(a, b, ya, yb, L) {
  const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, w = L / 3;
  for (const q of [-1, 1]) { const d = 0.17 * q, P = (p, y, s) => [p[0] + nx * d * s, y + 0.25 + 0.25 * s, p[1] + nz * d * s]; quad(wire, [P(a, ya, -1), P(b, yb, -1), P(b, yb, 1), P(a, ya, 1)], [nx * q, 0.3, nz * q], [0, CHAIN + 0.004, w, CHAIN + 0.004, w, 1, 0, 1]); }
}
function fence() {
  let k = 0;
  for (const [ax, az, bx, bz] of fencePieces()) {
    const L = Math.hypot(bx - ax, bz - az), n = [-(bz - az) / L, 0, (bx - ax) / L]; k++;
    quad(wire, [[ax, 0, az], [bx, 0, bz], [bx, FENCE_H, bz], [ax, FENCE_H, az]], n, [0, 0, L / 3, 0, L / 3, CHAIN - 0.004, 0, CHAIN - 0.004]); coil([ax, az], [bx, bz], FENCE_H - 0.08, FENCE_H - 0.08, L);
    lmLathe(G, ax, az, 0, [[0.045, -0.3], [0.045, FENCE_H + 0.3]], 6, STEEL); lmLathe(G, bx, bz, 0, [[0.045, -0.3], [0.045, FENCE_H + 0.3]], 6, STEEL); lmBar(G, [ax, FENCE_H, az], [bx, FENCE_H, bz], 0.04, STEEL);
    if (k % 8 === 4 && Math.abs(bz - az) > 0.8 * L) {   // a small board, towards the city
      const s = bz > az ? 1 : -1, tx = s * (bx - ax) / L, tz = s * (bz - az) / L, mx = (ax + bx) / 2 - tz * 0.03, mz = (az + bz) / 2 + tx * 0.03, [x, y, w, h] = SIGN.small, p = (q, Y) => [mx + tx * q, Y, mz + tz * q];
      quad(plates, [p(-0.4, 1.1), p(0.4, 1.1), p(0.4, 1.7), p(-0.4, 1.7)], [-tz, 0, tx], [x / SW, 1 - (y + h) / SH, (x + w) / SW, 1 - (y + h) / SH, (x + w) / SW, 1 - y / SH, x / SW, 1 - y / SH]);
    }
    wallSegment(ax, az, bx, bz, 0.03, Math.max(terrainH(ax, az), terrainH(bx, bz)) + FENCE_H, -Infinity, WALL_TAG);   // a body climbs over it, a car does not pass
  }
}
// the glass of a floodlight, facing the road; it shines at night (borderTick)
function lamp(u, y, v) { const q = v > 0 ? -1 : 1, p = (s, h) => P3(u + s, y + h, v); quad(glass, [p(-0.18, 0.02), p(0.18, 0.02), p(0.18, 0.28), p(-0.18, 0.28)], [BD_V[0] * q, -0.4, BD_V[1] * q], [0, 0, 1, 0, 1, 1, 0, 1]); }

// the line on the asphalt: red between two white ones
function paint() {
  if (!TERR.on) return; const B = new GB(false);
  for (const [u0, u1, c] of [[-0.32, 0.32, '#a8231c'], [-0.5, -0.38, '#e8e6e0'], [0.38, 0.5, '#e8e6e0']]) {
    const { flat, tris } = subTris([[u0, -5.5], [u1, -5.5], [u1, 5.5], [u0, 5.5]].flatMap(p => at(...p)), [0, 1, 2, 0, 2, 3], 0.02), v = B.v; B.ensure(flat.length / 2);
    for (let i = 0; i < flat.length; i += 2) B.vert(flat[i], 0, flat[i + 1], 0, 1, 0, hb(c)); for (let i = 0; i < tris.length; i += 3) B.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
  }
  const m = B.mesh(M_MARK); if (m) { m.name = 'quarantine line'; m.renderOrder = -32.4; m.receiveShadow = true; scene.add(m); }
}

/* ---- what moves: the booms, the marksman, the searchlight ---- */
const LIVE = { booms: [], man: null, light: null, beam: null, spot: null, glass: null, W: null, aim: 0, up: 0, at: null };
const own = (fn, mat, name) => { const g = new GB(false), was = G; G = g; fn(); G = was; const m = g.mesh(mat); m.name = name; m.castShadow = m.receiveShadow = m.userData.moves = true; m.frustumCulled = false; return m; };
function moving(W, mat) {
  LIVE.W = W;
  // an arm in its own frame: along +x from its hinge, the lamps on it
  for (const b of W.boom) {
    const L = BOOM.post - BOOM.v[0], m = own(() => { for (let k = 0; k < 8; k++) box(G, L * (k + 0.5) / 8, 0, 1, 0, L / 16, 0.035, -0.06, 0.06, k % 2 ? WHITE : RED); box(G, -0.55, 0, 1, 0, 0.3, 0.1, -0.16, 0.16, DARK); }, mat, 'boom');
    const [x, z] = b.b; m.position.set(x, b.y - 0.06, z); m.rotation.order = 'YZX'; m.rotation.y = Math.atan2(b.s * BD_V[1], -b.s * BD_V[0]); scene.add(m); m.position.y -= terrainH(x, z); LIVE.booms.push({ m, s: b.s, open: 0 });
  }
  // the marksman on a step behind the boards, on the side of the city, a rifle on their edge; he looks along +x
  const { x, z, foot } = W.tower, y = TOWER.floor + 0.22, man = own(() => {
    const COAT = hb('#4c5138'), SKIN = hb('#b98d6e'); box(G, -0.05, 0, 1, 0, 0.13, 0.22, y, y + 0.95, sh(COAT, 0.85)); box(G, 0, 0, 1, 0, 0.15, 0.25, y + 0.9, y + 1.42, COAT); box(G, 0.05, 0, 1, 0, 0.1, 0.09, y + 1.42, y + 1.66, SKIN); box(G, 0.03, 0, 1, 0, 0.15, 0.13, y + 1.58, y + 1.76, sh(COAT, 0.8)); box(G, 0.12, 0, 1, 0, 0.05, 0.14, y + 1.6, y + 1.63, sh(COAT, 0.7));
    for (const s of [-1, 1]) lmBar(G, [0.02, y + 1.32, s * 0.27], [0.45, y + 1.3, s * 0.03], 0.12, COAT); lmBar(G, [0.1, y + 1.4, 0], [1.3, y + 1.42, 0], 0.045, DARK); lmBar(G, [0.05, y + 1.32, 0], [0.4, y + 1.38, 0], 0.09, hb('#3a2c20')); lmBar(G, [0.32, y + 1.5, 0], [0.66, y + 1.5, 0], 0.06, DARK);
  }, mat, 'marksman'); { const mx = x - BD_U[0] * 0.85, mz = z - BD_U[1] * 0.85; man.position.set(mx, foot - terrainH(mx, mz), mz); } man.rotation.y = Math.atan2(BD_U[1], -BD_U[0]); scene.add(man); LIVE.man = man;
  // the searchlight on the roof: a drum, a beam, a spot on the ground
  const hx = x, hy = foot + TOWER.roof + 1.05, hz = z, head = own(() => { box(G, 0, 0, 1, 0, 0.3, 0.26, -0.26, 0.26, DARK); box(G, 0.31, 0, 1, 0, 0.012, 0.22, -0.22, 0.22, WHITE); }, mat, 'searchlight'); head.position.set(hx, hy - terrainH(hx, hz), hz); head.rotation.order = 'YZX'; scene.add(head); LIVE.light = head;
  // light added to what is behind it: soft where the cone turns its side to the eye
  const glow = frag => new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying float vN; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = dot(normalize(normalMatrix * normal), normalize(p.xyz)); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float k; varying vec2 vUv; varying float vN; void main() { ${frag} gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * a * k, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const cone = new THREE.CylinderGeometry(1, 0.03, 1, 32, 1, true); cone.translate(0, 0.5, 0); cone.rotateZ(-Math.PI / 2);   // from the lamp along +x
  LIVE.beam = new THREE.Mesh(cone, glow('float a = pow(1.0 - vUv.y, 1.8) * 0.12 * smoothstep(0.0, 0.7, abs(vN));')); LIVE.beam.position.set(hx, hy, hz); LIVE.beam.rotation.order = 'YZX';
  const disc = new THREE.PlaneGeometry(1, 1); disc.rotateX(-Math.PI / 2); LIVE.spot = new THREE.Mesh(disc, glow('float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r * r), 1.5) * 0.24;'));
  for (const m of [LIVE.beam, LIVE.spot]) { m.renderOrder = 30; m.userData.moves = true; m.visible = m.frustumCulled = false; scene.add(m); }
}
/* Whom the marksman looks at: [x, y, z], or null — then the searchlight goes to and fro over the road by itself */
const watch = p => { LIVE.at = p; };
const turn = (a, b, k) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
function borderTick(dt, eye) {
  const { W, man, light, beam, spot } = LIVE; if (!W) return;
  const d = Math.hypot(eye.x - W.tower.x, eye.z - W.tower.z); if (d > 700) { beam.visible = spot.visible = false; return; }
  const k = 1 - Math.exp(-dt * 3), night = U.night.value, t = U.time.value;
  // a bus of the timetable before the line: its arm rises
  for (const b of LIVE.booms) {
    let open = 0; for (const o of TX.solid) { const [u, v] = bdUV(o.x, o.z); if (u > -26 && u < 26 && Math.abs(v) < 6 && v * b.s > 0) { open = 1; break; } }
    b.open += Math.sign(open - b.open) * Math.min(Math.abs(open - b.open), dt / 1.6); b.m.rotation.z = b.open * b.open * (3 - 2 * b.open) * 1.42;
  }
  const { x, z, foot } = W.tower, rest = at(-34 + 22 * Math.sin(t * 0.21), 16 * Math.sin(t * 0.34)), p = LIVE.at || [rest[0], terrainH(...rest), rest[1]], dx = p[0] - x, dz = p[2] - z, yaw = Math.atan2(-dz, dx);
  man.rotation.y = turn(man.rotation.y, LIVE.at ? yaw : Math.atan2(BD_U[1], -BD_U[0]) + 0.5 * Math.sin(t * 0.17), k);
  const hy = foot + TOWER.roof + 1.05, L = Math.hypot(dx, dz), pitch = Math.atan2(p[1] - hy, L), far = Math.hypot(L, p[1] - hy);
  light.rotation.y = turn(light.rotation.y, yaw, k); light.rotation.z += (pitch - light.rotation.z) * k; beam.rotation.y = light.rotation.y; beam.rotation.z = light.rotation.z;
  const on = night > 0.35; beam.visible = spot.visible = on; if (LIVE.glass) LIVE.glass.emissiveIntensity = night * 6;
  if (!on) return; const r = 0.05 * far + 0.6; beam.scale.set(far, r, r); beam.material.uniforms.k.value = spot.material.uniforms.k.value = night;
  const a = light.rotation.y, sx = x + Math.cos(a) * L, sz = z - Math.sin(a) * L; spot.position.set(sx, terrainH(sx, sz) + 0.12, sz); spot.rotation.y = a; spot.scale.set(2 * r * far / Math.max(4, hy - p[1]) * 0.8, 1, 2 * r);
}

function lmBorder(K) {
  G = K.plain; plates = quads(); wire = quads(); glass = quads(); const W = borderWorld(TERR.on ? terrainH : () => 0);
  for (const o of W.solids) {
    level(o.base, () => DRAW[o.k](o));
    record({ ring: Float32Array.from(o.ring), bb: o.bb, kind: WET[o.k] ?? 1, top: o.ht, y: o.y, base: 0, prop: true });
    const e = Math.max(0.005, o.ha - o.hb); wallSegment(o.cx - o.ux * e, o.cz - o.uz * e, o.cx + o.ux * e, o.cz + o.uz * e, o.hb, o.y); if (!['mast', 'flag', 'leg', 'board', 'hog', 'tent'].includes(o.k)) topSet(o.ring, o.y);
    if (o.k === 'stack') level(o.base, () => { const s = o.ha - 0.05, a = [o.cx - o.ux * s, o.cz - o.uz * s], b = [o.cx + o.ux * s, o.cz + o.uz * s]; coil(a, b, o.base + o.ht - 0.1 - terrainH(...a), o.base + o.ht - 0.1 - terrainH(...b), 2 * s); });
  }
  for (const q of W.plates) { record({ ...q, ring: Float32Array.from(q.ring), kind: 12 }); topSet(Float32Array.from(q.ring), q.y, q.y0); }
  tower(TOWER, W.tower.foot); fence(); paint();
  // the posts of the booms and the arms, a low wall for whoever comes: people climb over it or go round, a car stops
  for (const b of W.boom) { const [x, z] = b.b; level(b.y - BOOM.y - 0.06, () => { lmLathe(G, x, z, 0, [[0.16, 0], [0.13, 1.12], [0.05, 1.18]], 8, YELLOW); const [u, v] = bdUV(...b.a); put(u, v, 0.04, 0.04, 0, 0.92, STEEL); }); wallSegment(...b.a, ...b.b, 0.06, b.y, -Infinity, WALL_TAG); }
  LM_TREES.push(...forest());
  const add = (Q, m, name, shade) => { const o = new THREE.Mesh(made(Q), m); o.name = name; o.receiveShadow = true; o.castShadow = shade; scene.add(o); return o; };
  const st = toTex(paintSigns(), true, false); add(plates, std({ map: st, roughness: 0.7, metalness: 0 }, 'lm-vr-tact'), 'quarantine boards', false);
  const wt = toTex(paintWire(), true, true); add(wire, std({ map: wt, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.5 }, 'bd-wire'), 'quarantine wire', false);
  LIVE.glass = std({ color: 0xf2f4f0, emissive: new THREE.Color(1, 0.95, 0.84), emissiveIntensity: 0, roughness: 0.3, metalness: 0 }, 'bd-lamp'); add(glass, LIVE.glass, 'quarantine lamps', false);
  moving(W, std({ vertexColors: true, roughness: 0.85, metalness: 0 }, 'bd-move')); G = plates = wire = glass = null;
}

export { borderTick, lmBorder, watch };
