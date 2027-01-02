/* ---------- the houses: one- and two-storey homes the game walks, climbs and shoots in ----------
   One plan for the page and for the game server, as for the warehouses (src/buildings/warehouses.mjs). A house of one
   or two storeys of the data (styles 0–5: plaster, brick, silicate brick, panels, modern, timber), not a shed, simple
   enough, is not a solid box but a home: walls WALL_T thick, a front door (a back door in a bigger house), the windows
   of its facade open where the facade atlas draws glass, a floor at the top of its plinth, a slab between the storeys
   with a flight of stairs up through it and partitions with wide doorways into rooms.

   The windows: the facade shader draws the panes of a bay from the mask of the atlas (src/render/facade-atlas.mjs) in the
   cell its hashes pick (src/render/materials.js); cellCol below is the same choice and WIN the glass of each cell of
   the atlas, so a window is open (a bullet, a grenade and a look pass it) exactly where the facade shows glass. Near
   the eye the shader does not draw that glass (fl 8), and the inside is seen through it (src/buildings/house-draw.js).

   Heights in the plan are over the floor (the top of the plinth: yb over the level the house stands at), the windows
   over that level (they follow the facade's storeys). houseOpen makes them absolute for buildingAt (whAt). */
import { WALL_T, area2, bboxOf, edgeDist, edgeN, footprints, hash, insetOk, nearLists, obb, offsetRing, pip, rect, storeyOf } from './warehouses.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { GATE, gatePlan } from '../landmarks/fence-gates.mjs';
import { worksGate } from '../landmarks/works-plan.mjs';
import { SER, serSections, serType } from './series-axes.mjs';
import { SET_BACK } from './set-back.mjs';
import { entranceLayout } from './entrances.mjs';
import { serWings } from './wings.mjs';
import { KIM_HOUSES } from './kimija.mjs';
import { ksOutline } from '../landmarks/ksenukai-plan.mjs';
import { mieraOf } from './passage-holes.mjs';
import { TOWN_DEEP, barsOf, panesOf, townOf, townRecord, townSides } from '../fortress/town-houses.mjs';

const SLAB = 0.22;                       // the slab between the storeys
const DOOR = { w: 1.6, h: 2.1 };        // the front door; a doorway inside is DW wide
const DW = 2.1;
const RISE = 0.78;                       // the stairs: metres up a metre along (a steep stair of a private house)
const STAIR_W = 1.5;
// a block of flats (3–9 storeys): a stair cage at each entrance, two flights a storey turning on the landings
const RISE_B = 0.68, CAGE_W = 1.65, LANDING = 2, MIN_LANDING = 1.4, runB = fh => fh / RISE_B;
const flightRun = (fh, depth) => Math.min(runB(fh), depth - 2 * MIN_LANDING);
// the plinth and the bay of the styles (src/world/palette.js PLINTH_H, BAY): the page draws the facade by them
const PLINTH_H = [0.9, 0.8, 0.6, 0.7, 0.45, 0.5, 0.3, 0.15], BAY = [3.6, 3.4, 3.1, 3.2, 3.4, 3.0, 6.0, 4.0];
// the cadastre ids a landmark, a school, a shop or a standard block draws its own way (the page warns of each)
const HSKIP = new Set([
  4, 11, 29, 62, 90, 102, 166, 183, 187, 189,
  206, 236, 281, 289, 310, 311, 497, 498, 505, 591, 593, 604,
  608, 671, 728, 752, 869, 987, 1000, 1012, 1142, 1233, 1235, 1237, 1267, 1269, 1447, 1477,
  1710, 1739, 1802, 1803, 1848, 2317, 2346, 2443, 2446, 2504, 2848, 3034, 3310, 3367, 3408, 3712, 4034, 4067, 4347, 4355,
  4368, 4394, 4546, 4559, 4695, 4725, 4797, 4935, 5206, 5220, 5349, 5350, 6015, 6017,
  6222, 6615, 7134, 7927, 9078, 9240, 9583, 9598, 9599, 9600, 9605, 9606, 9608, 9611, 9624, 9625, 9638, 9639, 9642, 9643, 9644,
  9645, 9646, 9647, 9655, 9663, 9686, 16623, 17794
]);

// Duplicate outlines put a second set of walls, floors and stairs
// across the same building, and a house may be gone. Keep the original indices for landmarks and seeds.
// Check both first vertices (decimetres) in case citydata.js is re-indexed.
function buildingRecords(records) {
  const result = records.slice();
  const startsAt = (id, x, z) => records[id]?.[7]?.[0] === x && records[id][7][1] === z;
  if (startsAt(3226, -2923, 5863) && startsAt(14635, -2916, 5862)) result[14635] = [];
  if (startsAt(5671, -2425, 13234) && startsAt(13909, -2515, 13332)) result[13909] = [];
  if (startsAt(28457, -20867, -24634) && startsAt(29082, -20883, -24536)) result[29082] = [];
  if (startsAt(28599, -28277, -22709) && startsAt(28597, -28265, -22676)) result[28597] = [];
  // Rīgas iela 57: the house is gone, a vacant lot behind a painted fence (src/landmarks/rigas-lot.js)
  if (startsAt(5038, -11017, 10371)) result[5038] = [];
  // the car wash and the roofed car park on Piekrastes iela: roofs on posts, no houses (src/landmarks/piekrastes.js)
  if (startsAt(9069, -8042, -14350)) result[9069] = [];
  if (startsAt(17657, -5180, -18032)) result[17657] = [];
  // Valkas 58. The east wing of 2938 is also a separate, more detailed
  // footprint (15312). Keep the west wing up to the link between the two.
  if (startsAt(2938, 1840, -8481) && startsAt(15312, 2214, -8023)) {
    result[2938] = records[2938].slice();
    result[2938][7] = [1962, -8486, 14, 322, 237, 226, -84, 89, -273, -257, -16, -375];
  }
  // K SENUKAI: the drum of its entrance with flat sides wide enough for its doors
  if (startsAt(2316, -19847, 1840)) result[2316] = [...records[2316].slice(0, 7), ksOutline()];
  // the houses inside the fortress as measured (src/fortress/town-houses.mjs): their storeys and their real height
  for (let id = 0; id < result.length; id++) if (townOf(result[id])) result[id] = townRecord(result[id]);
  return result;
}

// A block of Ķīmija. The planner and series.js use the same match.
let KIMG = null;
function kimOf(outer) {
  if (!KIMG) { KIMG = new Map(); for (const r of KIM_HOUSES) { const k = Math.floor(r[0] / 20) * 100000 + Math.floor(r[1] / 20); let l = KIMG.get(k); if (!l) KIMG.set(k, l = []); l.push(r); } }
  const n = outer.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += outer[2 * i] / n; z += outer[2 * i + 1] / n; }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of KIMG.get((Math.floor(x / 20) + i) * 100000 + Math.floor(z / 20) + j) || []) if (Math.hypot(r[0] - x, r[1] - z) < 3) return r[3];
  return null;
}
// A single rectangle uses the compass bearing e in kimija.mjs. A block
// cut by serWings has one sign per wing in w. kimWings joins the plans.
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
  const parts = so.fill < 0.9 && serWings(outer, so);
  if (parts) return kimWings(id, parts, K, so, fl);
  if (so.fill < 0.8) return null;
  const ent = kimEnt(K, so, 0); if (!ent) return null;
  const p = seriesPlan(id, outer, so, kimType(K, fl, so), fl, { ent, oth: 'B', strip: !!KIM_STRIP[K.p] }); if (p) p.kim = true;
  return p;
}
/* A block of wings: the plan of each wing on its own, then one plan of them all — the outline of the pieces, its doors
   and windows moved onto its sides (those inside it dropped: the joins), a wall twice as thick as the outer one where a
   wing meets another piece (the sections of a block are not open to each other), the rooms and the cages in the frame
   of the block (every wing lies along or across it). Null if a piece is lost, a door is inside, or the wings differ in
   the height of their floors */
function kimWings(id, parts, K, so, fl) {
  if (!parts.ring) return null;
  let ring = parts.ring; if (area2(ring) < 0) { const n = ring.length >> 1, o = []; for (let i = 0; i < n; i++) o.push(ring[2 * (n - 1 - i)], ring[2 * (n - 1 - i) + 1]); ring = o; }
  const inner = offsetRing(ring, -WALL_T); if (!insetOk(ring, inner)) return null;
  const wings = parts.filter(p => !p.filler).map(p => p.o), plans = [];
  for (let wi = 0; wi < wings.length; wi++) {
    const w = wings[wi], ent = kimEnt(K, w, wi); if (!ent) return null;
    const P = seriesPlan(id, null, w, kimType(K, fl, w), fl, { ent, oth: 'B', strip: !!KIM_STRIP[K.p], wing: parts.length > 1 }); if (!P || (plans.length && P.yb !== plans[0].yb)) return null;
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
  2: [[63, 73, 193, 193], [85, 73, 171, 193], [61, 71, 195, 195], null],
  3: [[71, 83, 185, 189], [71, 83, 185, 189], [69, 81, 187, 191], null],
  4: [[72, 66, 184, 194], [56, 56, 200, 198], [6, 6, 250, 230], SHOP],
  5: TIMBER, 9: TIMBER,
  6: [[0, 32, 256, 70], null, [40, 24, 216, 64], null],   // steel sheet: a ribbon high up, plain, blocks with a window, a door
  10: [[0, 74, 256, 118], null, [28, 74, 228, 186], null]   // concrete panels: a ribbon, plain, a tall window of small panes, a gate
};
const S = 256;
// how far back the frame of the window w of the plan h stands (set-back.mjs)
const frameBack = (w, h) => w.deep ?? h.deep ?? (h.ser ? SET_BACK.ser : h.arow === 4 && w.col === 2 ? 0 : w.col === 3 ? SET_BACK.shop : SET_BACK[h.arow] ?? 0);
const glassBack = (w, h) => w.deep ?? h.deep ?? (frameBack(w, h) ? frameBack(w, h) + 0.012 : 0.08);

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

// Door selection and server navigation need the same solid yard objects.
function yardObstacles(gardens, panels, Y) {
  // Openwork garden fences (src/landmarks/fences.js). Keep bots and spawn points clear of the
  // panels, leaving the gaps between them open. They have no roof or opaque building footprint.
  // A gate: its leaves, shut across the opening or turned into the yard, and the post of its wicket.
  const fences = new SegGrid(20);
  for (const g of panels || []) {
    if (g[5] !== GATE) { fences.add(g[1], g[2], g[3], g[4], 0, 0); continue; }
    const { posts, leaves } = gatePlan(g);
    for (const [x, z] of posts) fences.add(x, z, x, z, 0, 0);
    for (const [hx, hz, ex, ez] of leaves) fences.add(hx, hz, ex, ez, 0, 0);
  }
  // The fences of the industrial grounds and the piers and parked leaves at their openings (src/landmarks/industry.js,
  // YARDS.works and YARDS.workGates of yards.js), of the school grounds (schoolWorks, schoolGates) and of the rest of
  // the city (city, cityGates): the openings themselves stay open.
  for (const [, , p] of (Y?.works || []).concat(Y?.schoolWorks || [], Y?.city || [])) for (let i = 0; i + 3 < p.length; i += 2) fences.add(p[i], p[i + 1], p[i + 2], p[i + 3], 0, 0);
  for (const g of (Y?.workGates || []).concat(Y?.schoolGates || [], Y?.cityGates || [])) {
    const { posts, leaf } = worksGate(g);   // the steel posts of a school gate, the concrete piers of a works one
    for (const [x, z] of posts) fences.add(x, z, x, z, 0, 0);
    if (leaf) fences.add(...leaf, 0, 0);
  }
  // The solid things in the yards of the private houses (src/landmarks/gardens.js, gardens.js): greenhouses, woodpiles,
  // rain barrels, kennels, compost boxes, each a capsule along its long side, and the posts of the clotheslines. The
  // beds and the gravel drives are walked over. Bullets pass them, as they pass the fences.
  const yard = new SegGrid(20);
  let yards = 0;
  for (const [kind, x, z, hd, a, b] of gardens || []) {
    const ang = hd / 1800 * Math.PI, ux = Math.cos(ang), uz = Math.sin(ang);
    if (kind === 3) { for (const s of [-a, a]) yard.add(x + ux * s, z + uz * s, x + ux * s, z + uz * s, 0.06, 0); yards++; continue; }
    if (kind !== 1 && kind !== 2 && kind !== 4 && kind !== 5 && kind !== 6) continue;
    const r = kind === 4 || kind === 5 ? Math.max(a, b) : b, half = kind === 4 || kind === 5 ? 0 : Math.max(0, a - r);
    yard.add(x - ux * half, z - uz * half, x + ux * half, z + uz * half, r, 0); yards++;
  }
  // The hedges of the city (src/landmarks/hedges.js, YARDS.hedges [kind, height, points, width]): as wide as they
  // are drawn; their openings stay open. Bullets pass them too.
  for (const [, , p, w] of Y?.hedges || []) for (let i = 0; i + 3 < p.length; i += 2) yard.add(p[i], p[i + 1], p[i + 2], p[i + 3], w / 2, 0);
  return { fences, yard, yards };
}

/* The houses of the data: id → plan. B: the building records of citydata.js (C.b), dec: their ring decoder, holesOf: the
   footprint holes (passage-holes.mjs), rowOf(cx, cz): the facade family a photographed house is given (darba-houses.mjs
   darbaOf), fp: the footprints (warehouses.mjs). */
function housePlans(B, dec, holesOf, rowOf = null, fp = footprints(B, dec), obstacles = null) {
  const { all, other } = fp, plans = new Map();
  for (let id = 0; id < B.length; id++) {
    const rec = B[id]; if (!rec || rec[0] > 6 || (rec[6] & 4) || rec[2] !== 0 || HSKIP.has(id) || !all[id]) continue;
    const floors = Math.max(1, rec[5]), town = townOf(rec);   // town: a house inside the fortress, its walls described (src/fortress/town-houses.mjs)
    const rings = []; for (let k = 7; k < rec.length; k++) if (rec[k] && rec[k].length >= 6) rings.push(dec(rec[k]));
    if (rings.length !== 1 || holesOf(id, rings).length) continue;
    let outer = all[id].r.slice(); if (area2(outer) < 0) { const n = outer.length >> 1, o = []; for (let i = 0; i < n; i++) o.push(outer[2 * (n - 1 - i)], outer[2 * (n - 1 - i) + 1]); outer = o; }
    // a standard block (src/buildings/series.js serBuild: the same test): its plan from its series
    if (!town && mieraOf(outer)) continue;   // serBuild draws it its own way
    // Keep an irregular outline that kimBuild cannot split in the ordinary
    // planner. Otherwise the renderer and the server both lose its entrances.
    const K = town ? null : kimOf(outer);
    if (K) {
      const p = kimPlan(id, rec, outer, K);
      if (p) { plans.set(id, p); continue; }
      const o = obb(outer);
      if (o && (o.fill >= 0.8 || serWings(outer, o))) continue;
    }
    let frame = !town && floors >= 5 && floors <= 10 && rec[0] < 5 ? obb(outer) : null;
    const layout = town ? null : entranceLayout(id, frame);
    if (frame) {
      const so = frame, type = so.fill >= 0.93 && serType(floors, 2 * so.a, 2 * so.b);
      if (type) {
        // Surveyed sides are fixed. house-test checks their approaches.
        // For new, unmapped buildings try the other side if a shed is in the way.
        const blocked = p => p.doors.some(d => {
          for (let t = 0; t <= 3; t += 0.3) for (const w of [-0.46, 0, 0.46]) {
            if (other(id, d.x + d.nx * t + w * d.tx, d.z + d.nz * t + w * d.tz)) return true;
          }
          return false;
        });
        let p = seriesPlan(id, outer, so, type, floors, { layout, ent: layout?.side });
        if (p && !layout && blocked(p)) {
          const alt = seriesPlan(id, outer, so, type, floors, { layout, ent: -p.ent });
          if (alt && !blocked(alt)) p = alt;
        }
        if (p) plans.set(id, p);
        continue;
      }
    }
    if (floors > 9) continue;
    // big: a low building of 450–3000 m² (a shop, an office, a public building): planned as a block, its halls taller
    // indus: a building of the industry (style 6) — a hall of one storey over 100 m² is a warehouse's (warehouses.mjs)
    const A = area2(outer), indus = rec[0] === 6; if (indus && floors === 1 && A >= 100) continue;
    const big = floors <= 2 && A > 450, block = floors > 2 || big, cage = block && floors > 1, h = rec[1] / 10, shopB = (rec[6] & 1) === 1;
    if (!town && (h < 3 || h > (floors > 2 ? 34 : big ? (indus ? 16 : 13) : 9.5))) continue;
    if (A < 36 || A > (block ? (indus ? 6000 : 3000) : 450)) continue;
    const inner = offsetRing(outer, -WALL_T); if (!insetOk(outer, inner)) continue;
    let ob = obb(inner); if (!ob || ob.b < 1.7 || ob.a < 2.2) continue;
    const across = o => ({ ...o, ux: -o.uz, uz: o.ux, a: o.b, b: o.a });
    if (layout?.end) { frame = across(frame); ob = across(ob); } else if (town?.end) ob = across(ob);   // end: entered at the end of the house, its stair along it
    // the facade as the page draws it (src/buildings/buildings.js): the family, the plinth, the storey, the bay
    const bb = bboxOf(outer), DH = rowOf ? rowOf((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2) : null;
    let row = rec[0]; if (DH && DH.row != null) row = DH.row;
    const arow = !DH && row === 5 ? (prnd(id, 15) < 0.3 ? 9 : 5) : !DH && row === 6 ? (prnd(id, 16) < (A > 1500 ? 0.7 : A > 400 ? 0.5 : 0.25) ? 10 : 6) : row;   // as buildings.js
    if (!WIN[arow]) continue;
    const yb = town ? town.floors[0] : Math.min(PLINTH_H[row], h * 0.22), fh = town ? town.floors[1] : Math.max(1.5, (h - yb) / floors); if (!town && (fh < 2.5 || fh > (indus ? 7 : big ? 6 : 4.5))) continue;
    if (cage && !(town && floors === 2) && 2 * ob.b < runB(fh) + 2 * MIN_LANDING) continue;   // too shallow for a stair cage
    const bay = BAY[row], sd = Math.floor(prnd(id, 9) * 255) / 255, shop = (rec[6] & 1) === 1;
    const n = outer.length >> 1, E = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, [nx, nz, L] = edgeN(outer, i); E.push({ i, x1: outer[2 * i], z1: outer[2 * i + 1], tx: -nz, tz: nx, nx, nz, L, cnt: Math.max(1, Math.round(L / bay)), blank: L < bay * 0.55, j }); }
    if (town) for (const w of townSides(town, outer)) Object.assign(E[w.i], { open: w.open, yard: !!w.side?.yard }, townBays(town, w));
    const mid = (e, k) => e.bays ? e.bays[k].s : (k + 0.5) * e.L / e.cnt;   // the middle of a bay
    const glass = (e, k, f) => { if (e.bays) return e.bays[k].door ? null : e.bays[k]; if (e.blank || e.L < 0.05) return null; const col = cellCol(arow, sd, k, f, shop), c = WIN[arow][col]; if (!c) return null; const cw = e.L / e.cnt;
      return { col, s0: (k + c[0] / S) * cw, s1: (k + c[2] / S) * cw, y0: yb + (f + 1 - c[3] / S) * fh, y1: yb + (f + 1 - c[1] / S) * fh }; };
    // the doors: in the middle of a bay of the ground floor, where the ground before it is free and the inside behind
    // it; a bay with no window wins, then the longer wall. A back door in a bigger house, on the far side
    const doors = [], ht = Math.min(DOOR.h, fh - 0.4);
    // the industry: where the facade draws a gate (a sectional door, a steel gate: column 3 on the ground) the door is
    // that gate, as wide and as high as it is drawn
    const gateOf = (e, k) => { if (!indus || e.blank || cellCol(arow, sd, k, 0, shop) !== 3) return null; const cw = e.L / e.cnt; return arow === 6 ? { w: cw * 200 / S, ht: Math.min(fh * 216 / S, fh - 0.3) } : { w: cw * 176 / S, ht: Math.min(fh * 210 / S, fh - 0.3) }; };
    // Test the whole approach at body width, including the inside of the
    // threshold. The data sometimes put a shed against or across a house.
    const obstructed = (x, z, nx, nz) => {
      for (let i = -4; i <= 8; i++) {
        const px = x + nx * i * 0.4, pz = z + nz * i * 0.4;
        if (other(id, px, pz) || other(id, px + 0.5 * nz, pz - 0.5 * nx) || other(id, px - 0.5 * nz, pz + 0.5 * nx)) return true;
        if (obstacles && i >= 0) {
          let hit = false;
          obstacles.fences.near(px, pz, 0.7, () => { hit = true; });
          obstacles.yard.near(px, pz, 2.5, (i, d) => { if (d < obstacles.yard.s[i * 6 + 4] + 0.8) hit = true; });
          if (hit) return true;
        }
      }
      return false;
    };
    const tryDoor = (e, k, fallback = false) => {
      // The bank drops 10 m across this hall. A retaining wall runs along
      // the uphill frontage, leaving a clear approach only at either end.
      if (id === 26961 && rec[7][0] === 21758 && rec[7][1] === -8632 &&
          !(e.i === 28 && k === 0 || e.i === 32 && k === e.cnt - 1)) return false;
      const g = gateOf(e, k), s = mid(e, k), town = e.bays?.[k].door ? e.bays[k] : null, W = g ? g.w : Math.min(town ? town.w : DOOR.w, 2 * Math.min(s, e.L - s) - 1.1);
      if (W < 1.15) return false;
      const x = e.x1 + e.tx * s, z = e.z1 + e.tz * s;
      for (const [a, d] of [[0, 0.8], [0, 2.5], [-W / 2, 1.2], [W / 2, 1.2]]) { const px = x + e.tx * a + e.nx * d, pz = z + e.tz * a + e.nz * d; if (other(id, px, pz) || pip(px, pz, outer)) return false; }
      for (const a of [-W / 2 - 0.1, 0, W / 2 + 0.1]) if (!pip(x + e.tx * a - e.nx * (WALL_T + 0.7), z + e.tz * a - e.nz * (WALL_T + 0.7), inner)) return false;
      if (edgeDist(inner, x - e.nx * 1.1, z - e.nz * 1.1) < 0.55 || (!fallback && obstructed(x, z, e.nx, e.nz))) return false;
      if (doors.some(d => Math.hypot(d.x - x, d.z - z) < 3 + (d.w + W) / 2 - DOOR.w)) return false;
      doors.push({ x, z, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w: W, ht: g ? g.ht : town ? town.ht : ht, gate: !!g, edge: e.i, k, s }); if (town && town.lo != null) doors[doors.length - 1].lo = town.lo; return true;
    };
    const cands = [];   // of the doors of a described house those on the street first
    for (const e of E) { if (e.L < (block && !layout && !town?.end ? 5 : 2.4)) continue; for (let k = 0; k < e.cnt; k++) cands.push({ e, k, sc: (glass(e, k, 0) ? 0 : town ? (e.yard ? 34 : 40) : 3) + (gateOf(e, k) ? 4 : 0) + e.L / 8 + prnd(id, 30 + e.i * 7 + k) }); }
    cands.sort((p, q) => q.sc - p.sc);
    if (block) {   // a block: an entrance in a long wall every 26 m or so, a stair cage behind each, clear of the ends
      // and inside the building all across it (an L or a U: not where a wing is shallower); a low hall: a door every 15 m
      const along = wall => {   // the frame of the plan along a wall of the house
        const axis = { ...ob, ux: wall.tx, uz: wall.tz };
        const corners = inner.length / 2;
        const uv = Array.from({ length: corners }, (_, i) => toUV(axis, inner[2 * i], inner[2 * i + 1]));
        axis.a = Math.max(...uv.map(q => Math.abs(q[0])));
        axis.b = Math.max(...uv.map(q => Math.abs(q[1])));
        return axis;
      };
      // a described house in the shape of a saw: a stair behind each of its doors, along the walls they are in
      const own = town && cage ? cands.filter(c => c.e.bays[c.k].door).map(c => c.e) : [];
      const saw = own.length > 0 && !own.some(e => Math.max(Math.abs(ob.ux * e.nz - ob.uz * e.nx), Math.abs(ob.ux * e.nx + ob.uz * e.nz)) > 0.9);
      if (saw) ob = along(own[0]);
      const nEnt = layout?.count ?? (saw ? own.length : cage ? Math.max(1, Math.round(2 * ob.a / 26)) : Math.max(1, Math.min(4, Math.round(Math.sqrt(A) / 15))));
      const gap = saw ? 10 : cage ? Math.max(10, 1.2 * ob.a / nEnt) : 8;
      // the cage: from the door across to the first outer wall behind it (in a wing of an L or a U, its own depth): [v at
      // the door, v at the far end], or null where that is too shallow for a flight and its landings
      const cageIn = (du, dv, sd, compact) => {
        const front = sd * dv - WALL_T, len = 2 * ob.b + 0.6;
        let near = front, far = -ob.b;
        for (const s of [-1, 0, 1]) {
          const u = du + s * (CAGE_W + 0.06), A = toXZ(ob, u, sd * (ob.b + 0.3)), B = toXZ(ob, u, -sd * (ob.b + 0.3));
          const pc = inRoom(inner, A, B).find(([t0, t1]) => ob.b + 0.3 - len * t0 >= front - 0.8 && ob.b + 0.3 - len * t1 < front);
          if (!pc) return null;
          near = Math.min(near, ob.b + 0.3 - len * pc[0]);
          far = Math.max(far, ob.b + 0.3 - len * pc[1]);
        }
        const depth = near - far, run = flightRun(fh, depth);
        if (depth < (compact ? fh / 0.9 : runB(fh)) + 2 * MIN_LANDING) return null;
        // A projecting vestibule can fit the flight but trap the player at the
        // top on alternate floors. Require room to turn left or right at each end.
        const length = Math.min(depth, runB(fh) + 2 * LANDING);
        const half = depth >= length + 4.5 ? length / 2 : depth / 2;
        for (const dir of [-1, 1]) {
          const v = sd * (near - half + dir * (run / 2 + 0.8));
          const exit = side => {
            for (const t of [CAGE_W, CAGE_W + 0.4, CAGE_W + 0.7]) {
              const [x, z] = toXZ(ob, du + side * t, v);
              if (!pip(x, z, inner) || edgeDist(inner, x, z) < 0.5) return false;
            }
            return true;
          };
          if (!exit(-1) && !exit(1)) return null;
        }
        return [sd * near, sd * far];
      };
      // a workshop of several storeys: its cages behind plain doors, its gates (below) into the hall of its ground floor
      const pick = ({ gates = true, fallback = false, compact = false, standalone = false, offset = 0, mapped = false, described = false } = {}) => {
        for (const c of cands) {
          if (described && !c.e.bays[c.k].door) continue;
          if (doors.length >= nEnt) break;
          if (mapped && (!c.front || doors.some(d => d.section === c.section))) continue;
          if (cage && (Math.abs(-ob.uz * c.e.nx + ob.ux * c.e.nz) < 0.9 || (!gates && gateOf(c.e, c.k)))) continue;
          if (!tryDoor(c.e, c.k, fallback)) continue;
          const d = doors[doors.length - 1], [u, dv] = toUV(ob, d.x, d.z);
          if (standalone) { d.cv = false; break; }
          const du = u + offset;
          if (offset) d.cageU = du;
          // On a staggered block an entire section can lie beyond the
          // centre line. Its own outward normal tells us which way is in.
          const side = Math.sign(d.nz * ob.ux - d.nx * ob.uz);
          if (cage && (mapped || described || dv * side > 0)) d.cv = cageIn(du, dv, side, compact);
          if (d.cv && !fallback) {
            const [vn, far] = d.cv, sd = Math.sign(vn - far), depth = Math.min(Math.abs(vn - far), runB(fh) + 2 * LANDING + 4.5);
            for (let t = 0.6; t < depth && d.cv; t += 0.6) for (const s of [-1, 1]) {
              if (other(id, ...toXZ(ob, du + s * CAGE_W / 2, vn - sd * t))) d.cv = null;
            }
          }
          const prior = doors.slice(0, -1);
          const tooClose = cage
            ? prior.some(q => Math.abs(toUV(ob, q.x, q.z)[0] - du) < gap)
            : prior.some(q => Math.hypot(q.x - d.x, q.z - d.z) < gap);
          if (tooClose || (cage && (!d.cv || Math.abs(du) + CAGE_W + 0.4 > ob.a))) doors.pop();
          else if (mapped) { d.section = c.section; d.flats = layout.flats[c.section]; }
        }
      };
      if (cage) {   // prefer a full room beside the stairs over a sliver at the end of the house
        const roomy = ({ e, k }) => {
          const s = mid(e, k); if (e.bays?.[k].door) return true;
          return Math.abs(toUV(ob, e.x1 + e.tx * s, e.z1 + e.tz * s)[0]) + CAGE_W + 4 <= ob.a;
        };
        cands.sort((p, q) => +roomy(q) - +roomy(p));
      }
      if (layout) {
        // A sawtooth outline can have every bay at 45° to the bounding
        // rectangle. Line the stairs up with the longest facing bay.
        const facing = e => layout.side * (e.nz * frame.ux - e.nx * frame.uz);
        if (!E.some(e => facing(e) > 0.9)) {
          const wall = E.filter(e => facing(e) > 0.6).sort((a, b) => b.L - a.L)[0];
          if (wall) {
            ob = along(wall);
          }
        }
        // On a stepped facade, project the centres of the actual window
        // bays into the survey frame. Try the closest clear bay per stair.
        for (const c of cands) {
          const { e, k } = c, s = (k + 0.5) * e.L / e.cnt;
          const u = toUV(frame, e.x1 + e.tx * s, e.z1 + e.tz * s)[0];
          c.front = facing(e) > 0.6;
          c.delta = Infinity;
          layout.u.forEach((v, j) => {
            if (Math.abs(u - v) < c.delta) { c.section = j; c.delta = Math.abs(u - v); }
          });
        }
        cands.sort((p, q) => p.delta - q.delta);
        pick({ mapped: true });
        if (doors.length < nEnt) pick({ mapped: true, compact: true });
        for (const offset of [-0.65, 0.65]) if (doors.length < nEnt) pick({ mapped: true, compact: true, offset });
        // A second outer door leads to the same landing. No second flight.
        if (layout.through) for (const front of doors.slice()) {
          for (const c of cands) {
            if (c.front || c.section !== front.section || c.delta > 3.5 ||
                c.e.nx * front.nx + c.e.nz * front.nz > -0.9 || !tryDoor(c.e, c.k)) continue;
            Object.assign(doors[doors.length - 1], { cv: false, section: front.section, flats: front.flats });
            break;
          }
        }
      }
      // the described door in an end wall or in the teeth of a saw first, its stair shifted a little where a corner is too close
      if (town?.end || saw) for (const offset of [0, -0.65, 0.65]) if (doors.length < nEnt) pick({ compact: true, offset, described: true });
      if (!doors.length) pick({ gates: !indus });
      if (!doors.length && indus) pick();
      // On an overlapping footprint the only clear flight may run lengthwise
      // from a door in the end wall. Plan the whole floor in that frame.
      if (cage && !doors.length) {
        const long = ob;
        ob = across(long);
        pick();
        if (!doors.length) ob = long;
      }
      if (cage && !doors.length) pick({ compact: true });
      // The centre of a bay can be just too close to the corner for a cage.
      // Keep the doorway on the bay and shift the flight within the landing.
      if (cage) for (const offset of [-0.65, 0.65]) if (!doors.length) pick({ compact: true, offset });
      // In a two-storey hall with no clear cage, fit a straight flight in
      // the free part of the room, independent of the entrance.
      if (floors === 2 && !doors.length) pick({ standalone: true });
      if (!doors.length) pick({ fallback: true, compact: true });
      if (town) for (const c of cands) {   // the rest of its doors: into the rooms, clear of the cages
        if (!c.e.bays[c.k].door || doors.some(d => d.edge === c.e.i && d.k === c.k) || !tryDoor(c.e, c.k)) continue;
        const d = doors[doors.length - 1], du = toUV(ob, d.x, d.z)[0]; d.cv = false;
        if (doors.slice(0, -1).some(q => q.cv && Math.abs((q.cageU ?? toUV(ob, q.x, q.z)[0]) - du) < CAGE_W + d.w / 2 + 1.8)) doors.pop();
      }
      if (cage && indus) for (const c of cands) {   // up to two gates, clear of the cages: no cage behind a gate
        if (doors.filter(d => d.cv === false).length >= 2) break; if (!gateOf(c.e, c.k) || !tryDoor(c.e, c.k)) continue;
        const d = doors[doors.length - 1], du = toUV(ob, d.x, d.z)[0];
        if (doors.slice(0, -1).some(q => q.cv && Math.abs(toUV(ob, q.x, q.z)[0] - du) < CAGE_W + d.w / 2 + 1.5)) doors.pop(); else d.cv = false;
      }
    } else if (!cands.some(c => tryDoor(c.e, c.k))) cands.some(c => tryDoor(c.e, c.k, true));
    if (!doors.length) continue;
    if (!block && town) { for (const c of cands) if (c.e.bays[c.k].door && !doors.some(d => d.edge === c.e.i && d.k === c.k)) tryDoor(c.e, c.k); }
    if (!block && A > 110 && doors.length < 2) { const d0 = doors[0]; for (const c of cands.filter(c => c.e.nx * d0.nx + c.e.nz * d0.nz < -0.5)) if (tryDoor(c.e, c.k)) break; }
    // the windows where the facade draws glass, none in a bay with a door
    const wins = town ? townWins(town, E, doors, yb, fh, floors) : [];
    if (!town) for (const e of E) for (let f = 0; f < floors; f++) for (let k = 0; k < e.cnt; k++) {
      if (f === 0 && doors.some(d => d.edge === e.i && d.k === k)) continue;
      const g = glass(e, k, f); if (!g || g.s0 < 0.45 || g.s1 > e.L - 0.45 || g.y1 - g.y0 < 0.5 || g.s1 - g.s0 < 0.35 || g.y1 > h - 0.25) continue;
      wins.push({ edge: e.i, x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, ...g, ck: k, cf: f });   // ck, cf: its cell of the facade (house-draw.js lights the room as the shader lights the pane)
    }
    const o = ob, { flights, holes, rails, parts, furn, rooms, cages, cor } = furnish(id, o, inner, doors, wins, floors, fh, block, (big && shopB) || (block && indus), indus, false, other);
    if (block && flights.some(f => { for (let i = 0; i < 8; i += 2) { const x = f.ring[i] + (f.cx - f.ring[i]) * 0.02, z = f.ring[i + 1] + (f.cz - f.ring[i + 1]) * 0.02; if (!pip(x, z, inner)) return true; } return false; })) continue;   // a flight out of a notch of the outline
    const more = town ? { town: true, deep: TOWN_DEEP, pits: porchSteps(doors, flights, yb) } : null;
    plans.set(id, { id, house: true, block, big, indus, shop: big && shopB, layout, outer, inner, h, row, arow, yb, fh, floors, ceil: floors * fh - 0.2, slab: SLAB, doors, wins, flights, holes, rails, parts, furn, rooms, cages, cor, o, ...more });
  }
  return plans;
}

// the steps inside each door that stands lower than the floor (lo), from its threshold up to the floor: a flight walked in
// (entry), in a pit of the ground floor. Returns the pits
function porchSteps(doors, flights, yb) {
  const pits = [];
  for (const d of doors) {
    if (d.lo == null) continue;
    const n = Math.max(1, Math.round((yb - d.lo) / 0.17)), D = n * 0.28, cx = d.x - d.nx * (WALL_T + D / 2), cz = d.z - d.nz * (WALL_T + D / 2);
    const st = { cx, cz, ux: -d.nx, uz: -d.nz, ha: D / 2, hb: 0.72, y0: d.lo - yb, y1: 0, ring: rect(cx, cz, -d.nx, -d.nz, D / 2, 0.72), entry: true, steps: n };
    flights.push(st); pits.push(st.ring);
  }
  return pits;
}
/* A described house (src/fortress/town-houses.mjs): the places on an edge where a door may be — its doors on the ground,
   then the windows of the ground floor for a house whose own doors do not do — and its windows, open as those of any home */
function townBays(T, w) {
  const [yb, fh] = T.floors, bays = [];
  for (const o of w.open) {
    if (o.k === 'door' && o.y0 < yb + 0.8) {   // the threshold: at the floor, or lower with steps inside (no more than six); on a street under the level of the house too
      const lo = Math.max(T.street ? -9 : 0.1, o.y0, yb - 1.02), low = yb - lo > 0.2;
      bays.push({ s: o.s, w: Math.max(1.2, Math.min(2.4, 2 * o.hw)), door: true, ht: Math.min(fh - 0.35, Math.max(o.y1, (low ? lo : yb) + 2.05) - yb), lo: low ? lo : null });
    } else if (o.k === 'win' && o.y0 >= yb + 0.2 && o.y1 < yb + fh) bays.push({ s: o.s, door: false });
  }
  return { bays, cnt: bays.length };
}
function townWins(T, E, doors, yb, fh, floors) {
  const wins = [];
  for (const e of E) for (const o of e.open || []) {
    if (o.k !== 'win' || 2 * o.hw < 0.45 || o.s - o.hw < 0.45 || o.s + o.hw > e.L - 0.45) continue;
    const f = Math.floor(((o.y0 + o.y1) / 2 - yb) / fh); if (f < 0 || f >= floors || o.y0 < yb + f * fh + 0.1 || o.y1 > yb + (f + 1) * fh - 0.1) continue;
    if (doors.some(d => d.edge === e.i && Math.abs(d.s - o.s) < d.w / 2 + o.hw + 0.05 && o.y0 < yb + d.ht + 0.05)) continue;
    wins.push({ edge: e.i, x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, s0: o.s - o.hw, s1: o.s + o.hw, y0: o.y0, y1: o.y1, ck: Math.round(o.s), cf: f, panes: panesOf(T, o), rail: 4, bar: barsOf(T, o) });
  }
  return wins;
}

/* A standard block (src/buildings/series.js serWing draws it): the rectangle of its series, its entrances on the mapped
   side of each section, a few steps up inside each door from the porch to the ground floor (the
   porch of serEntrance is lower than the plinth), and its windows where the atlas of the series draws them
   (seriesAtlas: the axes of SER, a storey of 2.8 m over the plinth yb; the landing windows straddle the storeys). The
   inside as in any other block (furnish). ring: the outline of the data the page levels the house on. */
function seriesPlan(id, ring, so, type, fl, opt = {}) {
  const { layout } = opt;
  const SP = SER[type], fh = 2.8, yb = SP.yb, H = yb + fl * fh, L = 2 * so.a, nSec = layout?.count ?? serSections(L, type, fl, opt.wing), secW = L / nSec, sc = secW / SP.W;
  const ent = opt.ent || 1, oth = opt.oth || (layout?.through ? 'A' : type === 'k5' && prnd(id, 52) > 0.65 ? 'C' : 'B'), hp = type === 'k5' && prnd(id, 70) < 0.45 ? 0.3 : 0.45;   // as serBuild, serEntStyle
  const { ux, uz, a, b } = so, vx = -uz, vz = ux, P = (su, sv) => [so.cx + ux * su * a + vx * sv * b, so.cz + uz * su * a + vz * sv * b];
  let outer = [...P(-1, -1), ...P(1, -1), ...P(1, 1), ...P(-1, 1)];
  if (area2(outer) < 0) outer = [...P(-1, 1), ...P(1, 1), ...P(1, -1), ...P(-1, -1)];
  const inner = offsetRing(outer, -WALL_T); if (!insetOk(outer, inner)) return null;
  const E = []; for (let i = 0; i < 4; i++) { const [nx, nz, Le] = edgeN(outer, i); E.push({ i, x1: outer[2 * i], z1: outer[2 * i + 1], tx: -nz, tz: nx, nx, nz, L: Le }); }
  const edgeOf = (nx, nz) => E.find(e => e.nx * nx + e.nz * nz > 0.9), sOf = (e, x, z) => (x - e.x1) * e.tx + (z - e.z1) * e.tz;
  // the entrances: the door of serEntrance (1.5 m wide, open up to its transom 2.07 m over the porch at hp)
  const doors = [], pits = [];
  for (const side of layout?.through ? [ent, -ent] : [ent]) for (let k = 0; k < nSec; k++) {
    const ef = edgeOf(vx * side, vz * side);
    const [x, z] = P((layout?.u[k] ?? (-a + (k + 0.5) * secW)) / a, side), s = sOf(ef, x, z);
    doors.push({ x, z, tx: ef.tx, tz: ef.tz, nx: ef.nx, nz: ef.nz, w: 1.5, ht: hp + 2.07 - yb, gate: false, edge: ef.i, k, s, lo: hp,
      section: k, flats: layout?.flats[k], cv: side === ent ? undefined : false });
  }
  // the windows: [y0, y1] over the level the house stands at; along a side the façade runs from its corner −1 to +1
  // ck, cf, cw: the cell of the façade (the section, the storey) and the id of the window in the atlas (seriesAtlas: an axis ++wid % 16,
  // the stairs 15): house-draw.js lights the room behind as the series shader lights the pane
  const wins = [], win = (e, p0, p1, y0, y1, ck, cf, cw, panes = 2) => { const s0 = sOf(e, p0[0], p0[1]), s1 = sOf(e, p1[0], p1[1]); wins.push({ edge: e.i, x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, s0: Math.min(s0, s1), s1: Math.max(s0, s1), y0, y1, ck, cf, cw, panes }); };
  for (const sv of [-1, 1]) {
    const e = edgeOf(vx * sv, vz * sv), axes = SP[sv === ent ? 'A' : oth], at = u => P(u / a, sv);
    for (let f = 0; f < fl; f++) {
      const v = f === 0 ? 0 : f === fl - 1 ? 2 : 1, y = yb + f * fh;
      for (let k = 0; k < nSec; k++) for (let j = 0; j < axes.length; j++) {
        // Same divisions as seriesAtlas. The tall glazed staircase has horizontal bars only.
        const [fr, kind] = axes[j], c = -a + (k + fr) * secW, one = (m, w, y0, y1) => win(e, at(c + (m - w / 2) * sc), at(c + (m + w / 2) * sc), y + y0, y + y1, k, f, kind === 'S' ? 15 : (j + 1) % 16,
          kind === 'S' && opt.strip ? 0 : kind === 'L' ? 3 : w < 1 ? 1 : 2);
        if (kind === 'S') { if (opt.strip) { if (f === 0) one(0, 1.24, 1.8, fl * fh - 0.1); } else if (v < 2) one(0, 1.0, 2.2, 3.4); continue; }   // the landing window over this storey and the next; the stairs glazed from the canopy to the roof
        if (kind === 'B' && v > 0) { const dl = fr > 0.5 ? 1 : -1; one(-dl * 0.68, 0.72, 0.944, 2.22); one(dl * 0.38, 1.2, 0.85, 2.3); continue; }   // the glazed part of the balcony door
        one(0, kind === 'L' ? 1.8 : kind === 'R' || kind === 'B' ? 1.5 : 1.2, 0.85, 2.3);
      }
    }
  }
  for (const su of [-1, 1]) { const e = edgeOf(ux * su, uz * su), at = t => P(su, t), w = 1.2 * b / 6;
    for (let f = 0; f < fl; f++) SP.end.forEach(([fr], j) => { const t = -1 + 2 * fr; win(e, at(t - w / (2 * b)), at(t + w / (2 * b)), yb + f * fh + 0.85, yb + f * fh + 2.3, 0, f, (j + 1) % 16); }); }
  const o = { cx: so.cx, cz: so.cz, ux, uz, a: a - WALL_T, b: b - WALL_T, fill: 1 };
  const { flights, holes, rails, parts, furn, rooms, cages, cor } = furnish(id, o, inner, doors, wins, fl, fh, true, false, false, true);
  pits.push(...porchSteps(doors, flights, yb));
  return { id, house: true, block: true, ser: type, ent, layout, ring, outer, inner, h: H, yb, fh, floors: fl, ceil: fl * fh - 0.2, slab: SLAB, doors, wins, flights, holes, rails, parts, furn, rooms, cages, cor, pits, o };
}

/* The inside of a house or a block in the frame o of its room (u along its long side, half a; v across, half b): the
   stairs, the holes of the slabs, the rails, the partitions storey by storey and the rooms between them.
   hall: the ground floor is one hall (a shop, a workshop), ser: a standard block of flats */
function furnish(id, o, inner, doors, wins, floors, fh, block, hall = false, indus = false, ser = false, other = null) {
  const a = o.a, b = o.b, R = k => prnd(id, 60 + k);
  const doorUV = doors.map(d => toUV(o, d.x - d.nx * (WALL_T + 0.6), d.z - d.nz * (WALL_T + 0.6)));
  // Four corners can fit while an entire notch crosses the stairs. Check each
  // edge of a proposed flight or doorway in the actual floor polygon.
  const inside = q => {
    const corners = [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]].map(([u, v]) => toXZ(o, u, v));
    return corners.every(([x, z]) => pip(x, z, inner)) && corners.every((p, i) => {
      const span = inRoom(inner, p, corners[(i + 1) % 4])[0];
      return span && span[0] === 0 && span[1] === 1;
    });
  };
  const nearDoor = (q, m) => doorUV.some(([u, v]) => u > q[0] - m && u < q[2] + m && v > q[1] - m && v < q[3] + m);
  // Window ends in the floor frame, on a long side or on an end.
  const wuv = wins.map(w => { const p = toUV(o, w.x1 + w.tx * w.s0, w.z1 + w.tz * w.s0), q = toUV(o, w.x1 + w.tx * w.s1, w.z1 + w.tz * w.s1), al = Math.abs(w.tx * o.ux + w.tz * o.uz);
    return { p, q, lng: al > 0.9, end: al < 0.1, side: p[1] + q[1] > 0 ? 1 : -1, eu: p[0] + q[0] > 0 ? 1 : -1 }; });
  const wu = wuv.filter(w => w.lng).map(w => [Math.min(w.p[0], w.q[0]) - 0.2, Math.max(w.p[0], w.q[0]) + 0.2, w.side]);
  const wv = wuv.filter(w => w.end).map(w => [Math.min(w.p[1], w.q[1]) - 0.2, Math.max(w.p[1], w.q[1]) + 0.2]);
  // a wall never meets a window: it moves along to the nearest pier between them (and off the spans bad)
  const clear = (c, ws, bad) => !ws.some(([w0, w1]) => c > w0 - 0.06 && c < w1 + 0.06) && !bad.some(([p, q]) => c > p && c < q);
  const pier = (u, p, q, ws, m = 1.5, bad = []) => { for (let t = 0; t <= 48; t++) { const c = u + (t & 1 ? -1 : 1) * Math.ceil(t / 2) * 0.1; if (c > p + m && c < q - m && clear(c, ws, bad)) return c; } return null; };
  const ov = (p0, p1, q0, q1) => Math.max(0, Math.min(p1, q1) - Math.max(p0, q0));
  // A straight flight with a real landing at BOTH ends. First try the long and
  // short outside walls. In a notched house also try positions inside the wings.
  let stair = null, ST = null;
  if (floors === 2 && (!block || doors.every(d => d.cv === false))) {
    const run = Math.min(fh / RISE, 2 * a - 2.35);
    for (const search of [false, true]) {
      if (run < fh / 0.9) break;
      for (let t = 0; t < 8; t++) {
        const al = t < 4, A = al ? a : b, Bt = al ? b : a, M = al ? (s, w) => [s, w] : (s, w) => [w, s];
        const ss = (t & 1 ? -1 : 1) * (R(1) < 0.5 ? 1 : -1), st = (t & 2 ? -1 : 1) * (R(2) < 0.5 ? 1 : -1);
        const box2 = (p0, p1, q0, q1) => { const P = M(p0, q0), Q = M(p1, q1); return [Math.min(P[0], Q[0]), Math.min(P[1], Q[1]), Math.max(P[0], Q[0]), Math.max(P[1], Q[1])]; };
        const pad = search ? 1.1 : 1.6;
        if (2 * A < run + 2 * pad) continue;
        for (let off = 0.08; off <= (search ? Bt : 0.08); off += 0.55) {
          const t0 = st * (Bt - off), t1 = t0 - st * STAIR_W;
          for (let shift = 0; shift <= (search ? 2 * A - run - 2 * pad : 0); shift += 0.55) {
            const sh = ss * (A - pad - shift - (search ? 0.075 : 0)), sl = sh - ss * run;
            const land = box2(sl - ss * pad, sh + ss * pad, t0, t1), q = box2(sl, sh, t0, t1);
            if (nearDoor(q, 1.15) || !inside([land[0] + 0.04, land[1] + 0.04, land[2] - 0.04, land[3] - 0.04])) continue;
            let blocked = false;
            if (other) for (let s = sl - ss * 1.2; (sh - s) * ss >= -1.21 && !blocked; s += ss * 0.4) {
              for (const w of [t0 - st * 0.2, (t0 + t1) / 2, t1 + st * 0.2]) if (other(id, ...toXZ(o, ...M(s, w)))) blocked = true;
            }
            let pen = off + shift * 0.1 + (al ? 0 : 0.6) + t * 0.01 + (blocked ? 100 : 0);
            for (const w of wuv) if ((al ? w.lng && w.side === st : w.end && w.eu === st)) {
              const k = al ? 0 : 1;
              pen += ov(q[k], q[k + 2], Math.min(w.p[k], w.q[k]), Math.max(w.p[k], w.q[k]));
            }
            if (!ST || pen < ST.pen) ST = { pen, al, M, ss, sh, sl, t0, t1, land };
            if (!blocked) break;
          }
        }
      }
      if (ST && ST.pen < 100) break;
    }
    if (ST) {
      const { al, M, ss, sh, sl, t0, t1 } = ST, [cx, cz] = toXZ(o, ...M((sh + sl) / 2, (t0 + t1) / 2));
      const ux = (al ? o.ux : -o.uz) * ss, uz = (al ? o.uz : o.ux) * ss;
      stair = { cx, cz, ux, uz, ha: run / 2, hb: STAIR_W / 2, y0: 0, y1: fh, ring: rect(cx, cz, ux, uz, run / 2, STAIR_W / 2) };
    }
  }
  const parts = [], walls = [];   // walls: [u0, v0, u1, v1] in the frame, each with its doorway (dc null: none)
  const wall = (u0, v0, u1, v1, dc, f0 = 0, cg = false) => walls.push({ u0, v0, u1, v1, dc, f0, cg });
  const flights = [], holes = [], rails = [], cages = [], rooms = [];   // rooms: {q: [u0, v0, u1, v1], f0, use}
  for (let j = 0; j < floors; j++) holes.push([]);
  const taken = [];   // keep racks clear of the stairs, landings, corridor and doorways
  let cor = null;   // the corridor along a block [v0, v1], or the line of the wall along its middle [s, s]
  if (block) {
    // The flights alternate lanes. Their side walls end at the last tread:
    // both landings open out onto the floor, including the one over the entrance.
    const hw = CAGE_W / 2 - 0.03, need = runB(fh) + 2 * LANDING, W = CAGE_W + 0.06, f0 = hall ? 1 : 0, big = floors <= 2;
    const cd = floors > 1 ? doors.map((d, di) => {
      if (d.cv === false) return null;
      const [u, dv] = toUV(o, d.x, d.z), side = dv > 0 ? 1 : -1;
      const [vn, vfar] = d.cv || [side * b, -side * b];
      return { d, di, du: d.cageU ?? u, sd: Math.sign(vn - vfar), vn, vfar };
    }).filter(Boolean) : [];
    // Shallow blocks and irregular wings have a single row of large rooms. Only
    // divide a deep floor lengthwise where both rows still have usable depth.
    const CW = 3.4, reach = (c, cr) => c.sd * (c.vn - (c.sd > 0 ? cr[1] : cr[0]));
    if (!ser && !big && o.fill >= 0.9 && 2 * b >= need + CW + 5) {
      const centres = [0];
      if (new Set(cd.map(c => c.sd)).size === 1) centres.push(cd[0].sd * (b - need - CW / 2));
      for (const centre of centres) for (let t = 0; t <= 12 && !cor; t++) {
        const mid = centre + (t & 1 ? -1 : 1) * Math.ceil(t / 2) * 0.1, cr = [mid - CW / 2, mid + CW / 2];
        if (b - Math.abs(mid) - CW / 2 >= 5 && cd.every(c => reach(c, cr) >= need - 0.01) && clear(cr[0], wv, []) && clear(cr[1], wv, [])) cor = cr;
      }
    }
    if (!cor && o.fill >= 0.9 && 2 * b >= 14) {
      const s = pier(0, -b, b, wv, 5.5);
      if (s != null) cor = [s, s];
    }
    const spine = cor && cor[0] === cor[1];
    if (cor && !spine) taken.push([-a, cor[0] - 0.1, a, cor[1] + 0.1]);
    for (const c of cd) {
      const { d, di, du, sd, vn, vfar } = c, depth = Math.abs(vfar - vn);
      const hr = flightRun(fh, depth) / 2;
      let vf = depth < need + 4.5 ? vfar : vn - sd * need;
      if (cor && !spine && reach(c, cor) <= depth) vf = sd > 0 ? cor[1] : cor[0];
      d.cv = [vn, vf];
      const vc = (vn + vf) / 2, v0 = Math.min(vn, vf), v1 = Math.max(vn, vf);
      cages.push({ du, v0, v1, vn, vf, f0 });
      for (let k = 0; k + 1 < floors; k++) {
        const lane = k % 2 ? 1 : -1, dir = k % 2 ? sd : -sd, [cx, cz] = toXZ(o, du + lane * CAGE_W / 2, vc), ux = -o.uz * dir, uz = o.ux * dir, ring = rect(cx, cz, ux, uz, hr, hw);
        flights.push({ cx, cz, ux, uz, ha: hr, hb: hw, y0: k * fh, y1: (k + 1) * fh, ring, cage: di, k });
        holes[k + 1].push(ring);
        rails.push({ r: [...toXZ(o, du, vc - hr), ...toXZ(o, du, vc + hr)], y: (k + 1) * fh, divider: true },
          { r: [...toXZ(o, du, vc - dir * hr), ...toXZ(o, du + lane * CAGE_W, vc - dir * hr)], y: (k + 1) * fh });
      }
      for (const s of [-1, 1]) wall(du + s * W, vc - hr, du + s * W, vc + hr, null, 0, toXZ(o, du, vc));
      taken.push([du - W - 0.3, v0 - 0.3, du + W + 0.3, v1 + 0.3]);
      for (const [lo, hi] of [[v0, vc - hr], [vc + hr, v1]]) taken.push([du - W - 1.8, lo, du + W + 1.8, hi]);
    }

    // Cross walls keep a full room beside each stairwell. Line the openings up
    // within each row so the next passage is visible from the previous one.
    const spacing = big ? 13 : 10.5, use = indus ? 'works' : (cor && !spine) || big ? 'office' : 'flat';
    const rows = cor && !spine ? [[cor[1], b, 1], [-b, cor[0], -1]] : [[-b, b, 0]];
    const reserved = doorUV.map(([u], i) => [u - doors[i].w / 2 - 1, u + doors[i].w / 2 + 1]);
    if (ST) reserved.push([ST.land[0] - 1.5, ST.land[2] + 1.5]);
    for (const [h0, h1, hs] of rows) {
      const active = cages.filter(c => ov(h0, h1, c.v0, c.v1) > 0.3);
      const bad = reserved.concat(active.map(c => [c.du - W - 4, c.du + W + 4]));
      const ws = wu.filter(w => !hs || w[2] === hs);
      const spans = [];
      let start = -a;
      for (const c of active.sort((p, q) => p.du - q.du)) {
        if (c.v0 > h0 + 0.3 || c.v1 < h1 - 0.3 || c.du - W < start + 4 || c.du + W > a - 4) continue;
        spans.push([start, c.du - W]); start = c.du + W;
      }
      spans.push([start, a]);
      for (const [p, q] of spans) {
        const n = Math.round((q - p) / spacing), cuts = [p];
        for (let i = 1; i < n; i++) {
          const u = pier(p + (q - p) * i / n, cuts[cuts.length - 1], q, ws, 5, bad);
          if (u == null) continue;
          cuts.push(u);
          for (const [lo, hi] of spine ? [[h0, cor[0]], [cor[0], h1]] : [[h0, h1]]) {
            wall(u, lo - 0.05, u, hi + 0.05, (lo + hi) / 2, f0);
          }
        }
        cuts.push(q);
        for (let i = 1; i < cuts.length; i++) {
          const x0 = cuts[i - 1], x1 = cuts[i];
          for (const [lo, hi] of spine ? [[h0, cor[0]], [cor[0], h1]] : [[h0, h1]]) rooms.push({ q: [x0, lo, x1, hi], f0, use });
          if (!cor) continue;
          const v = spine ? cor[0] : hs > 0 ? h0 : h1;
          let pieces = [[x0, x1]];
          for (const c of cages) if (v >= c.v0 - 1 && v <= c.v1 + 1) {
            // A wall alongside the last tread must not cut off the turn onto
            // the landing, even if its centre falls just outside the cage.
            const gap = W + 1.5;
            pieces = pieces.flatMap(([l, r]) => [[l, Math.min(r, c.du - gap)], [Math.max(l, c.du + gap), r]]).filter(([l, r]) => r > l);
          }
          for (const [l, r] of pieces) if (r - l >= 4) wall(l, v, r, v, (l + r) / 2, f0);
        }
      }
    }
    if (hall) rooms.push({ q: [-a, -b, a, b], f0: 0, f1: 1, use: 'hall' });
  } else {
    // Small homes are open plan. A larger one can have two rooms if the wall
    // clears both landings, all entrances and the windows on both facades.
    let up = null;
    if (o.fill > 0.9 && 2 * a >= 11.5 && 4 * a * b * o.fill >= 90) {
      const bad = doorUV.map(([u]) => [u - 1.6, u + 1.6]);
      if (ST) bad.push([ST.land[0] - 0.6, ST.land[2] + 0.6]);
      up = pier((R(3) - 0.5) * 0.3 * a, -a, a, wu, 4.5, bad);
      if (up != null) wall(up, -b - 0.05, up, b + 0.05, (R(4) - 0.5) * Math.max(0, b - DW));
    }
    for (const [u0, u1] of up == null ? [[-a, a]] : [[-a, up], [up, a]]) rooms.push({ q: [u0, -b, u1, b], f0: 0, use: 'home' });
  }
  // each partition on each storey: solid pieces either side of its doorway, a lintel over it
  for (const w of walls) {
    const along = w.u0 === w.u1 ? 1 : 0, S0 = along ? w.v0 : w.u0, S1 = along ? w.v1 : w.u1, dw = DW / 2;
    const P = (s, t) => along ? toXZ(o, w.u0, s) : toXZ(o, s, w.v0), ax = along ? -o.uz : o.ux, az = along ? o.ux : o.uz;
    // Clip to each wing of an L or U separately. Omit a partition which would
    // seal a narrow wing or cut through a landing or the entrance to a hall.
    for (const [p0, p1] of inRoom(inner, P(S0), P(S1))) {
      const s0 = S0 + (S1 - S0) * p0 - (p0 > 0 ? 0.05 : 0), s1 = S0 + (S1 - S0) * p1 + (p1 < 1 ? 0.05 : 0); if (s1 - s0 < 0.4) continue;
      const span = along ? [w.u0, s0, w.u0, s1] : [s0, w.v0, s1, w.v0];
      if (w.dc != null && (s1 - s0 < DW + 1.2 || nearDoor(span, 1.4) || (ST && overlap(span, ST.land, 0.5)))) continue;
      const c = w.dc == null ? null : w.dc > s0 + dw + 0.45 && w.dc < s1 - dw - 0.45 ? w.dc : (s0 + s1) / 2;
      if (c != null) {
        const opening = along ? [w.u0 - 1.8, c - dw - 0.4, w.u0 + 1.8, c + dw + 0.4] : [c - dw - 0.4, w.v0 - 1.8, c + dw + 0.4, w.v0 + 1.8];
        if (!inside(opening)) continue;
        taken.push(opening);
      }
      for (let f = w.f0; f < floors; f++) {
        const y0 = f * fh, y1 = f === floors - 1 ? floors * fh - 0.2 : (f + 1) * fh - SLAB;
        for (const [p0, p1, z0] of c == null ? [[s0, s1, y0]] : [[s0, c - dw, y0], [c + dw, s1, y0], [c - dw, c + dw, y0 + DOOR.h]]) {
          if (p1 - p0 < 0.05 || z0 >= y1) continue; const [cx, cz] = P((p0 + p1) / 2);
          parts.push({ cx, cz, ux: ax, uz: az, ha: (p1 - p0) / 2, hb: 0.06, y0: z0, y1, door: z0 > y0, cg: w.cg });
        }
      }
    }
    taken.push(along ? [w.u0 - 0.06, S0, w.u0 + 0.06, S1] : [S0, w.v0 - 0.06, S1, w.v0 + 0.06]);
  }
  if (ST) taken.push([ST.land[0] - 1, ST.land[1] - 1, ST.land[2] + 1, ST.land[3] + 1]);
  // Room use controls the finishes and lights only. No household props in the
  // drawing or in the shared collision and shooting plan.
  const homes = rooms.filter(r => r.use === 'home').sort((p, q) => (q.q[2] - q.q[0]) - (p.q[2] - p.q[0]));
  for (const [i, r] of homes.entries()) r.kd = [i ? 'kitchen' : 'living', 'bed'];
  const furn = [];
  // Fixed shelving in the ground-floor halls of shops and workshops.
  if (hall) for (let v = -b + 2.6, r = 0; v <= b - 2.6; v += 3.6, r++) for (let u = -a + 2 + R(100 + r) * 1.2; u + 3.2 <= a - 1.5; u += 4.8) {
    const q = [u, v - 0.3, u + 3.2, v + 0.3];
    if (!inside(q) || nearDoor(q, 2.2) || taken.some(z => overlap(q, z, 0.6))) continue;
    const [cx, cz] = toXZ(o, u + 1.6, v);
    furn.push({ cx, cz, ux: o.ux, uz: o.uz, ha: 1.6, hb: 0.3, y0: 0, ht: 1.6, kind: 7 });
  }
  // the hole of the stairs in the slab, the rail round it upstairs (not at its head, where the flight comes up)
  if (stair) {
    const { M, sh, sl, t0, t1 } = ST, X = (s, t) => toXZ(o, ...M(s, t));
    holes[1].push(stair.ring);
    for (const t of [t0, t1]) rails.push({ r: [...X(sl, t), ...X(sh, t)], y: fh, divider: true });
    rails.push({ r: [...X(sl, t0), ...X(sl, t1)], y: fh });
    flights.push(stair);
  }
  return { flights, holes, rails, parts, furn, rooms, cages, cor };
}

/* The open parts of a house for buildingAt (whAt in warehouses.mjs): fa — the absolute level of its floor, gb — the
   level it stands at (its windows are over it), groundRef: the server's guess of fa when it differs. The openings and the
   things of the rooms are worked out, each by themselves, when somebody asks for them (a bullet, a body, a lamp at the load): the city has
   6300 such houses, and all at once they were 160 MB of the page (measured 2026-12-25). keepHouses(n): of n houses at most,
   the first asked for are forgotten first; without it all are kept (the server, whose bots walk the whole city).
   lv: storeys of different heights, the level of each floor */
let most = Infinity, asked = [];
function keepHouses(n) { most = n; forget(); }
function forget() { if (asked.length <= most) return; const k = asked.length - (most >> 1); for (let i = 0; i < k; i++) asked[i].sets = null; asked = asked.slice(k); }
class HouseOpen {
  constructor(plan, fa, gb) {
    const fh = plan.fh, lv = plan.lv, slabs = [{ y0: fa - 3, y: fa, slab: true, holes: plan.pits && plan.pits.length ? plan.pits : null }];   // the ground floor: the plinth under it is solid (not the steps up from a porch)
    if (plan.slabs) for (const s of plan.slabs) slabs.push({ y0: fa + s.y0, y: fa + s.y, ring: s.ring, bb: s.ring && bboxOf(s.ring), holes: s.holes && s.holes.length ? s.holes : null, slab: true });   // each over its own outline
    else for (let k = 1; k < plan.floors; k++) slabs.push({ y0: fa + k * fh - plan.slab, y: fa + k * fh, holes: plan.holes[k].length ? plan.holes[k] : null, slab: true });
    const up = [...plan.flights, ...(plan.entries || []).map(s => ({ ...s, entry: true }))], ramps = up.length ? up.map(s => ({ ring: s.ring, bb: bboxOf(s.ring), cx: s.cx, cz: s.cz, ux: s.ux, uz: s.uz, ha: s.ha, y0: fa + s.y0, y1: fa + s.y1, prop: true, kind: 6, base: 0, top: s.y1, entry: s.entry, th: s.th })) : null;
    Object.assign(this, { plan, level: gb, inner: plan.inner, ib: bboxOf(plan.inner), rooms: [plan.inner], ceil: fa + plan.ceil, fh, lv, slabs, ramps, ways: plan.entries && ramps.filter(r => r.entry), vault: plan.vault, top: gb + plan.h, roof: plan.landmark ? plan.roof : null, floor: fa, lows: plan.lows?.map(q => ({ ring: q.ring, y: fa + q.y })), house: true, sets: null });   // roof: of a landmark of parts of different heights (server roofOver)
  }
  get doors() { const s = this.kept(); return s.doors || (s.doors = this.openings()); }
  get props() { return this.things().props; }
  get pf() { return this.things().pf; }       // the things of each storey (whAt looks at one)
  get near() { return this.things().near; }
  kept() { if (!this.sets) { asked.push(this); forget(); this.sets = {}; } return this.sets; }
  openings() {
    const { plan, floor: fa, level: gb } = this, doors = [];
    for (const d of plan.doors) { const W = d.w / 2, T = -(d.t ?? WALL_T) - 0.3, r = []; for (const [a, b] of [[-W, 0.3], [W, 0.3], [W, T], [-W, T]]) r.push(d.x + d.tx * a + d.nx * b, d.z + d.tz * a + d.nz * b); doors.push({ r, bb: bboxOf(r), y: fa + d.ht }); }
    for (const w of plan.gaps || plan.wins) { const T = -(w.wt ?? WALL_T) - 0.3, r = []; for (const [s, b] of [[w.s0, 0.3], [w.s1, 0.3], [w.s1, T], [w.s0, T]]) r.push(w.x1 + w.tx * s + w.nx * b, w.z1 + w.tz * s + w.nz * b); doors.push({ r, bb: bboxOf(r), y0: gb + w.y0, y: gb + w.y1 }); }
    return doors;
  }
  things() {
    const s = this.kept(); if (s.pf) return s;
    const { plan, floor: fa, fh, lv } = this;   // lv: storeys of different heights, the level of each floor
    const props = [], pf = Array.from({ length: plan.floors }, () => []);
    const add = (cx, cz, ux, uz, ha, hb, y0, y1, kind) => { const ring = rect(cx, cz, ux, uz, ha, hb), p = { ring, bb: bboxOf(ring), top: y1, y: fa + y1, y0: y0 > 0.3 ? fa + y0 : undefined, kind, prop: true, base: 0 }; props.push(p);
      if (!lv) { pf[Math.min(plan.floors - 1, Math.floor(y0 / fh + 0.01))].push(p); return; }
      for (let k = storeyOf(plan, y0 + 0.01), e = storeyOf(plan, y1 - 0.01); k <= e; k++) pf[k].push(p); };   // (a thing through several storeys: in each)
    for (const p of plan.parts) add(p.cx, p.cz, p.ux, p.uz, p.ha, p.hb, p.y0, p.y1, 6);
    for (const f of plan.furn) add(f.cx, f.cz, f.ux, f.uz, f.ha, f.hb, f.y0, f.y0 + f.ht, 5);
    return Object.assign(s, { props, pf, near: plan.hand && nearLists(pf) });
  }
}
const houseOpen = (plan, fa, gb) => new HouseOpen(plan, fa, gb);

// Walking barriers inside a house, in absolute metres. The facade itself is
// registered separately by hallWalls so roofSet can cap it at the eaves.
function houseBarriers(plan, fa, segment) {
  // A ground-floor entrance cuts both faces. Close them above that storey,
  // including the landing windows directly over the porch.
  if (plan.floors > 1 && !plan.hand) for (const d of plan.doors) for (const v of [0, -WALL_T]) {
    const x = d.x + d.nx * v, z = d.z + d.nz * v, dx = d.tx * d.w / 2, dz = d.tz * d.w / 2;
    segment(x - dx, z - dz, x + dx, z + dz, 0, fa + plan.ceil, fa + plan.fh - plan.slab);
  }
  for (const s of plan.flights) if (!s.entry && !s.th) {
    // The tall end stops someone approaching from behind. A walker still
    // one body radius short of the landing needs to clear the last step.
    const x = s.cx + s.ux * s.ha, z = s.cz + s.uz * s.ha;
    segment(x - s.uz * s.hb, z + s.ux * s.hb, x + s.uz * s.hb, z - s.ux * s.hb, 0, fa + s.y1 - 0.5, fa + s.y0);
  }
  for (const { r, y, divider } of plan.rails) {
    // Guard the entire side of the flight. The rail across its foot is only on
    // the upper floor so a player can freely enter the stairs from below.
    segment(...r, 0, fa + y + 1, fa + y - (divider ? plan.fh : 0));
  }
  // what stops the body alone (hb: half its thickness): the glass of the windows, the rail between two flights
  for (const { r, hb = 0, y0, y1 } of plan.stops || []) segment(...r, hb, fa + y1, fa + y0);
  const box = (p, top) => {
    if (p.hb <= 0.075) {
      segment(p.cx - p.ux * p.ha, p.cz - p.uz * p.ha, p.cx + p.ux * p.ha, p.cz + p.uz * p.ha, p.hb, fa + top, fa + p.y0);
    } else {
      const q = rect(p.cx, p.cz, p.ux, p.uz, p.ha, p.hb);
      for (let i = 0; i < 8; i += 2) segment(q[i], q[i + 1], q[(i + 2) % 8], q[(i + 3) % 8], 0, fa + top, fa + p.y0);
    }
  };
  for (const p of plan.parts) if (!p.door) box(p, p.y1);
  for (const p of plan.furn) box(p, p.y0 + p.ht);
}

/* the walls of a house the bots keep off and a straight route must not cross (server/world.mjs): the outer and the inner
   face with the doors open, the partitions of the ground floor, the open side of the stairs */
function houseWalls(plan, hallWalls) {
  const out = plan.bare ? [] : hallWalls(plan);   // bare: its outer walls are parts too
  for (const p of plan.parts) if (p.y0 < 0.3 && !p.door) out.push([p.cx - p.ux * p.ha, p.cz - p.uz * p.ha, p.cx + p.ux * p.ha, p.cz + p.uz * p.ha]);
  for (const s of plan.flights) { if (s.y0 > 0.3 || s.entry) continue; const r = s.ring; for (let i = 0; i < 8; i += 2) out.push([r[i], r[i + 1], r[(i + 2) % 8], r[(i + 3) % 8]]); }
  return out;
}

export { CAGE_W, HSKIP, LANDING, SLAB, WIN, buildingRecords, cellCol, frameBack, glassBack, h12, houseBarriers, houseOpen, housePlans, houseWalls, keepHouses, kimEnt, kimOf, kimType, yardObstacles };
