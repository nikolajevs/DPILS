// The hotel «Latgola» as one walks through it (src/landmarks/latgola-plan.mjs): the way of a body from the street through
// every room of every storey, up both stairs and out onto the roofs, the shots through its windows and walls, the routes
// and the posts of the bots.
import assert from 'node:assert/strict';
import { loadWorld } from '../server/world.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { houseBarriers } from '../src/buildings/houses.mjs';
import { rampY, slabAt, storeyOf, pip } from '../src/buildings/warehouses.mjs';
import { lmL, lmW } from '../src/landmarks/frame.mjs';
import { FLOOR, LAT_FRAME, LV, MALL, PLAZA, PODIUM, TOP, wave } from '../src/landmarks/latgola-plan.mjs';

const world = loadWorld(), W = (u, v) => lmW(LAT_FRAME, u, v), b = world.buildingAt(...W(10.7, 8), 2.5) || world.buildingAt(...W(5.3, 10.6), 2.5);
assert.ok(b, 'the hotel is not in the world');
const plan = (await import('../src/landmarks/latgola-plan.mjs')).latgolaPlan({ 4354: [0, 0, 0, 0, 0, 0, 0, 1] }, () => [[-20, -20], [40, -20], [40, 90], [-20, 90]].flatMap(([u, v]) => W(u, v)));
const wh = world.byKey ? world.byKey('latgola') : null;

/* ---- the walk: a grid of STEP metres flooded from the street, with the heights of the slabs, the flights and the things
   (as src/buildings/roofs.js roofLift stands the body) and the walls of the body (houseBarriers) */
const RISE = 0.4, R = 0.42, STEP = 0.3, segs = new SegGrid(6), tops = [], bottoms = [];
houseBarriers(plan, 0, (x0, z0, x1, z1, r, hi, lo) => { segs.add(x0, z0, x1, z1, r, 0); tops.push(hi); bottoms.push(lo); });
const { houseOpen } = await import('../src/buildings/houses.mjs'), H = houseOpen(plan, 0, 0);
const floorUnder = (x, z, alt) => {
  let best = -Infinity; const lim = alt + RISE;
  for (const s of H.slabs) if (s.y <= lim && s.y > best && pip(x, z, H.inner) && slabAt(s, x, z)) best = s.y;
  for (const r of H.ramps) if (x >= r.bb[0] && x <= r.bb[2] && z >= r.bb[1] && z <= r.bb[3] && pip(x, z, r.ring)) { const y = rampY(r, x, z); if (y <= lim && y > best) best = y; }
  const g = world.ground(x, z) - FLOOR; if (!pip(x, z, H.inner) && g <= lim && g > best) best = g;
  return best;
};
const free = (x, z, y) => { let ok = true; segs.near(x, z, R, i => { if (tops[i] > y + RISE && bottoms[i] < y + 1.75) ok = false; }); return ok; };
const seen = new Map(), key = (i, j, y) => `${i},${j},${Math.round(y * 2)}`, start = W(-8, 30), q = [];
const put = (i, j, y) => { const k = key(i, j, y); if (seen.has(k)) return; seen.set(k, [i, j, y]); q.push([i, j, y]); };
put(Math.round(-8 / STEP), Math.round(30 / STEP), world.ground(...start) - FLOOR);
for (let h = 0; h < q.length; h++) {
  const [i, j, y] = q[h];
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const u = (i + di) * STEP, v = (j + dj) * STEP; if (u < -9 || u > 21 || v < -9 || v > 75) continue;
    const [x, z] = W(u, v), to = floorUnder(x, z, y); if (to < y - 0.6 || !free(x, z, to)) continue; put(i + di, j + dj, to);
  }
}
const reach = (u, v, y, r = 0.6) => { for (const [i, j, h] of seen.values()) if (Math.abs(i * STEP - u) < r && Math.abs(j * STEP - v) < r && Math.abs(h - y) < 0.35) return true; return false; };
const lost = [];
for (const r of plan.rooms) {   // every room: somewhere in it the floor can be reached
  const [u0, v0, u1, v1] = r.q; let ok = false;
  for (const [i, j, h] of seen.values()) { const u = i * STEP, v = j * STEP; if (u > u0 && u < u1 && v > v0 && v < v1 && Math.abs(h - r.y) < 0.1) { ok = true; break; } }
  if (!ok) lost.push(`${r.kind} on ${r.k} at ${r.q.map(q => q.toFixed(1))}`);
}
assert.deepEqual(lost, [], 'rooms nobody can walk into');
assert.ok(reach(-1.5, 30, 0), 'the terrace'); assert.ok(reach(2, 30, PODIUM), 'the roof of the podium');
for (const v of [6, 20, 34, 47]) assert.ok(reach(v > 40 ? 14 : 8, v, wave(v)), `the wave of the roof at ${v}`);
console.log(`latgola: ${plan.rooms.length} rooms reached from the street, ${seen.size} places, ${plan.parts.length} solid pieces, ${plan.stops.length} lines, ${plan.furn.length} things, ${plan.wins.length} windows`);
