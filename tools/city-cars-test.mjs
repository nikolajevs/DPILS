/* The cars of the city (server/city-cars.mjs), no browser needed: node tools/city-cars-test.mjs
   1. The places (server/city-cars.json): on the ground of the city as it is now, clear of the houses, the water, the walls and each
      other, inside the line of the quarantine and out of the fortress, one near every district of the city.
      A failure here after a change of the streets, the ground or the fences: node tools/city-cars.mjs finds them anew.
   2. The game: they stand there from the start, anybody takes one, it is left where he leaves it, goes back to its place
      when nobody is by, and so do all of them at a new match; a player who leaves takes none along. */
import { loadWorld } from './city-world.mjs';
import { wait } from './clock.mjs';
import { BOT_HUBS, SIEGE } from '../server/combat.mjs';
import { CAR_SPEC, CITY_ID, toWorld, wheelSpots } from '../server/vehicles.mjs';
import { CITY, KINDS, cityPlaces } from '../server/city-cars.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { beyond } from '../src/landmarks/border-plan.mjs';

let n = 0, bad = 0;
const ok = (what, cond, got = '') => { n++; if (!cond) { bad++; console.log('  FAIL ' + what, got); } };
const P = cityPlaces(), W = loadWorld(), at = c => `${c.kind} ${c.x},${c.z}`;

ok('some hundreds of them', P.length > 150 && P.length < 650, P.length);
for (const k of KINDS) ok('there are some of ' + k, P.filter(c => c.kind === k).length > 8, P.filter(c => c.kind === k).length);
ok('the quads are many', P.filter(c => c.kind === 'car_outlander').length > 70);
for (const c of P) {
  const S = CAR_SPEC[c.kind], off = Math.max(...wheelSpots(c).map(([x, z], i) => Math.abs(W.ground(x, z, c.y) - (c.y + (i < 2 ? 0.5 : -0.5) * S.wb * Math.tan(c.pitch) + (i % 2 ? 0.5 : -0.5) * S.track * Math.tan(c.roll)))));
  ok(at(c) + ' stands on the ground', off < 0.5, off.toFixed(2));
  const nose = toWorld(c, S.x1, 0), tail = toWorld(c, S.x0, 0);
  for (const lx of [S.x0, (S.x0 + S.x1) / 2, S.x1]) for (const lz of [-S.hw, S.hw]) { const [x, z] = toWorld(c, lx, lz); ok(at(c) + ' is in no house', !W.buildingAt(x, z)); ok(at(c) + ' is in no water', !W.waterAt(x, z)); }
  ok(at(c) + ' has no wall through it', !W.wallCross(...nose, ...tail)); ok(at(c) + ' is inside the line', beyond(c.x, c.z) < -10);
  ok(at(c) + ' is out of the siege', Math.hypot(c.x - SIEGE.cx, c.z - SIEGE.cz) > SIEGE.domeR);
  for (const o of P) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < (c.kind === 'car_outlander' || o.kind === 'car_outlander' ? 25 : 60)) ok(at(c) + ' stands apart from ' + at(o), false);
}
for (const h of BOT_HUBS) if (Math.hypot(h.cx - SIEGE.cx, h.cz - SIEGE.cz) > SIEGE.domeR) { const d = Math.min(...P.map(c => Math.hypot(c.x - h.cx, c.z - h.cz))); ok(`${h.name}: one is near`, d < 300, Math.round(d)); }

const conn = () => { const msgs = []; return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t) }; };
const world = { ...makePhysics(() => null, () => 0, null), ground: () => 0, buildingAt: () => null, walkable: () => true };
const places = [{ kind: 'car_vaz2107', x: 10, y: 0, z: 0, yaw: 1, pitch: 0, roll: 0 }, { kind: 'car_gaz24', x: 300, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }];
{
  const g = createGame({ world, area: { cx: 0, cz: 0 }, city: places, name: 'city cars' }), msg = (c, m) => c.handle.message(JSON.stringify(m)), seat = c => { c.handle = g.attach(c); return c; };
  const A = seat(conn()), B = seat(conn()); for (const [c, name] of [[A, 'Первый'], [B, 'Второй']]) msg(c, { t: 'join', name, x: 0, z: 0, yaw: 0 });
  const a = A.handle.player, b = B.handle.player, c = g.cars.get(CITY_ID), put = (p, x, z) => { p.x = x; p.z = z; p.y = 1.7; p.alive = true; };
  ok('they stand there from the start', g.cars.size === 2 && c.x === 10 && c.kind === 'car_vaz2107', g.cars.size); ok('the page is told of them', A.last('hello').cars.length === 2 && A.last('hello').cars[0][0] === CITY_ID);
  ok('with some petrol', c.fuel > CAR_SPEC[c.kind].tank * 0.3 && c.fuel < CAR_SPEC[c.kind].tank, c.fuel);
  put(a, 12, 0); put(b, 12, 1); msg(A, { t: 'enter', id: CITY_ID }); ok('anybody takes the wheel', c.driver === a.id && a.drive === c); msg(B, { t: 'enter', id: CITY_ID }); ok('and another rides along', c.riders.includes(b.id));
  for (let i = 1; i <= 60; i++) { await wait(50); msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [10, 0, -i, 1, 0, 0, 0, 0, 0] }); }
  ok('it is driven off', c.z < -50, c.z); msg(B, { t: 'exit', x: c.x + 2, y: 1.7, z: c.z }); msg(A, { t: 'exit', x: c.x + 2, y: 1.7, z: c.z }); ok('and left there', !c.driver && c.z < -50);
  c.dmg = 0.4; c.dents = [[1, 0, -1, 0, 9]]; c.fuel = 1; put(b, 900, 900);
  await wait(CITY.awayMs + 3 * CITY.stepMs); ok('it waits while somebody is by', c.z < -50, c.z);
  put(a, 60, 0); a.z = 40; await wait(3 * CITY.stepMs); ok('it does not come before his eyes', c.z < -50, c.z);
  put(a, 900, 905); A.msgs.length = 0; await wait(3 * CITY.stepMs); const m = A.msgs.filter(q => q.t === 'car').pop();
  ok('it goes home when nobody sees', c.x === 10 && c.z === 0 && c.yaw === 1, [c.x, c.z]); ok('whole and with petrol', !c.dmg && !c.dents.length && c.fuel > 5, c.fuel); ok('and everybody is told', m && m.c[0] === CITY_ID && m.c[4] === 0 && !m.c[9], m);
  put(a, 12, 0); msg(A, { t: 'enter', id: CITY_ID }); A.handle.close(); await wait(200); ok('who leaves the fight takes none along', g.cars.size === 2 && !c.driver, c.driver);
  const o = g.cars.get(CITY_ID + 1); ok('one nobody touched stays', o.x === 300 && o.z === 0);
  g.stop();
}
{
  let g = createGame({ world, arena: { name: 'арена', cx: 0, cz: 0, r: 200, bases: [[[0, 0]], [[50, 0]]] }, city: places, name: 'arena' }); ok('none in an arena', g.cars.size === 0, g.cars.size); g.stop();
  const len = 7200000; let clock = 3 * len + 1000; g = createGame({ world, area: { cx: 0, cz: 0 }, city: places, match: { len, graceMs: 0 }, now: () => clock, name: 'match' });
  const c = g.cars.get(CITY_ID); ok('a match has them', !!c); c.x = 50; c.dmg = 1; g.stepMatch(); ok('it stays where it was left', c.x === 50);
  clock = 4 * len + 1000; g.stepMatch(); ok('at a new match it is home again, whole', c.x === 10 && !c.dmg, [c.x, c.dmg]); g.stop();
}
console.log(`city cars: ${n - bad} of ${n} checks passed, ${P.length} cars: ` + KINDS.map(k => P.filter(c => c.kind === k).length + ' ' + k.slice(4)).join(', '));
if (bad) process.exitCode = 1;
