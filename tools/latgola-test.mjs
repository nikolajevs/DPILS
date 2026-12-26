// The hotel «Latgola» as one walks through it (src/landmarks/latgola-plan.mjs): the way of a body from the street through
// every room of every storey, up both stairs and out onto the roofs, the shots through its windows and walls, the routes
// and the posts of the bots.
import assert from 'node:assert/strict';
import { createBrain } from '../server/bots.mjs';
import { loadBuildingPlans, loadWorld } from '../server/world.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { houseBarriers, houseOpen } from '../src/buildings/houses.mjs';
import { pip, rampY, slabAt } from '../src/buildings/warehouses.mjs';
import { lmW } from '../src/landmarks/frame.mjs';
import { FLOOR, LAT_FRAME, LV, MALL, PLAZA, PODIUM, TOP, wave } from '../src/landmarks/latgola-plan.mjs';

const world = loadWorld(), W = (u, v) => lmW(LAT_FRAME, u, v), plan = [...loadBuildingPlans().homes.values()].find(p => p.key === 'latgola');
assert.ok(plan, 'the hotel has no plan');

/* ---- the walk: a grid of STEP metres flooded from the street, with the heights of the slabs, the flights and the things
   (as src/buildings/roofs.js roofLift stands the body) and the walls of the body (houseBarriers) */
const RISE = 0.4, R = 0.42, STEP = 0.3, segs = new SegGrid(6), tops = [], bottoms = [];
houseBarriers(plan, 0, (x0, z0, x1, z1, r, hi, lo) => { segs.add(x0, z0, x1, z1, r, 0); tops.push(hi); bottoms.push(lo); });
const H = houseOpen(plan, 0, 0);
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

/* ---- the shots on the server: from (u, v, y) to (u2, v2, y2), heights over the floor; how much of the way is open */
const shot = (a, b) => { const [p, q] = [a, b].map(([u, v, y]) => { const [x, z] = W(u, v); return [x, FLOOR + y, z]; }), d = q.map((c, i) => c - p[i]), L = Math.hypot(...d), t = d.map(c => c / L); return Math.min(1, world.freePath(p, t, L) / L); };
const open = (a, b, name) => assert.ok(shot(a, b) > 0.99, `${name}: the shot stops at ${shot(a, b).toFixed(2)} of its way`), shut = (a, b, name) => assert.ok(shot(a, b) < 0.97, `${name}: the shot goes through`);
for (const k of [2, 4, 6]) {
  const y = LV[k]; open([-20, 6.1, y + 1.6], [7, 6.1, y + 1.6], `a window of storey ${k}`); shut([-20, 6.1, y + 0.4], [7, 6.1, y + 0.4], `the wall under a window of storey ${k}`); shut([-20, 4.6, y + 1.6], [7, 4.6, y + 1.6], `the wall between two rooms of storey ${k}`);
  shut([7, 6.1, y + 1], [7, 6.1, y - 1], `the floor of storey ${k}`); open([12.4, 6, y + 1.5], [12.4, 38, y + 1.5], `the corridor of storey ${k}`); shut([12.4, 20.5, y + 1.5], [7, 20.5, y + 1.5], `the wall of the corridor of storey ${k}`);
}
open([-8, 25.7, 1.4], [9, 25.7, 1.4], 'the doors of the lobby'); open([-8, 55.9, 1.4], [15, 55.9, 1.4], 'the doors of PLAZA'); open([7, 28, LV[8] + 1.5], [7, 28, LV[7] + 0.5], 'the hall of two storeys'); open([2, 30, LV[TOP] + 1.5], [17, 30, LV[TOP] + 1.5], 'the glass of the upper hall');
shut([12, 30, 40], [12, 30, LV[TOP] + 1], 'the wave of the roof'); shut([2, 30, 8], [2, 30, 2], 'the roof of the podium');
{   // a grenade through the doors of the lobby comes to rest on its floor, one let fall on a storey on that
  const at = (u, v, y, d) => { const [x, z] = W(u, v), n = { p: [x, FLOOR + y, z], v: [LAT_FRAME[2] * d, 1, LAT_FRAME[3] * d] }; for (let t = 0; t < 8 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); return n.p[1] - FLOOR; };
  assert.ok(Math.abs(at(-2, 25.7, 1.4, 6) - 0.1) < 0.15, 'a grenade in the lobby'); for (const k of [3, 7, TOP]) assert.ok(Math.abs(at(12.4, 15, LV[k] + 1, 0) - LV[k] - 0.1) < 0.15, `a grenade on storey ${k}: ${at(12.4, 15, LV[k] + 1, 0)}`);
}
const roof = (u, v) => { const y = world.roofOver(...W(u, v)); return y == null ? null : y - FLOOR; };
assert.equal(roof(-2, 30), null, 'the terrace lies under the sky'); for (const [u, v, y] of [[2, 30, PODIUM], [2, 55, PLAZA], [12, 30, wave(30)], [12, 60, MALL]]) assert.ok(Math.abs(roof(u, v) - y) < 0.05, `the roof at ${u}, ${v}: ${roof(u, v)}`);

// ---- the bots: a way from the square to every room of the ground floor they go to, and the two posts up the stairs
const [cx, cz] = W(0, 30), brain = createBrain({ world, area: { cx, cz, r: 220 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
let ways = 0;
for (const [u, v, name] of [[8, 25.7, 'lobby'], [4, 7.5, 'salon'], [5.4, 40, 'pub'], [10, 55.9, 'PLAZA'], [10, 64.5, 'cafe'], [12.4, 9, 'corridor']]) {
  const [sx, sz] = W(-16, 30), [gx, gz] = W(u, v), l = brain.route(sx, sz, gx, gz); assert.ok(l && Math.hypot(l.at(-1)[0] - gx, l.at(-1)[1] - gz) < 4.5, `no way for a bot into the ${name}`);
  l.reduce((a, b) => { assert.ok(!world.wallCross(...a, ...b), `the way into the ${name} goes through a wall at ${b.map(q => q.toFixed(1))}`); return b; }); ways++;
}
const posts = world.stairPosts().filter(p => p.bld.wh.plan === plan || p.bld.wh.floor === FLOOR && pip(p.L.path[2][0], p.L.path[2][1], plan.outer)); assert.equal(posts.length, 2, 'the posts of the marksmen');
for (const { L } of posts) for (let i = 1; i < L.path.length; i++) {   // nothing solid on the path, at the knees and at the chest
  const [a, b] = [L.path[i - 1], L.path[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)); for (let q = 0; q <= n; q++) for (const h of [0.45, 1.4]) { const t = q / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = a[2] + (b[2] - a[2]) * t + h; assert.ok(!world.buildingAt(x, z, y), `the path of a marksman is shut before its point ${i}, at ${h} m`); }
}
console.log(`latgola: ${plan.rooms.length} rooms reached from the street, ${seen.size} places, ${plan.parts.length} solid pieces, ${plan.stops.length} lines, ${plan.furn.length} things, ${plan.wins.length} windows, ${ways} ways and ${posts.length} posts of the bots OK`);
