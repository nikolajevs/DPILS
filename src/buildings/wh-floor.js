import { pip } from '../core/util.js';
import { WALL_T, rampY } from './warehouses.mjs';

/* ---------- the floors of the halls for the walk (src/buildings/warehouse-draw.js) ----------
   The floor of a hall is level at the highest ground inside, the openings ramp from the ground at the outer face up to
   it at the inner one. walkLift (src/world/terrain.js) stands the body, the cars, the grenades and the fallen on it. */
const GRID = new Map(), key = (x, z) => (Math.floor(x / 60) + 2000) * 4096 + Math.floor(z / 60) + 2000;
function put(e) { const bb = e.bb; for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = GRID.get(k); if (!l) GRID.set(k, l = []); l.push(e); } }
const bbOf = r => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [x0, z0, x1, z1]; };
// ring: the room, y: its floor (absolute). A house has its own exterior steps per
// door and a level threshold. A warehouse ramps through the thickness of the wall.
// (a door with lo, of a standard block: level at gb + lo over its porch, the steps inside it are pits: flights walked up
// to the floor, which win over it)
function floorAdd(ring, y, doors, fy, gb, pits = [], steps = null) {
  for (const p of pits) put({ r: p.ring, bb: p.bb, ramp: p });
  put({ r: ring, bb: bbOf(ring), y });
  const ramp = (d, W, out, end, y0, y1) => {
    const r = [];
    for (const [a, v] of [[-W, out], [W, out], [W, end], [-W, end]]) r.push(d.x + d.tx * a + d.nx * v, d.z + d.tz * a + d.nz * v);
    put({ r, bb: bbOf(r), d, out, end, y0, y1 });
  };
  if (steps) for (const { d, out, rise, landing = 0 } of steps) {
    const w = d.w / 2 + 0.25, top = d.lo != null ? gb + d.lo : y;
    ramp(d, w, out, landing, top - rise, top);
    if (landing) ramp(d, w, landing, 0, top, top);
  }
  for (const d of doors) {
    const top = d.lo != null ? gb + d.lo : y;
    ramp(d, d.w / 2, 0.02, -(d.t ?? WALL_T), steps ? top : gb + Math.min(0.06, fy), top);
  }
}
// the floor at (x, z), absolute, or −Infinity outside every hall. A flight or a ramp wins over the floor under it, also one
// that comes down into the hall next door (the parts of Ditton nams)
function whFloor(x, z) {
  const l = GRID.get(key(x, z)); if (!l) return -Infinity; let y = -Infinity;
  for (const e of l) { const bb = e.bb; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3] || y > -Infinity && !e.ramp || !pip(x, z, e.r)) continue;
    if (e.ramp) return rampY(e.ramp, x, z);
    if (!e.d) { y = e.y; continue; } const v = (x - e.d.x) * e.d.nx + (z - e.d.z) * e.d.nz, t = Math.max(0, Math.min(1, (e.out - v) / (e.out - e.end))); y = e.y0 + (e.y1 - e.y0) * t; }
  return y;
}
// the ramp before the door of a shop at (x, z), or −Infinity: a grenade rolls on it (its floor is a thing of the hall, warehouses.mjs whOpen)
function shopRampAt(x, z) {
  for (const e of GRID.get(key(x, z)) || []) { const bb = e.bb; if (e.ramp?.shop && x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, e.r)) return rampY(e.ramp, x, z); }
  return -Infinity;
}

export { floorAdd, shopRampAt, whFloor };
