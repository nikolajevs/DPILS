/* Saules iela (src/landmarks/saules-street.mjs): its walks end at the walls and not in them, a person gets along them from end to end on
   both sides, past the trees and the low walls; the carriageway is free; the walls stand in the way.
   Run: node tools/saules-street-test.mjs */
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { EAST, LENGTH, PIT, PITS, RED, SA_TREES, TABLE, WALLS, WEST, along, at, edge, mid, saSolids, saWalk } from '../src/landmarks/saules-street.mjs';

const world = loadWorld(), say = (p, s, d) => `${p === WEST ? 'west' : 'east'} s ${s.toFixed(1)}, d ${d.toFixed(1)} (${at(p, s, d).map(v => v.toFixed(1)).join(', ')})`;
// a place on the street and back
for (const [p, s, d] of [[WEST, 120, 4], [WEST, 300, -6], [EAST, 30, 5], [EAST, 500, -7]]) { const q = along(...at(p, s, d)); assert.ok(q[0] === p && Math.abs(q[1] - s) < 0.05 && Math.abs(q[2] - d) < 0.05, `along(at) of ${say(p, s, d)}`); }
// the side of the walk does not turn over with the direction of the line
{ const m = mid(EAST, 200); for (const k of [1, -1]) assert.ok(Math.abs(saWalk(m[0], m[1], k * m[2], k * m[3], 1, 3.7) - edge(EAST, 200, k)) < 1e-6); }

// the mouths of the side streets and the yards: no walk there, and the cars are let through
let n = 0; const shut = [], deep = [];
for (const p of [WEST, EAST]) for (let s = 8; s < LENGTH[p] - 8; s += 1) {
  for (const d of [-1.6, 1.6]) assert.ok(world.walkable(...at(p, s, d)), `the carriageway is shut at ${say(p, s, d)}`);
  for (const sg of [1, -1]) { const e = edge(p, s, sg); if (p === EAST && sg < 0 && s > 720) continue; n++;   // the last house stands at the kerb
    assert.ok(e > 4.4 && e < 11, `the walk is ${e} m from the middle at ${say(p, s, 0)}`);
    if (world.buildingAt(...at(p, s, sg * (e - 0.6)))) deep.push(say(p, s, sg * (e - 0.6)));
    if (!Array.from({ length: Math.ceil((e - 4) / 0.3) }, (_, k) => 4 + 0.3 * k).some(d => world.walkable(...at(p, s, sg * d)))) shut.push(say(p, s, sg * 4)); }
}
assert.deepEqual(deep, [], `the walk goes into a house at ${deep.join('; ')}`);
assert.deepEqual(shut, [], `nobody gets along the walk at ${shut.join('; ')}`);

// the trees stand off the asphalt and off the houses, a pit leaves room to go by
for (const [p, s, d] of PITS) { assert.ok(Math.abs(d) - PIT > 3.3, `a pit on the asphalt: ${say(p, s, d)}`); assert.ok(edge(p, s, d) - Math.abs(d) > PIT + 0.05, `no way past the pit: ${say(p, s, d)}`); }
for (const [x, z] of SA_TREES) assert.ok(!world.buildingAt(x, z), `a tree in a house: ${x.toFixed(1)}, ${z.toFixed(1)}`);
// the walls: not in a house, not on the walk where one goes, and nobody goes through them
for (const { of, p, line } of WALLS) for (const [s, d] of line) assert.ok(!world.buildingAt(...at(p, s, d)), `the wall of ${of} stands in a house: ${say(p, s, d)}`);
for (const [ax, az, bx, bz] of saSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through the wall at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
for (const [p, s0, s1, d0, d1] of RED) assert.ok(s1 > s0 && d1 > d0 && d1 < edge(p, (s0 + s1) / 2, d0), `the red pavers at ${say(p, s0, d0)}`);
assert.ok(TABLE[2] > TABLE[1]);
console.log(`Saules iela: ${Math.round(LENGTH[0] + LENGTH[1])} m, ${n} cuts across its walks open, ${PITS.length} trees in pits, ${saSolids().length} pieces of walls`);
