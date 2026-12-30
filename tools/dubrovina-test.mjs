/* The park of Dubrovin (src/landmarks/dubrovin-plan.mjs): a body gets down every way to the walk round the fountain, all round it and up
   again, over the long steps, the platform and the terrace of the memorial and down its corners; every step is one a foot takes; the
   parapet, the walls, the steles and the figure of Dubrovins stop it; the paths of the park are free; no lamp, bin or bench stands on a path.
   Run: node tools/dubrovina-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { BASIN, BENCHES, BINS, DP_BLOCKS, HEDGE, LAMPS, M, PLAZA, RINGSIDE, STATUE, TAPS, TOP, TREES, UP, WAYS, Y, clear, dpWalk, floor, oval, poolAt, round, steles } from '../src/landmarks/dubrovin-plan.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), say = ([x, z]) => `${x.toFixed(1)}, ${z.toFixed(1)}`, open = p => world.walkable(...p);
// along the points of L: open everywhere, no step higher than 0.2 m
function walk(what, L, past = null, step = 0.1) {   // past: where nothing is asked
  let was = null, n = 0;
  for (let i = 0; i + 1 < L.length; i++) { const [a, b] = [L[i], L[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(l / step);
    for (let j = 0; j <= k; j++) { const p = [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k], y = world.ground(...p); if (past && past(...p)) { was = null; continue; } assert.ok(open(p), `${what} is shut at ${say(p)}`); assert.ok(was === null || Math.abs(y - was) < 0.2, `${what}: a step of ${Math.abs(y - was).toFixed(2)} m at ${say(p)}`); was = y; n++; } }
  return n;
}

// the fountain: all round the walk, down every way
let n = walk('the walk round the fountain', Array.from({ length: 181 }, (_, i) => oval(i * Math.PI / 90, 0.8).slice(0, 2)));
for (let f = 0; f < 360; f += 5) { const p = oval(f * Math.PI / 180, 0.8); assert.ok(Math.abs(world.ground(p[0], p[1]) - Y.walk) < 0.01, 'the walk lies at its level at ' + say(p)); }
for (const w of WAYS) for (const v of [-w.hw + 0.7, 0, w.hw - 0.7]) n += walk('a way down to the fountain', [w.F.at(w.end - 0.2, v), w.F.at(-0.7, v)]);
for (let f = 0; f < 360; f += 2) {
  const q = f * Math.PI / 180, wall = oval(q, 1.8), way = WAYS.some(w => { const [u, v] = w.F.to(...wall); return Math.abs(v) < w.hw + 0.4 && u > -1 && u < 2; });
  assert.ok(!open(oval(q, -0.25).slice(0, 2)), 'the parapet is shut'); if (!way) assert.ok(!open(wall.slice(0, 2)), 'the wall round the walk is shut at ' + say(wall));
  const wet = oval(q, -3); assert.ok(poolAt(wet[0], wet[1]) && world.waterAt(wet[0], wet[1]) && Math.abs(world.ground(wet[0], wet[1]) - Y.water) < 0.01 && world.waterDepth(wet[0], wet[1]) > 0.8, 'water in the basin at ' + say(wet));
}

// the memorial: over the square, past both sides of the bed, up the steps beside the platform, round the steles, down the corners
for (const g of [-1, 1]) {
  n += walk('the memorial', [[-12, 0], [-6, g * 3], [14, g * 7], [38, g * 8], [53, g * 8], [61, g * 2], [62, g * 6], [61, g * 9], [66, g * 9]].map(q => M.at(...q)));
  n += walk('the corner of the terrace', [[60.5, g * 9], [60.5, g * 13.5]].map(q => M.at(...q)));
}
n += walk('the platform', [[36, 0], [41.5, 0], [41.7, 3.5], [47, 3.2]].map(q => M.at(...q)));
assert.ok(Math.abs(world.ground(...M.at(56, 0)) - TOP) < 0.01 && Math.abs(floor(...M.at(42, 0)) - UP - 0.3) < 0.01, 'the levels of the memorial');
n += walk('the terrace of Dubrovins', [[-1737.6, 1359.5], [-1738.8, 1353.4], [-1739.5, 1350.6]]);

// what stops a body and a bullet
for (const F of steles()) { const p = F.at(3, 0); assert.ok(!open(p) && world.buildingAt(p[0], p[1]), 'a stele at ' + say(p)); }
assert.ok(world.buildingAt(STATUE.x, STATUE.z) && DP_BLOCKS.length === 9, 'Dubrovins stands on his terrace');

// the paths of the park, two bodies wide where they are wider than one
const onSquare = (x, z) => { const [u, v] = M.to(x, z); return u > PLAZA[0] && u < PLAZA[1] && Math.abs(v) < PLAZA[3]; };   // the lines of the map meet in the middle of the square, in the bed
const dec = a => { let x = 0, z = 0; return a.map((v, i) => (i & 1 ? z += v : x += v) / 10); }, paths = [];
for (const [cls, , a] of C.l) { if (cls !== 6 && cls !== 15) continue; const l = { cls, pts: dec(a) }, [x, z] = l.pts; if (x < -1862 || x > -1690 || z < 1340 || z > 1470 || !dpWalk(l) || !l.hw) continue; paths.push(l); const L = []; for (let i = 0; i < l.pts.length; i += 2) L.push([l.pts[i], l.pts[i + 1]]); n += walk('a path', L, onSquare); }
assert.equal(paths.length, 8, 'the paths with a width of their own');
const onPath = (x, z) => paths.some(({ pts: p, hw }) => { for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) < hw + 0.1) return true; } return false; });
for (const [what, L] of [['a lamp', LAMPS], ['a bench', BENCHES.filter(([x]) => x !== -1826.1)], ['a tap', TAPS], ['a tree', TREES]]) for (const [x, z] of L) {
  assert.ok(!onPath(x, z), `${what} stands on a path at ${say([x, z])}`); assert.ok(clear(x, z) > (what === 'a tree' ? -0.7 : 0.1), `${what} stands on the paving at ${say([x, z])}`); assert.ok(!world.buildingAt(x, z), `${what} stands in a wall at ${say([x, z])}`);
}
for (const [x, z] of BINS) assert.ok(!onPath(x, z), 'a bin stands on a path at ' + say([x, z]));
for (let i = 0; i < RINGSIDE.length; i += 2) assert.ok(round(RINGSIDE[i], RINGSIDE[i + 1])[0] > 2.3, 'a bench by the fountain stands on the lawn');
for (const [x, z] of HEDGE) assert.ok(clear(x, z) > 0.6, 'the hedge stands off the paving at ' + say([x, z]));
for (const [x, z] of LAMPS) assert.ok(!open([x, z]), 'the server knows the lamp at ' + say([x, z]));
console.log(`Dubrovina park: ${n} steps, ${WAYS.length} ways to the fountain, ${paths.length} paths, ${LAMPS.length} lamps`);
