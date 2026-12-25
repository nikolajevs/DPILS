// The filling stations on the server (src/landmarks/fuel-plan.mjs): one walks and drives under every canopy, between the
// pumps and through every car wash, a bot finds the way from the forecourt into every shop and back out of every door, a
// shot passes over the forecourt and not through a pump, a grenade stays in the shop it was thrown in.
import assert from 'node:assert/strict';
import { loadWorld } from '../server/world.mjs';
import { SHOP, fuelWorld, stations } from '../src/landmarks/fuel-plan.mjs';
import { pip } from '../src/buildings/warehouses.mjs';

const world = loadWorld(), all = stations(), CAR = 1, STEP = 0.25;   // CAR: half the width of the widest one on the road
assert.equal(all.length, 17, `${all.length} stations`);
const free = (x, z) => world.walkable(x, z) && !world.buildingAt(x, z, world.floorAt(x, z) + 1);
// a strip as wide as a car from one point to another: what stands in it
function shut([ax, az], [bx, bz], w = CAR) {
  const l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
  for (let t = 0; t <= l; t += STEP) for (let s = -w; s <= w; s += 0.25) { const x = ax + dx * t - dz * s, z = az + dz * t + dx * s; if (!free(x, z)) return `${x.toFixed(1)}, ${z.toFixed(1)}`; }
  return null;
}
const eye = (x, z, h = 1.5) => [x, world.floorAt(x, z) + h, z], look = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return world.sightPath(a, [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], d) > d - 0.4; };

let doors = 0, lanes = 0, washes = 0;
for (const st of all) {
  const name = st.S.k, C = st.canopy;
  // the lanes: beside every island, from end to end of it and two metres on
  const beside = [];
  for (const o of st.islands) for (const side of [-1, 1]) {
    const v = side * (o.w + 0.35 + CAR), at = t => [o.cx + o.ux * t - o.uz * v, o.cz + o.uz * t + o.ux * v], bad = shut(at(-o.h - 2), at(o.h + 2));
    if (bad && name === 'mini') continue;   // between its pump and the wall of the house there is room for a body only
    assert.ok(!bad, `${name}: the lane beside a pump is shut at ${bad}`); beside.push(at(0)); lanes++;
  }
  // a pump is in the way of a shot, the air beside it is not; the canopy stops a shot from above
  for (const o of st.islands) for (const p of o.items) if (p.k === 'pump') {
    const [x, z] = [p.cx, p.cz], q = s => [x - p.uz * s, o.base + 1.2, z + p.ux * s]; assert.ok(!look(q(-1.6), q(1.6)), `${name}: a shot passes through a pump`);
  }
  const under = beside.find(p => pip(...p, C.ring)); assert.ok(under && !world.buildingAt(...under, C.base + C.H - 0.3) && world.buildingAt(...under, C.base + C.H + 0.2), `${name}: the canopy hangs at another height`);
  // the way of a body from the first lane: cells of 0.25 m
  const [X, Z] = st.S.at, R = 60, N = 2 * R / STEP, seen = new Uint8Array(N * N), ix = (x, z) => Math.round((z - Z + R) / STEP) * N + Math.round((x - X + R) / STEP), at = k => [X - R + STEP * (k % N), Z - R + STEP * Math.floor(k / N)];
  const queue = [ix(...beside[0])]; seen[queue[0]] = 1;
  while (queue.length) { const k = queue.pop(); for (const m of [k % N ? k - 1 : k, k % N < N - 1 ? k + 1 : k, k - N, k + N]) if (m >= 0 && m < N * N && !seen[m] && world.walkable(...at(m))) { seen[m] = 1; queue.push(m); } }
  const near = (x, z) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (seen[ix(x + a * STEP, z + b * STEP)]) return true; return false; };
  for (const p of beside) assert.ok(near(...p), `${name}: no way from lane to lane`);
  for (const p of st.shops) {
    for (const d of p.doors) { assert.ok(near(d.x - d.nx * 0.9, d.z - d.nz * 0.9) && near(d.x + d.nx * 1, d.z + d.nz * 1), `${name}: no way through the door ${d.gate ? 'of the car wash' : d.main ? 'of the shop' : 'at the back'}`); doors++; }
    for (const n of p.navs) assert.ok(near(n.x + n.nx * 0.8, n.z + n.nz * 0.8), `${name}: no way into the store of the shop`);
    const rise = Math.max(...p.doors.map(d => p.floor - world.ground(d.x + d.nx * 0.4, d.z + d.nz * 0.4))); assert.ok(rise < 0.9, `${name}: the floor of the shop lies ${rise.toFixed(2)} m over the forecourt`);
    // through the glass one sees and shoots, through a wall one does not; the roof holds
    const w = p.wins.find(q => q.y0 < 1 && q.s1 - q.s0 > 0.9), s = (w.s0 + w.s1) / 2, q = t => [w.x1 + w.tx * s + w.nx * t, p.floor + 1.5, w.z1 + w.tz * s + w.nz * t]; assert.ok(look(q(1), q(-0.9)), `${name}: the front of the shop is walled up`);
    const d = p.doors[0], c = [d.x - d.nx * 1.5, d.z - d.nz * 1.5]; assert.ok(!world.buildingAt(...c, p.floor + 1) && world.buildingAt(...c, p.floor + SHOP.ceil + 0.6), `${name}: the shop has no roof`);
    const n = { p: [c[0], p.floor + 1.2, c[1]], v: [-d.nx * 3, 2, -d.nz * 3] }; for (let t = 0; t < 6 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null);
    assert.ok(pip(n.p[0], n.p[2], p.outer) && n.p[1] > p.floor - 0.1 && n.p[1] < p.floor + 2.4, `${name}: a grenade falls out of the shop: ${n.p.map(t => t.toFixed(1))}`);
    if (p.tun != null) { const [a, b] = p.doors.filter(q => q.gate), out = (g, t) => [g.x + g.nx * t, g.z + g.nz * t], bad = shut(out(a, 2), out(b, 2), CAR); assert.ok(!bad, `${name}: the car wash is shut at ${bad}`); washes++; }
  }
  for (const w of st.washes) for (let k = 0; k < w.bays; k++) { const u = w.u0 + 0.15 + w.step * (k + 0.5), m = (w.v0 + w.v1) / 2, l = (w.v1 - w.v0) / 2 + 0.5, bad = shut(w.at(u, m - l), w.at(u, m + l)); assert.ok(!bad, `${name}: a bay of the wash is shut at ${bad}`); washes++; }
}
const solids = fuelWorld((x, z) => world.ground(x, z)).solids; assert.ok(solids.length > 150, `${solids.length} things on the forecourts`);
console.log(`fuel: 17 stations, ${lanes} lanes, ${doors} doors and ${washes} washes are passable`);
