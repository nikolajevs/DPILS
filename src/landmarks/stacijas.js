import { polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';
import { WH } from '../world/walkgrid.js';
import { lmBar } from './helpers.js';
import { solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { A, BINS, CABINETS, ISLANDS, ISLETS, PINK, PIPE, POSTS, RED, SIGNS, STONE, stSolids } from './stacijas-street.mjs';

/* ---------- Stacijas iela ----------
   Its houses are described in src/landmarks/stacijas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/stacijas-street.mjs; its walls, railings and hedges are data
   (tools/school-hand.js). Here is what lies and stands on it: the islands of cobbles and of grass, the red pavers of the crossing
   before the station, the signs, the bins, the cabinets, and the two pipes of the heating that go along the railway past the garages. */
const CURB = hb('#a9a69e'), LAWN = hb('#42552a'), WRAP = [hb('#7d6454'), hb('#8b8580')], CONCRETE = hb('#918d84'), STEEL = hb('#6a5a50');
const R = 0.33, GAP = 0.42, SIDES = 10;   // the radius of a pipe in its wrapping, how far the middle of each is from the middle of the two
/* A pipe of the radius r along the points P [x, y over the sea, z], mitred at its bends */
function tube(G, P, r, col) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const D = P.slice(1).map((p, i) => unit(sub(p, P[i]))); let u = unit(cross(D[0], Math.abs(D[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const round = (d, v) => Array.from({ length: SIDES }, (_, k) => { const a = k * 2 * Math.PI / SIDES, w = cross(d, v); return [0, 1, 2].map(i => v[i] * Math.cos(a) + w[i] * Math.sin(a)); });
  // the ring of the point i of a piece along d: on the plane that halves the bend there
  const ring = (i, d, N) => { const m = unit(i && i < D.length ? [0, 1, 2].map(k => D[i - 1][k] + D[i][k]) : d); return N.map(n => { const t = -dot(n, m) / dot(d, m); return [0, 1, 2].map(k => P[i][k] + r * (n[k] + d[k] * t)); }); };
  const low = p => [p[0], p[1] - terrainH(p[0], p[2]), p[2]];
  D.forEach((d, i) => {
    if (i) { const v = sub(u, d.map(x => x * dot(u, d))); u = Math.hypot(...v) > 0.1 ? unit(v) : unit(cross(d, D[i - 1])); }
    const N = round(d, u), a = ring(i, d, N), b = ring(i + 1, d, N), L = Math.hypot(...sub(P[i + 1], P[i])), n = Math.max(1, Math.round(L / 6)), at = (k, t) => low(a[k].map((v, j) => v + (b[k][j] - v) * t));
    for (let q = 0; q < n; q++) for (let k = 0; k < SIDES; k++) { const j = (k + 1) % SIDES, m = unit([0, 1, 2].map(c => N[k][c] + N[j][c])); polyA(G, [at(k, q / n), at(j, q / n), at(j, (q + 1) / n), at(k, (q + 1) / n)], sh(col, 0.94 + 0.1 * ((k * 7 + q * 3) % 5) / 5), ...m); }
  });
}
// a plate with the outline P, [x, z] in their order round it, h over the ground
function plate(G, P, h, col) {
  const n = P.length;
  // in strips across it, each half of the outline against the other: it bends with the ground
  for (let i = 0; i < (n >> 1); i++) { const q = k => { const p = P[(k + n) % n]; return [p[0], h, p[1]]; }, a = q(i), b = q(i + 1), c = q(n - 2 - i), d = q(n - 1 - i); polyA(G, i + 1 < n - 2 - i ? [a, b, c, d] : [a, b, d], col, 0, 1, 0); }
}
// the kerb round the plate, between the outlines P and Q inside it: its outer side and its top
function kerb(G, P, Q, h, col) {
  const mx = P.reduce((a, p) => a + p[0], 0) / P.length, mz = P.reduce((a, p) => a + p[1], 0) / P.length, side = sh(col, 0.92);
  P.forEach((a, i) => {
    const j = (i + 1) % P.length, b = P[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if ((a[0] - mx) * nx + (a[1] - mz) * nz < 0) { nx = -nx; nz = -nz; }
    polyA(G, [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], side, nx, 0, nz); polyA(G, [[a[0], h, a[1]], [b[0], h, b[1]], [Q[j][0], h, Q[j][1]], [Q[i][0], h, Q[i][1]]], col, 0, 1, 0);
  });
}
const shrink = (L, w) => { const ms = L.reduce((a, p) => a + p[0], 0) / L.length, md = L.reduce((a, p) => a + p[1], 0) / L.length, half = Math.max(...L.map(p => Math.abs(p[0] - ms))), wide = Math.max(...L.map(p => Math.abs(p[1] - md))); return L.map(([s, d]) => [ms + (s - ms) * (1 - 2 * w / half), md + (d - md) * (1 - w / wide)]); };
function pipes(G) {
  const P = [], put = (s, d, h) => { const [x, z] = A.at(s, d), p = [x, terrainH(x, z) + h, z], q = P[P.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.3) P.push(p); };
  for (let i = 0; i < PIPE.length; i++) { const a = PIPE[i], b = PIPE[i + 1]; put(...a); if (!b) break; const n = Math.round((b[0] - a[0]) / 9); for (let k = 1; k < n; k++) put(...a.map((v, j) => v + (b[j] - v) * k / n)); }
  // side by side: each moved off the middle by GAP, along the ground, at right angles to where the two lead
  const off = g => P.map((p, i) => { const dir = (a, b) => { const x = b[0] - a[0], z = b[2] - a[2], l = Math.hypot(x, z); return l > 0.05 ? [x / l, z / l] : null; }; let a = null, b = null; for (let k = i; k > 0 && !a; k--) a = dir(P[k - 1], P[k]); for (let k = i; k + 1 < P.length && !b; k++) b = dir(P[k], P[k + 1]); a ||= b; b ||= a; const mx = a[0] + b[0], mz = a[1] + b[1], l = Math.hypot(mx, mz) || 1, c = Math.max(0.5, (a[0] * mx + a[1] * mz) / l); return [p[0] - mz / l * g * GAP / c, p[1], p[2] + mx / l * g * GAP / c]; });
  [1, -1].forEach((g, k) => tube(G, off(g), R, WRAP[k]));
}
function lmStacijasIela(K) {
  const G = K.plain, { box, sign, cabinet, bin } = streetThings(G, A);
  for (const q of SIGNS) sign(...q); for (const q of CABINETS) cabinet(...q); for (const q of BINS) bin(...q);
  pipes(G);
  for (const [s, d, h, kind] of POSTS) {
    if (kind === 2) { box(s, d, 0.2, 0.8, 0, h + 0.06, CONCRETE); continue; }
    const by = d + (s > 286 ? 0.8 : 0); box(s, d, 0.17, 0.17, 0, h, CONCRETE); box(s, by, 0.13, 0.95, h - 0.16, h + 0.06, CONCRETE);
    if (by > d) { const P = (v, y) => { const [x, z] = A.at(s, d + v); return [x, y, z]; }; lmBar(G, P(0.1, h - 0.9), P(1.1, h - 0.14), 0.1, STEEL); }
  }
  for (const L of ISLETS) { const P = L.map(q => A.at(...q)), Q = shrink(L, 0.16).map(q => A.at(...q)); kerb(G, P, Q, 0.13, CURB); plate(G, Q, 0.14, LAWN); }
  const { patch, done } = streetPatches();
  for (const [s0, s1, d0, d1] of PINK) patch(A.at, s0, s1, d0, d1, RED, LAY.BRICK);
  for (const [s0, s1, d0, d1, e0, e1] of ISLANDS) patch(A.at, s0, s1, d0, d1, STONE, LAY.FIELD, WH, undefined, false, e0, e1);
  done(); solidThings(stSolids());
}

export { lmStacijasIela };
