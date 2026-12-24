import { KIT } from './kit.js';
import { PB, area2, edgeN, pick, rnd, sh } from '../core/util.js';

/* ---------- gutters and downpipes ----------
   After the street photographs (Mapillary 2016–2024): a half-round gutter along the eaves of a pitched roof, of
   galvanised steel or painted to go with the roof, and round pipes from it down the wall beside the corners, a neck back
   to the wall under the eaves, clamps on the way, a shoe over the ground at the foot. A part of the old timber houses
   have none. Drawn right round the eye only (near-parts.js), with a pen of kit.js. */
const PAINT = PB(['#a3a8ab', '#969c9f', '#b4b7b8', '#d9d6cd', '#5b3d31', '#6a4636', '#3e4346', '#44584a', '#7b3b30']);
const R = 0.062, RP = 0.047, OUT = 0.058;   // the gutter, the pipe; the axis of the gutter from the edge of the roof
const WALL = 0.075;   // the axis of a pipe from the outline of the house
const SIDES = 6, ARC = 5;

/* the walls of a ring as the edges of a roof: each with its normal and how far its gutter runs on at both ends to meet
   its neighbours (back at an inner corner). only(nx, nz): the edges that have a gutter */
function edgesOf(ring, only = null) {
  const n = ring.length >> 1, E = [];
  for (let i = 0; i < n; i++) E.push(edgeN(ring, i));
  const has = i => E[i][2] >= 0.05 && (!only || only(E[i][0], E[i][1])), out = [];
  const meet = (a, b) => OUT * Math.max(-1, Math.min(1, (a[0] * b[1] - a[1] * b[0]) / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1])));
  for (let i = 0; i < n; i++) {
    if (!has(i)) continue;
    const p = (i + n - 1) % n, q = (i + 1) % n, [nx, nz, L] = E[i], s = Math.sign(area2(ring)) || 1;
    // the pen looks at the wall from outside: its s runs from the end of the edge back to its start
    out.push({ x: ring[2 * q], z: ring[2 * q + 1], nx, nz, L, e0: has(q) ? s * meet(E[i], E[q]) : 0.02, e1: has(p) ? s * meet(E[p], E[i]) : 0.02, c0: !has(q), c1: !has(p) });
  }
  return out;
}

function trough(N, e, y, c) {
  N.on(e.x, e.z, e.nx, e.nz);
  const s0 = -e.e0, s1 = e.L + e.e1, at = k => { const t = Math.PI * k / ARC; return [OUT - Math.cos(t) * R, y - Math.sin(t) * R, -Math.cos(t), -Math.sin(t)]; };
  N.use(KIT.sheet, c).plain(c, 0.42, 0.45);
  let a = at(0);
  for (let k = 1; k <= ARC; k++) {
    const b = at(k), A = N.v(s0, a[0], a[1], 0, a[2], a[3], 0, 0), B = N.v(s1, a[0], a[1], 0, a[2], a[3], 1, 0), C = N.v(s1, b[0], b[1], 0, b[2], b[3], 1, 1), D = N.v(s0, b[0], b[1], 0, b[2], b[3], 0, 1);
    N.b.tri(A, B, C); N.b.tri(A, C, D); a = b;
  }
  N.plain(sh(c, 0.35), 0.9).top(s0, s1, OUT - R, OUT + R, y - 0.012);   // the inside, in its own shade
  N.plain(sh(c, 0.92), 0.5, 0.4);
  for (const [s, sg, open] of [[s0, -1, e.c0], [s1, 1, e.c1]]) if (open) for (let k = 0; k < ARC; k++) { const p = at(k), q = at(k + 1), m = [s, OUT, y], u = [s, p[0], p[1]], v = [s, q[0], q[1]]; if (sg < 0) N.tri(m, u, v, [sg, 0, 0]); else N.tri(m, v, u, [sg, 0, 0]); }
}
// a round pipe along the points P ([s, d, y], from the foot up), its rings level
function tube(N, P, r) {
  let a = null;
  for (const [s, d, y] of P) {
    const b = []; for (let i = 0; i <= SIDES; i++) { const t = (i + 0.5) / SIDES * 2 * Math.PI, c = Math.cos(t), e = Math.sin(t); b.push(N.v(s + c * r, d + e * r, y, c, e, 0, 0, 0)); }
    if (a) for (let i = 0; i < SIDES; i++) { N.b.tri(a[i], b[i + 1], a[i + 1]); N.b.tri(a[i], b[i], b[i + 1]); }
    a = b;
  }
}
/* One pipe: s along the wall the pen stands on, dg how far out the gutter hangs, y its height; yn: how low the pipe goes
   before its neck (under a cornice); foot: how deep the ground lies under the level of the house */
function pipe(N, s, dg, y, yn, foot, c) {
  const y1 = Math.min(y - R - 0.08, yn), y2 = y1 - Math.max(0.05, (dg - WALL) * 0.8), low = foot > 0.07, P = low ? [[s, WALL, 0]] : [[s, WALL + 0.13, 0.13 - foot], [s, WALL, 0.33 - foot]];
  if (y2 < 0.8) return;
  N.plain(c, 0.42, 0.45);
  tube(N, [...P, [s, WALL, y2], [s, dg, y1], [s, dg, y - R + 0.01]], RP);
  N.plain(sh(c, 0.86), 0.45, 0.45);
  const n = Math.max(2, Math.round((y2 - 0.5) / 1.9));
  for (let k = 0; k < n; k++) { const yc = 0.55 + (y2 - 0.75) * k / (n - 1); tube(N, [[s, WALL, yc], [s, WALL, yc + 0.035]], RP + 0.007); }
  tube(N, [[s, dg, y - R - 0.05], [s, dg, y - R + 0.012]], RP + 0.012);   // the outlet of the gutter
}
/* The gutters of a house: outer its outline, sheds the ring of the edges of its roof at the height y (only: which of them
   the water runs to; null: all), yn as above, old: a timber house, foot(x, z): how deep the ground lies there */
function gutters(N, { id, outer, eave, only, y, yn, old, foot }) {
  if (N.off || (old && rnd(id, 500) < 0.3)) return;
  const c = pick(PAINT, id, 501), E = edgesOf(eave, only); if (!E.length) return;
  for (const e of E) trough(N, e, y, c);
  // the pipes stand by the outer corners of the house, on the walls under a gutter, some metres apart
  const n = outer.length >> 1, W = [], spots = []; for (let i = 0; i < n; i++) W.push(edgeN(outer, i));
  const long = Math.max(...W.map(w => w[2])) > 11, first = Math.floor(rnd(id, 502) * n), turn = Math.sign(area2(outer)) || 1;
  for (let q = 0; q < n; q++) {
    const i = (first + q) % n, p = (i + n - 1) % n, a = W[p], b = W[i]; if (turn * (a[0] * b[1] - a[1] * b[0]) < 0.5) continue;   // an outer corner
    const cx = outer[2 * i], cz = outer[2 * i + 1];
    for (const [w, k, dir] of [[b, i, 1], [a, p, -1]]) {
      if (w[2] < 1.6 || (only && !only(w[0], w[1]))) continue;
      const j = (k + 1) % n, x2 = outer[2 * j], z2 = outer[2 * j + 1], s = dir > 0 ? w[2] - 0.2 : 0.2;   // from the end of the wall, as the pen counts
      if (spots.some(t => Math.hypot(t[0] - cx, t[1] - cz) < (long ? 5 : 7))) break;
      // the gutter over it: the nearest edge of the roof that looks the same way
      let dg = 0; for (const e of E) if (e.nx * w[0] + e.nz * w[1] > 0.98) { const d = (e.x - cx) * w[0] + (e.z - cz) * w[1]; if (d > -0.3 && d < 1.2) dg = Math.max(dg, d); }
      if (!dg) continue;
      N.on(x2, z2, w[0], w[1]); const px = x2 + w[1] * s, pz = z2 - w[0] * s;
      pipe(N, s, dg + OUT, y, yn, foot(px, pz), c); spots.push([cx, cz]); break;
    }
  }
}

export { gutters };
