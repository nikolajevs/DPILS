/* Parādes iela (src/landmarks/parades-street.mjs): the walk is free from end to end on both sides of Vienības iela, for a person's width, with no
   house, fence, tree or pole on it; the crossings and the paths lead to it; the trees set by hand stand clear of the walls and the
   walks.
   Run: node tools/parades-street-test.mjs */
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { FLAGPOLES, LENGTH, PR_TREES, TABLE, WALKS, along, at, prPaths } from '../src/landmarks/parades-street.mjs';

const world = loadWorld(), say = p => `s ${along(...p).map(v => v.toFixed(1)).join(', d ')}`;
const inHouse = (p, what) => assert.ok(!world.buildingAt(p[0], p[1]), `${what} stands in a house: ${say(p)}`);
const line = (pts, step, fn) => { for (let i = 0; i + 3 < pts.length; i += 2) { const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], L = Math.hypot(dx, dz); for (let s = 0; s <= L; s += step) fn([pts[i] + dx * s / L, pts[i + 1] + dz * s / L], [-dz / L, dx / L]); } };

// the walks: their middle is open, no wall reaches into the half a person needs
let n = 0; const shut = [];
const walks = WALKS.map(w => w[5] ? w[5].flatMap(([s, d]) => at(s, d)) : w.slice(0, 4));
for (const pts of walks) line(pts, 0.5, (p, q) => { n++; for (const k of [0, 0.4, -0.4]) { const r = [p[0] + q[0] * k, p[1] + q[1] * k]; inHouse(r, 'the walk'); } if (!world.walkable(...p)) shut.push(say(p)); });
// the paths; a wide one by both its sides, the flower bed lies in the middle of the square before the school
for (const { pts, hw } of prPaths()) line(pts, 0.5, (p, q) => { for (const k of hw > 5 ? [0.6 * hw, -0.6 * hw] : [0]) { const r = [p[0] + q[0] * k, p[1] + q[1] * k]; n++; if (!world.walkable(...r)) shut.push(say(r)); } });
assert.deepEqual(shut, [], `a bot does not get through at ${shut.join('; ')}`);

// across the red crossing, from walk to walk
for (let d = -7; d <= 7; d += 0.5) { const p = at((TABLE[0] + TABLE[1]) / 2, d); assert.ok(world.walkable(...p), `the red crossing is shut at ${say(p)}`); }
// the carriageway from end to end, but for its crossing with Vienības iela, where the islands lie
for (let s = 4; s < LENGTH - 2; s += 1) for (const d of [-1.5, 1.5]) { const p = at(s, d); if (s > 252 && s < 292) continue; assert.ok(world.walkable(...p), `the carriageway is shut at ${say(p)}`); }

const toLine = (p, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t); };
for (const [x, z] of [...PR_TREES, ...FLAGPOLES]) {
  for (const [a, b] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) inHouse([x + a, z + b], 'a tree or a pole');
  walks.forEach((pts, i) => { for (let k = 0; k + 3 < pts.length; k += 2) { const d = toLine([x, z], pts.slice(k, k + 4)); assert.ok(d > WALKS[i][4] + 0.15, `a tree or a pole on the walk, ${say([x, z])}`); } });
}
console.log(`Parādes iela: ${n} points of the walks open, ${PR_TREES.length} trees clear of them`);
