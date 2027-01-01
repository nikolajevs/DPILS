/* The TV tower (src/landmarks/tv-tower-plan.mjs): every ladder begins on the ground or on a deck and ends on the next one, the body is set down
   on a floor and finds the next ladder, no way up cuts through a leg, a railing or the mast; the decks of the server stop a bullet and hold a body,
   the openings over the ladders are open; the anticheat lets an honest climber to the top, over the decks and down in a free fall.
   Run: node tools/tv-tower-test.mjs */
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { createGame } from '../server/game.mjs';
import { pip } from '../src/buildings/warehouses.mjs';
import { lmW } from '../src/landmarks/frame.mjs';
import { DECK, HATCH, LADDERS, PLATE, TOPR, TV_F, decks, halfWidth, legR, tvWorld, uv } from '../src/landmarks/tv-tower-plan.mjs';

const world = loadWorld(), at = (r, t) => lmW(TV_F, ...uv(r, t)), base = world.ground(...at(0, 0)), T = tvWorld(base), BODY = 0.45, STAND = 0.6;
const inRing = (r, t, ring) => pip(...at(r, t), ring), floorAt = (r, t, y) => Math.max(-Infinity, ...T.floors.filter(f => f.y <= base + y + 0.4 && inRing(r, t, f.ring)).map(f => f.y - base));
// how near the walls that stand at the height y come to the point
const gap = (x, z, y) => Math.min(...T.walls.filter(w => base + y < w[5] - 0.05 && base + y + 1.9 > w[6]).map(([ax, az, bx, bz, half]) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, k = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(x - ax - dx * k, z - az - dz * k) - half; }));
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

// the ladders one over another
assert.equal(LADDERS[0].g, 0); assert.equal(LADDERS.at(-1).y, DECK.top);
const body = L => [L.r + L.n[0] * STAND, L.t + L.n[1] * STAND], down = L => [L.r - L.n[0] * (L.over ?? 0.75), L.t - L.n[1] * (L.over ?? 0.75)];
LADDERS.forEach((L, k) => {
  const up = LADDERS[k + 1]; if (up) assert.equal(up.g, L.y, `ladder ${k + 2} stands on the deck ladder ${k + 1} leads to`);
  const [r, t] = body(L), [dr, dt] = down(L), g = T.ladders[k];
  assert.ok(floorAt(r, t, L.y) < L.y - 1, `the deck at ${L.y} m is open over the ladder`);
  near(floorAt(dr, dt, L.y), L.y); assert.ok(gap(...at(dr, dt), L.y) > BODY - 0.06, `the body set down at ${L.y} m stands in a wall: ${gap(...at(dr, dt), L.y).toFixed(2)}`);
  if (L.g) { near(floorAt(r, t, L.g), L.g); assert.ok(gap(...at(r, t), L.g) > BODY - 0.06, `no room before the ladder at ${L.g} m: ${gap(...at(r, t), L.g).toFixed(2)}`); }
  near(g.wt - g.g, L.y - L.g); near(Math.hypot(g.nx, g.nz), 1);
  if (L.n[0]) for (let y = L.g; y < Math.min(L.y, 146); y += 0.5) assert.ok(halfWidth(y) * Math.SQRT2 - legR(y) - r > 0.28, `the leg is ${(halfWidth(y) * Math.SQRT2 - legR(y) - r).toFixed(2)} m from the climber at ${y} m`);
  if (up && L.n[0] === up.n[0]) {   // one key takes the body on: the next ladder straight ahead, a floor all the way
    const d = dr - up.r; assert.ok(d > 0.02 && d < 1.5, `ladder ${k + 2} is ${d.toFixed(2)} m before the body`); for (let q = dr; q > up.r + STAND; q -= 0.1) near(floorAt(q, 0, L.y), L.y);
  }
});
// the platform on the top: room to stand on most of it
{ let free = 0, all = 0; for (let r = -TOPR; r <= TOPR; r += 0.1) for (let t = -TOPR; t <= TOPR; t += 0.1) { if (floorAt(r, t, DECK.top) !== DECK.top) continue; all++; if (gap(...at(r, t), DECK.top) >= BODY) free++; } assert.ok(free / 100 > 4, `${(free / 100).toFixed(1)} m² of the platform are free of ${(all / 100).toFixed(1)}`); }

// the server: a bullet, a grenade, a body
for (const d of decks()) {
  const P = d.floor.reduce((a, b) => a.length && b ? a : b, d.floor[0]), c = P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0]), [x, z] = lmW(TV_F, ...c), y = base + d.y;
  near(world.freePath([x, y + 1.5, z], [0, -1, 0], 3), 1.5, 0.05); near(world.freePath([x, y - 1.5, z], [0, 1, 0], 3), 1.5 - PLATE, 0.05);
  near(world.floorAt(x, z, y), y); near(world.floorAt(x, z, y + 1), y); assert.ok(world.floorAt(x, z, base + 0.2) < base + 1, 'the ground under the decks');
}
for (const L of LADDERS) { const [x, z] = at(...body(L)), y = base + L.y; assert.equal(world.freePath([x, y + 0.5, z], [0, -1, 0], 1.5), 1.5, `a bullet through the hatch at ${L.y} m`); }
assert.ok(world.walkable(...at(11, 2)) && !world.walkable(...at(13.7, 0)), 'the way to the ladder is free, the foot of the leg is not');
assert.ok(HATCH.out > STAND + 0.36);

// an honest climber and the anticheat
let now = 1e6; const game = createGame({ world, area: { cx: at(0, 0)[0], cz: at(0, 0)[1] }, dac: true, now: () => now });
try {
  const h = game.attach({ send() {}, close() {} }); let seq = 0, pos = [...at(11.2, 2), base];
  const send = m => h.message(JSON.stringify({ seq: ++seq, ...m })), state = (x, z, feet) => { now += 50; pos = [x, z, feet]; send({ t: 'state', x, y: feet + 1.7, z, yaw: 0, pitch: 0 }); };
  const go = (x, z, feet, v) => { const [x0, z0, f0] = pos, n = Math.max(1, Math.ceil(Math.hypot(x - x0, z - z0, feet - f0) / v / 0.05)); for (let i = 1; i <= n; i++) state(x0 + (x - x0) * i / n, z0 + (z - z0) * i / n, f0 + (feet - f0) * i / n); };
  send({ t: 'join', dac: 1, name: 'climber', x: pos[0], z: pos[1], yaw: 0 }); const p = h.player, ok = what => { assert.deepEqual(p.dac.events.map(e => e.reason), [], what); near(p.y, pos[2] + 1.7, 0.02); };
  state(...pos);
  for (const L of LADDERS) {
    go(...at(...body(L)), base + L.g, 6); go(...at(...body(L)), base + L.y - 1.25, 3.4); go(...at(...down(L)), base + L.y, 2.5); ok(`up to ${L.y} m`);
    if (L.y === DECK.big) { go(...at(-3.3, 1), base + L.y, 6); for (let i = 0; i < 200; i++) state(...pos); ok('ten seconds at the railing of the big deck'); go(...at(...down(L)), base + L.y, 6); }
    if (L.y === DECK.red) { go(...at(-1.5, 1.5), base + L.y, 6); go(...at(0, 1.5), base + L.y, 6); }
  }
  for (let i = 0; i < 200; i++) state(...pos); ok('ten seconds on the top');
  // over the railing: a free fall of 202 m (src/game/player.js: 21 m/s², not faster than 65 m/s), told as the page tells it
  const [x, z] = at(-22, 0), g = world.floorAt(x, z), top = pos[2]; go(...at(-2.6, 0), top, 6); let v = 0, f = top, r = -2.6;
  while (f > g) { v = Math.min(65, v + 21 * 0.05); f = Math.max(g, f - v * 0.05); r = Math.max(-22, r - 0.3); state(...at(r, 0), f); }
  assert.ok(p.alive); send({ t: 'fall', h: +(top - g).toFixed(2) }); assert.ok(!p.alive, 'nobody lives through a fall from the top'); for (let i = 0; i < 40; i++) now += 50;
  assert.deepEqual(p.dac.events.map(e => e.reason), [], 'the fall');
} finally { game.stop(); }
console.log(`the TV tower: ${LADDERS.length} ladders to ${DECK.top} m, ${T.plates.length} plates, ${T.walls.length} walls, the climb and the fall pass the anticheat`);
