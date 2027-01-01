/* The cars of the players, no browser needed: node tools/car-test.mjs (npm test runs it).
   1. The shapes (server/vehicles.mjs): the driver sits on the left; the metal below the beltline stops a ray, the
      glass above it does not; a walker is pushed out of the body along its shallowest side.
   2. The drive (driveStep) on a flat test ground: the gas, the top speed, the steering, the brake, the reverse, the
      field that slows a sedan and not the UAZ, a wall that stops the car, a kerb climbed, a step too tall for a sedan
      that the UAZ climbs, the flight off a ledge.
   3. The server (server/game.mjs): the training's car named by the page, parked beside the player and only there, the
      driver in at the door and not from afar, the car reported by the driver's state and put back when too fast, the
      run-over (the damage, the throw, the pause, the kill in the feed), the bullet weakened by the door and not by
      the window, the driver out, the car released by his death and gone with him.
   4. The water (waterStep, src/world/water-depth.mjs, game.mjs drowned): the bed deepens off the bank; a car in deep
      water floats with the water at its sills, fills, sinks no faster than a sinking car does and comes to rest on
      the bed; its engine is dead once the water is over the intake; a car lying under the water may be replaced by a
      new one beside its owner, a dry one may not. */
import { toLocal, CAR_KINDS, CAR_SPEC, DSC, WATER_CAR, applyImpulse, bodyBox, carImpulse, carsMeet, carVel, driveStep, hitBody, hitBodyOnce, ladenMass, bodyRay, carsOverlapY, pushOut, seatOf, inBody, exitSpots, groundPose, settleParkedCar, standUp, toWorld, tripV, waterStep, wheelSpots, wheelStroke } from '../server/vehicles.mjs';
import { bedDepth, shoreDist, shoreGrid } from '../src/world/water-depth.mjs';
import { placeWheels } from '../src/game/car-wheels.mjs';
import { W_CAR } from '../server/combat.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { wait } from './clock.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const f2 = v => +v.toFixed(2);

/* ---------- 1. the shapes ---------- */
console.log('the shapes:');
{
  const c = { kind: 'car_vaz2107', x: 10, y: 0, z: 0, yaw: 0 };   // the nose to −z, the right side to +x
  const upper = { ...c, kind: 'car_uaz469', y: 5 };
  ok(!carsOverlapY(c, upper) && !carsOverlapY(upper, c), 'cars on different levels can pass each other');
  ok(carsOverlapY(c, { ...upper, y: 0.18 }), 'cars can still collide across a kerb');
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
  ok(c.v > 8.5 && c.v < 13 && c.z < -12 && Math.abs(c.x) < 0.01, 'the gas: 3 s from standing past 30 km/h, along the nose, no sports car', f2(c.v) + ' m/s at z ' + f2(c.z));
  run(c, { thr: 1 }, 60, flat);
  ok(c.v <= S.maxV && c.v > S.maxV * 0.9, 'the top speed is the car\'s own', f2(c.v));
  const v0 = c.v, z0 = c.z; let secs = 0; while (c.v > 0 && secs < 10) { driveStep(c, { thr: -1 }, 1 / 60, flat); secs += 1 / 60; }
  ok(secs < 6 && z0 - c.z < 115, 'the brake stops it from the top speed in under 6 s', f2(secs) + ' s, ' + f2(z0 - c.z) + ' m from ' + f2(v0));
  run(c, { thr: -1 }, 6, flat);
  ok(c.v < -4 && c.v >= -S.rev, 'then the same key backs it up, slower', f2(c.v));
  c = run(car(), { thr: 0.6, str: 1 }, 2, flat);
  ok(c.yaw > 0.5, 'the steering to the left turns it left', f2(c.yaw));
  c = run(car(), { thr: 1 }, 2, flat); run(c, { thr: 0, hand: true }, 4, flat);
  ok(c.v === 0, 'the handbrake stops it');
  const field = { ground: () => 0, road: () => false };
  const sedan = run(car(), { thr: 1 }, 15, field), uaz = run(car('car_uaz469'), { thr: 1 }, 15, field);
  ok(sedan.v > 9 && sedan.v < 20 && uaz.v > sedan.v + 3.5, 'off the asphalt the sedan is slowed, the UAZ much less', f2(sedan.v) + ' / ' + f2(uaz.v));
  // a wall across the road at z = −30
  const wall = { ground: () => 0, collide: k => { const front = k.z - CAR_SPEC[k.kind].x1; if (front >= -30) return null; const d = -30 - front; k.z += d; return [0, d]; } };
  // Measure from impact. With the gas held, a faster launch also brings the car back to the wall sooner.
  c = car(); let knock = 0;
  for (let frame = 0; frame < 5 * 60 && !knock; frame++) knock = driveStep(c, { thr: 1 }, 1 / 60, wall);
  ok(knock > 5 && c.v <= 0 && c.v > -0.2 * knock && Math.abs(c.z - S.x1 + 30) < 0.05,
    'a wall stops it, with a small bounce at impact', f2(c.v) + ' at ' + f2(c.z) + ', knock ' + f2(knock));
  run(c, { thr: 1 }, 0.8, wall);
  ok(Math.abs(c.v) < 1 && c.z - S.x1 >= -30.01, 'the bounce dies away under power', f2(c.v) + ' at ' + f2(c.z));
  /* the knock of a rigid body: a wall through (0, −30) at the angle th, its corners of the box that went into it say where
     it met the car (as hitPoint does for the circles of the page); only the part of the wall left of x0 is there */
  const barrier = (th, x0 = Infinity) => {
    const nx = Math.sin(th), nz = Math.cos(th);
    return { ground: () => 0, collide: k => {
      const Sk = CAR_SPEC[k.kind]; let w = 0, deep = 0, hx = 0, hz = 0;
      for (const [u, s] of [[Sk.x1, -Sk.hw], [Sk.x1, Sk.hw], [Sk.x0, -Sk.hw], [Sk.x0, Sk.hw]]) {
        const [x, z] = toWorld(k, u, s), d = -(x * nx + (z + 30) * nz);
        if (d > 0 && x < x0) { hx += x * d; hz += z * d; w += d; deep = Math.max(deep, d); }
      }
      if (!w) return null;
      k.x += nx * deep; k.z += nz * deep; return [nx * deep, nz * deep, hx / w + nx * deep, hz / w + nz * deep];
    } };
  };
  const crash = (env, v = 15) => { const k = Object.assign(car(), { v }); let r = 0; for (let t = 0; t < 3; t += 1 / 60) { driveStep(k, { thr: 0 }, 1 / 60, env); if (Math.abs(k.r) > Math.abs(r)) r = k.r; } return { k, r }; };
  const square = crash(barrier(0)), offset = crash(barrier(0, -0.2));
  ok(Math.abs(square.r) < 0.05 && Math.abs(square.k.yaw) < 0.02 && Math.abs(square.k.v) < 3, 'a wall met flat stops the car straight', f2(square.r) + ' rad/s, yaw ' + f2(square.k.yaw) + ', ' + f2(square.k.v) + ' m/s');
  ok(offset.r > 2 && offset.k.yaw > 0.3, 'a wall met with the left half of the nose spins the car round to the left', f2(offset.r) + ' rad/s, yaw ' + f2(offset.k.yaw));
  // the car has weight: a corner met at 90 km/h turns it at most ~0.4 turn a second, not a whole turn and more
  const hard = crash(barrier(0, -0.2), 25);
  ok(Math.abs(hard.r) <= 2.61 && Math.abs(hard.k.yaw) < 1.2, 'a corner met at 90 km/h does not spin the car round and round', f2(hard.r) + ' rad/s, yaw ' + f2(hard.k.yaw));
  // a spin dies away: sliding backwards (knocked round) and after a flight, not sped up by the slide's damping
  const spun = (init, env, secs) => { const k = Object.assign(car(), init); let top = 0; for (let t = 0; t < secs; t += 1 / 60) { driveStep(k, { thr: 0 }, 1 / 60, env); top = Math.max(top, Math.abs(k.r)); } return { k, top }; };
  const backwards = spun({ v: -12, vl: 3, r: 2 }, flat, 2.5), leap = spun({ v: 20, r: 4 }, { ground: (x, z) => (z < -5 ? -6 : 0) }, 3);
  ok(backwards.top < 2.2 && Math.abs(backwards.k.r) < 0.4, 'a car sliding backwards and turning slows its turn, does not spin up', 'top ' + f2(backwards.top) + ', ' + f2(backwards.k.r) + ' rad/s');
  // two cars meet: the knock shared by their masses, the momentum kept; the light VAZ flies off the UAZ, not the other way
  const meet = (a, b) => {
    const A = Object.assign(car(a), { v: 15 }), B = Object.assign(car(b), { z: -4.3 }), J = carImpulse(A, carVel(A), B, carVel(B), 0, -2.15, 0, 1);
    applyImpulse(A, J.c); applyImpulse(B, J.o); return { A, B, J };
  };
  const light = meet('car_vaz2107', 'car_uaz469'), heavy = meet('car_uaz469', 'car_vaz2107'), mv = (k, c) => CAR_SPEC[k].mass * c.v;
  ok(Math.abs(mv('car_vaz2107', light.A) + mv('car_uaz469', light.B) - CAR_SPEC.car_vaz2107.mass * 15) < 1e-6 && Math.abs(light.A.r) < 1e-9 && Math.abs(light.B.r) < 1e-9,
    'a car rammed nose to tail takes the knock straight, the momentum kept', f2(light.A.v) + ' / ' + f2(light.B.v));
  ok(heavy.B.v > light.B.v + 2 && heavy.A.v > light.A.v + 2 && light.B.v < 9, 'a UAZ shoves a VAZ harder than a VAZ shoves a UAZ, and keeps more of its own speed',
    'VAZ→UAZ ' + f2(light.B.v) + ', UAZ→VAZ ' + f2(heavy.B.v));
  ok(carImpulse(light.A, carVel(light.A), light.B, carVel(light.B), 0, -2.15, 0, 1) === null, 'two cars that already part are not knocked again');
  // the surfaces: wet asphalt and setts grip less, the brakes stop the car later
  const stopAt = env => { const k = Object.assign(car(), { v: 20 }); for (let t = 0; t < 10 && k.v > 0.1; t += 1 / 60) driveStep(k, { thr: -1 }, 1 / 60, env); return -k.z; };
  const dryStop = stopAt({ ground: () => 0, road: () => 1 }), wetStop = stopAt({ ground: () => 0, road: () => 1, wet: () => 1 }), settStop = stopAt({ ground: () => 0, road: () => 2, wet: () => 1 });
  ok(wetStop > dryStop * 1.12 && settStop > wetStop * 1.1, 'from 72 km/h the car stops later on wet asphalt and later still on wet setts', f2(dryStop) + ' / ' + f2(wetStop) + ' / ' + f2(settStop) + ' m');
  // over on its side: sliding sideways onto a kerb at 43 km/h it trips, lies on its side, is turned back onto its wheels
  const trip = (side, kind = 'car_vaz2107') => {
    const env = { ground: (x) => (x > 3 ? 0.15 : 0), road: () => 1 }, k = Object.assign(car(kind), { v: 2, vl: -side });
    let over = 0, tumbled = false; for (let t = 0; t < 9; t += 1 / 60) { driveStep(k, { thr: 0 }, 1 / 60, env); over = Math.max(over, Math.abs(k.roll)); tumbled ||= !!k.tumble; }
    return { k, over, tumbled };
  };
  const slow = trip(12), fast = trip(21), tall = trip(17, "car_uaz469");
  ok(!slow.tumbled && slow.over < 0.3, 'a car sliding sideways onto a kerb at 43 km/h rides it', f2(slow.over));
  ok(fast.over > 1.2 && tall.over > 1.2 && !fast.k.tumble && !tall.k.tumble && Math.abs(fast.k.roll) < 0.05 && Math.abs(tall.k.roll) < 0.05 && Number.isFinite(fast.k.y),
    'at 76 km/h (the UAZ at 61) it trips over onto its side, then stands on its wheels again', f2(fast.over) + " / " + f2(tall.over) + ', roll ' + f2(fast.k.roll));
  const left = Object.assign(car(), { roll: 1.5, y: 0.4, wy: [0, 0, 0, 0], vy: 0, pitchRate: 0, rollRate: 0, ax: 0, ay: 0 });
  for (let t = 0; t < 3 && !settleParkedCar(left, 0.1); t += 0.1);
  ok(Math.abs(left.roll) < 0.01 && Number.isFinite(left.y) && Math.abs(left.y) < 0.01, 'a car left on its side is put back onto its wheels', f2(left.roll) + ' ' + f2(left.y));
  ok(leap.top < 4.1 && Math.abs(leap.k.r) < 0.3, 'a car spinning off a ledge lands turning slower and stops', 'top ' + f2(leap.top) + ', ' + f2(leap.k.r) + ' rad/s');
  const glance = crash(barrier(1.25), 20);   // a wall 18° off the way
  ok(glance.k.yaw < -0.15 && Math.hypot(glance.k.v, glance.k.vl) > 6, 'a wall met at an angle glances the car off, nose away from it, with speed kept', 'yaw ' + f2(glance.k.yaw) + ', ' + f2(Math.hypot(glance.k.v, glance.k.vl)) + ' m/s');
  c = run(car(), { thr: 0.5 }, 6, { ground: (x, z) => (z < -10 ? 0.15 : 0) });
  ok(c.z < -14 && Math.abs(c.y - 0.15) < 0.01, 'a kerb is climbed', f2(c.z) + ' / ' + f2(c.y));
  const step = { ground: (x, z) => (z < -10 ? 0.4 : 0) };
  const low = run(car(), { thr: 0.5 }, 7, step), high = run(car('car_uaz469'), { thr: 0.5 }, 7, step);
  ok(low.z > -10 - S.wb / 2 && high.z < -14 && Math.abs(high.y - 0.4) < 0.01, 'a 40 cm step stops the sedan, the UAZ climbs it', f2(low.z) + ' / ' + f2(high.z));
  c = car(); let flew = false; for (let t = 0; t < 5; t += 1 / 60) { driveStep(c, { thr: 1 }, 1 / 60, { ground: (x, z) => (z < -15 ? -3 : 0) }); if (c.air) flew = true; }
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
    ok(turn > 0.15 && turn < Math.PI && xTurn < -0.5 && zTurn < -0.6,
      kind + ' pulls forward into the requested turn', f2(turn) + ' rad, at ' + [xTurn, zTurn].map(f2).join());
    run(k, { thr: 1 }, 2, flat);
    const distance = Math.hypot(k.x - xTurn, k.z - zTurn);
    // An open differential lets the unloaded inner rear wheel of the Soviet cars chirp at full lock, so their tail is a
    // little further round when the wheel is centred (the VAZ ~0.62 rad); the limited-slip M5 stay near 0.39.
    ok(k.v > 10 && k.v > vTurn + 2 && distance > 12 && Math.abs(k.yaw - turn) < 0.65 && sideslip(k) < 0.09 && k.slip < 0.15,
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
  const held = run(structuredClone(flick), { thr: 1, str: 1, dsc: false }, 2, flat);
  const eased = run(structuredClone(flick), { thr: 0.25, str: 1, dsc: false }, 2, flat);
  ok(sideslip(held) > 0.4 && sideslip(held) < CAR_SPEC.car_e60.beta + 0.1 && held.v > 6 && sideslip(eased) + 0.1 < sideslip(held),
    'with DSC off, after a deliberate flick the driver can hold the slide and narrow it with part throttle',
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

  /* at speed (126–160 km/h): a held key bends the car round near the tyres' grip, not on a 400 m radius; let go, the car
     straightens without swinging past straight the other way; a quick left-right does not swap its ends */
  for (const [kind, V] of [['car_vaz2107', 35], ['car_e60', 35], ['car_e60', 45]]) {
    const fast = () => { const k = car(kind); for (let i = 0; i < 6000 && k.v < V; i++) driveStep(k, { thr: 1 }, 1 / 60, flat); return k; };
    const k = fast(); let back = 0;
    run(k, { thr: 0.35, str: 1 }, 2.5, flat);
    const bend = k.r, g = bend * Math.hypot(k.v, k.vl) / 9.8;
    for (let frame = 0; frame < 120; frame++) { driveStep(k, { thr: 0.35 }, 1 / 60, flat); back = Math.min(back, k.r); }
    ok(g > 0.75 && sideslip(k) < 0.03 && -back < 0.25 * bend,
      kind + ' at ' + V + ' m/s turns hard on a held key and straightens on release without swinging back',
      f2(g) + ' g, swing back ' + f2(-back / bend) + ' of the bend, sideslip ' + f2(sideslip(k)));
    const s = fast(); let worst = 0;
    for (const str of [1, -1, 1, 0]) for (let frame = 0; frame < 60; frame++) { driveStep(s, { thr: 0.35, str }, 1 / 60, flat); worst = Math.max(worst, sideslip(s)); }
    ok(worst < 0.2, kind + ' at ' + V + ' m/s keeps its tail behind it through a left-right-left', 'sideslip ' + f2(worst));
  }

  const launch = road => run(car('car_e60'), { thr: 1 }, 2, { ...flat, road }).v;
  const dry = launch(() => true), loose = launch(() => false), half = launch(x => x > 0);
  ok(half > loose + 1 && half < dry - 1, 'two tyres on a soft verge give traction between grass and asphalt',
    [loose, half, dry].map(f2).join(' / ') + ' m/s');
}

{   // a corner turned into a house: the car stands back where it was, its turn too, and backs away from the wall
  const S = CAR_SPEC.car_vaz2107, W = -2.5;
  const blocked = c => [[S.x1 - 0.15, -S.hw * 0.85], [S.x1 - 0.15, S.hw * 0.85], [S.x0 + 0.15, -S.hw * 0.85], [S.x0 + 0.15, S.hw * 0.85]].some(([a, b]) => toWorld(c, a, b)[0] < W);
  const env = { ground: () => 0, blocked }, c = run(car(), { thr: 0.6, str: 1 }, 4, env);
  ok(!blocked(c), 'a turn into a house leaves no corner in its wall');
  const x = c.x, z = c.z; run(c, { thr: -1, str: -1 }, 3, env);
  ok(Math.hypot(c.x - x, c.z - z) > 3, 'a car that met a house backs away from it', f2(Math.hypot(c.x - x, c.z - z)) + ' m');
}

/* ---------- asphalt: initial response and getting back on the gas ---------- */
{
  const lot = { ...flat, road: () => 1, bumps: true };
  for (const dsc of [true, false]) {
    const mode = dsc ? ' with DSC' : ' in drift mode';
    for (const kind of CAR_KINDS) {
      const c = { ...car(kind), crew: 1 }, input = { thr: 1, dsc };
      run(c, input, 0.4, lot);
      const early = c.v * 3.6;
      run(c, input, 1.6, lot);
      const speed = c.v * 3.6;
      ok(early > (dsc ? 3.5 : 4) && speed > (kind === 'car_e60' ? 48 : 23) && Math.abs(c.vl) < 0.05,
        kind + mode + ' pulls away promptly and straight on asphalt', [early, speed].map(f2).join(' / ') + ' km/h at 0.4 / 2 s');
    }
    // At 75 km/h in second a lift used to cause a change to third, then a kickdown when the pedal went back down.
    for (const fps of [30, 60, 120]) {
      const c = { ...car('car_e60'), v: 75 / 3.6, gear: 1, crew: 1 };
      const pedal = (thr, seconds) => {
        for (let frame = 0; frame < Math.round(seconds * fps); frame++) driveStep(c, { thr, dsc }, 1 / fps, lot);
        return c.v * 3.6;
      };
      const coast = pedal(0, 0.4), held = c.gear === 1 && !c.shiftT;
      const early = pedal(1, 0.2) - coast, gain = pedal(1, 0.8) - coast;
      ok(held && early > 1.4 && gain > 17, 'the E60' + mode + ' holds second and pulls again at ' + fps + ' fps',
        [early, gain].map(f2).join(' / ') + ' km/h gained in 0.2 / 1 s');
    }
  }
}

/* ---------- DSC on and off ---------- */
console.log('DSC and the drift:');
{
  const slipOf = c => (Math.hypot(c.v, c.vl) > 1 ? Math.atan2(c.vl, c.v) : 0), go = (c, inp, secs, seen) => { for (let i = 0; i < Math.round(secs * 60); i++) { driveStep(c, inp, 1 / 60, flat); seen?.(c, i / 60); } return c; };
  const at = (kind, v) => { const c = car(kind); for (let i = 0; i < 6000 && c.v < v; i++) driveStep(c, { thr: 1 }, 1 / 60, flat); Object.assign(c, { x: 0, z: 0, yaw: 0 }); return c; };
  for (const kind of Object.keys(CAR_SPEC)) {
    // a corner at 50 km/h with the gas held: round it as fast as its own tyres hold (and no faster), the tail behind the nose, straight at once after it
    let t90 = 0, worst = 0, back = 0; const c = at(kind, 14);
    go(c, { thr: 1, str: 1 }, 4, (k, t) => { if (!t90 && k.yaw > Math.PI / 2) { t90 = t; worst = Math.hypot(k.x, k.z); } if (Math.abs(slipOf(k)) > 0.3) back = 1; });
    const held = Math.PI / 2 * 14 / (9.8 * CAR_SPEC[kind].mu);
    ok(t90 > held * 0.85 && t90 < held + 0.6 && worst < 45 && !back, kind + ' with DSC turns a corner at 50 km/h on the gas as its tyres hold, its tail in line', f2(t90) + ' s, ' + f2(worst) + ' m');
    // the drift: the gas and the key bring the tail out, it stays at one angle, the other key swings it over, let go it straightens
    const d = at(kind, 18), drift = { thr: 1, dsc: false }; let out = 0, lo = 9, hi = 0, spun = false;
    go(d, { ...drift, str: 1 }, 5, (k, t) => { const b = -slipOf(k); if (!out && b > 0.35) out = t; if (t > 2.5) { lo = Math.min(lo, b); hi = Math.max(hi, b); } spun ||= k.v < 0; });
    const speed = Math.hypot(d.v, d.vl); let over = 0; const s = go(structuredClone(d), { ...drift, str: -1 }, 2, (k, t) => { if (!over && slipOf(k) > 0.35) over = t; spun ||= k.v < 0; });
    // let go on the gas the slide is not snapped straight: at 0.6 s most of the angle is still there; a tap of the other key catches it
    const held0 = -slipOf(d), ease = go(structuredClone(d), { ...drift, str: 0 }, 0.6), free = go(structuredClone(ease), { ...drift, str: 0 }, 2);
    const caught = go(go(structuredClone(d), { ...drift, str: -1 }, 0.3), { ...drift, str: 0 }, 0.3);
    ok(-slipOf(ease) > 0.55 * held0 && Math.abs(slipOf(caught)) < 0.8 * -slipOf(ease), kind + ' closes the slide slowly with the key let go, a tap of the other key sooner', [held0, -slipOf(ease), -slipOf(caught)].map(f2).join(' / '));
    ok(out > 0 && out < 1.5 && lo > 0.4 && hi - lo < 0.1 && hi < CAR_SPEC[kind].beta && speed > 12 && !spun, kind + ' without DSC drifts on the gas and holds one angle', f2(out) + ' s to 20°, ' + f2(lo) + '…' + f2(hi) + ' rad at ' + f2(speed) + ' m/s');
    ok(over > 0 && over < 1.15 && slipOf(s) > 0.35 && Math.abs(slipOf(free)) < 0.08, kind + ' swings over on the other key and straightens with the key let go', f2(over) + ' s, then ' + f2(slipOf(free)) + ' rad');
  }
  const gentle = at('car_e60', 20); go(gentle, { thr: 0.3, dsc: false }, 3); ok(Math.abs(gentle.yaw) < 0.01 && Math.abs(gentle.vl) < 0.05, 'without DSC the car still goes straight with the wheel centred');
  // A hard launch in drift picks up revs and actually gets off the line sooner.
  // Lift in a slide, then open the throttle again before the rear tyres bite.
  const launch = dsc => go({ ...car('car_e60'), crew: 1 }, { thr: 1, dsc }, 0.4);
  const quick = launch(false), normal = launch(true);
  ok(quick.v > normal.v + 0.15 && quick.rpm > normal.rpm + 1000 && quick.rpm < 5000 && quick.pitch > normal.pitch,
    'drift takes up the clutch earlier and loads the rear springs', [quick.v, normal.v, quick.rpm, normal.rpm].map(f2).join(' / '));
  const circle = { dsc: false, thr: 1, str: 1 };
  go(quick, circle, 4); go(quick, { ...circle, thr: 0 }, 0.35);
  const eased = quick.rpm;
  go(quick, circle, 0.15);
  ok(quick.shaft > 9 && quick.rpm > eased + 400 && slipOf(quick) < -0.4,
    'reapplying gas brings torque back while still sideways', [quick.shaft, quick.rpm - eased, slipOf(quick)].map(f2).join(' / '));
  let lamp = 0; const k = at('car_e60', 20); go(k, { thr: 1, str: 1, hand: true }, 0.5); go(k, { thr: 1, str: 1 }, 1, q => { lamp = Math.max(lamp, q.esc); });
  ok(lamp > 0.5 && Math.abs(slipOf(k)) < DSC.hold + 0.1, 'after a flick of the handbrake DSC catches the tail and lights its lamp', f2(lamp) + ', ' + f2(slipOf(k)) + ' rad');

  for (const kind of CAR_KINDS) {
    const c = car(kind);
    go(c, { dsc: false, burnout: true }, 2);
    ok(c.x === 0 && c.z === 0 && c.wheelSpin[0] === 0 && c.rearSpin.every(v => v > 4) && c.slip > 0.8,
      kind + ' spins the rear tyres with both pedals held in drift', f2(c.ws));
    go(c, { dsc: false, thr: 1 }, 1);
    ok(c.v > 1, kind + ' launches on brake release', f2(c.v));
  }
  const parked = car('car_e60');
  go(parked, { burnout: true }, 1);
  ok(!parked.ws && !parked.v, 'DSC keeps both pedals neutral');
  go(parked, { dsc: false, burnout: true }, 2);
  go(parked, { dsc: false }, 1);
  ok(!parked.v && !parked.ws && !parked.z, 'releasing both pedals ends a burnout without a lurch');

  // Start a donut from rest. Measure the actual loop: a car spinning on the spot or spiralling out
  // of the car park can have the right slip angle too. Then link both sides of a figure eight.
  for (const kind of CAR_KINDS) {
    const c = Object.assign(car(kind), { crew: 1 }), left = { dsc: false, thr: 1, str: 1 };
    const beta = CAR_SPEC[kind].beta;
    go(c, left, 4);
    const { x, z, yaw } = c;
    let diameter = 0, minAngle = Infinity, maxAngle = 0, minSpeed = Infinity;
    for (let frame = 0; frame < 8 * 60 && c.yaw - yaw < 2 * Math.PI; frame++) {
      driveStep(c, left, 1 / 60, flat);
      diameter = Math.max(diameter, Math.hypot(c.x - x, c.z - z));
      minAngle = Math.min(minAngle, -slipOf(c)); maxAngle = Math.max(maxAngle, -slipOf(c));
      minSpeed = Math.min(minSpeed, Math.hypot(c.v, c.vl));
    }
    const gap = Math.hypot(c.x - x, c.z - z);
    ok(c.yaw - yaw >= 2 * Math.PI && gap < 0.6 && diameter > 6 && diameter < 18 && minSpeed > 5 &&
      minAngle > 0.8 * beta && maxAngle < 1.1 * beta && maxAngle - minAngle < 0.07,
      kind + ' holds a tight, closed donut from a standing start',
      'diameter / gap / min speed / angle range ' + [diameter, gap, minSpeed, minAngle, maxAngle].map(f2).join(' / '));

    let linked = true, peak = 0;
    for (const str of [-1, 1, -1, 1]) {
      go(c, { ...left, str }, 4, (k, t) => {
        peak = Math.max(peak, Math.hypot(k.v, k.vl));
        if (k.v < 1 || (t >= 1.25 && -str * slipOf(k) < 0.65 * beta)) linked = false;
      });
    }
    go(c, { ...left, str: 0 }, 2);
    ok(linked && peak < 11 && Math.abs(slipOf(c)) < 0.07 && c.v > 7,
      kind + ' switches sides under power without running wide and drives out on release',
      'peak / exit angle / exit speed ' + [peak, slipOf(c), c.v].map(f2).join(' / '));
  }

  // The same timed steering inputs should bring a figure eight back to its starting line on uneven asphalt.
  for (const fps of [30, 60, 120]) {
    const c = { ...car('car_e60'), crew: 1 }, lot = { ...flat, bumps: true };
    const turn = (str, seconds) => {
      for (let i = 0; i < Math.round(seconds * fps); i++) driveStep(c, { dsc: false, thr: 1, str }, 1 / fps, lot);
    };
    turn(1, 5.25);
    const { x, z, yaw } = c;
    turn(-1, 4.35); const right = c.yaw;
    turn(1, 4.35);
    const gap = Math.hypot(c.x - x, c.z - z);
    ok(yaw - right > 5.5 && c.yaw - right > 5.5 && Math.abs(yaw - c.yaw) < 0.1 && gap < 1.5,
      'the E60 closes a figure eight at ' + fps + ' fps', f2(gap) + ' m, ' + f2(yaw - c.yaw) + ' rad off');
  }
}

/* ---------- over on the side: the walls, the slopes, the place to stand up ---------- */
console.log('overturned:');
{
  ok(tripV(CAR_SPEC.car_uaz469) < 10 && tripV(CAR_SPEC.car_vaz2107) > 13 && tripV(CAR_SPEC.car_e60) > 15, 'the tall UAZ goes over sooner than the low cars');
  const lying = bodyBox({ kind: 'car_vaz2107', roll: Math.PI / 2 }), roof = bodyBox({ kind: 'car_vaz2107', roll: Math.PI });
  ok(lying.off < -0.5 && lying.off - lying.hw < -1.4 && Math.abs(roof.off) < 0.01 && roof.lo < -1.4, 'the box of a car on its side is on that side, on its roof under the wheels', JSON.stringify([lying, roof]));
  const reach = c => { const S = CAR_SPEC[c.kind], B = bodyBox(c); return Math.max(...[S.x0, S.x1].flatMap(l => [B.off - B.hw, B.off + B.hw].map(q => toWorld(c, l, q)[0]))); };
  for (const kind of Object.keys(CAR_SPEC)) for (const W of [7, 11]) {   // rolling towards the wall of a house beyond the kerb
    const env = { ground: x => (x > 3 ? 0.15 : 0), road: () => 1, collide: c => { const d = reach(c) - W; if (d <= 0) return null; c.x -= d; return [-d, 0]; }, blocked: c => reach(c) > W + 0.15 };
    const c = Object.assign(car(kind), { x: 1.5, v: 5, vl: -21 }); let deep = 0, over = false, secs = 0;
    for (let t = 0; t < 10; t += 1 / 60) { driveStep(c, {}, 1 / 60, env); if (c.tumble) { over = true; secs += 1 / 60; if (!c.up) deep = Math.max(deep, reach(c) - W); } }
    ok(over && deep < 0.02 && !c.tumble && reach(c) < W + 0.02 && Math.abs(c.roll) < 0.1 && secs < 7.5, kind + ' overturned at a wall ' + W + ' m off stays out of it and stands up beside it', [deep, W - reach(c), secs].map(f2).join(' / '));
  }
  // on a slope of 25° across the car: stands up on it and is not left lying
  const hill = { ground: x => -0.47 * x, road: () => 1 }, c = Object.assign(car(), { roll: -1.5, y: 0.6, v: 0 });
  for (let t = 0; t < 5; t += 1 / 60) driveStep(c, {}, 1 / 60, hill);
  ok(!c.tumble && Math.abs(c.roll + Math.atan(0.47)) < 0.12, 'on a slope across the car it stands up along the slope', f2(c.roll));
  // hung on a ledge half over a drop: put on level ground
  const cliff = { ground: x => (x > 0.2 ? -4 : 0), road: () => 1 }, h = car();
  for (let t = 0; t < 14; t += 1 / 60) driveStep(h, { thr: 0.6 }, 1 / 60, cliff);
  const hs = wheelSpots(h).map(([x, z]) => cliff.ground(x, z));
  ok(!h.tumble && Math.max(...hs) - Math.min(...hs) < 0.1 && Math.abs(h.y - hs[0]) < 0.1, 'a car with two wheels over a drop ends on level ground', f2(h.x) + ', ' + f2(h.y) + ', roll ' + f2(h.roll));
  // the free place: the judge of the page refuses where it lies
  const taken = Object.assign(car(), { roll: 1.5, y: 0.8 }); standUp(taken, { ground: () => 0, free: p => Math.hypot(p.x, p.z) > 3 });
  for (let t = 0; t < 1.5; t += 1 / 60) driveStep(taken, {}, 1 / 60, flat);
  ok(!taken.tumble && Math.hypot(taken.x, taken.z) > 3 && Math.hypot(taken.x, taken.z) < 5 && Math.abs(taken.y) < 0.02, 'where it lies in something it stands up at the nearest free place', f2(Math.hypot(taken.x, taken.z)) + ' m off');
}

/* ---------- the differential and the hill ---------- */
console.log('the differential and the hill:');
{
  // A tight left circle at walking pace: each rear wheel turns as far as its own path, the inner one far less.
  const S = CAR_SPEC.car_vaz2107, c = car();
  const path = [0, 0, 0, 0], roll = [0, 0, 0, 0];
  let spots = wheelSpots(c), spin = null;
  for (let frame = 0; frame < 8 * 60; frame++) {
    driveStep(c, { thr: frame < 120 ? 0.35 : 0.12, str: 1 }, 1 / 60, flat);
    const now = wheelSpots(c);
    if (spin) for (let k = 0; k < 4; k++) {
      const d = c.wheelSpin[k] - spin[k];
      roll[k] += Math.atan2(Math.sin(d), Math.cos(d)) * S.wheelR;
      path[k] += Math.hypot(now[k][0] - spots[k][0], now[k][1] - spots[k][1]);
    }
    spots = now; spin = [...c.wheelSpin];
  }
  ok([2, 3].every(k => Math.abs(roll[k] - path[k]) < 0.06 * path[k]) && roll[2] < 0.7 * roll[3],
    'in a tight turn the inner rear wheel turns less than the outer one, each as far as it travels',
    'path ' + path.slice(2).map(f2).join(' / ') + ' m, turned ' + roll.slice(2).map(f2).join(' / ') + ' m');

  // The left wheels on the grass: the open differential of the VAZ lets that rear wheel spin alone; back on the
  // asphalt it bites again. The limited-slip differential of the M5 keeps both rear wheels turning together.
  const verge = { ...flat, road: x => x > 0 }, paved = { ...flat, road: () => true };
  const vaz = run(car(), { thr: 1 }, 2, verge), onGrass = [...vaz.rearSpin];
  run(vaz, { thr: 1 }, 0.5, paved);
  ok(onGrass[0] > 1 && onGrass[0] > 5 * onGrass[1] && Math.abs(vaz.rearSpin[0] - vaz.rearSpin[1]) < 0.05 && vaz.rearSpin[0] < 1,
    'the VAZ rear wheel on the grass spins on its own and grips again on the asphalt',
    'grass / asphalt ' + onGrass.map(f2).join(' / ') + ' m/s, then ' + vaz.rearSpin.map(f2).join(' / '));
  const m5 = run(car('car_e60'), { thr: 1 }, 2, verge);
  ok(Math.abs(m5.rearSpin[0] - m5.rearSpin[1]) < 0.05 && m5.v > vaz.v,
    'the limited-slip differential of the M5 drives both rear wheels on split ground', m5.rearSpin.map(f2).join(' / '));

  // The handbrake on a 12 % descent: it holds; let go, the car rolls under its own weight. A level road or a
  // 1 % slope keeps it where it stands.
  const parkThenRelease = grade => {
    const env = { ground: (x, z) => grade * z }, k = car();
    Object.assign(k, groundPose(S, wheelSpots(k).map(p => env.ground(...p))));
    run(k, { hand: true }, 2, env);
    const heldV = k.v, z0 = k.z;
    run(k, {}, 3, env);
    return { heldV, rolled: z0 - k.z, v: k.v };
  };
  const steep = parkThenRelease(0.12), gentle = parkThenRelease(0.01), level = parkThenRelease(0);
  ok(steep.heldV === 0 && steep.rolled > 2.5 && steep.v > 1.5,
    'released on a 12 % descent the car starts rolling by itself', f2(steep.rolled) + ' m in 3 s, ' + f2(steep.v) + ' m/s');
  ok(gentle.rolled === 0 && level.rolled === 0, 'on the level and on a 1 % slope it stays put');

  // A start up a 12 % hill: the handbrake let go, the car rolls back a little; the gas takes it forward through the
  // slipping clutch without a brake, without a jolt.
  for (const thr of [1, 0.5]) {
    const env = { ground: (x, z) => -0.12 * z }, k = car();
    Object.assign(k, groundPose(S, wheelSpots(k).map(p => env.ground(...p))));
    run(k, { hand: true }, 2, env);
    const z0 = k.z;
    run(k, {}, 0.4, env);
    let back = 0, jerk = 0, braked = 0, reverse = false, a0 = null, v0 = k.v;
    for (let frame = 0; frame < 90; frame++) {
      driveStep(k, { thr }, 1 / 60, env);
      const a = (k.v - v0) * 60; v0 = k.v;
      if (a0 !== null) jerk = Math.max(jerk, Math.abs(a - a0) * 60);
      a0 = a; back = Math.min(back, k.v); braked = Math.max(braked, k.brakePedal || 0); reverse ||= k.gear < 0;
    }
    run(k, { thr }, 2.5, env);
    ok(back < -0.1 && back > -0.6 && !braked && !reverse && jerk < 60 && z0 - k.z > (thr === 1 ? 15 : 3.5),
      'up a 12 % hill at throttle ' + thr + ' the car rolls back a little, then takes the gas smoothly',
      'back ' + f2(back) + ' m/s, jerk ' + f2(jerk) + ' m/s³, ' + f2(z0 - k.z) + ' m in 4 s');
  }
}

// Leaving a standstill on grass, with the driver's weight and the same rough ground as in the city.
{
  const start = (kind, dsc, grade, { road = 0, wet = 0, delay = 0, thr = 1 } = {}) => {
    const env = { ground: (x, z) => -grade * z, road: () => road, wet: () => wet, bumps: true };
    const c = { ...car(kind), crew: 1 };
    Object.assign(c, groundPose(CAR_SPEC[kind], wheelSpots(c).map(p => env.ground(...p))));
    run(c, { hand: true, dsc }, 0.6, env);
    run(c, { dsc }, delay, env);
    const before = c.v;
    run(c, { thr, dsc }, grade ? 4 : 2, env);
    return { before, metres: -c.z, kmh: c.v * 3.6 };
  };
  for (const dsc of [true, false]) {
    const mode = dsc ? ' with DSC' : ' in drift mode';
    for (const kind of CAR_KINDS) {
      const grass = start(kind, dsc, 0), road = start(kind, dsc, 0, { road: 1 });
      ok(grass.kmh > (kind === 'car_e60' ? 21 : 14) && grass.kmh < road.kmh,
        kind + mode + ' gains speed on grass but pulls ahead on asphalt in 2 s', [grass.kmh, road.kmh].map(f2).join(' / '));
      const hill = start(kind, dsc, 0.25);
      ok(hill.before === 0 && hill.metres > (kind === 'car_e60' ? 10 : 4) && hill.kmh > 5,
        kind + mode + ' starts up a 25 % grass slope without a run-up', f2(hill.metres) + ' m in 4 s at ' + f2(hill.kmh) + ' km/h');
    }
    const wet = start('car_vaz2107', dsc, 0.2, { wet: 1, delay: 0.35 });
    ok(wet.before < -0.1 && wet.metres > 3 && wet.kmh > 4,
      'the VAZ' + mode + ' recovers from rolling back on wet grass', f2(wet.before) + ' m/s to ' + f2(wet.metres) + ' m uphill');
    const back = start('car_e60', dsc, -0.2, { thr: -1 });
    ok(back.metres < -5 && back.kmh < -5, 'the BMW' + mode + ' can back up a grassy slope', f2(-back.metres) + ' m');
  }
}

/* ---------- service brakes ---------- */
console.log('the brakes (DSC off: the car\'s own ABS or none):');
{
  const run = (c, inp, secs, env) => { for (let frame = 0; frame < Math.round(secs * 60); frame++) driveStep(c, { dsc: false, ...inp }, 1 / 60, env); return c; };
  const entry = kind => Object.assign(car(kind), { v: 60 / 3.6, gear: 2 });
  const rightOnGrass = x => x < 0;
  const stop = (road, { kind = 'car_e60', fps = 60, countersteer = false } = {}) => {
    const c = entry(kind), env = { ...flat, road };
    let distance = 0;
    for (let frame = 0; frame < 4 * fps && c.v > 0.24; frame++) {
      const { x, z } = c;
      const str = countersteer && frame / fps >= 0.5 && frame / fps < 0.8 ? -1 : 0;
      driveStep(c, { thr: -1, str, dsc: false }, 1 / fps, env);
      distance += Math.hypot(c.x - x, c.z - z);
    }
    return { c, distance };
  };
  const dry = stop(() => true), grass = stop(() => false), right = stop(rightOnGrass), left = stop(x => x > 0);
  ok([dry, grass, left, right].every(r => r.c.v <= 0.24) && Math.abs(dry.c.yaw) < 0.001 && Math.abs(grass.c.yaw) < 0.001 &&
    dry.distance + 0.5 < right.distance && right.distance + 0.5 < grass.distance,
    'from 60 km/h the stop lengthens from asphalt through split grip to grass', [dry, right, grass].map(r => f2(r.distance)).join(' / '));
  ok(right.c.yaw > 0.07 && left.c.yaw < -0.07 && right.c.x < -0.2 && left.c.x > 0.2 &&
    Math.abs(right.c.yaw + left.c.yaw) < 0.01 && Math.abs(right.distance - left.distance) < 0.05,
    'swapping the grass verge mirrors both the yaw and the path towards the asphalt');
  const corrected = stop(rightOnGrass, { countersteer: true });
  ok(Math.abs(corrected.c.yaw) < right.c.yaw * 0.4 && Math.abs(corrected.c.x) < -right.c.x * 0.5,
    'a brief press of the opposite steering key keeps the BMW on line during a split-grip stop');
  const env = { ...flat, road: rightOnGrass }, classic = run(entry('car_vaz2107'), { thr: -1 }, 0.7, env);
  const [fl, fr, rl, rr] = classic.brakeSlip;
  ok(fr > 0.98 && rr > 0.98 && fl < 0.2 && rl < 0.2 && classic.brakeRim[1] < 0.1 && classic.brakeRim[0] > 8,
    'only the two VAZ wheels on grass lock while the asphalt wheels keep rolling');
  ok(classic.gear > 0, 'a locked rear wheel cannot demand first gear at 45 km/h');
  const partial = run(entry('car_vaz2107'), { thr: -0.55 }, 0.7, env);
  ok(partial.brakeSlip.every(r => r < 0.15) && partial.v > classic.v + 0.5 && partial.yaw < classic.yaw / 3,
    'less brake pressure keeps the verge wheels turning and reduces the pull');
  const gentle = run(entry('car_e60'), { thr: -1 }, 1 / 60, flat), earlyLoss = 60 / 3.6 - gentle.v;
  run(gentle, { thr: -1 }, 0.2, flat);
  const before = gentle.v; driveStep(gentle, { thr: -1 }, 1 / 60, flat);
  ok(earlyLoss > 0 && before - gentle.v > earlyLoss * 3,
    'a short brake tap builds less deceleration than a held pedal');
  const exitSpeed = classic.v;
  run(classic, { thr: 1 }, 0.1, env);
  ok(classic.brakePedal === 0 && classic.brakeSlip?.[1] > 0.2 && classic.brakeSlip[1] < 0.85 && classic.brakeRim[1] > 1,
    'a released front wheel spins back up progressively on the verge');
  run(classic, { thr: 1 }, 1.9, env);
  ok(classic.brakeSlip === null && classic.v > exitSpeed + 1 && Math.abs(classic.vl) < 0.6,
    'coming off the brake lets a locked tyre grip and accelerate out of the manoeuvre');
  for (const kind of ['car_e39', 'car_e60']) {
    const bend = run(entry(kind), { thr: -1, str: 0.7 }, 0.6, env);
    ok(bend.brakeSlip.every(r => r < 0.18) && bend.yaw > 0.13 && bend.x < -0.25 && bend.v < 13,
      kind + ' keeps the wheels rolling and steers under ABS on mixed ground');
  }
  for (const kind of ['car_vaz2107', 'car_e60']) {
    const stops = [30, 60, 120].map(fps => stop(rightOnGrass, { kind, fps }));
    ok(stops.every(r => Math.abs(r.distance - stops[1].distance) < 0.15 && Math.abs(r.c.yaw - stops[1].c.yaw) < 0.04),
      kind + ' has a consistent split-grip stopping distance and heading at 30, 60 and 120 fps');
  }
}

/* ---------- suspension, wheel loads and contact ---------- */
console.log('the suspension:');
{
  const s = CAR_SPEC.car_e60, hz = 120, load = c => c.loads.reduce((a, b) => a + b, 0);
  const kerb = { ground: (x, z) => x < 0 && z < -3 ? 0.12 : 0 };
  const slow = Object.assign(car('car_e60'), { v: 2.5 });
  let first = null;
  for (let i = 0; i < hz * 2 && !first; i++) {
    driveStep(slow, {}, 1 / hz, kerb);
    if (slow.wy[0] > 0) first = { y: slow.y, stroke: wheelStroke(slow, s, 0, slow.wy[0]), loads: [...slow.loads] };
  }
  ok(first && first.y < 0.012 && first.stroke > 0.09 && first.loads[0] > 2 * first.loads[1],
    'one front tyre takes a 12 cm kerb before the chassis rises', JSON.stringify(first));
  for (let i = 0; i < 22; i++) driveStep(slow, {}, 1 / hz, kerb);
  ok(slow.y > 0.015 && slow.pitch > 0.008 && slow.roll < -0.02 && !slow.air,
    'the chassis follows that corner in pitch and roll while the other wheels stay on the road', [slow.y, slow.pitch, slow.roll].map(f2).join());

  // A kerb hit fast: higher than the bump travel, crossed within one substep. Its top stands still: the car climbs it
  // and drives on, it is not thrown up at the speed of a ramp (it flew tens of metres: 15 cm at 120 km/h for the M5).
  const fastKerb = (kind, kmh, H, fps, yaw = 0) => {
    const c = Object.assign(car(kind), { v: kmh / 3.6, gear: 3, yaw }), env = { ground: (x, z) => (z < -10 ? H : 0) };
    let top = 0, air = 0;
    for (let i = 0; i < fps * 2; i++) { driveStep(c, { thr: 0.3 }, 1 / fps, env); top = Math.max(top, c.y - H); if (c.air) air += 1 / fps; }
    return { top, air, v: c.v * 3.6, z: c.z };
  };
  const kerbHits = [['car_e60', 100, 0.15, 60], ['car_e60', 120, 0.15, 144], ['car_e39', 160, 0.15, 60], ['car_e60', 130, 0.15, 30, 0.6],
    ['car_vaz2107', 90, 0.22, 30], ['car_uaz469', 120, 0.28, 60]].map(a => fastKerb(...a));
  ok(kerbHits.every(r => r.top < 0.05 && r.air === 0 && r.z < -30),
    'a kerb taller than the bump travel hit at 90–160 km/h is climbed, never a launch ramp',
    kerbHits.map(r => [r.top, r.air, r.v].map(f2).join('/')).join(', '));

  // The first 0.3 s, while the car is still pulling away.
  const overhang = { ground: (x, z) => z > 0 ? -1.5 : 0 };
  const rear = run(car('car_e60'), { thr: 1 }, 0.3, overhang);
  const four = run(car('car_uaz469'), { thr: 1 }, 0.3, overhang);
  ok(rear.loads[2] + rear.loads[3] === 0 && four.loads[2] + four.loads[3] === 0 && Math.abs(rear.v) < 0.01 && four.v > 0.2,
    'with the rear axle hanging free only the four-wheel-drive car can pull forward', [rear.v, four.v].map(f2).join());
  const oneLoose = { ground: (x, z) => x > 0 && z > 0 ? -1 : 0 };
  const shortPull = road => run(car('car_e60'), { thr: 1 }, 0.3, { ...oneLoose, road });
  const grass = shortPull(() => false), pavedBelowGap = shortPull((x, z) => x > 0 && z > 0), pavedUnderLoad = shortPull(x => x < 0);
  ok(grass.loads[3] === 0 && Math.abs(grass.v - pavedBelowGap.v) < 0.001 && pavedUnderLoad.v > grass.v + 0.08,
    'only paving underneath a loaded driven tyre increases traction', [grass.v, pavedBelowGap.v, pavedUnderLoad.v].map(f2).join());

  // Two 15% ramps meet in a rounded crest of vertical radius 24 m. Enter already travelling up the ramp.
  const hill = { ground: (x, z) => {
    const d = Math.abs(z), half = 3.6;
    return d < half ? -d * d / 48 : -0.15 * (d - half / 2);
  } };
  function crossCrest(speed, fps) {
    const c = Object.assign(car('car_e60'), { z: 12, v: speed / 3.6, gear: 2 });
    const heights = wheelSpots(c).map(p => hill.ground(...p));
    Object.assign(c, groundPose(s, heights)); c.vy = c.v * Math.tan(c.pitch);
    let flight = 0, gap = 0, landingLoad = 0;
    for (let i = 0; i < 8 * fps && c.z > -65; i++) {
      driveStep(c, {}, 1 / fps, hill);
      if (c.air) flight += 1 / fps;
      if (flight && !c.air) landingLoad = Math.max(landingLoad, load(c));
      gap = Math.max(gap, Math.min(...c.wy.map((y, k) => -wheelStroke(c, s, k, y) - s.droop)));
    }
    return { c, flight, gap, landingLoad };
  }
  const gentle = crossCrest(30, 60), fast = [30, 60, 120].map(fps => crossCrest(90, fps));
  ok(gentle.flight === 0 && gentle.gap === 0, 'at 30 km/h the springs follow the rounded crest');
  ok(fast.every(r => r.flight > 0.25 && r.flight < 2 && r.gap > 0.15 && r.landingLoad > 1.4 * 9.8 &&
    !r.c.air && r.c.loads.every(f => f > 0) && Math.abs(load(r.c) - 9.8) < 0.5),
    'at 90 km/h the car leaves the same crest, compresses on landing and recovers four loaded tyres',
    fast.map(r => [r.flight, r.gap, r.landingLoad, load(r.c)].map(f2).join('/')).join(', '));
  ok(Math.max(...fast.map(r => r.gap)) - Math.min(...fast.map(r => r.gap)) < 0.035 &&
    Math.max(...fast.map(r => r.flight)) - Math.min(...fast.map(r => r.flight)) < 0.065,
    'the flight agrees at 30, 60 and 120 frames per second');
  const landed = fast[1].c, entry = landed.v;
  const powered = run(structuredClone(landed), { thr: 1 }, 0.65, hill);
  run(landed, { thr: -1 }, 0.65, hill);
  ok(landed.v < entry - 4.5 && !landed.air, 'the brakes bite again after landing on the descent', [entry, landed.v].map(f2).join());
  ok(powered.v > entry + 1.5 && powered.loads.every(f => f > 0) && powered.slip < 0.15,
    'the driven tyres grip and pull again after landing', [entry, powered.v, powered.slip].map(f2).join());

  const falling = Object.assign(car('car_e60'), { y: 1.3, v: 12, vy: -1, gear: 1 });
  const coasting = run({ ...falling }, {}, 0.18, flat), braking = run({ ...falling }, { thr: -1, str: 1, hand: true }, 0.18, flat);
  ok(braking.air && load(braking) === 0 && Math.abs(braking.v - coasting.v) < 0.001 && Math.abs(braking.yaw) < 0.001 && braking.y < falling.y - 0.22,
    'without contact the brakes and steering cannot turn or slow the falling chassis');
  const spinning = run({ ...falling }, { thr: 1 }, 0.18, flat);
  ok(spinning.air && Math.abs(spinning.v - coasting.v) < 0.001 && spinning.rpm > coasting.rpm + 500 && braking.spinR === 0,
    'in flight the gas spins the driven wheels and the handbrake locks them independently of the chassis');
  const levelDrop = Object.assign(car('car_e60'), { y: 3 });
  let maxTilt = 0, bottomY = 0;
  for (let i = 0; i < hz * 3; i++) {
    driveStep(levelDrop, {}, 1 / hz, flat);
    maxTilt = Math.max(maxTilt, Math.abs(levelDrop.roll), Math.abs(levelDrop.pitch)); bottomY = Math.min(bottomY, levelDrop.y);
  }
  ok(maxTilt < 0.001 && Math.abs(bottomY + s.bump) < 0.002 && Math.abs(levelDrop.y) < 0.002,
    'a level landing reaches the bump stops evenly and settles without twisting', [maxTilt, bottomY, levelDrop.y].map(f2).join());
  const parked = Object.assign(braking, { roll: 0.12, v: 0, ax: 0, ay: 0 });
  let asleep = false;
  for (let i = 0; i < hz * 5 && !asleep; i++) asleep = settleParkedCar(parked, 1 / hz);
  ok(asleep && Math.abs(parked.y) < 0.005 && Math.abs(parked.roll) < 0.003 && parked.loads.every(f => f > 0),
    'an unoccupied car released above the road lands and settles at its ride height');
}

// Slide along a pavement with DSC off. Compare speeds in street axes even as the car starts to turn.
{
  const s = CAR_SPEC.car_e60;
  const drift = (vl, yaw, fps, height = 0.13, frontOnly = false) => {
    const c = Object.assign(car('car_e60'), { v: 17, vl, yaw, gear: 2 });
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), side = (x, z) => Math.sign(vl) * (fz * x - fx * z);
    const edge = s.track / 2 + 0.012;
    const ground = (x, z) => side(x, z) > edge && (!frontOnly || fx * x + fz * z > 0) ? height : 0;
    driveStep(c, { dsc: false, thr: 0.25 }, 1 / fps, { ground });
    const [vx, vz] = carVel(c);
    return { along: vx * fx + vz * fz, across: side(vx, vz), roll: Math.sign(vl) * c.rollRate, thud: c.kerb, turn: Math.abs(c.r), over: !!c.tumble };
  };
  for (const fps of [30, 60, 120, 144]) {
    const pair = drift(8, 0.53, fps), mirror = drift(-8, -0.53, fps), shallow = drift(4, 0.53, fps);
    ok(pair.across > 2.5 && pair.across < 5 && pair.along > 16.4 && pair.roll > 0.2 && !pair.over && pair.thud > 0.5,
      `two sidewalls catch the kerb, roll the body and leave speed along the street at ${fps} Hz`, JSON.stringify(pair));
    ok(Math.abs(pair.across - mirror.across) < 0.1 && Math.abs(pair.roll - mirror.roll) < 0.1 && Math.abs(pair.turn - mirror.turn) < 0.1,
      `either side gives the same knock at ${fps} Hz`, JSON.stringify(mirror));
    ok(shallow.across > 1 && shallow.across < 3 && shallow.along > 16.4 && shallow.thud > 0.25 && shallow.thud < pair.thud,
      `the edge is still felt 13 degrees off parallel at ${fps} Hz`, JSON.stringify(shallow));
  }
  const one = drift(8, 0, 120, 0.13, true), both = drift(8, 0, 120), low = drift(8, 0, 120, 0.025);
  ok(one.across > both.across + 1 && one.roll < both.roll, 'one tyre catches less of a slide than both on that side');
  ok(!low.thud && low.across > 7.5, 'a lowered kerb leaves the slide alone');
  ok(drift(21, 0.53, 30).over, 'a fast broadside slide still trips over a kerb crossed in one long substep');

  const skim = Object.assign(car('car_e60'), { v: 18, yaw: 1.4, gear: 2 });
  const edgeZ = Math.min(...wheelSpots(skim).map(p => p[1])) - 0.01;
  const [vx, vz] = carVel(skim);
  driveStep(skim, {}, 1 / 120, { ground: (x, z) => z < edgeZ ? 0.13 : 0 });
  const [afterX, afterZ] = carVel(skim);
  ok(skim.kerb > 0.3 && afterZ - vz > 0.5 && Math.abs(afterX - vx) < 0.2,
    'with DSC on a tyre grazing the edge at ten degrees feels the kerb across the street');

  // Saules iela: a narrow strip at ground level between the raised asphalt and the pavement.
  const gutter = Object.assign(car('car_e60'), { v: 13, vl: 11, y: 0.021, gear: 2 });
  const road = { ground: x => -x > s.track / 2 + 0.12 ? 0.13 : -x > s.track / 2 + 0.01 ? 0 : 0.021 };
  driveStep(gutter, { dsc: false }, 1 / 120, road);
  const light = gutter.loads[0] + gutter.loads[2] === 0;
  driveStep(gutter, { dsc: false }, 1 / 120, road);
  ok(light && gutter.kerb > 0.5 && gutter.vl < 7, 'a gutter briefly unloads both tyres without hiding the kerb');

  // The wheel leaves the top first. Sound and camera follow the tyre taking load on the lower surface.
  const fall = Object.assign(car('car_e60'), { v: 12, gear: 2 }), thuds = [];
  for (let i = 0; i < 36; i++) {
    driveStep(fall, {}, 1 / 60, { ground: (x, z) => z < -1.5 ? -0.13 : 0 });
    if (fall.kerb) thuds.push([i, fall.loads[0], fall.loads[2]]);
  }
  ok(thuds.length === 2 && thuds[0][0] > 1 && thuds[0][1] > 0 && thuds[1][0] > thuds[0][0] + 8 && thuds[1][2] > 0 && !fall.strike,
    'dropping off a kerb gives one thud per axle on contact, without a tyre strike', JSON.stringify(thuds));
  const ramp = Object.assign(car('car_e60'), { v: 26, gear: 3 });
  let thud = 0;
  for (let i = 0; i < 30; i++) {
    driveStep(ramp, {}, 1 / 60, { ground: (x, z) => Math.max(0, 0.13 - Math.abs(z + 4) * 0.35), bumps: true });
    thud = Math.max(thud, ramp.kerb);
  }
  ok(!thud && !ramp.strike, 'a smooth ramp up and down and the road texture give no kerb thud');
}

// The wheel hubs in the chassis frame, also for a spectator who gets no tumble flag.
{
  const c = car('car_uaz469'), S = CAR_SPEC[c.kind], r = S.wheelR, dt = 1 / 60;
  const wheels = [0, 1, 2, 3].map(i => ({ position: { x: (i < 2 ? 1 : -1) * S.wb / 2, y: r, z: (i % 2 ? 1 : -1) * S.track / 2 }, rotation: {} }));
  Object.assign(c, { parts: { wheels }, steer: 0.3, wheelSpin: [1, 2, 3, 4], wy: [0.1, 0, 0, -1] });
  const draw = roll => { c.roll = roll; placeWheels(c, dt, 0, Math.cos(roll), Math.sin(roll)); };
  const fixed = () => wheels.every(w => w.position.y === r);
  draw(0);
  ok(wheels[0].position.y === r + 0.1 && wheels[3].position.y === r - S.droop, 'a kerb lifts one hub, a wheel over a drop hangs at full travel');
  draw(0.89);
  ok(wheels.every(w => Math.abs(w.position.y - r) < 0.002), 'as a side drops over a ledge the wheels ease into the arches before the roll');
  c.tumble = true; c.y = 1;
  draw(0.1);
  ok(fixed() && wheels[0].rotation.y === c.steer && wheels[3].rotation.z === -4, 'a tripped car keeps the rims turning at their hubs even near upright');
  c.tumble = false; c.buf = [{}];
  for (const roll of [Math.PI / 2 - 0.01, Math.PI / 2, Math.PI / 2 + 0.01, Math.PI]) {
    draw(roll);
    ok(fixed(), 'the ground cannot move the hubs of a remote car at ' + roll + ' radians');
  }
  c.viewRollSpeed = 5;
  for (const sign of [-1, 1]) {
    let steady = true;
    for (let deg = 60; deg <= 540; deg += 5) {
      draw(sign * deg * Math.PI / 180);
      steady &&= fixed();
    }
    ok(steady, 'a remote car keeps all four hubs through consecutive rolls, direction ' + sign);
  }
  c.viewRollSpeed = 0.9; draw(0.1);
  ok(fixed(), 'a car being put upright still holds the hubs clear of the road');
  c.y = 0; c.viewRollSpeed = 0; draw(0);
  ok(wheels[0].position.y > r && wheels[0].position.y < r + 0.1, 'wheel travel returns gradually on landing');
  for (let i = 0; i < 12; i++) draw(0);
  ok(wheels[0].position.y === r + 0.1 && wheels[3].position.y === r - S.droop, 'each wheel follows its own ground again');
}

/* ---------- the engine, the jumps, the kerbs and the rollover ---------- */
console.log('the engine, the jumps, the kerbs and the rollover:');
{
  const at = (kind, more) => ({ kind, x: 0, y: 0, z: 0, yaw: 0, v: 0, crew: 1, gear: 2, ...more }), D = 1 / 60;
  // the revs have a flywheel: they run up and down, they do not jump
  const c = at('car_vaz2107', { gear: 0 }); let was = 0, up = 0, shifts = 0, gear = 0;
  for (let t = 0; t < 14; t += D) { driveStep(c, { thr: 1 }, D, flat); if (was) up = Math.max(up, (c.rpm - was) / D); if (c.gear !== gear) shifts++; gear = c.gear; was = c.rpm; }
  ok(shifts >= 2 && up < 1.3 * CAR_SPEC.car_vaz2107.fly, 'the revs never jump up, at the start or at a change', f2(up) + ' rpm/s');
  // from ahead to reverse there is a stand on the brake
  const r = at('car_vaz2107', { v: 8, gear: 1 }); let stood = 0, back = false;
  for (let t = 0; t < 6 && !back; t += D) { driveStep(r, { thr: -1 }, D, flat); if (Math.abs(r.v) < 0.1) stood += D; if (r.v < -0.5) back = true; }
  ok(back && stood > 0.3 && stood < 0.9, 'the brake held to the stop, a moment, then the reverse', f2(stood) + ' s');
  // a turbo fills a moment after the pedal
  const q = at('car_quattro', { v: 14, gear: 1 }); run(q, { thr: 0 }, 0.5, flat); const pull = []; for (let i = 0; i < 60; i++) { driveStep(q, { thr: 1 }, D, flat); pull.push(q.boost); }
  ok(pull[6] < 0.3 && pull[59] > 0.7, 'the turbo of the Quattro wakes up late', f2(pull[6]) + ' → ' + f2(pull[59]));

  // a rampart: 30° up, a crown of 4 m, 30° down. The climb is paid with the speed: no flight higher than the speed allows
  const mound = (x, z) => { const d = -z - 12, H = 5, L = H / 0.58; return d < 0 ? 0 : d < L ? d * 0.58 : d < L + 4 ? H : Math.max(0, H - (d - L - 4) * 0.58); };
  for (const [kind, kmh, most] of [['car_vaz2107', 50, 0.6], ['car_vaz2107', 70, 2], ['car_uaz469', 70, 2.5], ['car_e60', 90, 4.5]]) {
    const j = at(kind, { v: kmh / 3.6, gear: 1 }), E = v => v * v / 2, g = 9.81; let high = 0, worst = 0;
    const e0 = E(j.v);
    for (let t = 0; t < 4; t += D) { driveStep(j, {}, D, { ground: mound, road: () => 0 }); high = Math.max(high, j.y - 5); worst = Math.max(worst, E(Math.hypot(j.v, j.vl, j.vy)) + g * j.y - e0); }
    ok(high < most, `${kind} over a rampart at ${kmh} km/h: no higher than ${most} m over its crown`, f2(high));
    ok(worst < 0.06 * e0 + 4, `${kind} at ${kmh}: the climb gives no energy from nothing`, f2(worst) + ' of ' + f2(e0));
  }

  // a kerb of 15 cm: met square it takes some of the speed, grazed almost none; the car drives on either way
  const kerb = (a, kind = 'car_vaz2107') => { const k = at(kind, { v: 17, yaw: a, gear: 2 }), edge = { ground: (x, z) => (z < -6 ? 0.15 : 0), road: () => 1 }; let least = 99; const free = at(kind, { v: 17, gear: 2 }); for (let t = 0; t < 1.2; t += D) { driveStep(k, {}, D, edge); driveStep(free, {}, D, flat); least = Math.min(least, Math.hypot(k.v, k.vl)); } return [Math.hypot(free.v, free.vl) - Math.hypot(k.v, k.vl), k, least]; };
  const [square, k0] = kerb(0), [graze, k1] = kerb(1.3);
  ok(square > 0.3 && square < 5 && k0.v > 10, 'a kerb met square costs speed, not the drive', f2(square) + ' m/s');
  ok(graze < square, 'grazed it costs less', f2(graze) + ' m/s'); ok(!k0.tumble && !k1.tumble, 'and nobody rolls over it');

  // the rollover: the faster it is thrown sideways onto a kerb, the more it turns and the farther it goes; then it stands up
  const trip = (kind, v) => { const o = at(kind, { v: 6, vl: -v }), edge = { ground: x => (x > 3 ? 0.15 : 0), road: () => 1 }; let turned = 0, last = 0, slam = 0, scrape = 0, bad = false, t = 0;
    for (; t < 14; t += D) { driveStep(o, {}, D, edge); const d = Math.atan2(Math.sin(o.roll - last), Math.cos(o.roll - last)); if (o.tumble && !o.up) turned += Math.abs(d); last = o.roll; if (o.slam) { slam = Math.max(slam, o.slam[3]); o.slam = null; } scrape = Math.max(scrape, o.scrape || 0); if (![o.x, o.y, o.z, o.roll, o.v].every(Number.isFinite)) bad = true; if (!o.tumble && turned > 0.5) break; }
    return { turned: turned / 6.283, x: o.x, slam, scrape, bad, t, o }; };
  for (const kind of ['car_vaz2107', 'car_uaz469', 'car_e60']) {
    const slow = trip(kind, 14), fast = trip(kind, 24);
    ok(fast.turned > 0.8 && fast.turned < 5 && fast.turned > slow.turned, `${kind}: thrown on a kerb at 85 km/h it rolls right over, at 50 less`, f2(slow.turned) + ' / ' + f2(fast.turned));
    ok(fast.x > 8 && fast.x < 60 && fast.slam > 2 && fast.scrape > 3, `${kind}: its metal strikes and scrapes along the road`, [fast.x, fast.slam, fast.scrape].map(f2).join());
    ok(!fast.bad && !fast.o.tumble && Math.abs(fast.o.roll) < 0.1 && fast.t < 13, `${kind}: and is put back on its wheels`, f2(fast.t) + ' s');
  }
  // on its side on a bank it slides and rolls down it, not hung there
  const s0 = { ground: x => Math.max(-8, Math.min(0, -0.7 * x)), road: () => 0 }, b = at('car_vaz2107', { x: 1, y: -0.2, roll: 1.5, vl: -2, tumble: true }); run(b, {}, 2, s0);
  ok(b.x > 3, 'on its side on a steep bank it goes down it', f2(b.x));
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
  ok(!b.drive && !car0.driver, 'another player does not get in from 20 m away');
  msg(A, { t: 'enter' });
  ok(!a.drive, 'not from 14 m away');
  for (let x = 4; x <= 12; x += 4) { clock += 500; msg(A, { t: 'state', x, y: 1.7, z: 0, yaw: 0, pitch: 0 }); }
  msg(A, { t: 'enter' });
  const [sx, , sz] = seatOf(car0);
  ok(a.drive === car0 && car0.driver === a.id && A.last('car').c[8] === a.id && Math.abs(a.x - sx) < 0.01 && Math.abs(a.z - sz) < 0.01, 'in at the door: the driver sits in the car', JSON.stringify(A.last('car')));
  clock += 500; msg(A, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [14, 0, -10, 0, 0, 0, 20, 0] });
  ok(car0.z === -10 && Math.abs(a.z - seatOf(car0)[2]) < 0.01, 'the driver\'s state moves the car, and him with it, whatever his own x and z say', f2(car0.z) + ' / ' + f2(a.z));
  const snap = () => wait(1000 / 15 + 20);
  const brakes = (...code) => {
    clock += 150; msg(A, { t: 'state', h: 1.1, c: [14, 0, -10, 0, 0, 0, 12, 0, 0, null, ...code] });
  };
  brakes(0xf1f1); await snap();
  ok(B.last('snap')?.c?.[0][10] === 0xf1f1, 'a spectator receives the slip of all four braking wheels in order');
  brakes(0); await snap();
  ok(B.last('snap')?.c?.[0][10] === 0, 'a rolling wheel on every corner is a valid brake sample');
  brakes(); await snap();
  ok(B.last('snap')?.c?.[0].length === 10 && car0.brakeCode === null, 'a legacy or coasting state clears the last brake sample');
  brakes(0x10000);
  ok(car0.brakeCode === null, 'out-of-range wheel slips are discarded');
  brakes(null, 0x3c); await snap();
  ok(B.last('snap')?.c?.[0][10] === null && B.last('snap')?.c?.[0][11] === 0x3c, 'a spectator receives the slip of each driven rear tyre without a brake sample');
  brakes(null, 0x100);
  ok(car0.spinCode === null, 'an out-of-range rear tyre slip is discarded');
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
  a.hp = 100;   // he stood on from 54 km/h between two states: a crash (tools/crew-test.mjs)
  ok(shoot(dy - 0.45) && a.hp < 100 && a.hp > 80, 'the door takes half of a bullet at the driver\'s chest', String(a.hp));
  a.hp = 1000;   // a headshot kills now (combat.mjs: the heads ~5× the body): a tough driver, so the drive goes on
  ok(shoot(dy - 0.05) && a.hp < 1000 && C.last('hit').head, 'the side window lets one through to his head', String(a.hp));
  a.hp = 100;
  // out, and the car stays
  clock += 300; msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, c: [14, 0.65, -21, 0, 0, 0, 0, 0, 0, [0.13, 0, 0.13, 0], 0xffff] });
  msg(A, { t: 'exit', x: 12.5, y: 1.7, z: -20.8 });
  ok(!a.drive && !car0.driver && a.x === 12.5 && A.last('car').c[8] === 0 && g.cars.size === 1, 'out at his door: the car stands where it stopped', JSON.stringify(A.last('car')));
  ok(car0.brakeCode === null && car0.spinCode === null, 'parking clears wheel locks and spin before the next driver update');
  for (let i = 0; i < 20 && car0.wy; i++) { clock += 180; await snap(); }
  const resting = C.last('car').c;
  ok(!car0.wy && Math.abs(car0.y - 0.065) < 0.005 && car0.roll < -0.07 && Math.abs(resting[3] - car0.y) < 0.006 && Math.abs(resting[7] - car0.roll) < 0.002,
    'the server settles the released car on the kerb, then broadcasts the resting collision pose', JSON.stringify(resting));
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

// an empty car shoved by another's car and dented: the driver's page reports, the others are told, a late page dents it alike
{
  let clock = 3e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'shove' });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Таран', car: 'car_uaz469', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Хозяин', car: 'car_vaz2107', x: 6, z: 0, yaw: 0 });
  msg(C, { t: 'join', name: 'Зритель', x: 0, z: 20, yaw: 0 });
  const a = A.handle.player, b = B.handle.player;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(B, { t: 'state', x: 6, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(A, { t: 'park', x: 2, y: 0, z: 0, yaw: 0 }); msg(B, { t: 'park', x: 9, y: 0, z: 0, yaw: 0 });
  msg(A, { t: 'enter' });
  const his = g.cars.get(b.id);
  msg(B, { t: 'shove', id: a.id, c: [3, 0, 0, 0, 0, 0] });
  ok(a.drive && his && !his.driver && g.cars.get(a.id).x === 2, 'only a driver shoves a car');
  const seen = C.all('car').length, own = A.all('car').length;
  msg(A, { t: 'shove', id: b.id, c: [10.5, 0, 0.4, 0.3, 0, 0] });
  ok(his.x === 10.5 && his.yaw === 0.3 && C.all('car').length === seen + 1 && C.last('car').c[2] === 10.5 && A.all('car').length === own,
    'an empty car shoved by a driver moves; the others are told, not the one who shoved it', JSON.stringify(C.last('car').c));
  msg(A, { t: 'shove', id: b.id, c: [30, 0, 0, 0, 0, 0] });
  ok(his.x === 10.5, 'a shove of more than a few metres at once is refused');
  msg(A, { t: 'dent', id: b.id, d: [1.8, 0.3, -1, 0, 14], dmg: 0.12 });
  ok(his.dmg === 0.12 && his.dents.length === 1 && C.last('dent')?.id === b.id && C.last('dent').d[4] === 14, 'a dent is kept and told to the others', JSON.stringify(C.last('dent')));
  const D = seat(g, conn()); msg(D, { t: 'join', name: 'Поздний', x: 0, z: 20, yaw: 0 });
  const late = D.last('hello').cars.find(c => c[0] === b.id);
  ok(late && late[9] === 0.12 && late[10].length === 1, 'a page that comes later gets the damage with the car', JSON.stringify(late));
  g.stop();
}

// two driven cars that meet on the server: both are told the knock, nobody is put back
{
  let clock = 4e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'meet' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'А', car: 'car_vaz2107', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Б', car: 'car_uaz469', x: 0, z: -8, yaw: Math.PI });
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(B, { t: 'state', x: 0, y: 1.7, z: -8, yaw: Math.PI, pitch: 0 });
  msg(A, { t: 'park', x: 0, y: 0, z: 0, yaw: 0 }); msg(B, { t: 'park', x: 0, y: 0, z: -8, yaw: Math.PI });
  msg(A, { t: 'enter' });
  clock += 400; msg(B, { t: 'enter' });
  clock += 200; msg(B, { t: 'state', h: 1.1, c: [0, 0, -3.5, Math.PI, 0, 0, 0, 0] });
  clock += 200; msg(A, { t: 'state', h: 1.1, c: [0, 0, -0.3, 0, 0, 0, 14, 0, 0, null, null, null, 0, 0] });
  const ba = A.last('bump'), bb = B.last('bump');
  ok(ba && bb && ba.d[1] > 5 && bb.d[1] < -5 && Math.abs(ba.d[1] * CAR_SPEC.car_vaz2107.mass + bb.d[1] * CAR_SPEC.car_uaz469.mass) < 20 && ba.id === B.handle.player.id,
    'two driven cars that meet: each is told its share of the knock, by the weights', JSON.stringify([ba, bb]));
  ok(!A.last('correct') && !B.last('correct'), 'and neither is put back');
  clock += 100; msg(A, { t: 'state', h: 1.1, c: [0, 0, -0.3, 0, 0, 0, 14, 0, 0, null, null, null, 0, 0] });
  ok(A.all('bump').length === 1, 'one meeting is told once');
  g.stop();
}

// a car let go on the move: the page of the one who drove it takes it to its stop
{
  let clock = 6e6;
  const g = createGame({ world: { ...flatWorld(), ground: () => -16 }, area: { cx: 0, cz: 0 }, now: () => clock, name: 'let go' });   // a bridge: the server's ground is the river's
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Водитель', car: 'car_e39', x: 0, z: 0, yaw: 0 }); msg(B, { t: 'join', name: 'Пассажир', x: 0, z: 1, yaw: 0 }); msg(C, { t: 'join', name: 'Прохожий', x: 1.6, z: -40, yaw: 0 });
  const [a, b, w] = [A, B, C].map(c => c.handle.player), at = (c, x, z) => msg(c, { t: 'state', x, y: 1.7, z, yaw: 0, pitch: 0 });
  at(A, 0, 0); at(B, 0, 1); at(C, 1.6, -40); msg(A, { t: 'park', x: 2, y: 0, z: 0, yaw: 0 }); msg(A, { t: 'enter' }); msg(B, { t: 'enter', id: a.id, s: 1 });
  const car = g.cars.get(a.id), wy = [0, 0, 0, 0];
  for (let i = 1; i <= 4; i++) { clock += 200; msg(A, { t: 'state', h: 1.1, c: [2, 0, -3 * i, 0, 0, 0, 15, 0, 0, wy] }); }
  msg(A, { t: 'exit', x: 0.5, y: 1.7, z: -12 });
  ok(!car.driver && car.by === a.id && car.v === 15 && B.last('car').c[15] === a.id, 'a car let go on the move keeps its speed, held by the page of its driver', JSON.stringify(B.last('car').c));
  const seen = B.all('car').length, z0 = car.z;
  for (let i = 1; i <= 8; i++) { clock += 100; msg(A, { t: 'shove', id: a.id, c: [2, 0, z0 - 1.4 * i, 0, 0, 0, 14, 0, 0, wy] }); }
  ok(Math.abs(car.z - z0 + 11.2) < 1e-9 && b.ride === car && Math.abs(b.z - seatOf(car, 1)[2]) < 0.01 && B.all('car').length === seen, 'he takes it on, the passenger goes with it; on the move it is told by the snapshots', f2(car.z));
  msg(B, { t: 'shove', id: a.id, c: [2, 0, car.z - 2, 0, 0, 0, 14, 0, 0, wy] });
  ok(Math.abs(car.z - z0 + 11.2) < 1e-9, 'nobody else moves it');
  w.protectUntil = 0; w.hp = 100;
  for (let i = 9; i <= 22 && w.hp === 100; i++) { clock += 100; msg(A, { t: 'shove', id: a.id, c: [2, 0, z0 - 1.4 * i, 0, 0, 0, 14, 0, 0, wy] }); }
  ok(w.hp < 100, 'it runs over who stands in its way', String(w.hp));
  clock += 100; msg(A, { t: 'shove', id: a.id, c: [2, 0, car.z - 0.1, 0, 0, 0, 0, 0, 0, wy] });
  ok(!car.by && B.last('car').c[4] === +car.z.toFixed(2) && !B.last('car').c[15], 'and tells where it stopped');
  for (let i = 0; i < 30 && car.wy; i++) { clock += 100; await wait(55); }
  ok(!car.wy && Math.abs(car.y) < 0.02, 'on a bridge it stands on the deck, not on the river under it', f2(car.y));
  // the page gone: it stops where it was
  Object.assign(car, { by: 999, byT: clock, v: 10, wy: null }); clock += 100; await wait(120);
  ok(!car.by && car.v === 0 && Math.abs(car.y) < 0.1, 'left by a page that is gone it stands where it was', f2(car.y));
  g.stop();
}

// the seats: as many people as the car has places, everybody in anybody's car
for (const kind of CAR_KINDS) {
  const S = CAR_SPEC[kind], c = { kind, x: 3, y: 1, z: -7, yaw: 0.7, pitch: 0, roll: 0 };
  const seats = { car_m3: 4, car_quattro: 2, car_impreza: 2, car_outlander: 2 }[kind] || 5;   // the M3 is a coupe of four, the rally cars have a cage behind, a quad is sat on astride, one behind the other
  const all = Array.from({ length: S.pass.length + 1 }, (_, i) => seatOf(c, i));
  ok(S.pass.length === seats - 1 && all.every(([x, y, z]) => { const [lx, lz] = toLocal(c, x, z); return lx > S.x0 + 0.5 && lx < 0.2 && Math.abs(lz) < S.hw - 0.2 && y - c.y > S.belt && (S.saddle ? y - c.y > S.h + 0.4 && y - c.y < S.h + 0.6 : y - c.y < S.h - 0.2); })
    && all.every((a, i) => all.every((b, k) => i === k || Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.3)), kind + ': ' + seats + ' seats apart from each other, the eyes ' + (S.saddle ? 'over the handlebar' : 'in the windows under the roof'));
  ok(S.pass.every((p, k) => exitSpots(c, k + 1)[0].every((v, i) => Math.abs(v - toWorld(c, p[0], (S.hw + 0.65) * (p[2] > 0 ? 1 : -1))[i]) < 1e-9 || !p[2])), kind + ': each passenger gets out at his own side');
}
{
  let clock = 5e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'seats' });
  const names = ['Хозяин', 'Друг', 'Чужой', 'Третий', 'Четвёртый', 'Лишний'], C = names.map(() => seat(g, conn()));
  C.forEach((c, i) => { msg(c, { t: 'join', name: names[i], car: i ? undefined : 'car_e39', x: 0, z: i, yaw: 0 }); msg(c, { t: 'state', x: 0, y: 1.7, z: i - 2, yaw: 0, pitch: 0 }); });
  const P = C.map(c => c.handle.player), [own, friend] = P;
  msg(C[0], { t: 'park', x: 2, y: 0, z: 0, yaw: 0 });
  const car = g.cars.get(own.id), drive = (c, z, v) => { clock += 200; msg(c, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, c: [2, 0, z, 0, 0, 0, v, 0] }); };
  msg(C[1], { t: 'enter', id: own.id, s: 0 });
  ok(friend.drive === car && car.driver === friend.id, 'the wheel of a car is open to everybody, not only its owner');
  C.slice(2).forEach(c => msg(c, { t: 'enter', id: own.id, s: 0 })); msg(C[0], { t: 'enter' });
  const inside = P.filter(p => p.drive === car || p.ride === car);
  ok(inside.length === 5 && new Set([car.driver, ...car.riders]).size === 5 && !own.ride && !own.drive, 'five get in, each to a seat of his own; the sixth finds no place, though the car is his', JSON.stringify([car.driver, car.riders]));
  ok(JSON.stringify(C[5].last('riders')) === JSON.stringify({ t: 'riders', id: own.id, r: car.riders }), 'everybody is told who sits where');
  drive(C[1], -10, 20);
  const at = (p, i) => { const s = seatOf(car, i); return Math.hypot(p.x - s[0], p.y - s[1], p.z - s[2]) < 0.01; };
  ok(car.z === -10 && car.riders.every((id, k) => at(P.find(p => p.id === id), k + 1)), 'the passengers go with the car');
  clock += 50; msg(C[2], { t: 'state', x: 40, y: 1.7, z: 40, yaw: 1, pitch: 0, h: 1.1 });
  ok(at(P[2], car.riders.indexOf(P[2].id) + 1) && P[2].yaw === 1, 'a passenger looks where he wants, but sits where his seat is, whatever place his page tells');
  // the guns: the passengers shoot, the driver does not
  const nades = friend.nades; msg(C[1], { t: 'shoot', w: 0, rays: [[0, 0, -1]] }); msg(C[1], { t: 'throw', dx: 0, dy: 0, dz: -1 });
  ok(!C[0].all('shot').length && friend.nades === nades, 'no gun and no grenade at the wheel');
  for (let i = 0; i < 4; i++) { drive(C[1], -12 - 4 * i, 20); C.slice(2).forEach(c => msg(c, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, w: 0 })); }   // past the spawn protection, at 72 km/h
  clock += 3000; P.forEach(p => { p.hp = 100; p.protectUntil = 0; });
  for (let i = 0; i < 2; i++) { drive(C[1], -28, 0); C.slice(2).forEach(c => msg(c, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, w: 0 })); }
  const gunner = P.find(p => p.ride && car.riders.indexOf(p.id) === 1), gc = C[P.indexOf(gunner)];   // behind the driver
  Object.assign(own, { x: 40, z: -28, y: 1.7, eye: 1.7, hp: 100, protectUntil: 0, hist: [] });
  const [gx, gy, gz] = seatOf(car, 2), to = [own.x - gx, own.y - 0.5 - gy, own.z - gz], tl = Math.hypot(...to), crew = P.filter(p => p.drive || p.ride);
  msg(gc, { t: 'shoot', w: 0, rays: [to.map(v => v / tl)] }); clock += 200; g.stepBullets();
  ok(C[0].last('shot')?.id === gunner.id && own.hp < 100, 'a passenger shoots: across the car, out of the far window, and hits', JSON.stringify([C[0].last('shot'), own.hp]));
  ok(crew.every(p => p.hp === 100), 'the shots out of a car pass by those who sit in it');
  drive(C[1], -32, 20); msg(gc, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, w: 0 });
  drive(C[1], -36, 20); msg(gc, { t: 'state', x: 0, y: 1.1, z: 0, yaw: 0, pitch: 0, h: 1.1, w: 0 });
  gunner.rtt = 0; msg(gc, { t: 'shoot', w: 0, rays: [[1, 0, 0]] });
  const left = C[0].last('shot').o[2] - seatOf(car, 2)[2];
  ok(left > 2 && left < 2.8, 'his shot leaves the place where he saw himself, 120 ms back on the road', f2(left) + ' m behind');
  const had = gunner.nades; msg(gc, { t: 'throw', dx: 0, dy: 0, dz: -1 });
  ok(gunner.nades === had - 1 && C[0].last('nade')?.by === gunner.id, 'and throws a grenade');
  const nade = C[0].last('nade').p[2]; for (let i = 0; i < 12; i++) { clock += 25; g.stepNades(); }
  ok(nade < seatOf(car, 2)[2] && !C[0].all('nbounce').length, 'which does not bounce off the driver before him');
  for (let z = -30; z <= -10; z += 5) drive(C[1], z, 20); clock += 6000; P.forEach(p => { p.hp = 100; }); Object.assign(own, { x: 0, y: 1.7, z: -2 });
  msg(C[1], { t: 'seat', s: 3 }); ok(friend.drive === car, 'the driver does not leave the wheel at 72 km/h');
  const [px, , pz] = seatOf(car, car.riders.indexOf(P[2].id) + 1); clock += 100;
  msg(C[2], { t: 'exit', x: px + 1.5, y: 1.7, z: pz + 6 });
  ok(!P[2].ride && P[2].z === pz + 6 && !car.riders.includes(P[2].id) && car.v === 20 && car.driver === friend.id, 'a passenger jumps out on the move, the car goes on');
  drive(C[1], -12, 0); Object.assign(P[2], { x: 60, z: 60 });
  msg(C[0], { t: 'state', x: 0, y: 1.7, z: -8, yaw: 0, pitch: 0 }); clock += 3000; msg(C[0], { t: 'state', x: 0, y: 1.7, z: -11, yaw: 0, pitch: 0 }); msg(C[0], { t: 'enter', id: own.id });
  ok(own.ride === car, 'the owner takes the place that has come free');
  const was = car.riders.indexOf(own.id); friend.hp = 1; msg(C[1], { t: 'exit', x: 0.5, y: 1.7, z: -12 }); msg(C[0], { t: 'seat', s: 0 });
  ok(own.drive === car && !own.ride && car.driver === own.id && !car.riders[was] && C[5].last('car').c[8] === own.id, 'the driver out, a passenger moves over to the wheel');
  msg(C[0], { t: 'seat', s: 1 + was }); msg(C[0], { t: 'park', x: 3, y: 0, z: -8, yaw: 0 });
  ok(own.ride === car && !car.driver && car.x === 2, 'and back again; a car with somebody in it is not brought anew');
  C[0].handle.close();
  ok(g.cars.has(own.id) && car.riders.filter(Boolean).length === 3, 'the owner leaves the fight: the car stays with those who sit in it');
  P.forEach((p, i) => { if (p.ride) msg(C[i], { t: 'exit', x: 0.4, y: 1.7, z: -12 }); });
  ok(!g.cars.size && C[1].last('carGone')?.id === own.id, 'and goes when the last of them is out');
  g.stop();
}

/* ---------- 4. the water ---------- */
console.log('the water:');
{
  const pond = [{ rings: [Float32Array.from([0, 0, 40, 0, 40, 40, 0, 40])] }], G = shoreGrid(pond);
  const d = [[1, 20], [3, 20], [20, 20]].map(([x, z]) => bedDepth(shoreDist(G, x, z)));
  ok(d[0] < 1 && d[1] > d[0] && d[1] < 2 && d[2] >= 4.4, 'the bed deepens off the bank: a shelf to wade, then deep water', d.map(f2).join(' / '));
  const S = CAR_SPEC.car_vaz2107, c = { kind: 'car_vaz2107', x: 20, y: 0, z: 20, yaw: 0, pitch: 0, roll: 0, v: 3, vl: 0, r: 0, vy: 0, pitchRate: 0, rollRate: 0, ax: 0, ay: 0, wy: [-4.5, -4.5, -4.5, -4.5], air: false };
  const dt = 1 / 60; let t = 0, vMin = 0, floatSub = 0, lowest = 0;
  for (; t < 4; t += dt) { settleParkedCar(c, dt); waterStep(c, dt, 0, true); }
  floatSub = c.sub;
  ok(floatSub > 0.25 && floatSub < 0.75 && c.air && c.y + S.h > 0, 'a car driven into deep water floats at first, the water at its sills', f2(floatSub) + ' sub, y ' + f2(c.y));
  ok(Math.abs(c.v) < 0.5 && c.pitch < -0.05, 'the water stops it and its nose goes down', f2(c.v) + ' m/s, pitch ' + f2(c.pitch));
  for (; t < 60 && (c.air || Math.abs(c.vy) > 0.01); t += dt) { settleParkedCar(c, dt); waterStep(c, dt, 0, true); vMin = Math.min(vMin, c.vy); lowest = Math.min(lowest, c.y); }
  ok(c.flood > 0.6 && c.sub === 1 && Math.abs(c.y + 4.5) < 0.2 && !c.air, 'it fills, goes under and lies on the bed', f2(c.y) + ' after ' + f2(t) + ' s, flood ' + f2(c.flood));
  ok(t > 10 && vMin > -2.5, 'it goes down slowly, braked by the water', f2(t) + ' s, fastest ' + f2(vMin) + ' m/s');
  ok(c.sub > WATER_CAR.stall, 'its engine is under the water');
  const dry = { kind: 'car_vaz2107', y: 0, v: 5 };
  ok(waterStep(dry, dt, null, true) === 0 && dry.v === 5, 'on dry land the water does nothing');
}
{
  let clock = 1e6;
  const world = { ...flatWorld(), water: x => x < -20 ? 0 : null, waterDepth: x => x < -20 ? 4.5 : 0 };
  const g = createGame({ world, area: { cx: 0, cz: 0 }, now: () => clock, name: 'water' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Водитель', car: 'car_vaz2107', x: 0, z: 0, yaw: 0 });
  const a = A.handle.player;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(A, { t: 'park', x: 10, y: 0, z: 0, yaw: 0 });
  const car = g.cars.get(a.id);
  msg(A, { t: 'park', x: 0, y: 0, z: 10, yaw: 0 });
  ok(car.x === 10, 'a car on dry ground is not replaced');
  car.y = 6; car.x = 0;
  msg(A, { t: 'enter' });
  ok(!a.drive, 'a driver under a span cannot enter the car parked above');
  car.x = -40;
  msg(A, { t: 'park', x: 0, y: 0, z: 10, yaw: 0 });
  ok(car.x === -40, 'a car on the deck over deep water stays parked');
  car.y = -4.5;   // driven into the river, gone down
  msg(A, { t: 'park', x: 0, y: 0, z: 10, yaw: 0 });
  ok(car.x === 0 && car.z === 10 && A.last('car').c[2] === 0, 'a car lying under the water is replaced by a new one beside its owner', JSON.stringify(A.last('car').c));
  g.stop();
}

console.log('the crew, the wear and the run-over:');
{
  const once = Object.assign(car(), { v: 15 }); hitBodyOnce(once, 7, 0, -1.2, 1000); const after = once.v;
  hitBodyOnce(once, 7, 0, -1.2, 1400);
  ok(after < 14.5 && once.v === after, 'the same body slows the car once in 0.9 s', f2(after) + ' / ' + f2(once.v));
  const meetA = Object.assign(car(), { v: 12, z: 0, yaw: 0 }), meetB = Object.assign(car('car_uaz469'), { x: 0, z: -3.6, yaw: Math.PI, v: 0 });
  ok(carsMeet(meetA, meetB), 'two car boxes that overlap are a meeting');
  ok(!carsMeet(meetA, Object.assign(car(), { x: 20, z: 0 })), 'two cars far apart are not a meeting');
  const light = run(car(), { thr: 1 }, 3, flat), heavy = Object.assign(car(), { crew: 5 });
  run(heavy, { thr: 1 }, 3, flat);
  ok(ladenMass(heavy) > ladenMass(car()) && heavy.v < light.v - 0.4, 'five people in the car slow the same three-second pull', f2(light.v) + ' / ' + f2(heavy.v));
  const whole = run(car('car_e60'), { thr: 1 }, 4, flat), worn = Object.assign(car('car_e60'), { dmg: 0.8 });
  run(worn, { thr: 1 }, 4, flat);
  ok(worn.v < whole.v - 1, 'a worn car pulls and grips worse than a whole one', f2(whole.v) + ' / ' + f2(worn.v));
  const ram = Object.assign(car(), { v: 15 }); const before = ram.v; hitBody(ram, 0, -1.2);
  ok(ram.v < before - 0.4, 'a body in the way takes speed off the car', f2(before) + ' → ' + f2(ram.v));
  const uaz = run(car('car_uaz469'), { thr: 1 }, 2, flat), quattro = run(car('car_quattro'), { thr: 1 }, 2, flat), quad = run(car('car_outlander'), { thr: 1 }, 2, flat);
  ok(uaz.v > 6 && quattro.v > uaz.v && quad.v > 5, 'the four-wheel-drive cars pull away, the rally car quicker than the UAZ', [uaz, quattro, quad].map(k => f2(k.v)).join(' / '));
}

console.log((fail ? fail + ' FAILED, ' : 'all ') + pass + (fail ? ' passed' : ' tests passed'));
if (fail) process.exit(1);
