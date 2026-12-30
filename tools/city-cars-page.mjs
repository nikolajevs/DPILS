/* The places of the cars of the city, found in the built city (tools/city-cars.mjs drives this module in the page of
   tools/warm.mjs). Where a car may stand:
   - a stall of a car park (src/landmarks/parking.js), the gravel drive of a private house (gardens.js);
   - where neither is near, the verge of a street (off the carriageway, along it, clear of the sidewalk), and in the
     streets of the centre, which have none, the kerb: on the carriageway where LANE metres of it are left free, off the
     routes of the buses and away from the corners. Neither by a gate or a stop.
   A place is taken when the game itself could put the car there (carEnv().free: no house, wall, trunk or bus in it) with
   its wheels on level ground, when the car drives out of it by its own physics (driveStep), and when a way as wide as a car leads
   from it to a street: an unlocked car behind a shut fence is no use to anybody.
   The quads are small and at home off the road, so after the cars they get places of their own between them: a drive, a
   verge, a stall by the woods and the water, one every QUAD metres, at the edges of the city too.
   How close they stand depends on the houses round the place: SPACE metres from each other among many, up to WIDE where
   there are few, none where nobody lives. Not in the fortress: the siege is fought there and its ways are kept free. */
import { CAR_SPEC, driveStep, groundPose, toWorld, wheelSpots } from '../server/vehicles.mjs';
import { SIEGE } from '../server/combat.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { carEnv } from '../src/game/vehicles.js';
import { trunksNear } from '../src/game/solids.js';
import { wallBottom, wallTop } from '../src/buildings/roofs.js';
import { beyond } from '../src/landmarks/border-plan.mjs';
import { fuelNoTree } from '../src/landmarks/fuel.js';
import { inParking, stallList } from '../src/landmarks/parking.js';
import { serviceNoTree } from '../src/landmarks/service.js';
import { TRAMGRID, TX } from '../src/transit/transit.js';
import { GATE_TAG } from '../src/world/climb-tags.mjs';
import { BLD, CARROAD, COL, LINES, ROAD, buildingAt, inBuilding, inWater } from '../src/world/data.js';
import { terrainH } from '../src/world/terrain.js';
import { walkH } from '../src/world/walkgrid.js';

const SPACE = 180, WIDE = 300, QUAD = 380, BY = 30;   // BY: a quad from a car
export const KINDS = ['car_vaz2107', 'car_gaz24', 'car_uaz469', 'car_outlander', 'car_niva', 'car_niva1600'], QUADS = KINDS.indexOf('car_outlander');
// how often each kind is met, by the place: a yard, a shop, a work place, other car parks, a private house, a verge
const MIX = { yard: [6, 3, 1, 0, 1, 1.2], shop: [5, 4, 1, 0, 1, 1.2], work: [3, 3, 4, 0, 1.5, 1.2], other: [5, 3, 2, 0, 1.5, 1.5], drive: [4, 2, 2, 2, 2, 2], verge: [4, 1, 2, 2, 2, 2], kerb: [5, 4, 1, 0, 1, 1.2] };

let a = 20261230; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const cells = (size, m = new Map()) => ({
  add(x, z, v) { const k = Math.floor(x / size) * 1e5 + Math.floor(z / size); let l = m.get(k); if (!l) m.set(k, l = []); l.push([x, z, v]); },
  near(x, z, r, fn) { for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i++) for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j++) for (const q of m.get(i * 1e5 + j) || []) if (Math.hypot(q[0] - x, q[1] - z) < r) fn(q); },
});
let env, homes, rails, stops, routes;
function prepare() {
  env = carEnv(); homes = cells(100); stops = cells(50); rails = new SegGrid(30);
  for (const b of BLD) { const [x0, z0, x1, z1] = b.bb, s = (x1 - x0) * (z1 - z0); if (s > 45) homes.add((x0 + x1) / 2, (z0 + z1) / 2, Math.min(6, 0.5 + s / 250)); }
  for (const l of LINES) if (l.cls === 8) for (let i = 0; i + 3 < l.pts.length; i += 2) rails.add(l.pts[i], l.pts[i + 1], l.pts[i + 2], l.pts[i + 3], 0, 0);
  routes = new SegGrid(30); for (const { pts } of TX.shapes) for (let i = 0; i + 3 < pts.length; i += 2) routes.add(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], 0, 0);
  for (const s of window.TRANSIT.stops) stops.add(s[1] / 10, s[2] / 10, 0);
}
const near = (grid, x, z, r) => { let hit = false; grid.near(x, z, r, () => { hit = true; }); return hit; };
const lived = (x, z) => { let n = 0; homes.near(x, z, 140, q => { n += q[2]; }); return n; };
const space = n => Math.max(SPACE, WIDE - (WIDE - SPACE) * Math.min(1, n / 45));

const awayFrom = (x, z) => beyond(x, z) > -25 || Math.hypot(x - SIEGE.cx, z - SIEGE.cz) < SIEGE.domeR + 15;
// the car on the ground of the place, or null
function stand(kind, x, z, yaw, level) {
  const c = { kind, x, y: terrainH(x, z), z, yaw, pitch: 0, roll: 0 }; c.y = env.ground(x, z, c.y);
  const h = wheelSpots(c).map(([wx, wz]) => env.ground(wx, wz, c.y)); if (!h.every(Number.isFinite) || Math.max(...h) - Math.min(...h) > level) return null;
  Object.assign(c, groundPose(CAR_SPEC[kind], h)); c.y = +c.y.toFixed(2);
  return Math.abs(c.pitch) < 0.12 && Math.abs(c.roll) < 0.09 && env.free(c, c) ? c : null;
}
// how far the car gets by its own engine in 4 s (dir 1 forward, −1 back)
function drives(c0, dir) {
  const c = { ...c0, v: 0, vl: 0, r: 0, steer: 0, gear: 0, wheelSpin: [0, 0, 0, 0], spin: 0, spinR: 0, driver: 1, riders: [] };
  for (let i = 0; i < 120; i++) { driveStep(c, { thr: dir, str: 0, hand: false }, 1 / 30, env); if (c.tumble || !Number.isFinite(c.x)) return 0; if (Math.hypot(c.x - c0.x, c.z - c0.z) > 4) return 4; }
  return Math.hypot(c.x - c0.x, c.z - c0.z);
}
// a way 2.2 m wide from (x, z) to a street, on the grid of a metre. What one search has learnt serves the next ones
const HALF = 1.1, OPEN = new Map(), LEADS = new Map(), key = (i, j) => (i + 4000) * 8192 + j + 4000;   // the cell → whether a car passes there, whether a street is reached from it
function look(x, z) {
  if (inBuilding(x, z) || inWater(x, z)) return false;
  const g = terrainH(x, z); let shut = false;
  COL.near(x, z, HALF + 0.3, (id, d) => { if (!shut && d < HALF + COL.s[id * 6 + 4] && g + 0.35 < wallTop(id) && g + 1.4 > wallBottom(id)) shut = true; });
  if (!shut) trunksNear(x, z, HALF + 0.5, (tx, tz, R) => { if (Math.hypot(tx - x, tz - z) < HALF + R) shut = true; });
  return !shut;
}
const open = (i, j) => { const k = key(i, j); let v = OPEN.get(k); if (v === undefined) OPEN.set(k, v = look(i, j)); return v; };
const street = (x, z) => { let on = false; CARROAD.near(x, z, 16, (id, d) => { if (CARROAD.s[id * 6 + 5] <= 3 && d < CARROAD.s[id * 6 + 4] - 0.5) on = true; }); return on; };
function wayOut(x0, z0) {
  const i0 = Math.round(x0), j0 = Math.round(z0), seen = new Set([key(i0, j0)]), q = [[i0, j0]]; let ends = null;
  for (let k = 0; k < q.length && ends === null; k++) {
    const [i, j] = q[k], h = terrainH(i, j);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, n = key(a, b); if (seen.has(n)) continue; seen.add(n);
      if (LEADS.get(n) === false || Math.hypot(a - i0, b - j0) > 2.5 && !open(a, b) || Math.abs(terrainH(a, b) - h) > 0.4) continue;   // round the car itself its own check has looked
      if (LEADS.get(n) || street(a, b)) { ends = true; break; }
      if (q.length > 12000) return false;   // too far to look on: nothing is learnt of these cells
      q.push([a, b]);
    }
  }
  for (const [i, j] of q) if (Math.hypot(i - i0, j - j0) > 2.5 && !LEADS.has(key(i, j))) LEADS.set(key(i, j), !!ends);
  return !!ends;
}

const outline = (c, m) => { const S = CAR_SPEC[c.kind], out = []; for (const l of [S.x0 - m, (S.x0 + S.x1) / 2, S.x1 + m]) for (const w of [-S.hw - m, 0, S.hw + m]) out.push(toWorld(c, l, w)); return out; };
const pick = mix => { let r = rnd() * mix.reduce((p, q) => p + q); for (let i = 0; i < mix.length; i++) if ((r -= mix[i]) < 0) return KINDS[i]; return KINDS[0]; };
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

// the verges of the small streets: every 12 m of both sides, the car's side GAP off the edge of the carriageway
const GAP = 0.35, LANE = 3.6;
function sides(p) {
  const out = [], s = CARROAD.s;
  for (let o = 0; o < s.length; o += 6) {
    const cls = s[o + 5], dx = s[o + 2] - s[o], dz = s[o + 3] - s[o + 1], l = Math.hypot(dx, dz); if (cls < 2 || cls > 4 || l < 7) continue;
    for (let t = 6; t < l - 3; t += 12) for (const side of [1, -1]) out.push({ x: s[o] + dx * t / l, z: s[o + 1] + dz * t / l, tx: dx / l, tz: dz / l, nx: -dz / l * side, nz: dx / l * side, hw: s[o + 4], p });
  }
  return out;
}
function kerbClear(c, { x, z, tx, tz, hw }) {
  if (2 * hw - 2 * CAR_SPEC[c.kind].hw - GAP < LANE || near(routes, x, z, hw + 3)) return false;
  let cross = false; CARROAD.near(x, z, 14, id => { const s = CARROAD.s, k = id * 6, dx = s[k + 2] - s[k], dz = s[k + 3] - s[k + 1], l = Math.hypot(dx, dz); if (l > 1 && Math.abs(dx * tz - dz * tx) / l > 0.35) cross = true; });
  return !cross && offGates(c);
}
const offGates = c => { let gate = false; COL.near(c.x, c.z, 6, id => { if (COL.s[id * 6 + 5] === GATE_TAG) gate = true; }); return !gate && !near(stops, c.x, c.z, 22); };
function vergeClear(c) {
  for (const [x, z] of outline(c, 0.15)) {
    if (walkH(x, z) > 0 || inParking(x, z) || fuelNoTree(x, z) || serviceNoTree(x, z)) return false;
    let on = false; CARROAD.near(x, z, 16, (id, d) => { if (d < CARROAD.s[id * 6 + 4] + 0.05) on = true; }); if (on) return false;
    ROAD.near(x, z, 6, (id, d) => { if (d < ROAD.s[id * 6 + 4] + 0.05) on = true; }); if (on) return false;   // a path too
  }
  return offGates(c);
}

let todo = null, taken, quads, out, stat;
const near2 = (grid, x, z, r) => { let hit = false; grid.near(x, z, r, () => { hit = true; }); return hit; }, crowded = (x, z, r) => near2(taken, x, z, r);
function take(cand) {
  const { x, z, p } = cand; if (awayFrom(x, z)) return; const n = lived(x, z); if (cand.quad ? n < 1 || crowded(x, z, BY) || near2(quads, x, z, QUAD) : n < 3 || crowded(x, z, space(n))) return;
  if (near(rails, x, z, 5) || near(TRAMGRID, x, z, 4)) return;
  stat.tried++; const kind = cand.quad ? KINDS[QUADS] : pick(MIX[p]), S = CAR_SPEC[kind]; let c = null;
  if (p === 'verge' || p === 'kerb') {
    const off = p === 'kerb' ? cand.hw - GAP - S.hw : cand.hw + GAP + S.hw, side = rnd() < 0.85 ? 1 : -1;   // its right side off the street, as a rule
    const [dx, dz] = [cand.nz * side, -cand.nx * side], q = [x + cand.nx * off, z + cand.nz * off];
    c = { kind, x: q[0], z: q[1], yaw: yawOf(dx, dz) }; c = (p === 'kerb' ? kerbClear(c, cand) : vergeClear(c)) ? stand(kind, c.x, c.z, c.yaw, 0.3) : null;
  } else {
    const mid = (S.x0 + S.x1) / 2, yaw = yawOf(cand.dx, cand.dz) + (rnd() - 0.5) * 0.07;   // the middle of the body in the middle of the stall, set down by hand
    c = stand(kind, x - cand.dx * mid + (rnd() - 0.5) * 0.2, z - cand.dz * mid + (rnd() - 0.5) * 0.2, yaw, 0.35);
    if (c && p === 'drive' && outline(c, 0).some(([ax, az]) => buildingAt(ax, az))) c = null;
  }
  if (!c) { stat.notFree++; return; }
  if (!wayOut(c.x, c.z)) { stat.shut++; return; }
  if (drives(c, 1) < 3.5 && drives(c, -1) < 3.5) { stat.stuck++; return; }
  taken.add(c.x, c.z, 0); if (KINDS.indexOf(kind) === QUADS) { quads.add(c.x, c.z, 0); stat.quads++; } stat.by[p] = (stat.by[p] || 0) + 1;
  out.push([KINDS.indexOf(kind), +c.x.toFixed(2), c.y, +c.z.toFixed(2), +c.yaw.toFixed(3), +c.pitch.toFixed(3), +c.roll.toFixed(3), p]);
}
/* the work goes in pieces of ms (tools/city-cars.mjs asks again until left is 0): first the car parks, then the private
   houses, then the kerbs and the verges between them, the quads last */
export function plan(ms) {
  const t0 = performance.now();
  if (!todo) {
    prepare(); taken = cells(100); quads = cells(100); out = []; stat = { quads: 0, tried: 0, notFree: 0, stuck: 0, shut: 0, by: {} };
    const parks = stallList().map(([x, z, dx, dz, prof]) => ({ x, z, dx, dz, p: ['yard', 'shop', 'work', 'other'][prof] }));
    const drivesOf = (window.GARDENS || []).filter(g => g[0] === 7).map(([, x, z, hd]) => { const an = hd / 1800 * Math.PI, s = rnd() < 0.5 ? 1 : -1; return { x, z, dx: Math.cos(an) * s, dz: Math.sin(an) * s, p: 'drive' }; });
    const cars = [...shuffle(parks), ...shuffle(drivesOf), ...shuffle(sides('kerb')), ...shuffle(sides('verge'))];
    const small = shuffle(cars.filter(c => c.p === 'drive' || c.p === 'verge' || c.p === 'other').map(c => ({ ...c, quad: true })));
    todo = [...cars, ...small].reverse();
  }
  while (todo.length && performance.now() - t0 < ms) take(todo.pop());
  return { left: todo.length, stat, cars: todo.length ? out.length : out.sort((p, q) => p[1] - q[1] || p[3] - q[3]) };
}
