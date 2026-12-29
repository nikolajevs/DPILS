/* Saules iela (src/landmarks/saules-street.mjs): its walks end at the walls and not in them, a person gets along them from end to end on
   both sides, past the trees and the low walls; the carriageway is free; the walls stand in the way, and one gets round them to every door.
   Run: node tools/saules-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { SAULES, townOf, townSides } from '../src/fortress/town-houses.mjs';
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

// from the carriageway one gets to the street doors of the described houses, round the walls
const { C } = loadBuildingPlans(), CELL = 0.5, X0 = -1840, Z0 = 940, NX = 2300, NZ = 1460, seen = new Uint8Array(NX * NZ), queue = [];
const visit = (i, j) => { const k = j * NX + i; if (i < 0 || j < 0 || i >= NX || j >= NZ || seen[k]) return; seen[k] = 1; const x = X0 + i * CELL, z = Z0 + j * CELL; if (Math.abs(along(x, z)[2]) < 32 && world.walkable(x, z)) { seen[k] = 2; queue.push(k); } };
for (const q of [at(WEST, 100, 0), at(EAST, 200, 0)]) visit(Math.round((q[0] - X0) / CELL), Math.round((q[1] - Z0) / CELL));
for (let h = 0; h < queue.length; h++) { const i = queue[h] % NX, j = (queue[h] - i) / NX; visit(i + 1, j); visit(i - 1, j); visit(i, j + 1); visit(i, j - 1); }
let doors = 0; const far = [];
C.b.forEach((b, id) => {
  const T = townOf(b); if (!T || !SAULES.includes(T)) return; let x = 0, z = 0, r = b[7].map((v, i) => (i % 2 ? z += v : x += v) / 10), A = 0;
  for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; A += r[i] * r[j + 1] - r[j] * r[i + 1]; }
  if (A < 0) { const q = []; for (let i = r.length - 2; i >= 0; i -= 2) q.push(r[i], r[i + 1]); r = q; }
  for (const e of townSides(T, r)) for (const o of e.open) { if (o.k !== 'door' || o.shut) continue;
    const reach = [1.2, 1.7, 2.2, 2.8].map(d => [e.x1 + e.tx * o.s + e.nx * d, e.z1 + e.tz * o.s + e.nz * d]); if (Math.abs(along(...reach[0])[2]) > 14) continue; doors++;   // those on the street and by its corners
    if (!reach.some(([px, pz]) => { const i = Math.round((px - X0) / CELL), j = Math.round((pz - Z0) / CELL); return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => seen[(j + c) * NX + i + a] === 2); })) far.push(`${T.key} at ${reach[0].map(v => v.toFixed(1)).join(', ')}`); }
});
assert.ok(doors >= 78, `${doors} doors on the street`); assert.deepEqual(far, [], `nobody gets to the doors ${far.join('; ')}`);
console.log(`Saules iela: ${Math.round(LENGTH[0] + LENGTH[1])} m, ${n} cuts across its walks open, ${PITS.length} trees in pits, ${saSolids().length} pieces of walls, ${doors} doors in reach`);
