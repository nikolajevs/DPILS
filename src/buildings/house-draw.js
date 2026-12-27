import { GB, Sink, box, polyA } from '../core/geometry.js';
import { edgeN, hb, rnd, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { lmBar } from '../landmarks/helpers.js';
import { PIECE, SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { flatPlain } from './walls.js';
import { wallSegment } from './roofs.js';
import { WALL_T } from './warehouses.mjs';
import { frameBack, houseBarriers, houseOpen } from './houses.mjs';
import { floorAdd } from './wh-floor.js';
import { SURF, roomsOf, setRoom } from './house-rooms.js';
import { windowDepth, windowMaterial, windowPane } from './house-windows.js';
import { LITE } from '../render/device.js';
import { OPEN_R, interiorMaterial } from '../render/materials.js';
import { addHouse } from '../render/openings.mjs';
import { TERR, terrainH } from '../world/terrain.js';

/* ---------- the houses drawn hollow (the plan: src/buildings/houses.mjs) ----------
   buildings.js draws the facade of a house as of any other, its doors cut out and its glass left undrawn near the eye
   (fl 8 of the facade shader); here the inside: the plaster of the walls round the windows and the doors, their
   reveals, the floors, the slab between the storeys and its ceiling, the stairs and the rail round their hole, the
   partitions, the open door leaf and the steps up to the threshold, and the walk of it all (COL, the
   floors, the stairs and the slabs for roofs.js roofLift).
   The inside is not in the tiles of the city: it goes into cells of CELL metres drawn only within NEAR of the eye
   (interiorLod), so thousands of homes cost the frame only the few round the player. NEAR stays over the reach of the
   open glass (OPEN_R in src/render/materials.js), so a window never shows a house empty inside.
   The meshes of a cell are built only near too: the city's load runs drawHouse for the walk alone (the walls of COL,
   the floors, the steps and the canopy of the tile; its drawing goes into SINK, nowhere) and notes the house in its
   cell; interiorLod has a cell built when the eye comes within EARLY of being shown it, a few milliseconds a frame
   (src/landmarks/lazy-tiles.js), and freed KEEP past that, so the memory holds a few dozen homes, not thousands.
   A cell in one go was 4 ms at the median and up to 92 ms (a quarter of flats, one cloud core), all of those within
   NEAR at once after a respawn: so the drawing of a house is a generator that gives way (yield) after every window,
   partition, flight or slab. */
const CELL = 100, NEAR = 150, EARLY = 90, KEEP = 170;
const CELLS = new Map(), LIST = [];
let MAT = null, GLASS = null, GLASS_DEPTH = null;
const SINK = new Sink(false);
function cellOf(x, z) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = (i + 1000) * 4096 + j + 1000; let c = CELLS.get(k); if (!c) { CELLS.set(k, c = { x0: i * CELL, z0: j * CELL, s: CELL, fns: [], m: null }); LIST.push(c); } return c; }

const PLASTER = ['#efe9dc', '#e6ddc8', '#dfe5e0', '#e9dcd2', '#dde3ea', '#f2efe6', '#d9e3d3'].map(hb), CEIL_C = hb('#f4f2ec'), REVEAL = hb('#e8e4da'), SILL = hb('#f6f5f1');
const FLOORS = ['#a8794f', '#8f6a48', '#b58e62', '#9c8a74', '#7f6a58'].map(hb), STAIR_C = hb('#8a6440'), RAIL = hb('#5b4a3a'), LEAF = hb('#7a5536'), STEP_C = hb('#a8a49b');
const CRATE = ['#9b7a4c', '#86683f', '#6f7a5a', '#7c8a96'].map(hb), SHELF = hb('#9aa0a4'), GOODS = ['#c8423a', '#e0b23a', '#3d7fb8', '#5aa05a', '#e8e2d0', '#8a5a9a', '#d7763a'].map(hb);
const TERRAZZO = hb('#a9a59b'), LAMP = hb('#f3efe0'), WHITE = hb('#e9e7e1');
const BRASS = hb('#bf9254'), WALNUT = hb('#92603e');

// Applied trim always stays on the wall, clear of the playable opening. The sill has a
// projecting front edge. The entrance and both faces of an internal doorway have wider casings.
function casing(B, x, z, tx, tz, nx, nz, half, lo, hi, color, sill = false) {
  const width = sill ? 0.045 : 0.082;
  const P = (s, y, d) => [x + tx * s + nx * d, y, z + tz * s + nz * d];
  const strip = (l, r, a, b, c, d = 0.022) => polyA(B, [P(l, a, d), P(r, a, d), P(r, b, d), P(l, b, d)], c, nx, 0, nz);
  strip(-half - width, -half, lo, hi, color);
  strip(half, half + width, lo, hi, color);
  strip(-half - width, half + width, hi, hi + width, sh(color, 1.05));
  if (sill) strip(-half - width, half + width, lo - 0.045, lo, sh(color, 0.91), 0.04);
}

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

/* Everything inside. G: the main set of the tile (the steps up to the door), gb: the level the house stands at
   (absolute), b: its BLD entry, given wh here, fa: its floor (absolute). Heights drawn are over gb, as the builder draws;
   those of the plan are over the floor (fy over gb), its windows over gb. */
function drawHouse(plan, G, gb, b, fa, seed = 0) {
  const inn = plan.inner, n = inn.length >> 1; let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += inn[2 * i] / n; mz += inn[2 * i + 1] / n; }
  lateInside(mx, mz, (B, panes) => houseBody(plan, null, gb, null, fa, B, seed, panes), gb, plan.town ? -Infinity : undefined);   // a door on the street may stand under the level of the house, with its steps inside
  if (LITE) addHouse(plan, gb, fa - gb, fa - gb + plan.ceil + 0.15);   // what of its rooms shows through its windows
  houseBarriers(plan, fa, wallSegment);
  const walk = houseBody(plan, G, gb, b, fa, SINK, seed); while (!walk.next().done);   // in one go: it is short
}
/* heights over gb as the load draws them (buildings.js): the cell's builder takes the house's level besides the ground's.
   The four corners of a wall stand on two points of the ground: the last two are remembered. What reaches down to foot
   goes into the ground with the plinth. */
const gbcOf = (gb, foot = 0.05) => {
  if (!TERR.on) return null;
  let x0 = NaN, z0 = 0, t0 = 0, x1 = NaN, z1 = 0, t1 = 0;
  return (x, y, z) => {
    let t; if (x === x0 && z === z0) t = t0; else if (x === x1 && z === z1) t = t1; else { x1 = x0; z1 = z0; t1 = t0; x0 = x; z0 = z; t = t0 = terrainH(x, z); }
    return y <= foot ? Math.min(gb, t) - 0.25 - t - y : gb - t;
  };
};
/* the house drawn into B, the cell's builder (its inside only), or walked (B = SINK: all but the inside). A generator:
   it gives way after every piece, where no polygon is half done */
function* houseBody(plan, G, gb, b, fa, B, seed, panes) {
  const fy = fa - gb, fh = plan.fh, ou = plan.outer, inn = plan.inner, n = ou.length >> 1, id = plan.id, draws = B !== SINK;   // draws: a walk works out none of what it would not draw
  // the rooms: each surface drawn takes the values of the room it faces (src/buildings/house-rooms.js)
  const rg = draws && B.A ? roomsOf(plan, fy, fa, seed) : null, stOf = y => Math.max(0, Math.min(plan.floors - 1, Math.floor(y / fh + 0.01)));
  const use = (f, x, z, part) => { if (!rg) return null; const r = rg.at(f, x, z); setRoom(B, r, part === 'wall' ? r.wall[0] : part === 'floor' ? r.floor[0] : 0); return r; };
  const R = k => rnd(id, 200 + k), T = draws ? SINK : G.plain;   // T: the tile's set (the steps, the canopy outside)
  const wallC = f => PLASTER[Math.floor(R(f) * PLASTER.length)], floorOf = f => FLOORS[Math.floor(R(5 + 17 * f) * FLOORS.length)], floorC = floorOf(0);
  const band = f => [fy + f * fh, f === plan.floors - 1 ? fy + plan.ceil : fy + (f + 1) * fh - plan.slab];
  // the inner face of the walls, storey by storey, open at the windows and the doors
  for (let i = 0; draws && i < n; i++) {
    const j = (i + 1) % n, [nx, nz, L] = edgeN(ou, i); if (L < 0.05) continue;
    const tx = -nz, tz = nx, ix = inn[2 * i], iz = inn[2 * i + 1], Lin = Math.hypot(inn[2 * j] - ix, inn[2 * j + 1] - iz); if (Lin < 0.05) continue;
    const shift = (ix - ou[2 * i]) * tx + (iz - ou[2 * i + 1]) * tz, holes = [];
    for (const d of plan.doors) if (d.edge === i) holes.push([d.s - d.w / 2 - shift, d.s + d.w / 2 - shift, -1, fy + d.ht]);
    for (const w of plan.wins) if (w.edge === i) holes.push([w.s0 - shift, w.s1 - shift, w.y0, w.y1]);
    // The facade is front-facing, so only the inner plaster used to cast a shadow. At a grazing
    // angle the sun's depth bias and PCF samples could see past it into the room along the seam.
    // Back it with a continuous inner leaf just behind the facade, across slab ends and corners.
    // Cut exactly the same openings. Both leaves share the cell's shadow draw.
    if (rg) {
      const P = (s, y) => [ou[2 * i] + tx * s - nx * 0.10, y, ou[2 * i + 1] + tz * s - nz * 0.10];
      setRoom(B, null);
      for (const [s0, s1, a, e] of cut(L, fy - 0.12, fy + plan.ceil + 0.12, holes.map(([l, r, a, e]) => [l + shift, r + shift, a, e]))) {
        polyA(B, [P(s0, a), P(s1, a), P(s1, e), P(s0, e)], REVEAL, -nx, 0, -nz);
      }
    }
    yield;
    for (let f = 0; f < plan.floors; f++) {
      const [y0, y1] = band(f), c = wallC(f), brk = rg ? rg.breaks(f, ix - nx * 0.1, iz - nz * 0.1, tx, tz, Lin) : [], mid = (s0, s1) => [ix + tx * (s0 + s1) / 2 - nx * 0.1, iz + tz * (s0 + s1) / 2 - nz * 0.1];
      for (const [s0, s1, a, e] of cut(Lin, y0, y1, holes, brk)) { const r = use(f, ...mid(s0, s1), 'wall'); polyA(B, [[ix + tx * s0, a, iz + tz * s0], [ix + tx * s1, a, iz + tz * s1], [ix + tx * s1, e, iz + tz * s1], [ix + tx * s0, e, iz + tz * s0]], r ? r.wall[1] : c, -nx, 0, -nz); }
      // a skirting board round the room
      for (const [s0, s1] of cut(Lin, y0, y0 + 0.08, holes, brk)) { const r = use(f, ...mid(s0, s1), 'plain'); polyA(B, [[ix + tx * s0 - nx * 0.015, y0, iz + tz * s0 - nz * 0.015], [ix + tx * s1 - nx * 0.015, y0, iz + tz * s1 - nz * 0.015], [ix + tx * s1 - nx * 0.015, y0 + 0.08, iz + tz * s1 - nz * 0.015], [ix + tx * s0 - nx * 0.015, y0 + 0.08, iz + tz * s0 - nz * 0.015]], r ? skirt(r) : sh(floorOf(f), 0.8), -nx, 0, -nz); }
      yield;
    }
  }
  // the reveals of the windows: their jambs, the sill, the head through the thickness of the wall (of a house inside the
  // fortress from the sashes in: src/fortress/town.js draws the outer part)
  // the outer part of the depth of a window is drawn by its facade (recess, src/render/wall-grain.js), from the frame in it is here
  const reveal = (x1, z1, tx, tz, nx, nz, s0, s1, y0, y1, bottom, back = plan.deep || 0) => {
    if (!draws) return; const RV = back ? -back : 0.02;
    const P = (s, v, y) => [x1 + tx * s + nx * v, y, z1 + tz * s + nz * v];
    polyA(B, [P(s0, RV, y0), P(s0, -WALL_T, y0), P(s0, -WALL_T, y1), P(s0, RV, y1)], REVEAL, tx, 0, tz);
    polyA(B, [P(s1, RV, y0), P(s1, -WALL_T, y0), P(s1, -WALL_T, y1), P(s1, RV, y1)], REVEAL, -tx, 0, -tz);
    polyA(B, [P(s0, RV, y1), P(s1, RV, y1), P(s1, -WALL_T, y1), P(s0, -WALL_T, y1)], REVEAL, 0, -1, 0);
    if (bottom) polyA(B, [P(s0, back ? RV : 0.06, y0), P(s1, back ? RV : 0.06, y0), P(s1, -WALL_T - 0.04, y0), P(s0, -WALL_T - 0.04, y0)], bottom, 0, 1, 0);
  };
  if (draws) for (const w of plan.wins) {
    const sm = (w.s0 + w.s1) / 2, room = use(stOf(w.y0 - fy), w.x1 + w.tx * sm - w.nx * (WALL_T + 0.35), w.z1 + w.tz * sm - w.nz * (WALL_T + 0.35), 'plain');
    if (panes) {
      windowPane(panes, plan, w, room);
      if (!plan.indus && w.cw !== 15) casing(B, w.x1 + w.tx * sm - w.nx * WALL_T, w.z1 + w.tz * sm - w.nz * WALL_T,
        w.tx, w.tz, -w.nx, -w.nz, (w.s1 - w.s0) / 2, w.y0, w.y1, room.trim || WHITE, true);
    }
    reveal(w.x1, w.z1, w.tx, w.tz, w.nx, w.nz, w.s0, w.s1, w.y0, w.y1, SILL, frameBack(w, plan));
    // a landing window of a standard block straddles a slab: its edge behind the glass
    for (let f = 1; f < plan.floors; f++) { const y = fy + f * fh, a = Math.max(w.y0, y - plan.slab), e = Math.min(w.y1, y); if (e - a < 0.01) continue;
      const P = (s, h) => [w.x1 + w.tx * s - w.nx * WALL_T, h, w.z1 + w.tz * s - w.nz * WALL_T]; polyA(B, [P(w.s0, a), P(w.s1, a), P(w.s1, e), P(w.s0, e)], REVEAL, w.nx, 0, w.nz); }
    yield;
  }
  // the doors: the reveals, the threshold, the leaf open into the room, the steps up from the ground outside
  const steps = [];
  for (const d of plan.doors) {
    const W = d.w / 2, top = fy + d.ht, P = (s, v, y) => [d.x + d.tx * s + d.nx * v, y, d.z + d.tz * s + d.nz * v];
    const room = use(0, d.x - d.nx * (WALL_T + 0.5), d.z - d.nz * (WALL_T + 0.5), 'plain');
    if (room && !d.gate) casing(B, d.x - d.nx * WALL_T, d.z - d.nz * WALL_T, d.tx, d.tz, -d.nx, -d.nz,
      W, d.lo ?? fy, top, room.trim || WHITE);
    if (d.lo != null && !plan.town) {   // the door of a standard block over its porch (series.js serEntrance): the threshold, the steps inside (flights)
      reveal(d.x, d.z, d.tx, d.tz, d.nx, d.nz, -W, W, d.lo, top, null);
      polyA(B, [P(-W, 0.02, d.lo), P(W, 0.02, d.lo), P(W, -WALL_T, d.lo), P(-W, -WALL_T, d.lo)], STEP_C, 0, 1, 0);
      continue;
    }
    const sill = d.lo ?? fy;   // the threshold
    reveal(d.x, d.z, d.tx, d.tz, d.nx, d.nz, -W, W, plan.town ? sill : 0, top, null);
    polyA(B, [P(-W, 0.02, sill), P(W, 0.02, sill), P(W, -WALL_T, sill), P(-W, -WALL_T, sill)], STEP_C, 0, 1, 0);
    if (fy > 0.08 && !plan.town) polyA(T, [P(-W, 0.021, 0), P(W, 0.021, 0), P(W, 0.021, fy), P(-W, 0.021, fy)], STEP_C, d.nx, 0, d.nz);
    const hx = d.x - d.tx * W - d.nx * WALL_T, hz = d.z - d.tz * W - d.nz * WALL_T;   // the hinge at the inner face
    if (!plan.layout && !d.gate && d.lo == null && room) {
      const leaf = (u, a, h, depth, lo, hi, c) => box(B, hx - d.nx * u + d.tx * a, hz - d.nz * u + d.tz * a, -d.nx, -d.nz, h, depth, fy + lo, fy + hi, c);
      leaf(0.47, 0.03, 0.45, 0.025, 0.01, d.ht - 0.02, LEAF);
      for (const [lo, hi] of [[0.15, 0.83], [0.98, d.ht - 0.15]]) {
        leaf(0.47, 0.03, 0.32, 0.033, lo, hi, WALNUT);
        leaf(0.47, 0.03, 0.28, 0.037, lo + 0.04, hi - 0.04, LEAF);
      }
      leaf(0.85, 0.03, 0.026, 0.079, 0.94, 1.04, BRASS);
    }
    if (plan.block && !plan.layout && !d.gate && !plan.town) box(T, d.x + d.nx * 0.6, d.z + d.nz * 0.6, d.tx, d.tz, W + 0.5, 0.6, top + 0.25, top + 0.4, hb('#9d9a93'));
    if (!draws) {
      // The plinth is level, the yard is not. Find the ground at the foot of
      // this entrance, then give the drawing and the walk the same rise and run.
      const landing = plan.layout ? 0.94 : 0;
      const sillA = gb + sill, { out, rise, count } = stoop(d, plan.town ? sillA : fa, landing);
      steps.push({ d, out, rise, landing });
      if (!count) continue;
      const dp = (out - landing) / count, gbc = STATE.GBC, y0 = plan.town ? sill : fy;
      if (gbc) STATE.GBC = (x, y, z) => gbc(x, 1, z);   // treads can be below the plinth datum
      if (landing && count >= 3) {
        const s = W + 0.19, a = landing, b = out - dp / 2, end = fy - rise + rise / count;
        lmBar(T, P(s, a, fy), P(s, a, fy + 0.9), 0.045, RAIL);
        lmBar(T, P(s, b, end), P(s, b, end + 0.9), 0.045, RAIL);
        lmBar(T, P(s, a, fy + 0.9), P(s, b, end + 0.9), 0.045, RAIL);
      }
      for (let q = 0; q < count; q++) {
        const depth = q === 0 ? dp + landing : dp;
        const dist = landing + dp * (q + 1) - depth / 2;
        box(T, d.x + d.nx * dist, d.z + d.nz * dist, d.tx, d.tz, W + 0.25, depth / 2, y0 - rise - 0.35, y0 - rise * q / count, STEP_C);
      }
      STATE.GBC = gbc;
    }
  }
  // the floors, the slab with the hole of the stairs, the ceilings: room by room (a walk draws none)
  if (rg) yield* rg.slabs(B, band);
  else if (draws) {
    flatPlain(B, [inn, ...(plan.pits || [])], fy, floorC, false);
    for (let f = 1; f < plan.floors; f++) { const y = fy + f * fh, rings = [inn, ...plan.holes[f]]; flatPlain(B, rings, y, floorOf(f), false); flatPlain(B, rings, y - plan.slab, CEIL_C, true); }
    flatPlain(B, [inn], fy + plan.ceil, CEIL_C, true);
  }
  for (let f = 1; draws && f < plan.floors; f++) {   // the edges of the slab round the holes of the stairs
    const y = fy + f * fh;
    for (const r of plan.holes[f]) { const cx = (r[0] + r[4]) / 2, cz = (r[1] + r[5]) / 2; use(f - 1, cx, cz, 'plain'); for (let q = 0; q < 4; q++) { const a = q * 2, e = (q * 2 + 2) % 8; polyA(B, [[r[a], y - plan.slab, r[a + 1]], [r[e], y - plan.slab, r[e + 1]], [r[e], y, r[e + 1]], [r[a], y, r[a + 1]]], REVEAL, cx - (r[a] + r[e]) / 2, 0, cz - (r[a + 1] + r[e + 1]) / 2); } }
  }
  // the partitions, the lintels over their doorways: each face in the colours of the room it faces (the cage's oil paint
  // to 1.5 m under the whitewash is the cage's walls: src/render/materials.js)
  for (const p of plan.parts) {
    if (!rg) continue;
    const f = stOf(p.y0), y0 = fy + p.y0, y1 = fy + p.y1, vx = -p.uz, vz = p.ux, L = 2 * p.ha;
    for (const e of [-1, 1]) {
      const ox = vx * e, oz = vz * e, x0 = p.cx - p.ux * p.ha + ox * p.hb, z0 = p.cz - p.uz * p.ha + oz * p.hb, xs = [0, L, ...rg.breaks(f, x0 + ox * 0.1, z0 + oz * 0.1, p.ux, p.uz, L)].sort((a, b) => a - b);
      if (p.door) {
        const r = use(f, p.cx + ox * 0.2, p.cz + oz * 0.2, 'plain');
        casing(B, p.cx + ox * p.hb, p.cz + oz * p.hb, p.ux, p.uz, ox, oz, p.ha, fy + f * fh, y0, r.trim || WHITE);
      }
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
    yield;
  }
  // the stairs: a solid flight, a step every rise; the rail round their hole upstairs
  if (draws) for (const s of plan.flights) {
    const stone = s.entry || s.cage != null, k = s.steps || Math.max(6, Math.round((s.y1 - s.y0) / 0.19)), d = 2 * s.ha / k, y0 = fy + s.y0, rise = s.y1 - s.y0, col = stone ? TERRAZZO : STAIR_C;
    const sr = use(stOf(s.y0), s.cx, s.cz, 'plain'); if (sr && stone) setRoom(B, sr, SURF.terr);   // terrazzo steps in a cage, wood in a house
    for (let q = 0; q < k; q++) { const u = -s.ha + (q + 0.5) * d; box(B, s.cx + s.ux * u, s.cz + s.uz * u, s.ux, s.uz, d / 2, s.hb, y0, y0 + (q + 1) * rise / k, sh(col, q % 2 ? 0.94 : 1)); }
    if (s.entry) for (const e of [-1, 1]) {   // the sides of the pit of the steps, up to the floor
      const vx = -s.uz * e * s.hb, vz = s.ux * e * s.hb, Q = (u, y) => [s.cx + s.ux * u + vx, y, s.cz + s.uz * u + vz];
      const r = use(0, s.cx, s.cz, 'wall'); polyA(B, [Q(-s.ha, y0), Q(s.ha, y0), Q(s.ha, fy), Q(-s.ha, fy)], r ? r.wall[1] : wallC(0), -vx, 0, -vz);
    }
    yield;
  }
  if (draws) for (const { r, y } of plan.rails) {
    const L = Math.hypot(r[2] - r[0], r[3] - r[1]); if (L < 0.2) continue; const ux = (r[2] - r[0]) / L, uz = (r[3] - r[1]) / L, yr = fy + y;
    use(stOf(y), (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, 'plain');
    box(B, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, ux, uz, L / 2, 0.03, yr + 0.92, yr + 0.98, RAIL);
    for (let t = 0; t <= L + 0.01; t += Math.max(0.3, L / Math.ceil(L / 0.9))) box(B, r[0] + ux * t, r[1] + uz * t, ux, uz, 0.025, 0.025, yr, yr + 0.92, RAIL, false);
  }
  // Only commercial ground-floor halls have racks. Residential rooms stay empty.
  if (draws) for (const f of plan.furn) {
    const { cx, cz, ux, uz, ha, hb: hw, ht } = f, y0 = fy + f.y0, vx = -uz, vz = ux, c = q => R(30 + q + f.cx * 3);
    const fr = use(0, cx, cz, 'plain');
    box(B, cx, cz, ux, uz, ha, 0.04, y0, y0 + ht, SHELF);
    for (let k = 0; k < 4; k++) {
      const y = y0 + 0.12 + k * 0.44;
      box(B, cx, cz, ux, uz, ha, hw, y, y + 0.03, SHELF, false);
      for (let g = 0; g < 4; g++) {
        const GD = plan.indus ? CRATE : GOODS, col = GD[Math.floor(c(10 + k * 4 + g) * GD.length)], gu = -ha + (g + 0.5) * ha / 2;
        for (const e of [-1, 1]) box(B, cx + ux * gu + vx * e * hw * 0.55, cz + uz * gu + vz * e * hw * 0.55, ux, uz, ha / 4 - 0.05, hw * 0.4, y + 0.03, y + 0.03 + 0.18 + c(30 + g + k) * 0.14, col, false);
      }
    }
    box(B, cx, cz, ux, uz, ha, hw, y0, y0 + 0.1, sh(SHELF, 0.7), false);
    const ceil = band(0)[1];
    if (fr) setRoom(B, fr, SURF.shade);
    box(B, cx, cz, ux, uz, 0.6, 0.07, ceil - 0.08, ceil, LAMP, false);
    yield;
  }
  if (draws) { if (rg) yield* rg.fixtures(B); return; }
  b.wh = houseOpen(plan, fa, gb);
  Object.assign(b.wh, { wins: plan.wins, gb, arow: plan.arow, ser: !!plan.ser || !!plan.town, deep: plan.deep });   // its panes, for what breaks them (src/game/glass.js)
  floorAdd(inn, fa, plan.doors, fy, gb, b.wh.ramps ? b.wh.ramps.filter(r => r.entry) : [], steps);
}
// a skirting board: a shade of the floor of its room (a board darker than the parquet)
const skirt = r => r.trim ? sh(r.trim, 0.92) : sh(r.floor[1], 0.72);
function stoop(d, floor, landing) {
  const height = v => Math.max(0, floor - terrainH(d.x + d.nx * v, d.z + d.nz * v));
  // Re-sample after extending the steps on the downhill side. Keep the end
  // within the approach checked by the planner, even on a steep slope.
  let out = landing;
  for (let i = 0; i < 3; i++) out = Math.min(2.5, landing + Math.max(0.28, Math.round(height(out) / 0.17) * 0.28));
  const rise = height(out);
  return { out, rise, count: rise < 0.08 ? 0 : Math.max(1, Math.round(rise / 0.17)) };
}

// what else is drawn only near, into the cell of (x, z): draw(B), a generator, draws it into B a little at a time (the insides
// of the halls, warehouse-draw.js), its heights over gb (the level of the house) as the load draws them; foot: as in gbcOf
function lateInside(x, z, draw, gb = null, foot) { draw.gbc = gb == null ? null : gbcOf(gb, foot); cellOf(x, z).fns.push(draw); }
/* The cells are drawn later, near the eye (interiorLod): the scene, and the material of the insides (materials.js
   interiorMaterial). A speck of it is in the scene from the load on, so its programs (the shadow's too) are compiled with
   the city's, not at the first cell (lazy-tiles.js speck). */
function finishInteriors() {
  MAT = interiorMaterial(); GLASS = windowMaterial(); GLASS_DEPTH = windowDepth();
  const gbc = STATE.GBC; STATE.GBC = null;
  for (const [B, look] of [[new GB(false, true), inside], [new GB(true, true), glazing]]) { setRoom(B, null); polyA(B, SPECK, WHITE, 0, 1, 0); speck(look(B)); }
  STATE.GBC = gbc;
}
/* What is drawn so far of a cell. It casts shadows: the sun comes into a room through its windows only (the facade facing
   the sun is not in the map: a facade shows its outer face only), the walls, the slabs and the partitions keep it out. */
function inside(B) { const m = B.take(MAT); if (m) { m.name = 'inside'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = m.userData.rooms = true; } return m; }
// and its glass: one transparent draw per cell. Only the frame writes depth to the shadow map.
function glazing(B) { const m = B.take(GLASS); if (m) { m.name = 'panes'; m.castShadow = true; m.customDepthMaterial = GLASS_DEPTH; m.userData.noProbe = true; } return m; }
const IDLE = [];   // the builders that wait for the next cell, their buffers grown already
function* buildCell(c) {   // (lazy-tiles.js)
  const B = IDLE.pop() || new GB(false, true), panes = new GB(true, true);
  for (const f of c.fns) {
    setRoom(B, null); const it = f(B, panes); let done = false;
    while (!done) {
      const gbc = STATE.GBC; STATE.GBC = f.gbc || null;
      try { done = it.next().done; } finally { STATE.GBC = gbc; }
      yield; if (B.v > PIECE) yield inside(B);
    }
  }
  yield inside(B); if (IDLE.length < 2) IDLE.push(B);
  yield glazing(panes);
}
// the cells within NEAR of the eye (x, z; y its height over the ground) are drawn, those within EARLY more are built. A
// window opens at OPEN_R: a cell missing nearer than that has the haste of lazy-tiles.js (after a respawn)
function interiorLod(x, z, y) { if (MAT) lazyLod(LIST, x, z, y, NEAR, buildCell, { soon: OPEN_R, margin: EARLY, keep: KEEP, reach: 0 }); }
// the count of the cells built now (a check of the tools)
const interiorCells = () => LIST.filter(c => c.m).length;

export { cut, drawHouse, finishInteriors, glazing, interiorCells, interiorLod, lateInside };
