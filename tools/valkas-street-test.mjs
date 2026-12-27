/* Valkas iela (src/landmarks/valkas-street.mjs): its walks are free from end to end, for a person's width, with no house, fence,
   table or tree in the way; so is the carriageway, and the aisles of the market between the rows of tables and the pavilions.
   Run: node tools/valkas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { LENGTH, MAST, PATHS, TENTS, UMBRELLAS, WALKS, along, at, tables, vkSolids, vkWalk } from '../src/landmarks/valkas-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), say = p => `s ${along(...p).map(v => v.toFixed(1)).join(', d ')}`;
const inHouse = (p, what) => assert.ok(!world.buildingAt(p[0], p[1]), `${what} stands in a house: ${say(p)}`);
const line = (pts, step, fn) => { for (let i = 0; i + 3 < pts.length; i += 2) { const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], L = Math.hypot(dx, dz); for (let s = 0; s <= L; s += step) fn([pts[i] + dx * s / L, pts[i + 1] + dz * s / L], [-dz / L, dx / L]); } };

// the footways of OSM that the plan takes for the walks of the street; a mast of the tram and the sign of a stop stand on two of them, one goes round
const walks = [];
for (const [cls, , d] of C.l) { if (cls !== 6) continue; let x = 0, z = 0; const l = { cls, pts: d.map((v, i) => (i % 2 ? z += v : x += v) / 10) }; vkWalk(l); if (l.hw && l.hw !== 0.9) walks.push(l); }
assert.ok(walks.length >= WALKS.length, `${walks.length} walks`);
let n = 0; const shut = [];
for (const { pts } of walks) line(pts, 0.5, (p, q) => { n++; for (const k of [0, 0.4, -0.4]) inHouse([p[0] + q[0] * k, p[1] + q[1] * k], 'the walk'); if (![0, 0.7, -0.7].some(k => world.walkable(p[0] + q[0] * k, p[1] + q[1] * k))) shut.push(say(p)); });
assert.deepEqual(shut, [], `a bot does not get through at ${shut.join('; ')}`);

// the carriageway from end to end
for (let s = 4; s < LENGTH - 4; s += 1) for (const d of [-1.5, 1.5]) { const p = at(s, d); assert.ok(world.walkable(...p), `the carriageway is shut at ${say(p)}`); }

// the market: the tables stand on its asphalt, an aisle is left behind them, nothing of it in a house or on a walk
for (const [[s0], [s1, d]] of PATHS.filter(p => p[2] === 3.4)) for (let s = s0 + 1; s < s1; s += 0.5) assert.ok([0.6, 1.6, 2.6].some(k => world.walkable(...at(s, d - k))), `the aisle of the market is shut at ${say(at(s, d - 1.6))}`);
for (const [s, d, r] of TENTS) for (const [u, v] of [[0, 0], [r, r], [r, -r], [-r, r], [-r, -r]]) inHouse(at(s + u, d + v), 'a tent');
for (const [ax, az, bx, bz] of vkSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a table: ${say([ax, az])}`);
const toLine = (p, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t); };
for (const [s, d] of [...tables(), ...UMBRELLAS, MAST]) {   // the walk may go under a tent
  const p = at(s, d); inHouse(p, 'a table, an umbrella or the mast');
  for (const { pts, hw } of walks) for (let k = 0; k + 3 < pts.length; k += 2) assert.ok(toLine(p, pts.slice(k, k + 4)) > hw + 0.1, `a table, an umbrella or the mast on the walk, ${say(p)}`);
}
console.log(`Valkas iela: ${walks.length} walks, ${n} points of them open, ${vkSolids().length} tables of the market`);
