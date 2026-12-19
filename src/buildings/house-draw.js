import { GB, box, polyA } from '../core/geometry.js';
import { edgeN, hb, rnd, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { COL } from '../world/data.js';
import { flatPlain } from './walls.js';
import { wallBottomSet, wallSegment, wallTopSet } from './roofs.js';
import { WALL_T } from './warehouses.mjs';
import { houseOpen } from './houses.mjs';
import { floorAdd } from './wh-floor.js';
import { SURF, roomsOf, setRoom } from './house-rooms.js';
import { interiorMaterial } from '../render/materials.js';
import { TERR, terrainH } from '../world/terrain.js';

/* ---------- the houses drawn hollow (the plan: src/buildings/houses.mjs) ----------
   buildings.js draws the facade of a house as of any other, its doors cut out and its glass left undrawn near the eye
   (fl 8 of the facade shader); here the inside: the plaster of the walls round the windows and the doors, their
   reveals, the floors, the slab between the storeys and its ceiling, the stairs and the rail round their hole, the
   partitions, the furniture, the open door leaf and the steps up to the threshold, and the walk of it all (COL, the
   floors, the stairs and the slabs for roofs.js roofLift).
   The inside is not in the tiles of the city: it goes into cells of CELL metres drawn only within NEAR of the eye
   (interiorLod), so thousands of homes cost the frame only the few round the player. NEAR stays over the reach of the
   open glass (OPEN_R in src/render/materials.js), so a window never shows a house empty inside.
   The meshes of a cell are built only near too: the city's load runs drawHouse for the walk alone (the walls of COL,
   the floors, the steps and the canopy of the tile; its drawing goes into SINK, nowhere) and notes the house in its
   cell; interiorLod draws a cell when the eye comes within BUILD of it (at once within NEAR, one cell a call before)
   and frees it past DROP, so the memory holds a few dozen homes, not thousands. */
const CELL = 100, NEAR = 150, BUILD = 200, DROP = 300;
const CELLS = new Map(), LIST = [];
let LOOK = false, SCENE = null, MAT = null;
const SINK = { v: 0, ensure() {}, vert() { return 0; }, tri() {}, triUp() {}, triDown() {} };
function cellOf(x, z) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = (i + 1000) * 4096 + j + 1000; let c = CELLS.get(k); if (!c) { CELLS.set(k, c = { x0: i * CELL, z0: j * CELL, fns: [], m: null }); LIST.push(c); } return c; }

const PLASTER = ['#efe9dc', '#e6ddc8', '#dfe5e0', '#e9dcd2', '#dde3ea', '#f2efe6', '#d9e3d3'].map(hb), CEIL_C = hb('#f4f2ec'), REVEAL = hb('#e8e4da'), SILL = hb('#f6f5f1');
const FLOORS = ['#a8794f', '#8f6a48', '#b58e62', '#9c8a74', '#7f6a58'].map(hb), STAIR_C = hb('#8a6440'), RAIL = hb('#5b4a3a'), LEAF = hb('#7a5536'), STEP_C = hb('#a8a49b');
const CRATE = ['#9b7a4c', '#86683f', '#6f7a5a', '#7c8a96'].map(hb), SHELF = hb('#9aa0a4'), GOODS = ['#c8423a', '#e0b23a', '#3d7fb8', '#5aa05a', '#e8e2d0', '#8a5a9a', '#d7763a'].map(hb);
const CURTAIN = ['#e8dcc0', '#c9b48a', '#a85a4a', '#7d8f6e', '#d9c9d6', '#8c9fb5', '#efe8d8'].map(hb), RUG = ['#8a3a34', '#6a4a7a', '#3f5f7a', '#9a6a3a', '#5a6a4a'].map(hb);
const TERRAZZO = hb('#a9a59b'), SPLASH = ['#eceee9', '#dfe8ea', '#e9e2d2'].map(hb);
const DARK = hb('#2b2c2e'), STEEL = hb('#b8bcbf'), MACHINE = ['#5f7f6a', '#6a7f8f', '#8f8a5a'].map(hb), LAMP = hb('#f3efe0'), PICT = ['#6f8fa8', '#c4a060', '#7f9a6a', '#a8705a', '#d8c8a0'].map(hb);
const FABRIC = ['#6d7f94', '#8a5a4e', '#5f7a5e', '#9a8a6a', '#4f5868'].map(hb), WOOD = ['#8b6544', '#a07a52', '#6f5038', '#c2a37c'].map(hb), WHITE = hb('#e9e7e1'), LINEN = hb('#f1efe8'), ENAMEL = hb('#cfd6d8');

// the solid parts of the band [y0, y1] of a wall [0, L] round the rectangular holes [s0, s1, y0, y1]: quads [s0, s1, y0, y1]
// (split besides at the points of extra: where the wall passes from one room to the next)
function cut(L, y0, y1, holes, extra = []) {
  const xs = [0, L]; for (const q of holes) for (const s of [q[0], q[1]]) if (s > 0 && s < L) xs.push(s);
  for (const s of extra) if (s > 0 && s < L) xs.push(s);
  xs.sort((a, b) => a - b); const out = [];
  for (let k = 0; k + 1 < xs.length; k++) {
    const a = xs[k], b = xs[k + 1]; if (b - a < 0.005) continue;
    const ys = holes.filter(q => q[0] <= a + 0.003 && q[1] >= b - 0.003 && q[3] > y0 && q[2] < y1).map(q => [Math.max(y0, q[2]), Math.min(y1, q[3])]).sort((p, q) => p[0] - q[0]);
    let y = y0; for (const [h0, h1] of ys) { if (h0 > y + 0.005) out.push([a, b, y, h0]); y = Math.max(y, h1); }
    if (y1 > y + 0.005) out.push([a, b, y, y1]);
  }
  return out;
}

// a box drawn and walked: a wall of COL round it up to its top, from its underside (an upper storey's); a partition (no
// thicker than 0.15 m) one wall of COL along its middle: the body keeps its radius off it all the same, and a house of
// flats has hundreds of them
function solid(B, cx, cz, ux, uz, ha, hw, y0, y1, col, fa, walk = true) {
  box(B, cx, cz, ux, uz, ha, hw, y0, y1, col);
  if (!walk || LOOK) return;
  const vx = -uz, vz = ux, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, s]) => [cx + ux * a * ha + vx * s * hw, cz + uz * a * ha + vz * s * hw]), c0 = COL.s.length / 6;
  if (hw <= 0.075) COL.add(cx - ux * ha, cz - uz * ha, cx + ux * ha, cz + uz * ha, hw, 0);
  else for (let q = 0; q < 4; q++) { const A = Q[q], E = Q[(q + 1) % 4]; COL.add(A[0], A[1], E[0], E[1], 0, 0); }
  const c1 = COL.s.length / 6; wallTopSet(c0, c1, fa + y1);
  if (y0 > 0.3) for (let c = c0; c < c1; c++) wallBottomSet(c, fa + y0);
}

/* Everything inside. G: the main set of the tile (the steps up to the door), gb: the level the house stands at
   (absolute), b: its BLD entry, given wh here, fa: its floor (absolute). Heights drawn are over gb, as the builder draws;
   those of the plan are over the floor (fy over gb), its windows over gb. */
function drawHouse(plan, G, gb, b, fa, seed = 0) {
  const inn = plan.inner, n = inn.length >> 1; let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += inn[2 * i] / n; mz += inn[2 * i + 1] / n; }
  lateInside(mx, mz, B => houseBody(plan, null, gb, null, fa, B, seed), gb);
  houseBody(plan, G, gb, b, fa, SINK, seed);
}
// heights over gb as the load draws them (buildings.js): the cell's builder takes the house's level besides the ground's
const gbcOf = gb => TERR.on ? (x, y, z) => { const t = terrainH(x, z); return y <= 0.05 ? Math.min(gb, t) - 0.25 - t - y : gb - t; } : null;
// the house drawn into B (LOOK: its inside only, into the cell's builder) or walked (B = SINK: all but the inside)
function houseBody(plan, G, gb, b, fa, B, seed) {
  const fy = fa - gb, fh = plan.fh, ou = plan.outer, inn = plan.inner, n = ou.length >> 1, id = plan.id;
  // the rooms (LOOK): each surface drawn takes the values of the room it faces (src/buildings/house-rooms.js)
  const rg = LOOK && B.A ? roomsOf(plan, fy, fa, seed) : null, stOf = y => Math.max(0, Math.min(plan.floors - 1, Math.floor(y / fh + 0.01)));
  const use = (f, x, z, part) => { if (!rg) return null; const r = rg.at(f, x, z); setRoom(B, r, part === 'wall' ? r.wall[0] : part === 'floor' ? r.floor[0] : 0); return r; };
  const R = k => rnd(id, 200 + k), T = LOOK ? SINK : G.plain;   // T: the tile's set (the steps, the canopy outside)
  const wallC = f => PLASTER[Math.floor(R(f) * PLASTER.length)], floorOf = f => FLOORS[Math.floor(R(5 + 17 * f) * FLOORS.length)], floorC = floorOf(0);
  const band = f => [fy + f * fh, f === plan.floors - 1 ? fy + plan.ceil : fy + (f + 1) * fh - plan.slab];
  // the inner face of the walls, storey by storey, open at the windows and the doors
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [nx, nz, L] = edgeN(ou, i); if (L < 0.05) continue;
    const tx = -nz, tz = nx, ix = inn[2 * i], iz = inn[2 * i + 1], Lin = Math.hypot(inn[2 * j] - ix, inn[2 * j + 1] - iz); if (Lin < 0.05) continue;
    const shift = (ix - ou[2 * i]) * tx + (iz - ou[2 * i + 1]) * tz, holes = [];
    for (const d of plan.doors) if (d.edge === i) holes.push([d.s - d.w / 2 - shift, d.s + d.w / 2 - shift, -1, fy + d.ht]);
    for (const w of plan.wins) if (w.edge === i) holes.push([w.s0 - shift, w.s1 - shift, w.y0, w.y1]);
    for (let f = 0; f < plan.floors; f++) {
      const [y0, y1] = band(f), c = wallC(f), brk = rg ? rg.breaks(f, ix - nx * 0.1, iz - nz * 0.1, tx, tz, Lin) : [], mid = (s0, s1) => [ix + tx * (s0 + s1) / 2 - nx * 0.1, iz + tz * (s0 + s1) / 2 - nz * 0.1];
      for (const [s0, s1, a, e] of cut(Lin, y0, y1, holes, brk)) { const r = use(f, ...mid(s0, s1), 'wall'); polyA(B, [[ix + tx * s0, a, iz + tz * s0], [ix + tx * s1, a, iz + tz * s1], [ix + tx * s1, e, iz + tz * s1], [ix + tx * s0, e, iz + tz * s0]], r ? r.wall[1] : c, -nx, 0, -nz); }
      // a skirting board round the room
      for (const [s0, s1] of cut(Lin, y0, y0 + 0.08, holes, brk)) { const r = use(f, ...mid(s0, s1), 'plain'); polyA(B, [[ix + tx * s0 - nx * 0.015, y0, iz + tz * s0 - nz * 0.015], [ix + tx * s1 - nx * 0.015, y0, iz + tz * s1 - nz * 0.015], [ix + tx * s1 - nx * 0.015, y0 + 0.08, iz + tz * s1 - nz * 0.015], [ix + tx * s0 - nx * 0.015, y0 + 0.08, iz + tz * s0 - nz * 0.015]], r ? skirt(r) : sh(floorOf(f), 0.8), -nx, 0, -nz); }
    }
  }
  // the reveals of the windows: their jambs, the sill, the head through the thickness of the wall
  const reveal = (x1, z1, tx, tz, nx, nz, s0, s1, y0, y1, bottom) => {
    const P = (s, v, y) => [x1 + tx * s + nx * v, y, z1 + tz * s + nz * v];
    polyA(B, [P(s0, 0.02, y0), P(s0, -WALL_T, y0), P(s0, -WALL_T, y1), P(s0, 0.02, y1)], REVEAL, tx, 0, tz);
    polyA(B, [P(s1, 0.02, y0), P(s1, -WALL_T, y0), P(s1, -WALL_T, y1), P(s1, 0.02, y1)], REVEAL, -tx, 0, -tz);
    polyA(B, [P(s0, 0.02, y1), P(s1, 0.02, y1), P(s1, -WALL_T, y1), P(s0, -WALL_T, y1)], REVEAL, 0, -1, 0);
    if (bottom) polyA(B, [P(s0, 0.06, y0), P(s1, 0.06, y0), P(s1, -WALL_T - 0.04, y0), P(s0, -WALL_T - 0.04, y0)], bottom, 0, 1, 0);
  };
  for (const w of plan.wins) {
    const sm = (w.s0 + w.s1) / 2; use(stOf(w.y0 - fy), w.x1 + w.tx * sm - w.nx * (WALL_T + 0.35), w.z1 + w.tz * sm - w.nz * (WALL_T + 0.35), 'plain');
    reveal(w.x1, w.z1, w.tx, w.tz, w.nx, w.nz, w.s0, w.s1, w.y0, w.y1, SILL);
    // a landing window of a standard block straddles a slab: its edge behind the glass
    for (let f = 1; f < plan.floors; f++) { const y = fy + f * fh, a = Math.max(w.y0, y - plan.slab), e = Math.min(w.y1, y); if (e - a < 0.01) continue;
      const P = (s, h) => [w.x1 + w.tx * s - w.nx * WALL_T, h, w.z1 + w.tz * s - w.nz * WALL_T]; polyA(B, [P(w.s0, a), P(w.s1, a), P(w.s1, e), P(w.s0, e)], REVEAL, w.nx, 0, w.nz); }
  }
  // the doors: the reveals, the threshold, the leaf open into the room, the steps up from the ground outside
  for (const d of plan.doors) {
    const W = d.w / 2, top = fy + d.ht, P = (s, v, y) => [d.x + d.tx * s + d.nx * v, y, d.z + d.tz * s + d.nz * v];
    // hallWalls leaves the entrance open in both faces. Close it again above the
    // ground floor, including the landing windows directly over a block's porch.
    if (!LOOK && plan.floors > 1) for (const v of [0, -WALL_T]) {
      const [x0, , z0] = P(-W, v, 0), [x1, , z1] = P(W, v, 0);
      wallSegment(x0, z0, x1, z1, 0, fa + plan.ceil, fa + fh - plan.slab);
    }
    use(0, d.x - d.nx * (WALL_T + 0.5), d.z - d.nz * (WALL_T + 0.5), 'plain');
    if (d.lo != null) {   // the door of a standard block over its porch (series.js serEntrance): the threshold, the steps inside (flights)
      reveal(d.x, d.z, d.tx, d.tz, d.nx, d.nz, -W, W, d.lo, top, null);
      polyA(B, [P(-W, 0.02, d.lo), P(W, 0.02, d.lo), P(W, -WALL_T, d.lo), P(-W, -WALL_T, d.lo)], STEP_C, 0, 1, 0);
      continue;
    }
    reveal(d.x, d.z, d.tx, d.tz, d.nx, d.nz, -W, W, 0, top, null);
    polyA(B, [P(-W, 0.02, fy), P(W, 0.02, fy), P(W, -WALL_T, fy), P(-W, -WALL_T, fy)], STEP_C, 0, 1, 0);
    if (fy > 0.08) polyA(T, [P(-W, 0.021, 0), P(W, 0.021, 0), P(W, 0.021, fy), P(-W, 0.021, fy)], STEP_C, d.nx, 0, d.nz);
    const hx = d.x - d.tx * W - d.nx * WALL_T, hz = d.z - d.tz * W - d.nz * WALL_T;   // the hinge at the inner face
    if (!d.gate) box(B, hx - d.nx * 0.47 + d.tx * 0.03, hz - d.nz * 0.47 + d.tz * 0.03, -d.nx, -d.nz, 0.45, 0.025, fy + 0.01, top - 0.02, LEAF);
    if (plan.block && !d.gate) box(T, d.x + d.nx * 0.6, d.z + d.nz * 0.6, d.tx, d.tz, W + 0.5, 0.6, top + 0.25, top + 0.4, hb('#9d9a93'));   // the canopy over an entrance of a block
    if (fy > 0.12) {   // the steps up to the threshold, as deep as the walk's ramp (stoop below)
      const k = Math.max(1, Math.round(fy / 0.17)), dp = stoop(fy) / k;
      for (let q = 0; q < k; q++) box(T, d.x + d.nx * (dp * (q + 0.5) + 0.02), d.z + d.nz * (dp * (q + 0.5) + 0.02), d.tx, d.tz, W + 0.25, dp / 2, 0, fy * (k - q) / k, STEP_C);
    }
  }
  // the floors, the slab with the hole of the stairs, the ceilings: room by room (a walk draws none)
  if (rg) rg.slabs(B, band);
  else if (LOOK) {
    flatPlain(B, [inn, ...(plan.pits || [])], fy, floorC, false);
    for (let f = 1; f < plan.floors; f++) { const y = fy + f * fh, rings = [inn, ...plan.holes[f]]; flatPlain(B, rings, y, floorOf(f), false); flatPlain(B, rings, y - plan.slab, CEIL_C, true); }
    flatPlain(B, [inn], fy + plan.ceil, CEIL_C, true);
  }
  for (let f = 1; f < plan.floors; f++) {   // the edges of the slab round the holes of the stairs
    const y = fy + f * fh;
    for (const r of plan.holes[f]) { const cx = (r[0] + r[4]) / 2, cz = (r[1] + r[5]) / 2; use(f - 1, cx, cz, 'plain'); for (let q = 0; q < 4; q++) { const a = q * 2, e = (q * 2 + 2) % 8; polyA(B, [[r[a], y - plan.slab, r[a + 1]], [r[e], y - plan.slab, r[e + 1]], [r[e], y, r[e + 1]], [r[a], y, r[a + 1]]], REVEAL, cx - (r[a] + r[e]) / 2, 0, cz - (r[a + 1] + r[e + 1]) / 2); } }
  }
  // the partitions, the lintels over their doorways: each face in the colours of the room it faces (the cage's oil paint
  // to 1.5 m under the whitewash is the cage's walls: src/render/materials.js)
  for (const p of plan.parts) {
    if (!rg) { solid(B, p.cx, p.cz, p.ux, p.uz, p.ha, p.hb, fy + p.y0, fy + p.y1, wallC(stOf(p.y0)), gb, !p.door); continue; }
    const f = stOf(p.y0), y0 = fy + p.y0, y1 = fy + p.y1, vx = -p.uz, vz = p.ux, L = 2 * p.ha;
    for (const e of [-1, 1]) {
      const ox = vx * e, oz = vz * e, x0 = p.cx - p.ux * p.ha + ox * p.hb, z0 = p.cz - p.uz * p.ha + oz * p.hb, xs = [0, L, ...rg.breaks(f, x0 + ox * 0.1, z0 + oz * 0.1, p.ux, p.uz, L)].sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k++) {
        const s0 = xs[k], s1 = xs[k + 1]; if (s1 - s0 < 0.005) continue;
        const sm = (s0 + s1) / 2, r = use(f, x0 + p.ux * sm + ox * 0.1, z0 + p.uz * sm + oz * 0.1, 'wall'), Q = (s, y, d = 0) => [x0 + p.ux * s + ox * d, y, z0 + p.uz * s + oz * d];
        polyA(B, [Q(s0, y0), Q(s1, y0), Q(s1, y1), Q(s0, y1)], r.wall[1], ox, 0, oz);
        if (!p.door) { setRoom(B, r, 0); polyA(B, [Q(s0, y0, 0.015), Q(s1, y0, 0.015), Q(s1, y0 + 0.08, 0.015), Q(s0, y0 + 0.08, 0.015)], skirt(r), ox, 0, oz); }
      }
    }
    for (const a of [-1, 1]) {   // its ends: the jambs of a doorway
      const ex = p.cx + p.ux * a * p.ha, ez = p.cz + p.uz * a * p.ha, r = use(f, ex + p.ux * a * 0.1, ez + p.uz * a * 0.1, 'wall');
      polyA(B, [[ex - vx * p.hb, y0, ez - vz * p.hb], [ex + vx * p.hb, y0, ez + vz * p.hb], [ex + vx * p.hb, y1, ez + vz * p.hb], [ex - vx * p.hb, y1, ez - vz * p.hb]], r.wall[1], p.ux * a, 0, p.uz * a);
    }
    if (p.door) { use(f, p.cx + vx * 0.2, p.cz + vz * 0.2, 'plain'); const Q = (a, s) => [p.cx + p.ux * a * p.ha + vx * s * p.hb, y0, p.cz + p.uz * a * p.ha + vz * s * p.hb]; polyA(B, [Q(-1, -1), Q(1, -1), Q(1, 1), Q(-1, 1)], REVEAL, 0, -1, 0); }
  }
  // the stairs: a solid flight, a step every rise; the rail round their hole upstairs
  for (const s of plan.flights) {
    const stone = s.entry || s.cage != null, k = s.steps || Math.max(6, Math.round((s.y1 - s.y0) / 0.19)), d = 2 * s.ha / k, y0 = fy + s.y0, rise = s.y1 - s.y0, col = stone ? TERRAZZO : STAIR_C;
    const sr = use(stOf(s.y0), s.cx, s.cz, 'plain'); if (sr && stone) setRoom(B, sr, SURF.terr);   // terrazzo steps in a cage, wood in a house
    for (let q = 0; q < k; q++) { const u = -s.ha + (q + 0.5) * d; box(B, s.cx + s.ux * u, s.cz + s.uz * u, s.ux, s.uz, d / 2, s.hb, y0, y0 + (q + 1) * rise / k, sh(col, q % 2 ? 0.94 : 1)); }
    if (s.entry) for (const e of [-1, 1]) {   // the sides of the pit of the steps, up to the floor
      const vx = -s.uz * e * s.hb, vz = s.ux * e * s.hb, Q = (u, y) => [s.cx + s.ux * u + vx, y, s.cz + s.uz * u + vz];
      const r = use(0, s.cx, s.cz, 'wall'); polyA(B, [Q(-s.ha, y0), Q(s.ha, y0), Q(s.ha, fy), Q(-s.ha, fy)], r ? r.wall[1] : wallC(0), -vx, 0, -vz);
    }
    // Keep a body on the flight between the low steps and the first rail.
    if (s.open && !LOOK) wallSegment(...s.open, 0, fa + s.y1);
    // Seen from behind, the tall end is solid. Leave the last step clear for a
    // walker whose centre is still one body radius short of the landing.
    if (!s.entry && !LOOK) {
      const hx = s.cx + s.ux * s.ha, hz = s.cz + s.uz * s.ha;
      wallSegment(hx - s.uz * s.hb, hz + s.ux * s.hb, hx + s.uz * s.hb, hz - s.ux * s.hb, 0, fa + s.y1 - 0.5, fa + s.y0);
    }
  }
  for (const { r, y } of plan.rails) {
    const L = Math.hypot(r[2] - r[0], r[3] - r[1]); if (L < 0.2) continue; const ux = (r[2] - r[0]) / L, uz = (r[3] - r[1]) / L, yr = fy + y;
    use(stOf(y), (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, 'plain');
    box(B, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, ux, uz, L / 2, 0.03, yr + 0.92, yr + 0.98, RAIL);
    for (let t = 0; t <= L + 0.01; t += Math.max(0.3, L / Math.ceil(L / 0.9))) box(B, r[0] + ux * t, r[1] + uz * t, ux, uz, 0.025, 0.025, yr, yr + 0.92, RAIL, false);
    if (LOOK) continue; const c1 = COL.s.length / 6; COL.add(r[0], r[1], r[2], r[3], 0, 0); wallTopSet(c1, c1 + 1, fa + y + 1.0); wallBottomSet(c1, fa + y);
  }
  // the furniture
  for (const f of plan.furn) {
    const { cx, cz, ux, uz, ha, hb: hw, ht } = f, y0 = fy + f.y0, vx = -uz, vz = ux, side = f.side || 1, c = q => R(30 + q + f.cx * 3);
    const fr = use(stOf(f.y0), cx, cz, 'plain');
    if (f.kind === 2 && fr) {   // the tiles of the splashback over a kitchen worktop, on the wall behind it
      setRoom(B, fr, SURF.splash); const dd = hw + 0.095, P = (a, y) => [cx + ux * a + vx * side * dd, y, cz + uz * a + vz * side * dd];
      polyA(B, [P(-ha, y0 + ht), P(ha, y0 + ht), P(ha, y0 + ht + 0.6), P(-ha, y0 + ht + 0.6)], SPLASH[Math.floor(R(7) * SPLASH.length)], -vx * side, 0, -vz * side); setRoom(B, fr, 0);
    }
    if (f.kind === 0) {   // a sofa: the seat, its back to the wall, the arms
      const col = FABRIC[Math.floor(c(1) * FABRIC.length)];
      solid(B, cx, cz, ux, uz, ha, hw, y0, y0 + 0.45, col, gb);
      box(B, cx + vx * side * (hw - 0.1), cz + vz * side * (hw - 0.1), ux, uz, ha, 0.1, y0 + 0.45, y0 + ht, sh(col, 0.9));
      for (const e of [-1, 1]) box(B, cx + ux * e * (ha - 0.08), cz + uz * e * (ha - 0.08), ux, uz, 0.08, hw, y0 + 0.45, y0 + 0.62, sh(col, 0.85));
    } else if (f.kind === 1 || f.kind === 5) {   // a table, a desk: the top on four legs
      const col = WOOD[Math.floor(c(2) * WOOD.length)];
      solid(B, cx, cz, ux, uz, ha, hw, y0 + ht - 0.04, y0 + ht, col, gb, false);
      for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(B, cx + ux * a * (ha - 0.06) + vx * e * (hw - 0.06), cz + uz * a * (ha - 0.06) + vz * e * (hw - 0.06), ux, uz, 0.03, 0.03, y0, y0 + ht - 0.04, sh(col, 0.8), false);
      solidWalk(cx, cz, ux, uz, ha, hw, y0 - fy, ht, fa);
    } else if (f.kind === 4) {   // a bed: the frame, the mattress, the headboard at one end
      const col = WOOD[Math.floor(c(3) * WOOD.length)], e = f.head || (c(4) < 0.5 ? -1 : 1);
      solid(B, cx, cz, ux, uz, ha, hw, y0, y0 + 0.32, col, gb);
      box(B, cx, cz, ux, uz, ha - 0.04, hw - 0.04, y0 + 0.32, y0 + ht, LINEN);
      box(B, cx + ux * e * (ha - 0.04), cz + uz * e * (ha - 0.04), ux, uz, 0.04, hw, y0 + ht, y0 + 0.95, col);
    } else if (f.kind === 7) {   // a shop's shelves: a steel frame, four boards, the goods on them in their colours
      box(B, cx, cz, ux, uz, ha, 0.04, y0, y0 + ht, SHELF); solidWalk(cx, cz, ux, uz, ha, hw, y0 - fy, ht, fa);
      for (let k = 0; k < 4; k++) { const y = y0 + 0.12 + k * 0.44; box(B, cx, cz, ux, uz, ha, hw, y, y + 0.03, SHELF, false);
        for (let g = 0; g < 4; g++) { const GD = plan.indus ? CRATE : GOODS, col = GD[Math.floor(c(10 + k * 4 + g) * GD.length)], gu = -ha + (g + 0.5) * ha / 2; for (const e of [-1, 1]) box(B, cx + ux * gu + vx * e * hw * 0.55, cz + uz * gu + vz * e * hw * 0.55, ux, uz, ha / 4 - 0.05, hw * 0.4, y + 0.03, y + 0.03 + 0.18 + c(30 + g + k) * 0.14, col, false); } }
      box(B, cx, cz, ux, uz, ha, hw, y0, y0 + 0.1, sh(SHELF, 0.7), false);
    } else if (f.kind === 8) {   // crates of the industry: a stack of two, the upper one smaller and turned
      const col = CRATE[Math.floor(c(40) * CRATE.length)];
      solid(B, cx, cz, ux, uz, ha, hw, y0, y0 + 0.7, col, gb);
      const t = (c(41) - 0.5) * 0.5, cu = Math.cos(t), su = Math.sin(t), rx = ux * cu - uz * su, rz = uz * cu + ux * su;
      solid(B, cx, cz, rx, rz, ha * 0.8, hw * 0.8, y0 + 0.7, y0 + ht, sh(col, 0.92), gb);
      for (const y of [y0 + 0.18, y0 + 0.52]) box(B, cx, cz, ux, uz, ha + 0.01, hw + 0.01, y, y + 0.05, sh(col, 0.75), false);
    } else if (f.kind === 9) {   // a bath: the enamel sides, the hollow in it a shade darker
      solid(B, cx, cz, ux, uz, ha, hw, y0, y0 + ht, WHITE, gb);
      box(B, cx, cz, ux, uz, ha - 0.07, hw - 0.07, y0 + ht, y0 + ht + 0.004, ENAMEL, false);
    } else if (f.kind === 10) {   // a basin on its cabinet
      solid(B, cx, cz, ux, uz, ha, hw, y0, y0 + ht - 0.12, WOOD[3], gb);
      box(B, cx, cz, ux, uz, ha, hw, y0 + ht - 0.12, y0 + ht, WHITE);
    } else if (f.kind === 11) {   // a toilet: the bowl, the cistern against the wall
      solid(B, cx, cz, ux, uz, ha * 0.8, hw, y0, y0 + ht, WHITE, gb);
      box(B, cx + vx * side * (hw - 0.09), cz + vz * side * (hw - 0.09), ux, uz, ha, 0.09, y0 + ht, y0 + 0.8, WHITE);
    } else {   // a kitchen cupboard (a lighter worktop), a chest of drawers, a wardrobe
      const col = f.kind === 2 ? WHITE : WOOD[Math.floor(c(5) * WOOD.length)];
      solid(B, cx, cz, ux, uz, ha, hw, y0, y0 + ht - (f.kind === 2 ? 0.04 : 0), col, gb);
      if (f.kind === 2) box(B, cx, cz, ux, uz, ha + 0.02, hw + 0.02, y0 + ht - 0.04, y0 + ht, hb('#b9b2a6'));
      for (const q of [0.3, 0.6]) if (ht > 0.8) box(B, cx + vx * -side * (hw + 0.004), cz + vz * -side * (hw + 0.004), ux, uz, ha - 0.05, 0.004, y0 + ht * q, y0 + ht * q + 0.01, sh(col, 0.7), false);
    }
  }
  if (LOOK) { decor(plan, B, fy, band, R, use, stOf); if (rg) rg.fixtures(B); return; }
  b.wh = houseOpen(plan, fa, gb);
  floorAdd(inn, fa, plan.doors, fy, gb, stoop(fy), b.wh.ramps ? b.wh.ramps.filter(r => r.entry) : []);
}
/* The things that only show: no wall of COL, nothing a body or a bullet meets. Curtains at the windows of the homes
   (both faces: they show from the street through the open glass), a lamp over a table and a rug under it, chairs round
   it, a picture over a sofa, a television on a chest, the hob and the sink of a kitchen, a pillow on a bed, a lathe on a
   bench of the industry, strip lights over the shelves of a shop and the benches. Kept cheap: a few quads each, the
   curtains at a quarter of the windows. */
function decor(plan, B, fy, band, R, use, stOf) {
  const fh = plan.fh, two = (P, col, nx, nz) => { polyA(B, P, col, nx, 0, nz); polyA(B, P, col, -nx, 0, -nz); };
  plan.wins.forEach((w, i) => {
    const f = Math.floor((w.y0 - fy) / fh + 0.01), r = rnd(plan.id, 600 + i);
    if (plan.indus || (plan.shop && f === 0) || w.y1 - w.y0 < 0.9 || r > 0.25) return;
    const sm = (w.s0 + w.s1) / 2; use(stOf(w.y0 - fy), w.x1 + w.tx * sm - w.nx * (WALL_T + 0.35), w.z1 + w.tz * sm - w.nz * (WALL_T + 0.35), 'plain');
    const col = CURTAIN[Math.floor(rnd(plan.id, 400 + f * 7 + Math.floor(i / 3)) * CURTAIN.length)], v = -WALL_T - 0.06, top = w.y1 + 0.12, bot = Math.max(w.y0 - 0.12, fy + f * fh + 0.03);
    const P = (s, y) => [w.x1 + w.tx * s + w.nx * v, y, w.z1 + w.tz * s + w.nz * v], k = 0.12 + (r * 7 % 1) * 0.2;   // drawn to the sides, more or less
    for (const [a, e] of [[w.s0 - 0.25, w.s0 + k], [w.s1 - k, w.s1 + 0.25]]) two([P(a, bot), P(e, bot), P(e, top), P(a, top)], col, w.nx, w.nz);
  });
  for (const f of plan.furn) {
    const { cx, cz, ux, uz, ha, hb: hw, ht } = f, y0 = fy + f.y0, vx = -uz, vz = ux, side = f.side || 1, c = q => R(300 + q + f.cx * 3), st = Math.round(f.y0 / fh), ceil = band(st)[1];
    const at = (a, e) => [cx + ux * a + vx * e, cz + uz * a + vz * e], fr = use(stOf(f.y0), cx, cz, 'plain');
    const lamp = (x, z) => { if (fr) setRoom(B, fr, SURF.shade); box(B, x, z, ux, uz, 0.6, 0.07, ceil - 0.08, ceil, LAMP, false); if (fr) setRoom(B, fr, 0); };   // a strip light (the lamp of a room: house-rooms.js)
    const flat = (a0, e0, a1, e1, y, col) => { const P = (a, e) => { const [x, z] = at(a, e); return [x, y, z]; }; polyA(B, [P(a0, e0), P(a1, e0), P(a1, e1), P(a0, e1)], col, 0, 1, 0); };
    if (f.kind === 1 && plan.indus) {   // a lathe on a bench, a strip light over it
      if (c(1) < 0.6) box(B, ...at((c(2) - 0.5) * ha, 0), ux, uz, Math.min(ha * 0.5, 0.45), hw * 0.6, y0 + ht, y0 + ht + 0.35, MACHINE[Math.floor(c(3) * MACHINE.length)]);
      lamp(cx, cz);
    } else if (f.kind === 7) lamp(cx, cz);
    else if (f.kind === 1 && !(plan.shop && st === 0)) {   // a dining table: a rug under it, a lamp over it, chairs at its long sides
      if (f.side) continue;
      flat(-ha - 0.5, -hw - 0.6, ha + 0.5, hw + 0.6, y0 + 0.012, RUG[Math.floor(c(4) * RUG.length)]); if (!fr) box(B, cx, cz, ux, uz, 0.22, 0.22, ceil - 0.14, ceil, LAMP, false);
      const col = WOOD[Math.floor(c(5) * WOOD.length)];
      for (const e of [-1, 1]) { const a = (c(13 + e) - 0.5) * Math.max(0, ha - 0.25);   // a chair at each long side
        const [x, z] = at(a, e * (hw + 0.28)), [bx, bz] = at(a, e * (hw + 0.47));
        box(B, x, z, ux, uz, 0.2, 0.2, y0 + 0.42, y0 + 0.46, col); box(B, bx, bz, ux, uz, 0.2, 0.02, y0, y0 + 0.92, sh(col, 0.85));
      }
    } else if (f.kind === 0) {   // a picture over a sofa (not where a window is), a rug before it
      const [px, pz] = at((c(6) - 0.5) * ha, side * (hw + 0.03)), col = PICT[Math.floor(c(7) * PICT.length)], P = (a, y, e) => [px + ux * a + vx * side * e, y, pz + uz * a + vz * side * e];
      if (!plan.wins.some(w => w.y0 < y0 + 1.8 && w.y1 > y0 + 1.1 && segD(px, pz, w.x1 + w.tx * w.s0, w.z1 + w.tz * w.s0, w.x1 + w.tx * w.s1, w.z1 + w.tz * w.s1) < 0.75 + WALL_T)) {
      polyA(B, [P(-0.42, y0 + 1.15, 0), P(0.42, y0 + 1.15, 0), P(0.42, y0 + 1.75, 0), P(-0.42, y0 + 1.75, 0)], WOOD[2], -vx * side, 0, -vz * side);
      polyA(B, [P(-0.36, y0 + 1.21, -0.005), P(0.36, y0 + 1.21, -0.005), P(0.36, y0 + 1.69, -0.005), P(-0.36, y0 + 1.69, -0.005)], col, -vx * side, 0, -vz * side);
      }
      if (c(8) < 0.6) flat(-ha, -side * (hw + 0.2), ha, -side * (hw + 1.5), y0 + 0.012, RUG[Math.floor(c(9) * RUG.length)]);
    } else if (f.kind === 3 && c(10) < 0.45 && !plan.indus) {   // a television on a chest
      box(B, ...at(0, side * (hw - 0.12)), ux, uz, 0.3, 0.06, y0 + ht, y0 + ht + 0.36, DARK);
    } else if (f.kind === 10) {   // the bowl of a basin, a mirror over it
      flat(-ha * 0.7, -hw * 0.6, ha * 0.7, hw * 0.5, y0 + ht + 0.003, ENAMEL);
      const [mx, mz] = at(0, side * (hw - 0.01)), P = (a, y) => [mx + ux * a, y, mz + uz * a];
      polyA(B, [P(-0.22, y0 + 1.15), P(0.22, y0 + 1.15), P(0.22, y0 + 1.65), P(-0.22, y0 + 1.65)], STEEL, -vx * side, 0, -vz * side);
    } else if (f.kind === 2) {   // the hob and the sink on a kitchen worktop
      const e = c(11) < 0.5 ? -1 : 1;
      flat(e * ha * 0.15, -hw * 0.7, e * ha * 0.75, hw * 0.7, y0 + ht + 0.003, DARK);
      flat(-e * ha * 0.15, -hw * 0.6, -e * ha * 0.7, hw * 0.6, y0 + ht + 0.003, STEEL);
    } else if (f.kind === 4) {   // a pillow at the head of a bed, a blanket over the rest
      const e = f.head || (R(34 + f.cx * 3) < 0.5 ? -1 : 1);   // the end of its headboard (above)
      box(B, ...at(e * (ha - 0.28), 0), ux, uz, 0.18, hw * 0.75, y0 + ht, y0 + ht + 0.1, WHITE);
      box(B, ...at(-e * 0.36, 0), ux, uz, ha - 0.4, hw + 0.01, y0 + ht - 0.15, y0 + ht + 0.02, FABRIC[Math.floor(c(12) * FABRIC.length)]);
    }
  }
}
// a skirting board: a shade of the floor of its room (a board darker than the parquet)
const skirt = r => sh(r.floor[1], r.floor[0] === SURF.parq ? 0.72 : 0.62);
// the distance from (x, z) to the segment a–b
function segD(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }
// the walk of a table: its top is a wall up to it (a body does not walk under it)
function solidWalk(cx, cz, ux, uz, ha, hw, y0, ht, fa) {
  if (LOOK) return;
  const vx = -uz, vz = ux, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, s]) => [cx + ux * a * ha + vx * s * hw, cz + uz * a * ha + vz * s * hw]), c0 = COL.s.length / 6;
  for (let q = 0; q < 4; q++) { const A = Q[q], E = Q[(q + 1) % 4]; COL.add(A[0], A[1], E[0], E[1], 0, 0); }
  const c1 = COL.s.length / 6; wallTopSet(c0, c1, fa + y0 + ht);
  if (y0 > 0.3) for (let c = c0; c < c1; c++) wallBottomSet(c, fa + y0);
}
// the depth of the steps before a door with a floor fy over the ground (the walk's ramp: wh-floor.js)
const stoop = fy => fy > 0.12 ? Math.max(0.3, Math.round(fy / 0.17) * 0.28) : 0.02;

// what else is drawn only near, into the cell of (x, z): draw(B) draws it into B (the insides of the halls, warehouse-draw.js),
// its heights over gb (the level of the house) as the load draws them
function lateInside(x, z, draw, gb = null) { draw.gbc = gb == null ? null : gbcOf(gb); cellOf(x, z).fns.push(draw); }
/* The cells are drawn later, near the eye (interiorLod): the scene, and the material of the insides (materials.js
   interiorMaterial). A speck of it is in the scene from the load on, so its programs (the shadow's too) are compiled with
   the city's (src/render/programs.js compiles what is visible), not at the first cell. */
function finishInteriors(scene) {
  SCENE = scene; MAT = interiorMaterial();
  const B = new GB(false, true), gbc = STATE.GBC; STATE.GBC = null; setRoom(B, null);
  polyA(B, [[0, -400, 0], [0.001, -400, 0], [0, -400, 0.001]], WHITE, 0, 1, 0); STATE.GBC = gbc;
  const m = B.mesh(MAT); m.frustumCulled = false; m.castShadow = true; m.userData.noProbe = true; scene.add(m);
}
/* A cell's mesh casts shadows: the sun comes into a room through its windows only (the facade facing the sun is not in
   the map: a facade shows its outer face only), the walls, the slabs and the partitions keep it out. */
function buildCell(c) {
  const B = new GB(false, true), gbc = STATE.GBC; LOOK = true;
  try { for (const f of c.fns) { STATE.GBC = f.gbc || null; setRoom(B, null); f(B); } } finally { LOOK = false; STATE.GBC = gbc; }
  const m = B.mesh(MAT); if (!m) return; m.castShadow = true; m.receiveShadow = true; m.userData.noProbe = true; m.visible = false; SCENE.add(m); c.m = m;
}
// the cells within NEAR of the eye (x, z; y its height over the ground) are drawn; within BUILD built (one a call, but
// all at once within NEAR: a window never shows a house empty), past DROP freed
function interiorLod(x, z, y) {
  if (!SCENE) return; let one = false;
  for (const c of LIST) {
    const dx = Math.max(c.x0 - x, 0, x - c.x0 - CELL), dz = Math.max(c.z0 - z, 0, z - c.z0 - CELL), d = Math.hypot(dx, dz, y * 0.5);
    if (!c.m && !c.none && (d < NEAR || (d < BUILD && !one))) { one = d >= NEAR || one; buildCell(c); if (!c.m) c.none = true; }
    if (c.m && d > DROP) { SCENE.remove(c.m); c.m.geometry.dispose(); c.m = null; continue; }
    if (c.m) { const v = d < NEAR; if (c.m.visible !== v) { c.m.visible = v; STATE.shadowDirty = true; } }
  }
}
// the count of the cells built now (a check of the tools)
const interiorCells = () => LIST.filter(c => c.m).length;

export { drawHouse, finishInteriors, interiorCells, interiorLod, lateInside };
