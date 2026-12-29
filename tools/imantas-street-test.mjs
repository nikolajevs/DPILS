/* Imantas iela (src/landmarks/imantas-street.mjs): a body gets along each of its walks from end to end, past the trees in their pits;
   both carriageways are free, so are the crossings from walk to walk; the trees and the lamps stand in the ground, clear of the asphalt,
   the houses and one another.
   Run: node tools/imantas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { CROSS, HALF, ISLANDS, LAMP, LAMPS_S, LENGTH, NORTH, RAIL, RAILING, TREES, WALKS, at, outer } from '../src/landmarks/imantas-street.mjs';

const world = loadWorld(), say = (s, d) => `s ${s.toFixed(1)}, d ${d.toFixed(1)}`, STEP = 0.25;
const free = (s, d) => world.walkable(...at(s, d)), kerb = (side, s) => side > 0 ? outer(1, s) : -NORTH + outer(-1, s);

// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it for the carriageway
let n = 0;
for (const [side, s0, s1, from, to, from1 = from, to1 = to] of WALKS) {
  const N = Math.ceil((s1 - s0) / STEP); let open = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N, s = s0 + (s1 - s0) * t, a = from ? from + (from1 - from) * t : kerb(side, s), b = to + (to1 - to) * t, now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) {
      if (!free(s, side * k * STEP)) continue;
      if (!open || open.has(k) || open.has(k - 1) || open.has(k + 1)) now.add(k);
    }
    assert.ok(now.size, `the walk is shut at ${say(s, side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && j * STEP >= a && j * STEP <= b && free(s, side * j * STEP)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
// both carriageways from end to end, a wheel on either side of the middle
for (const [mid, a, b] of [[0, 4, LENGTH - 4], [NORTH, 12, 757]]) for (let s = a; s < b; s += 1) for (const d of [-1.5, 1.5]) assert.ok(free(s, mid + d), `the carriageway is shut at ${say(s, mid + d)}`);

// over both carriageways at the crossings
for (const [c] of CROSS) for (let d = NORTH - HALF + 0.5; d < HALF - 0.5; d += 0.5) assert.ok(free(c, d), `the crossing is shut at ${say(c, d)}`);

// the trees and the lamps: clear of the asphalt, the houses and one another
const things = [...TREES.map(([s, d]) => ['a tree', s, d]), ...LAMPS_S.map(s => ['a lamp', s, LAMP])];
things.forEach(([what, s, d], i) => {
  const o = d > 0 ? outer(1, s) - d : d < NORTH ? d - NORTH + outer(-1, s) : Math.max(HALF + d, NORTH + HALF - d);
  assert.ok(o < -0.2, `${what} stands on the asphalt, ${say(s, d)}`);
  for (const [a, b] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) assert.ok(!world.buildingAt(...at(s + a, d + b)), `${what} stands in a house, ${say(s, d)}`);
  if (d > NORTH && d < 0) assert.ok(ISLANDS.some(([a, b]) => s > a + 0.8 && s < b - 0.8), `${what} stands in a crossing, ${say(s, d)}`);
  for (const [other, s2, d2] of things.slice(i + 1)) assert.ok(Math.hypot(s - s2, d - d2) > 0.9, `${what} and ${other} in one place, ${say(s, d)}`);
});
for (const [a, b] of RAILING) assert.ok(ISLANDS.some(([p, q]) => a > p && b < q) && RAIL > NORTH + HALF, `the railing leaves the grass at ${a}`);
console.log(`Imantas iela: ${n} steps along ${WALKS.length} pieces of its walks, ${TREES.length} trees and ${LAMPS_S.length} lamps clear`);
