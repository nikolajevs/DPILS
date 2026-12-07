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
import { CAR_SPEC, driveStep, gearRpm, bodyRay, pushOut, seatOf, inBody, exitSpots } from '../server/vehicles.mjs';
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
const run = (c, inp, secs, env) => { for (let t = 0; t < secs; t += 1 / 60) driveStep(c, inp, 1 / 60, env); return c; };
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
  // the slide: beta — the angle between where the car points and where it goes
  // mx: the widest angle, back: the widest the other way (a left turn's slide is negative), end: the angle at the end (+ the left turn's); an input may be a function of the car and the time
  const slide = (kind, v, gear, seq) => {
    const k = Object.assign(car(kind), { v, gear }); let mx = 0, back = 0, T = 0;
    for (const [secs, inp] of seq) for (let t = 0; t < secs; t += 1 / 60) { driveStep(k, typeof inp === 'function' ? inp(k, T) : inp, 1 / 60, flat); T += 1 / 60; const b = Math.atan2(k.vl, Math.abs(k.v)); mx = Math.max(mx, Math.abs(b)); back = Math.max(back, b); }
    return { mx, back, end: -Math.atan2(k.vl, Math.abs(k.v)), sp: Math.hypot(k.v, k.vl), k };
  };
  let d = slide('car_vaz2107', 12, 1, [[2.5, { thr: 1, str: 1 }]]);
  ok(d.mx > 0.45 && d.sp > 10 && d.k.slip > 0.3, 'rear-driven: the gas in a turn in the 2nd gear swings the tail out — a drift past 25°, the speed kept', f2(d.mx) + ' rad, ' + f2(d.sp) + ' m/s');
  d = slide('car_gaz24', 12, 1, [[2.5, { thr: 1, str: 1 }]]);
  ok(d.mx > 0.45 && d.sp > 10, 'the Volga drifts as well', f2(d.mx) + ' rad');
  d = slide('car_uaz469', 12, 1, [[2.5, { thr: 1, str: 1 }]]);
  ok(d.mx < 0.15, 'the UAZ pulls with both axles and keeps its line', f2(d.mx) + ' rad');
  d = slide('car_vaz2107', 18, 2, [[3, { thr: 0.2, str: 1 }]]);
  ok(d.mx < 0.3, 'off the gas a hard turn runs wide, it does not spin', f2(d.mx) + ' rad');
  d = slide('car_vaz2107', 16, 1, [[0.35, { thr: 0, str: 1, hand: true }], [3, { thr: 1, str: 1 }]]);
  ok(d.mx > 0.5 && d.mx < 1.4 && d.end > 0.4 && d.sp > 8, 'the handbrake flicks the tail out, the gas holds the drift — not a spin', f2(d.mx) + ' rad, at the end ' + f2(d.end) + ', ' + f2(d.sp) + ' m/s');
  d = slide('car_vaz2107', 0, 0, [[2, { thr: 1 }]]);
  ok(d.k.ws > 0.3 && d.k.spinR > d.k.spin + 1, 'pulling away at full gas the rear wheels spin', f2(d.k.ws));
  // the drift held with the gas: the M5 E60 swung out in a left turn at 54 km/h in the 2nd, the wheel held into the
  // turn, the gas pulsed (a key) at a share of the time
  const pulsed = (kind, share) => {
    let sb = 0, sp = 0, n = 0, lo = 9, hi = 0;
    const k = slide(kind, 15, 1, [[0.7, { thr: 1, str: 1 }], [5, (c, t) => {
      if (t > 2.7) { const b = Math.abs(Math.atan2(c.vl, Math.abs(c.v))); sb += b; lo = Math.min(lo, b); hi = Math.max(hi, b); sp += Math.hypot(c.v, c.vl); n++; }
      return { thr: (t % 0.3) < 0.3 * share ? 1 : 0, str: 1 };
    }]]).k;
    return { b: sb / n, wide: hi - lo, sp: sp / n, k };
  };
  const full = pulsed('car_e60', 1), part = pulsed('car_e60', 0.4);
  ok(full.b > 0.55 && full.b < CAR_SPEC.car_e60.beta + 0.1 && full.wide < 0.15 && full.sp > 11, 'the M5 E60 holds a drift on the gas: the angle steady, the speed kept', f2(full.b) + ' ± ' + f2(full.wide / 2) + ' rad, ' + f2(full.sp) + ' m/s');
  ok(part.b < full.b - 0.08 && part.b > 0.3 && part.sp > 11, 'less gas, a smaller angle — the drift still goes on, the car does not die', f2(part.b) + ' rad, ' + f2(part.sp) + ' m/s');
  ok(full.k.gear === 1 && full.k.rpm > gearRpm(CAR_SPEC.car_e60, full.k.v, 1) + 1000, 'in the drift the box holds the 2nd and the revs follow the spinning wheels', full.k.gear + 1 + ', ' + Math.round(full.k.rpm) + ' rpm');
  d = slide('car_e60', 15, 1, [[1.4, { thr: 1, str: 1 }], [3, { thr: 0 }]]);
  ok(d.mx > 0.45 && d.back < 0.1 && Math.abs(d.end) < 0.05 && d.sp > 10, 'off the gas the drift closes, the tail does not snap to the other side', f2(d.mx) + ' rad, the other way ' + f2(d.back));
  d = slide('car_e60', 15, 1, [[1.4, { thr: 1, str: 1 }], [4, { thr: 1, str: -1 }]]);
  ok(d.end < -0.45 && d.end > -CAR_SPEC.car_e60.beta - 0.1 && d.sp > 10, 'the wheel against the slide swings it into a drift the other way, held', f2(d.end) + ' rad, ' + f2(d.sp) + ' m/s');
  // the donuts: the gas and the wheel from standing spin the car round on the spot, the rear wheels smoking
  const k = car('car_e60'), pts = [];
  for (let t = 0; t < 8; t += 1 / 60) { driveStep(k, { thr: 1, str: 1 }, 1 / 60, flat); if (t > 2) pts.push([k.x, k.z]); }
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, mz = pts.reduce((a, p) => a + p[1], 0) / pts.length, far = Math.max(...pts.map(p => Math.hypot(p[0] - mx, p[1] - mz)));
  ok(k.yaw > 1.9 * 2 * Math.PI && far < 4.5 && k.ws > 5 && k.slip > 0.8, 'the donuts: the gas and the wheel from standing spin the M5 round on the spot', f2(k.yaw / 2 / Math.PI) + ' turns in 8 s, within ' + f2(far) + ' m');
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
  msg(A, { t: 'park', x: 14, y: 0, z: 0, yaw: 0 });
  const car0 = g.cars.get(a.id), cm = B.last('car');
  ok(car0 && car0.x === 14 && cm && cm.c[0] === a.id && cm.c[1] === 'car_vaz2107' && cm.c[8] === 0, 'parked beside him, and everybody is told', JSON.stringify(cm));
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
