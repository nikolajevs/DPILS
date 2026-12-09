/* The cars of the players, no browser needed: node tools/car-test.mjs (npm test runs it).
   1. The shapes (server/vehicles.mjs): the driver sits on the left; the metal below the beltline stops a ray, the
      glass above it does not; a walker is pushed out of the body along its shallowest side.
   2. The drive (driveStep) on a flat test ground: the gas, the top speed, the steering, the brake, the reverse, the
      field that slows a sedan and not the UAZ, a wall that stops the car, a kerb climbed, a step too tall for a sedan
      that the UAZ climbs, the flight off a ledge.
   3. The server (server/game.mjs): the training's car named by the page, parked beside the player and only there, the
      driver in at the door and not from afar, the car reported by the driver's state and put back when too fast, the
      run-over (the damage, the throw, the pause, the kill in the feed), the bullet stopped by the door and not by the
      window, the driver out, the car released by his death and gone with him. */
import { CAR_SPEC, driveStep, bodyRay, pushOut, seatOf, inBody, exitSpots } from '../server/vehicles.mjs';
import { W_CAR } from '../server/combat.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const f2 = v => +v.toFixed(2);

/* ---------- 1. the shapes ---------- */
console.log('the shapes:');
{
  const c = { kind: 'car_vaz2107', x: 10, y: 0, z: 0, yaw: 0 };   // the nose to −z, the right side to +x
  const [sx, sy, sz] = seatOf(c);
  ok(sx < 10 && Math.abs(sy - 1.1) < 0.01 && sz > 0, 'the driver sits on the left (−x for a car facing −z), at his eye height', [sx, sy, sz].map(f2).join());
  const t = bodyRay(c, [0, 0.6, 0], [1, 0, 0]);
  ok(Math.abs(t - (10 - CAR_SPEC.car_vaz2107.hw)) < 0.01, 'a ray at the door height meets the metal of the side', f2(t));
  ok(bodyRay(c, [0, 1.2, 0], [1, 0, 0]) === Infinity, 'a ray above the beltline goes through the glass');
  ok(bodyRay(c, [0, 0.6, 5], [1, 0, 0]) === Infinity, 'a ray past the bumper misses');
  ok(bodyRay(c, [0, 0.6, 0], [1, 0, 0], 5) === Infinity, 'a ray shorter than the way to the car misses');
  const o = pushOut(c, 10.5, -0.2, 0.45);
  ok(o && o[0] > 10 + CAR_SPEC.car_vaz2107.hw + 0.44, 'a walker in the body goes out of its near side', o && o.map(f2).join());
  ok(pushOut(c, 13, 0, 0.45) === null && !inBody(c, 13, 0.5, 0), 'a walker beside it is left alone');
  ok(inBody(c, 10, 0.5, -1.5) && !inBody(c, 10, 2, -1.5), 'the body is as tall as the car');
  ok(exitSpots(c)[0][0] < 10 - CAR_SPEC.car_vaz2107.hw, 'the driver steps out on his own side');
}

/* ---------- 2. the drive ---------- */
console.log('the drive:');
const run = (c, inp, secs, env) => {
  for (let frame = 0; frame < Math.round(secs * 60); frame++) driveStep(c, inp, 1 / 60, env);
  return c;
};
const car = (kind = 'car_vaz2107') => ({ kind, x: 0, y: 0, z: 0, yaw: 0, v: 0 });
const flat = { ground: () => 0 };
{
  const S = CAR_SPEC.car_vaz2107;
  let c = run(car(), { thr: 1 }, 3, flat);
  ok(c.v > 13 && c.v < S.maxV && c.z < -18 && Math.abs(c.x) < 0.01, 'the gas: 3 s from standing past 47 km/h, along the nose', f2(c.v) + ' m/s at z ' + f2(c.z));
  run(c, { thr: 1 }, 20, flat);
  ok(c.v <= S.maxV && c.v > S.maxV * 0.9, 'the top speed is the car\'s own', f2(c.v));
  const v0 = c.v, z0 = c.z; let secs = 0; while (c.v > 0 && secs < 10) { driveStep(c, { thr: -1 }, 1 / 60, flat); secs += 1 / 60; }
  ok(secs < 4.5 && z0 - c.z < 85, 'the brake stops it from the top speed in under 4.5 s', f2(secs) + ' s, ' + f2(z0 - c.z) + ' m from ' + f2(v0));
  run(c, { thr: -1 }, 6, flat);
  ok(c.v < -4 && c.v >= -S.rev, 'then the same key backs it up, slower', f2(c.v));
  c = run(car(), { thr: 0.6, str: 1 }, 2, flat);
  ok(c.yaw > 0.5, 'the steering to the left turns it left', f2(c.yaw));
  c = run(car(), { thr: 1 }, 2, flat); run(c, { thr: 0, hand: true }, 4, flat);
  ok(c.v === 0, 'the handbrake stops it');
  const field = { ground: () => 0, road: () => false };
  const sedan = run(car(), { thr: 1 }, 15, field), uaz = run(car('car_uaz469'), { thr: 1 }, 15, field);
  ok(sedan.v > 12 && sedan.v < 24 && uaz.v > sedan.v + 5, 'off the asphalt the sedan is slowed, the UAZ much less', f2(sedan.v) + ' / ' + f2(uaz.v));
  // a wall across the road at z = −30
  const wall = { ground: () => 0, collide: k => { const front = k.z - CAR_SPEC[k.kind].x1; if (front >= -30) return null; const d = -30 - front; k.z += d; return [0, d]; } };
  c = car(); let knock = 0; for (let t = 0; t < 5; t += 1 / 60) knock = Math.max(knock, driveStep(c, { thr: 1 }, 1 / 60, wall));
  ok(Math.abs(c.v) < 1 && c.z - S.x1 >= -30.01 && knock > 5, 'a wall stops it, with a knock', f2(c.v) + ' at ' + f2(c.z) + ', knock ' + f2(knock));
  c = run(car(), { thr: 0.5 }, 4, { ground: (x, z) => (z < -10 ? 0.15 : 0) });
  ok(c.z < -14 && Math.abs(c.y - 0.15) < 0.01, 'a kerb is climbed', f2(c.z) + ' / ' + f2(c.y));
  const step = { ground: (x, z) => (z < -10 ? 0.4 : 0) };
  const low = run(car(), { thr: 0.5 }, 4, step), high = run(car('car_uaz469'), { thr: 0.5 }, 4, step);
  ok(low.z > -10 - S.wb / 2 && high.z < -14 && Math.abs(high.y - 0.4) < 0.01, 'a 40 cm step stops the sedan, the UAZ climbs it', f2(low.z) + ' / ' + f2(high.z));
  c = car(); let flew = false; for (let t = 0; t < 4; t += 1 / 60) { driveStep(c, { thr: 1 }, 1 / 60, { ground: (x, z) => (z < -15 ? -3 : 0) }); if (c.air) flew = true; }
  ok(flew && !c.air && Math.abs(c.y + 3) < 0.01, 'off a 3 m ledge it flies and lands', f2(c.y));
  c = run(car(), { thr: 1 }, 6, { ground: (x, z) => Math.max(0, -z - 5) * 0.25 });
  ok(c.pitch > 0.15 && c.y > 3, 'up a slope the nose rises with it', f2(c.pitch) + ' at ' + f2(c.y));
  // It is legal to park with one wheel already on a raised verge. The first update must distinguish
  // its existing height from a new obstacle ahead. Here the raised rear tyre can roll down and leave.
  const verge = { ground: (x, z) => x > 0 && z > 0 ? 0.42 : 0 };
  const parked = Object.assign(car('car_e60'), { y: 0.42 / 4 });
  run(parked, { thr: 1 }, 2, verge);
  ok(parked.z < -4 && parked.v > 4 && Math.abs(parked.y) < 0.01,
    'the BMW can pull away with one rear wheel already up on the verge', f2(parked.z) + ' m, ' + f2(parked.v) + ' m/s');

  const sideslip = k => Math.abs(Math.atan2(k.vl, Math.abs(k.v)));
  for (const kind of Object.keys(CAR_SPEC)) {
    // At a junction the driver sets off with the steering at full lock and then centres it, still on the gas.
    const k = run(car(kind), { thr: 1, str: 1 }, 2, flat);
    const turn = k.yaw, vTurn = k.v, xTurn = k.x, zTurn = k.z;
    ok(turn > 0.15 && turn < Math.PI && xTurn < -0.5 && zTurn < -1,
      kind + ' pulls forward into the requested turn', f2(turn) + ' rad, at ' + [xTurn, zTurn].map(f2).join());
    run(k, { thr: 1 }, 2, flat);
    const distance = Math.hypot(k.x - xTurn, k.z - zTurn);
    ok(k.v > 10 && k.v > vTurn + 2 && distance > 12 && Math.abs(k.yaw - turn) < 0.6 && sideslip(k) < 0.09 && k.slip < 0.15,
      kind + ' grips and accelerates out of the junction with the wheel centred',
      f2(k.v) + ' m/s over ' + f2(distance) + ' m, further yaw ' + f2(k.yaw - turn) + ', sideslip ' + f2(sideslip(k)) + ', slip ' + f2(k.slip));
  }

  // At the same entry speed and steering, the handbrake should break rear grip and cost speed.
  // Once released, straightening the wheel under power should let the car drive away.
  const rolling = () => Object.assign(car('car_e60'), { v: 14, gear: 1 });
  const bend = run(rolling(), { str: 1 }, 0.6, flat);
  const slide = run(rolling(), { str: 1, hand: true }, 0.6, flat);
  const lockedSlip = sideslip(slide), slideSpeed = Math.hypot(slide.v, slide.vl);
  ok(bend.yaw > 0.1 && sideslip(bend) < 0.2 && lockedSlip > sideslip(bend) + 0.12 && slideSpeed < Math.hypot(bend.v, bend.vl) - 0.5,
    'the handbrake swings the tail wider and sheds speed through the same bend',
    'sideslip coasting ' + f2(sideslip(bend)) + ' rad, handbrake ' + f2(lockedSlip) + ' rad');
  const flick = run(Object.assign(car('car_e60'), { v: 16, gear: 1 }), { str: 1, hand: true }, 0.55, flat);
  const held = run({ ...flick }, { thr: 1, str: 1 }, 2, flat);
  const eased = run({ ...flick }, { thr: 0.25, str: 1 }, 2, flat);
  ok(sideslip(held) > 0.4 && sideslip(held) < CAR_SPEC.car_e60.beta + 0.1 && held.v > 6 && sideslip(eased) + 0.1 < sideslip(held),
    'after a deliberate flick the driver can hold the slide and narrow it with part throttle',
    'full / part throttle ' + [held, eased].map(k => f2(sideslip(k))).join(' / ') + ' rad');
  run(slide, { thr: 1 }, 3, flat);
  ok(sideslip(slide) < 0.09 && slide.slip < 0.15 && slide.v > slideSpeed + 2,
    'releasing the handbrake and unwinding the wheel restores rear grip under power',
    f2(slide.v) + ' m/s, sideslip ' + f2(sideslip(slide)) + ' rad, slip ' + f2(slide.slip));

  const reversing = run(car('car_gaz24'), { thr: -1, str: 0.5 }, 1.5, flat);
  ok(reversing.gear < 0 && reversing.z > 2 && reversing.yaw < -0.1,
    'the rear moves back and the nose swings right when reversing with left lock', f2(reversing.z) + ' m, ' + f2(reversing.yaw) + ' rad');
  run(reversing, { thr: 1 }, 4, flat);
  ok(reversing.gear >= 0 && reversing.v > 5 && sideslip(reversing) < 0.09,
    'the accelerator brakes a reversing car and then drives it forward', f2(reversing.v) + ' m/s');

  const launch = road => run(car('car_e60'), { thr: 1 }, 2, { ...flat, road }).v;
  const dry = launch(() => true), loose = launch(() => false), half = launch(x => x > 0);
  ok(half > loose + 1 && half < dry - 1, 'two tyres on a soft verge give traction between grass and asphalt',
    [loose, half, dry].map(f2).join(' / ') + ' m/s');
}

/* ---------- 3. the server ---------- */
console.log('the server:');
function flatWorld() { const buildingAt = () => null, ground = () => 0; return { ...makePhysics(buildingAt, ground, null), ground, buildingAt, walkable: () => true }; }
function conn() { const msgs = []; return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t), all: t => msgs.filter(m => m.t === t) }; }
const msg = (c, m) => c.handle.message(JSON.stringify(m));
const seat = (g, c) => { c.handle = g.attach(c); return c; };
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'cars' });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Водитель', car: 'car_vaz2107', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Пешеход', car: 'car_tank', x: 14, z: -20, yaw: 0 });
  msg(C, { t: 'join', name: 'Стрелок', x: 3, z: -20.8, yaw: 0 });
  const a = A.handle.player, b = B.handle.player, cc = C.handle.player;
  ok(a.car === 'car_vaz2107' && A.last('hello').car === 'car_vaz2107' && !b.car, 'a game without a stash takes the car the page names, and only a known one', a.car + ' / ' + b.car);
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(B, { t: 'state', x: 14, y: 1.7, z: -20, yaw: 0, pitch: 0 }); msg(C, { t: 'state', x: 3, y: 1.7, z: -20.8, yaw: 0, pitch: 0 });
  msg(A, { t: 'park', x: 45, y: 0, z: 0, yaw: 0 });
  ok(!g.cars.size, 'a car is not parked 45 m from its owner');
  msg(A, { t: 'park', x: 14, y: 0, z: 0, yaw: 0, pitch: 0.08, roll: -0.035 });
  const car0 = g.cars.get(a.id), cm = B.last('car');
  ok(car0 && car0.x === 14 && cm && cm.c[0] === a.id && cm.c[1] === 'car_vaz2107' && cm.c[8] === 0, 'parked beside him, and everybody is told', JSON.stringify(cm));
  ok(cm.c[6] === 0.08 && cm.c[7] === -0.035, 'observers get the pitch and roll of the parking place before anyone gets in');
  msg(A, { t: 'park', x: 0, y: 0, z: 10, yaw: 0 });
  ok(car0.x === 14, 'a car that stands near is not moved again');
  msg(B, { t: 'enter' });
  ok(!b.drive && !car0.driver, 'only the owner drives his car');
  msg(A, { t: 'enter' });
  ok(!a.drive, 'not from 14 m away');
  for (let x = 4; x <= 12; x += 4) { clock += 500; msg(A, { t: 'state', x, y: 1.7, z: 0, yaw: 0, pitch: 0 }); }
  msg(A, { t: 'enter' });
  const [sx, , sz] = seatOf(car0);
  ok(a.drive === car0 && car0.driver === a.id && A.last('car').c[8] === a.id && Math.abs(a.x - sx) < 0.01 && Math.abs(a.z - sz) < 0.01, 'in at the door: the driver sits in the car', JSON.stringify(A.last('car')));
  clock += 500; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -10, 0, 0, 0, 20, 0] });
  ok(car0.z === -10 && Math.abs(a.z - seatOf(car0)[2]) < 0.01, 'the driver\'s state moves the car, and him with it, whatever his own x and z say', f2(car0.z) + ' / ' + f2(a.z));
  const snap = () => new Promise(r => setTimeout(r, 1000 / 15 + 20));
  clock += 500; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -60, 0, 0, 0, 30, 0] });
  const cor = A.last('correct');
  ok(car0.z === -10 && cor && cor.c && cor.c[4] === -10, 'faster than the car goes: put back, the car with him', JSON.stringify(cor));
  // the run-over: B stands in the way
  clock += 3000; msg(B, { t: 'state', x: 14, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -15, 0, 0, 0, 2, 0] });
  ok(b.hp === 100, 'a car at walking pace does not hurt');
  clock += 300; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -19, 0, 0, 0, 15, 0] });
  const dmg = (15 - 3) * 7, push = B.last('push');
  ok(b.hp === 100 - dmg && A.last('hit') && A.last('hit').id === b.id && push && push.vz < -5 && push.vy > 0, 'at 54 km/h it hits for ' + dmg + ' and throws the body ahead and up', b.hp + ' ' + JSON.stringify(push));
  clock += 300; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -20, 0, 0, 0, 15, 0] });
  ok(b.hp === 100 - dmg, 'the same body is not hit again at once');
  clock += 1000; msg(B, { t: 'state', x: 14, y: 1.7, z: -22, yaw: 0, pitch: 0 }); msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -21, 0, 0, 0, 15, 0] });
  const k = C.last('kill');
  ok(!b.alive && k && k.w === W_CAR && k.killer === a.id, 'the second blow kills: the feed names the car', JSON.stringify(k));
  // the bullets: C at the driver's side, 10 m off
  for (let i = 0; i < 6; i++) { clock += 300; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -21, 0, 0, 0, 0, 0] }); msg(C, { t: 'state', x: 3, y: 1.7, z: -20.8, yaw: 0, pitch: 0 }); }
  const [dx, dy, dz] = seatOf(car0), aim = (ty) => { const v = [dx - 3, ty - 1.7, dz + 20.8], l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l, +l.toFixed(2), a.id]; };
  const shoot = ty => { const n = C.all('hit').length; msg(C, { t: 'shoot', w: 0, rays: [aim(ty)] }); clock += 120; g.stepBullets(); return C.all('hit').length > n; };
  ok(!shoot(dy - 0.45) && a.hp === 100, 'the door stops a bullet at the driver\'s chest', String(a.hp));
  ok(shoot(dy - 0.05) && a.hp < 100, 'the side window lets one through to his head', String(a.hp));
  // out, and the car stays
  msg(A, { t: 'exit', x: 12.5, y: 1.7, z: -20.8 });
  ok(!a.drive && !car0.driver && a.x === 12.5 && A.last('car').c[8] === 0 && g.cars.size === 1, 'out at his door: the car stands where it stopped', JSON.stringify(A.last('car')));
  // in again, and killed at the wheel: the car is let go
  clock += 500; msg(A, { t: 'state', x: 12.5, y: 1.7, z: -20.8, yaw: 0, pitch: 0 }); msg(A, { t: 'enter' });
  for (let i = 0; i < 6; i++) { clock += 300; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -21, 0, 0, 0, 0, 0] }); }
  for (let i = 0; i < 8 && a.alive; i++) shoot(dy - 0.05);
  ok(!a.alive && !a.drive && !car0.driver && g.cars.has(a.id), 'a driver killed at the wheel lets the car go; it stays on the field', a.hp + ' ' + car0.driver);
  A.handle.close();
  ok(!g.cars.size && C.last('carGone') && C.last('carGone').id === a.id, 'the car leaves the field with its owner');
  await snap();
  g.stop();
}

console.log((fail ? fail + ' FAILED, ' : 'all ') + pass + (fail ? ' passed' : ' tests passed'));
if (fail) process.exit(1);
