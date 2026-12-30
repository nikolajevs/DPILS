import { GB } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { hb, obb, pip, rnd, sh } from '../core/util.js';
import { roofFace } from '../buildings/walls.js';
import { scene } from '../render/renderer.js';
import { terrainH } from '../world/terrain.js';
import { rest } from '../core/pause.js';
import { KIND, PATCH, SHUT, VARIANT, townGlass, townWall } from './town-material.js';
import { TOWN_DEEP, barsOf, panesOf, shopLit, townPass, townSides } from './town-houses.mjs';
import { cotDormer, cotRoof, cotTrim } from './town-cottage.js';
import { rowEnds, rowRoof, shopFrame, signMesh, streetExtra, streetTrim, zigzag } from './town-street.js';

/* ---------- the houses inside the fortress and on Rīgas iela, drawn from their descriptions (town-houses.mjs) ----------
   building() of src/buildings/buildings.js draws the roof and the inside of such a house with the rest of the city and
   leaves its walls to this module (townHouse); they are built with the fortress. A wall is a plane with its openings cut
   out, each with its reveal, its sashes set back in it and its trim; a base before it, string courses and a cornice
   round the house, mitred at the corners. A door the plan of the inside has (HOME) stands open near the eye as in any home of the
   city, the windows show the rooms behind them; the other doors are shut. */
const HOUSES = [];   // { T, ring, gb, plan, id } drawn by townWalls
const townHouse = h => HOUSES.push(h);
const OTHERS = [];   // { x, z, gb, draw }: more walls of the same materials (arsenal-walls.js), over the level gb
const townDraw = (x, z, gb, draw) => OTHERS.push({ x, z, gb, draw });

/* ---- the roof ----
   Every slope rises at one pitch from the eaves: over a plan of square corners that is the union of the hipped roofs of all
   the largest rectangles inside it. */
const near = (v, l) => { let b = 0; for (let i = 1; i < l.length; i++) if (Math.abs(l[i] - v) < Math.abs(l[b] - v)) b = i; return b; };
function wings(ring) {
  const o = obb(ring); if (!o) return null;
  const n = ring.length >> 1, uv = []; for (let i = 0; i < n; i++) { const x = ring[2 * i] - o.cx, z = ring[2 * i + 1] - o.cz; uv.push([x * o.ux + z * o.uz, -x * o.uz + z * o.ux]); }
  for (let i = 0; i < n; i++) { const a = uv[i], b = uv[(i + 1) % n], du = Math.abs(b[0] - a[0]), dv = Math.abs(b[1] - a[1]); if (Math.min(du, dv) > 0.45 && Math.min(du, dv) > 0.12 * Math.max(du, dv)) return null; }
  const lines = k => { const s = uv.map(p => p[k]).sort((a, b) => a - b), out = []; let g = [s[0]]; for (const v of s.slice(1)) { if (v - g[g.length - 1] > 0.7) { out.push(g.reduce((a, b) => a + b) / g.length); g = []; } g.push(v); } out.push(g.reduce((a, b) => a + b) / g.length); return out; };
  const U = lines(0), V = lines(1), W = (u, v) => [o.cx + u * o.ux - v * o.uz, o.cz + u * o.uz + v * o.ux];
  const inn = []; for (let i = 0; i + 1 < U.length; i++) { inn.push([]); for (let j = 0; j + 1 < V.length; j++) inn[i].push(pip(...W((U[i] + U[i + 1]) / 2, (V[j] + V[j + 1]) / 2), ring)); }
  const all = []; for (let i0 = 0; i0 + 1 < U.length; i0++) for (let i1 = i0; i1 + 1 < U.length; i1++) for (let j0 = 0; j0 + 1 < V.length; j0++) for (let j1 = j0; j1 + 1 < V.length; j1++) {
    let ok = true; for (let i = i0; i <= i1 && ok; i++) for (let j = j0; j <= j1 && ok; j++) ok = inn[i][j]; if (ok) all.push([i0, i1, j0, j1]); }
  const R = all.filter(a => !all.some(b => b !== a && b[0] <= a[0] && b[1] >= a[1] && b[2] <= a[2] && b[3] >= a[3])).map(([i0, i1, j0, j1]) => [U[i0], U[i1 + 1], V[j0], V[j1 + 1]]);
  return { o, W, R, lines: [U, V], near };
}
const MAT = { slate: 1, seam: 2, tile: 3, felt: 5 };
/* Draws the roof into b (the roofs of the tile, heights over the level of the house) and tells its shape for the walk
   (roofSet): slopes from the walls up to its top */
function townRoof(b, T, ring, seed) {
  if (T.cot) return cotRoof(b, T, ring, seed, wings(ring));   // a private house on its own plot
  const r = T.roof, ov = r.k === 'flat' ? 0.1 : T.cornice.p + 0.1, c = hb(r.c || '#85847e'), mat = MAT[r.m] ?? 1, w = r.k === 'flat' || r.row || mat === 5 && T.street ? null : wings(ring), sides = townSides(T, ring), ends = T.street ? [] : null;
  if (!w) return T.street ? rowRoof(b, T, ring, sides, mat, seed) : null;
  let most = 0; for (const [u0, u1, v0, v1] of w.R) most = Math.max(most, Math.min(u1 - u0, v1 - v0) / 2);
  const tan = Math.max(0.1, (r.top - T.H) / (most + ov)), { ux, uz } = w.o;
  const gable = (x, z) => r.k === 'gable' || sides.some(e => e.side && (e.side.gable || e.side.party) && Math.abs((x - e.x1) * e.nx + (z - e.z1) * e.nz) < 0.8 && (x - e.x1) * e.tx + (z - e.z1) * e.tz > 0 && (x - e.x1) * e.tx + (z - e.z1) * e.tz < e.L);
  for (const [u0, u1, v0, v1] of w.R) {
    const along = u1 - u0 >= v1 - v0, a = (along ? u1 - u0 : v1 - v0) / 2, h = (along ? v1 - v0 : u1 - u0) / 2, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    const P = (s, t, y) => { const q = along ? w.W(cu + s, cv + t) : w.W(cu + t, cv + s); return [q[0], y, q[1]]; }, yE = T.H + 0.02, yR = yE + (h + ov) * tan;
    const e = [-1, 1].map(s => { const q = P(s * a, 0, 0); return gable(q[0], q[2]); }), A = e.map(g => a + (g ? (ends ? 0.02 : Math.min(0.35, ov)) : ov)), rr = e.map((g, i) => (g ? A[i] : Math.max(0, a - h)));
    const dx = along ? ux : -uz, dz = along ? uz : ux;
    for (const t of [-1, 1]) {
      const m = P(0, t * h, 0), o = ends && gable(m[0], m[2]) ? 0.02 : ov, y = yE + (ov - o) * tan;   // no eaves over the house next door
      roofFace(b, [P(-A[0], t * (h + o), y), P(A[1], t * (h + o), y), P(rr[1], 0, yR), P(-rr[0], 0, yR)], dx, dz, c, mat, seed);
    }
    for (const i of [0, 1]) if (!e[i]) { const s = i ? 1 : -1; roofFace(b, [P(s * A[i], -(h + ov), yE), P(s * A[i], h + ov, yE), P(s * rr[i], 0, yR)], -dz, dx, c, mat, seed); } else if (ends) { const s = i ? 1 : -1; ends.push([P(s * a, -h, T.H), P(s * a, h, T.H), P(s * a, 0, yR - 0.05), null, dx * s, dz * s]); }
  }
  return { k: 3, tp: tan, e: T.H + ov * tan, y: r.top + 0.02, wt: T.H, wings: w, ov, ends };
}

/* ---- a wall ---- */
const archY = (h, s) => {   // the top of an opening at s
  const d = Math.abs(s - h.s); if (d >= h.hw || h.sh === 'rect') return h.ys;
  const H = h.y1 - h.ys; if (h.sh === 'round') return h.ys + H * Math.sqrt(Math.max(0, 1 - (d / h.hw) * (d / h.hw)));
  const R = (h.hw * h.hw + H * H) / (2 * h.hw); return h.ys + Math.sqrt(Math.max(0, R * R - (h.hw - R - d) * (h.hw - R - d)));
};
const steps = h => (h.sh === 'rect' ? 1 : h.hw > 1.2 ? 14 : 8);
// the solid parts [s0, s1, y0, y1] of a band of wall round its openings
function solid(s0, s1, y0, y1, holes) {
  const H = holes.filter(h => h.s + h.hw > s0 && h.s - h.hw < s1 && h.y1 > y0 && h.y0 < y1), xs = [...new Set([s0, s1, ...H.flatMap(h => [h.s - h.hw, h.s + h.hw])].filter(s => s >= s0 && s <= s1))].sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1]; if (b - a < 1e-4) continue; const m = (a + b) / 2; let y = y0;
    for (const h of H.filter(h => m > h.s - h.hw && m < h.s + h.hw).sort((p, q) => p.y0 - q.y0)) { if (h.y0 > y + 1e-3) out.push([a, b, y, Math.min(h.y0, y1)]); y = Math.max(y, h.y1); }
    if (y < y1 - 1e-3) out.push([a, b, y, y1]);
  }
  return out;
}
// the tone mapping of the game makes a paint read stronger than the photograph it was taken from
const tame = c => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return c.map(v => (l + (v - l) * 0.7) * 0.98); };
class Wall {
  constructor(B, G, e, off, m0, m1, H) { Object.assign(this, { B, G, e, off, m0, m1, H }); }
  // colour: [r, g, b], its kind and wear
  look(c, kind = 0, wear = 0, pal = 0) {
    if (kind > 7) { [kind, pal] = [VARIANT[kind], pal & 127 | 128]; } else if (kind > 2 && kind < 6) pal &= 127;   // a variant of a kind (town-material.js)
    return { c: tame(c), i: [kind * 32 + Math.round(Math.min(1, wear) * 31), Math.min(255, Math.round(this.H * 10)), pal] };
  }
  // a face of three or four points [s, d, y]; n its normal in the same frame
  face(P, n, k, f = 1) {
    const { e, B, off } = this, N = [e.tx * n[0] + e.nx * n[1], n[2], e.tz * n[0] + e.nz * n[1]], c = f === 1 ? k.c : sh(k.c, f), flat = Math.abs(n[2]) > 0.75, Q = [];
    const v = P.map(([s, d, y]) => { const x = e.x1 + e.tx * s + e.nx * d, z = e.z1 + e.tz * s + e.nz * d; Q.push([x, y, z]); return B.vert(x, y, z, N[0], N[1], N[2], c, off + s + (flat ? 0 : d), flat ? y + d : y, k.i[0], k.i[1], k.i[2]); });
    const [a, b, q] = Q, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = q[0] - a[0], wy = q[1] - a[1], wz = q[2] - a[2];
    const up = (uy * wz - uz * wy) * N[0] + (uz * wx - ux * wz) * N[1] + (ux * wy - uy * wx) * N[2] >= 0;
    for (let i = 1; i + 1 < v.length; i++) if (up) B.tri(v[0], v[i], v[i + 1]); else B.tri(v[0], v[i + 1], v[i]);
  }
  rect(s0, s1, y0, y1, d, k, f) { this.face([[s0, d, y0], [s1, d, y0], [s1, d, y1], [s0, d, y1]], [0, 1, 0], k, f); }
  // a flat top, and one with its middle open: a rim w wide
  rectTop(s0, s1, d0, d1, y, k) { this.face([[s0, d0, y], [s1, d0, y], [s1, d1, y], [s0, d1, y]], [0, 0, 1], k); }
  ring(s0, s1, d0, d1, w, y, k) { this.rectTop(s0, s1, d0, d0 + w, y, k); this.rectTop(s0, s1, d1 - w, d1, y, k); this.rectTop(s0, s0 + w, d0 + w, d1 - w, y, k); this.rectTop(s1 - w, s1, d0 + w, d1 - w, y, k); }
  // the plane d of the wall between the heights, its openings cut out
  plane(s0, s1, y0, y1, d, holes, k) {
    for (const [a, b, p, q] of solid(s0, s1, y0, y1, holes)) this.rect(a, b, p, q, d, k);
    for (const h of holes) if (h.sh !== 'rect' && h.y1 > y0 && h.ys < y1 && h.s >= s0 && h.s < s1) { const n = steps(h); for (let i = 0; i < n; i++) { const a = h.s - h.hw + 2 * h.hw * i / n, b = h.s - h.hw + 2 * h.hw * (i + 1) / n, ya = Math.max(y0, archY(h, a)), yb = Math.max(y0, archY(h, b)), t = Math.min(y1, h.y1); if (ya < t || yb < t) this.face([[a, d, Math.min(ya, t)], [b, d, Math.min(yb, t)], [b, d, t], [a, d, t]], [0, 1, 0], k); } }
  }
  // the sides of an opening from the plane d0 back to d1, between the heights y0 and y1
  reveal(h, d0, d1, k, y0 = h.y0, y1 = h.y1, sill = true) {
    const lo = Math.max(y0, h.y0), hi = Math.min(y1, h.ys);
    if (hi > lo) for (const q of [-1, 1]) this.face([[h.s + q * h.hw, d0, lo], [h.s + q * h.hw, d1, lo], [h.s + q * h.hw, d1, hi], [h.s + q * h.hw, d0, hi]], [-q, 0, 0], k, 0.92);
    if (sill && h.y0 >= y0) this.face([[h.s - h.hw, d0, h.y0], [h.s + h.hw, d0, h.y0], [h.s + h.hw, d1, h.y0], [h.s - h.hw, d1, h.y0]], [0, 0, 1], k);
    if (h.y1 > y1) return;
    const n = steps(h); for (let i = 0; i < n; i++) { const a = h.s - h.hw + 2 * h.hw * i / n, b = h.s - h.hw + 2 * h.hw * (i + 1) / n, ya = h.sh === 'rect' ? h.y1 : archY(h, a), yb = h.sh === 'rect' ? h.y1 : archY(h, b), l = Math.hypot(b - a, yb - ya);
      this.face([[a, d0, ya], [b, d0, yb], [b, d1, yb], [a, d1, ya]], [(yb - ya) / l, 0, -(b - a) / l], k, 0.8); }
  }
  // a box standing d0–d1 out of the wall; faces: front, left, right, top, bottom
  box(s0, s1, d0, d1, y0, y1, k, faces = 'flrtb') {
    if (faces.includes('f')) this.rect(s0, s1, y0, y1, d1, k);
    if (faces.includes('l')) this.face([[s0, d0, y0], [s0, d1, y0], [s0, d1, y1], [s0, d0, y1]], [-1, 0, 0], k, 0.95);
    if (faces.includes('r')) this.face([[s1, d0, y0], [s1, d1, y0], [s1, d1, y1], [s1, d0, y1]], [1, 0, 0], k, 0.95);
    if (faces.includes('t')) this.face([[s0, d0, y1], [s1, d0, y1], [s1, d1, y1], [s0, d1, y1]], [0, 0, 1], k);
    if (faces.includes('b')) this.face([[s0, d0, y0], [s1, d0, y0], [s1, d1, y0], [s0, d1, y0]], [0, 0, -1], k, 0.75);
  }
  // a moulding along the whole wall, mitred with those of its neighbours: prof [out of the wall, y] from below
  mould(prof, k, gaps = []) {
    if (this.row) for (const [s, q, on] of [[0, -1, this.row[0]], [this.e.L, 1, this.row[1]]]) if (on) for (let i = 1; i + 1 < prof.length; i++) this.face([0, i, i + 1].map(j => [s, prof[j][0], prof[j][1]]), [q, 0, 0], k, 0.9);   // cut off at the wall of the next house
    const L = this.e.L, ends = [[null, gaps.length ? gaps[0][0] : null]]; gaps.forEach((g, i) => ends.push([g[1], i + 1 < gaps.length ? gaps[i + 1][0] : null]));
    for (const [a, b] of ends) for (let i = 0; i + 1 < prof.length; i++) {
      const [d0, y0] = prof[i], [d1, y1] = prof[i + 1], l = Math.hypot(d1 - d0, y1 - y0); if (l < 1e-4) continue;
      const s0 = d => (a == null ? -this.m0 * d : a), s1 = d => (b == null ? L + this.m1 * d : b); if (s1(d0) - s0(d0) < 0.02) continue;
      this.face([[s0(d0), d0, y0], [s1(d0), d0, y0], [s1(d1), d1, y1], [s0(d1), d1, y1]], [0, (y1 - y0) / l, -(d1 - d0) / l], k, d1 > d0 ? 0.86 : 1);
    }
    for (const g of gaps) for (const [s, q] of [[g[0], 1], [g[1], -1]]) if (s >= 0 && s <= L) { const P = prof.map(([d, y]) => [s, d, y]); for (let i = 1; i + 1 < P.length; i++) this.face([P[0], P[i], P[i + 1]], [q, 0, 0], k, 0.9); }
  }
  // a ring round an arch: w wide, proud of the plane d; lo: it begins so much over the springing, on a string course
  arc(h, w, d, out, k, lo = 0) {
    const n = steps(h) + 2, H = h.y1 - h.ys, a0 = lo ? Math.asin(lo / (h.hw + w)) : 0, at = t => { const a = a0 + (Math.PI - 2 * a0) * t; return h.sh === 'pointed' ? null : [-Math.cos(a), Math.sin(a)]; };
    for (let i = 0; i < n; i++) {
      const p = at(i / n), q = at((i + 1) / n); if (!p) return;
      const I = r => [h.s + r[0] * h.hw, h.ys + r[1] * H], O = r => [h.s + r[0] * (h.hw + w), h.ys + r[1] * (H + w)], a = I(p), b = I(q), c = O(q), e = O(p), D = d + out;
      this.face([[a[0], D, a[1]], [b[0], D, b[1]], [c[0], D, c[1]], [e[0], D, e[1]]], [0, 1, 0], k);
      this.face([[e[0], d, e[1]], [c[0], d, c[1]], [c[0], D, c[1]], [e[0], D, e[1]]], [(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2], k, 0.95);
      this.face([[a[0], d, a[1]], [b[0], d, b[1]], [b[0], D, b[1]], [a[0], D, a[1]]], [-(p[0] + q[0]) / 2, 0, -(p[1] + q[1]) / 2], k, 0.7);
    }
  }
  // a keystone round s: half its width below and above, from y up by h
  wedge(s, y, w0, w1, h, d, out, k) {
    const D = d + out, t = y + h; this.face([[s - w0, D, y], [s + w0, D, y], [s + w1, D, t], [s - w1, D, t]], [0, 1, 0], k); this.face([[s - w0, d, y], [s + w0, d, y], [s + w0, D, y], [s - w0, D, y]], [0, 0, -1], k, 0.75); this.face([[s - w1, d, t], [s + w1, d, t], [s + w1, D, t], [s - w1, D, t]], [0, 0, 1], k);
    for (const q of [-1, 1]) this.face([[s + q * w0, d, y], [s + q * w0, D, y], [s + q * w1, D, t], [s + q * w1, d, t]], [q, 0, 0], k, 0.95);
  }
  // what closes an opening, on the plane d
  shut(h, d, what, c, o = {}) {
    const { e, G } = this, hh = (h.y1 - h.y0) / 2, m = (h.y0 + h.y1) / 2, arch = h.sh === 'rect' ? 0 : 1 + Math.round(30 * Math.max(0, Math.min(1, (h.ys - h.y0) / (h.y1 - h.y0))));
    const r = rnd(o.id | 0, Math.round(h.s * 7 + h.y0 * 31) & 1023), z = Math.floor(what < SHUT.shop ? r * 31.99 : shopLit(o.id | 0) ? 12 + r * 19.99 : r * 11.99) + 32 * Math.round(7 * (o.lit || 0)), v = [];   // the front of a shop: lit from 12 on (townGlass)
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(G.vert(e.x1 + e.tx * (h.s + i * h.hw) + e.nx * d, m + j * hh, e.z1 + e.tz * (h.s + i * h.hw) + e.nz * d, e.nx, 0, e.nz, c, -i * h.hw, j * hh, (o.n || 1) + (o.open ? 8 : 0) + 16 * what + (o.bar ? 128 : 0), arch, z));
    G.tri(v[0], v[2], v[1]); G.tri(v[0], v[3], v[2]);
  }
}

const palette = [];
function patchOf(T) {   // the colour under the render: its place in the uniform of the material
  const key = T.patch || '#a39a8c'; let i = palette.indexOf(key); if (i < 0) { i = palette.push(key) - 1; const c = hb(key).map(v => Math.pow(v / 255, 2.2)); if (i < PATCH.length) PATCH[i].set(...c); }
  return Math.min(i, PATCH.length - 1) + (T.street ? 64 : 0) + (T.under === 'brick' ? 128 : 0);
}
const ZINC = hb('#7f8486'), IRON = hb('#2c2b2a'), CONC = hb('#8d8a84'), DOOR = '#5a4a3c';

function townWalls1({ T, ring, gb, plan, id }, B, G, roof) {
  const E = townSides(T, ring), n = E.length, pal = patchOf(T), wear = T.wear ?? 0.2, base = { h: 0, p: 0.05, c: '#7c766d', k: 'plain', ...T.base }, win = { p: 2, c: '#d8d4c8', ...T.win }, lit = T.lit ?? 0.3;
  const kindOf = k => (k === 'rust' ? KIND.scored : k === 'plain' ? KIND.render : KIND[k] ?? KIND.render);
  let off = (id * 7.31) % 50; const pass = townPass(T, ring);
  for (let i = 0; i < n; i++) {
    const e = E[i], p = E[(i + n - 1) % n], q = E[(i + 1) % n], side = e.side || {}; if (e.L < 0.05) continue;
    const turn = (a, b) => { const cr = a.tx * b.tz - a.tz * b.tx, dt = a.tx * b.tx + a.tz * b.tz; return Math.max(-2, Math.min(2, cr / (1 + dt + 1e-6))); };
    const row = T.street ? [p.side?.party === 1, q.side?.party === 1] : null;   // the party walls of a house in a row: its mouldings end there
    const W = new Wall(B, G, e, off, row && row[0] ? 0 : turn(p, e), row && row[1] ? 0 : turn(e, q), T.H), at = u => e.at ? e.at(u) : e.L - u; off += e.L; W.row = row;
    const wall = W.look(hb(side.wall || T.wall), T.k ? kindOf(T.k) : T.brick || side.brick ? KIND.brick : KIND.render, side.wear ?? wear, pal), trimC = c => W.look(hb(c || side.trimC || T.trimC || T.cornice.c), KIND.render, wear * 0.45, pal & 127);
    const bs = { ...base, ...side.base }, baseL = W.look(hb(bs.c), kindOf(bs.k), wear * (T.street ? 0.3 : 0.8), pal);
    let foot = 0; for (let k = 0; k <= Math.ceil(e.L / 5); k++) { const s = e.L * k / Math.ceil(e.L / 5); foot = Math.min(foot, terrainH(e.x1 + e.tx * s, e.z1 + e.tz * s) - gb); } foot -= 0.35;
    if (side.party === 1) { W.rect(0, e.L, foot, T.H, 0, wall); continue; }
    // the openings: the doors of the plan where it has them, the others as described
    const doors = plan ? plan.doors.filter(d => d.edge === i) : [], holes = [], niches = [];
    for (const d of doors) holes.push({ k: 'door', plan: d, s: d.s, hw: d.w / 2, y0: d.lo ?? plan.yb, y1: plan.yb + d.ht, ys: plan.yb + d.ht, sh: 'rect' });
    for (const o of e.open) {
      const d = doors.find(d => Math.abs(d.s - o.s) < d.w / 2 + o.hw && o.y0 < plan.yb + d.ht && o.y1 > (d.lo ?? plan.yb));
      if (d) { const H = holes.find(h => h.plan === d); if (o.k === 'door') { H.c = o.c; H.trim = o.trim; H.tc = o.tc; H.glass = o.glass; } continue; }
      if (o.s - o.hw < 0.05 || o.s + o.hw > e.L - 0.05) continue;
      if (o.ring) { const [w, y0, y1, fill] = o.ring, hw = w / 2, N = { s: o.s, hw, y0, y1, ys: Math.max(y0, y1 - hw), sh: 'round', k: 'niche', tc: o.tc, fill, key: (o.trim || []).includes('akey') }; if (!niches.some(m => Math.abs(m.s - N.s) < 0.5 && Math.abs(m.y0 - N.y0) < 0.5)) niches.push(N); }
      holes.push(o);
    }
    if (pass) {   // the driveway through the house: open in the walls it crosses, its own walls and ceiling
      const [a, b] = [0, 1].map(k => { const p = pass.P[k], q = pass.P[3 - k], dx = q[0] - p[0], dz = q[1] - p[1], den = dx * e.nx + dz * e.nz; if (Math.abs(den) < 0.5 * pass.D) return NaN; const t = ((e.x1 - p[0]) * e.nx + (e.z1 - p[1]) * e.nz) / den; return (p[0] + dx * t - e.x1) * e.tx + (p[1] + dz * t - e.z1) * e.tz; });
      const s0 = Math.max(0, Math.min(a, b)), s1 = Math.min(e.L, Math.max(a, b));   // the outline may break in the middle of it
      if (s1 - s0 > 0.05) {
        const k = W.look(hb('#8d8880'), KIND.render, wear, pal), D = pass.D / 2, h = pass.h; holes.push({ k: 'pass', s: (s0 + s1) / 2, hw: (s1 - s0) / 2, y0: -9, y1: h, ys: h, sh: 'rect' });   // each of the two walls draws the half of it nearer to it
        for (const [s, q] of [[s0, 1], [s1, -1]]) if (s > 0 && s < e.L) W.face([[s, bs.p, foot], [s, -D, foot], [s, -D, h], [s, bs.p, h]], [q, 0, 0], k, 0.8);
        W.face([[s0, bs.p, h], [s1, bs.p, h], [s1, -D, h], [s0, -D, h]], [0, 0, -1], k, 0.6);
      }
    }
    for (const h of holes) h.niche = niches.find(m => Math.abs(m.s - h.s) < m.hw && h.y0 >= m.y0 - 0.05 && (h.y0 + h.y1) / 2 < m.y1) || null;
    const cuts = [...niches, ...holes.filter(h => !h.niche)];
    // parts of the wall in another colour, some standing out of it: each is cut out of the wall and drawn on its own plane
    const paints = (side.paint || []).map(([a, b, lo, hi, c, out = 0, kind = 'render']) => { const p = at(a), q = at(b); return { s: (p + q) / 2, hw: Math.abs(p - q) / 2, y0: lo < 0 ? -9 : lo, y1: hi, ys: hi, sh: 'rect', out, look: W.look(hb(c), kindOf(kind), wear * 0.5, pal) }; });
    const paintAt = h => paints.find(p => Math.abs(h.s - p.s) < p.hw && h.y0 > p.y0 - 0.02 && h.y1 < p.y1 + 0.02);
    // the base, the wall over it, the gable
    const top = side.H || T.H, bh = Math.min(bs.h, top);
    if (bh > foot + 0.1) {
      W.plane(-W.m0 * bs.p, e.L + W.m1 * bs.p, foot, bh, bs.p, cuts, baseL);
      const g = cuts.filter(h => h.y0 < bh && h.y1 > bh).sort((a, b) => a.s - b.s).map(h => [h.s - h.hw, h.s + h.hw]); W.mould([[bs.p, bh], [0, bh + bs.p * 0.6]], baseL, g);
    }
    // the wall in its zones: the ground floor and the top storey may have colours of their own, a front may change its colour half-way
    const y00 = bh > foot + 0.1 ? bh : foot, gz = side.yard ? null : T.gf, tz = T.top, cut = side.split ? at(side.split[0]) : 0, tone = (c, k, w = 1) => (c ? W.look(hb(c), kindOf(k), (side.wear ?? wear) * w, pal) : null);
    const zones = [[cut, e.L, wall, tone(side.split?.[3] || side.gf || gz?.c, gz?.k, 0.4)]]; if (cut > 0) zones.push([0, cut, tone(side.split[1], side.split[4] || T.brick && 'brick') || wall, tone(side.split[2] || side.gf || gz?.c, gz?.k, 0.4)]);
    const high = tz && tone(tz.c), lookAt = (s, y) => { const p = paints.find(p => Math.abs(s - p.s) < p.hw && y > p.y0 && y < p.y1); if (p) return p.look; const z = zones.find(z => s >= z[0]) || zones[0]; return gz && y < gz.h ? z[3] : high && y > tz.h ? high : z[2]; };
    const flush = [...cuts, ...paints.filter(p => !p.out)];
    for (const [s0, s1, w, g] of zones) { const y1 = gz ? Math.max(y00, gz.h) : y00, y2 = high ? tz.h : top; if (y1 > y00) W.plane(s0, s1, y00, y1, 0, flush, g); W.plane(s0, s1, y1, y2, 0, flush, w); if (y2 < top) W.plane(s0, s1, y2, top, 0, flush, high); }
    for (const p of paints) { const lo = Math.max(p.y0, foot), l = p.s - p.hw, r = p.s + p.hw; W.plane(l, r, lo, p.y1, p.out, cuts, p.look); if (p.out) W.box(l, r, 0, p.out, lo, p.y1, p.look, 'lrtb'); }
    if (side.gable && roof) W.face([[0, 0, T.H], [e.L, 0, T.H], [e.L / 2, 0, T.H + (e.L / 2) * roof.tp + roof.ov * roof.tp]], [0, 1, 0], wall);
    // the niches of the arches, then each opening on its plane
    const NICHE = -0.13, rim = d => (d.y0 < bh ? bs.p : 0);
    for (const m of niches) { W.plane(m.s - m.hw, m.s + m.hw, m.y0, m.y1, NICHE, holes.filter(h => h.niche === m), m.fill ? W.look(hb(m.fill), KIND.render, wear * 0.7, pal) : wall); W.reveal(m, 0, NICHE, wall); W.arc(m, 0.24, 0, 0.07, trimC(m.tc)); if (m.key) W.wedge(m.s, m.y1 - 0.12, 0.2, 0.31, 1.02, 0, 0.15, trimC(m.tc)); }
    for (const h of holes) {
      if (h.k === 'pass') continue;
      const clad = h.niche ? null : paintAt(h), d0 = h.niche ? NICHE : clad ? clad.out : 0, frame = hb(h.c || win.c), o = { id, lit }, pl = h.y0 < bh && !h.niche && !clad, face = lookAt(h.s, (h.y0 + h.y1) / 2);
      const side1 = (k, d1) => { if (pl) { W.reveal(h, bs.p, d1, baseL, h.y0, Math.min(bh, h.y1)); if (h.y1 > bh) W.reveal(h, 0, d1, k, bh, h.y1, false); } else W.reveal(h, d0, d1, k); };
      if (h.k === 'blind') { const D = d0 - (h.d || 0.1); side1(face, D); W.plane(h.s - h.hw, h.s + h.hw, h.y0, h.y1, D, [], h.fill ? W.look(hb(h.fill), 0, wear, pal) : face); }
      else if (h.k === 'board') { side1(face, d0 - 0.12); W.shut(h, d0 - 0.12, SHUT.boards, hb(h.c || '#7d6f5d'), o); }
      else if (h.k === 'door') {
        const deep = -TOWN_DEEP; side1(face, deep); W.shut(h, deep, h.glass ? SHUT.glassDoor : SHUT.door, hb(h.c || DOOR), { ...o, n: 2 * h.hw > 1.15 ? 2 : 1, open: !!h.plan });
        const g = terrainH(e.x1 + e.tx * h.s + e.nx * 0.6, e.z1 + e.tz * h.s + e.nz * 0.6) - gb; if (!h.plan && h.y0 > g + 0.2) stairs(W, h, foot, bs.p, Math.min(g, 0));
      } else {
        const cellar = h.k === 'cellar', deep = d0 - (cellar ? 0.16 : h.niche ? TOWN_DEEP + NICHE : TOWN_DEEP), room = plan && plan.wins.some(w => w.edge === i && Math.abs((w.s0 + w.s1) / 2 - h.s) < 0.05 && Math.abs(w.y0 - h.y0) < 0.05);
        side1(cellar ? baseL : face, deep);
        W.shut(h, deep, cellar ? SHUT.cellar : h.shop ? SHUT.shop : SHUT.window, frame, { ...o, n: cellar ? 1 : panesOf(T, h), open: !!room, bar: !cellar && !h.shop && barsOf(T, h) }); if (h.shop) shopFrame(W, h, deep, h.c || win.c, panesOf(T, h));
        if (h.g || cellar) W.shut(h, (pl ? bs.p : d0) - 0.05, SHUT.bars, IRON, o);
        if (room && h.sh !== 'rect') lining(W, h, wall);
        if (!cellar && !h.niche && h.k === 'win' && !(h.trim || []).some(t => t === 'frame' || t === 'pils')) W.box(h.s - h.hw - 0.05, h.s + h.hw + 0.05, 0, 0.06, h.y0 - 0.05, h.y0, W.look(ZINC, KIND.plain), 'ft');
      }
      for (const t of h.trim || T.trim || []) if (h.k !== 'blind' || h.trim) { const d = pl ? bs.p : d0, k = trimC(h.tc); if (!streetTrim(W, h, t, d, k)) trim(W, h, t, d, k); }
    }
    // courses, piers, the cornice
    for (const [y, hh, p, c] of [...(side.yard ? [] : T.bands || []), ...(side.bands || [])]) { const g = [...cuts].filter(h => h.y0 < y + hh - 0.02 && h.y1 > y + 0.02).sort((a, b) => a.s - b.s).map(h => [h.s - h.hw, h.s + h.hw]); W.mould([[0, y], [p, y + 0.03], [p, y + hh - 0.04], [0, y + hh]], c ? W.look(hb(c), KIND.render, wear * 0.6, pal & 127) : trimC(), g); }
    const C = T.cornice, y = top, h = C.h, pr = C.p, cl = W.look(hb(C.c), KIND.render, wear * 0.4, pal & 127);
    if (h > 0 && !side.gable) W.mould([[0, y - h], [pr * 0.18, y - h + 0.03], [pr * 0.2, y - h * 0.62], [pr * 0.5, y - h * 0.42], [pr * 0.55, y - h * 0.3], [pr * 0.96, y - h * 0.22], [pr, y - 0.05], [pr, y], [pr + 0.1, y + 0.02]], cl);
    if (C.br && !side.yard) for (let j = 0, m = Math.max(1, Math.round(e.L / 0.52)); j < m; j++) { const s = e.L * (j + 0.5) / m; W.box(s - 0.06, s + 0.06, 0, pr * 0.72, y - h * 0.66, y - h * 0.3, cl, 'flrb'); }   // on brackets
    if (side.zig) zigzag(W, e.L, side.zig, 3.6, T, wear, pal);
    if (side.pier) { const [hw, y0, y1, out, kind] = side.pier, k0 = kind ? W.look(hb(side.wall || T.wall), kindOf(kind), side.wear ?? wear, pal) : wall; for (let k = 0; k + 1 < e.bays.length; k++) if (kind || (e.bays[k][1] === 'p' && e.bays[k + 1][1] === 'p')) { const s = (e.bays[k][0] + e.bays[k + 1][0]) / 2, w = kind ? hw : Math.min(hw, (e.bays[k + 1][0] - e.bays[k][0]) / 2) * 0.42; W.box(s - w, s + w, 0, out, y0, y1, k0, 'flrt'); } }
    for (const u of side.pipes || []) { const s = at(u), d = bs.p + 0.05, z = W.look(ZINC, KIND.plain); W.box(s - 0.055, s + 0.055, d, d + 0.11, 0.25, top - h - 0.1, z, 'flr'); W.box(s - 0.12, s + 0.12, d - 0.05, d + 0.2, top - h - 0.35, top - h - 0.02, z); W.face([[s - 0.055, d + 0.11, top - h], [s + 0.055, d + 0.11, top - h], [s + 0.055, pr + 0.08, top - 0.06], [s - 0.055, pr + 0.08, top - 0.06]], [0, 0.7, -0.7], z); }
    for (const x of side.x || []) if (!streetExtra(W, x, at(x[1]), { T, wear, pal })) extra(W, x, at, { foot, wall, trimC, T, wear, pal, bs });
  }
}
// steps up to a door that stays shut
function stairs(W, h, foot, d, g) { const k = W.look(CONC, KIND.plain), up = h.y0 - g, n = Math.max(1, Math.round((up - 0.02) / 0.17)); for (let i = 0; i < n; i++) W.box(h.s - h.hw - 0.25, h.s + h.hw + 0.25, 0, d + 0.3 * (i + 1), foot, h.y0 - i * up / n, k, 'flrt'); }
// behind the corners of an arched window one looks through from the room: they are closed on the inside
function lining(W, h, k) { const n = steps(h); for (let i = 0; i < n; i++) { const a = h.s - h.hw + 2 * h.hw * i / n, b = h.s - h.hw + 2 * h.hw * (i + 1) / n; W.face([[a, -0.03, archY(h, a)], [b, -0.03, archY(h, b)], [b, -0.03, h.y1], [a, -0.03, h.y1]], [0, -1, 0], k); } }
function trim(W, h, t, d, k) {
  const { s, hw, y0, y1, ys } = h, top = h.sh === 'rect' ? y1 : ys;
  if (t === 'frame' || t === 'arc') {
    const w = 0.16, o = 0.05; for (const q of [-1, 1]) W.box(q < 0 ? s - hw - w : s + hw, q < 0 ? s - hw : s + hw + w, d, d + o, y0 - (t === 'frame' ? 0.02 : 0), top, k, 'flr');
    if (h.sh === 'rect') W.box(s - hw - w, s + hw + w, d, d + o, y1, y1 + w, k); else W.arc(h, w, d, o, k);
    if (t === 'frame') W.box(s - hw - w - 0.05, s + hw + w + 0.05, d, d + 0.1, y0 - 0.12, y0 - 0.02, k);
  } else if (t === 'sill') W.box(s - hw - 0.14, s + hw + 0.14, d, d + 0.11, y0 - 0.14, y0 - 0.01, k);
  else if (t === 'key') W.wedge(s, y1 - 0.03, 0.13, 0.2, 0.45, d, 0.09, k);
  else if (t === 'akey' && !h.niche) W.wedge(s, y1 - 0.12, 0.2, 0.31, 1.0, d, 0.15, k);
  else if (t === 'hood') { W.box(s - hw - 0.12, s + hw + 0.12, d, d + 0.06, y1 + 0.02, y1 + 0.24, k, 'flrb'); W.box(s - hw - 0.24, s + hw + 0.24, d, d + 0.2, y1 + 0.24, y1 + 0.36, k); }
  else if (t === 'ped') { W.box(s - hw - 0.24, s + hw + 0.24, d, d + 0.18, y1 + 0.2, y1 + 0.3, k); W.face([[s - hw - 0.2, d + 0.08, y1 + 0.3], [s + hw + 0.2, d + 0.08, y1 + 0.3], [s, d + 0.08, y1 + 0.3 + (hw + 0.2) * 0.42]], [0, 1, 0], k); for (const q of [-1, 1]) W.face([[s + q * (hw + 0.24), d, y1 + 0.3], [s + q * (hw + 0.24), d + 0.2, y1 + 0.3], [s, d + 0.2, y1 + 0.34 + (hw + 0.24) * 0.42], [s, d, y1 + 0.34 + (hw + 0.24) * 0.42]], [q * 0.39, 0, 0.92], k); }
  else if (t === 'portal') {   // a pilaster on each side, a beam over them and a pediment
    const y = y1 + 0.18, w = hw + 0.62; for (const q of [-1, 1]) { const a = s + q * (hw + 0.34); W.box(a - 0.2, a + 0.2, d, d + 0.2, Math.max(0, y0 - 0.1), y, k, 'flr'); W.box(a - 0.26, a + 0.26, d, d + 0.27, y - 0.22, y, k); }
    W.box(s - w, s + w, d, d + 0.24, y, y + 0.34, k, 'flrb'); W.box(s - w - 0.14, s + w + 0.14, d, d + 0.42, y + 0.34, y + 0.46, k);
    const rise = (w + 0.14) * 0.4, Y = y + 0.46; W.face([[s - w, d + 0.2, Y], [s + w, d + 0.2, Y], [s, d + 0.2, Y + rise - 0.05]], [0, 1, 0], k);
    for (const q of [-1, 1]) { const a = s + q * (w + 0.18), n = [q * 0.37, 0, 0.93]; W.face([[a, d, Y + 0.13], [a, d + 0.44, Y + 0.13], [s, d + 0.44, Y + rise + 0.16], [s, d, Y + rise + 0.16]], n, k); W.face([[a, d + 0.44, Y], [s, d + 0.44, Y + rise], [s, d + 0.44, Y + rise + 0.16], [a, d + 0.44, Y + 0.13]], [0, 1, 0], k); W.face([[a, d + 0.2, Y], [a, d + 0.44, Y], [s, d + 0.44, Y + rise], [s, d + 0.2, Y + rise]], [-n[0], 0, -n[2]], k, 0.75); }
  } else if (t === 'imp') for (const q of [-1, 1]) W.box(q < 0 ? s - hw - 0.34 : s + hw - 0.03, q < 0 ? s - hw + 0.03 : s + hw + 0.34, d, d + 0.09, ys - 0.2, ys, k);
}
function extra(W, x, at, { foot, wall, T, wear, pal, bs }) {
  const [what, u, ...a] = x, s = at(u), plain = c => W.look(hb(c), KIND.plain);
  if (what === 'canopy') { const [y, w, depth, c = '#6d6a66'] = a, k = plain(c); W.box(s - w / 2, s + w / 2, 0, depth, y, y + 0.13, k); for (const q of [-1, 1]) W.face([[s + q * (w / 2 - 0.1), 0, y - 0.55], [s + q * (w / 2 - 0.1), 0.05, y - 0.55], [s + q * (w / 2 - 0.1), depth * 0.8, y], [s + q * (w / 2 - 0.1), 0, y]], [q, 0, 0], k); }
  else if (what === 'pil') { const [w, y0, y1, p, c] = a; W.box(s - w / 2, s + w / 2, 0, p, y0, y1, c ? W.look(hb(c), KIND.render, wear * 0.6, pal) : wall, 'flrt'); }
  else if (what === 'quoin') {   // blocks, a long one over a short one; at a corner they reach round it
    const [w, y0, y1, p, c] = a, k = W.look(hb(c), KIND.render, wear * 0.6, pal & 127), L = W.e.L, n = Math.round((y1 - y0) / 0.44);
    for (let i = 0; i < n; i++) { const l = i % 2 ? w * 0.62 : w, lo = y0 + (y1 - y0) * i / n, hi = y0 + (y1 - y0) * (i + 1) / n - 0.025, [s0, s1] = s < 1 ? [-p, l] : s > L - 1 ? [L - l, L + p] : [s - l / 2, s + l / 2]; W.box(s0, s1, 0, p, lo, hi, k, 'flrt'); }
  } else if (what === 'block') { const [w, y0, y1, d0, d1, c, kind] = a; W.box(s - w / 2, s + w / 2, d0, d1, y0 <= 0 ? foot : y0, y1, W.look(hb(c || T.wall), KIND[kind] ?? KIND.render, wear * 0.7, pal)); }
  else if (what === 'steps') {   // an outside stair along the wall up to a door of the first floor, on a wall of brick
    const [w, len, to, y1 = 2.6] = a, k = W.look(hb('#8f5a49'), KIND.brick), c = plain('#8d8a84'), n = Math.round(y1 / 0.18), run = Math.min(len, n * 0.3), dir = to === 'left' ? 1 : -1, d0 = bs.p, d1 = d0 + w;   // left as seen from the street: s grows to the left
    W.box(s - 1.1, s + 1.1, 0, d1, foot, y1 - 0.02, k, 'flr'); W.box(s - 1.15, s + 1.15, 0, d1 + 0.05, y1 - 0.12, y1, c);
    for (let i = 0; i < n; i++) { const p = s + dir * (1.1 + run * i / n), q = s + dir * (1.1 + run * (i + 1) / n), y = y1 * (1 - (i + 1) / n); if (y > 0.05) W.box(Math.min(p, q), Math.max(p, q), 0, d1, foot, y, k, 'f'); W.box(Math.min(p, q), Math.max(p, q), 0, d1 + 0.04, y - 0.05, y + 0.02, c, 'flrt'); }
  }
}
// chimneys and dormers, on the slopes of the roof
function townTop({ T, ring, id }, B, G, roof) {
  if (!roof) return; if (roof.ends) rowEnds(B, roof, T, patchOf(T));
  if (roof.cot) cotTrim(T, roof, e => new Wall(B, G, e, 0, 0, 0, T.H), (W, c, k) => W.look(hb(c), KIND[k] ?? KIND.render, T.wear ?? 0.2, patchOf(T)), id);
  if (!roof.wings) return;
  const { o, R, W: at } = roof.wings, r = T.roof, info = (kind, wear = 0) => [kind * 32 + Math.round(wear * 31), 255, 0], E = townSides(T, ring);
  const yAt = roof.hAt || ((x, z) => { let d = Infinity; for (const e of E) { const s = Math.max(0, Math.min(e.L, (x - e.x1) * e.tx + (z - e.z1) * e.tz)); d = Math.min(d, Math.hypot(x - e.x1 - e.tx * s, z - e.z1 - e.tz * s)); } return Math.min(roof.y, roof.e + d * roof.tp); }), rise1 = roof.slope || roof.tp, foot = roof.hAt ? T.H : roof.e;
  const quad = (P, n, c, i, uv) => { const v = P.map((p, k) => B.vert(p[0], p[1], p[2], n[0], n[1], n[2], c, uv[k][0], uv[k][1], i[0], i[1], i[2])), a = P[0]; let turn = 0;   // which way it goes round, by all its triangles: the first may be a mere line
    for (let k = 1; k + 1 < v.length; k++) { const b = P[k], q = P[k + 1], X = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], Y = [q[0] - a[0], q[1] - a[1], q[2] - a[2]]; turn += (X[1] * Y[2] - X[2] * Y[1]) * n[0] + (X[2] * Y[0] - X[0] * Y[2]) * n[1] + (X[0] * Y[1] - X[1] * Y[0]) * n[2]; }
    for (let k = 1; k + 1 < v.length; k++) if (turn >= 0) B.tri(v[0], v[k], v[k + 1]); else B.tri(v[0], v[k + 1], v[k]); };
  const block = (x, z, a, b, y0, y1, c, i, top = true) => {
    const P = (u, v, y) => [x + o.ux * u * a - o.uz * v * b, y, z + o.uz * u * a + o.ux * v * b];
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = u ? [P(u, -1, y0), P(u, 1, y0), P(u, 1, y1), P(u, -1, y1)] : [P(-1, v, y0), P(1, v, y0), P(1, v, y1), P(-1, v, y1)], w = u ? b : a; quad(q, [o.ux * u - o.uz * v, 0, o.uz * u + o.ux * v], c, i, [[-w, y0], [w, y0], [w, y1], [-w, y1]]); }
    if (top) quad([P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1)], [0, 1, 0], c, i, [[-a, -b], [a, -b], [a, b], [-a, b]]);
  };
  const chim = (x, z, L, w, h, c) => { const y = yAt(x, z), brick = !c || c === 'brick', k = hb(brick ? '#a2604a' : c), i = info(brick ? KIND.brick : KIND.render, 0.35); block(x, z, L / 2, w / 2, y - 1.2, y + h, k, i, false); block(x, z, L / 2 + 0.07, w / 2 + 0.07, y + h - 0.28, y + h - 0.12, k, i); block(x, z, L / 2 + 0.03, w / 2 + 0.03, y + h - 0.12, y + h, k, i); block(x, z, L / 2 - 0.12, w / 2 - 0.12, y + h, y + h + 0.02, hb('#191715'), info(KIND.plain)); };
  if (r.chim && r.chim.length) for (const c of r.chim) chim(...c);
  else if (r.chim !== 0) R.forEach(([u0, u1, v0, v1], k) => {   // not measured: stacks beside the ridge, every fifteen metres or so
    const along = u1 - u0 >= v1 - v0, len = along ? u1 - u0 : v1 - v0, wid = along ? v1 - v0 : u1 - u0, m = Math.floor((len - wid * 0.8) / 15); if (wid < 7) return;
    for (let j = 0; j < m; j++) { const t = (j + 0.5) / m * (len - wid * 0.8) - (len - wid * 0.8) / 2 + (rnd(id, 310 + k * 9 + j) - 0.5) * 4, q = (rnd(id, 330 + k * 9 + j) < 0.5 ? -1 : 1) * 0.9, [x, z] = along ? at((u0 + u1) / 2 + t, (v0 + v1) / 2 + q) : at((u0 + u1) / 2 + q, (v0 + v1) / 2 + t); chim(x, z, 0.7 + 0.6 * rnd(id, 350 + k * 9 + j), 0.62, 1.5, rnd(id, 370 + k * 9 + j) < 0.35 ? '#b9b1a2' : 'brick'); }
  });
  for (const [x, z, kind, w = 1.7, wc] of r.dorm || []) {
    let e = null, bd = 9; for (const q of E) { const d = Math.abs((x - q.x1) * q.nx + (z - q.z1) * q.nz), s = (x - q.x1) * q.tx + (z - q.z1) * q.tz; if (s > 0 && s < q.L && d < bd) { bd = d; e = { q, s }; } } if (!e) continue;
    const { q, s } = e, d0 = 1.1, y0 = foot + d0 * rise1, hw = w / 2, P = (a, d, y) => [q.x1 + q.tx * (s + a) - q.nx * d, y, q.z1 + q.tz * (s + a) - q.nz * d], c = hb(r.c || '#85847e'), rise = kind === 'round' ? hw : hw * 0.75, back = (rise + 0.4) / rise1, wood = hb('#4d4238'), M = 10;
    if (kind === 'box') { cotDormer(q, s, w, { hAt: yAt, top: roof.y, wall: hb(wc || T.wall), kind: info(wc ? KIND.boards : KIND[T.k] ?? KIND.render), roof: c, plain: info(KIND.plain) }, quad); continue; }
    const prof = Array.from({ length: kind === 'round' ? M + 1 : 3 }, (_, k) => { if (kind !== 'round') return [(k - 1) * hw, k === 1 ? rise : 0]; const a = Math.PI * k / M; return [-Math.cos(a) * hw, Math.sin(a) * rise]; });
    quad([P(-hw, d0, y0 - 0.1), P(hw, d0, y0 - 0.1), P(hw, d0, y0 + 0.35), P(-hw, d0, y0 + 0.35)], [q.nx, 0, q.nz], wood, info(KIND.boards), [[0, 0], [w, 0], [w, 0.4], [0, 0.4]]);
    for (let k = 0; k + 1 < prof.length; k++) { const [a, h0] = prof[k], [b, h1] = prof[k + 1], l = Math.hypot(b - a, h1 - h0), nn = [-(h1 - h0) / l, (b - a) / l];
      quad([P(a, d0, y0 + 0.35), P(b, d0, y0 + 0.35), P(b, d0, y0 + 0.35 + h1), P(a, d0, y0 + 0.35 + h0)], [q.nx, 0, q.nz], wood, info(KIND.boards), [[a, 0], [b, 0], [b, h1], [a, h0]]);
      const g = 1.1; quad([P(a * g, d0 - 0.15, y0 + 0.35 + h0 * g), P(b * g, d0 - 0.15, y0 + 0.35 + h1 * g), P(b * g, d0 + back, y0 + 0.35 + h1 * g), P(a * g, d0 + back, y0 + 0.35 + h0 * g)], [q.tx * nn[0], nn[1], q.tz * nn[0]], c, info(KIND.plain), [[a, 0], [b, 0], [b, back], [a, back]]); }
    for (const e of [-1, 1]) quad([P(e * hw, d0, y0), P(e * hw, d0 + back, y0), P(e * hw, d0 + back, y0 + 0.36), P(e * hw, d0, y0 + 0.36)], [q.tx * e, 0, q.tz * e], wood, info(KIND.boards), [[0, 0], [back, 0], [back, 0.4], [0, 0.4]]);
  }
}

// the walls of all described houses, and those of townDraw: two meshes for each square of the fortress
const CELL = 240, STAT = { houses: 0, tris: 0 };
async function townWalls() {
  if (!HOUSES.length && !OTHERS.length) return;
  const cells = new Map(), M = [townWall(), townGlass()];
  const at = (x, z) => { const k = Math.floor(x / CELL) + ':' + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, c = [new GB(true), new GB(true)]); return c; };
  const over = (gb, draw) => {   // heights over the level gb; the same few points of the ground are asked for again and again
    const memo = new Map(), was = STATE.GBC;
    STATE.GBC = (x, y, z) => { const q = Math.round(x * 500) * 1e7 + Math.round(z * 500); let t = memo.get(q); if (t === undefined) memo.set(q, t = gb - terrainH(x, z)); return t; };
    try { draw(); } finally { STATE.GBC = was; }
  };
  for (const h of HOUSES) { await rest(); const c = at(h.ring[0], h.ring[1]); over(h.gb, () => { townWalls1(h, c[0], c[1], h.roof); townTop(h, c[0], c[1], h.roof); }); STAT.houses++; }
  for (const o of OTHERS) { await rest(); const c = at(o.x, o.z); over(o.gb, () => o.draw(c[0], c[1])); }
  for (const c of cells.values()) c.forEach((b, i) => { STAT.tris += b.ni / 3; const m = b.mesh(M[i]); if (!m) return; m.name = i ? 'town-glass' : 'town-wall'; m.castShadow = !i; m.receiveShadow = true; scene.add(m); });
  const s = signMesh(); if (s) scene.add(s);
  HOUSES.length = OTHERS.length = 0;
}

export { STAT as TOWN_STAT, Wall, patchOf, townDraw, townHouse, townRoof, townWalls };
