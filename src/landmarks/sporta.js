import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';
import { walkH, walkSlab } from '../world/walkgrid.js';
import { bench } from './bench.js';
import { hedge, shrub } from './hedges.js';
import { lmBoxW, lmWF } from './helpers.js';
import { solidThings, streetThings } from './street-things.js';
import { A, BENCHES, BINS, BOARD, CABINETS, CHEEK, CHEEK_H, CONTAINERS, PLANTER, SHRUBS, SIGNS, STAIRS, TREAD, cheeks, spSolids } from './sporta-street.mjs';

/* ---------- Sporta iela ----------
   Its houses are described in src/landmarks/sporta-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/sporta-street.mjs; its fence, railings and hedge are data
   (tools/school-hand.js). Here is what stands on it: the two flights of steps up to the terrace of the hostel with their walls, the bed at
   the edge of the terrace, the signs, the bins and the containers, the cabinets, the benches, the stand of notices. */
const CONC = hb('#9b9a96'), CAP = hb('#aeaca6'), RISER = hb('#83817c'), RED = hb('#a8332c'), LEAF = hb('#e3e1da'), DARK = hb('#3a3d3f');
/* A flight of steps between two walls. The ground rises under it from the foot to the head; every tread is level, at its own height, and lies
   over it (heights here are over the ground: that of a place is taken off). The body walks on the treads (walkSlab) */
function flight(G, { a, b, hw, groups }, walls) {
  const P = A.at(...a), Q = A.at(...b), L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), ux = (Q[0] - P[0]) / L, uz = (Q[1] - P[1]) / L, at = (u, v) => [P[0] + ux * u - uz * v, P[1] + uz * u + ux * v];
  const y0 = terrainH(...P), y1 = terrainH(...Q) + 0.03, n = groups.reduce((k, g) => k + g[1], 0), rise = (y1 - y0) / n;
  const p = (u, v, y) => { const [x, z] = at(u, v); return [x, y - terrainH(x, z), z]; };
  const treads = []; groups.forEach(([from, m], j) => { for (let i = 0; i < m; i++) treads.push([from + i * TREAD, i + 1 < m ? from + (i + 1) * TREAD : j + 1 < groups.length ? groups[j + 1][0] : L]); });
  treads.forEach(([u0, u1], k) => {
    const y = y0 + rise * (k + 1), N = Math.max(1, Math.round((u1 - u0) / 0.5)), col = sh(CONC, k % 2 ? 1.03 : 0.98);
    polyA(G, [p(u0, -hw, y - rise - 0.03), p(u0, hw, y - rise - 0.03), p(u0, hw, y), p(u0, -hw, y)], RISER, -ux, 0, -uz);
    for (let i = 0; i < N; i++) { const c = u0 + (u1 - u0) * i / N, e = u0 + (u1 - u0) * (i + 1) / N; for (const [v0, v1] of [[-hw, 0], [0, hw]]) polyA(G, [p(c, v0, y), p(c, v1, y), p(e, v1, y), p(e, v0, y)], i ? CAP : col, 0, 1, 0); }
    walkSlab([at(u0, -hw), at(u0, hw), at(u1, hw), at(u1, -hw)].flat(), (x, z) => Math.max(0, y - terrainH(x, z)));
  });
  // the walls beside it, their tops along the slope, ribbed on the face to the steps
  const top = u => y0 + (y1 - y0) * Math.max(0, Math.min(1, u / L)) + CHEEK_H;
  for (const [ax, az, bx, bz] of walls) {
    const l = Math.hypot(bx - ax, bz - az), M = Math.ceil(l / 0.7), q = (t, o, y) => { const x = ax + (bx - ax) * t - uz * o, z = az + (bz - az) * t + ux * o; return [x, y - terrainH(x, z), z]; }, U = t => -0.35 + l * t;
    for (let i = 0; i < M; i++) {
      const t0 = i / M, t1 = (i + 1) / M, h0 = top(U(t0)), h1 = top(U(t1));
      for (const g of [-1, 1]) {
        polyA(G, [q(t0, g * CHEEK, h0 - CHEEK_H - 0.9), q(t1, g * CHEEK, h1 - CHEEK_H - 0.9), q(t1, g * CHEEK, h1), q(t0, g * CHEEK, h0)], i % 2 ? CONC : sh(CONC, 0.94), -uz * g, 0, ux * g);
        for (const w of [0.2, 0.5, 0.8]) { const m = t0 + (t1 - t0) * w, e = 0.06 / l, h = h0 + (h1 - h0) * w; polyA(G, [q(m - e, g * (CHEEK + 0.03), h - CHEEK_H - 0.4), q(m + e, g * (CHEEK + 0.03), h - CHEEK_H - 0.4), q(m + e, g * (CHEEK + 0.03), h - 0.1), q(m - e, g * (CHEEK + 0.03), h - 0.1)], CAP, -uz * g, 0, ux * g); }
      }
      polyA(G, [q(t0, -CHEEK - 0.04, h0), q(t1, -CHEEK - 0.04, h1), q(t1, CHEEK + 0.04, h1), q(t0, CHEEK + 0.04, h0)], CAP, 0, 1, 0);
    }
    for (const [t, g] of [[0, -1], [1, 1]]) { const h = top(U(t)); polyA(G, [q(t, -CHEEK, h - CHEEK_H - 0.9), q(t, CHEEK, h - CHEEK_H - 0.9), q(t, CHEEK, h), q(t, -CHEEK, h)], CONC, ux * g, 0, uz * g); }
  }
}
// the gable of Stadiona iela 2 (its west end) with a board of an advertisement
function gable(G) { const F = lmWF([-1330.8, 720.5], [-1326.4, 710.5]); lmBoxW(G, F, 2.4, 8.6, 5.6, 9.4, -0.16, 0, hb('#2f6fb6')); lmBoxW(G, F, 2.6, 8.4, 5.8, 9.2, -0.19, -0.16, hb('#4a8fd0')); lmBoxW(G, F, 3.1, 7.2, 7.9, 8.6, -0.2, -0.19, LEAF); lmBoxW(G, F, 3.1, 6.3, 6.5, 7, -0.2, -0.19, LEAF); }
function lmSporta(K) {
  const G = K.plain, T = streetThings(G, A), W = cheeks();
  for (const q of SIGNS) T.sign(...q);
  for (const q of CABINETS) T.cabinet(...q);
  for (const q of BINS) T.bin(...q);
  for (const [s, d, c] of CONTAINERS) { const col = hb(c); T.box(s, d, 0.64, 0.5, 0.14, 1.12, col); T.box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); T.box(s, d, 0.5, 0.4, 0, 0.14, DARK); }
  for (const [s, d, look] of BENCHES) { const [x, z] = A.at(s, d), [, , ux, uz] = A.mid(s), t = look * Math.PI / 180, vx = ux * Math.cos(t) - uz * Math.sin(t), vz = uz * Math.cos(t) + ux * Math.sin(t); bench(x, z, Math.atan2(vx, -vz), { length: 1.9, floor: walkH(x, z), wood: '#3f7a4c' }); }
  for (const [s, d, w, h] of SHRUBS) { const [x, z] = A.at(s, d); shrub(x, z, w, h); }
  // the stand of notices
  { const [s, d, a] = BOARD; for (const g of [-1, 1]) T.box(s + g * (a - 0.05), d, 0.05, 0.05, 0, 2.1, RED); T.box(s, d, a - 0.1, 0.03, 0.75, 1.95, LEAF); for (const y of [0.7, 1.95]) T.box(s, d, a, 0.06, y, y + 0.09, RED); }
  STAIRS.forEach((f, i) => flight(G, f, W.slice(2 * i, 2 * i + 2)));
  { const { from, to, d, half, h, green } = PLANTER, m = 8; for (let i = 0; i < m; i++) { const w = (to - from) / m; T.box(from + (i + 0.5) * w, d, w / 2, half, -0.5, h, i % 2 ? CONC : sh(CONC, 0.97)); } hedge([...A.at(green[0], green[2]), ...A.at(green[1], green[2])], 1.5, 0.6, { kind: 'free' }); }
  gable(G); solidThings(spSolids());
}

export { lmSporta };
