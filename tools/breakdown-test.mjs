/* The breakdowns of the cars and their repair (server/breakdown.mjs, server/repair.mjs, driveStep, server/game.mjs), no
   browser needed: node tools/breakdown-test.mjs
   1. What a knock breaks by its place and its speed: a touch nothing, the nose the radiator and the engine, a corner the
      steering and the tyre, the tail the tank; a landing, a bullet, a blast, the napalm.
   2. What that does to the drive: the speed, the brakes, the pull aside, the petrol; nothing leaves a car unable to move.
   3. The server: a shot tyre, a page that reports a breakdown only for the worse, the car brought anew, the repair in a real
      bay for the driver's coins and none outside of it. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CAR_KINDS, CAR_SPEC, driveStep } from '../server/vehicles.mjs';
import { BRAKES, ENGINE, PARTS, RADIATOR, STEERING, TANK, TYRE, WEAR, blastWear, crashWear, engineDead, fireWear, heatStep, kept, landWear, newWear, packWear, readWear, shotWear, worsen } from '../server/breakdown.mjs';
import { BODY, REPAIR, estimate, nearestService, serviceStops } from '../server/repair.mjs';
import { createGame } from '../server/game.mjs';
import { createStash } from '../server/stash.mjs';
import { makePhysics } from '../server/physics.mjs';

let n = 0, bad = 0;
const ok = (what, cond, got = '') => { n++; if (!cond) { bad++; console.log('  FAIL ' + what, got); } };
const env = { ground: () => 0, road: () => 1 }, car = (kind, more) => ({ kind, x: 0, y: 0, z: 0, yaw: 0, v: 0, crew: 1, ...more });
const drive = (c, inp, s, dt = 1 / 30) => { for (let t = 0; t < s; t += dt) driveStep(c, inp, dt, env); return c; }, wear = (o = {}) => { const w = newWear(); for (const i in o) w[i] = o[i]; return w; };

for (const kind of CAR_KINDS) {
  const S = CAR_SPEC[kind], hit = (d, more) => { const c = car(kind, more); crashWear(c, S, d); return c.wear || newWear(); };
  const nose = k => hit([S.x1, 0, -1, 0, k]), corner = k => hit([S.x1, S.hw * 0.9, -1, 0, k]), tail = k => hit([S.x0, 0, 1, 0, k]);
  ok(`${kind}: a touch at 15 km/h breaks nothing`, nose(4.2).every(v => v === 0)); ok(`${kind}: at 50 nothing to speak of`, nose(14).every(v => Math.abs(v) < 0.05), nose(14)); ok(`${kind}: at 70 the radiator only leaks`, nose(19.4)[RADIATOR] > 0.05 && nose(19.4)[RADIATOR] < 0.2 && nose(19.4)[ENGINE] < 0.1, nose(19.4));
  ok(`${kind}: at 90 it drives on, at 130 the radiator is nearly gone`, nose(25)[RADIATOR] < 0.4 && nose(25)[ENGINE] < 0.2 && nose(36)[RADIATOR] > 0.6 && nose(36)[ENGINE] > 0.2 && nose(36)[ENGINE] < 0.5, [nose(25), nose(36)]); ok(`${kind}: the harder, the worse`, nose(20)[RADIATOR] > nose(15)[RADIATOR] && nose(25)[ENGINE] > nose(20)[ENGINE]);
  const c = corner(41); ok(`${kind}: the left corner bends the steering to the left and tears the left tyre`, c[STEERING] > 0.2 && c[TYRE] === 1 && c[TYRE + 1] === 0, c); const r = hit([S.x1, -S.hw * 0.9, -1, 0, 30]); ok(`${kind}: the right one to the right, a softer one leaves the tyre`, r[STEERING] < -0.2 && r[TYRE] === 0 && r[TYRE + 1] === 0, r);
  ok(`${kind}: a wall beside the wheel at 50 tears nothing`, !hit([-S.wb / 2, -S.hw, 0, 1, 14])[TYRE + 3]); const w3 = hit([-S.wb / 2, -S.hw, 0, 1, 24]); ok(`${kind}: a kerb into the rear right wheel takes its air only`, w3[TYRE + 3] === 1 && w3.slice(TYRE, TYRE + 3).every(v => !v) && !w3[ENGINE], w3);
  const t = tail(32); ok(`${kind}: the tail opens the tank and nothing in front`, t[TANK] > 0.2 && !t[RADIATOR] && !t[ENGINE] && !t[STEERING], t);
  // the drive: every part gone alone, then all of them
  const whole = drive(car(kind), { thr: 1 }, 14).v, tired = drive(car(kind, { wear: wear({ [ENGINE]: 0.8 }) }), { thr: 1 }, 14).v, flats = drive(car(kind, { wear: wear({ 5: 1, 6: 1, 7: 1, 8: 1 }) }), { thr: 1 }, 14).v, dead = drive(car(kind, { wear: wear({ [ENGINE]: 1 }) }), { thr: 1 }, 14).v;
  ok(`${kind}: a worn engine is slower`, tired < whole * 0.85 && tired > 5, [whole, tired]); ok(`${kind}: so are flat tyres`, flats < whole * 0.85 && flats > 5, [whole, flats]); ok(`${kind}: with a dead engine it crawls on the starter`, dead > 0.3 && dead < 2, dead);
  const wreck = wear(); wreck.fill(1); const w = drive(car(kind, { wear: wreck, fuel: 0 }), { thr: 1 }, 14); ok(`${kind}: a wreck still crawls`, w.v > 0.2, w.v); const b = drive(car(kind, { wear: [...wreck] }), { thr: -1 }, 14); ok(`${kind}: and backs up`, b.v < -0.2, b.v);
  const stop = more => { const q = car(kind, { v: 20, gear: 3, ...more }); let s = 0; while (q.v > 0.2 && s < 12) { driveStep(q, { thr: -1 }, 1 / 30, env); s += 1 / 30; } return s; }, good = stop({}), poor = stop({ wear: wear({ [BRAKES]: 1 }) }); ok(`${kind}: worn brakes stop it later, but do`, poor > good * 1.25 && poor < 9, [good, poor]);
  const bent = drive(car(kind, { v: 14, gear: 3, wear: wear({ [STEERING]: 0.6 }) }), { thr: 0.4 }, 3), straight = drive(car(kind, { v: 14, gear: 3 }), { thr: 0.4 }, 3); ok(`${kind}: bent steering pulls to its side`, bent.yaw > 0.03 && Math.abs(straight.yaw) < 1e-3, [bent.yaw, straight.yaw]);
  const leak = drive(car(kind, { fuel: 20, wear: wear({ [TANK]: 1 }) }), {}, 30), tight = drive(car(kind, { fuel: 20 }), {}, 30); ok(`${kind}: the petrol runs out of a torn tank`, tight.fuel - leak.fuel > 2 && leak.fuel > 5, [tight.fuel, leak.fuel]);
  // the heat
  const heat = (R, load) => { const q = car(kind, { wear: wear({ [RADIATOR]: R }) }); let s = 0; while (!(q.heat >= 1) && s < 600) { heatStep(q, load, 0.1); s += 0.1; } return s; }; ok(`${kind}: with no coolant it boils in two to four minutes of traffic, not in one flat out`, heat(1, 0.4) > 120 && heat(1, 0.4) < 240 && heat(1, 1) > 60, [heat(1, 0.4), heat(1, 1)]); ok(`${kind}: a small leak never boils a quiet drive`, heat(0.3, 0.3) >= 600);
  const q = car(kind, { heat: 1, wear: wear({ [RADIATOR]: 1 }) }); let s = 0; while (!engineDead(q) && s < 300) { heatStep(q, 0.7, 0.1); s += 0.1; } ok(`${kind}: a boiling engine lives for two minutes or so`, s > 90 && s < 150, s);
  // the bullets
  const shot = (p, k, ty = -1, dmg = 25) => { const o = car(kind); for (let i = 0; i < k; i++) shotWear(o, S, p, ty, dmg); return o; }; ok(`${kind}: one bullet does not flatten a tyre, four do, a sniper's alone does`, shot(null, 1, 2).wear[TYRE + 2] < 0.5 && shot(null, 4, 2).wear[TYRE + 2] === 1 && shot(null, 1, 2, 79).wear[TYRE + 2] === 1); const g = shot([S.x1, 0.6, 0], 5).wear; ok(`${kind}: five in the grille are a leak`, g[RADIATOR] > 0.15 && g[RADIATOR] < 0.4 && g[ENGINE] < 0.1, g); const mag = shot([S.x1, 0.6, 0], 30).wear; ok(`${kind}: a whole magazine empties it, the engine still pulls`, mag[RADIATOR] === 1 && mag[ENGINE] < 0.5, mag); ok(`${kind}: twenty in the tail open the tank`, shot([S.x0, 0.6, 0], 20).wear[TANK] > 0.6);
  const m = shot([0, 0.8, S.hw], 5); ok(`${kind}: in the doors they break no part`, !m.wear || m.wear.every(v => !v)); ok(`${kind}: but the body`, m.dmg > 0);
  const x = car(kind), dent = blastWear(x, S, [S.x1 + 0.3, 0.3, 0], 1); ok(`${kind}: a grenade before the nose hurts it there, the car drives on`, x.wear[ENGINE] > 0.2 && x.wear[ENGINE] < 0.5 && x.wear[RADIATOR] > 0.25 && x.wear[RADIATOR] < 0.6 && x.wear[TANK] < 0.15 && dent?.length === 5, x.wear); for (let i = 0; i < 3; i++) blastWear(x, S, [S.x1 + 0.3, 0.3, 0], 1); ok(`${kind}: four of them wreck it`, x.wear[ENGINE] > 0.99 && x.wear[RADIATOR] === 1, x.wear);
  const f = car(kind); for (let i = 0; i < 8; i++) fireWear(f, S, () => 1); ok(`${kind}: through the napalm on its tyres`, f.wear.slice(TYRE).every(v => v < 0.5), f.wear); for (let i = 0; i < 20; i++) fireWear(f, S, () => 1); ok(`${kind}: standing in it burns them`, f.wear.slice(TYRE).every(v => v === 1) && f.wear[ENGINE] > 0.1 && f.wear[ENGINE] < 0.5, f.wear);
}
{ const c = car('car_vaz2107', { roll: 0 }); ok('a jump off a rampart breaks nothing', !landWear(c, 8)); ok('a fall from a bridge does', landWear(c, 15) && c.wear.some(v => v)); const k = car('car_vaz2107'); ok('a kerb bends the steering of its own wheel only', !landWear(k, 7, 1) && landWear(k, 15, 1) && k.wear[STEERING] < 0 && k.wear[TYRE + 1] === 1 && !k.wear[TYRE] && !k.wear[RADIATOR], k.wear);
  const o = car('car_vaz2107'); crashWear(o, CAR_SPEC.car_vaz2107, [0, 0.5, 0, 1, 18, 1.35]); ok('the roof on the ground breaks no part', !o.wear); }
{
  const w = [0.123, 0.5, -0.4, 0, 1, 0, 1, 0, 0]; ok('the wire keeps the percents and the sign', readWear(packWear({ wear: w })).every((v, i) => Math.abs(v - w[i]) < 0.006)); ok('nonsense is refused', !readWear([1, 2]) && !readWear('x') && !readWear(Array(PARTS).fill(NaN)) && readWear(Array(PARTS).fill(900)).every(v => v === 1));
  const c = { wear: [...w] }; ok('a report only adds', !worsen(c, newWear()) && c.wear[ENGINE] === 0.123 && worsen(c, wear({ [ENGINE]: 0.9 })) && c.wear[ENGINE] === 0.9 && c.wear[RADIATOR] === 0.5);
  const k = kept(wear({ [ENGINE]: 1, [STEERING]: -1, 5: 1 })); ok('a car brought anew runs, on new tyres', k[ENGINE] === WEAR.keep && k[STEERING] === -WEAR.keep && k[5] === 0, k);
}

const conn = () => { const msgs = []; return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t) }; };
const world = { ...makePhysics(() => null, () => 0, null), ground: () => 0, buildingAt: () => null, walkable: () => true }, wait = ms => new Promise(r => setTimeout(r, ms));
{
  const s = serviceStops().find(q => q.k === 'renault'), b = s.bays[0], X = b.x, Z = b.z, yaw = Math.atan2(-b.ux, -b.uz); ok('10 services', serviceStops().length === 10); ok('the nearest one', nearestService(X + 20, Z).k === 'renault');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-repair-')), stash = createStash({ file: path.join(dir, 's.json') });
  const g = createGame({ world, area: { cx: X, cz: Z }, stash, name: 'repair' }), seat = c => { c.handle = g.attach(c); return c; }, msg = (c, m) => c.handle.message(JSON.stringify(m));
  const A = seat(conn()), B = seat(conn()); msg(A, { t: 'join', name: 'Водитель', key: 'k1', car: 'car_vaz2107', x: X - 2, z: Z, yaw: 0 }); msg(B, { t: 'join', name: 'Друг', x: X - 3, z: Z, yaw: 0 });
  const a = A.handle.player; a.acct ||= 'Водитель'; a.car ||= 'car_vaz2107'; a.x = X - 2; a.z = Z; a.y = 1.7; a.alive = true; stash.setCoins(a.acct, { set: 500 });
  msg(A, { t: 'park', x: X, y: 0, z: Z, yaw }); const c = g.cars.get(a.id); ok('a new car is whole', c && !c.wear && A.last('car').c[17] === 0, A.last('car')?.c);
  msg(A, { t: 'worn', w: [50, 100, 0, 0, 0, 0, 0, 0, 0] }); ok('nobody at the wheel reports nothing', !c.wear); msg(A, { t: 'enter' });
  msg(A, { t: 'worn', w: [50, 100, 0, 0, 0, 100, 0, 0, 0] }); ok('the driver does', c.wear?.[ENGINE] === 0.5 && c.wear[RADIATOR] === 1); msg(A, { t: 'worn', w: [0, 0, 0, 0, 0, 0, 0, 0, 0] }); ok('and cannot mend it so', c.wear[ENGINE] === 0.5); msg(B, { t: 'worn', w: [100, 0, 0, 0, 0, 0, 0, 0, 0] }); ok('nor can another one break it', c.wear[ENGINE] === 0.5);
  c.dmg = 0.4; c.dents = [[2, 0, -1, 0, 9]]; const plan = estimate(c), coins = stash.coinsOf(a.acct); ok('the price', plan.cost === Math.round(0.5 * REPAIR.price[ENGINE] + REPAIR.price[RADIATOR] + REPAIR.tyrePrice + 0.4 * REPAIR.price[BODY]), plan);
  await wait(REPAIR.wait + 700); ok('it begins with the tyre', c.fix && c.wear[TYRE] < 1 && c.wear[ENGINE] === 0.5, c.wear); ok('all see it', B.last('wear')?.set === 1 && B.last('wear').fix === TYRE, B.last('wear'));
  await wait(plan.s * 1000 + 700); ok('the car is whole', !c.wear && !c.dmg && !c.dents.length && !c.fix, [c.wear, c.dmg, c.dents]); ok('and the page hears it', B.last('wear').done && B.last('wear').whole && B.last('wear').w === 0, B.last('wear'));
  ok('he pays the price', Math.abs(coins - stash.coinsOf(a.acct) - plan.cost) <= 1 && A.last('coins')?.why === 'repair', [coins, stash.coinsOf(a.acct), plan.cost]);
  // half of the work, then away; without a coin; outside
  c.wear = wear({ [ENGINE]: 1 }); await wait(REPAIR.wait + 2600); c.v = 5; await wait(200); const half = c.wear?.[ENGINE]; ok('he drives off in the middle: what is done is done', half > 0.2 && half < 0.8 && !c.fix, half); ok('and paid for', A.last('coins').add < 0 && -A.last('coins').add < REPAIR.price[ENGINE] * 0.8, A.last('coins'));
  c.v = 0; stash.setCoins(a.acct, { set: 3 }); await wait(REPAIR.wait + half * 5000 + 900); ok('for his last coins the car is mended too', !c.wear && stash.coinsOf(a.acct) === 0, [c.wear, stash.coinsOf(a.acct)]);
  c.wear = wear({ [ENGINE]: 1 }); c.x += b.ux * -12; c.z += b.uz * -12; await wait(REPAIR.wait + 600); ok('out in the yard nothing is mended', c.wear[ENGINE] === 1 && !c.fix); msg(A, { t: 'exit', x: X, y: 1.7, z: Z }); c.x = X; c.z = Z; await wait(REPAIR.wait + 600); ok('nor without a driver', c.wear[ENGINE] === 1 && !c.fix);
  a.x += 200; msg(A, { t: 'park', x: a.x + 2, y: 0, z: a.z, yaw: 0 }); const c2 = g.cars.get(a.id); ok('brought anew the car is patched up', c2.wear?.[ENGINE] === WEAR.keep, c2.wear); ok('and all hear it', B.last('car').c[17]?.[ENGINE] === 100 * WEAR.keep, B.last('car').c);
  g.stop?.(); g.close?.(); fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`breakdowns: ${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
