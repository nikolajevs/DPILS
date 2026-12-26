// The car services on the server (src/landmarks/service-plan.mjs): a car drives through every gate into its bay and out of
// it again to the street, a body finds the way through every door and into every room, a lift, a rack or a wall stops it;
// one sees and shoots through the glass; the bays of the repair (server/repair.mjs) lie where the gates are.
import assert from 'node:assert/strict';
import { loadWorld } from '../server/world.mjs';
import { serviceAt, serviceStops } from '../server/repair.mjs';
import { CAR_SPEC } from '../server/vehicles.mjs';
import { BAY, services } from '../src/landmarks/service-plan.mjs';
import { pip } from '../src/buildings/warehouses.mjs';

const world = loadWorld(), all = services(), CAR = 1, STEP = 0.25;   // CAR: half the width of the widest one on the road
assert.equal(all.length, 10, `${all.length} services`);
const free = (x, z) => world.walkable(x, z) && !world.buildingAt(x, z, world.floorAt(x, z) + 1);
// a strip as wide as a car from one point to another: what stands in it
function shut([ax, az], [bx, bz], w = CAR) {
  const l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
  for (let t = 0; t <= l; t += STEP) for (let s = -w; s <= w; s += 0.25) { const x = ax + dx * t - dz * s, z = az + dz * t + dx * s; if (!free(x, z)) return `${x.toFixed(1)}, ${z.toFixed(1)}`; }
  return null;
}
const look = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return world.sightPath(a, [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], d) > d - 0.4; };
// where one comes to from a point, by cells of STEP within R of it: a body, or a car (wide: all within CAR of its middle is free)
const R = 75, N = 2 * R / STEP, W = Math.round(CAR / STEP);
function reach([X, Z], wide) {
  const at = k => [X - R + STEP * (k % N), Z - R + STEP * Math.floor(k / N)], ix = (x, z) => Math.round((z - Z + R) / STEP) * N + Math.round((x - X + R) / STEP), ok = new Int8Array(N * N).fill(-1), seen = new Uint8Array(N * N);
  const open = k => { if (ok[k] < 0) ok[k] = world.walkable(...at(k)) ? 1 : 0; return ok[k]; }, room = k => { if (!wide) return open(k); const i = k % N, j = Math.floor(k / N); if (i < W || j < W || i >= N - W || j >= N - W) return 0; for (let a = -W; a <= W; a++) for (let b = -W; b <= W; b++) if (a * a + b * b <= W * W && !open(k + a * N + b)) return 0; return 1; };
  const queue = [ix(X, Z)]; let far = 0; seen[queue[0]] = 1;
  while (queue.length) { const k = queue.pop(), [x, z] = at(k); far = Math.max(far, Math.hypot(x - X, z - Z)); for (const m of [k % N ? k - 1 : k, k % N < N - 1 ? k + 1 : k, k - N, k + N]) if (m >= 0 && m < N * N && !seen[m] && room(m)) { seen[m] = 1; queue.push(m); } }
  return { far, near: (x, z, r = 2) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (seen[ix(x + a * STEP, z + b * STEP)]) return true; return false; } };
}

let gates = 0, doors = 0;
for (const T of all) {
  const name = T.S.k, bays = T.halls.flatMap(p => p.bays); assert.ok(bays.length, `${name}: no gate`);
  for (const b of bays) {
    const { d } = b, q = t => [d.x + d.nx * t, d.z + d.nz * t], bad = shut(q(6), q(-BAY.in)); assert.ok(!bad, `${name}: the way through the gate is shut at ${bad}`);
    const rise = b.y - world.ground(...q(0.6)); assert.ok(rise > 0 && rise < 0.9, `${name}: the floor lies ${rise.toFixed(2)} m over the yard`); gates++;
    // the middle of a car of any kind that stands in the bay belongs to this service, one out in the yard does not
    const yaw = Math.atan2(d.nx, d.nz); for (const kind of Object.keys(CAR_SPEC)) { const [x, z] = q(-3.5); assert.equal(serviceAt({ kind, x, z, y: b.y, yaw })?.k, name, `${name}: a ${kind} in the bay is not mended`); const [u, w] = q(9); assert.equal(serviceAt({ kind, x: u, z: w, y: b.y, yaw }), null, `${name}: a ${kind} is mended out in the yard`); }
  }
  const b0 = bays[0], car = reach([b0.d.x - b0.d.nx * 3, b0.d.z - b0.d.nz * 3], true); assert.ok(car.far > 60, `${name}: a car leaves the bay for ${car.far.toFixed(0)} m only`);
  for (const b of bays) assert.ok(car.near(b.d.x - b.d.nx * 3, b.d.z - b.d.nz * 3), `${name}: no way for a car from bay to bay`);
  const body = reach([b0.d.x + b0.d.nx * 3, b0.d.z + b0.d.nz * 3], false);
  for (const p of T.halls) {
    for (const d of p.doors) { assert.ok(body.near(d.x - d.nx * 0.9, d.z - d.nz * 0.9) && body.near(d.x + d.nx, d.z + d.nz), `${p.key}: no way through a door at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`); doors++; }
    for (const n of p.navs) for (const s of [-0.9, 0.9]) assert.ok(body.near(n.x + n.nx * s, n.z + n.nz * s), `${p.key}: no way through a partition at ${n.x.toFixed(1)}, ${n.z.toFixed(1)}`);
    for (const f of p.furn) { assert.ok(!world.walkable(f.cx, f.cz), `${p.key}: a body walks through a ${f.kd}`); assert.ok(pip(f.cx, f.cz, p.inner), `${p.key}: a ${f.kd} stands outside`); }
    const d = p.doors[0], c = [d.x - d.nx * 1.5, d.z - d.nz * 1.5]; assert.ok(!world.buildingAt(...c, p.floor + 1) && world.buildingAt(...c, p.floor + p.ceil + 0.5), `${p.key}: no roof`);
    const w = p.wins.find(q => q.y0 < 1.4 && q.y1 > 2 && q.s1 - q.s0 > 0.9); if (w) { const s = (w.s0 + w.s1) / 2, q = t => [w.x1 + w.tx * s + w.nx * t, p.floor + 1.8, w.z1 + w.tz * s + w.nz * t]; assert.ok(look(q(1), q(-0.9)), `${p.key}: a window is walled up`); }
  }
}
assert.equal(serviceStops().reduce((n, s) => n + s.bays.length, 0), gates, 'the repair knows other bays');
console.log(`services: 10 of them, ${gates} gates let a car in, ${doors} doors a body`);
