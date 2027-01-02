// The fortress of the siege on the server: its ground is the one the page draws (levelled site and earthworks), its
// walls and gates are in the way of the bots, and the attackers have a way to the altar. The bots stood by the raw lidar
// grid there, to the waist in the grass of the ramparts or over the moats.
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { createGame } from '../server/game.mjs';
import { SIEGE } from '../server/combat.mjs';
import { driveStep } from '../server/vehicles.mjs';
import { FS, fortWallPieces, inFort } from '../src/fortress/works.mjs';
import { GALLERY, RAMPS, yardWays } from '../src/fortress/ramps.mjs';
import { FIRE, GAZ, TOWER, TRAM, TRUCK } from '../src/fortress/yard-plan.mjs';
import { FORT_BLD, FORT_MAG } from '../src/fortress/houses.mjs';
import { hallPlan } from '../src/fortress/hall-plans.mjs';
import { lmL, lmW } from '../src/landmarks/frame.mjs';

const world = loadWorld(), HALLS = ['art', 'eng', 'smi'].map(hallPlan);
// walkLift of the page (src/world/terrain.js), read in the browser: the town, the passage and the bridge of the Nicholas gate, the glacis; the moats; the ramparts, the bastions
const PAGE = [[-2700, -200, -1.8], [-3100, -640, -0.9], [-2757.2, -113.4, -1.29], [-2776, -88, -1.25], [-2600, -20, 0.99],
  [-2830, -100, -4.14], [-2353.63, -193.79, -3.38], [-2777.63, -777.79, -3.07], [-2381.63, -105.79, -3.76], [-2950, -120, -2.57],
  [-2822, -112, 5.85], [-2712, -89, 5.56], [-2553, -92, 5.54], [-2453.63, -153.79, 5.79], [-3205.63, -293.79, 4.85], [-2349.63, -389.79, 4.72], [-2437.63, -417.79, 3.94],
  [SIEGE.altar.x, SIEGE.altar.z, -1.2]];
for (const [x, z, y] of PAGE) assert.ok(Math.abs(world.floorAt(x, z) - y) < 0.15, `the ground at ${x}, ${z}: ${world.floorAt(x, z).toFixed(2)}, in the page ${y}`);

/* the works end level with the ground of the city all along their edge: where it crosses a rampart a long side of it ran
   4 m under the crest, a rift with the sky in it, and a triangle missing in a scarp is an edge too. The house of the
   Nicholas gate and the cut of the Konstantin gate stand in the works with sides of their own */
const LD = FS.land, own = (x, z) => [[-2750, -122], [-3081, -633]].some(([a, b]) => Math.hypot(x - a, z - b) < 17); let sides = 0;
for (let k = 0; k < LD.rim.length; k += 2) {
  const a = LD.rim[k], b = LD.rim[k + 1], dx = LD.X[b] - LD.X[a], dz = LD.Z[b] - LD.Z[a], l = Math.hypot(dx, dz);
  for (let s = Math.min(0.25, l / 2); s < l; s += 0.5) { const x = LD.X[a] + dx * s / l + dz / l * 0.1, z = LD.Z[a] + dz * s / l - dx / l * 0.1; if (own(x, z) || LD.find(x, z) >= 0) continue;
    const d = LD.H[a] + (LD.H[b] - LD.H[a]) * s / l - FS.zero - world.ground(x, z); sides++; assert.ok(Math.abs(d) < 0.8, `a rift of ${d.toFixed(2)} m at the edge of the works at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
}
assert.ok(sides > 2e4, `${sides} places at the edge of the works`);

// a look and a grenade meet a rampart: from the moat no line to the town behind the wall
const eye = (x, z) => [x, world.ground(x, z) + 1.7, z], look = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return world.sightPath(a, [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], d) > d - 1; };
assert.ok(!look(eye(-2353.63, -193.79), eye(SIEGE.altar.x, SIEGE.altar.z)), 'the altar is seen from the moat through the ramparts');

// the buildings modelled by hand stand in the way of a shot from wall to wall: a rule that drops a shed of the data (works.mjs noHouse) may not take one of them along
for (const B of [...FORT_BLD, ...FORT_MAG]) for (const [u0, u1, v0, v1] of B.wings) {
  const mid = (u0 + u1) / 2, cv = (v0 + v1) / 2, hall = HALLS.find(p => p.key === B.key), cu = hall ? hall.walls.filter(w => !w[0]).map(w => w[1]).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] : mid, out = [[cu, v0 - 3], [cu, v1 + 3]].map(([u, v]) => eye(...lmW(B.f, u, v)));
  if (u1 - u0 > v1 - v0) assert.ok(!look(...out), `the building ${B.key} at ${cu.toFixed(1)}, ${cv.toFixed(1)} does not stop a look`);
}

/* the halls of the arsenals and of the smithy: one walks and sees from hall to hall through the arches and out of the
   windows and the doors, not through the walls between them; the floors, the vaults and the stairs hold a grenade */
for (const p of HALLS) {
  const at = (u, v, h) => { const [x, z] = lmW(p.f, u, v); return [x, p.floor + h, z]; }, rooms = p.rooms.filter(r => !r.ax), mid = r => (r.a0 + r.a1) / 2, arch = p.openings.find(o => o.k === 'arch' && o.st === 0 && Math.abs(o.u - (rooms[2].a1)) < 0.1), v = arch.v, first = rooms[2], last = rooms[p.key === 'smi' ? 6 : 14 - 2 * (p.key === 'art')];
  for (let u = mid(first); u < mid(last); u += 0.5) { const [x, , z] = at(u, v, 0); assert.ok(!world.buildingAt(x, z), `the way through the halls of ${p.key} is shut at ${u}`); assert.ok(Math.abs(world.floorAt(x, z) - p.floor) < 0.01, `the floor of ${p.key} at ${u}`); }
  for (let st = 0; st < p.floors; st++) {
    const h = st * p.fh + 1.5; assert.ok(look(at(mid(first), v, h), at(mid(last), v, h)), `no sight along the halls of ${p.key}, storey ${st}`);
    assert.ok(!look(at(mid(first), v + 3, h), at(mid(rooms[3]), v + 3, h)), `a look through a wall between the halls of ${p.key}, storey ${st}`);
  }
  if (p.fh) assert.ok(!look(at(mid(first), v, 1.5), at(mid(first), v, p.fh + 1.5)), `a look through the floor of ${p.key}`);
  assert.ok(world.buildingAt(...[0, 2].map(i => at(first.a0 + 0.15, v + 4, 0)[i]), p.floor + p.crown[0] - 0.1), `the vault of ${p.key} is hollow at its springing`);
  for (const w of p.wins.filter((_, i) => i % 9 === 0)) { const s = (w.s0 + w.s1) / 2, y = p.floor + (w.y0 + w.y1) / 2, q = d => [w.x1 + w.tx * s + w.nx * d, y, w.z1 + w.tz * s + w.nz * d]; assert.ok(look(q(0.4), q(-w.wt - 1.2)), `a window of ${p.key} at ${w.u.toFixed(1)}, ${w.v.toFixed(1)} is shut`); }
  for (const d of p.doors) for (let t = 1; t > -d.t - 1; t -= 0.4) assert.ok(!world.buildingAt(d.x + d.nx * t, d.z + d.nz * t), `the door ${d.g} of ${p.key} is shut ${t.toFixed(1)} m from its face`);
  for (const n of p.navs) for (let t = -2; t <= 2; t += 0.5) assert.ok(world.walkable(n.x + n.nx * t, n.z + n.nz * t), `something stands in the arch of ${p.key} at ${lmL(p.f, n.x, n.z).map(q => q.toFixed(1))}`);
  for (const f of p.flights) { const h = t => p.floor + f.y0 + (f.y1 - f.y0) * t, q = t => [f.cx + f.ux * f.ha * (2 * t - 1), f.cz + f.uz * f.ha * (2 * t - 1)]; for (const t of [0.2, 0.5, 0.8]) assert.ok(world.buildingAt(...q(t), h(t) - 0.2) && !world.buildingAt(...q(t), h(t) + 0.9), `the stairs of ${p.key} at ${t}`); }
  // a grenade rolls through an arch, another one stays in the hall it was thrown in
  const throwIt = (v0, up) => { const [x, y, z] = at(mid(first), v0, up), n = { p: [x, y, z], v: [p.f[2] * 7, 1, p.f[3] * 7] }; for (let t = 0; t < 6 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); return [...lmL(p.f, n.p[0], n.p[2]), n.p[1] - p.floor]; };
  const a = throwIt(v, 1.2), b = throwIt(v + 3, 1.2); assert.ok(a[0] > first.a1 + 0.9 && Math.abs(a[2]) < 0.3, `a grenade thrown through an arch of ${p.key} ends at ${a.map(t => t.toFixed(1))}`); assert.ok(b[0] < first.a1 && b[0] > first.a0 && Math.abs(b[2]) < 0.3, `a grenade thrown at a wall of ${p.key} ends at ${b.map(t => t.toFixed(1))}`);
}

// the gates: a straight line passes along each passage and is stopped beside it
assert.ok(FS.gates.length >= 5, `${FS.gates.length} gates`);
for (const g of FS.gates) {
  const [cx, cz, ux, uz] = g.f, at = (u, v) => [cx + ux * u - uz * v, cz + uz * u + ux * v], cross = v => world.wallCross(...at(-g.a - 1, v), ...at(g.a2 + 1, v));
  assert.ok(!cross(0), `the passage of the gate ${g.kind} is shut`);
  assert.ok(cross(g.pw + 1) && cross(-g.pw - 1), `the gate ${g.kind} is open beside its passage`);
  // two grounds one over the other: the floor of the passage and the rampart; a look goes through the vault, not through what lies over it
  const [x, z] = at(0, 0), low = world.floorAt(x, z), high = world.floorAt(x, z, low + 9), end = (u, h) => { const [a, b] = at(u, 0); return [a, low + h, b]; };
  assert.ok(high - low > 5, `the gate ${g.kind}: the rampart ${high.toFixed(2)} over the floor ${low.toFixed(2)}`);
  assert.ok(look(end(-g.a + 0.5, 1.6), end(g.a2 - 0.5, 1.6)), `no sight through the passage of the gate ${g.kind}`);
  assert.ok(!look(end(-g.a - 6, 5), end(g.a2 + 6, 5)), `a look through the rampart over the gate ${g.kind}`);
}

/* the bridge of the Nicholas gate: from the yard of the outwork over the deck into the passage no wheel finds a hole (the
   deck ended 2.6 m before the yard, and a car went through the gap into the moat), and a car drives over it both ways */
{
  const g = FS.gates.find(q => q.deck), [[u0, v0], [u1, v1]] = g.deck, L = Math.hypot(u1 - u0, v1 - v0), a = (u1 - u0) / L, b = (v1 - v0) / L, at = (s, d) => lmW(g.f, u0 + a * s - b * d, v0 + b * s + a * d);
  for (let d = -3; d <= 3; d += 0.1) { let y = world.ground(...at(-5, d)); for (let s = -5; s < (Math.abs(d) < 1.6 ? L + 20 : L - 0.1); s += 0.05) { const h = world.ground(...at(s, d), y); assert.ok(Math.abs(h - y) < 0.2, `a step of ${(h - y).toFixed(2)} m on the bridge, ${s.toFixed(2)} m along it, ${d.toFixed(1)} m aside`); y = h; } }
  const env = { ground: world.ground, road: () => 1 }, [A, B] = [at(0, 0), at(L, 0)], tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, deck = world.ground(...at(20, 0));
  for (const kind of ['car_vaz2107', 'car_uaz469']) for (const way of [1, -1]) for (const d of [-1.4, -0.7, 0, 0.7, 1.4]) {
    const [x, z] = at(way > 0 ? -5 : L - 4, d), c = { kind, x, z, y: deck, yaw: Math.atan2(-tx * way, -tz * way), v: 5 };
    for (let t = 0, s = way > 0 ? -5 : L; t < 15 && (way > 0 ? s < L - 4 : s > -4); t += 1 / 30) { driveStep(c, { thr: 0.6, str: 0, hand: false, dsc: true }, 1 / 30, env); s = (c.x - A[0]) * tx + (c.z - A[1]) * tz; assert.ok(Math.abs(c.y - deck) < 0.2, `${kind} is ${(c.y - deck).toFixed(2)} m off the bridge, ${s.toFixed(1)} m along it`); }
  }
}
// no wall of the works is drawn upside down: a piece whose top falls under its foot is parted there
for (const w of fortWallPieces()) assert.ok(Math.min(w.ha - w.la, w.hb - w.lb) > -0.11, `a wall upside down at ${w.ax.toFixed(1)}, ${w.az.toFixed(1)}`);

// the ramps of the arsenals: no house over their steps and terraces but a floor of that height, so that a body there does
// not fly for the server; no place for a bot. The gates of the museum's yard let one through, its tram holds none
for (const r of RAMPS) {
  const over = (u, v, up, what, below = false) => { const [x, z] = lmW(r.f, u, v); assert.ok(!world.buildingAt(x, z) && world.walkable(x, z) === below, `${what} at ${x.toFixed(1)}, ${z.toFixed(1)}`); assert.ok(Math.abs(world.roofOver(x, z) - world.ground(x, z) - up) < 0.6, `${what}: ${world.roofOver(x, z)}`); };
  over((r.foot + r.head) / 2 + 2, (r.v0 + r.v1) / 2, r.up / 2 + 0.3 - 2 / (r.foot - r.head) * r.up, 'the steps of a ramp'); for (const [a, b, c, d] of r.deck.slice(0, 1)) over((a + b) / 2, (c + d) / 2, r.up + 0.3, 'the terrace of a ramp', !!r.gallery);   // under the landing of the gallery one walks
}
// the gallery of the yard: a look passes its arches, not the piers between them
for (const [u, free] of [...GALLERY.arches.map(A => [A[0], true]), [57, false], [62.1, false], [67, false], [72.2, false]]) assert.equal(look(eye(...lmW(GALLERY.f, u, -29)), eye(...lmW(GALLERY.f, u, -20))), free, `a look into the gallery at ${u}`);
// and so does a grenade: thrown at an arch it goes in under the landing, at a pier it comes back; dropped on the landing and on the steps it lies there
const fly = (u, v, up, dv) => { const [x, z] = lmW(GALLERY.f, u, v), n = { p: [x, world.ground(x, z) + up, z], v: [-GALLERY.f[3] * dv, 0, GALLERY.f[2] * dv] }; for (let t = 0; t < 5 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); return [lmL(GALLERY.f, n.p[0], n.p[2])[1], n.p[1] - world.ground(n.p[0], n.p[2])]; };
for (const [u] of GALLERY.arches) { const [v, up] = fly(u, -27, 1.1, 9); assert.ok(v > GALLERY.front && up < 0.4, `a grenade at the arch ${u} ends at ${v.toFixed(1)}, ${up.toFixed(1)} m up`); }
{ const [v] = fly(57, -27, 1.1, 9); assert.ok(v < GALLERY.front, `a grenade flies through a pier to ${v.toFixed(1)}`); }
for (const [u, h] of [[64.5, 5], [58, 4.5], [45, 1.5]]) { const [, up] = fly(u, -21.4, h + 1.5, 0); assert.ok(Math.abs(up - h) < 0.9, `a grenade dropped on the gallery at ${u} lies ${up.toFixed(2)} m over the yard`); }
// the ramps of the artillery arsenal: one walks through the vault under the steps and sees through it, not beside it; a
// grenade thrown into it lies in it, one dropped on the steps over it, on a parapet and on the terrace stays there
for (const r of RAMPS.filter(r => r.vault)) {
  const [m] = r.vault, mid = (r.out + r.inn) / 2, W = (u, v) => lmW(r.f, u, v), up = (u, v) => { const [x, z] = W(u, v), n = { p: [x, world.ground(x, z) + 7.4, z], v: [0, 0, 0] }; for (let t = 0; t < 5 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); return n.p[1] - world.ground(n.p[0], n.p[2]); };
  for (const v of [r.out - 2, r.out + 0.2, mid, r.inn - 0.2, r.inn + 2]) assert.ok(world.walkable(...W(m, v)), `the vault under the ramp at ${m} is shut at ${v}`);
  for (const q of [-1.6, 1.6]) assert.ok(!world.walkable(...W(m + q, mid)), `the foot of the vault at ${m + q} holds a bot`);
  for (const [q, free] of [[0, true], [-3.2, false], [3.2, false]]) assert.equal(look(eye(...W(m + q, r.out - 4)), eye(...W(m + q, r.inn + 4))), free, `a look under the ramp at ${m + q}`);
  const n = { p: [...W(m, r.out - 2)], v: [-r.f[3] * 6, 0, r.f[2] * 6] }; n.p = [n.p[0], world.ground(...n.p) + 1.2, n.p[1]]; for (let t = 0; t < 5 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null);
  const [u, v] = lmL(r.f, n.p[0], n.p[2]); assert.ok(Math.abs(u - m) < 1.5 && v > r.out && n.p[1] - world.ground(n.p[0], n.p[2]) < 0.4, `a grenade thrown into the vault at ${m} ends at ${u.toFixed(1)}, ${v.toFixed(1)}`);
  for (const [a, b, h] of [[m, mid, 2.7], [r.head, r.v0, r.up + r.high], [(r.head + r.far) / 2, mid, r.up]]) { const y = up(a, b); assert.ok(Math.abs(y - h) < 0.6, `a grenade dropped at ${a}, ${b} lies ${y.toFixed(2)} m over the ground`); }
}
assert.ok(!world.walkable(...lmW(RAMPS[0].f, 26, -30)) && world.walkable(...lmW(RAMPS[0].f, 59.5, -33)), 'a bot on the terrace of the café of the art centre');
for (const [v, y] of [[-25, -1.05], [-27.3, -1.18], [0.6, -1.07], [1.7, -1.41]]) { const at = lmW(RAMPS[0].f, 59.5, v); assert.ok(world.walkable(...at) && Math.abs(world.floorAt(...at) - y) < 0.01, `the steps before the doors of the art centre at ${v}: ${world.floorAt(...at).toFixed(2)}`); }
for (const w of yardWays()) for (const d of [-2, 0, 2]) assert.ok(world.walkable(w.x + w.nx * d, w.z + w.nz * d), `a gate of the museum's yard at ${w.x.toFixed(1)}, ${w.z.toFixed(1)} is shut`);
for (const { f } of [TRAM, TRUCK, FIRE, GAZ, TOWER]) assert.ok(!world.walkable(f[0], f[1]), `a place for a bot inside an exhibit at ${f[0]}, ${f[1]}`);

// the siege: every fighter starts with the feet on the ground, at a place with a way to the altar
let clock = 1e6;
const game = createGame({ world, now: () => clock, name: 'fort', itemCount: 4 }), reach = game.siegeReady(), conn = { send() {}, close() {} };
let open = 0, led = 0;
for (let x = SIEGE.cx - SIEGE.r; x < SIEGE.cx + SIEGE.r; x += 9) for (let z = SIEGE.cz - SIEGE.r; z < SIEGE.cz + SIEGE.r; z += 9) if (inFort(x, z, -120) && world.walkable(x, z)) { open++; if (reach(x, z)) led++; }
assert.ok(led > open * 0.65, `a way to the altar from ${led} of ${open} places inside the fortress`);
// …and one from each hall of the arsenals and of the smithy
for (const p of HALLS) for (const r of p.rooms) { const [u0, u1, v0, v1] = r.ax ? [r.b0, r.b1, r.a0, r.a1] : [r.a0, r.a1, r.b0, r.b1]; let n = 0; for (let u = u0 + 1; u < u1 - 0.9; u += 1) for (let v = v0 + 1; v < v1 - 0.9; v += 1) { const [x, z] = lmW(p.f, u, v); if (world.walkable(x, z) && reach(x, z)) n++; } assert.ok(n, `no way out of the hall of ${p.key} at ${((u0 + u1) / 2).toFixed(1)}, ${((v0 + v1) / 2).toFixed(1)}`); }
conn.handle = game.attach(conn); conn.handle.message(JSON.stringify({ t: 'join', name: 'Тест', x: -2700, z: -200, yaw: 0 }));
for (let i = 0; i < 40; i++) game.addBot('normal');
assert.equal(game.siegeStart(), 'ok'); conn.handle.message(JSON.stringify({ t: 'siegeJoin', side: 'd' }));
clock += SIEGE.regMs; game.stepSiege();
assert.equal(game.siege?.phase, 'prep');
const side = { a: 0, d: 0 };
for (const p of game.players.values()) {
  if (!p.bot || !p.siege) continue; side[p.siege]++;
  const over = p.y - p.eye - world.floorAt(p.x, p.z);
  assert.ok(Math.abs(over) < 0.3, `a bot of side ${p.siege} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}: the feet ${over.toFixed(2)} m from the ground`);
  assert.ok(reach(p.x, p.z), `no way to the altar from ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
}
assert.ok(side.a > 10 && side.d > 10, `the sides: ${side.a} and ${side.d}`);
console.log(`fort-test: ${PAGE.length} heights of the page, ${FS.gates.length} gates, ${RAMPS.length} ramps, a way to the altar from ${led} of ${open} places, ${side.a + side.d} fighters on the ground OK`);
game.stop();
