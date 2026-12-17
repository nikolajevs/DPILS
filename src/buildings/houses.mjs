/* ---------- the houses: one- and two-storey homes the game walks, climbs and shoots in ----------
   One plan for the page and for the game server, as for the warehouses (src/buildings/warehouses.mjs). A house of one
   or two storeys of the data (styles 0–5: plaster, brick, silicate brick, panels, modern, timber), not a shed, simple
   enough, is not a solid box but a home: walls WALL_T thick, a front door (a back door in a bigger house), the windows
   of its facade open where the facade atlas draws glass, a floor at the top of its plinth, a slab between the storeys
   with a flight of stairs up through it, partitions with doorways into rooms, and furniture for cover.

   The windows: the facade shader draws the panes of a bay from the mask of the atlas (src/render/textures.js) in the
   cell its hashes pick (src/render/materials.js); cellCol below is the same choice and WIN the glass of each cell of
   the atlas, so a window is open (a bullet, a grenade and a look pass it) exactly where the facade shows glass. Near
   the eye the shader does not draw that glass (fl 8), and the inside is seen through it (src/buildings/house-draw.js).

   Heights in the plan are over the floor (the top of the plinth: yb over the level the house stands at), the windows
   over that level (they follow the facade's storeys). houseOpen makes them absolute for buildingAt (whAt). */
import { WALL_T, area2, bboxOf, edgeN, footprints, hash, insetOk, obb, offsetRing, pip, rect } from './warehouses.mjs';
import { SER, serType } from './series-axes.mjs';
import { serWings } from './wings.mjs';
import { KIM_HOUSES } from './kimija.mjs';
import { mieraOf } from './passage-holes.mjs';

const SLAB = 0.22;                       // the slab between the storeys
const DOOR = { w: 1.0, h: 2.1 };
const RISE = 0.78;                       // the stairs: metres up a metre along (a steep stair of a private house)
const STAIR_W = 0.95;
// a block of flats (3–9 storeys): a stair cage at each entrance, two flights a storey turning on the landings
const RISE_B = 0.68, CAGE_W = 1.25, LANDING = 1.25, runB = fh => fh / RISE_B;
// the plinth and the bay of the styles (src/world/palette.js PLINTH_H, BAY): the page draws the facade by them
const PLINTH_H = [0.9, 0.8, 0.6, 0.7, 0.45, 0.5, 0.3, 0.15], BAY = [3.6, 3.4, 3.1, 3.2, 3.4, 3.0, 6.0, 4.0];
// the cadastre ids a landmark, a school, a shop or a standard block draws its own way (the page warns of each)
const HSKIP = new Set([
  4, 10, 11, 62, 90, 102, 166, 183, 187, 189,
  206, 224, 229, 236, 244, 250, 251, 269, 272, 277, 281, 285, 289, 310, 311, 497, 498, 505, 591, 593, 604,
  608, 671, 728, 752, 987, 1000, 1012, 1142, 1164, 1169, 1178, 1206, 1233, 1235, 1237, 1267, 1269, 1447, 1477,
  1710, 1739, 1802, 1803, 1848, 2317, 2346, 2443, 2446, 2848, 3034, 3310, 3367, 3408, 3712, 4067, 4347, 4355,
  4368, 4394, 4546, 4559, 4695, 4725, 4797, 4935, 5026, 5027, 5029, 5030, 5206, 5220, 5349, 5350, 6015, 6017,
  6222, 7927, 9078, 9583, 9598, 9599, 9600, 9605, 9606, 9608, 9611, 9624, 9625, 9638, 9639, 9642, 9643, 9644,
  9645, 9646, 9647, 9655, 9663, 16623, 17794
]);

// a block of Ķīmija (src/buildings/series.js kimOf: drawn from kimija.mjs as photographed, not hollow)
let KIMG = null;
function kimOf(outer) {
  if (!KIMG) { KIMG = new Map(); for (const r of KIM_HOUSES) { const k = Math.floor(r[0] / 20) * 100000 + Math.floor(r[1] / 20); let l = KIMG.get(k); if (!l) KIMG.set(k, l = []); l.push(r); } }
  const n = outer.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += outer[2 * i] / n; z += outer[2 * i + 1] / n; }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of KIMG.get((Math.floor(x / 20) + i) * 100000 + Math.floor(z / 20) + j) || []) if (Math.hypot(r[0] - x, r[1] - z) < 3) return r[3];
  return null;
}
/* A block of Ķīmija (series.js kimBuild draws it): hollow as a standard block of the series kimBuild picks, when it is one
   rectangle and its entrances' side is known (e, the bearing they face, in kimija.mjs: from the photographs, or the side
   with more paths, as kimBuild finds it). A block cut into wings (serWings): each wing planned as such a block, the
   entrances of each on the side of w in kimija.mjs (its sign by wing, the page found them by the paths), all of it one
   plan (kimWings) */
const KIM_TALL = { T: 1, N: 1 }, KIM_MODE = { G: 2, P: 2, W: 1, N: 2 }, KIM_STRIP = { R: 1, T: 1, T5: 1 }, BEARING = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
// the series of a wing (as kimBuild), the side of its entrances (0: unknown)
function kimType(K, fl, w) {
  const L = 2 * w.a, Dp = 2 * w.b; let type = K.t || (KIM_TALL[K.p] || fl >= 8 ? serType(9, L, Math.max(11, Math.min(17.5, Dp))) || 't9' : Dp >= 12.7 && KIM_MODE[K.p] ? 'p5' : 'k5');
  return fl < 8 && (type === 't9' || type === 'n9') ? 'k5' : type;
}
function kimEnt(K, w, wi) {
  if (K.w && K.w[wi]) return K.w[wi] === '+' ? 1 : -1;
  if (!K.e) return 0;
  const vx = -w.uz, vz = w.ux, want = BEARING[K.e], off = sv => { const b = (Math.atan2(vx * sv, -vz * sv) * 180 / Math.PI + 360) % 360; return Math.abs(((b - want) % 360 + 540) % 360 - 180); };
  return Math.min(off(-1), off(1)) >= 60 ? 0 : off(-1) < off(1) ? -1 : 1;
}
function kimPlan(id, rec, outer, K) {
  const so = obb(outer); if (!so) return null;
  const fl = K.fl || rec[5];
  if (so.fill < 0.9) return kimWings(id, outer, K, so, fl);
  const ent = kimEnt(K, so, 0); if (!ent) return null;
  const p = seriesPlan(id, outer, so, kimType(K, fl, so), fl, { ent, oth: 'B', strip: !!KIM_STRIP[K.p] }); if (p) p.kim = true;
  return p;
}
/* A block of wings: the plan of each wing on its own, then one plan of them all — the outline of the pieces, its doors
   and windows moved onto its sides (those inside it dropped: the joins), a wall twice as thick as the outer one where a
   wing meets another piece (the sections of a block are not open to each other), the rooms and the cages in the frame
   of the block (every wing lies along or across it). Null if a piece is lost, a door is inside, or the wings differ in
   the height of their floors */
function kimWings(id, outer, K, so, fl) {
  const parts = serWings(outer, so); if (!parts || !parts.ring) return null;
  let ring = parts.ring; if (area2(ring) < 0) { const n = ring.length >> 1, o = []; for (let i = 0; i < n; i++) o.push(ring[2 * (n - 1 - i)], ring[2 * (n - 1 - i) + 1]); ring = o; }
  const inner = offsetRing(ring, -WALL_T); if (!insetOk(ring, inner)) return null;
  const wings = parts.filter(p => !p.filler).map(p => p.o), plans = [];
  for (let wi = 0; wi < wings.length; wi++) {
    const w = wings[wi], ent = kimEnt(K, w, wi); if (!ent) return null;
    const P = seriesPlan(id, null, w, kimType(K, fl, w), fl, { ent, oth: 'B', strip: !!KIM_STRIP[K.p] }); if (!P || (plans.length && P.yb !== plans[0].yb)) return null;
    plans.push(P);
  }
  const n = ring.length >> 1, E = []; for (let i = 0; i < n; i++) { const [nx, nz, L] = edgeN(ring, i); E.push({ i, x1: ring[2 * i], z1: ring[2 * i + 1], tx: -nz, tz: nx, nx, nz, L }); }
  // the side of the outline an opening lies on: its edge, its s along it
  const onEdge = (x, z, nx, nz) => E.find(e => e.nx * nx + e.nz * nz > 0.99 && Math.abs((x - e.x1) * e.nx + (z - e.z1) * e.nz) < 0.05 && (x - e.x1) * e.tx + (z - e.z1) * e.tz > -0.05 && (x - e.x1) * e.tx + (z - e.z1) * e.tz < e.L + 0.05);
  const o = { cx: so.cx, cz: so.cz, ux: so.ux, uz: so.uz, a: so.a, b: so.b, fill: so.fill };
  const toB = (x, z) => [(x - o.cx) * o.ux + (z - o.cz) * o.uz, -(x - o.cx) * o.uz + (z - o.cz) * o.ux];
  const rectB = (w, q) => { const c = [[q[0], q[1]], [q[2], q[3]]].map(([u, v]) => toB(w.cx + w.ux * u - w.uz * v, w.cz + w.uz * u + w.ux * v)); return [Math.min(c[0][0], c[1][0]), Math.min(c[0][1], c[1][1]), Math.max(c[0][0], c[1][0]), Math.max(c[0][1], c[1][1])]; };
  const M = { id, house: true, block: true, ser: plans[0].ser, kim: true, ring, outer: ring, inner, h: Math.max(...plans.map(p => p.h)), yb: plans[0].yb, fh: plans[0].fh, floors: fl, ceil: plans[0].ceil, slab: SLAB,
    doors: [], wins: [], flights: [], holes: Array.from({ length: fl }, () => []), rails: [], parts: [], furn: [], rooms: [], cages: [], cor: null, pits: [], o };
  for (const P of plans) {
    const w = P.o, d0 = M.doors.length;
    for (const d of P.doors) { const e = onEdge(d.x, d.z, d.nx, d.nz); if (!e) return null; M.doors.push({ ...d, edge: e.i, s: (d.x - e.x1) * e.tx + (d.z - e.z1) * e.tz, o: w }); }
    for (const v of P.wins) { const m = (v.s0 + v.s1) / 2, e = onEdge(v.x1 + v.tx * m, v.z1 + v.tz * m, v.nx, v.nz); if (!e) continue;
      const sh = (v.x1 - e.x1) * e.tx + (v.z1 - e.z1) * e.tz; M.wins.push({ ...v, edge: e.i, x1: e.x1, z1: e.z1, s0: v.s0 + sh, s1: v.s1 + sh }); }
    for (const f of P.flights) M.flights.push(f.cage != null ? { ...f, cage: f.cage + d0 } : f);
    P.holes.forEach((h, k) => M.holes[k].push(...h)); M.rails.push(...P.rails); M.parts.push(...P.parts); M.furn.push(...P.furn); M.pits.push(...P.pits);
    for (const r of P.rooms) M.rooms.push({ ...r, q: rectB(w, r.q), bath: r.bath ? rectB(w, r.bath) : undefined });
    const W = CAGE_W + 0.06;
    for (const c of P.cages) { const sg = Math.sign(c.vf - c.vn) || 1, lu = c.du, lv = c.vf - sg * LANDING * 0.5; M.cages.push({ ...c, q: rectB(w, [c.du - W, c.v0, c.du + W, c.v1]), lp: [w.cx + w.ux * lu - w.uz * lv, w.cz + w.uz * lu + w.ux * lv] }); }
  }
  // the walls where a wing meets another piece: along each side of the wing's rectangle where the building goes on
  // beyond it, not where an earlier wing has its own already
  const inW = (w, x, z) => { const u = (x - w.cx) * w.ux + (z - w.cz) * w.uz, v = -(x - w.cx) * w.uz + (z - w.cz) * w.ux; return Math.abs(u) < w.a - 0.01 && Math.abs(v) < w.b - 0.01; };
  wings.forEach((w, wi) => {
    for (const [su, sv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = w.ux * su - w.uz * sv, nz = w.uz * su + w.ux * sv, tx = -nz, tz = nx, half = su ? w.b : w.a, dist = su ? w.a : w.b;
      const cx = w.cx + nx * dist, cz = w.cz + nz * dist, runs = []; let r0 = null, last = 0;   // (from the first point in to the last: never out past a corner)
      for (let t = -half + 0.05; t < half; t += 0.1) {
        const x = cx + tx * t + nx * 0.35, z = cz + tz * t + nz * 0.35, wall = pip(x, z, ring) && !wings.slice(0, wi).some(q => inW(q, x, z));
        if (wall) { if (r0 == null) r0 = t; last = t; } else if (r0 != null) { runs.push([r0, last]); r0 = null; }
      }
      if (r0 != null) runs.push([r0, last]);
      for (const [t0, t1] of runs) { if (t1 - t0 < 0.3) continue; const m = (t0 + t1) / 2;
        for (let f = 0; f < fl; f++) M.parts.push({ cx: cx + tx * m, cz: cz + tz * m, ux: tx, uz: tz, ha: (t1 - t0) / 2, hb: WALL_T, y0: f * M.fh, y1: f === fl - 1 ? fl * M.fh - 0.2 : (f + 1) * M.fh - SLAB, door: false }); }
    }
  });
  return M;
}
const prnd = (i, k) => hash(i * 7919 + k * 104729 + 13);   // src/core/util.js rnd: the page's seeds
// the hash of the facade shader (src/render/materials.js h12) in single precision
const F = Math.fround, fr = v => F(v - Math.floor(v));
function h12(px, py) {
  let a = fr(F(px * F(0.1031))), b = fr(F(py * F(0.1031))), c = a;
  const k = F(33.33), d = F(F(F(a * F(b + k)) + F(b * F(c + k))) + F(c * F(a + k)));
  a = F(a + d); b = F(b + d); c = F(c + d);
  return fr(F(F(a + b) * c));
}
// the column of the facade atlas the shader draws in the cell (cx, cy) of a wall: row the atlas row, sd the seed / 255
function cellCol(row, sd, cx, cy, shop) {
  const s97 = F(F(sd) * 97), hc = h12(F(cx + s97), F(cy + s97)), timber = row === 5 || row === 9;
  let col;
  if (row < 1.5) col = Math.floor(sd * 2.999);
  else if (row < 3.5) { col = hc < 0.2 + sd * 0.55 ? 2 : 0; if (row > 2.5 && sd < 0.3 && col < 1) col = 1; if (row < 2.5 && hc > 0.9) col = 1; }
  else if (row < 4.5) col = sd < 0.55 ? 0 : sd < 0.85 ? 1 : 2;
  else if (timber) col = hc < 0.25 ? 2 : sd < 0.5 ? 0 : 1;
  else if (row < 6.5) col = sd < 0.45 ? 0 : sd < 0.75 ? 2 : 1;
  else col = sd < 0.5 ? 0 : sd < 0.8 ? 2 : 1;   // 10: the concrete panels of the industry
  if (cy < 0.5) { if (shop && row < 4.5) col = 3; else if (timber && hc > 0.86) col = 3; else if ((row === 6 || row === 10) && hc > 0.8) col = 3; }
  return col;
}
// the glass of the cells of the atlas, in pixels of the 256 cell from its top left: [x0, y0, x1, y1] (the frames and
// the bars inside a window are kept in: a window is one opening); null — no window in the cell (a plain wall, a door)
const SHOP = [24, 68, 232, 248], TIMBER = [[98, 76, 158, 182], [98, 76, 158, 182], null, null];
const WIN = {
  0: [[86, 52, 170, 192], [86, 76, 170, 192], [86, 52, 170, 192], SHOP],
  1: [[88, 84, 168, 196], [88, 84, 168, 196], [76, 84, 176, 196], SHOP],
  2: [[63, 73, 193, 193], [117, 73, 203, 193], [61, 71, 195, 195], null],
  3: [[71, 83, 185, 189], [71, 83, 185, 189], [69, 81, 187, 191], null],
  4: [[72, 66, 184, 194], [56, 56, 200, 198], [6, 6, 250, 230], SHOP],
  5: TIMBER, 9: TIMBER,
  6: [[0, 32, 256, 70], null, [40, 24, 216, 64], null],   // steel sheet: a ribbon high up, plain, blocks with a window, a door
  10: [[0, 74, 256, 118], null, [28, 74, 228, 186], null]   // concrete panels: a ribbon, plain, a tall window of small panes, a gate
};
const S = 256;

// the frame of the box o: (u, v) of a world point and back
const toUV = (o, x, z) => [(x - o.cx) * o.ux + (z - o.cz) * o.uz, -(x - o.cx) * o.uz + (z - o.cz) * o.ux];
const toXZ = (o, u, v) => [o.cx + o.ux * u - o.uz * v, o.cz + o.uz * u + o.ux * v];
// the pieces [t0, t1] of the segment A–B (t from 0 at A to 1 at B) inside the ring r
function inRoom(r, A, B) {
  const ts = [0, 1], n = r.length >> 1, dx = B[0] - A[0], dz = B[1] - A[1];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = r[2 * j] - r[2 * i], ez = r[2 * j + 1] - r[2 * i + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue;
    const t = ((r[2 * i] - A[0]) * ez - (r[2 * i + 1] - A[1]) * ex) / den, u = ((r[2 * i] - A[0]) * dz - (r[2 * i + 1] - A[1]) * dx) / den; if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t); }
  ts.sort((p, q) => p - q); const out = [];
  for (let k = 0; k + 1 < ts.length; k++) { const a = ts[k], e = ts[k + 1]; if (e - a < 1e-4) continue; const m = (a + e) / 2; if (!pip(A[0] + dx * m, A[1] + dz * m, r)) continue; if (out.length && Math.abs(out[out.length - 1][1] - a) < 1e-4) out[out.length - 1][1] = e; else out.push([a, e]); }
  return out;
}
const overlap = (a, b, m) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;   // boxes [u0, v0, u1, v1]

/* The houses of the data: id → plan. B: the building records of citydata.js (C.b), dec: their ring decoder, holesOf: the
   footprint holes (passage-holes.mjs), rowOf(cx, cz): the facade family a photographed house is given (darba-houses.mjs
   darbaOf), fp: the footprints (warehouses.mjs). */
function housePlans(B, dec, holesOf, rowOf = null, fp = footprints(B, dec)) {
  const { all, other } = fp, plans = new Map();
  for (let id = 0; id < B.length; id++) {
    const rec = B[id]; if (!rec || rec[0] > 6 || (rec[6] & 4) || rec[2] !== 0 || HSKIP.has(id) || !all[id]) continue;
    const floors = Math.max(1, rec[5]);
    const rings = []; for (let k = 7; k < rec.length; k++) if (rec[k] && rec[k].length >= 6) rings.push(dec(rec[k]));
    if (rings.length !== 1 || holesOf(id, rings).length) continue;
    let outer = all[id].r.slice(); if (area2(outer) < 0) { const n = outer.length >> 1, o = []; for (let i = 0; i < n; i++) o.push(outer[2 * (n - 1 - i)], outer[2 * (n - 1 - i) + 1]); outer = o; }
    // a standard block (src/buildings/series.js serBuild: the same test): its plan from its series
    if (mieraOf(outer)) continue;   // serBuild draws it its own way
    { const K = kimOf(outer); if (K) { const p = kimPlan(id, rec, outer, K); if (p) plans.set(id, p); continue; } }   // a block of Ķīmija
    if (floors >= 5 && floors <= 10 && rec[0] < 5) { const so = obb(outer), type = so && so.fill >= 0.93 && serType(floors, 2 * so.a, 2 * so.b); if (type) { const p = seriesPlan(id, outer, so, type, floors); if (p) plans.set(id, p); continue; } }
    if (floors > 9) continue;
    // big: a low building of 450–3000 m² (a shop, an office, a public building): planned as a block, its halls taller
    // indus: a building of the industry (style 6) — a hall of one storey over 100 m² is a warehouse's (warehouses.mjs)
    const A = area2(outer), indus = rec[0] === 6; if (indus && floors === 1 && A >= 100) continue;
    const big = floors <= 2 && A > 450, block = floors > 2 || big, cage = block && floors > 1, h = rec[1] / 10, shopB = (rec[6] & 1) === 1;
    if (h < 3 || h > (floors > 2 ? 34 : big ? (indus ? 16 : 13) : 9.5)) continue;
    if (A < 36 || A > (block ? (indus ? 6000 : 3000) : 450)) continue;
    const inner = offsetRing(outer, -WALL_T); if (!insetOk(outer, inner)) continue;
    const ob = obb(inner); if (!ob || ob.b < 1.7 || ob.a < 2.2) continue;
    // the facade as the page draws it (src/buildings/buildings.js): the family, the plinth, the storey, the bay
    const bb = bboxOf(outer), DH = rowOf ? rowOf((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2) : null;
    let row = rec[0]; if (DH && DH.row != null) row = DH.row;
    const arow = !DH && row === 5 ? (prnd(id, 15) < 0.3 ? 9 : 5) : !DH && row === 6 ? (prnd(id, 16) < (A > 1500 ? 0.7 : A > 400 ? 0.5 : 0.25) ? 10 : 6) : row;   // as buildings.js
    if (!WIN[arow]) continue;
    const yb = Math.min(PLINTH_H[row], h * 0.22), fh = Math.max(1.5, (h - yb) / floors); if (fh < 2.5 || fh > (indus ? 7 : big ? 6 : 4.5)) continue;
    if (cage && 2 * ob.b < runB(fh) + 2 * LANDING + 0.3) continue;   // too shallow for a stair cage
    const bay = BAY[row], sd = Math.floor(prnd(id, 9) * 255) / 255, shop = (rec[6] & 1) === 1;
    const n = outer.length >> 1, E = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, [nx, nz, L] = edgeN(outer, i); E.push({ i, x1: outer[2 * i], z1: outer[2 * i + 1], tx: -nz, tz: nx, nx, nz, L, cnt: Math.max(1, Math.round(L / bay)), blank: L < bay * 0.55, j }); }
    const glass = (e, k, f) => { if (e.blank || e.L < 0.05) return null; const c = WIN[arow][cellCol(arow, sd, k, f, shop)]; if (!c) return null; const cw = e.L / e.cnt;
      return { s0: (k + c[0] / S) * cw, s1: (k + c[2] / S) * cw, y0: yb + (f + 1 - c[3] / S) * fh, y1: yb + (f + 1 - c[1] / S) * fh }; };
    // the doors: in the middle of a bay of the ground floor, where the ground before it is free and the inside behind
    // it; a bay with no window wins, then the longer wall. A back door in a bigger house, on the far side
    const doors = [], ht = Math.min(DOOR.h, fh - 0.4);
    // the industry: where the facade draws a gate (a sectional door, a steel gate: column 3 on the ground) the door is
    // that gate, as wide and as high as it is drawn
    const gateOf = (e, k) => { if (!indus || e.blank || cellCol(arow, sd, k, 0, shop) !== 3) return null; const cw = e.L / e.cnt; return arow === 6 ? { w: cw * 200 / S, ht: Math.min(fh * 216 / S, fh - 0.3) } : { w: cw * 176 / S, ht: Math.min(fh * 210 / S, fh - 0.3) }; };
    const tryDoor = (e, k) => {
      const g = gateOf(e, k), W = g ? g.w : DOOR.w, cw = e.L / e.cnt, s = (k + 0.5) * cw; if (s < W / 2 + 0.7 || s > e.L - W / 2 - 0.7) return false;
      const x = e.x1 + e.tx * s, z = e.z1 + e.tz * s;
      for (const [a, d] of [[0, 0.8], [0, 2.5], [-W / 2, 1.2], [W / 2, 1.2]]) { const px = x + e.tx * a + e.nx * d, pz = z + e.tz * a + e.nz * d; if (other(id, px, pz) || pip(px, pz, outer)) return false; }
      for (const a of [-W / 2 - 0.1, 0, W / 2 + 0.1]) if (!pip(x + e.tx * a - e.nx * (WALL_T + 0.7), z + e.tz * a - e.nz * (WALL_T + 0.7), inner)) return false;
      if (doors.some(d => Math.hypot(d.x - x, d.z - z) < 3 + (d.w + W) / 2 - DOOR.w)) return false;
      doors.push({ x, z, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w: W, ht: g ? g.ht : ht, gate: !!g, edge: e.i, k, s }); return true;
    };
    const cands = [];
    for (const e of E) { if (e.L < 2.4 || (block && (e.L < 5 || (cage && Math.abs(-ob.uz * e.nx + ob.ux * e.nz) < 0.9)))) continue; for (let k = 0; k < e.cnt; k++) cands.push({ e, k, sc: (glass(e, k, 0) ? 0 : 3) + (gateOf(e, k) ? 4 : 0) + e.L / 8 + prnd(id, 30 + e.i * 7 + k) }); }
    cands.sort((p, q) => q.sc - p.sc);
    if (block) {   // a block: an entrance in a long wall every 26 m or so, a stair cage behind each, clear of the ends
      // and inside the building all across it (an L or a U: not where a wing is shallower); a low hall: a door every 15 m
      const nEnt = cage ? Math.max(1, Math.round(2 * ob.a / 26)) : Math.max(1, Math.min(4, Math.round(Math.sqrt(A) / 15))), gap = cage ? Math.max(10, 1.2 * ob.a / nEnt) : 8;
      // the cage: from the door across to the first outer wall behind it (in a wing of an L or a U, its own depth): [v at
      // the door, v at the far end], or null where that is too shallow for a flight and its landings
      const cageIn = (du, sd) => { let far = -sd * ob.b;
        for (const s of [-1, 0, 1]) { const u = du + s * (CAGE_W + 0.1), A = toXZ(ob, u, sd * (ob.b + 0.3)), B = toXZ(ob, u, -sd * (ob.b + 0.3)), pc = inRoom(inner, A, B)[0]; if (!pc || pc[0] > 0.6 / (2 * ob.b + 0.6)) return null;
          const v = sd * (ob.b + 0.3) - sd * (2 * ob.b + 0.6) * pc[1]; if (sd * v > sd * far) far = v; }
        return Math.abs(sd * ob.b - far) >= runB(fh) + 2 * LANDING + 0.3 ? [sd * ob.b, far] : null; };
      // a workshop of several storeys: its cages behind plain doors, its gates (below) into the hall of its ground floor
      const pick = gates => { for (const c of cands) {
        if (doors.length >= nEnt) break; if (!gates && cage && gateOf(c.e, c.k)) continue; if (!tryDoor(c.e, c.k)) continue;
        const d = doors[doors.length - 1], [du, dv] = toUV(ob, d.x, d.z); if (cage) d.cv = cageIn(du, dv > 0 ? 1 : -1);
        if (cage ? Math.abs(du) + CAGE_W + 0.6 > ob.a || !d.cv || doors.slice(0, -1).some(q => Math.abs(toUV(ob, q.x, q.z)[0] - du) < gap) : doors.slice(0, -1).some(q => Math.hypot(q.x - d.x, q.z - d.z) < gap)) doors.pop();
      } };
      pick(!indus); if (!doors.length) pick(true);
      if (cage && indus) for (const c of cands) {   // up to two gates, clear of the cages: no cage behind a gate
        if (doors.filter(d => d.cv === false).length >= 2) break; if (!gateOf(c.e, c.k) || !tryDoor(c.e, c.k)) continue;
        const d = doors[doors.length - 1], du = toUV(ob, d.x, d.z)[0];
        if (doors.slice(0, -1).some(q => q.cv && Math.abs(toUV(ob, q.x, q.z)[0] - du) < CAGE_W + d.w / 2 + 1.5)) doors.pop(); else d.cv = false;
      }
    } else for (const c of cands) if (tryDoor(c.e, c.k)) break;
    if (!doors.length) continue;
    if (!block && A > 110) { const d0 = doors[0]; for (const c of cands.filter(c => c.e.nx * d0.nx + c.e.nz * d0.nz < -0.5)) if (tryDoor(c.e, c.k)) break; }
    // the windows where the facade draws glass, none in a bay with a door
    const wins = [];
    for (const e of E) for (let f = 0; f < floors; f++) for (let k = 0; k < e.cnt; k++) {
      if (f === 0 && doors.some(d => d.edge === e.i && d.k === k)) continue;
      const g = glass(e, k, f); if (!g || g.s0 < 0.45 || g.s1 > e.L - 0.45 || g.y1 - g.y0 < 0.5 || g.s1 - g.s0 < 0.35 || g.y1 > h - 0.25) continue;
      wins.push({ edge: e.i, x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, ...g, ck: k, cf: f });   // ck, cf: its cell of the facade (house-draw.js lights the room as the shader lights the pane)
    }
    const o = ob, { flights, holes, rails, parts, furn, rooms, cages, cor } = furnish(id, o, inner, doors, wins, floors, fh, yb, block, (big && shopB) || (block && indus), indus);
    if (block && flights.some(f => { for (let i = 0; i < 8; i += 2) { const x = f.ring[i] + (f.cx - f.ring[i]) * 0.02, z = f.ring[i + 1] + (f.cz - f.ring[i + 1]) * 0.02; if (!pip(x, z, inner)) return true; } return false; })) continue;   // a flight out of a notch of the outline
    plans.set(id, { id, house: true, block, big, indus, shop: big && shopB, outer, inner, h, row, arow, yb, fh, floors, ceil: floors * fh - 0.2, slab: SLAB, doors, wins, flights, holes, rails, parts, furn, rooms, cages, cor, o });
  }
  return plans;
}

/* A standard block (src/buildings/series.js serWing draws it): the rectangle of its series, its entrances in the middle
   of each section on the side serBuild picks, a few steps up inside each door from the porch to the ground floor (the
   porch of serEntrance is lower than the plinth), and its windows where the atlas of the series draws them
   (seriesAtlas: the axes of SER, a storey of 2.8 m over the plinth yb; the landing windows straddle the storeys). The
   inside as in any other block (furnish). ring: the outline of the data the page levels the house on. */
function seriesPlan(id, ring, so, type, fl, opt = {}) {
  const SP = SER[type], fh = 2.8, yb = SP.yb, H = yb + fl * fh, L = 2 * so.a, nSec = Math.max(fl >= 8 ? 1 : 2, Math.round(L / SP.W)), secW = L / nSec, sc = secW / SP.W;
  const ent = opt.ent || (prnd(id, 51) < 0.5 ? -1 : 1), oth = opt.oth || (type === 'k5' && prnd(id, 52) > 0.65 ? 'C' : 'B'), hp = type === 'k5' && prnd(id, 70) < 0.45 ? 0.3 : 0.45;   // as serBuild, serEntStyle
  const { ux, uz, a, b } = so, vx = -uz, vz = ux, P = (su, sv) => [so.cx + ux * su * a + vx * sv * b, so.cz + uz * su * a + vz * sv * b];
  let outer = [...P(-1, -1), ...P(1, -1), ...P(1, 1), ...P(-1, 1)];
  if (area2(outer) < 0) outer = [...P(-1, 1), ...P(1, 1), ...P(1, -1), ...P(-1, -1)];
  const inner = offsetRing(outer, -WALL_T); if (!insetOk(outer, inner)) return null;
  const E = []; for (let i = 0; i < 4; i++) { const [nx, nz, Le] = edgeN(outer, i); E.push({ i, x1: outer[2 * i], z1: outer[2 * i + 1], tx: -nz, tz: nx, nx, nz, L: Le }); }
  const edgeOf = (nx, nz) => E.find(e => e.nx * nx + e.nz * nz > 0.9), sOf = (e, x, z) => (x - e.x1) * e.tx + (z - e.z1) * e.tz;
  // the entrances: the door of serEntrance (1.5 m wide, open up to its transom 2.07 m over the porch at hp)
  const doors = [], ef = edgeOf(vx * ent, vz * ent), pits = [];
  for (let k = 0; k < nSec; k++) {
    const [x, z] = P((-a + (k + 0.5) * secW) / a, ent), s = sOf(ef, x, z);
    doors.push({ x, z, tx: ef.tx, tz: ef.tz, nx: ef.nx, nz: ef.nz, w: 1.5, ht: hp + 2.07 - yb, gate: false, edge: ef.i, k, s, lo: hp });
  }
  // the windows: [y0, y1] over the level the house stands at; along a side the façade runs from its corner −1 to +1
  // ck, cf, cw: the cell of the façade (the section, the storey) and the id of the window in the atlas (seriesAtlas: an axis ++wid % 16,
  // the stairs 15): house-draw.js lights the room behind as the series shader lights the pane
  const wins = [], win = (e, p0, p1, y0, y1, ck, cf, cw) => { const s0 = sOf(e, p0[0], p0[1]), s1 = sOf(e, p1[0], p1[1]); wins.push({ edge: e.i, x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, s0: Math.min(s0, s1), s1: Math.max(s0, s1), y0, y1, ck, cf, cw }); };
  for (const sv of [-1, 1]) {
    const e = edgeOf(vx * sv, vz * sv), axes = SP[sv === ent ? 'A' : oth], at = u => P(u / a, sv);
    for (let f = 0; f < fl; f++) {
      const v = f === 0 ? 0 : f === fl - 1 ? 2 : 1, y = yb + f * fh;
      for (let k = 0; k < nSec; k++) for (let j = 0; j < axes.length; j++) {
        const [fr, kind] = axes[j], c = -a + (k + fr) * secW, one = (m, w, y0, y1) => win(e, at(c + (m - w / 2) * sc), at(c + (m + w / 2) * sc), y + y0, y + y1, k, f, kind === 'S' ? 15 : (j + 1) % 16);
        if (kind === 'S') { if (opt.strip) { if (f === 0) one(0, 1.24, 1.8, fl * fh - 0.1); } else if (v < 2) one(0, 1.0, 2.2, 3.4); continue; }   // the landing window over this storey and the next; the stairs glazed from the canopy to the roof
        if (kind === 'B' && v > 0) { const dl = fr > 0.5 ? 1 : -1; one(-dl * 0.68, 0.72, 0.944, 2.22); one(dl * 0.38, 1.2, 0.85, 2.3); continue; }   // the glazed part of the balcony door
        one(0, kind === 'L' ? 1.8 : kind === 'R' || kind === 'B' ? 1.5 : 1.2, 0.85, 2.3);
      }
    }
  }
  for (const su of [-1, 1]) { const e = edgeOf(ux * su, uz * su), at = t => P(su, t), w = 1.2 * b / 6;
    for (let f = 0; f < fl; f++) SP.end.forEach(([fr], j) => { const t = -1 + 2 * fr; win(e, at(t - w / (2 * b)), at(t + w / (2 * b)), yb + f * fh + 0.85, yb + f * fh + 2.3, 0, f, (j + 1) % 16); }); }
  const o = { cx: so.cx, cz: so.cz, ux, uz, a: a - WALL_T, b: b - WALL_T, fill: 1 };
  const { flights, holes, rails, parts, furn, rooms, cages, cor } = furnish(id, o, inner, doors, wins, fl, fh, yb, true, false, false, true);
  // the steps inside each door from the porch up to the floor: a flight walked in (entry), in a pit of the ground floor
  for (const d of doors) {
    const n = Math.max(1, Math.round((yb - hp) / 0.17)), D = n * 0.28, cx = d.x - d.nx * (WALL_T + D / 2), cz = d.z - d.nz * (WALL_T + D / 2);
    const st = { cx, cz, ux: -d.nx, uz: -d.nz, ha: D / 2, hb: 0.72, y0: hp - yb, y1: 0, ring: rect(cx, cz, -d.nx, -d.nz, D / 2, 0.72), entry: true, steps: n };
    flights.push(st); pits.push(st.ring);
  }
  return { id, house: true, block: true, ser: type, ring, outer, inner, h: H, yb, fh, floors: fl, ceil: fl * fh - 0.2, slab: SLAB, doors, wins, flights, holes, rails, parts, furn, rooms, cages, cor, pits, o };
}

/* The inside of a house or a block in the frame o of its room (u along its long side, half a; v across, half b): the
   stairs, the holes of the slabs, the rails, the partitions storey by storey, the rooms between them and the furniture
   of each room. hall: the ground floor is one hall (a shop, a workshop), ser: a standard block of flats */
function furnish(id, o, inner, doors, wins, floors, fh, yb, block, hall = false, indus = false, ser = false) {
  const a = o.a, b = o.b, R = k => prnd(id, 60 + k);
  let rk = 0; const rr = () => R(1000 + rk++);   // a fresh number each call: the same sequence on the page and the server
  const doorUV = doors.map(d => toUV(o, d.x - d.nx * (WALL_T + 0.6), d.z - d.nz * (WALL_T + 0.6)));
  const inside = q => [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]].every(([u, v]) => { const [x, z] = toXZ(o, u, v); return pip(x, z, inner); });
  const nearDoor = (q, m) => doorUV.some(([u, v]) => u > q[0] - m && u < q[2] + m && v > q[1] - m && v < q[3] + m);
  // the windows in the frame: their ends p, q (on the outer face), the storey, the sill over its floor; on a long side
  // (lng, side ±1) or on an end
  const wuv = wins.map(w => { const p = toUV(o, w.x1 + w.tx * w.s0, w.z1 + w.tz * w.s0), q = toUV(o, w.x1 + w.tx * w.s1, w.z1 + w.tz * w.s1), f = Math.max(0, Math.floor((w.y0 - yb) / fh + 0.01)), al = Math.abs(w.tx * o.ux + w.tz * o.uz);
    return { p, q, f, sill: w.y0 - yb - f * fh, lng: al > 0.9, end: al < 0.1, side: p[1] + q[1] > 0 ? 1 : -1, eu: p[0] + q[0] > 0 ? 1 : -1 }; });
  const wu = wuv.filter(w => w.lng).map(w => [Math.min(w.p[0], w.q[0]) - 0.2, Math.max(w.p[0], w.q[0]) + 0.2, w.side]);
  const wt = wuv.filter(w => w.lng).map(w => [Math.min(w.p[0], w.q[0]) + 0.02, Math.max(w.p[0], w.q[0]) - 0.02, w.side]);   // the glass alone: a wall may stand on a narrow pier
  const wv = wuv.filter(w => w.end).map(w => [Math.min(w.p[1], w.q[1]) - 0.2, Math.max(w.p[1], w.q[1]) + 0.2]);
  // a wall never meets a window: it moves along to the nearest pier between them (and off the spans bad)
  const clear = (c, ws, bad) => !ws.some(([w0, w1]) => c > w0 - 0.06 && c < w1 + 0.06) && !bad.some(([p, q]) => c > p && c < q);
  const pier = (u, p, q, ws, m = 1.5, bad = []) => { for (let t = 0; t <= 48; t++) { const c = u + (t & 1 ? -1 : 1) * Math.ceil(t / 2) * 0.1; if (c > p + m && c < q - m && clear(c, ws, bad)) return c; } return null; };
  const ov = (p0, p1, q0, q1) => Math.max(0, Math.min(p1, q1) - Math.max(p0, q0));
  /* the stairs of a house of two storeys: a straight flight against an outer wall, its head at the wall across its end.
     Along a long wall (its foot towards the middle) or, in a house deep enough, along an end wall; of these ways the
     one with the least window behind it and at its head (a flight before a window looks wrong from the street). In
     the frame (s, t) of a way: s along the flight (half A), t across it (half Bt); M(s, t) gives (u, v) */
  let stair = null, sq = null, ST = null;
  if (floors === 2 && !block) {
    const run = fh / RISE; let best = null;
    for (let t = 0; t < 8; t++) {
      const al = t < 4, A = al ? a : b, Bt = al ? b : a, M = al ? (s, w) => [s, w] : (s, w) => [w, s];
      if (2 * A < run + 2.2) continue;
      const ss = (t & 1 ? -1 : 1) * (R(1) < 0.5 ? 1 : -1), st = (t & 2 ? -1 : 1) * (R(2) < 0.5 ? 1 : -1);
      const sh = ss * (A - 0.12), sl = sh - ss * run, t0 = st * (Bt - 0.08), t1 = t0 - st * STAIR_W;
      const box2 = (p0, p1, q0, q1) => { const P = M(p0, q0), Q = M(p1, q1); return [Math.min(P[0], Q[0]), Math.min(P[1], Q[1]), Math.max(P[0], Q[0]), Math.max(P[1], Q[1])]; };
      const q = box2(sl, sh, t0, t1), land = box2(sl - ss * 1.1, sh, t0, t1);
      if (!inside([q[0] + 0.05, q[1] + 0.05, q[2] - 0.05, q[3] - 0.05]) || nearDoor(land, 1.0)) continue;
      const [lu, lv] = M(sl - ss * 0.9, (t0 + t1) / 2), [lx, lz] = toXZ(o, lu, lv); if (!pip(lx, lz, inner)) continue;   // the landing at its foot
      // the windows of the wall behind the flight and of the wall at its head (the hole upstairs, the head below)
      let pen = (al ? 0 : 0.6) + t * 0.01;
      for (const w of wuv) {
        if (!w.lng && !w.end) continue;
        const onV = w.lng, sg = onV ? w.side : w.eu, x0 = Math.min(w.p[onV ? 0 : 1], w.q[onV ? 0 : 1]), x1 = Math.max(w.p[onV ? 0 : 1], w.q[onV ? 0 : 1]);
        if (onV === al && sg === st) pen += ov(q[onV ? 0 : 1], q[onV ? 2 : 3], x0, x1);
        else if (onV !== al && sg === ss) pen += 0.5 * ov(q[onV ? 0 : 1] - 0.4, q[onV ? 2 : 3] + 0.4, x0, x1);
      }
      if (!best || pen < best.pen) best = { pen, al, M, ss, st, sh, sl, t0, t1, q, land };
    }
    if (best) {
      ST = best; sq = best.q; const { al, M, ss, sh, sl, t0, t1 } = best, [mu, mv] = M((sh + sl) / 2, (t0 + t1) / 2), [cx, cz] = toXZ(o, mu, mv);
      const dx = al ? o.ux : -o.uz, dz = al ? o.uz : o.ux;   // the way up: +s in the world
      stair = { cx, cz, ux: dx * ss, uz: dz * ss, ha: run / 2, hb: STAIR_W / 2, y0: 0, y1: fh, ring: rect(cx, cz, dx, dz, run / 2, STAIR_W / 2) };
    }
  }
  const parts = [], walls = [];   // walls: [u0, v0, u1, v1] in the frame, each with its doorway (dc null: none)
  const wall = (u0, v0, u1, v1, dc, f0 = 0, cg = false) => walls.push({ u0, v0, u1, v1, dc, f0, cg });   // f0: the lowest storey it stands on, cg: a wall of a stair cage, a point inside the cage
  const flights = [], holes = [], rails = [], cages = [], rooms = [], baths = [];   // rooms: {q: [u0, v0, u1, v1], f0, use}
  for (let j = 0; j < floors; j++) holes.push([]);
  const taken = [];   // what no furniture stands on: the stairs, the cages, the corridor, the doorways
  let cor = null;   // the corridor along a block [v0, v1], or the line of the wall along its middle [s, s]
  if (block) {
    /* the stair cage behind each entrance: two lanes either side of the door, a flight a storey (the even ones up from
       the front landing to the back one in the lane on the left, the odd ones back in the lane on the right), the hole
       of each flight in the slab over it, a rail between the lanes. The cage is as deep as its flights and landings,
       not the whole block: it ends at the corridor (open onto it), or in a wall of its own with a doorway into the
       flat behind; its side walls open onto the back landing on every storey */
    const hr = runB(fh) / 2, hw = CAGE_W / 2 - 0.03, need = 2 * hr + 2 * LANDING + 0.3, W = CAGE_W + 0.06, f0 = hall ? 1 : 0, big = floors <= 2;
    const cd = floors > 1 ? doors.map((d, di) => { if (d.cv === false) return null; const [du, dv] = toUV(o, d.x, d.z), sd = dv > 0 ? 1 : -1, [vn, vfar] = d.cv || [sd * b, -sd * b]; return { d, di, du, sd, vn, vfar }; }).filter(Boolean) : [];
    /* the corridor along the block [v0, v1] (an office, a hostel, the floors of a workshop over its hall), the rooms
       either side of it, the cages open onto it; a block of flats: a wall along its middle instead (cor [s, s]) */
    const CW = 2.1, reach = (c, cr) => { const vw = c.sd > 0 ? cr[1] : cr[0]; return c.sd * (c.vn - vw); };
    if (!ser && !big && 2 * b >= 10) {
      const sides = new Set(cd.map(c => c.sd)), cand = [[-CW / 2, CW / 2]];
      if (sides.size === 1) { const s = cd[0].sd; cand.push(s > 0 ? [b - need - CW, b - need] : [-b + need, -b + need + CW]); }
      for (const c0 of cand) {   // centred, or as far from the doors as the cages need; off the windows of the ends
        if (Math.min(c0[0] + b, b - c0[1]) < 3.5) continue;
        for (let t = 0; t <= 12 && !cor; t++) { const dv = (t & 1 ? -1 : 1) * Math.ceil(t / 2) * 0.1, cr = [c0[0] + dv, c0[1] + dv];
          if (cd.every(c => reach(c, cr) >= need - 0.01) && clear(cr[0], wv, []) && clear(cr[1], wv, [])) cor = cr; }
        if (cor) break;
      }
    }
    if (!cor && (ser || (!big && 2 * b >= 8) || (big && 2 * b >= 14))) { const s = pier(0, -b, b, wv, 2.5); if (s != null) cor = [s, s]; }
    const spine = cor && cor[0] === cor[1];
    if (cor && !spine) taken.push([-a, cor[0] - 0.1, a, cor[1] + 0.1]);
    for (const c of cd) {
      const { d, di, du, sd, vn, vfar } = c, D = cor ? reach(c, cor) : -1; let vf, back = true;
      if (cor && D >= need - 0.01 && (!spine || D <= need + 2.5)) { vf = sd > 0 ? cor[1] : cor[0]; back = spine; }
      else { vf = vn - sd * need; if (Math.abs(vf - vfar) < 3.2) { vf = vfar; back = false; } }
      d.cv = [vn, vf]; const vc = (vn + vf) / 2; cages.push({ du, v0: Math.min(vn, vf), v1: Math.max(vn, vf), vn, vf, f0 });   // vn: the end at the door, vf: the far one
      for (let k = 0; k + 1 < floors; k++) {
        const lane = k % 2 ? 1 : -1, dir = k % 2 ? sd : -sd, [cx, cz] = toXZ(o, du + lane * CAGE_W / 2, vc), ux = -o.uz * dir, uz = o.ux * dir, ring = rect(cx, cz, ux, uz, hr, hw);
        flights.push({ cx, cz, ux, uz, ha: hr, hb: hw, y0: k * fh, y1: (k + 1) * fh, ring, cage: di, k, open: k === 0 ? [...toXZ(o, du, vc - hr), ...toXZ(o, du, vc + hr)] : null });
        holes[k + 1].push(ring); rails.push({ r: [...toXZ(o, du, vc - hr), ...toXZ(o, du, vc + hr)], y: (k + 1) * fh }, { r: [...toXZ(o, du, vc - dir * hr), ...toXZ(o, du + lane * CAGE_W, vc - dir * hr)], y: (k + 1) * fh });   // and across the hole at the foot of the flight under it
      }
      const dc = vf + sd * LANDING / 2, cg = toXZ(o, du, vc);
      for (const s of [-1, 1]) wall(du + s * W, Math.min(vn, vf) - 0.05, du + s * W, Math.max(vn, vf) + 0.05, dc, f0, cg);   // a hall: the stairs stand in it
      if (back) wall(du - W - 0.05, vf, du + W + 0.05, vf, du, f0, cg);
      taken.push([du - W - 0.3, Math.min(vn, vf) - 0.3, du + W + 0.3, Math.max(vn, vf) + 0.3]);
    }
    // the rooms: walls across every few metres between the cages and the ends (off the windows), in each half of the
    // block on its own; a room opens onto the corridor, or onto its neighbours and over the wall along the middle
    const step = ser ? 4.5 : big ? 8 : 5, use = indus ? 'works' : (cor && !spine) || big ? 'office' : 'flat';
    // (the walls across a block of flats run through both halves: its rooms either side of the spine line up)
    const halves = cor && !spine ? [[cor[1], b, 1], [-b, cor[0], -1]] : [[-b, b, 0]];
    for (const [h0, h1, hs] of halves) {
      if (h1 - h0 < 1.5) continue;
      const hard = [], soft = [];   // the cages across the whole half (they bound its rooms) or only into it
      for (const c of cages) { const d = ov(h0, h1, c.v0, c.v1); if (d >= 0.3) (d >= h1 - h0 - 0.3 ? hard : soft).push(c.du); }
      const cuts = hard.map(u => [u - W, u + W]).sort((p, q) => p[0] - q[0]), spans = []; let s0 = -a;
      for (const [p, q] of cuts) { if (p > s0 + 0.05) spans.push([s0, p]); s0 = Math.max(s0, q); }
      if (a > s0 + 0.05) spans.push([s0, a]);
      const ws = wu.filter(w => !hs || w[2] === hs), bad = soft.map(u => [u - W - 1.2, u + W + 1.2]);
      // a wall in one half of a block of flats keeps off only the cages in that half
      const badS = spine ? { 1: cages.filter(c => c.v1 > cor[0] + 0.3).map(c => [c.du - W - 1.2, c.du + W + 1.2]), '-1': cages.filter(c => c.v0 < cor[0] - 0.3).map(c => [c.du - W - 1.2, c.du + W + 1.2]) } : null;
      for (const [p, q] of spans) {
        /* the walls across: through both halves, off the windows of both sides; in a block of flats where no pier of both
           sides is near, one in each half off the windows of its own side, from the spine out (sd: the half, 0 both) */
        const n = Math.max(0, Math.round((q - p) / step) - 1), xs = [], last = { 1: p, '-1': p };
        for (let i = 1; i <= n; i++) {
          const m = p + (q - p) * i / (n + 1), u = pier(m, Math.max(last[1], last[-1]), q, ws, 1.4, bad);
          if (u != null && u < q - 1.4) { xs.push([u, 0]); last[1] = last[-1] = u; continue; }
          if (spine) for (const sd of [1, -1]) { const t = pier(m, last[sd], q, wt.filter(w => w[2] === sd), 1.4, badS[sd]); if (t != null && t < q - 1.4) { xs.push([t, sd]); last[sd] = t; } }
        }
        xs.sort((x, y) => x[0] - y[0]);
        for (const [u, sd] of xs) { const v0 = sd > 0 ? cor[0] : h0, v1 = sd < 0 ? cor[0] : h1; wall(u, v0 - 0.05, u, v1 + 0.05, cor && !spine ? null : v0 + 0.7 + rr() * (v1 - v0 - 1.4), f0); }
        const us = [p, ...xs.map(x => x[0]), q];
        if (cor) for (let i = 0; i + 1 < us.length; i++) {   // the pieces of the corridor's wall (of the spine), a doorway in each; not across a cage
          const vw = spine ? cor[0] : hs > 0 ? h0 : h1; let pcs = [[us[i], us[i + 1]]];
          for (const c of cages) if (vw > c.v0 - 0.05 && vw < c.v1 + 0.05) pcs = pcs.flatMap(([x0, x1]) => [[x0, Math.min(x1, c.du - W)], [Math.max(x0, c.du + W), x1]]);
          for (const [x0, x1] of pcs) if (x1 - x0 > 0.3) wall(x0, vw, x1, vw, x1 - x0 > 1.8 ? x0 + 0.9 + rr() * (x1 - x0 - 1.8) : null, f0);
        }
        for (const sd of spine ? [-1, 1] : [0]) {
          const ut = [p, ...xs.filter(x => !x[1] || x[1] === sd).map(x => x[0]), q];
          for (let i = 0; i + 1 < ut.length; i++) rooms.push({ q: sd < 0 ? [ut[i], -b, ut[i + 1], cor[0]] : sd > 0 ? [ut[i], cor[0], ut[i + 1], b] : [ut[i], h0, ut[i + 1], h1], f0, use, sd });
        }
      }
    }
    /* a flat behind each cage: the room across the spine from its back landing is the kitchen, the bathroom in its corner by
       the spine (a bath along the spine, a basin, a toilet; its doorway into the kitchen), off the doorway from the landing,
       off the doorways of the walls round it and off the windows of an end */
    if (spine && use === 'flat') for (const c of cages) {
      const s = cor[0], sc = c.v0 + c.v1 > 2 * s ? 1 : -1; if (sc * ((sc > 0 ? c.v0 : c.v1) - s) > 0.06) continue;   // (the cage up to the spine or past it)
      // the room behind the landing, else the next one along (the room behind is narrow between the walls by the cage)
      const rs = rooms.filter(r => r.sd === -sc && r.use === 'flat' && r.q[2] > c.du - 9 && r.q[0] < c.du + 9).sort((p, q) => Math.abs(p.q[0] + p.q[2] - 2 * c.du) - Math.abs(q.q[0] + q.q[2] - 2 * c.du));
      const BW = 1.7, BD = 2.0, vb = s - sc * BD, lo = Math.min(s, vb), hi = Math.max(s, vb);
      const e0 = rr() < 0.5 ? 1 : -1; let done = false;
      for (const r of rs.slice(0, 3)) {
        const [u0, , u1] = r.q; if (done || Math.abs((sc > 0 ? r.q[1] : r.q[3]) - s) < BD + 2.2 || u1 - u0 < BW + 1.4) continue;
        for (const e of [e0, -e0]) {
          const ub = e > 0 ? [u1 - BW, u1] : [u0, u0 + BW], ue = e > 0 ? u1 : u0, ui = e > 0 ? ub[0] : ub[1];
          if (cages.some(k => ub[0] < k.du + W + 0.3 && ub[1] > k.du - W - 0.3 && k.v0 < hi + 0.3 && k.v1 > lo - 0.3)) continue;
          // a doorway of the spine or of the wall at the end into it moves along its wall off the bathroom, or none fits
          const mv = []; let ok = true;
          for (const w of walls) {
            if (w.dc == null) continue; const al = w.u0 === w.u1, x0 = al ? lo - 0.6 : ub[0] - 0.6, x1 = al ? hi + 0.6 : ub[1] + 0.6;
            if (!(al ? Math.abs(w.u0 - ue) < 0.06 && w.v0 < hi && w.v1 > lo : Math.abs(w.v0 - s) < 0.06) || w.dc <= x0 || w.dc >= x1) continue;
            const S0 = (al ? w.v0 : w.u0) + 0.75, S1 = (al ? w.v1 : w.u1) - 0.75, alt = [x0, x1].filter(x => x >= S0 && x <= S1).sort((x, y) => Math.abs(x - w.dc) - Math.abs(y - w.dc));
            if (alt.length) mv.push([w, alt[0]]); else { ok = false; break; }
          }
          if (!ok) continue;
          if (Math.abs(ue) > a - 0.2 && wv.some(([p, q]) => p < hi && q > lo)) continue;
          if (nearDoor([ub[0], lo, ub[1], hi], 0.8)) continue;
          for (const [w, x] of mv) w.dc = x;
          wall(ui, Math.min(s + sc * 0.05, vb), ui, Math.max(s + sc * 0.05, vb), null, f0); wall(ub[0] - 0.05, vb, ub[1] + 0.05, vb, (ub[0] + ub[1]) / 2, f0);
          r.use = 'kitchen'; done = true;
          baths.push({ ub, s, sc, e, f0 }); r.bath = [ub[0], lo, ub[1], hi]; taken.push(r.bath); break;
        }
      }
    }
    if (hall) rooms.push({ q: [-a, -b, a, b], f0: 0, f1: 1, use: 'hall' });
  } else {
    // a house: a wall across (its doorway on the side away from the stairs), a wall along in the other room, both off
    // the windows; the rooms between them
    let up = null, vs = null, far = -1;
    if (o.fill > 0.82) {
      const wsl = wu;
      // the side of the stairs (su): along a long wall the room of the flight and its landing, along an end wall a hall
      // as wide as the flight and a passage before it
      const su = ST ? (ST.al ? ST.ss : ST.st) : 1;
      if (stair) { const c = ST.al ? su * (a - 0.12 - 2 * stair.ha - 1.15) : su * (a - 0.08 - STAIR_W - 1.15); if (a + su * c >= 2.6) up = pier(c, -a, a, wsl, 1.2); if (up != null && (a + su * up < 2.6 || su * up > su * c + 0.05)) up = null; }
      else if (2 * a >= 6.5) up = pier((R(3) - 0.5) * 0.6 * a, -a, a, wsl, 2.2);
      if (up != null && doorUV.some(([u]) => Math.abs(u - up) < 1.1)) up = null;
      if (up != null) {
        const dv = !stair ? (R(4) - 0.5) * 2 * (b - 0.8) : ST.al ? -ST.st * (b - 0.75) : Math.max(-b + 0.75, Math.min(b - 0.75, ST.sl - ST.ss * 0.6));   // by the foot of the flight
        wall(up, -b - 0.05, up, b + 0.05, dv);
        far = stair ? -su : -1; const ol = a - far * up, uf = far * a, doorEnd = doorUV.some(([u, v]) => Math.abs(v) < 1.3 && Math.abs(u - uf) < 1.2);   // the room without the stairs: its length
        if (2 * b >= 6.2 && ol >= 4 && !doorEnd) { vs = pier(0, -b, b, wv, 2.6); if (vs != null) { const um = (up + uf) / 2; wall(Math.min(up, uf), vs, Math.max(up, uf), vs, um + (R(5) - 0.5) * 0.5 * ol); } }
      } else if (!stair && 2 * b >= 6.5 && 2 * a >= 5 && !doorUV.some(([u, v]) => Math.abs(v) < 1.2 && Math.abs(Math.abs(u) - a) < 1.3)) { vs = pier(0, -b, b, wv, 2.6); if (vs != null) wall(-a - 0.05, vs, a + 0.05, vs, (R(6) - 0.5) * a); }
    }
    const us = up == null ? [[-a, a]] : [[-a, up], [up, a]];
    for (const [u0, u1] of us) {
      const split = vs != null && (up == null || (far < 0 ? u0 === -a : u1 === a));
      for (const [v0, v1] of split ? [[-b, vs], [vs, b]] : [[-b, b]]) rooms.push({ q: [u0, v0, u1, v1], f0: 0, use: 'home' });
    }
  }
  // each partition on each storey: solid pieces either side of its doorway, a lintel over it
  for (const w of walls) {
    const along = w.u0 === w.u1 ? 1 : 0, S0 = along ? w.v0 : w.u0, S1 = along ? w.v1 : w.u1, dw = 0.45;
    const P = (s, t) => along ? toXZ(o, w.u0, s) : toXZ(o, s, w.v0), ax = along ? -o.uz : o.ux, az = along ? o.ux : o.uz;
    // only where it is inside the room (an L, a U: not across the yard between the wings); a piece too short for its
    // doorway gets one in its middle, or none
    for (const [p0, p1] of inRoom(inner, P(S0), P(S1))) {
    const s0 = S0 + (S1 - S0) * p0 - (p0 > 0 ? 0.05 : 0), s1 = S0 + (S1 - S0) * p1 + (p1 < 1 ? 0.05 : 0); if (s1 - s0 < 0.4) continue;
    const c = w.dc == null ? -1e9 : w.dc > s0 + 0.6 && w.dc < s1 - 0.6 ? w.dc : s1 - s0 >= 2 ? (s0 + s1) / 2 : -1e9;
    if (c > -1e8) taken.push(along ? [w.u0 - 1.5, c - 0.8, w.u0 + 1.5, c + 0.8] : [c - 0.8, w.v0 - 1.5, c + 0.8, w.v0 + 1.5]);   // the way through it kept clear
    for (let f = w.f0; f < floors; f++) {
      const y0 = f * fh, y1 = f === floors - 1 ? floors * fh - 0.2 : (f + 1) * fh - SLAB;
      for (const [p0, p1, z0] of c < -1e8 ? [[s0, s1, y0]] : [[s0, c - dw, y0], [c + dw, s1, y0], [c - dw, c + dw, y0 + DOOR.h]]) {
        if (p1 - p0 < 0.05 || z0 >= y1) continue; const [cx, cz] = P((p0 + p1) / 2);
        parts.push({ cx, cz, ux: ax, uz: az, ha: (p1 - p0) / 2, hb: 0.06, y0: z0, y1, door: z0 > y0, cg: w.cg });
      }
    }
    }
    taken.push(along ? [w.u0 - 0.06, S0, w.u0 + 0.06, S1] : [S0, w.v0 - 0.06, S1, w.v0 + 0.06]);
  }
  if (sq) taken.push([ST.land[0] - 0.3, ST.land[1] - 0.3, ST.land[2] + 0.3, ST.land[3] + 0.3]);
  /* the furniture, room by room, against its walls: what a room holds by its use and size (a living room, a kitchen, a
     bedroom of a home or a flat; an office; the office of a works; the hall of a shop or a works). KINDS: [kind, half
     length, half depth, height]: 0 a sofa, 1 a table, 2 a kitchen cupboard, 3 a chest, 4 a bed, 5 a desk, 6 a wardrobe,
     7 shelves, 8 crates, 9 a bath, 10 a basin, 11 a toilet. A thing taller than a sill never stands before a window */
  const furn = [], KINDS = [[0, 1.0, 0.45, 0.82], [1, 0.7, 0.42, 0.76], [2, 1.2, 0.3, 0.9], [3, 0.5, 0.25, 0.85], [4, 1.0, 0.75, 0.55], [5, 0.6, 0.3, 0.76], [6, 0.6, 0.3, 1.95], [7, 1.6, 0.3, 1.6], [8, 0.6, 0.6, 1.3], [9, 0.75, 0.36, 0.58], [10, 0.25, 0.22, 0.85], [11, 0.2, 0.3, 0.42]];
  const near = (w, q, m) => { for (let t = 0; t <= 1.001; t += 0.25) { const u = w.p[0] + (w.q[0] - w.p[0]) * t, v = w.p[1] + (w.q[1] - w.p[1]) * t; if (u > q[0] - m && u < q[2] + m && v > q[1] - m && v < q[3] + m) return true; } return false; };
  // mode: 'w' its back to a wall, 'h' a bed, its head to a wall, 'f' free in the middle of the room
  const put = (r, kind, f, mode, tk, pl, wr) => {
    const K = KINDS[kind], ha = K[1], hb = K[2], rw = r[2] - r[0], rd = r[3] - r[1];
    for (let t = 0; t < 6; t++) {
      let u, v, axU = true, side = 0, head = 0;
      if (mode === 'f') { if (rw < 2 * ha + 1.8 || rd < 2 * hb + 1.8) return false; u = (r[0] + r[2]) / 2 + (rr() - 0.5) * (rw - 2 * ha - 1.8); v = (r[1] + r[3]) / 2 + (rr() - 0.5) * (rd - 2 * hb - 1.8); }
      else {
        const s = Math.floor(rr() * 4), along = s < 2, len = along ? rw : rd, L = mode === 'h' ? 2 * hb : 2 * ha, D = (mode === 'h' ? 2 * ha : 2 * hb) / 2 + 0.1;
        if (len < L + 0.3) continue;
        const m = (along ? r[0] : r[1]) + L / 2 + 0.12 + rr() * (len - L - 0.24);
        if (s === 0) { u = m; v = r[1] + D; } else if (s === 1) { u = m; v = r[3] - D; } else if (s === 2) { v = m; u = r[0] + D; } else { v = m; u = r[2] - D; }
        axU = mode === 'h' ? !along : along;
        if (mode === 'h') head = s === 0 || s === 2 ? -1 : 1; else side = s === 0 || s === 3 ? -1 : 1;
      }
      const q = axU ? [u - ha, v - hb, u + ha, v + hb] : [u - hb, v - ha, u + hb, v + ha];
      if (q[0] < r[0] || q[2] > r[2] || q[1] < r[1] || q[3] > r[3] || nearDoor(q, 1.1)) continue;
      if (tk.some(z => overlap(q, z, 0.25)) || pl.some(z => overlap(q, z, 0.3))) continue;
      if (f > 0 && sq && overlap(q, [sq[0] - 0.4, sq[1] - 0.4, sq[2] + 0.4, sq[3] + 0.4], 0)) continue;
      if (K[3] > 1.0 && wr.some(w => w.f === f && w.sill < K[3] && near(w, q, WALL_T + 0.35))) continue;   // a wardrobe never before a window
      if (!inside(q)) continue;
      pl.push(q); const [cx, cz] = toXZ(o, u, v);
      furn.push({ cx, cz, ux: axU ? o.ux : -o.uz, uz: axU ? o.uz : o.ux, ha, hb, y0: f * fh, ht: K[3], kind, side, head });
      return true;
    }
    return false;
  };
  const shelves = [];
  // a shop, a works: rows of shelves across the hall of its ground floor (kind 7), cover from one aisle to the next
  if (hall) for (let v = -b + 2.2, r = 0; v <= b - 2.2; v += 2.6, r++) for (let u = -a + 2 + R(100 + r) * 1.2; u + 3.2 <= a - 1.5; u += 4.8) {
    const q = [u, v - 0.3, u + 3.2, v + 0.3]; if (!inside(q) || nearDoor(q, 2.2) || taken.some(z => overlap(q, z, 0.6))) continue;
    shelves.push(q); const [cx, cz] = toXZ(o, u + 1.6, v); furn.push({ cx, cz, ux: o.ux, uz: o.uz, ha: 1.6, hb: 0.3, y0: 0, ht: 1.6, kind: 7, side: 0 });
  }
  // the bathrooms: the bath along the spine, the basin at the far end, the toilet by the wall to the kitchen
  for (const { ub, s, sc, e, f0 } of baths) for (let f = f0; f < floors; f++) {
    const um = (ub[0] + ub[1]) / 2, at = (kind, u, dv, axU, side) => { const K = KINDS[kind], [cx, cz] = toXZ(o, u, s - sc * dv); furn.push({ cx, cz, ux: axU ? o.ux : -o.uz, uz: axU ? o.uz : o.ux, ha: K[1], hb: K[2], y0: f * fh, ht: K[3], kind, side, head: 0 }); };
    at(9, um, 0.44, true, sc); at(10, e > 0 ? ub[1] - 0.26 : ub[0] + 0.26, 1.35, false, -e); at(11, e > 0 ? ub[0] + 0.32 : ub[1] - 0.32, 1.4, false, e);
  }
  const homeUp = floors > 1 && !block;
  for (let f = 0; f < floors; f++) {
    const rs = rooms.filter(r => f >= r.f0 && f < (r.f1 || floors)).sort((p, q) => (q.q[2] - q.q[0]) * (q.q[3] - q.q[1]) - (p.q[2] - p.q[0]) * (p.q[3] - p.q[1]));
    rs.forEach((r, i) => {
      const q = r.q, A = (q[2] - q[0]) * (q[3] - q[1]); let set;
      if (r.use === 'hall') set = indus ? [[1, 'w'], [8, 'w'], [3, 'w'], [8, 'w'], [1, 'w'], [8, 'w']] : [[1, 'w'], [2, 'w'], [3, 'w'], [5, 'w']];
      else if (r.use === 'works') set = [[5, 'w'], [6, 'w'], [3, 'w'], [8, 'w'], [5, 'w']];
      else if (r.use === 'office') set = A > 40 ? [[1, 'f'], [6, 'w'], [5, 'w'], [3, 'w'], [5, 'w'], [6, 'w']] : [[5, 'w'], [5, 'w'], [6, 'w'], [3, 'w']];
      else {   // a home: a living room, a kitchen, bedrooms; a single room holds a bit of each
        const kind = r.use === 'kitchen' ? 'kitchen' : r.use === 'flat' ? (q[2] - q[0] < 2.4 || q[3] - q[1] < 2.4 ? 'hall' : A < 11 ? 'kitchen' : rr() < 0.55 ? 'living' : 'bed')
          : rs.length === 1 ? (homeUp && f > 0 ? 'bed' : 'one') : homeUp && f > 0 ? (i === 2 ? 'study' : 'bed') : i === 0 ? 'living' : i === 1 ? 'kitchen' : 'bed';
        set = { living: [[0, 'w'], [1, 'f'], [3, 'w'], [6, 'w']], kitchen: [[2, 'w'], [2, 'w'], [1, 'f']], bed: [[4, 'h'], [6, 'w'], [3, 'w']], hall: [[6, 'w']], study: [[5, 'w'], [6, 'w'], [4, 'h']], one: [[0, 'w'], [2, 'w'], [1, 'f'], [4, 'h']] }[kind];
        (r.kd ||= [])[f] = kind;   // what the room is on this storey (house-draw.js: its walls, its floor, its lamp)
      }
      const n = r.use === 'hall' ? Math.min(set.length * 3, Math.round(A / 25)) : Math.min(set.length, r.use === 'flat' || r.use === 'kitchen' || r.use === 'home' ? 3 : A > 40 ? 4 : 3, Math.max(1, Math.round(A / 7)));
      // what stands in this room, the windows of its walls
      const tk = taken.filter(z => overlap(q, z, 0.3)), pl = r.use === 'hall' ? shelves.slice() : [], wr = wuv.filter(w => w.f === f && near(w, q, WALL_T + 0.5));
      for (let k = 0; k < n; k++) put(q, set[k % set.length][0], f, set[k % set.length][1], tk, pl, wr);
    });
  }
  // the hole of the stairs in the slab, the rail round it upstairs (not at its head, where the flight comes up)
  if (stair) {
    const [u0, v0, u1, v1] = sq, { M, ss, sh, sl, t0, t1 } = ST, X = (s, t) => toXZ(o, ...M(s, t)), um = sh - ss * 0.9;
    holes[1].push([...toXZ(o, u0, v0), ...toXZ(o, u1, v0), ...toXZ(o, u1, v1), ...toXZ(o, u0, v1)]);
    rails.push({ r: [...X(sl, t1), ...X(um, t1)], y: fh }, { r: [...X(sl, t0), ...X(sl, t1)], y: fh });   // along its open side, across its foot
    flights.push({ ...stair, open: [...X(sl, t1), ...X(sh, t1)] });
  }
  return { flights, holes, rails, parts, furn, rooms, cages, cor };
}

/* The open parts of a house for buildingAt (whAt in warehouses.mjs): fa — the absolute level of its floor, gb — the
   level it stands at (its windows are over it), groundRef: the server's guess of fa when it differs */
function houseOpen(plan, fa, gb) {
  const fh = plan.fh, doors = [];
  for (const d of plan.doors) { const W = d.w / 2, r = []; for (const [a, b] of [[-W, 0.3], [W, 0.3], [W, -WALL_T - 0.3], [-W, -WALL_T - 0.3]]) r.push(d.x + d.tx * a + d.nx * b, d.z + d.tz * a + d.nz * b); doors.push({ r, bb: bboxOf(r), y: fa + d.ht }); }
  for (const w of plan.wins) { const r = []; for (const [s, b] of [[w.s0, 0.3], [w.s1, 0.3], [w.s1, -WALL_T - 0.3], [w.s0, -WALL_T - 0.3]]) r.push(w.x1 + w.tx * s + w.nx * b, w.z1 + w.tz * s + w.nz * b); doors.push({ r, bb: bboxOf(r), y0: gb + w.y0, y: gb + w.y1 }); }
  const props = [], pf = Array.from({ length: plan.floors }, () => []);   // pf: the things of each storey (whAt looks at one)
  const add = (cx, cz, ux, uz, ha, hb, y0, y1, kind) => { const ring = rect(cx, cz, ux, uz, ha, hb), p = { ring, bb: bboxOf(ring), top: y1, y: fa + y1, y0: y0 > 0.3 ? fa + y0 : undefined, kind, prop: true, base: 0 }; props.push(p); pf[Math.min(plan.floors - 1, Math.floor(y0 / fh + 0.01))].push(p); };
  for (const p of plan.parts) add(p.cx, p.cz, p.ux, p.uz, p.ha, p.hb, p.y0, p.y1, 6);
  for (const f of plan.furn) add(f.cx, f.cz, f.ux, f.uz, f.ha, f.hb, f.y0, f.y0 + f.ht, 5);
  const slabs = [{ y0: fa - 3, y: fa, slab: true, holes: plan.pits && plan.pits.length ? plan.pits : null }];   // the ground floor: the plinth under it is solid (not the steps up from a porch)
  for (let k = 1; k < plan.floors; k++) slabs.push({ y0: fa + k * fh - plan.slab, y: fa + k * fh, holes: plan.holes[k].length ? plan.holes[k] : null, slab: true });
  const ramps = plan.flights.length ? plan.flights.map(s => ({ ring: s.ring, bb: bboxOf(s.ring), cx: s.cx, cz: s.cz, ux: s.ux, uz: s.uz, ha: s.ha, y0: fa + s.y0, y1: fa + s.y1, prop: true, kind: 6, base: 0, top: s.y1, entry: s.entry })) : null;
  return { inner: plan.inner, ib: bboxOf(plan.inner), rooms: [plan.inner], ceil: fa + plan.ceil, doors, props, pf, fh, slabs, ramps, top: gb + plan.h, floor: fa, house: true };
}

/* the walls of a house the bots keep off and a straight route must not cross (server/world.mjs): the outer and the inner
   face with the doors open, the partitions of the ground floor, the open side of the stairs */
function houseWalls(plan, hallWalls) {
  const out = hallWalls(plan);
  for (const p of plan.parts) if (p.y0 < 0.3 && !p.door) out.push([p.cx - p.ux * p.ha, p.cz - p.uz * p.ha, p.cx + p.ux * p.ha, p.cz + p.uz * p.ha]);
  for (const s of plan.flights) { if (s.y0 > 0.3 || s.entry) continue; const r = s.ring; for (let i = 0; i < 8; i += 2) out.push([r[i], r[i + 1], r[(i + 2) % 8], r[(i + 3) % 8]]); }
  return out;
}

export { CAGE_W, HSKIP, LANDING, SLAB, cellCol, h12, houseOpen, housePlans, houseWalls };
