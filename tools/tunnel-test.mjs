// The walk and cycle tunnel under the railway by Vidzemes iela on the server: a floor below the embankment and the grass over
// it, open from end to end to a body, a look, a shot and a grenade, its sides in the way of all of them, and the bots
// go through it.
import assert from 'node:assert/strict';
import { loadWorld } from '../server/world.mjs';
import { createBrain } from '../server/bots.mjs';
import { NADE_STEP } from '../server/combat.mjs';
import { LENGTH, SIDE, floorY, point, vault } from '../src/world/vidzemes-tunnel.mjs';

const world = loadWorld(), at = (u, v, h) => { const [x, z] = point(u, v); return [x, floorY(u) + h, z]; };
const look = (a, b, way = 'sightPath') => { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), r = world[way](a, a.map((c, i) => (b[i] - c) / d), d, 0, 0, 0); return (r.dist ?? r) > d - 0.05; };

// the floor: level with the paths at both ends, a step at most between any two points along it, also at the sides
for (const v of [-1.4, 0, 1.4]) for (let u = -6, was = null; u <= LENGTH + 6; u += 0.25) {
  const [x, , z] = at(u, v, 0), y = world.floorAt(x, z, was ?? floorY(u)); assert.ok(was === null || Math.abs(y - was) < 0.12, `a step of ${(y - was).toFixed(2)} m in the floor ${u} m along, ${v} across`); was = y;
  assert.ok(world.walkable(x, z), `the tunnel is shut ${u} m along, ${v} across`);
}
// the embankment over it: who stands there stays there, and is not under a roof
for (const u of [8, 16, 24]) {
  const [x, , z] = at(u, 0, 0), top = world.floorAt(x, z, 10.1);
  assert.ok(top > 9.8, `the embankment over the tunnel is ${top.toFixed(2)} m high`); assert.ok(Math.abs(world.roofOver(x, z) - top) < 0.1, 'the tunnel has no roof');
  assert.ok(Math.abs(world.floorAt(x, z, floorY(u) + 1) - floorY(u)) < 0.01, 'a body in the tunnel stands on its floor');
}
// a look and a shot from end to end, not through the sides, the vault and the embankment
for (const way of ['sightPath', 'shotPath']) {
  assert.ok(look(at(-4, 0, 1.7), at(LENGTH + 4, 0, 1.7), way), `${way} does not pass through the tunnel`);
  assert.ok(look(at(6, -1.6, 0.4), at(26, 1.6, 2), way), `${way} does not pass from side to side`);
  assert.ok(!look(at(15, 0, 1.7), at(15, 4, 1.7), way), `${way} passes the side of the pipe`);
  assert.ok(!look(at(15, 0, 1.7), at(15, 0, 7), way), `${way} passes the vault`);
  assert.ok(!look(at(-4, 3.4, 1.7), at(LENGTH + 4, 3.4, 1.7), way), `${way} passes the embankment beside the tunnel`);
  assert.ok(look(at(10, -6, 7.5), at(10, 6, 7.5), way), `${way} does not pass over the embankment`);
}
// a grenade thrown at the vault and at a side comes back down and stays in the pipe
for (const v of [[0, 9, -4], [7, 3, -1], [-7, 4, 2]]) {
  const n = { p: at(12, 0, 1.5), v, s: [0, 0, 0] };
  for (let t = 0; t < 5; t += NADE_STEP) { world.stepNade(n, NADE_STEP, 18); const [x, y, z] = n.p; assert.ok(y - 0.12 < floorY(0) + vault(0) + 0.05, `the grenade went through the vault: ${y.toFixed(1)}`); assert.ok(Math.abs(world.ground(x, z, y) - floorY(15)) < 0.4, 'the grenade left the pipe through its side'); }
}
// the bots: a route from the path on the south to the one on the north goes through it, and none crosses its sides
const brain = createBrain({ world, area: { cx: -1058, cz: -1038, r: 400 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
const [a, , c] = at(-12, 0, 0), [b, , d] = at(LENGTH + 12, 0, 0), way = brain.route(a, c, b, d); assert.ok(way, 'no way for the bots from mouth to mouth');
let len = 0, p = [a, c]; for (const q of way) { len += Math.hypot(q[0] - p[0], q[1] - p[1]); assert.ok(!world.wallCross(p[0], p[1], q[0], q[1]), 'the way of the bots crosses a side of the tunnel'); p = q; }
assert.ok(len < LENGTH + 34, `the bots go round the tunnel: ${len.toFixed(0)} m`);
const S = [at(16, 0, 0), at(16, 2 * SIDE, 0)]; assert.ok(world.wallCross(S[0][0], S[0][2], S[1][0], S[1][2]), 'a side of the tunnel is open to the bots');
console.log(`tunnel-test: ok (${way.length} points, ${len.toFixed(0)} m from path to path)`);
