// The two buildings of the university as one walks through them (src/landmarks/du-main-plan.mjs, du-parades-plan.mjs): the way
// of a body from the street through every room of every storey, down to the yards, up to the roof and the dome; the shots
// through their windows and walls, the grenades on their floors, the routes and the posts of the bots.
import assert from 'node:assert/strict';
import { createBrain } from '../server/bots.mjs';
import { loadBuildingPlans, loadWorld } from '../server/world.mjs';
import { houseBarriers, houseOpen } from '../src/buildings/houses.mjs';
import { pip, rampY, slabAt } from '../src/buildings/warehouses.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { FRONT, YARD, bay } from '../src/landmarks/du-main-plan.mjs';
import { D, DOME, PIT, TOP, V } from '../src/landmarks/du-parades-plan.mjs';
import { lmW } from '../src/landmarks/frame.mjs';

const world = loadWorld(), plans = [...loadBuildingPlans().homes.values()], RISE = 0.4, R = 0.42, STEP = 0.3;

/* What a house is checked by: box: the part of its frame the walk keeps to, from: where on the street it starts; reach: places
   that must be reached [u, v, height, name]; open, shut: the shots [from, to, name] as [u, v, height over the floor];
   rest: where a grenade let fall comes to rest [u, v, from, on]; roofs: [u, v, height or null]; ways: where the bots go */
function check(key, { box, from, reach, open, shut, rest, roofs, ways, posts }) {
  const plan = plans.find(p => p.key === key); assert.ok(plan, `${key}: no plan`); const FL = plan.floor, W = (u, v) => lmW(plan.f, u, v);

  // ---- the walk: a grid of STEP metres flooded from the street, over the slabs, the flights and the things (as src/buildings/roofs.js roofLift stands the body), between the walls of the body
  const segs = new SegGrid(6), tops = [], bottoms = [], H = houseOpen(plan, 0, 0); houseBarriers(plan, 0, (x0, z0, x1, z1, r, hi, lo) => { segs.add(x0, z0, x1, z1, r, 0); tops.push(hi); bottoms.push(lo); });
  const floorUnder = (x, z, alt) => {
    let best = -Infinity; const lim = alt + RISE, inside = pip(x, z, H.inner), low = plan.lows.find(q => pip(x, z, q.ring));
    if (inside) for (const s of H.slabs) if (s.y <= lim && s.y > best && slabAt(s, x, z)) best = s.y;
    for (const r of H.ramps) if (x >= r.bb[0] && x <= r.bb[2] && z >= r.bb[1] && z <= r.bb[3] && pip(x, z, r.ring)) { const y = rampY(r, x, z); if (y <= lim && y > best) best = y; }
    const g = world.ground(x, z) - FL; if ((!inside || low && low.y < -3) && g <= lim && g > best) best = g; return best;
  };
  const free = (x, z, y) => { let ok = true; segs.near(x, z, R, i => { if (tops[i] > y + RISE && bottoms[i] < y + 1.75) ok = false; }); return ok; };
  const seen = new Map(), q = [], put = (i, j, y) => { const k = `${i},${j},${Math.round(y * 2)}`; if (!seen.has(k)) { seen.set(k, [i * STEP, j * STEP, y]); q.push([i, j, y]); } };
  put(Math.round(from[0] / STEP), Math.round(from[1] / STEP), world.ground(...W(...from)) - FL);
  for (let h = 0; h < q.length; h++) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [i, j, y] = q[h], u = (i + di) * STEP, v = (j + dj) * STEP; if (u < box[0] || v < box[1] || u > box[2] || v > box[3]) continue;
    const [x, z] = W(u, v), to = floorUnder(x, z, y); if (to >= y - 0.6 && free(x, z, to)) put(i + di, j + dj, to);
  }
  const places = [...seen.values()].map(([u, v, y]) => [...W(u, v), y, u, v]), lost = [];
  for (const r of plan.rooms) if (!r.ghost && !places.some(([x, z, y]) => Math.abs(y - r.y) < 0.12 && pip(x, z, r.ring))) lost.push(`${r.kind} ${r.n} on ${r.k}`);
  assert.deepEqual(lost, [], `${key}: rooms nobody can walk into`);
  for (const [u, v, y, name] of reach) assert.ok(places.some(p => Math.abs(p[3] - u) < 0.7 && Math.abs(p[4] - v) < 0.7 && Math.abs(p[2] - y) < 0.35), `${key}: nobody gets to ${name}`);

  // ---- the shots, the grenades and the roofs on the server
  const shot = (a, b) => { const [p, e] = [a, b].map(([u, v, y]) => { const [x, z] = W(u, v); return [x, FL + y, z]; }), d = e.map((c, i) => c - p[i]), L = Math.hypot(...d); return Math.min(1, world.freePath(p, d.map(c => c / L), L) / L); };
  for (const [a, b, name] of open) assert.ok(shot(a, b) > 0.99, `${key}, ${name}: the shot stops at ${shot(a, b).toFixed(2)} of its way`); for (const [a, b, name] of shut) assert.ok(shot(a, b) < 0.97, `${key}, ${name}: the shot goes through`);
  for (const [u, v, y, on] of rest) { const [x, z] = W(u, v), n = { p: [x, FL + y, z], v: [0, 0, 0] }; for (let t = 0; t < 8 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); assert.ok(Math.abs(n.p[1] - FL - on - 0.1) < 0.15, `${key}: a grenade at ${u}, ${v} lies at ${(n.p[1] - FL).toFixed(2)}, not on ${on}`); }
  for (const [u, v, y] of roofs) { const o = world.roofOver(...W(u, v)); if (y == null) assert.equal(o, null, `${key}: a roof at ${u}, ${v}`); else assert.ok(o != null && Math.abs(o - FL - y) < 0.05, `${key}: the roof at ${u}, ${v} is ${o == null ? o : o - FL}`); }

  // ---- the bots: a way from the street into the rooms of the ground floor, the posts up the stairs
  const [cx, cz] = W(...from), brain = createBrain({ world, area: { cx, cz, r: 220 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
  for (const [u, v, name] of ways) {
    const [gx, gz] = W(u, v), l = brain.route(cx, cz, gx, gz); assert.ok(l && Math.hypot(l.at(-1)[0] - gx, l.at(-1)[1] - gz) < 4.5, `${key}: no way for a bot into the ${name}`);
    l.reduce((a, b) => { assert.ok(!world.wallCross(...a, ...b), `${key}: the way into the ${name} goes through a wall at ${b.map(c => c.toFixed(1))}`); return b; });
  }
  const up = world.stairPosts().filter(p => p.L.path.some(q => pip(q[0], q[1], plan.outer))); assert.equal(up.length, posts, `${key}: the posts of the marksmen`);
  for (const { L } of up) for (let i = 1; i < L.path.length; i++) {   // nothing solid on the path, at the knees and at the chest
    const [a, b] = [L.path[i - 1], L.path[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)); for (let s = 0; s <= n; s++) for (const h of [0.45, 1.4]) { const [x, z, y] = a.map((c, k) => c + (b[k] - c) * s / n); assert.ok(!world.buildingAt(x, z, y + h), `${key}: the path of a marksman is shut before its point ${i}, at ${h} m`); }
  }
  console.log(`${key}: ${plan.rooms.length} rooms reached from the street, ${seen.size} places, ${plan.parts.length} solid pieces, ${plan.stops.length} lines, ${plan.furn.length} things, ${plan.wins.length} windows, ${ways.length} ways and ${up.length} posts of the bots OK`);
}

const m = FRONT.mid, w1 = bay(1) - 0.88;
check('du', {
  box: [-8, -6, 40, 80], from: [-6, m], posts: 2,
  reach: [[-1.3, m, 0, 'the doors'], [31.6, 15.6, YARD, 'the back door to one yard'], [31.9, 59.4, YARD, 'the back door to the other'], [22, 22, YARD - 0.1, 'the yard'], [19, 38, 7.9, 'the gallery of the great hall'], [31.5, 38, 4.85, 'its stage'], [16.3, 38, 9.87, 'the half landing of the main stairs']],
  open: [...[4, 5, 6].map(k => [[-6, bay(k), 1.4], [8, bay(k), 1.4], `the door of bay ${k}`]), ...[0, 1, 2, 3].map(k => [[-4, w1, 3.95 * k + 2], [6, w1, 3.95 * k + 2], `a window of storey ${k}`]), ...[0, 1, 2, 3].map(k => [[8.6, 8, 3.95 * k + 1.5], [8.6, 68, 3.95 * k + 1.5], `the corridor of storey ${k}`]), [[19, 38, 9.4], [31, 38, 5.6], 'from the gallery onto the stage'], [[31.6, 20, YARD + 1.2], [31.6, 15.6, YARD + 1.2], 'the back door']],
  shut: [...[0, 1, 2, 3].map(k => [[-4, w1, 3.95 * k + 0.5], [6, w1, 3.95 * k + 0.5], `the wall under a window of storey ${k}`]), [[-4, 13.85, 2], [6, 13.85, 2], 'a pilaster'], [[8.6, 20, 5], [8.6, 20, 3], 'the floor of storey 1'], [[25, 38, 14], [25, 38, 11], 'the ceiling of the great hall'], [[8.6, 12, 1.5], [3, 12, 1.5], 'the wall of the corridor'], [[8.6, 20, 20], [8.6, 20, 13], 'the roof']],
  rest: [[8.6, 21, 1, 0], [8.6, 21, 4.9, 3.95], [19, 38, 9, 7.9], [30, 7.1, 13, 11.85], [31.6, 15.6, -0.9, YARD], [31.6, 38, 6, 4.85], [-1.3, 34, 1, 0]],
  roofs: [[-1.3, m, null], [22, 22, null], [12, 38, 16.1]],
  ways: [[4, 38, 'vestibule'], [8.6, 12, 'corridor'], [25, 7.1, 'left wing'], [25, 69.1, 'right wing'], [27, 34.2, 'library']]
});
const f3 = V([75.6, 8.6]), aula = D([35, 30]);
check('p1', {
  box: [0, 0, 122, 120], from: [60, 76], posts: 2,
  reach: [[...D([34, 7]), 0, 'the lobby'], [70, 78, 3.3, 'the library'], [...D([35, 45]), 0.9, 'the stage'], [...D([25, -18]), 1.9, 'the back rows of a lecture hall'], [110, 60, PIT, 'the gym'], [DOME.u, DOME.v - 1.4, TOP.flat, 'the dome'], [30, 90, TOP.eave, 'the ledge of the roof'], [23, 85, TOP.flat, 'the roof']],
  open: [...[0, 1, 2, 3].map(k => [[...V([64, 8.6]), 3.3 * k + 1.5], [...V([100, 8.6]), 3.3 * k + 1.5], `the corridor of storey ${k}`]), [[...D([33.4, 22]), 3], [...D([33.4, 40]), 1.7], 'the assembly hall'], [[44.8, 70, 4.8], [44.8, 80, 4.8], 'a window of the library']],
  shut: [[[...f3, 5], [...f3, 2.6], 'the floor of storey 1'], [[...V([70, 8.6]), 1.5], [...V([70, -4]), 1.5], 'the wall of a corridor'], [[...aula, 9], [...aula, 4], 'the roof of the assembly hall'], [[23, 85, 19], [23, 85, 11], 'the roof of the wing'], [[DOME.u, DOME.v, 24], [DOME.u, DOME.v, 18], 'the dome']],
  rest: [[...f3, 1, 0], [...f3, 7.6, 6.6], [70, 78, 4.4, 3.3], [110, 60, 0, PIT], [23, 85, 18.2, TOP.flat]],
  roofs: [[...aula, TOP.hall], [110, 60, TOP.gym], [23, 85, TOP.flat], [58, 73, TOP.low]],
  ways: [[...D([34, 7]), 'lobby'], [...V([90, 8.6]), 'wing by the street'], [...D([20, -4]), 'foyer of the lecture halls'], [...D([34.9, 40.9]), 'assembly hall'], [110, 60, 'gym']]
});
