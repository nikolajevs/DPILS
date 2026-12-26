import { sphereProf } from './culture-palace.js';
import { lmSign } from './unity-house.js';
import { lmBar, lmBlock, lmBoxL, lmLathe, lmLit, lmOp, lmOpsFor, lmRow, lmWF, lmWall } from './helpers.js';
import { LMT, lr } from './tiles.js';
import { LMF, LMWHITE, lmW } from './core.js';
import { flatPlain } from '../buildings/walls.js';
import { COL } from '../world/data.js';
import { walkSlab } from '../world/walkgrid.js';
import { polyA } from '../core/geometry.js';
import { area2, hb, pip, reversed, sh } from '../core/util.js';

/* ---------- Daugavpils University ---------- */
// a box along the wall a→b of a local frame: s along it, d outwards (away from the local point 'inside')
function lmEdgeBox(G, f, a, b, inside, s0, s1, y0, y1, d0, d1, col) {
  const A = lmW(f, a[0], a[1]), B = lmW(f, b[0], b[1]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, I = lmW(f, inside[0], inside[1]);
  let nx = tz, nz = -tx; if (nx * (I[0] - A[0]) + nz * (I[1] - A[1]) > 0) { nx = -nx; nz = -nz; }
  const P = (s, y, d) => [A[0] + tx * s + nx * d, y, A[1] + tz * s + nz * d];
  polyA(G, [P(s0, y0, d1), P(s1, y0, d1), P(s1, y1, d1), P(s0, y1, d1)], col, nx, 0, nz);
  polyA(G, [P(s0, y1, d0), P(s1, y1, d0), P(s1, y1, d1), P(s0, y1, d1)], sh(col, 1.06), 0, 1, 0);
  polyA(G, [P(s0, y0, d0), P(s1, y0, d0), P(s1, y0, d1), P(s0, y0, d1)], sh(col, 0.72), 0, -1, 0);
  polyA(G, [P(s0, y0, d0), P(s0, y0, d1), P(s0, y1, d1), P(s0, y1, d0)], sh(col, 0.9), -tx, 0, -tz);
  polyA(G, [P(s1, y0, d0), P(s1, y0, d1), P(s1, y1, d1), P(s1, y1, d0)], sh(col, 0.9), tx, 0, tz);
}
const lmLen = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lmAlong = (a, b, s) => { const L = lmLen(a, b); return [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]; };
// adjacent openings of about 'unit' width filling s0..s1 along a→b
function lmStrip(ops, a, b, s0, s1, unit, y0, y1, tile, o) {
  const n = Math.max(1, Math.round((s1 - s0) / unit)), w = (s1 - s0) / n;
  for (let k = 0; k < n; k++) { const p = lmAlong(a, b, s0 + (k + 0.5) * w); lmOp(ops, p[0], p[1], w, y0, y1, typeof tile === 'function' ? tile(k) : tile, typeof o === 'function' ? o(k) : o); }
}
// ribbons of 'group' windows with brick piers between them, centred in s0..s1; returns the spans for the white sills
function lmRibbons(ops, a, b, s0, s1, y0, y1, tile, o, group = 5, unit = 1.5, gap = 1.6) {
  const gw = group * unit, m = Math.max(1, Math.floor((s1 - s0 + gap) / (gw + gap))), tot = m * gw + (m - 1) * gap, spans = [];
  if (tot > s1 - s0 + 0.01) return spans;
  for (let k = 0; k < m; k++) { const g0 = s0 + (s1 - s0 - tot) / 2 + k * (gw + gap); lmStrip(ops, a, b, g0, g0 + gw, unit, y0, y1, tile, o); spans.push([g0, g0 + gw]); }
  return spans;
}
const lmNear = (a, b) => Math.abs(a[0] - b[0]) < 0.06 && Math.abs(a[1] - b[1]) < 0.06;
// foot of the walls of a block: an edge p–q listed in rules starts at height y (y ≥ top drops the wall)
const lmFoot = rules => (a, b, y0) => { for (const [p, q, y] of rules) if ((lmNear(a, p) && lmNear(b, q)) || (lmNear(a, q) && lmNear(b, p))) return y; return y0; };
const lmIsect = (p1, p2, p3, p4) => { const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]), t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d; return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]; };
const lmPipL = (p, poly) => { const r = []; for (const q of poly) r.push(q[0], q[1]); return pip(p[0], p[1], r); };
// outward unit normal (local) of the edge a→b of a polygon
const lmOut = (poly, a, b) => { const L = lmLen(a, b), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], m = [(a[0] + b[0]) / 2 + n[0] * 0.3, (a[1] + b[1]) / 2 + n[1] * 0.3]; return lmPipL(m, poly) ? [-n[0], -n[1]] : n; };
const lmEdges = poly => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);
// a wall that faces the local point 'toward'
function lmWallTo(K, f, a, b, toward, y0, y1, ops, st) {
  let P = lmW(f, a[0], a[1]), Q = lmW(f, b[0], b[1]), pl = a, ql = b; const T = lmW(f, toward[0], toward[1]), tx = Q[0] - P[0], tz = Q[1] - P[1];
  if (tz * (T[0] - P[0]) - tx * (T[1] - P[1]) < 0) { [P, Q] = [Q, P]; [pl, ql] = [ql, pl]; }
  lmWall(K, P, Q, y0, y1, lmOpsFor(f, ops, pl, ql), st);
}
// a disc facing (nx, ny, nz) made of triangles
function lmDisc(G, c, r, ax, ay, col, n) { const N = 16; for (let k = 0; k < N; k++) { const a0 = k / N * 2 * Math.PI, a1 = (k + 1) / N * 2 * Math.PI, p = a => [c[0] + (ax[0] * Math.cos(a) + ay[0] * Math.sin(a)) * r, c[1] + (ax[1] * Math.cos(a) + ay[1] * Math.sin(a)) * r, c[2] + (ax[2] * Math.cos(a) + ay[2] * Math.sin(a)) * r]; polyA(G, [c, p(a0), p(a1)], col, n[0], n[1], n[2]); } }
// a Latvian flag on a pole at world (x, z), flying along the world direction dir
function lmFlag(G, x, z, y0, y1, dir, len = 2.1) {
  lmBar(G, [x, y0, z], [x, y1, z], 0.09, hb('#d9d9d6')); lmLathe(G, x, z, y1, [[0, 0], [0.09, 0.05], [0.07, 0.15], [0, 0.2]], 8, hb('#c9a24a'));
  const CAR = hb('#9e3039'), WH = hb('#f3f1ec'), h = len / 2, nx = -dir[1], nz = dir[0];
  const band = (a, b, col) => { const A = [x, a, z], B = [x + dir[0] * len, a - 0.05, z + dir[1] * len], Cc = [x + dir[0] * len, b - 0.05, z + dir[1] * len], D = [x, b, z]; polyA(G, [A, B, Cc, D], col, nx, 0, nz); polyA(G, [A, B, Cc, D], col, -nx, 0, -nz); };
  const t = y1 - 0.1; band(t - h, t - h * 0.6, CAR); band(t - h * 0.6, t - h * 0.4, WH); band(t - h * 0.4, t, CAR);
}

/* ---- Laboratory building, Parādes iela 1A ----
   Dabaszinātņu un inženierzinātņu laboratoriju korpuss by SIA "Nams", opened in August 2014 (archidea.lv,
   Gada labākā būve Latvijā 2014): 3568 m² footprint, two storeys, 28 573 m³. White three-layer precast panels with a
   high ribbon window below, a Schüco FW50+ curtain wall above with dark horizontal louvres on the sunny sides, a
   white entrance volume cantilevered over the door, a glass atrium, plant on the roof; a glazed bridge to the old
   corner of Parādes iela 1. Same frame p1. */
const LAB = [[33.7, -4.0], [16.9, 0.3], [14.8, -8.8], [28.7, -12.3], [-40.9, -33.1], [-37.0, -45.9], [25.1, -26.9], [17.2, -38.9], [26.3, -45.1], [39.8, -24.5], [40.7, -43.7], [52.3, -42.9], [51.8, -27.3], [112.0, -25.3], [111.4, -11.7], [102.0, -11.8], [103.3, -6.9], [98.9, 7.6], [97.5, 8.8], [62.8, -2.3], [44.4, 2.5], [39.6, -5.4]];
function lmDULab(K) {
  const f = LMF.p1, ops = [], G = K.plain, WH = hb('#eceeed'), DARK = hb('#3b4044'), LOUV = hb('#33383c');
  const white = { tex: 5, col: WH, plinth: 0.3, pcol: hb('#7d8083') };
  const cw = () => lr() < 0.18 ? 'labCWo' : 'labCW', cwO = () => ({ d: 0.03, lit: lmLit(0.55) });
  const E1 = [-40.9, -33.1], E2 = [-37.0, -45.9], ta = [0.9582, 0.2863], out = (p, d) => [p[0] - ta[0] * d, p[1] - ta[1] * d];
  for (const [a, b] of lmEdges(LAB)) {
    const L = lmLen(a, b); if (L < 2.5 || (lmNear(a, E1) && lmNear(b, E2))) continue;
    if (L > 4.4) lmStrip(ops, a, b, 1.0, L - 1.0, 1.5, 2.35, 3.4, 'labRib', () => ({ d: 0.12, lit: lmLit(0.6) }));
    lmStrip(ops, a, b, 0, L, 1.4, 4.4, 8.1, cw, cwO);
    // louvres on the faces the sun reaches (south and west)
    const n = lmOut(LAB, a, b), nw = [n[0] * f[2] - n[1] * f[3], n[0] * f[3] + n[1] * f[2]];
    if (L > 6 && (nw[1] > 0.3 || nw[0] < -0.6)) { const ins = [(a[0] + b[0]) / 2 - n[0], (a[1] + b[1]) / 2 - n[1]];
      for (let y = 4.75; y < 7.95; y += 0.32) lmEdgeBox(G, f, a, b, ins, 0.35, L - 0.35, y, y + 0.05, 0.42, 0.72, LOUV);
      for (let s = 0.35; s <= L - 0.3; s += (L - 0.7) / Math.max(1, Math.round((L - 0.7) / 2.8))) lmEdgeBox(G, f, a, b, ins, s - 0.03, s + 0.03, 4.45, 8.05, 0.03, 0.74, LOUV); }
  }
  lmBlock(K, f, { poly: LAB, top: 8.4, st: white, roof: hb('#6a6d70'), roofY: 8.4, cornice: [[4.1, 4.4, 0.06, DARK], [8.1, 8.4, 0.1, DARK]], wy0: lmFoot([[E1, E2, 99]]) }, ops);
  // the white entrance volume at the end of the west wing, cantilevered 4.5 m over the doors
  { const F1 = out(E1, 9), F2 = out(E2, 9), G1 = out(E1, 4.5), G2 = out(E2, 4.5), o = [];
    for (const [a, b] of [[E2, F2], [F1, E1]]) { const p = lmAlong(a, b, 5.2); lmOp(o, p[0], p[1], 6.0, 5.8, 7.2, 'labBox', { d: 0.25, lit: lmLit(0.6) }); }
    { const p = lmAlong(G1, G2, lmLen(G1, G2) / 2); lmOp(o, p[0], p[1], 2.4, 0, 3.0, 'labDoor', { d: 0.15, lit: true }); }
    lmBlock(K, f, { poly: [E1, E2, G2, G1], top: 3.6, st: white, wy0: lmFoot([[E1, E2, 99]]) }, o);
    lmBlock(K, f, { poly: [E1, E2, F2, F1], y0: 3.6, top: 10.4, st: { tex: 5, col: WH }, roof: hb('#6a6d70'), roofY: 10.4, cornice: [[10.15, 10.4, 0.05, hb('#d9dbdb')]], wy0: lmFoot([[E1, E2, 8.4]]) }, o);
    flatPlain(G, [new Float32Array([...lmW(f, ...G1), ...lmW(f, ...G2), ...lmW(f, ...F2), ...lmW(f, ...F1)])].map(q => area2(q) > 0 ? q : reversed(q)), 3.6, sh(WH, 0.86), true); }
  // glass atrium over the junction of the wings, plant on the roof with its ladder
  { const at = [[24, -24], [34, -24], [34, -14], [24, -14]], o = []; for (const [a, b] of lmEdges(at)) lmStrip(o, a, b, 0, 10, 1.4, 8.45, 10.75, 'labGl', { d: 0.03, lit: lmLit(0.5) });
    lmBlock(K, f, { poly: at, y0: 8.4, top: 10.8, st: white, roof: hb('#c9cccd'), roofY: 10.8, cornice: [[10.6, 10.8, 0.06, DARK]] }, o); }
  { const pb = [[72, -20], [81, -20], [81, -14], [72, -14]]; lmBlock(K, f, { poly: pb, y0: 8.4, top: 10.9, st: { tex: 5, col: hb('#5b5f63') }, roof: hb('#4c5054'), roofY: 10.9 }, []);
    const L1 = lmW(f, 78.6, -13.9), L2 = lmW(f, 79.4, -13.9); for (const p of [L1, L2]) lmBar(G, [p[0], 8.4, p[1]], [p[0], 11.6, p[1]], 0.05, hb('#c8cacb'));
    for (let y = 8.7; y < 11.5; y += 0.3) lmBar(G, [L1[0], y, L1[1]], [L2[0], y, L2[1]], 0.03, hb('#c8cacb')); }
  // glazed bridge to the lecture-hall corner of Parādes iela 1
  { const br = [[36.6, 11.0], [35.3, 4.4], [33.7, -4.0], [37.1, -4.8], [38.7, 3.9], [40.0, 10.3]], o = [];
    for (const [a, b] of [[br[0], br[1]], [br[1], br[2]], [br[3], br[4]], [br[4], br[5]]]) for (const [y0, y1] of [[0.45, 3.5], [3.85, 6.95]]) lmStrip(o, a, b, 0, lmLen(a, b), 1.4, y0, y1, 'labGl', { d: 0.03, lit: lmLit(0.5) });
    lmBlock(K, f, { poly: br, top: 7.4, st: { tex: 5, col: WH }, roof: hb('#6a6d70'), roofY: 7.4, cornice: [[3.5, 3.85, 0.04, DARK], [7.0, 7.4, 0.08, DARK]], wy0: lmFoot([[br[5], br[0], 99], [br[2], br[3], 99]]) }, o); }
}

export { lmAlong, lmDULab, lmDisc, lmEdgeBox, lmFlag, lmFoot, lmLen, lmNear, lmPipL, lmStrip, lmWallTo };
