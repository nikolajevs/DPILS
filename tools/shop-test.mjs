// The shops of the city (src/buildings/shops-plan.mjs): every one is a hall with a way through it. A man, a car, a
// bullet, a look and a grenade go in at one end of a lane and out at the other; the walls and what stands on the floor stop them.
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { pip } from '../src/buildings/warehouses.mjs';
import { depoAt } from '../src/landmarks/depo-plan.mjs';
import { ksAt } from '../src/landmarks/ksenukai-plan.mjs';

const { homes, shops } = loadBuildingPlans(), world = loadWorld();
const CAR = 1.05;   // half the width of a car with its mirrors
const line = pts => { const out = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.25), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; for (let k = 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, ...t]); } return out; };
const clear = (a, b) => { const v = b.map((q, i) => q - a[i]), d = Math.hypot(...v), u = v.map(q => q / d); return world.sightPath(a, u, d) > d - 0.05 && world.freePath(a, u, d) > d - 0.05; };

assert.equal(shops.size, 28, `${shops.size} shops`);
const stat = { lanes: 0, metres: 0, doors: 0, things: 0 };
for (const p of shops.values()) {
  const name = p.a, gates = p.doors.filter(d => d.gate), ends = p.doors.filter(d => !d.joint);
  assert.ok(gates.length && p.doors.length >= 2, `${name}: a way in and a way out`);
  assert.ok(gates.every(d => d.w >= 4 && d.ht >= 2.9), `${name}: a gate too small for a car`);
  assert.ok(p.lanes.length, `${name}: no lane`);
  for (const l of p.lanes) {
    // from a step before the building to a step behind it
    const run = l.map(q => q.slice()); for (const [i, j] of [[0, 1], [l.length - 1, l.length - 2]]) { const d = p.doors.find(q => Math.hypot(q.x - l[i][0], q.z - l[i][1]) < 0.3); if (d) run[i] = [d.x + d.nx * 1.2, d.z + d.nz * 1.2]; else if (Math.hypot(l[i][0] - l[j][0], l[i][1] - l[j][1]) > 0) run[i] = l[i]; }
    let was = null;
    for (const [x, z, tx, tz] of line(run)) {
      const y = world.floorAt(x, z), at = `${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`;
      for (const s of [-CAR, 0, CAR]) for (const h of [0.45, 1.5]) assert.ok(!world.buildingAt(x - tz * s, z + tx * s, y + h), `${at}: the lane is shut ${s} m aside at ${h} m`);
      assert.ok(world.walkable(x, z), `${at}: a bot cannot stand in the lane`);
      if (was != null) assert.ok(Math.abs(y - was) < 0.2, `${at}: a step of ${(y - was).toFixed(2)} m in the lane`);
      was = y; stat.metres += 0.25;
    }
    for (let i = 1; i < run.length; i++) { const [a, b] = [run[i - 1], run[i]].map(([x, z]) => [x, world.floorAt(x, z) + 1.5, z]), hi = Math.max(a[1], b[1]); a[1] = b[1] = hi; assert.ok(clear(a, b), `${name}: a shot does not go along the lane`); }
    stat.lanes++;
  }
  for (const d of p.doors) {
    const ix = d.x - d.nx * 1.8, iz = d.z - d.nz * 1.8, y = world.floorAt(ix, iz);
    assert.ok(pip(ix, iz, p.inner), `${name}: a door leads past the hall`);
    for (const t of [-1.6, -0.8, -0.2, 0.3, 0.9]) for (const s of [-0.5, 0, 0.5]) { const x = d.x + d.nx * t + d.tx * s, z = d.z + d.nz * t + d.tz * s; assert.ok(!world.buildingAt(x, z, world.floorAt(x, z) + 1.2), `${name}: the door at ${d.x.toFixed(1)}, ${d.z.toFixed(1)} is shut`); }
    // the wall beside the door stands
    if (!d.joint) assert.ok([-1, 1].some(s => { const x = d.x - d.nx * 0.12 + d.tx * s * (d.w / 2 + 0.2), z = d.z - d.nz * 0.12 + d.tz * s * (d.w / 2 + 0.2); return world.buildingAt(x, z, y + 0.3); }) || p.wins.length, `${name}: no wall beside the door`);
    stat.doors++;
  }
  // what stands on the floor stops a bullet at its height and lets it pass over
  for (const q of p.props) { if (q.y0 > 0 || q.ht < 0.5) continue; const y = world.floorAt(q.cx, q.cz, -1e3); assert.ok(world.buildingAt(q.cx, q.cz, p.site + q.ht / 2 || y + q.ht / 2), `${name}: a thing of kind ${q.kind} is air`); stat.things++; }
  // a grenade thrown in at an outer door rolls on the floor of the hall (in a shallow one out at the gate)
  const d = ends[0], y0 = world.floorAt(d.x, d.z) + 1.3, n = { p: [d.x + d.nx, y0, d.z + d.nz], v: [-d.nx * 9, 1, -d.nz * 9] }; for (let t = 0; t < 6 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null);
  assert.ok((n.p[0] - d.x) * -d.nx + (n.p[2] - d.z) * -d.nz > 2 && Math.abs(n.p[1] - world.floorAt(n.p[0], n.p[2]) - 0.1) < 0.15, `${name}: a grenade thrown in at the door ends at ${n.p.map(q => q.toFixed(1))}`);
}
// the yard of Depo (src/landmarks/depo-plan.mjs): from both its gates and from the garden store a car or a man gets out to the road; its wall stops a bullet
{
  const road = [115, 30], ways = [[[24.1, 1.2], [24.1, 9], [99, 9], [104, 19], [111, 19], road], [[113, 1.2], [113, 26], road], [[158, 1.2], [158, 3.6], [150, 4.5], [140, 4.5], [118, 4.5], [118, 26], road]];
  for (const w of ways) for (const [x, z, tx, tz] of line(w.map(q => depoAt(...q)))) {
    const y = world.floorAt(x, z); for (const s of [-CAR, 0, CAR]) assert.ok(!world.buildingAt(x - tz * s, z + tx * s, y + 0.6), `Depo: the way through the yard is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(world.walkable(x, z), `Depo: a bot cannot walk through the yard at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  const P = v => { const [x, z] = depoAt(52, v); return [x, world.ground(...depoAt(52, 20)) + 1.5, z]; }; assert.ok(!clear(P(25.5), P(28.5)), 'Depo: a shot goes through the wall of the yard');
}
// the yard of K SENUKAI (src/landmarks/ksenukai-plan.mjs): round the hall from one gate of the front to the other, out of the hall and off to the road
{
  const ways = [[[6.5, 9], [6.5, -84], [22, -84], [109, -84], [121.6, -84], [121.6, 9]], [[22, -76.5], [22, -84]], [[109, -76.5], [109, -84]], [[88.9, 8], [88.9, 30]], [[12.3, 2], [12.3, 12]]];
  for (const w of ways) for (const [x, z, tx, tz] of line(w.map(q => ksAt(...q)))) {
    const y = world.floorAt(x, z); for (const s of [-CAR, 0, CAR]) assert.ok(!world.buildingAt(x - tz * s, z + tx * s, y + 0.6), `K SENUKAI: the way through the yard is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(world.walkable(x, z), `K SENUKAI: a bot cannot walk through the yard at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  const P = (u, h) => { const [x, z] = ksAt(u, -40); return [x, world.ground(...ksAt(6, -20)) + h, z]; }; assert.ok(!clear(P(-2, 1.5), P(2, 1.5)), 'K SENUKAI: a shot goes through the wall of the yard'); assert.ok(clear(P(-2, 5.5), P(2, 5.5)), 'K SENUKAI: the gap over the wall is shut');
}
// the shops on the ground floor of a house: their door on the glazed front
for (const id of [516, 274]) {
  const p = homes.get(id), d = p?.doors.find(q => q.shop); assert.ok(d, `house ${id} has no shop door`);
  assert.equal(world.buildingAt(d.x - d.nx * 0.2, d.z - d.nz * 0.2, world.ground(d.x, d.z) + 1.2), null, `the shop door of house ${id} is shut`);
}
console.log(`shops: ${shops.size} halls, ${stat.lanes} lanes (${Math.round(stat.metres)} m) for people and cars, ${stat.doors} openings, ${stat.things} things OK`);
