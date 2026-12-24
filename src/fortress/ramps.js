import { MUSEUM_RAMP, SOUTH, YARD_WALL, rampFloors, rampWalls, stepY } from './ramps.mjs';
import { fortArchRing, fortP, fortReveal, fortTBox, fortTile, fortWallPlane } from './parts.js';
import { FTT } from './textures.js';
import { groundH } from './ground-height.js';
import { standing } from './stand.js';
import { lmBar, lmBoxL } from '../landmarks/helpers.js';
import { lmW } from '../landmarks/frame.mjs';
import { LMWS } from '../landmarks/tiles.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { polyA } from '../core/geometry.js';
import { hash, hb, sh } from '../core/util.js';

/* ---------- the ramps of the arsenals (ramps.mjs) and the south wall of the museum's yard ----------
   The steps are the same for all the ramps; the walls of the two at the artillery arsenal are drawn by rothko.js, the
   gallery by gallery.js. The third runs along the south wall of the yard: brown brick to the yard, whitewashed brick with
   blind arches to the lane outside, under a capping of zinc; the wall goes on past two gates of steel mesh to the
   wing on Imperatora iela. From street photographs (Mapillary, 2024, only looked at). */
const GRAN = hb('#9c958b'), TIN = hb('#aab0b2'), STEEL = hb('#2b2d2f'), BRICK = [206, 176, 164], PALE = [222, 205, 186], S3 = LMWS[3], S1 = LMWS[1];

// the steps of granite between the parapets, a pale edge to each; the lowest three meet a lower ground
function rampSteps(K, r) {
  const P = (u, v, y) => fortP(r.f, u, v, y), s = Math.sign(r.head - r.foot), n = [-s * r.f[2], 0, -s * r.f[3]], a = r.v0 + r.half, b = r.v1 - r.half, at = k => r.foot + (r.head - r.foot) * k / r.n;
  for (let k = -3; k < r.n; k++) {
    const u0 = at(k), u1 = at(k + 1), y = stepY(r, k), y0 = stepY(r, k - 1), c = sh(GRAN, 0.93 + 0.14 * hash(k * 2.3 + r.foot)), rise = (y1, y2, col) => polyA(K.cap, [P(u0, a, y1), P(u0, b, y1), P(u0, b, y2), P(u0, a, y2)], col, ...n);
    polyA(K.cap, [P(u0, a, y), P(u1, a, y), P(u1, b, y), P(u0, b, y)], c, 0, 1, 0); rise(y0 - (k < -2 ? 0.5 : 0), y - 0.035, sh(c, 0.74)); rise(y - 0.035, y, sh(c, 1.06));
  }
}
// what bears the body on a ramp and what stops it; base: the floor its heights are over
function rampBody(r, base) {
  for (const [ring, y, y0] of rampFloors(r)) topSet(ring, base + y, y0 === undefined ? undefined : base + y0);
  for (const [ax, az, bx, bz, h, half, , foot] of rampWalls(r)) wallSegment(ax, az, bx, bz, half, base + h, foot ? base + foot : undefined);
}

function southYard(K) {
  const r = MUSEUM_RAMP, f = SOUTH, { h: H, w: W, gates: [GA, GB], end } = YARD_WALL, V = r.v1 + r.half, V2 = r.deck[1][3], U = r.deck[1][1], UP = r.up, TOP = UP + 0.9;
  const base = groundH(...lmW(f, r.foot, 2.7)) + 0.02, P = (u, v, y) => fortP(f, u, v, y), N = [f[0], f[1], -f[3], f[2]], O = [f[0], f[1], f[3], -f[2]];   // N, O: frames of a wall that faces the yard (its v is −u) and the lane (its v is u)
  const share = u => Math.max(0, Math.min(1, (r.foot - u) / (r.foot - r.head))), steps = u => UP * share(u), inner = u => steps(u) + 0.45 * (1 + share(u)), outer = u => Math.max(inner(u), H);
  const cuts = (a, b) => [a, ...[r.head, 10.4, 12.8, 15.2, 17.5, 19.72, 22, 24, r.foot].filter(u => u > a + 0.01 && u < b - 0.01), b];
  // a face along the wall between two profiles, n: the way it looks along v
  const face = (G, v, n, a, b, lo, hi, col, S) => { const C = cuts(a, b); for (let i = 0; i + 1 < C.length; i++) { const [p, q] = [C[i], C[i + 1]]; G.q(P(p, v, lo(p)), P(q, v, lo(q)), P(q, v, hi(q)), P(p, v, hi(p)), [-f[3] * n, 0, f[2] * n], [p / S, lo(p) / S, q / S, lo(q) / S, q / S, hi(q) / S, p / S, hi(p) / S], col); } };
  // the zinc capping, in sheets of a metre, with a drip to either side
  const cap = (a, b, v0, v1, top) => { for (let k = 0, n = Math.ceil((b - a) / 1.05); k < n; k++) {
    const p = a + (b - a) * k / n, q = a + (b - a) * (k + 1) / n, y0 = top(p) + 0.05, y1 = top(q) + 0.05, c = sh(TIN, 0.95 + 0.1 * (k & 1)), A = v0 - 0.07, B = v1 + 0.07, m = (v0 + v1) / 2;
    polyA(K.cap, [P(p, A, y0), P(q, A, y1), P(q, m, y1 + 0.07), P(p, m, y0 + 0.07)], c, f[3] * 0.25, 0.97, -f[2] * 0.25); polyA(K.cap, [P(p, m, y0 + 0.07), P(q, m, y1 + 0.07), P(q, B, y1), P(p, B, y0)], c, -f[3] * 0.25, 0.97, f[2] * 0.25);
    for (const [v, s] of [[A, -1], [B, 1]]) polyA(K.cap, [P(p, v, y0 - 0.1), P(q, v, y1 - 0.1), P(q, v, y1), P(p, v, y0)], sh(c, 0.85), -f[3] * s, 0, f[2] * s);
  } };
  const low = () => -0.4, flat = y => () => y;
  standing(base, () => {
    rampSteps(K, r);
    // the ramp: its face to the yard with the door, the annex beyond it with a window and a downpipe in the corner
    const door = { vc: -7, w: 0.62, ys: 1.95, ya: 2.5, sh: 'round', yb: 0.02 }, win = { vc: 8.1, w: 0.75, ys: 2.1, ya: 2.7, sh: 'round', yb: 0.85 }, win2 = { ...win, vc: -2.9 };
    fortWallPlane(K.brk, N, V, 1, -r.head, -U, -0.4, TOP, [door], S3, BRICK); face(K.brk, V, 1, r.head, r.foot, low, inner, BRICK, S3);
    fortWallPlane(K.brk, f, U, 1, V, V2, -0.4, TOP, [win], S3, BRICK); fortWallPlane(K.brk, N, V2, 1, -U, 0, -0.4, TOP, [win2], S3, BRICK);
    for (const [g, up, h, t] of [[N, V, door, FTT.adoor], [f, U, win, FTT.awin], [N, V2, win2, FTT.awin]]) {
      fortReveal(K.brk, g, up, 1, h, 0.28, S3, sh(BRICK, 0.8)); fortTBox(K.brk, g, up - 0.3, up - 0.27, h.vc - h.w, h.vc + h.w, h.yb, h.ya, S3, sh(PALE, 0.8), 'e');
      fortTile(K.det, g, up - 0.25, 1, h.vc - h.w * 0.8, h.vc + h.w * 0.8, h.yb, h.ys, t); fortArchRing(K.brk, g, up + 0.03, up, 1, h, { vc: h.vc, w: h.w + 0.24, ys: h.ys, ya: h.ya + 0.24, sh: 'round' }, S3, sh(BRICK, 0.86), 12);
    }
    lmBar(K.cap, P(U + 0.1, V + 0.1, 5.7), P(U + 0.1, V + 0.1, 0.25), 0.11, hb('#8f979a')); fortTBox(K.brk, f, r.foot, r.foot + 0.4, r.v1 - 0.32, V + 0.06, -0.4, 0.6, S3, BRICK);
    // from within: the parapets, the terrace over the annex, the wall behind the steps
    const under = u => steps(u) - 0.3; face(K.brk, r.v1 - r.half, -1, U - W, r.foot, under, inner, BRICK, S3); face(K.brk, W, 1, 0, r.foot, under, outer, BRICK, S3);
    fortTBox(K.brk, f, U - W, U, r.v1 + r.half, V2, UP - 0.1, TOP, S3, BRICK, 'w'); fortTBox(K.brk, f, 0, U - W, V2 - W, V2, UP - 0.1, TOP, S3, BRICK, 'n');
    for (const [a, b, c, d] of [[0, U - W, W, V2 - W], [U - W, r.head, W, r.v1 - r.half]]) polyA(K.cap, [P(a, c, UP), P(b, c, UP), P(b, d, UP), P(a, d, UP)], hb('#7f7a72'), 0, 1, 0);
    cap(U - W, r.foot, r.v1 - r.half, V, inner); cap(0, U, V2 - W, V2, flat(TOP)); lmBoxL(K.cap, f, U - W - 0.07, U + 0.07, V - 0.07, V2 + 0.07, TOP - 0.05, TOP + 0.09, TIN);
    /* the lane outside: whitewashed brick from the corner of the wing to the first gate, a string course where the annex
       ends, blind arches; then the wall alone, between the gates and past them */
    const arch = (vc, w, ys, ya) => fortArchRing(K.ren, O, 0.05, 0, 1, { vc, w, ys, ya, sh: 'round' }, { vc, w: w + 0.17, ys, ya: ya + 0.17, sh: 'round' }, S1, sh(PALE, 0.93), 14);
    const strip = (a, b, y0, y1) => fortTBox(K.ren, O, 0, 0.05, a, b, y0, y1, S1, sh(PALE, 0.96), 'enst');
    face(K.ren, 0, -1, 0, GA[0], low, outer, PALE, S1); strip(0, 14.6, 2.95, 3.1); for (const u of [3.3, 8.8, 14.3]) { arch(u, 1.75, 0.95, 2.6); strip(u + 2.6, u + 2.9, -0.4, 2.95); }
    cap(0, GA[0], 0, W, outer); face(K.brk, W, 1, r.foot, GA[0], low, flat(H), BRICK, S3);
    for (const [a, b] of [[GA[1], GB[0]], [GB[1], end]]) { face(K.ren, 0, -1, a, b, low, flat(H), PALE, S1); face(K.brk, W, 1, a, b, low, flat(H), BRICK, S3); cap(a, b, 0, W, flat(H)); }
    for (const [a, b] of [[20, GA[0]], [GA[1], GB[0]], [GB[1], end]]) for (let k = 0, n = Math.round((b - a) / 4.2); k < n; k++) { const m = a + (b - a) * (k + 0.5) / n, half = (b - a) / n / 2; arch(m, 1.25, 0.75, 1.85); if (k) strip(m - half - 0.16, m - half + 0.16, -0.4, H - 0.1); }
    // the piers of the gates under pyramids of zinc; their leaves of steel mesh stand open
    for (const [a, b] of [GA, GB]) for (const [u, s] of [[a, -1], [b, 1]]) {
      const c = u + s * 0.4, y = H + 0.28, L = (b - a) / 2 - 0.05, v0 = W + 0.02, g = u - s * 0.07; fortTBox(K.brk, f, c - 0.4, c + 0.4, -0.13, W + 0.13, -0.4, y, S3, BRICK);
      const Q = [[c - 0.48, -0.21], [c + 0.48, -0.21], [c + 0.48, W + 0.21], [c - 0.48, W + 0.21]]; for (let i = 0; i < 4; i++) { const A = Q[i], B = Q[(i + 1) % 4], mu = (A[0] + B[0]) / 2 - c, mv = (A[1] + B[1]) / 2 - W / 2, l = Math.hypot(mu, mv); polyA(K.cap, [P(...A, y), P(...B, y), P(c, W / 2, y + 0.3)], TIN, (mu * f[2] - mv * f[3]) / l * 0.5, 0.86, (mu * f[3] + mv * f[2]) / l * 0.5); }
      const bar = (va, ya, vb, yb, w) => lmBar(K.cap, P(g, v0 + va, ya), P(g, v0 + vb, yb), w, STEEL); for (const v of [0, L / 2, L]) bar(v, 0.08, v, 2.5, v === L / 2 ? 0.05 : 0.09); for (const t of [0.1, 0.9, 1.7, 2.47]) bar(0, t, L, t, 0.06);
      for (let t = 0.24 - 2.4; t < L; t += 0.24) { const a0 = Math.max(0, t), a1 = Math.min(L, t + 2.4); if (a1 - a0 > 0.05) { bar(a0, 0.1 + a0 - t, a1, 0.1 + a1 - t, 0.012); bar(a0, 2.5 - (a0 - t), a1, 2.5 - (a1 - t), 0.012); } }
    }
  }, false);
  rampBody(r, base);
}

export { rampBody, rampSteps, southYard };
