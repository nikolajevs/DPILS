/* Where a player comes up (mp.js 'spawn'): the point the server gave — the one he chose round a place of the list, a
   base of the arena, a teammate, the storm's circle — moved to the nearest spot meant to be stood on. Never a house,
   the water, the land behind the line of the quarantine, a parked car, a wall or a fence, a trunk, the rails of the railway or the tram, a bridge or a deck over the
   ground (the body is set on the walk's own ground). On foot a sidewalk, a footway or a square wins over the grass and
   the yards (PEN_OPEN metres of the way), the carriageway is the last resort (PEN_ROAD). With a car of the garage the spot
   is asphalt — a paved parking lot or the carriageway by its kerb — so the car parks right beside him (vehicles.js
   parkSpot); with no asphalt within reach he comes up on foot as anyone. reach: how far the spot may move (the server
   takes the first step after a spawn up to 80 m); keep(x, z): an extra test (the arena's edge); near: the closest spot of any kind — a player back in the same match
   stands where he left (server/comeback.mjs). */
import { SegGrid } from '../core/seg-grid.mjs';
import { pip } from '../core/util.js';
import { AREAS, CARROAD, COL, LINES, POLE_DOWN, inBuilding, inWater, onRoad } from '../world/data.js';
import { TRAMGRID } from '../transit/transit.js';
import { terrainH, walkLift } from '../world/terrain.js';
import { walkH } from '../world/walkgrid.js';
import { fortGround } from '../fortress/ground-height.js';
import { parkedAt, parkingPaved } from '../landmarks/parking.js';
import { wallBottom, wallTop } from '../buildings/roofs.js';
import { beyond } from '../landmarks/border-plan.mjs';
import { trunksNear } from './solids.js';
import { freeSpot } from './player.js';

const PEN_OPEN = 25, PEN_ROAD = 50, STEP = 1.5, BODY = 0.45;
let rails = null, squares = null;
function railNear(x, z, r) {
  if (!rails && LINES.length) { rails = new SegGrid(30); for (const l of LINES) if (l.cls === 8) for (let i = 0; i + 3 < l.pts.length; i += 2) rails.add(l.pts[i], l.pts[i + 1], l.pts[i + 2], l.pts[i + 3], 0, 0); }
  let hit = false; if (rails) rails.near(x, z, r, () => { hit = true; });
  TRAMGRID.near(x, z, r, () => { hit = true; });
  return hit;
}
function onSquare(x, z) {
  squares ??= AREAS.filter(a => a.cls === 12);
  for (const a of squares) { const [x0, z0, x1, z1] = a.bb; if (x >= x0 && z >= z0 && x <= x1 && z <= z1 && pip(x, z, a.rings[0]) && !a.rings.slice(1).some(h => pip(x, z, h))) return true; }
  return false;
}
// a body can stand here: the ground of the walk (its height returned), or null
function standAt(x, z) {
  if (beyond(x, z) > -2 || inBuilding(x, z) || inWater(x, z) || parkedAt(x, z) || railNear(x, z, 2.5)) return null;   // beyond: not over the line of the quarantine, a marksman shoots there
  const g = walkLift(x, z); if (g - terrainH(x, z) - fortGround(x, z) > 1.2) return null;   // a bridge, an overpass, a platform: not over the ground
  let wall = false;
  COL.near(x, z, 1.2, (id, d) => { if (!wall && COL.s[id * 6 + 5] !== POLE_DOWN && d < BODY + 0.3 + COL.s[id * 6 + 4] && g + 0.3 < wallTop(id) && g + 1.8 > wallBottom(id)) wall = true; });
  if (wall) return null;
  trunksNear(x, z, 1.2, (tx, tz, R) => { if (Math.hypot(tx - x, tz - z) < R + BODY + 0.3) wall = true; });
  return wall ? null : g;
}
// asphalt for the car: a paved parking lot, or the carriageway within 2 m of its kerb (not its middle, where the buses go)
function asphalt(x, z) {
  if (parkingPaved(x, z) === true) return true;
  let edge = -1; CARROAD.near(x, z, 16, (id, d) => { const e = CARROAD.s[id * 6 + 4] - d; if (e > edge) edge = e; });
  return edge >= 0.6 && edge <= 2.2;
}
// how much worse than a sidewalk a spot is, in metres of the way to it
function penalty(x, z) {
  let car = false; CARROAD.near(x, z, 16, (id, d) => { if (d < CARROAD.s[id * 6 + 4] + 0.3) car = true; });
  if (car) return parkingPaved(x, z) === true ? PEN_OPEN : PEN_ROAD;
  return walkH(x, z) > 0 || onRoad(x, z, 0) || onSquare(x, z) ? 0 : PEN_OPEN;
}
function search(x0, z0, reach, keep, car, near) {
  let best = null, bs = Infinity;
  for (let r = 0; r <= reach && r < bs; r += STEP) {
    const n = r ? Math.ceil(6.283 * r / STEP) : 1, a0 = Math.random() * 6.283;
    for (let k = 0; k < n; k++) {
      const a = a0 + k / n * 6.283, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
      if (keep && !keep(x, z)) continue;
      if (car && !asphalt(x, z)) continue;
      const s = r + (car || near ? 0 : penalty(x, z)); if (s >= bs) continue;
      const g = standAt(x, z); if (g === null) continue;
      best = [x, z, g]; bs = s;
    }
  }
  return best;
}
export function spawnSpot(x, z, { car = false, reach = 70, keep = null, near = false } = {}) {
  const s = (car && search(x, z, reach, keep, true)) || search(x, z, reach, keep, false, near);
  if (s) return s;
  const [fx, fz] = freeSpot(x, z); return [fx, fz, walkLift(fx, fz)];
}
