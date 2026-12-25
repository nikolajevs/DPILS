/* The petrol of the cars (server/petrol.mjs, driveStep, server/game.mjs), no browser needed: node tools/petrol-test.mjs
   1. The engine burns it by its work: how long a tank lasts flat out and in the traffic, the idle, the coasting; dry, the
      car only crawls on its starter, both ways, and its brakes work.
   2. A car stands by every pump of every station, on either side of it, within the hose's reach, and not by one in the next lane.
   3. The server: a new car comes partly full, the page's report only lowers it, the pump fills it while it stands and stops
      when it drives off, the driver pays, the next driver and the owner's next car get what is left. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CAR_KINDS, CAR_SPEC, driveStep, toWorld } from '../server/vehicles.mjs';
import { PETROL, fuelStops, nearestStop, pumpAt } from '../server/petrol.mjs';
import { stations } from '../src/landmarks/fuel-plan.mjs';
import { createGame } from '../server/game.mjs';
import { createStash } from '../server/stash.mjs';
import { makePhysics } from '../server/physics.mjs';

let n = 0, bad = 0;
const ok = (what, cond, got = '') => { n++; if (!cond) { bad++; console.log('  FAIL ' + what, got); } };
const env = { ground: () => 0, road: () => 1 }, car = (kind, more) => ({ kind, x: 0, y: 0, z: 0, yaw: 0, v: 0, crew: 1, ...more });

for (const kind of CAR_KINDS) {
  const T = CAR_SPEC[kind].tank; ok(kind + ' has a tank', T >= 15 && T <= 100, T);
  const c = car(kind, { fuel: T }); let t = 0; while (c.fuel > T / 2 && t < 1500) { driveStep(c, { thr: 1 }, 1 / 30, env); t += 1 / 30; }
  ok(kind + ': flat out a tank lasts 4 to 25 minutes', t * 2 > 240 && t * 2 < 1500, t * 2);
  const i = car(kind, { fuel: T }); for (let k = 0; k < 1800; k++) driveStep(i, {}, 1 / 30, env); ok(kind + ': an idling minute takes under a third of a litre', T - i.fuel > 0.05 && T - i.fuel < 0.34, T - i.fuel);
  const d = car(kind, { fuel: 0, v: 15, gear: 2 }); for (let k = 0; k < 3600; k++) driveStep(d, { thr: 1 }, 1 / 30, env); ok(kind + ': dry, it only crawls', d.v > 0.3 && d.v < 1.8, d.v);
  const b = car(kind, { fuel: 0 }); for (let k = 0; k < 200; k++) driveStep(b, { thr: -1 }, 1 / 30, env); ok(kind + ': and backs up', b.v < -0.3 && b.v > -1.8, b.v);
  const s = car(kind, { fuel: 0, v: 15, gear: 2 }); let w = 0; while (s.v > 0.1 && w < 5) { driveStep(s, { thr: -1 }, 1 / 30, env); w += 1 / 30; } ok(kind + ': its brakes hold', w < 3, w);
  const e = car(kind); for (let k = 0; k < 90; k++) driveStep(e, { thr: 1 }, 1 / 30, env); ok(kind + ': a car without a tank given drives on', e.v > 5 && e.fuel === undefined, e.fuel);
}
// every pump from both lanes
for (const st of stations()) for (const i of st.islands) for (const o of i.items) if (o.k === 'pump') for (const side of [1, -1]) for (const kind of CAR_KINDS) {
  const S = CAR_SPEC[kind], off = i.w + 0.45 + S.hw, c = car(kind, { x: o.cx - o.uz * off * side, z: o.cz + o.ux * off * side, yaw: Math.atan2(-o.ux, -o.uz) }), [mx, mz] = toWorld(c, -(S.x0 + S.x1) / 2, 0); c.x = mx; c.z = mz;
  ok(`${st.S.k}: the hose reaches the ${kind} in the lane`, pumpAt(c)); const far = { ...c, x: c.x - o.uz * 1.6 * side, z: c.z + o.ux * 1.6 * side };
  if (st.islands.length === 1 && i.items.filter(q => q.k === 'pump').length === 1) ok(`${st.S.k}: not 1.6 m further off`, !pumpAt(far));
}
ok('17 stations', fuelStops().length === 17 && fuelStops().every(s => s.pumps.length)); ok('the nearest one', nearestStop(150, 300).name === 'Neste');

const conn = () => { const msgs = []; return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t) }; };
const world = { ...makePhysics(() => null, () => 0, null), ground: () => 0, buildingAt: () => null, walkable: () => true }, wait = ms => new Promise(r => setTimeout(r, ms));
{
  const st = stations().find(s => s.S.k === 'mini'), o = st.islands[0].items.find(q => q.k === 'pump'), off = 0.62 + 0.45 + 0.81, X = o.cx - o.uz * off, Z = o.cz + o.ux * off, yaw = Math.atan2(-o.ux, -o.uz);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-petrol-')), stash = createStash({ file: path.join(dir, 's.json') });
  const g = createGame({ world, area: { cx: X, cz: Z }, stash, name: 'petrol' }), seat = c => { c.handle = g.attach(c); return c; }, msg = (c, m) => c.handle.message(JSON.stringify(m));
  const A = seat(conn()), B = seat(conn()); const T = CAR_SPEC.car_vaz2107.tank;
  msg(A, { t: 'join', name: 'Водитель', key: 'k1', car: 'car_vaz2107', x: X - 2, z: Z, yaw: 0 }); msg(B, { t: 'join', name: 'Друг', x: X - 3, z: Z, yaw: 0 });
  const a = A.handle.player, b = B.handle.player; a.acct ||= 'Водитель'; a.car ||= 'car_vaz2107'; for (const p of [a, b]) { p.x = X - 2; p.z = Z; p.y = 1.7; p.alive = true; }
  msg(A, { t: 'park', x: X, y: 0, z: Z, yaw }); const c = g.cars.get(a.id); ok('the car is there', c); ok('a new car comes with 60 % of its tank', c && Math.abs(c.fuel - T * PETROL.start) < 0.01, c?.fuel); ok('and says so', Math.abs(A.last('car').c[16] - c.fuel) < 0.01, A.last('car').c);
  msg(A, { t: 'enter' }); ok('he is at the wheel', c.driver === a.id);
  msg(A, { t: 'gas', l: 20 }); ok('the page reports what it burnt', c.fuel === 20); msg(A, { t: 'gas', l: 39 }); ok('it cannot add any', c.fuel === 20); msg(A, { t: 'gas', l: 'x' }); ok('nor nonsense', c.fuel === 20); msg(B, { t: 'gas', l: 1 }); ok('nor another one', c.fuel === 20);
  const coins = stash.coinsOf(a.acct); await wait(2300);
  const got = c.fuel - 20; ok('the pump fills the car that stands', got > 2.5 && got < 7, got); ok('the page sees it run', A.last('gas')?.l > 20 && !A.last('gas').done, A.last('gas'));
  msg(A, { t: 'gas', l: 5 }); ok('a late report does not empty it while it fills', c.fuel > 20);
  c.v = 3; await wait(150); const end = A.last('gas'), l = c.fuel; ok('it ends when he drives off', end.done && Math.abs(end.l - l) < 0.01, end); await wait(200); ok('and no more comes', c.fuel === l);
  ok('he pays for it', stash.coinsOf(a.acct) === coins - Math.round((l - 20) * PETROL.price) && A.last('coins')?.add < 0, [coins, stash.coinsOf(a.acct), l]);
  c.v = 0; c.x += 30; await wait(1200); ok('no petrol without a pump', c.fuel === l); c.x -= 30;
  stash.setCoins(a.acct, { set: 1 }); c.fuel = T - 6; await wait(3400); ok('it stops at the full tank', c.fuel > T - 0.05 && c.fuel <= T && A.last('gas').done, c.fuel); ok('for his last coin', stash.coinsOf(a.acct) === 0, stash.coinsOf(a.acct));
  msg(A, { t: 'gas', l: 3 }); msg(A, { t: 'exit', x: X - 2, y: 1.7, z: Z }); ok('the next one hears what is left', c.driver === 0 && B.last('car').c[16] === 3, B.last('car').c); await wait(1200); ok('nobody at the wheel, no petrol', c.fuel === 3);
  a.x += 200; a.z += 0; msg(A, { t: 'park', x: a.x + 2, y: 0, z: a.z, yaw: 0 }); ok('brought anew it has a spare, not a full tank', Math.abs(c.fuel - T * PETROL.spare) < 0.01 && Math.abs(c.x - a.x - 2) < 0.1, [c.fuel, c.x]);
  g.stop?.(); g.close?.(); fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`petrol: ${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
