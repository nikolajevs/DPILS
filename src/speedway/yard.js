import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { area2, hb, reversed, sh, triangulate } from '../core/util.js';
import { LM_TREES, lmW } from '../landmarks/core.js';
import { lmBoxL, lmLathe } from '../landmarks/helpers.js';
import { place } from '../petera/shapes.js';
import { scene } from '../render/renderer.js';
import { M_ASPH, M_DIRT, M_MARK, M_PAVE } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { SD, T4, clad, far, jambs, level, of, ord, railing, ribs, slat, upright, word } from './brush.js';
import { HUTS, KASSA, OFFICE, TECH, WORK } from './hut-plan.mjs';
import { F, Y } from './plan.mjs';
import { G0 } from './stand-kit.mjs';
import { CABINS, GATES, KIT, MAIN, MAST, MASTS, PITS, SIDE, SUB, TREES, leaves, pitV } from './yard-plan.mjs';

/* ---------- round the track: the paddock, the small houses, the entrances, the masts ----------
   What yard-plan.mjs and hut-plan.mjs lay out, drawn, by the orthophoto of LGIA (June 2022) and Mapillary (Jelgavas iela,
   Puškina iela, Arodu iela, 2019–2023): the concrete yard of the paddock with the pits under nine blue gables, the white workshop
   under its blue roof, the two blue cabins behind it; the white panels of the house of the jury with its strips of windows; the
   yellow ticket house; the canopies over the two entrances, yellow over the main one, dark and arched over the other; the masts
   with their heads of seven floodlights. */
const WHITE = hb('#e6e5e0'), BLUE = hb('#2a58a8'), DEEP = hb('#1f4486'), YEL = hb('#e2ae24'), GREY = hb('#9fa4a6'), STEEL = hb('#b4b9bb'), IRON = hb('#2a2f34'), CONC = hb('#aaa69b'), DARK = hb('#43484d'), GLASS = hb('#5d7f93'), MAST_K = hb('#a9aeb0');

/* ---- the ground: [its make, the colour, the outlines in the frame of the track] ---- */
const WEST = [[-113.7, -23.2], [-102.5, -22.9], [-91.4, -21.4], [-95.3, -12.6], [-96.1, -4], [-95.9, 6], [-94.6, 13], [-92.8, 18], [-91.6, 21], [-88.4, 27.5], [-85.6, 31.6], [-82.2, 35], [-82.1, 50.5], [-81.4, 54.4], [-79.3, 57.1], [-76.6, 58.2], [-67, 58.3], [-60.4, 57.4], [-60.4, 61], [-73.8, 61], [-76.4, 62.4], [-79.4, 63.2], [-82.6, 62.8], [-85.2, 61], [-86.6, 57.5], [-87, 48.3], [-113.7, 48.3]];
const EAST = [[55.7, 47.2], [60.4, 44.6], [66.8, 42], [73.6, 38.4], [79.6, 33.2], [84.6, 26.8], [88.3, 18.6], [90, 9], [90.3, 0], [90, -9], [88.6, -18], [85.4, -27], [80.4, -34.4], [74, -40.2], [66.4, -44.6], [57.2, -48.4], [57.2, -58.9], [103, -58.1], [103, 28.4], [88.3, 28.4], [88.3, 66.2], [64.6, 67], [64.6, 63.6], [55.7, 63.6]];
const PAVES = [
  [() => M_ASPH, '#8f8b80', -32.9, [WEST, EAST, [[-113.7, 48.2], [-104.9, 48.2], [-104.9, 55.8], [-98, 55.8], [-98, 64.5], [-113.7, 64.5]]]],
  [() => M_ASPH, '#77756f', -32.9, [[[-60.2, 43], [57.2, 43], [57.2, 47.2], [-60.2, 47.2]], [[-60.2, -48.4], [57.2, -48.4], [57.2, -43.9], [-60.2, -43.9]]]],
  [() => M_DIRT, '#a0937c', -32.8, [[[69, -47.5], [73, -53.6], [78, -55.2], [84, -54.6], [89, -51], [94.4, -44], [94, -38.5], [86, -33.4], [80.4, -35.4], [74.4, -41]]]],
  [() => M_PAVE, '#8b867d', -32.85, [[[-7.4, 63.3], [2.1, 63.3], [2.1, 69.6], [-7.4, 69.6]], [[-96.2, -12], [-94.4, -15.5], [-87, -26.4], [-78.4, -34.6], [-70.2, -39.6], [-62.6, -42.6], [-62.4, -50], [-60.3, -50], [-60.3, -41.6], [-69, -38], [-77, -33], [-85.6, -24.9], [-92.4, -15], [-94.4, -11.5]], [[-95.2, 15.5], [-87.4, 14.4], [-87.9, 16.6], [-93.4, 18.6]]]]
];
const LINES = [['#d9b13c', [[-106, -18.06, -99.6, -17.94], [-106, 18.24, -99.6, 18.36], [-99.66, -18, -99.54, 18.3]]], ['#e7e6e1', [[-100.4, 32.64, -85.2, 32.76], [-106, -0.06, -96.2, 0.06]]],
  ['#b94a44', [[-98.4, 18.6, -96.3, 19.9]]], ['#e7e6e1', [[-98.1, 19.9, -96, 20.6]]], ['#31508f', [[-97.9, 20.6, -95.8, 21.3]]], ['#d9b13c', [[-97.7, 21.3, -95.6, 22.6]]]];
function ground() {
  const lay = (rings, mat, col, order) => {
    const b = new GB(false); for (const ring of rings) { let r = Float32Array.from(ring.flatMap(([u, v]) => lmW(F, u, v))); if (area2(r) < 0) r = reversed(r); const { flat, tris } = triangulate([r]); b.ensure(flat.length / 2); const v = b.v; for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], 0, flat[i + 1], 0, 1, 0, col); for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]); }
    const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
  };
  const was = STATE.GBC; STATE.GBC = null; try { for (const [mat, c, order, rings] of PAVES) lay(rings, mat(), hb(c), order); for (const [c, L] of LINES) lay(L.map(([a, b, d, e]) => [[a, b], [d, b], [d, e], [a, e]]), M_MARK, hb(c), -32.3); } finally { STATE.GBC = was; }
}

/* ---- the pits ---- */
function pits(P) {
  const { u0, u1, v0, v1, n, h, ridge, board, back } = PITS, y = Y(h), e0 = u0 - 0.25, e1 = u1 + 0.35, w = 2 * (v1 - v0) / n;
  level(P, u0, u1 + 0.3, v0, v1, Y(0.03), CONC); ribs(P, 'u', u0 + 0.2, v0, v1, Y(0), Y(back), 1, WHITE, 1); ribs(P, 'u', u0, v0, v1, Y(0), Y(back), -1, GREY, 0.6); level(P, u0, u0 + 0.2, v0, v1, Y(back), WHITE);
  for (let i = 0; i <= n; i++) {
    const v = pitV(i), top = i % n ? board : back; P.box(u0 + 0.2, u1 - 0.9, v - 0.1, v + 0.1, Y(0), Y(top), i % 2 ? WHITE : BLUE, 'y-'); of(P, 'paint', () => { P.bar([u1 - 0.1, v, Y(0)], [u1 - 0.1, v, y + 0.1], 0.1, WHITE); P.bar([u0 + 0.1, v, Y(back)], [u0 + 0.1, v, y + 0.1], 0.1, WHITE); });
  }
  for (let g = 0; g < n / 2; g++) {   // a gable over two boxes
    const a = v0 + w * g, b = a + w, m = (a + b) / 2, top = Y(ridge), l = Math.hypot(w / 2, ridge - h);
    for (const [v, s, k] of [[a, -1, BLUE], [b, 1, sh(BLUE, 0.84)]]) { const Q = [[e0, v, y], [e1, v, y], [e1, m, top], [e0, m, top]], N = [0, s * (ridge - h) / l, w / 2 / l]; P.face(Q, N, T4, k); P.face(Q.map(q => [q[0], q[1], q[2] - 0.05]), N.map(x => -x), T4, sh(WHITE, 0.7)); }
    for (const [u, s] of [[e0, -1], [e1, 1]]) P.face([[u, a, y - 0.02], [u, b, y - 0.02], [u, m, top - 0.02]], [s, 0, 0], [[0, 0], [1, 0], [0.5, 1]], DEEP);
    of(P, 'paint', () => { P.bar([u1 - 0.1, a, y], [u1 - 0.1, b, y], 0.09, WHITE); P.box(u1 - 0.4, u1 - 0.1, m - 0.5, m + 0.5, y - 0.28, y - 0.12, WHITE); }); if (g % 2 === 0) { const [x, z] = lmW(F, u1 - 0.4, m); addLight(x, y - 0.3, z, 2); }
    // the numbers of the boxes, benches at the back, a can and a stand here and there
    for (const [i, c] of [[2 * g, a + w / 4], [2 * g + 1, b - w / 4]]) { P.box(u0 + 0.25, u0 + 0.75, c - 0.7, c + 0.7, Y(0.72), Y(0.78), hb('#8a6b45')); for (const q of [-0.6, 0.6]) P.box(u0 + 0.28, u0 + 0.72, c + q - 0.03, c + q + 0.03, Y(0), Y(0.72), IRON); if (i % 3 === 1) { P.turn(u0 + 1.1, c + 0.5, Y(0), [[0.17, 0], [0.17, 0.42], [0.06, 0.5], [0.05, 0.56], [0, 0.56]], 10, hb('#b8312c')); } if (i % 4 === 2) of(P, 'gloss', () => bike(P, u0 + 2.6, c, Y(0), [IRON, STEEL, hb(['#c9302c', '#e0a81f', '#2a62b8', '#2f8a4a'][(i >> 2) % 4])])); }
  }
}
// a speedway motorcycle along u at (u, v): two thin wheels, a bare engine, a high handlebar, no brakes; looks: [the tyres, the steel, the paint]
function bike(P, u, v, y, [T, M, k]) {
  const ring = (c, r) => { const at = a => [c + r * Math.cos(a), v, y + r + r * Math.sin(a)]; for (let i = 0; i < 14; i++) P.bar(at(i * Math.PI / 7), at((i + 1) * Math.PI / 7), 0.06, T); for (let i = 0; i < 5; i++) P.bar(at(i * Math.PI / 5), at(i * Math.PI / 5 + Math.PI), 0.012, M, 3); };
  ring(u - 0.66, 0.33); ring(u + 0.68, 0.35); P.box(u - 0.62, u - 0.12, v - 0.09, v + 0.09, y + 0.68, y + 0.78, T); P.box(u - 0.05, u + 0.36, v - 0.11, v + 0.11, y + 0.68, y + 0.92, k); P.box(u - 0.2, u + 0.22, v - 0.1, v + 0.1, y + 0.2, y + 0.62, M); P.box(u - 1.02, u - 0.5, v - 0.1, v + 0.1, y + 0.7, y + 0.74, k);
  for (const [a, b, w, c] of [[[-0.66, 0.05, 0.33], [0.3, 0.05, 0.8], 0.04, T], [[0.68, 0, 0.35], [0.4, 0, 1.02], 0.05, M], [[0.38, -0.36, 1.08], [0.38, 0.36, 1.08], 0.035, T], [[0.2, 0.12, 0.5], [-0.7, 0.16, 0.42], 0.07, M]]) P.bar([u + a[0], v + a[1], y + a[2]], [u + b[0], v + b[1], y + b[2]], w, c);
}

/* ---- the small houses ---- */
const LOOKS = { hatch: ['lhPane', 1, 1], white: ['lhPane', 2, 1], blind: ['lhPane', 2, 1] };
function hut(P, K, det, { ribbed = false } = {}) {
  const [wall, lid, foot] = K.skin.map(hb), [u0, u1, v0, v1] = K.box, h = K.roofOf, O = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const gable = K === WORK, step = K === TECH;
  for (let i = 0; i < 4; i++) {
    const p = O[i], q = O[(i + 1) % 4], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][i], low = Math.min(h(...p), h(...q)), y1 = Y(step ? 3.75 : low); clad(P, K, p, q, n, Y(0.3), y1, wall); clad(P, K, p, q, n, G0 - 0.1, Y(0.3), foot, 0.03);
    // what the slope of the roof leaves over the level part
    const m = gable && i % 2 ? [[p[0], (v0 + v1) / 2, Y(h(p[0], (v0 + v1) / 2))]] : []; if (!step && (m.length || Math.abs(h(...p) - h(...q)) > 0.01)) P.face([[...p, y1], [...q, y1], [...q, Y(h(...q))], ...m, [...p, Y(h(...p))]], [...n, 0], [[0, 0], [1, 0], [1, 1], ...m.map(() => [0.5, 1.4]), [0, 1]], wall);
    if (ribbed) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), M = Math.round(L / 3); for (let j = 1; j < M; j++) { const c = j / M, a = [p[0] + (q[0] - p[0]) * c, p[1] + (q[1] - p[1]) * c]; if (K.faces(p, q, [-n[0], -n[1]], Y(0.4), Y(2.4)).some(f => c * L > f.s0 + 0.1 && c * L < f.s1 - 0.1 && f.y1 - f.y0 > 1.9)) P.bar([a[0] + n[0] * 0.002, a[1] + n[1] * 0.002, Y(0.3)], [a[0] + n[0] * 0.002, a[1] + n[1] * 0.002, y1], 0.025, sh(wall, 0.72)); } }
  }
  const e = 0.28; if (gable) { const m = (v0 + v1) / 2, a = 5.95 + 0.06, c = 4.5 - e * 0.37; for (const [v, s] of [[v0 - e, -1], [v1 + e, 1]]) { const Q = [[u0 - e, v, Y(c)], [u1 + e, v, Y(c)], [u1 + e, m, Y(a)], [u0 - e, m, Y(a)]]; P.face(Q, [0, s * 0.36, 0.93], T4, lid); P.face(Q.map(x => [x[0], x[1], x[2] - 0.1]), [0, -s * 0.36, -0.93], T4, sh(WHITE, 0.8)); upright(P, 'v', v, u0 - e, u1 + e, Y(c) - 0.1, Y(c), s, sh(lid, 0.8)); for (const u of [u0 - e, u1 + e]) P.bar([u, v, Y(c) - 0.05], [u, m, Y(a) - 0.05], 0.12, sh(lid, 0.8)); for (let u = u0; u < u1; u += 1.1) P.bar([u, v, Y(c) + 0.015], [u, m, Y(a) + 0.015], 0.035, sh(lid, 0.86)); } P.box(-94.2, -92.8, 50.2, 51.4, Y(5.1), Y(6.35), lid); P.box(-94.3, -92.7, 50.1, 51.5, Y(6.35), Y(6.45), sh(lid, 0.8)); }
  else if (step) for (const [a, b, y, k] of [[v0, 32.7, 4.05, hb('#5c6064')], [32.7, v1, 3.75, BLUE]]) { P.box(u0 - 0.15, u1 + 0.2, a - 0.05, b + 0.05, Y(y) - 0.19, Y(y) + 0.04, sh(k, 0.92)); level(P, u0 - 0.1, u1 + 0.15, a, b, Y(y) + 0.05, k); }
  else { const Q = [[u0 - e, v0 - e], [u1 + e, v0 - e], [u1 + e, v1 + e], [u0 - e, v1 + e]].map(([u, v]) => [u, v, Y(h(Math.max(u0, Math.min(u1, u)), Math.max(v0, Math.min(v1, v)))) + 0.05]); P.face(Q, [0, 0, 1], T4, lid); P.face(Q.map(q => [q[0], q[1], q[2] - 0.2]), [0, 0, -1], T4, sh(wall, 0.8)); for (let i = 0; i < 4; i++) { const p = Q[i], q = Q[(i + 1) % 4], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][i]; P.face([[p[0], p[1], p[2] - 0.2], [q[0], q[1], q[2] - 0.2], q, p], [...n, 0], T4, K === KASSA ? BLUE : sh(wall, 0.9)); } }
  for (const w of K.wins) {
    const X = place(w), m = w.w / 2, f = w.look === 'blind' ? hb('#d9813a') : WHITE; jambs(P, w, X, 0, 0.07, WHITE);
    of(P, 'paint', () => { for (const s of SD) slat(P, X, ...ord(s * m, s * (m - 0.06)), w.y0, w.y1, WHITE); for (let i = 1; i < w.grid[0]; i++) { const s = -m + w.w * i / w.grid[0]; slat(P, X, s - 0.03, s + 0.03, w.y0, w.y1, WHITE); } for (const y of [w.y0, w.y1 - 0.06]) slat(P, X, -m, m, y, y + 0.06, WHITE); slat(P, X, -m - 0.05, m + 0.05, w.y0 - 0.05, w.y0, STEEL, -0.08, 0); });
    void f; far(det, w, X, 0.06, ...LOOKS[w.look]);
  }
  for (const d of K.doors) {
    if (!d.out) continue; const X = place(d), m = d.w / 2, T = d.hi - d.lo; jambs(P, d, X, 0, T, WHITE);
    of(P, 'paint', () => {
      const k = d.leaf === 'glazed' ? STEEL : d.leaf === 'roll' ? GREY : DEEP; for (const s of SD) slat(P, X, ...ord(s * m, s * (m + 0.08)), d.y0, d.y1 + 0.08, k, -0.04, 0); slat(P, X, -m, m, d.y1, d.y1 + 0.08, k, -0.04, 0);
      if (d.leaf === 'steel') slat(P, X, m + 0.1, m + 0.06 + d.w, d.y0 + 0.02, d.y1 - 0.02, DEEP, -0.1, -0.05); else if (d.leaf === 'roll') slat(P, X, -m - 0.1, m + 0.1, d.y1, d.y1 + 0.38, GREY, -0.3, 0); else for (const s of SD) { const [a, b] = ord(s * (m + 0.1), s * (2 * m + 0.05)), y0 = d.y0 + 0.02, y1 = d.y1 - 0.02; for (const q of [a, b - 0.08]) slat(P, X, q, q + 0.08, y0, y1, STEEL, -0.1, -0.05); for (const [p, q] of [[y0, y0 + 0.3], [y0 + 1, y0 + 1.08], [y1 - 0.1, y1]]) slat(P, X, a, b, p, q, STEEL, -0.1, -0.05); }
    });
    far(det, d, X, 0.1, d.leaf === 'roll' ? 'lhRoll' : 'lhLeaf', d.w > 2.5 ? 3 : d.leaf === 'glazed' ? 2 : 1, d.w > 2.5 ? 3 : 1, 0); const [x, z] = lmW(F, ...X.at(-m - 0.4, -0.3, 0).slice(0, 2)); addLight(x, d.y1 + 0.3, z, 2); P.box(...[0].flatMap(() => { const [u, v] = X.at(-m - 0.4, -0.06, 0); return [u - 0.1, u + 0.1, v - 0.1, v + 0.1]; }), d.y1 + 0.2, d.y1 + 0.36, WHITE);
  }
}
function signs(P) {
  of(P, 'paint', () => {
    word(P, 'KASE', (s, y) => [61.4 + s, 69.04, Y(1.3) + y], 0.38, DEEP, 0.07);
    word(P, 'SPEEDWAY', (s, y) => [-96.6 - s, 48.07, Y(3.45) + y], 0.55, DEEP, 0.1);
    { const u = 101.24; P.box(u, u + 0.06, 41.4, 47.4, Y(3.08), Y(3.72), hb('#1f5aa6')); word(P, 'LOKOMOTIVE', (s, y) => [u + 0.08, 44.4 - s, Y(3.19) + y], 0.42, WHITE, 0.07); }
  });
  // the porch of the jury's house to the street: a flat lid on two posts
  P.box(101.2, 103, 42, 46.8, Y(2.5), Y(2.66), hb('#5a5f63')); of(P, 'paint', () => { for (const v of [42.2, 46.6]) P.bar([102.85, v, Y(0)], [102.85, v, Y(2.5)], 0.09, STEEL); });
}

/* ---- the entrances ---- */
function entrances(P) {
  { const { at: [u0, u1, v0, v1], y0, y, posts } = MAIN, a = Y(y0), b = Y(y), i = 0.9;   // the main one: a yellow fascia that leans out, a lid of glass over it
    const O = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], I = [[u0 + i, v0 + i], [u1 - i, v0 + i], [u1 - i, v1 - i], [u0 + i, v1 - i]];
    for (let k = 0; k < 4; k++) { const p = O[k], q = O[(k + 1) % 4], r = I[(k + 1) % 4], t = I[k], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]; P.face([[...t, a], [...r, a], [...q, b], [...p, b]], [n[0] * 0.66, n[1] * 0.66, -0.75], T4, YEL); P.face([[...p, b], [...q, b], [...q, b + 0.1], [...p, b + 0.1]], [...n, 0], T4, sh(YEL, 0.8)); const L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.round(L / 0.5); of(P, 'paint', () => { for (let j = 1; j < m; j++) { const e = (A, B) => A.map((x, z) => x + (B[z] - x) * j / m); P.bar([...e(t, r), a - 0.01], [...e(p, q), b - 0.01], 0.03, sh(YEL, 0.72)); } }); }
    level(P, u0 + i, u1 - i, v0 + i, v1 - i, a, WHITE, false); const m = (u0 + u1) / 2; of(P, 'gloss', () => { for (const [x, s] of [[u0, -1], [u1, 1]]) for (const f of SD) P.face([[x, v0, b + 0.1], [x, v1, b + 0.1], [m, v1, b + 0.75], [m, v0, b + 0.75]], [s * 0.15 * f, 0, f], T4, f > 0 ? GLASS : sh(GLASS, 0.7)); });
    of(P, 'paint', () => { for (const [u, v] of posts) P.bar([u, v, Y(0)], [u, v, a + 0.1], 0.2, BLUE, 6); for (const v of [v0, v1]) { P.bar([u0, v, b + 0.1], [m, v, b + 0.75], 0.07, DEEP); P.bar([m, v, b + 0.75], [u1, v, b + 0.1], 0.07, DEEP); } P.box(m - 2.6, m + 2.6, 66, 66.12, Y(2.42), Y(3.02), WHITE); word(P, 'STADIONS LOKOMOTĪVE', (s, y) => [m + s, 66.14, Y(2.58) + y], 0.25, IRON, 0.045); });
    // the two leaves of bars of its gate stand open
    of(P, 'zinc', () => { for (const [u, s] of [[-4.55, -1], [-0.75, 1]]) { railing(P, [u, 66, Y(0.1)], [u - s * 0.1, 64.3, Y(0.1)], STEEL, { up: 2.1, pitch: 0.14, gap: [0.1, 1.2], w: 0.04 }); } }); const [x, z] = lmW(F, m, 65.4); addLight(x, a - 0.1, z, 2); }
  { const { at: [u0, u1, v0, v1], y0, y, posts } = SIDE, a = Y(y0), N = 10, arc = t => a + 0.25 + (y - y0) * Math.sin(Math.PI * t) * 0.85, v = t => v0 + (v1 - v0) * t;   // the one from Puškina iela: a dark arched sheet
    for (let j = 0; j < N; j++) { const t = j / N, q = (j + 1) / N; for (const f of SD) P.face([[u0, v(t), arc(t) + 0.03 * f], [u1, v(t), arc(t) + 0.03 * f], [u1, v(q), arc(q) + 0.03 * f], [u0, v(q), arc(q) + 0.03 * f]], [0, (t + 0.5 / N - 0.5) * 0.6 * f, f], T4, f > 0 ? hb('#4c5258') : hb('#c9cccb')); of(P, 'paint', () => { for (const u of [u0, u1]) { P.bar([u, v(t), arc(t)], [u, v(q), arc(q)], 0.12, DEEP); } }); }
    of(P, 'paint', () => { for (const [u, w] of posts) P.bar([u, w, Y(0)], [u, w, a + 0.3], 0.18, DEEP, 6); for (const u of [u0, u1]) P.bar([u, v0, a + 0.22], [u, v1, a + 0.22], 0.14, DEEP); P.box(u1 + 0.02, u1 + 0.1, v0 + 1.2, v1 - 1.2, a + 0.12, a + 0.72, WHITE); word(P, 'LOKOMOTIVE', (s, h) => [u1 + 0.12, (v0 + v1) / 2 - s, a + 0.22 + h], 0.4, BLUE, 0.07); });
    const [x, z] = lmW(F, (u0 + u1) / 2, (v0 + v1) / 2); addLight(x, a, z, 2); }
  // the gates of blue sheet with their posts; the leaves stand open
  of(P, 'paint', () => {
    for (const g of GATES) for (const s of SD) P.box(g.at - 0.14, g.at + 0.14, ...ord(g.c + s * g.w, g.c + s * (g.w + 0.24)), Y(0), Y(g.h + 0.15), DEEP, 'y-');
    for (const { g, a, b } of leaves) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]], at = (s, d, y) => [a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d, Y(y)]; for (const d of SD) P.face([at(0, d * 0.03, 0.12), at(L, d * 0.03, 0.12), at(L, d * 0.03, g.h), at(0, d * 0.03, g.h)], [n[0] * d, n[1] * d, 0], T4, BLUE); for (let s = 0.2; s < L; s += 0.24) P.bar(at(s, 0, 0.12), at(s, 0, g.h), 0.075, sh(BLUE, 0.9)); for (const y of [0.14, g.h / 2, g.h]) P.bar(at(0, 0, y), at(L, 0, y), 0.09, DEEP); P.bar(at(L, 0, 0), at(L, 0, g.h), 0.1, DEEP); }
  });
}

/* ---- the cabins, the transformer, the small things of the paddock ---- */
function things(P) {
  for (const { at: [a, b, c, d], h } of CABINS) { ribs(P, 'v', c, a, b, Y(0.1), Y(h), -1, BLUE, 0.3); ribs(P, 'v', d, a, b, Y(0.1), Y(h), 1, BLUE, 0.3); ribs(P, 'u', a, c, d, Y(0.1), Y(h), -1, BLUE, 0.3); ribs(P, 'u', b, c, d, Y(0.1), Y(h), 1, BLUE, 0.3); P.box(a - 0.05, b + 0.05, c - 0.05, d + 0.05, Y(h), Y(h) + 0.12, hb('#2f6cc4')); P.box(b, b + 0.05, c + 0.8, c + 1.7, Y(0.15), Y(2.2), WHITE); for (const u of [a + 1.6, a + 4.6]) P.box(u, u + 0.9, d, d + 0.03, Y(1.5), Y(2.2), hb('#cfd9de')); }
  { const [a, b, c, d] = SUB.at, k = hb('#d9b54a'); P.box(a, b, c, d, Y(-0.1), Y(SUB.h), k, 'y-'); P.box(a - 0.12, b + 0.12, c - 0.12, d + 0.12, Y(SUB.h), Y(SUB.h) + 0.14, GREY); for (const v of [c + 0.5, c + 2.9]) { P.box(b, b + 0.04, v, v + 1.5, Y(0.1), Y(2.15), WHITE); P.box(b + 0.04, b + 0.05, v + 0.73, v + 0.77, Y(0.1), Y(2.15), GREY); P.box(b + 0.04, b + 0.05, v + 0.2, v + 0.5, Y(1.35), Y(1.65), YEL); } }
  for (const [type, a, b, c, d, h] of KIT) {
    if (type === 'tyres') for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) P.turn((a + b) / 2, c + 0.5 + i, Y(0.24 * j), [[0.28, 0.02], [0.44, 0.02], [0.47, 0.12], [0.44, 0.22], [0.28, 0.22]], 12, IRON);
    else if (type === 'tank') { P.turn((a + b) / 2, (c + d) / 2, Y(0), [[0.62, 0], [0.62, h - 0.2], [0.5, h], [0, h]], 14, hb('#dfe3e4')); }
    else if (type === 'bins') for (const [u, k] of [[a + 0.4, '#3c6b3e'], [b - 0.4, '#3c4650']]) { P.box(u - 0.36, u + 0.36, c, d, Y(0.12), Y(h - 0.1), hb(k)); P.box(u - 0.4, u + 0.4, c - 0.04, d + 0.04, Y(h - 0.1), Y(h), sh(hb(k), 0.8)); }
    else { const n = Math.round((d - c) / 1); for (let i = 0; i < n; i++) P.box(a, b, c + (d - c) * i / n, c + (d - c) * (i + 1) / n, Y(0), Y(h), i % 2 ? WHITE : hb('#c9302c'), 'y-'); }
  }
}

/* ---- the masts: a tube on its foot, a cross-beam with seven floodlights turned to the track ---- */
function masts(K, P, L, pools, spwN, seg) {
  const LENS = hb('#fbfbf6'), HOUSE = hb('#6a7075'), f = F, G = K.plain;
  for (const [mu, mv] of MASTS) {
    const cu = Math.max(-seg, Math.min(seg, mu)), nl = Math.hypot(mu - cu, mv) || 1, o = [(mu - cu) / nl, mv / nl], t = [-o[1], o[0]], out = spwN(...o), [x, z] = lmW(f, mu, mv), top = MAST.top;   // o: away from the track, t: along the beam
    lmBoxL(K.stone, [x, z, f[2], f[3]], -0.45, 0.45, -0.45, 0.45, Y(-0.3), Y(0.35), hb('#9a9893'), false); lmLathe(G, x, z, Y(0.35), [[0.24, 0], [0.2, 1.2], [0.13, top - 1], [0.12, top - 0.2]], 10, MAST_K);
    const at = (s, d, y) => [mu + t[0] * s - o[0] * d, mv + t[1] * s - o[1] * d, Y(y)];
    of(P, 'zinc', () => {
      const w = MAST.head / 2, y = top + 0.15; for (const [d, h] of [[0.1, 0], [0.1, 0.9], [0.75, 0.05]]) P.bar(at(-w, d, y + h), at(w, d, y + h), 0.09, MAST_K); for (const s of [-w, 0, w]) { P.bar(at(s, 0.1, y), at(s, 0.1, y + 0.9), 0.07, MAST_K); P.bar(at(s, 0.1, y), at(s, 0.75, y + 0.05), 0.07, MAST_K); } P.bar(at(0, 0, top - 1), at(-w * 0.8, 0.1, y), 0.07, MAST_K); P.bar(at(0, 0, top - 1), at(w * 0.8, 0.1, y), 0.07, MAST_K);
      for (let i = 2; i < 14; i++) P.bar(at(-0.16, -0.14, i), at(0.16, -0.14, i), 0.03, MAST_K);
    });
    for (let i = 0; i < MAST.lamps; i++) {   // four over, three under
      const over = i < 4, s = over ? (i - 1.5) * 0.72 : (i - 5) * 0.85, d = over ? 0.3 : 0.9, y = over ? top + 1.05 : top + 0.25, e = 0.27, q = (a, b, c) => at(s + a, d + b, y + c);
      const N = [-o[0] * 0.72, -o[1] * 0.72, -0.69], A = q(-e, 0.16, -0.2), B = q(e, 0.16, -0.2), C = q(e, 0.02, 0.28), D = q(-e, 0.02, 0.28), b = [-0.24, -0.14]; L.face([A, B, C, D], N, T4, LENS);
      const back = (a, h) => q(a, b[0] + (h > 0 ? 0.06 : 0), h * 0.15 + 0.04), E = [back(-e * 0.6, -1), back(e * 0.6, -1), back(e * 0.6, 1), back(-e * 0.6, 1)]; P.face(E, [o[0], o[1], 0.3], T4, HOUSE); for (const [i0, i1, n] of [[0, 1, [0, 0, -1]], [1, 2, [t[0], t[1], 0]], [2, 3, [0, 0, 1]], [3, 0, [-t[0], -t[1], 0]]]) P.face([[A, B, C, D][i0], [A, B, C, D][i1], E[i1], E[i0]], n, T4, sh(HOUSE, 0.9));
    }
    pools.push([x - out[0] * 9, z - out[1] * 9, 14]);
  }
}

for (const [u, v, h, r] of TREES) LM_TREES.push([...lmW(F, u, v), 1, h, r]);
function drawYard(P, K) { ground(); pits(P); for (const h of HUTS) hut(P, h, K.far, { ribbed: h === OFFICE }); signs(P); entrances(P); things(P); }

export { bike, drawYard, masts };
