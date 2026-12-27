import { STATE } from '../core/state.js';
import { hb, sh } from '../core/util.js';
import { LMWHITE, lmW } from '../landmarks/core.js';
import { LMT } from '../landmarks/tiles.js';
import { addLight } from '../world/lamp-light.js';
import { levelled } from '../world/terrain.js';
import { AR, AX, BACK, BELL, COLONNADE, COL_Y, CU, CW, DEEP, DOME_R, DRUM_R, END, F, FL, FRONT, HALF, OUTER, P0, PIERS, PORCH, PV, QUAD, SAC, SIDE, SU, TERRACE, W, WALL, YARD, arcAt, edges, lerp, ridge, treads, wins } from './plan.mjs';
import { peteraBeside } from './house.js';
import { Ink, TAU, headPts, moulding, panel, place, reveal, roundWall, sheet, trim, wall } from './shapes.js';

/* ---------- the church of St Peter in Chains from outside ----------
   Drawn with the pen of its rooms (shapes.js) in the frame of its plan (plan.mjs), heights absolute, by the photographs of
   lsm.lv (2017) and Mapillary and the laser scan of LGIA: a white hall under a ribbed dome of grey metal with an ochre
   lantern; the portico of four square piers under a pediment with a gilt cross in a wreath, behind it a porch as wide as the
   church; five tall round-headed windows to a side; the quarter-circle colonnades to the two houses by the gate, as those before
   St Peter's in Rome; the bell tower beside the eastern one. The windows and doors are those of the plan: their glass near
   the eye stands in inside.js, here is its picture from afar (K.far). */
const WHITE = hb('#eeebe3'), TRIM = hb('#f7f5ef'), FOOT = hb('#cfcac0'), ROOF = hb('#747270'), LEAD = hb('#7f7d78'), SPIRE = hb('#5a5b5c'), OCHRE = hb('#e3c98f'), DARK = hb('#3b3d40'), GILT = hb('#c39a45'), SLAB = hb('#918c82'), RED = hb('#8c3d28'), CEIL = hb('#e4e1d8'), GLASS = hb('#2c3338'), IRON = hb('#26282a');
const SD = [-1, 1], EAVE = 10.86;
const PROF = { main: [[0, 10.05], [0.06, 10.05], [0.06, 10.22], [0.1, 10.4], [0.26, 10.55], [0.4, 10.62], [0.4, 10.78], [0.46, EAVE], [0, EAVE + 0.02]], beam: [[0, PORCH], [0.05, PORCH], [0.05, PORCH + 0.3], [0.1, PORCH + 0.36], [0, PORCH + 0.4]], foot: [[0.12, 1.2], [0.12, FL + 0.12], [0.04, FL + 0.22], [0, FL + 0.22]] };
const PROFILE_BEAM = [[0.36, COL_Y[1]], [0.36, 8.34], [0.5, 8.5], [0.5, 8.7], [-0.5, COL_Y[2]], [-0.5, 8.5], [-0.36, 8.34], [-0.36, COL_Y[1]], [0.36, COL_Y[1]]];

/* the picture of the glass in an opening from afar: a tile of the atlas laid over it, nx × ny times */
function far(K, o, { at, n }, d, name, ny = 1, lit = 1, det = K.far) {
  const t = LMT[name], h = o.w / 2, ys = o.y1 - (o.arch || 0), N = [n[0] * F[2] - n[1] * F[3], 0, n[0] * F[3] + n[1] * F[2]], H = (o.y1 - o.y0) / ny, X = (s, y) => { const [u, v, z] = at(s, d, y), [x, w] = lmW(F, u, v); return [x, z, w]; };
  const q = (s0, s1, a0, a1, b0, b1) => { const j = Math.min(ny - 1, Math.floor(((a0 + b0) / 2 - o.y0) / H + 1e-6)), U = s => t.u1 - (t.u1 - t.u0) * (s + h) / o.w, V = y => t.v0 + (t.v1 - t.v0) * Math.max(0, Math.min(1, (y - o.y0) / H - j)); det.q(X(s0, a0), X(s1, a1), X(s1, b1), X(s0, b0), N, [U(s0), V(a0), U(s1), V(a1), U(s1), V(b1), U(s0), V(b0)], LMWHITE, lit); };
  for (let j = 0; j < ny; j++) { const a = o.y0 + H * j, b = Math.min(ys, a + H); if (b > a + 0.01) q(-h, h, a, a, b, b); }
  if (o.arch) { const P = headPts(o); for (let i = 0; i + 1 < P.length; i++) q(P[i][0], P[i + 1][0], ys, ys, P[i][1], P[i + 1][1]); }
}
const along = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const arc = (r, a0, a1, n, cu, cv = 0) => along(a0, a1, n).map(a => [cu + r * Math.cos(a), cv + r * Math.sin(a)]);
const A0 = Math.asin(CW / AR), CHANCEL = [[BACK, -CW], [SU, -CW], ...arc(AR, -A0, A0, 20, AX).slice(1, -1), [SU, CW], [BACK, CW]];
const ROUND = [[[0, -PV], [0, -W], [BACK, -W], [BACK, -CW]], [[BACK, CW], [BACK, W], [0, W], [0, PV]]];   // the main cornice, on either side

/* ---- the walls ---- */
function body(P, K) {
  const onArc = ([u, v]) => Math.abs(Math.hypot(u - AX, v) - AR) < 0.02 && u > SU - 0.05;
  for (const [p, q, n] of edges(OUTER)) {
    if (onArc(p) && onArc(q) || p[0] <= 0 && q[0] <= 0 && Math.max(Math.abs(p[1]), Math.abs(q[1])) <= PV) continue;
    wall(P, p, q, [-n[0], -n[1]], YARD - 0.9, p[0] >= BACK && q[0] >= BACK && Math.max(p[0], q[0]) > BACK ? 7.12 : 11, WHITE);
  }
  for (const s of SD) {
    // the end wall over the sacristy with its attic, the sides of the chancel over it, the lean-to roof of the sacristy with its gable
    P.box(28.4, BACK, Math.min(5 * s, W * s), Math.max(5 * s, W * s), 10.9, 13.12, WHITE, 'y-'); P.box(28.28, BACK + 0.12, Math.min(4.9 * s, (W + 0.12) * s), Math.max(4.9 * s, (W + 0.12) * s), 13.12, 13.32, TRIM);
    P.face([[BACK, CW * s, 6.9], [BACK, W * s, 6.9], [BACK, W * s, 11], [BACK, CW * s, 11]], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WHITE); P.face([[BACK, CW * s, 7], [SU, CW * s, 7], [SU, CW * s, 11], [BACK, CW * s, 11]], [0, s, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WHITE);
    for (const v of [7.6 + 1.5, 11.2]) { const o = { w: 1.5, y0: 11.5, y1: 12.25, arch: 0.75 }, X = { n: [1, 0], side: [0, 1], at: (z, d, h) => [BACK - d, v * s + z, h] }; trim(P, o, X, 0.12, 0.06, TRIM); if (v < 10) far(K, o, X, -0.015, 'pkWin', 1, 0, K.det); }
    { const o = { w: 1.3, y0: 8.55, y1: 10.1, arch: 0.65 }, X = { n: [0, s], side: [-s, 0], at: (z, d, h) => [31.2 - s * z, (CW - d) * s, h] }; trim(P, o, X, 0.13, 0.06, TRIM); far(K, o, X, -0.015, 'pkWin', 1, 1, K.det); }
    const y = v => 8.34 - 0.2 * (v - CW), o = SAC + 0.28; P.face([[BACK, CW * s, y(CW)], [SU + 0.3, CW * s, y(CW)], [SU + 0.3, o * s, y(o)], [BACK, o * s, y(o)]], [0, 0.2 * s, 0.98], [[0, 0], [1, 0], [1, 1], [0, 1]], ROOF);
    P.face([[SU, CW * s, 7.1], [SU, SAC * s, 7.1], [SU, SAC * s, 7.16], [SU, CW * s, 8.3]], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WHITE); moulding(P, s < 0 ? [[BACK, -SAC], [SU, -SAC], [SU, -CW]] : [[SU, CW], [SU, SAC], [BACK, SAC]], [[0, 6.72], [0.06, 6.78], [0.22, 6.95], [0.28, 7.08], [0, 7.14]], TRIM);
    moulding(P, s < 0 ? [[5, -W], [BACK, -W], [BACK, -SAC], [SU, -SAC], [SU, -CW]] : [[SU, CW], [SU, SAC], [BACK, SAC], [BACK, W], [5, W]], PROF.foot, FOOT);
    // the pilasters between the windows, the teeth under the cornice, a string under the windows
    for (const [u, w] of [[5.55, 1.05], [10.55, 1.25], [15.05, 1.25], [19.55, 1.25], [24.05, 1.25], [28.55, 1.2]]) { const box = (e, d, y0, y1, k) => P.box(u - w / 2 - e, u + w / 2 + e, Math.min(W * s, (W + d) * s), Math.max(W * s, (W + d) * s), y0, y1, k, s > 0 ? 'v-' : 'v+'); box(0, 0.13, YARD - 0.6, 9.72, WHITE); box(0.05, 0.2, YARD - 0.6, FL + 0.34, FOOT); box(0.05, 0.19, 9.5, 9.6, TRIM); box(0.08, 0.24, 9.72, 10.05, TRIM); }
    for (let u = 0.4; u < BACK - 0.1; u += 0.42) P.box(u, u + 0.2, Math.min(W * s, (W + 0.2) * s), Math.max(W * s, (W + 0.2) * s), 10.24, 10.44, TRIM, s > 0 ? 'v-y+' : 'v+y+');
    for (const u of [7.05, 25.2]) { const v = (W + 0.24) * s; P.bar([u, v, YARD + 0.2], [u, v, 10.5], 0.13, hb('#b9b9b4'), 6); }
  }
  for (const line of ROUND) moulding(P, line, PROF.main, TRIM); moulding(P, CHANCEL, PROF.main.map(([o, y]) => [o, y + 0.02]), TRIM); moulding(P, CHANCEL.slice(1, -1), PROF.foot, FOOT);
  roundWall(P, { cu: AX, cv: 0, r: AR, a0: -A0, a1: A0, y0: YARD - 0.9, y1: 11, ops: wins.filter(w => w.look === 'apse').map(w => ({ ...w, a: Math.atan2(w.v, w.u - AX) })) }, WHITE);
  for (const a of [-1.13, -0.52, -0.17, 0.17, 0.52, 1.13]) { const c = Math.cos(a), q = Math.sin(a), at = (s, d, y) => [AX + (AR + d) * c - s * q, (AR + d) * q + s * c, y], h = 0.36, T = [[0, 0], [1, 0], [1, 1], [0, 1]]; P.face([at(-h, 0.12, 1.4), at(h, 0.12, 1.4), at(h, 0.12, 10.05), at(-h, 0.12, 10.05)], [c, q, 0], T, WHITE); for (const s of SD) P.face([at(s * h, 0.12, 1.4), at(s * h, -0.05, 1.4), at(s * h, -0.05, 10.05), at(s * h, 0.12, 10.05)], [-s * q, s * c, 0], T, WHITE); }
  for (const w of wins) {
    const X = place(w), blind = !w.room, thick = w.look === 'drum' ? 0.02 : 0; reveal(P, w, X, 0, DEEP, w.look === 'drum' ? WHITE : sh(WHITE, 0.95), TRIM);
    trim(P, w, X, w.look === 'sacristy' ? 0.1 : 0.16, 0.06 + thick, TRIM); if (w.look !== 'porch') { const h = w.w / 2 + 0.22, [a, b] = [X.at(-h, -0.16, 0), X.at(h, 0.02, 0)]; if (w.ax !== null) P.box(Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), w.y0 - 0.14, w.y0, TRIM); }
    far(K, w, X, DEEP - 0.01, 'pkWin', w.look === 'aisle' ? 3 : w.look === 'sacristy' || w.look === 'drum' ? 1 : 2, 1, blind ? K.det : K.far);
  }
}

/* ---- the roofs, the drum, the dome ---- */
function roofs(P) {
  const T = [[0, 0], [1, 0], [1, 1], [0, 1]], n = 48, E = W + 0.5, U = i => 0.7 + (BACK - 0.72) * i / n, cut = u => Math.sqrt(Math.max(0, 7.2 * 7.2 - (u - CU) ** 2));
  for (let i = 0; i < n; i++) for (const s of SD) { const a = U(i), b = U(i + 1), p = cut(a), q = cut(b), k = sh(ROOF, i % 2 ? 0.97 : 1.03); P.face([[a, p * s, ridge(p)], [b, q * s, ridge(q)], [b, E * s, ridge(E)], [a, E * s, ridge(E)]], [0, 0.256 * s, 0.967], T, k); P.bar([a, Math.max(p && p + 0.3, 0.1) * s, ridge(p && p + 0.3) + 0.02], [a, E * s, ridge(E) + 0.02], 0.04, sh(ROOF, 0.9), 4); }
  const top = r => [lerp(SIDE, r * CW / AR), lerp(END, r)], R = [0, 1.6, 2.8, 3.8, 4.8, 5.8, 6.8, 7.6, 8.45];
  for (const s of SD) sheet(P, 2, 8, (i, j) => { const r = 8.05 * j, u = BACK - 0.05 + (AX - BACK + 0.05) * i; return [[u, r * s, lerp(SIDE, r) - Math.max(0, r - CW) * 0.3], [0, 0.3 * s, 0.95]]; }, ROOF);
  sheet(P, 24, 8, (i, j) => { const a = (i - 0.5) * Math.PI, r = R[Math.round(j * 8)], [p, q] = top(Math.min(r, AR)), k = Math.cos(a) ** 2, x = 0.12 + 0.05 * r; return [[AX + r * Math.cos(a), r * Math.sin(a), p * (1 - k) + q * k - Math.max(0, r - AR) * 0.3], [x * Math.cos(a), x * Math.sin(a), Math.sqrt(1 - x * x)]]; }, (i) => sh(ROOF, i % 2 ? 0.96 : 1.03));
  // the half-round dormers of the apse, the flue, the vent on its ridge
  for (const a of [-0.7, 0.7]) { const c = Math.cos(a), q = Math.sin(a), at = (s, r, y) => [AX + r * c - s * q, r * q + s * c, y], H = headPts({ w: 1.3, y1: 12.75, arch: 0.65 }); for (let i = 0; i + 1 < H.length; i++) { const [m, e] = [H[i], H[i + 1]], x = (m[0] + e[0]) / 2 / 0.65; P.face([at(m[0], 6.5, m[1]), at(e[0], 6.5, e[1]), at(e[0], 5.6, e[1]), at(m[0], 5.6, m[1])], [-x * q, x * c, Math.sqrt(Math.max(0, 1 - x * x))], T, ROOF); P.face([at(m[0], 6.49, m[1]), at(e[0], 6.49, e[1]), at(e[0], 6.49, 11.6), at(m[0], 6.49, 11.6)], [c, q, 0], T, Math.abs(x) > 0.75 ? TRIM : GLASS); } }
  P.box(32.4, 33.5, 1, 2.2, 13.95, 15.35, hb('#55524e'), 'y-'); P.box(32.25, 33.65, 0.85, 2.35, 15.35, 15.5, ROOF);
  P.turn(30.6, -8.4, 7.4, [[0.17, 0], [0.17, 8.2], [0.24, 8.25], [0.24, 8.5], [0, 8.6]], 10, hb('#9a9b99'));
  // the drum: its foot, ten windows between flat piers, the cornice
  P.turn(CU, 0, 10.6, [[7.35, 0], [7.35, 3.42], [7.42, 3.5], [7.42, 3.62], [7.02, 3.78]], 48, TRIM);
  roundWall(P, { cu: CU, cv: 0, r: DRUM_R, a0: -Math.PI / 10, a1: TAU - Math.PI / 10, y0: 14.3, y1: 18.7, ops: wins.filter(w => w.look === 'drum').map((w, k) => ({ ...w, a: k * Math.PI / 5 })), step: 0.13 }, WHITE);
  for (let k = 0; k < 10; k++) { const a = (k + 0.5) * Math.PI / 5, c = Math.cos(a), q = Math.sin(a), at = (s, r, y) => [CU + r * c - s * q, r * q + s * c, y], h = 0.62; for (const [r, w, y0, y1] of [[7.1, h, 14.3, 18.3], [7.16, h + 0.06, 18.3, 18.55]]) { P.face([at(-w, r, y0), at(w, r, y0), at(w, r, y1), at(-w, r, y1)], [c, q, 0], T, TRIM); for (const s of SD) P.face([at(s * w, r, y0), at(s * w, 6.8, y0), at(s * w, 6.8, y1), at(s * w, r, y1)], [-s * q, s * c, 0], T, WHITE); } }
  P.turn(CU, 0, 0, [[7, 18.5], [7.14, 18.6], [7.14, 18.85], [7.3, 18.95], [7.52, 19.1], [7.6, 19.16], [7.6, 19.36], [7.02, 19.52]], 60, TRIM);
  const G = 20, D = DOME_R; for (let i = 0; i < G; i++) {
    const a0 = i * TAU / G, k = sh(LEAD, [1, 0.965, 1.02, 0.98][i % 4]); sheet(P, 3, D.length - 1, (x, y) => { const j = Math.round(y * (D.length - 1)), [r, h] = D[j], [r1, h1] = D[Math.min(D.length - 1, j + 1)], [r0, h0] = D[Math.max(0, j - 1)], l = Math.hypot(r1 - r0, h1 - h0) || 1, a = a0 + x * TAU / G; return [[CU + r * Math.cos(a), r * Math.sin(a), h], [(h1 - h0) / l * Math.cos(a), (h1 - h0) / l * Math.sin(a), (r0 - r1) / l]]; }, k);
    for (let j = 0; j + 1 < D.length; j++) P.bar([CU + (D[j][0] + 0.03) * Math.cos(a0), (D[j][0] + 0.03) * Math.sin(a0), D[j][1]], [CU + (D[j + 1][0] + 0.03) * Math.cos(a0), (D[j + 1][0] + 0.03) * Math.sin(a0), D[j + 1][1]], 0.12, sh(LEAD, 0.9), 4);
  }
  lantern(P);
}
function lantern(P) {
  P.turn(CU, 0, 0, [[2.42, 24.95], [2.2, 25.2], [2.1, 25.6], [2.35, 25.78], [2.62, 25.85], [2.62, 25.98], [0, 26]], 32, OCHRE); P.turn(CU, 0, 26, [[1.42, 0], [1.42, 0.5], [1.28, 0.55], [1.28, 3.1]], 24, OCHRE);
  const at = (a, r, y) => [CU + r * Math.cos(a), r * Math.sin(a), y];
  for (let i = 0; i < 24; i++) { const a = i * TAU / 24, b = (i + 1) * TAU / 24; P.bar(at(a, 2.52, 25.98), at(a, 2.52, 26.86), 0.035, IRON); for (const y of [26.45, 26.86]) P.bar(at(a, 2.52, y), at(b, 2.52, y), 0.035, IRON); }
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8, [u, v] = at(a + TAU / 16, 1.66, 0), c = Math.cos(a), q = Math.sin(a), H = headPts({ w: 0.62, y1: 28.6, arch: 0.31 }), g = (s, y) => [CU + 1.3 * c - s * q, 1.3 * q + s * c, y];
    P.turn(u, v, 26, [[0.26, 0], [0.26, 0.5], [0.2, 0.56], [0.17, 0.66], [0.15, 2.7], [0.2, 2.78], [0.25, 2.95], [0.25, 3.06]], 8, TRIM); P.face([g(-0.31, 26.75), g(0.31, 26.75), ...H.reverse().map(p => g(...p))], [c, q, 0], Array.from({ length: H.length + 2 }, () => [0, 0]), GLASS); trim(P, { w: 0.62, y0: 26.75, y1: 28.6, arch: 0.31 }, { at: (s, d, y) => [CU + (1.3 - d) * c - s * q, (1.3 - d) * q + s * c, y], side: [-q, c], n: [c, q] }, 0.08, 0.05, TRIM);
  }
  P.turn(CU, 0, 29.04, [[1.3, 0], [1.86, 0.02], [1.86, 0.18], [1.95, 0.26], [2.05, 0.34], [2.05, 0.46]], 24, OCHRE);
  P.turn(CU, 0, 29.5, [[2.08, 0], [1.9, 0.1], [1.62, 0.4], [1.5, 0.85], [1.5, 0.95], [1.62, 1.02], [1.62, 1.14]], 24, OCHRE); P.turn(CU, 0, 30.62, [[1.68, 0], [1.2, 0.16], [0.82, 0.42], [0.52, 0.85], [0.32, 1.35], [0.19, 1.85], [0.1, 2.4]], 24, SPIRE);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; P.turn(...at(a, 1.74, 29.62), [[0.17, 0], [0.2, 0.1], [0.12, 0.3], [0, 0.36]], 6, OCHRE); } P.turn(CU, 0, 32.95, [[0, 0], [0.14, 0.05], [0.21, 0.2], [0.14, 0.36], [0, 0.42]], 12, DARK); cross(P, CU, 0, 33.3, 1.5, DARK);
}
// a cross with trefoil ends, its face to the street
function cross(P, u, v, y, h, k, w = 0.07) { const m = y + h * 0.64, a = h * 0.3; P.bar([u, v, y], [u, v, y + h], w, k); P.bar([u, v - a, m], [u, v + a, m], w, k); for (const [q, z] of [[-a, m], [a, m], [0, y + h]]) P.turn(u, v + q, z - 0.09 * h, [[0, 0], [0.055 * h, 0.04 * h], [0.055 * h, 0.12 * h], [0, 0.18 * h]], 6, k); }

/* ---- the front: the portico, the porch behind it, the parapet with its statues ---- */
function front(P, K) {
  const T = [[0, 0], [1, 0], [1, 1], [0, 1]], pier = (u, v, h) => { P.box(u - h, u + h, v - h, v + h, FL + 0.3, PORCH - 0.3, WHITE, 'y+y-'); P.box(u - h - 0.07, u + h + 0.07, v - h - 0.07, v + h + 0.07, FL, FL + 0.3, FOOT, 'y-'); for (const [e, y0, y1] of [[0.05, PORCH - 0.62, PORCH - 0.54], [0.06, PORCH - 0.3, PORCH - 0.18], [0.13, PORCH - 0.18, PORCH]]) P.box(u - h - e, u + h + e, v - h - e, v + h + e, y0, y1, TRIM); };
  for (const p of PIERS) pier(...p);
  // the wall behind the porch, its floor and ceiling
  wall(P, [WALL, -W], [WALL, W], [1, 0], FL, PORCH, WHITE); for (const v of [-13.05, -7.35, -3.05, 3.05, 7.35, 13.05]) { P.box(WALL - 0.12, WALL, v - 0.42, v + 0.42, FL, PORCH - 0.3, WHITE, 'u+y-'); P.box(WALL - 0.2, WALL, v - 0.5, v + 0.5, PORCH - 0.3, PORCH, TRIM, 'u+'); }
  for (const [a, b, h] of [[P0, 0, PV], [0, WALL, W]]) { P.face([[a, -h, PORCH], [b, -h, PORCH], [b, h, PORCH], [a, h, PORCH]], [0, 0, -1], T, CEIL); P.face([[a, -h, FL], [b, -h, FL], [b, h, FL], [a, h, FL]], [0, 0, 1], T, SLAB); }
  P.box(P0, 0, -PV, PV, YARD - 0.6, FL, SLAB, 'u+y+y-'); for (const s of SD) { P.box(0, WALL, Math.min(PV * s, W * s), Math.max(PV * s, W * s), YARD - 0.6, FL, SLAB, 'u+y+y-'); P.box(-0.02, 5, Math.min((W - 0.5) * s, W * s), Math.max((W - 0.5) * s, W * s), PORCH, 10.2, WHITE); }
  for (const [u0, u1, v0, v1, y] of TERRACE) P.box(u0, u1, v0, v1, YARD - 0.6, y, SLAB, 'y-');
  // the joints between the slabs
  for (let u = P0 + 1.1; u < WALL - 0.3; u += 1.1) P.face([[u, u < 0 ? -PV : -W, FL + 0.004], [u + 0.02, u < 0 ? -PV : -W, FL + 0.004], [u + 0.02, u < 0 ? PV : W, FL + 0.004], [u, u < 0 ? PV : W, FL + 0.004]], [0, 0, 1], T, sh(SLAB, 0.72)); for (let u = -10.6; u < P0 - 0.2; u += 1.05) P.face([[u, -7, TERRACE[0][4] + 0.004], [u + 0.025, -7, TERRACE[0][4] + 0.004], [u + 0.025, 7, TERRACE[0][4] + 0.004], [u, 7, TERRACE[0][4] + 0.004]], [0, 0, 1], T, sh(SLAB, 0.7)); for (let v = -6; v < 6.9; v += 1.2) P.face([[-11.7, v, TERRACE[0][4] + 0.004], [P0, v, TERRACE[0][4] + 0.004], [P0, v + 0.025, TERRACE[0][4] + 0.004], [-11.7, v + 0.025, TERRACE[0][4] + 0.004]], [0, 0, 1], T, sh(SLAB, 0.7));
  // the doors: their leaves folded back against the wall, a fan of dark glass over each
  for (const [v, w, h] of FRONT) {
    const o = { ax: 'u', out: -1, c: v, lo: WALL, hi: 6.2, w, y0: FL, y1: FL + h }, X = place(o), fan = { ...o, y0: FL + h + 0.06, y1: FL + h + 0.06 + w / 2, arch: w / 2 }, lw = w / 2 - 0.02, ry = fan.y0; reveal(P, o, X, 0, 1.2, sh(WHITE, 0.92), null);
    trim(P, { ...o, y1: fan.y1, arch: w / 2 }, X, 0.2, 0.07, TRIM); const H = headPts(fan); P.face([X.at(-w / 2, -0.012, ry), X.at(w / 2, -0.012, ry), ...[...H].reverse().slice(1, -1).map(([s, y]) => X.at(s, -0.012, y))], [-1, 0, 0], Array.from({ length: H.length }, () => [0, 0]), GLASS);
    P.box(WALL - 0.06, WALL, v - w / 2, v + w / 2, FL + h, ry, RED, 'u+'); for (const r of [0.38, 0.72, 0.97]) for (let i = 0; i < 12; i++) { const p = i * Math.PI / 12, q = (i + 1) * Math.PI / 12; P.bar(X.at(Math.cos(p) * r * w / 2, -0.03, ry + Math.sin(p) * r * w / 2), X.at(Math.cos(q) * r * w / 2, -0.03, ry + Math.sin(q) * r * w / 2), r > 0.9 ? 0.07 : 0.04, RED); } for (let i = 1; i < 8; i++) { const a = i * Math.PI / 8; P.bar(X.at(0, -0.03, ry), X.at(Math.cos(a) * w / 2, -0.03, ry + Math.sin(a) * w / 2), 0.035, RED); }
    for (const s of SD) { const c = v + s * (w / 2 + 0.04), e = v + s * (w / 2 + 0.04 + lw), a = Math.min(c, e), b = Math.max(c, e); P.box(WALL - 0.11, WALL - 0.05, a, b, FL + 0.01, FL + h - 0.02, RED); for (const [y0, y1] of [[0.12, 1.1], [1.25, 1.95], [2.1, h - 0.16]]) P.box(WALL - 0.125, WALL - 0.11, a + 0.1, b - 0.1, FL + y0, FL + y1, sh(RED, 1.12)); P.bar([WALL - 0.17, e - s * 0.1, FL + 1.05], [WALL - 0.17, e - s * 0.1, FL + 1.3], 0.03, GILT); }
    for (const s of SD) far(K, { ...o, w: w / 2 }, { at: (x, d, y) => X.at(x + s * w / 4, d, y), n: X.n }, 0.1, 'pkDoor', 2, 0);
  }
  // the entablature, the pediment
  const line = [[0, PV], [P0, PV], [P0, -PV], [0, -PV]]; P.box(P0, 0, -PV, PV, PORCH, 11, WHITE, 'u+y-y+'); moulding(P, line, PROF.beam, TRIM); moulding(P, line, [[0, 10.58], [0.1, 10.64], [0.34, 10.78], [0.42, 10.82], [0.42, 11], [0, 11.06]], TRIM); for (let v = -PV + 0.1; v < PV - 0.2; v += 0.4) P.box(P0 - 0.2, P0, v, v + 0.2, 10.5, 10.66, TRIM, 'u+y+');
  const Y = v => 13.56 - 0.305 * Math.abs(v), e = PV + 0.42, u0 = P0 - 0.42, u1 = 0.1; P.face([[P0 + 0.14, -PV, 11.04], [P0 + 0.14, PV, 11.04], [P0 + 0.14, 0, 13.45]], [-1, 0, 0], T.slice(0, 3), WHITE);
  for (const s of SD) {
    P.face([[u0, 0, Y(0) + 0.04], [u1, 0, Y(0) + 0.04], [u1, e * s, Y(e) + 0.04], [u0, e * s, Y(e) + 0.04]], [0, 0.29 * s, 0.957], T, ROOF); const c = (u, v, d) => [u, v * s, Y(v) + d];
    for (const [a, b, d0, d1] of [[u0, P0 + 0.14, -0.2, 0.03], [u0 + 0.16, P0 + 0.14, -0.42, -0.2]]) { P.face([c(a, 0, d0), c(a, e, d0), c(a, e, d1), c(a, 0, d1)], [-1, 0, 0], T, TRIM); P.face([c(a, 0, d0), c(b, 0, d0), c(b, e, d0), c(a, e, d0)], [0, -0.29 * s, -0.957], T, sh(TRIM, 0.95)); } P.face([[u0, e * s, Y(e) - 0.2], [u1, e * s, Y(e) - 0.2], [u1, e * s, Y(e) + 0.04], [u0, e * s, Y(e) + 0.04]], [0, s, 0], T, TRIM);
  }
  { const u = P0 + 0.1, ring = (r, w, k) => { for (let i = 0; i < 20; i++) { const a = i * TAU / 20, b = (i + 1) * TAU / 20; P.bar([u, r * Math.cos(a), 12.12 + r * Math.sin(a)], [u, r * Math.cos(b), 12.12 + r * Math.sin(b)], w, k, 6); } }; ring(0.66, 0.16, TRIM); ring(0.54, 0.05, sh(TRIM, 0.93)); P.bar([u, 0, 11.62], [u, 0, 12.62], 0.09, GILT); P.bar([u, -0.3, 12.24], [u, 0.3, 12.24], 0.09, GILT);
    for (const s of SD) for (let i = 0; i < 9; i++) { const a = i / 9, b = (i + 1) / 9, g = t => [u, s * (0.95 + 1.5 * t), 11.75 - 0.22 * Math.sin(Math.PI * t) + 0.12 * Math.sin(6 * Math.PI * t) * (1 - t)]; P.bar(g(a), g(b), 0.13 - 0.05 * a, TRIM, 6); } }
  // the parapet over the porch, stepping up to the scrolled gable before the drum
  const par = (v0, v1, y0, y1, u = [0, 0.72]) => { P.box(u[0], u[1], v0, v1, y0, y1 - 0.2, WHITE, 'y-y+'); P.box(u[0] - 0.12, u[1] + 0.12, v0 - 0.08, v1 + 0.08, y1 - 0.2, y1, TRIM); };
  for (const s of SD) { const o = (a, b) => [Math.min(a * s, b * s), Math.max(a * s, b * s)]; par(...o(7.5, W), 10.8, 12.9); par(...o(12.75, W + 0.03), 10.8, 13.25, [-0.03, 0.8]); par(...o(7.35, 8.55), 10.8, 14.5, [-0.03, 0.8]); figure(P, 0.38, 13.2 * s, 13.25, 1.25, s); figure(P, 0.38, 7.95 * s, 14.5, 1.15, -s); for (const [a, b] of [[8.9, 10.5], [10.8, 12.4]]) P.box(-0.03, 0, ...o(a, b), 11.35, 12.4, TRIM, 'u+'); }
  par(-7.4, 7.4, 11, 14.05); const half = [[3.7, 14.05], [3.62, 14.45], [3.2, 14.8], [2.6, 14.95], [2.35, 15.2], [2.1, 15.55], [1.4, 16], [0.7, 16.24], [0, 16.32]], out = [...half.map(([v, y]) => [-v, y]), ...half.slice(0, -1).reverse()];
  for (const [u, n] of [[0.06, -1], [0.66, 1]]) for (let i = 0; i + 1 < out.length; i++) P.face([[u, 0, 14], [u, ...out[i]], [u, ...out[i + 1]]], [n, 0, 0], T.slice(0, 3), WHITE);
  for (let i = 0; i + 1 < out.length; i++) { const [a, b] = [out[i], out[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), N = [0, -(b[1] - a[1]) / l, (b[0] - a[0]) / l], c = p => [p[0] + N[1] * 0.1, p[1] + N[2] * 0.1]; P.face([[-0.04, ...c(a)], [-0.04, ...c(b)], [0.76, ...c(b)], [0.76, ...c(a)]], N, T, TRIM); P.face([[-0.04, ...a], [-0.04, ...b], [-0.04, ...c(b)], [-0.04, ...c(a)]], [-1, 0, 0], T, TRIM); }
  for (const s of SD) for (const [v, y, r] of [[3.35, 14.62, 0.52], [2.15, 15.28, 0.34], [5.3, 14.35, 0.34]]) { P.bar([-0.08, v * s, y], [0.78, v * s, y], 2 * r, TRIM, 14); for (const u of [-0.08, 0.78]) P.face(Array.from({ length: 14 }, (_, i) => [u, v * s + r * Math.cos(i * TAU / 14), y + r * Math.sin(i * TAU / 14)]), [u < 0 ? -1 : 1, 0, 0], Array.from({ length: 14 }, () => [0, 0]), sh(TRIM, 0.96)); P.bar([-0.13, v * s, y], [-0.08, v * s, y], r * 0.8, TRIM, 8); }
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12, b = (i + 1) * TAU / 12; P.bar([0.02, 0.75 * Math.cos(a), 15.2 + 0.5 * Math.sin(a)], [0.02, 0.75 * Math.cos(b), 15.2 + 0.5 * Math.sin(b)], 0.12, TRIM); }
  for (const s of SD) figure(P, 28.8, 13.1 * s, 13.32, 1.2, s);
}
// a saint of plaster, h tall, on a small block
function figure(P, u, v, y, h, s) {
  P.box(u - 0.24, u + 0.24, v - 0.24, v + 0.24, y, y + 0.16, TRIM, 'y-'); const z = y + 0.16, k = TRIM; P.turn(u, v, z, [[0.2, 0], [0.22, 0.08], [0.15, 0.55], [0.18, 0.78], [0.13, 0.86], [0.05, 0.89]].map(([r, q]) => [r * h, q * h * 0.95]), 9, k); P.turn(u, v, z + 0.84 * h, [[0, 0], [0.07, 0.03], [0.085, 0.09], [0.06, 0.15], [0, 0.17]].map(([r, q]) => [r * h, q * h]), 8, k);
  P.bar([u, v + 0.15 * h * s, z + 0.76 * h], [u - 0.17 * h, v + 0.2 * h * s, z + 0.6 * h], 0.08 * h, k); P.bar([u, v - 0.15 * h * s, z + 0.76 * h], [u - 0.12 * h, v - 0.24 * h * s, z + 0.98 * h], 0.07 * h, k);
}

/* ---- the colonnades and the bell tower ---- */
function colonnades(P) {
  for (const [u, v] of COLONNADE) { P.box(u - 0.42, u + 0.42, v - 0.42, v + 0.42, COL_Y[0] - 0.6, 2.32, FOOT, 'y-'); P.turn(u, v, 2.32, [[0.44, 0], [0.46, 0.08], [0.42, 0.16], [0.37, 0.22], [0.36, 0.3], [0.36, 1.9], [0.3, 4.95], [0.34, 5], [0.34, 5.06], [0.3, 5.1], [0.3, 5.24], [0.4, 5.36]], 18, WHITE); P.box(u - 0.43, u + 0.43, v - 0.43, v + 0.43, 7.68, COL_Y[1], TRIM); }
  for (const s of SD) {
    const N = 22, ln = along(8 * Math.PI / 180, Math.PI / 2, N).map(a => arcAt(s, a)); moulding(P, s > 0 ? ln : ln.reverse(), PROFILE_BEAM, WHITE);
    // on to the corner of the church and to the wall of the house by the gate
    const [u, v] = arcAt(s, 8 * Math.PI / 180), box = (a, b, c, d) => { P.box(a, b, Math.min(c, d), Math.max(c, d), COL_Y[1], 8.5, WHITE); P.box(a - 0.02, b + 0.02, Math.min(c, d) - 0.12, Math.max(c, d) + 0.12, 8.5, COL_Y[2], TRIM); }; box(u - 0.2, 0.1, v - HALF, v + HALF); box(-17.25, QUAD.u + 0.05, s * (QUAD.v + QUAD.r) - 0.38, s * (QUAD.v + QUAD.r) + 0.38);
  }
}
function tower(P) {
  const { u, v, h, y: [y0, y1, y2] } = BELL, TT = [[0, 0], [1, 0], [1, 1], [0, 1]], side = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => ({ n: [a, b], at: (s, d, y) => [u + a * (h - d) - b * s, v + b * (h - d) + a * s, y], side: [-b, a] }));
  for (const X of side) {
    const high = { s: 0, w: 1.3, y0: 6.35, y1: 9.35, arch: 0.65 };
    panel(P, X, -h, h, y1, y2, [], WHITE);
    // the arch of the belfry: a dark opening, a bell in it
    const H = headPts(high); P.face([X.at(-0.65, -0.012, high.y0), X.at(0.65, -0.012, high.y0), ...[...H].reverse().slice(1, -1).map(([s, y]) => X.at(s, -0.012, y))], [...X.n, 0], Array.from({ length: H.length }, () => [0, 0]), hb('#17181a')); trim(P, high, X, 0.16, 0.09, TRIM);
    const [a, b] = X.at(0, -0.06, 0); P.turn(a, b, 7.55, [[0.36, 0], [0.33, 0.1], [0.24, 0.42], [0.2, 0.62], [0, 0.72]], 12, hb('#7c6232')); P.bar(X.at(-0.6, -0.05, 8.3), X.at(0.6, -0.05, 8.3), 0.09, hb('#3f3022'));
    for (const s of SD) { const c = s * (h - 0.24), q = (w, d, z0, z1, k) => { const A = X.at(c - w, -d, 0), B = X.at(c + w, 0, 0); P.box(Math.min(A[0], B[0]), Math.max(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[1], B[1]), z0, z1, k); }; q(0.24, 0.1, y1, y2 - 0.4, WHITE); q(0.3, 0.17, y2 - 0.75, y2 - 0.45, TRIM); }
  }
  P.box(u - h - 0.18, u + h + 0.18, v - h - 0.18, v + h + 0.18, y0 - 0.5, y1, WHITE); P.box(u - h - 0.26, u + h + 0.26, v - h - 0.26, v + h + 0.26, y0 - 0.5, YARD + 0.45, FOOT, 'y-');
  const ring = r => [[u - r, v - r], [u + r, v - r], [u + r, v + r], [u - r, v + r]]; moulding(P, ring(h), [[0.18, y1 - 0.16], [0.3, y1 - 0.06], [0.3, y1 + 0.08], [0, y1 + 0.22]], TRIM, true); moulding(P, ring(h), [[0, y2 - 0.45], [0.1, y2 - 0.4], [0.3, y2 - 0.2], [0.38, y2 - 0.14], [0.38, y2], [0, y2 + 0.04]], TRIM, true);
  // the cupola: a square bell of grey metal, a little lantern with its cross
  const C = [[1.95, y2 + 0.02], [1.7, y2 + 0.16], [1.5, y2 + 0.42], [1.25, y2 + 0.72], [0.9, y2 + 0.95], [0.42, y2 + 1.08]]; for (let i = 0; i + 1 < C.length; i++) { const [a, p] = C[i], [b, q] = C[i + 1], l = Math.hypot(a - b, q - p), A = ring(a), B = ring(b); for (let j = 0; j < 4; j++) { const e = (j + 1) % 4, m = [[0, -1], [1, 0], [0, 1], [-1, 0]][j]; P.face([[...A[j], p], [...A[e], p], [...B[e], q], [...B[j], q]], [m[0] * (q - p) / l, m[1] * (q - p) / l, (a - b) / l], TT, LEAD); } }
  P.box(u - 0.42, u + 0.42, v - 0.42, v + 0.42, y2 + 1.05, y2 + 1.3, TRIM); for (const a of SD) for (const b of SD) P.bar([u + 0.32 * a, v + 0.32 * b, y2 + 1.3], [u + 0.32 * a, v + 0.32 * b, y2 + 2.2], 0.13, TRIM); P.box(u - 0.5, u + 0.5, v - 0.5, v + 0.5, y2 + 2.2, y2 + 2.36, TRIM); for (const [m, n] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const a = 0.6; P.face([[u + m * a - n * a, v + n * a - m * a, y2 + 2.36], [u + m * a + n * a, v + n * a + m * a, y2 + 2.36], [u, v, y2 + 2.95]], [m * 0.7, n * 0.7, 0.71], TT.slice(0, 3), LEAD); } P.turn(u, v, y2 + 1.5, [[0.15, 0], [0.12, 0.2], [0, 0.34]], 8, hb('#7c6232')); cross(P, u, v, y2 + 2.95, 1.15, hb('#d8d6cf'), 0.05);
}
// the steps before the doors of the sacristies
function steps(P) { for (const t of treads) { const us = t.ring.map(p => p[0]), vs = t.ring.map(p => p[1]); P.box(Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs), YARD - 0.5, t.y, SLAB, 'y-'); } }

/* the lily of the town over its name between two waves, on the gable of the house by the gate (its other walls:
   src/landmarks/rigas-data.mjs). In the frame of the church it stands at v = −25.22, from u = −18.4 (its left end) to −31.2 */
const ABC = { D: [[[0, 0], [0, 1], [0.35, 1], [0.62, 0.7], [0.62, 0.3], [0.35, 0], [0, 0]]], A: [[[0, 0], [0.33, 1], [0.66, 0]], [[0.14, 0.34], [0.52, 0.34]]], U: [[[0, 1], [0, 0.28], [0.15, 0.03], [0.45, 0.03], [0.6, 0.28], [0.6, 1]]], G: [[[0.62, 0.8], [0.42, 1], [0.2, 1], [0, 0.72], [0, 0.28], [0.2, 0], [0.42, 0], [0.62, 0.2], [0.62, 0.46], [0.36, 0.46]]], V: [[[0, 1], [0.32, 0], [0.64, 1]]], P: [[[0, 0], [0, 1], [0.38, 1], [0.58, 0.84], [0.58, 0.62], [0.38, 0.46], [0, 0.46]]], I: [[[0, 0], [0, 1]]], L: [[[0, 1], [0, 0], [0.48, 0]]], S: [[[0.58, 0.84], [0.4, 1], [0.18, 1], [0.02, 0.82], [0.1, 0.6], [0.5, 0.42], [0.58, 0.22], [0.42, 0], [0.18, 0], [0, 0.16]]] };
function lily(P) {
  const BLUE = hb('#1d2c63'), PALE = hb('#8f9cc4'), T = [[0, 0], [1, 0], [1, 1], [0, 1]], V = -25.4, y0 = 5.75, at = (s, y, d = 0) => [-24.35 - s, V - d, y0 + y], leaf = (pts, k, d) => { for (let i = 1; i + 1 < pts.length; i++) P.face([at(...pts[0], d), at(...pts[i], d), at(...pts[i + 1], d)], [0, -1, 0], T.slice(0, 3), k); };
  for (const [g, k, d] of [[1, PALE, 0], [0.82, BLUE, 0.02]]) {
    leaf([[0, 0.75], ...[[0.2, 0.95], [0.36, 1.35], [0.3, 1.7], [0, 2.25], [-0.3, 1.7], [-0.36, 1.35], [-0.2, 0.95]].map(([x, y]) => [x * g, 1.45 + (y - 1.45) * g])], k, d);
    for (const s of SD) { const C = [[0.24, 0.78], [0.5, 1.15], [0.72, 1.55], [0.95, 1.62], [1.12, 1.4], [1.02, 1.12]], wd = [0.16, 0.2, 0.25, 0.27, 0.2, 0.06].map(x => x * g); for (let i = 0; i + 1 < C.length; i++) { const [a, b] = [C[i], C[i + 1]], n = q => { const p = C[Math.max(0, q - 1)], r = C[Math.min(C.length - 1, q + 1)], l = Math.hypot(r[0] - p[0], r[1] - p[1]); return [-(r[1] - p[1]) / l * wd[q], (r[0] - p[0]) / l * wd[q]]; }, m = n(i), e = n(i + 1); P.face([at(s * (a[0] + m[0]), a[1] + m[1], d), at(s * (b[0] + e[0]), b[1] + e[1], d), at(s * (b[0] - e[0]), b[1] - e[1], d), at(s * (a[0] - m[0]), a[1] - m[1], d)], [0, -1, 0], T, k); } leaf([[0.02, 0.5], [0.3, 0.42], [0.52, 0.2], [0.44, 0.02], [0.2, 0.2]].map(([x, y]) => [s * x, 0.3 + (y - 0.3) * g]), k, d); }
    leaf([[0, 0.5], [0.16 * g, 0.3], [0, -0.12 * g], [-0.16 * g, 0.3]], k, d); leaf([[-0.52 * g, 0.52], [0.52 * g, 0.52], [0.52 * g, 0.74], [-0.52 * g, 0.74]], k, d + 0.005);
  }
  // the gable; the letters
  { const E = [[-18.36, 1.2], [-31.3, 1.2], [-31.3, 8.75], [-24.6, 9.8], [-18.36, 8.75]]; P.face(E.map(([u, y]) => [u, V + 0.02, y]), [0, -1, 0], E, WHITE); for (let i = 2; i < 5; i++) { const [a, b] = [E[i], E[(i + 1) % 5]]; if (i < 4) P.bar([a[0], V + 0.12, a[1] + 0.03], [b[0], V + 0.12, b[1] + 0.03], 0.26, hb('#6d4a42')); } for (const u of [-18.36, -31.3]) P.face([[u, V + 0.02, 1.2], [u, V + 0.3, 1.2], [u, V + 0.3, 8.75], [u, V + 0.02, 8.75]], [u > -20 ? 1 : -1, 0, 0], T, WHITE); }
  { const W1 = { I: 0.02, L: 0.5 }, name = [...'DAUGAVPILS'], H1 = 0.86, gap = 0.2, long = name.reduce((s, c) => s + (W1[c] ?? 0.62) * H1 + gap, -gap); let s = -long / 2; for (const c of name) { for (const line of ABC[c]) for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]]; P.bar(at(s + a[0] * H1, -1.63 + a[1] * H1, 0.05), at(s + b[0] * H1, -1.63 + b[1] * H1, 0.05), 0.15, BLUE); } s += (W1[c] ?? 0.62) * H1 + gap; } }
  for (const y of [-0.45, -1.95]) for (let i = 0; i < 40; i++) { const x = j => -2.75 + 5.5 * j / 40, z = j => y + 0.1 * Math.sin(x(j) * 2.3), [a, b] = [i, i + 1]; for (const [h, k, d] of [[0.13, PALE, 0], [0.075, BLUE, 0.02]]) P.face([at(x(a), z(a) - h, d), at(x(b), z(b) - h, d), at(x(b), z(b) + h, d), at(x(a), z(a) + h, d)], [0, -1, 0], T, k); }
}

function lmPetera(K) {
  peteraBeside();
  const was = STATE.GBC; STATE.GBC = levelled(0);
  try { const P = new Ink(K.plain, F); body(P, K); roofs(P); front(P, K); colonnades(P); tower(P); steps(P); lily(P); for (const v of [-5.2, 0, 5.2]) { const [x, z] = lmW(F, 2.2, v); addLight(x, PORCH - 1.4, z, 2); } } finally { STATE.GBC = was; }
}

export { lmPetera };
