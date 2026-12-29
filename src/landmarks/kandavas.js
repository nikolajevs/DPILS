import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { lmLathe } from './helpers.js';
import { plantFlowers } from './unity-square.js';
import { WHITE, solidThings, streetThings } from './street-things.js';
import { BINS, BOX, BOXES, CABINETS, E, FLAGPOLES, ISLETS, PYLON, SIGNS, TENTS, W, kaSolids } from './kandavas-street.mjs';

/* ---------- Kandavas iela ----------
   Its houses are described in src/landmarks/kandavas-data.mjs and built with the houses of the city (src/fortress/town.js), the school 17
   in src/landmarks/schools.js, the house 4 in src/buildings/kandavas.js. The street is laid by src/world/streets.js after the plan of
   src/landmarks/kandavas-street.mjs, the railings, the wall of stone and the pickets are data (tools/school-hand.js). Here is what stands
   along it: the signs, the bins, the boxes of flowers between the carriageways, the beds and the figures on both roundabouts, the islets
   of grass between the lanes, the tents of the grill 4K, and the blue cube on the corner of the shop «Komforts» at 15. */
const LAWN = hb('#5f7a35'), CURB = hb('#a9a69e'), ORANGE = hb('#b8702a'), AMBER = hb('#bf9331'), RUST = hb('#8e4a2c'), LEAF = hb('#4c6b2d'), GLASS = hb('#7fa3bd'), BAR = hb('#4d6577'), TENT = hb('#a5242a'), GREY = hb('#6d7072');
// a flat shape laid h over the ground: its corners [x, z] in order, cut into triangles from the first; its edge down to the ground in rim
function slab(G, P, h, col, rim = null) {
  for (let i = 1; i + 1 < P.length; i++) polyA(G, [P[0], P[i], P[i + 1]].map(([x, z]) => [x, h, z]), col, 0, 1, 0);
  if (!rim) return; const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], nx = q[1] - p[1], nz = p[0] - q[0], g = Math.sign(nx * (p[0] - cx) + nz * (p[1] - cz)) || 1, l = Math.hypot(nx, nz) || 1; polyA(G, [[p[0], -0.05, p[1]], [q[0], -0.05, q[1]], [q[0], h, q[1]], [p[0], h, p[1]]], rim, nx * g / l, 0, nz * g / l); });
}
// the same shape, its sides moved in by w
function inset(P, w) {
  const n = P.length, cx = P.reduce((a, p) => a + p[0], 0) / n, cz = P.reduce((a, p) => a + p[1], 0) / n;
  const side = i => { const p = P[i], q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let nx = (q[1] - p[1]) / l, nz = (p[0] - q[0]) / l; if (nx * (cx - p[0]) + nz * (cz - p[1]) < 0) { nx = -nx; nz = -nz; } return [nx, nz, nx * p[0] + nz * p[1] + w]; };
  return P.map((_, i) => { const a = side((i + n - 1) % n), b = side(i), det = a[0] * b[1] - a[1] * b[0]; return Math.abs(det) < 0.05 ? [P[i][0] + b[0] * w, P[i][1] + b[1] * w] : [(a[2] * b[1] - a[1] * b[2]) / det, (a[0] * b[2] - a[2] * b[0]) / det]; });
}
/* A bed of marigolds in rings of one colour: [how far in from the edge, the kind in LM_FLOWERS (src/landmarks/tiles.js), the colour of the
   bed far off, where its flowers are not drawn], from the outside in */
const within = (P, x, z) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; };
const flowers = []; let seed = 1961; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function bed(G, P, rings) {
  slab(G, inset(P, -0.1), 0.05, LEAF, LEAF); const R = rings.map(([w, kind, col], i) => { const Q = w ? inset(P, w) : P; slab(G, Q, 0.1 + 0.02 * i, col, LEAF); return [Q, kind]; });
  const X = P.map(p => p[0]), Z = P.map(p => p[1]);
  for (let x = Math.min(...X); x < Math.max(...X); x += 0.27) for (let z = Math.min(...Z); z < Math.max(...Z); z += 0.27) { const a = x + rnd() * 0.16, b = z + rnd() * 0.16, q = R.findLast(([Q]) => within(Q, a, b)); if (q) flowers.push([q[1], a, 0.02, b, 0.85 + rnd() * 0.35]); }
}
// a ball of radius r, its middle at the height y
const ball = (G, x, z, y, r, col) => lmLathe(G, x, z, y - r, Array.from({ length: 9 }, (_, i) => [r * Math.sin(i * Math.PI / 8), r - r * Math.cos(i * Math.PI / 8)]), 12, col);

/* The roundabout of Viestura iela: three rays of orange flowers in the grass and a butterfly of flowers on its frame; that of Vienības iela:
   balls of white metal on thin stems. The places are off the middle of each, east and south (the orthophoto of 2022) */
const VIESTURA = [-1270.8, 780.4], VIENIBAS = [-1700.8, 1042.3], RAYS = [[[1, 1.5], [8, 3.2], [7.2, 5.5]], [[0.6, -1.4], [8.3, -4.3], [7.1, -6]], [[-0.5, -2.4], [2.4, -9], [0.2, -9.2]]], BUTTERFLY = [-1.6, 9], BALLS = [[2.4, 3, 1.9, 0.42], [3.6, 1.6, 1.4, 0.32], [1.5, 1.2, 2.4, 0.5], [0.2, 2.8, 1.2, 0.3]];
function rounds(G) {
  const [vx, vz] = VIESTURA;
  for (const ray of RAYS) bed(G, ray.map(([a, b]) => [vx + a, vz + b]), [[0, 3, ORANGE], [0.5, 2, AMBER]]);
  const bx = vx + BUTTERFLY[0], bz = vz + BUTTERFLY[1];   // its wings stand open to the sky, turned to the street
  for (const g of [-1, 1]) for (const [a, h, r, col] of [[0.85, 1.5, 0.8, AMBER], [0.65, 0.75, 0.55, ORANGE]]) lmLathe(G, bx + g * a * 0.86, bz + g * a * -0.5, h - 0.1, [[0, 0], [r, 0.05], [r, 0.16], [0, 0.2]], 14, col);
  lmLathe(G, bx, bz, 0, [[0.09, 0], [0.09, 0.4], [0.14, 0.9], [0.1, 1.9], [0, 2]], 8, RUST);
  for (const [a, b, y, r] of BALLS) { const x = VIENIBAS[0] + a, z = VIENIBAS[1] + b; lmLathe(G, x, z, 0, [[0.03, 0], [0.03, y]], 6, GREY); ball(G, x, z, y, r, WHITE); }
}
/* The cube on the corner of the house 15 at Cietokšņa iela: mirror glass in a grid, 7.4 m wide, from the sills of the upper storey to over the
   roof; before the wall it stands 0.6 m out of it. The front lies on the wall towards Kandavas iela, u from its left end (kandavas-data.mjs) */
function cube(G) {
  const [ax, az] = [-1521, 896.8], [bx, bz] = [-1502, 885.6], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz, nz = tx, P = (u, d, y) => [ax + tx * u + nx * d, y, az + tz * u + nz * d];
  const U = [12.1, 19.5], Y = [6, 9.35, 12.6], D = 0.6, BACK = -6.6;
  const face = (p, q, y0, y1, n) => { polyA(G, [[...p, y0], [...q, y0], [...q, y1], [...p, y1]].map(([u, d, y]) => P(u, d, y)), GLASS, tx * n[0] + nx * n[1], 0, tz * n[0] + nz * n[1]); };
  // the bars of the grid, w thick, a little before the glass
  const bars = (p, q, y0, y1, n, k) => { const o = 0.03, m = (t, e) => [p[0] + (q[0] - p[0]) * t + n[0] * o, p[1] + (q[1] - p[1]) * t + n[1] * o, e], L = Math.hypot(q[0] - p[0], q[1] - p[1]), N = [tx * n[0] + nx * n[1], 0, tz * n[0] + nz * n[1]], w = 0.05;
    for (let i = 0; i <= k; i++) { const t = Math.min(1 - w / L, Math.max(w / L, i / k)); polyA(G, [m(t - w / L, y0), m(t + w / L, y0), m(t + w / L, y1), m(t - w / L, y1)].map(a => P(...a)), BAR, ...N); }
    const r = Math.round((y1 - y0) / 1.65); for (let i = 0; i <= r; i++) { const y = Math.min(y1 - w, Math.max(y0 + w, y0 + (y1 - y0) * i / r)); polyA(G, [m(0, y - w), m(1, y - w), m(1, y + w), m(0, y + w)].map(a => P(...a)), BAR, ...N); } };
  const all = [[[U[0], D], [U[1], D], Y[0], Y[2], [0, 1], 5], [[U[0], D], [U[0], BACK], Y[1], Y[2], [-1, 0], 5], [[U[1], D], [U[1], BACK], Y[1], Y[2], [1, 0], 5], [[U[0], BACK], [U[1], BACK], Y[1], Y[2], [0, -1], 5], [[U[0], 0], [U[0], D], Y[0], Y[1], [-1, 0], 1], [[U[1], 0], [U[1], D], Y[0], Y[1], [1, 0], 1]];
  for (const [p, q, y0, y1, n, k] of all) { face(p, q, y0, y1, n); bars(p, q, y0, y1, n, k); }
  polyA(G, [P(U[0], D, Y[2]), P(U[1], D, Y[2]), P(U[1], BACK, Y[2]), P(U[0], BACK, Y[2])], sh(BAR, 0.9), 0, 1, 0); polyA(G, [P(U[0], D, Y[0]), P(U[1], D, Y[0]), P(U[1], 0, Y[0]), P(U[0], 0, Y[0])], sh(BAR, 0.7), 0, -1, 0);
}
function lmKandavas(K) {
  const G = K.plain, on = new Map([W, E].map(X => [X, streetThings(G, X)])), of = X => on.get(X) || on.set(X, streetThings(G, X)).get(X);
  for (const [X, ...q] of SIGNS) of(X).sign(...q);
  for (const [X, ...q] of CABINETS) of(X).cabinet(...q);
  for (const [X, ...q] of BINS) of(X).bin(...q);
  for (const [X, ...q] of FLAGPOLES) of(X).flagpole(...q);
  { const [X, s, d] = PYLON, { box } = of(X); box(s, d, 0.75, 0.16, 0.9, 8, WHITE); for (const g of [-1, 1]) box(s + g * 0.68, d, 0.07, 0.18, 0, 8.1, hb('#c9cdce')); box(s, d, 0.6, 0.17, 6.4, 7.4, hb('#2f6fb3')); }
  const { box } = of(E), [d, a, b, h] = BOX;   // the boxes, a cushion of flowers over each
  for (const s of BOXES) { box(s, d, a, b, 0, h, hb('#b9b6ad')); box(s, d, a - 0.06, b - 0.06, h, h + 0.01, LEAF); for (let u = -a + 0.18; u < a - 0.1; u += 0.2) for (const v of [-0.12, 0.12]) { const [x, z] = E.at(s + u, d + v); flowers.push([3, x, h - 0.04, z, 0.9 + rnd() * 0.4]); } }
  // the bed of flowers in the grass before Cietokšņa iela
  bed(G, [[236, 1.4], [241, 1.6], [242, 3.6], [241, 5.7], [236, 5.9]].map(q => W.at(...q)), [[0, 3, ORANGE], [0.9, 2, AMBER], [1.7, 0, RUST]]);
  for (const [X, ring] of ISLETS) { const P = ring.map(q => X.at(...q)); slab(G, P, 0.13, CURB, sh(CURB, 0.92)); slab(G, inset(P, 0.16), 0.15, LAWN); }
  for (const [s, e] of TENTS) {   // on four posts, a pointed roof with a valance
    const p = (u, v, y) => { const q = W.at(s + u, e + v); return [q[0], y, q[1]]; }, r = 1.7, C = [[-r, -r], [r, -r], [r, r], [-r, r]], w = of(W);
    for (const [u, v] of C) w.box(s + u * 0.97, e + v * 0.97, 0.03, 0.03, 0, 2.2, GREY);
    C.forEach(([u, v], i) => { const [u1, v1] = C[(i + 1) % 4], q = W.at(s + (u + u1) / 2, e + (v + v1) / 2), c = W.at(s, e), nx = q[0] - c[0], nz = q[1] - c[1], l = Math.hypot(nx, nz); polyA(G, [p(u, v, 2.2), p(u1, v1, 2.2), p(0, 0, 3.4)], sh(TENT, i % 2 ? 0.94 : 1), nx / l, 1.2, nz / l); polyA(G, [p(u, v, 1.95), p(u1, v1, 1.95), p(u1, v1, 2.2), p(u, v, 2.2)], sh(TENT, 0.88), nx / l, 0, nz / l); });
    w.box(s, e, 0.6, 0.4, 0.7, 0.75, hb('#6b4a32')); w.box(s, e, 0.06, 0.06, 0, 0.7, GREY); for (const g of [-1, 1]) w.box(s, e + g * 0.75, 0.6, 0.16, 0.4, 0.45, hb('#6b4a32'));
  }
  rounds(G); cube(G);
  plantFlowers(flowers, rnd); solidThings(kaSolids());
}

export { lmKandavas };
