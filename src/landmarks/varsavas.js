import { polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, sh } from '../core/util.js';
import { WH, walkH } from '../world/walkgrid.js';
import { STUFF } from '../core/stuff.mjs';
import { lmBar, lmLathe } from './helpers.js';
import { bench } from './bench.js';
import { BLACK, solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { BENCHES, BINS, BRIDGES, CABINETS, CONTAINERS, FLAGS, GANTRIES, HULKS, ISLANDS, SIGNS, TOWER, V, vaSolids } from './varsavas-street.mjs';

/* ---------- Varšavas iela ----------
   Its houses are described in src/landmarks/varsavas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/varsavas-street.mjs. Here is what stands on its walks: the signs, the
   cabinets of the cables, the bins, the benches, the containers, the flags of the filling station and of the works, the island of cobbles
   under the overpass, the clock of house 23, the tower of the villa past the filling station, and what one sees over the fences of the old
   works: the runways of the cranes, of concrete and of steel, and the walls of the empty shops. */
const STONE = '#77736c';
// a flag on its pole, hanging in a light wind: three pieces of cloth, each turned a little from the one before
function flag(G, s, d, c) {
  const [x, z] = V.at(s, d), col = hb(c); let px = x, pz = z, top = 8.3;
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + 0.55 * i, qx = px + 0.5 * Math.cos(a), qz = pz + 0.5 * Math.sin(a), y = top - 0.16;
    for (const n of [1, -1]) polyA(G, [[px, top, pz], [qx, y, qz], [qx, y - 1, qz], [px, top - 1, pz]], i % 2 ? sh(col, 0.9) : col, -Math.sin(a) * n, 0, Math.cos(a) * n);
    px = qx; pz = qz; top = y;
  }
}
// a flat shape of many corners (polyA takes four at most), cut into triangles round its middle
function shape(G, P, col, nx, ny, nz) {
  if (P.length < 5) return polyA(G, P, col, nx, ny, nz);
  const m = [0, 1, 2].map(k => P.reduce((v, p) => v + p[k], 0) / P.length); P.forEach((p, i) => polyA(G, [p, P[(i + 1) % P.length], m], col, nx, ny, nz));
}
/* A tower of the villa: peach walls with white corners, round windows, the door under its arch, a balustrade, over it on four posts the pointed roof
   with a white curved gable on every side */
function tower(G) {
  const [s0, d0, r, H] = TOWER, WALL = hb('#e2cdb8'), WHITE = hb('#eeebe3'), ROOF = hb('#675b54'), DARK = hb('#3b2e27'), GLASS = hb('#39434b');
  const o = V.at(s0, d0), [, , ux, uz] = V.mid(s0), P = (a, b, y) => [o[0] + ux * a - uz * b, y, o[1] + uz * a + ux * b];
  // the four sides: f(u, o, y), u along the side, o out of it; n: which way it looks
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => ({ at: (u, q, y) => P(a * q - b * u, b * q + a * u, y), n: [ux * a - uz * b, uz * a + ux * b] }));
  const face = ({ at, n }, pts, q, col) => shape(G, pts.map(([u, y]) => at(u, q, y)), col, n[0], 0, n[1]), rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], ring = (k, y, e, u = 0) => Array.from({ length: k }, (_, i) => [u + e * Math.cos(i * 2 * Math.PI / k), y + e * Math.sin(i * 2 * Math.PI / k)]);
  const slab = (e, y0, y1, col) => { for (const F of SIDES) face(F, rect(-e, e, y0, y1), e, col); for (const [y, up] of [[y0, -1], [y1, 1]]) polyA(G, [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => P(a, b, y)), sh(col, up > 0 ? 1.05 : 0.8), 0, up, 0); };
  const post = (a, b, e, y0, y1, col) => lmLathe(G, ...[P(a, b, 0)].flatMap(p => [p[0], p[2]]), y0, [[e, 0], [e, y1 - y0]], 4, col);
  for (const F of SIDES) {
    face(F, rect(-r, r, 0, H), r, WALL); face(F, rect(-r, r, 0, 0.5), r + 0.04, hb('#a79c8a'));
    for (const g of [-1, 1]) for (let k = 0; k < 15; k++) { const w = k % 2 ? 0.34 : 0.5; face(F, g > 0 ? rect(r - w, r + 0.03, 0.5 + k * 0.66, 1.14 + k * 0.66) : rect(-r - 0.03, -r + w, 0.5 + k * 0.66, 1.14 + k * 0.66), r + 0.035, WHITE); }
    face(F, ring(20, 7.5, 0.56), r + 0.03, WHITE); face(F, ring(18, 7.5, 0.36), r + 0.05, GLASS);
    for (let k = 0; k < 8; k++) { const u = -r + (k + 0.5) * r / 4; for (const g of [-1, 1]) face(F, rect(u - 0.1, u + 0.1, H + 0.6, H + 1.5), r + 0.1 * g, g > 0 ? WHITE : sh(WHITE, 0.85)); }
    // the gable: a wide low arch over two shoulders
    const A = [[-1.95, 12.35], [1.95, 12.35], [1.9, 12.75], [1.35, 12.85], [1.15, 13.3], [0.7, 13.75], [0, 13.9], [-0.7, 13.75], [-1.15, 13.3], [-1.35, 12.85], [-1.9, 12.75]];
    face(F, A, r + 0.36, WHITE); shape(G, A.map(([u, y]) => F.at(u, r + 0.2, y)).reverse(), sh(WHITE, 0.8), -F.n[0], 0, -F.n[1]); face(F, A.map(([u, y]) => [u * 0.72, 12.5 + (y - 12.35) * 0.68]), r + 0.38, sh(WHITE, 0.9));
  }
  slab(r + 0.14, H, H + 0.5, WHITE); slab(r + 0.2, H + 1.45, H + 1.62, sh(WHITE, 0.95));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { post(a * r, b * r, 0.24, H + 0.5, H + 1.7, WHITE); post(a * 1.25, b * 1.25, 0.15, H + 0.5, 12.45, WHITE); }
  // the door looks to the street, over it the plate with the name
  const D = SIDES[3], arch = e => [[-e, 0.3], [e, 0.3], ...Array.from({ length: 9 }, (_, i) => [e * Math.cos(i * Math.PI / 8), 2.9 + e * Math.sin(i * Math.PI / 8)])]; face(D, arch(0.92), r + 0.045, WHITE); face(D, arch(0.72), r + 0.065, DARK); face(D, rect(0.02, 0.66, 0.4, 2.85), r + 0.08, sh(DARK, 1.25)); face(D, rect(-0.9, 0.9, 4.25, 4.6), r + 0.05, sh(ROOF, 0.8));
  const e = r + 0.34, top = P(0, 0, 16.4); G.stuff = STUFF.stone; polyA(G, [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => P(a, b, 12.35)), sh(ROOF, 0.7), 0, -1, 0);
  for (const F of SIDES) polyA(G, [F.at(-e, e, 12.4), F.at(e, e, 12.4), top], ROOF, F.n[0], 0.5, F.n[1]);
  lmBar(G, top, [top[0], 17.2, top[2]], 0.05, BLACK); lmBar(G, [top[0] - ux * 0.3, 17, top[2] - uz * 0.3], [top[0] + ux * 0.3, 17, top[2] + uz * 0.3], 0.05, BLACK);
}
// the clock in the gable of house 23: a white dial in a dark rim, its hours and hands
function clock(G) {
  const a = [-365.8, 872.1], b = [-368.9, 824], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx, at = (u, y, o) => [a[0] + tx * (24.6 + u) + nx * o, y, a[1] + tz * (24.6 + u) + nz * o];
  const disc = (r, o, col) => shape(G, Array.from({ length: 28 }, (_, i) => at(r * Math.cos(i * Math.PI / 14), 12.9 + r * Math.sin(i * Math.PI / 14), o)), col, nx, 0, nz), hand = (ang, r0, r1, w, o) => { const c = Math.sin(ang), d = Math.cos(ang); polyA(G, [[r0, -w], [r1, -w], [r1, w], [r0, w]].map(([r, v]) => at(r * c + v * d, 12.9 + r * d - v * c, o)), BLACK, nx, 0, nz); };
  disc(0.86, CLOCK, hb('#4a2f26')); disc(0.74, CLOCK + 0.02, hb('#f0eee6')); for (let i = 0; i < 12; i++) hand(i * Math.PI / 6, 0.56, 0.68, i % 3 ? 0.018 : 0.035, CLOCK + 0.035); hand(5.27, 0, 0.36, 0.035, CLOCK + 0.045); hand(0.84, 0, 0.56, 0.022, CLOCK + 0.05);
}
const CLOCK = 0.07;   // how far its dial stands before the wall of the house, whose gable is flush with it
/* The runway of a crane: of concrete, each column two posts with rungs between them and a broad beam on top, or of riveted steel with braces
   from every post to the next; along the beam a thin rail */
function gantry(G, { concrete, top, legs }) {
  const col = hb(concrete ? '#a39e93' : '#6b4035'), dark = hb(concrete ? '#8b857a' : '#573228'), Q = legs.map(q => V.at(...q)), at = (i, y, e = 0) => { const a = Q[Math.min(i, Q.length - 2)], b = Q[Math.min(i, Q.length - 2) + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [Q[i][0] + (b[0] - a[0]) / L * e, y, Q[i][1] + (b[1] - a[1]) / L * e]; };
  G.stuff = concrete ? STUFF.stone : STUFF.paint;
  Q.forEach((_, i) => {
    if (concrete) { for (const e of [-0.62, 0.62]) lmBar(G, at(i, -0.3, e), at(i, top, e), 0.42, e > 0 ? col : sh(col, 0.95)); for (let y = 1.6; y < top - 0.5; y += 1.55) lmBar(G, at(i, y, -0.5), at(i, y, 0.5), 0.34, dark); }
    else { lmBar(G, at(i, -0.3), at(i, top), 0.55, col); lmBar(G, at(i, 0, 0), at(i, 0.25, 0), 0.95, dark); }
    if (!i) return; const A = (y, e = 0) => at(i - 1, y, e), B = (y, e = 0) => at(i, y, e), m = y => A(y).map((v, k) => (v + B(y)[k]) / 2);
    if (!concrete) for (const P of [A, B]) lmBar(G, P(1.2), m(top - 0.5), 0.26, dark);
    for (const y of concrete ? [top + 0.05, top + 0.45] : [top + 0.05, top + 0.4]) lmBar(G, A(y, i > 1 ? 0 : -0.9), B(y, i < Q.length - 1 ? 0 : 0.9), 0.5, y > top + 0.3 ? col : dark);
    lmBar(G, A(top + 1.55), B(top + 1.55), 0.05, dark); const L = Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); for (let u = 1; u < L; u += 2) lmBar(G, at(i - 1, top + 0.6, u), at(i - 1, top + 1.55, u), 0.05, dark);
  }); G.stuff = STUFF.stone;
}
function works(G, box) {
  for (const [a, b, c, e, y0, y1, col] of HULKS) { G.stuff = STUFF.stone; box((a + b) / 2, (c + e) / 2, (b - a) / 2, (e - c) / 2, y0, y1, hb(col)); }
  for (const q of GANTRIES) gantry(G, q);
  for (const [a, b, y, c] of BRIDGES) { const A = V.at(...a), B = V.at(...b), col = hb(c); G.stuff = STUFF.paint; for (const o of [0, 0.55]) lmBar(G, [A[0], y + o, A[1]], [B[0], y + o, B[1]], 0.75, o ? col : sh(col, 0.85)); } G.stuff = STUFF.stone;
}
function lmVarsavasIela(K) {
  const G = K.plain, { box, sign, cabinet, bin, flagpole } = streetThings(G, V);
  for (const q of SIGNS) sign(...q); for (const q of CABINETS) cabinet(...q); for (const q of BINS) bin(...q);
  for (const [s, d, side] of BENCHES) { const [x, z] = V.at(s, d), [, , ux, uz] = V.mid(s); bench(x, z, Math.atan2(-uz * side, -ux * side), { length: 1.9, floor: walkH(x, z), wood: '#3c2f2a' }); }
  for (const [s, d, c, bell] of CONTAINERS) {
    const col = hb(c), [x, z] = V.at(s, d);
    if (bell) { lmLathe(G, x, z, 0, [[0.72, 0], [0.74, 0.12], [0.68, 0.18], [0.66, 0.9], [0.52, 1.3], [0.28, 1.52], [0, 1.58]], 16, col); continue; }
    box(s, d, 0.64, 0.5, 0.14, 1.12, col); box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); box(s, d, 0.5, 0.4, 0, 0.14, BLACK);
  }
  for (const [s, d, c] of FLAGS) { flagpole(s, d); flag(G, s, d, c); }
  tower(G); clock(G); works(G, box);
  const { patch, done } = streetPatches(); for (const [s0, s1, d0, d1, e0, e1] of ISLANDS) patch(V.at, s0, s1, d0, d1, STONE, LAY.FIELD, WH, undefined, false, e0, e1); done();
  solidThings(vaSolids());
}

export { lmVarsavasIela };
