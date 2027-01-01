/* The wheels of a car in a puddle (src/game/car-splash.mjs), no browser needed: node tools/splash-test.mjs (npm test runs it).
   1. The water: none thrown at a walk, more of it and higher the faster the car; waves under every wheel; as much at 30 frames a
      second as at 120; the page that asks for calm gets no flying water.
   2. The tracks: none in the puddle and none before it, a wet tread after it that fades within some thirty metres; none on the grass.
   3. What falls: rings on the water, blots on the dry street, none of them over a kerb.
   4. The sound: one splash as an axle comes in, louder when faster; a car in the air or far away does nothing. */
import { CAR_KINDS, CAR_SPEC } from '../server/vehicles.mjs';
import { SPLASH, force, splashFx, splashInit } from '../src/game/car-splash.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== '' ? ' — ' + extra : '')); } };

// a street along −z with a puddle from z = −10 to −14 across all of it
const POOL = (x, z) => (z < -10 && z > -14 ? 1 : 0);
function drive({ kind = 'car_vaz2107', v = 12, fps = 60, secs = 50 / v, pool = POOL, paved = () => 1, ground = () => 0, film = () => 0, calm = false, eye = [0, 0], river = () => null, car = {} } = {}) {
  const n = { spray: [], stir: [], track: [], blot: [], sound: [] };
  splashInit({ pool, film, paved, ground, river, calm, lean: false, spray: o => n.spray.push(o), stir: (...a) => n.stir.push(a), track: (a, b, half) => n.track.push([a, b, half]), blot: (...a) => n.blot.push(a), sound: (c, k, own) => n.sound.push([c.z, k, own]) });
  const c = { kind, x: 0, y: 0, z: 0, yaw: 0, v, vl: 0, pitch: 0, roll: 0, g: { visible: true }, ...car };
  for (let i = 0; i < secs * fps; i++) { c.z -= v / fps; splashFx(c, 1 / fps, true, ...eye); }
  n.car = c; return n;
}
const mean = (l, f) => l.reduce((s, q) => s + f(q), 0) / (l.length || 1), runs = (k, f) => mean(Array.from({ length: k }, f), q => q);   // the drops are thrown at random: several drives

console.log('the water:');
{
  ok(force(1) === 0 && force(SPLASH.full) === 1 && force(8) > force(4), 'the force grows with the speed');
  const walk = drive({ v: 1 }), town = drive({ v: 8 }), fast = drive({ v: 17 });
  ok(!walk.spray.length && walk.stir.length > 10, 'at a walk the wheels only make waves', walk.spray.length + ' drops, ' + walk.stir.length + ' waves');
  ok(fast.spray.length > 1.3 * town.spray.length && town.spray.length > 20, 'faster: more water in the air', town.spray.length + ' → ' + fast.spray.length);
  const top = n => Math.max(...n.spray.map(o => o.vy)); ok(top(fast) > 1.4 * top(town), 'and higher', top(town).toFixed(1) + ' → ' + top(fast).toFixed(1) + ' m/s');
  ok(top(fast) < 6.5, 'never over the houses', top(fast).toFixed(1) + ' m/s');
  ok(fast.stir.every(s => s[6] === 0 && s[7] > 0 || s[3] < -9.4 && s[3] > -14.01), 'the waves of the wheels are all in the puddle');
  ok(fast.stir.filter(s => !s[7]).every(s => Math.hypot(s[2] - s[0], s[3] - s[1]) < 0.6 && s[6] > 0.5), 'in short steps, with froth');
  const right = fast.spray.filter(o => o.x > 0.3), left = fast.spray.filter(o => o.x < -0.3);
  ok(mean(right, o => o.vx) > 0.8 && mean(left, o => o.vx) < -0.8, 'the sheet goes out to both sides', mean(left, o => o.vx).toFixed(1) + ' / ' + mean(right, o => o.vx).toFixed(1));
  const slow = runs(8, () => drive({ v: 12, fps: 30 }).spray.length), quick = runs(8, () => drive({ v: 12, fps: 120 }).spray.length);
  ok(Math.abs(slow / quick - 1) < 0.2, 'as much at 30 frames a second as at 120', slow.toFixed(0) + ' / ' + quick.toFixed(0));
  ok(runs(4, () => drive({ v: 16 }).spray.length) < 420, 'one puddle does not use up the pool of 760 particles', runs(4, () => drive({ v: 16 }).spray.length).toFixed(0));
  const calm = drive({ calm: true }); ok(!calm.spray.length && calm.stir.length && calm.track.length, 'asked for calm: waves and tracks, nothing flies');
  const back = drive({ v: -6, secs: 4, pool: (x, z) => (z > 10 && z < 14 ? 1 : 0) }), r = back.spray.filter(o => o.x > 0.3); ok(r.length && mean(r, o => o.vx) > 0.3, 'in reverse the water still goes outwards');
  const bad = CAR_KINDS.filter(k => { const n = drive({ kind: k }); return !n.spray.length || !n.track.length || n.spray.some(o => Object.values(o).some(q => typeof q === 'number' && !Number.isFinite(q))); }); ok(!bad.length, 'every car of the garage', bad.join());
  const wet = drive({ pool: () => 0, film: () => 0.55, v: 16 }), dry = drive({ pool: () => 0, v: 16 }); ok(wet.spray.length > 4 && wet.spray.length < 120 && wet.spray.every(o => o.op < 0.15) && !dry.spray.length, 'a wet street: a thin mist after the rear wheels; a dry one: none', wet.spray.length);
  const ford = drive({ pool: () => 0, river: () => 0.15, v: 6 }); ok(ford.spray.length > 20 && ford.spray.every(o => o.y > 0.15) && !ford.stir.length, 'the shallows of a river: the sheet stands over its surface');
}
console.log('the tracks:');
{
  const n = drive({ v: 10, secs: 7 }), S = CAR_SPEC.car_vaz2107;
  ok(n.track.length > 60 && n.track.every(([a, b]) => a.z <= -13.9 && b.z < a.z), 'laid after the puddle only', n.track.length);
  ok(new Set(n.track.map(([a]) => a.x.toFixed(2))).size === 2 && Math.abs(Math.abs(n.track[0][0].x) - S.track / 2) < 0.02, 'two of them, under the wheels');
  const far = Math.min(...n.track.map(([, b]) => b.z)), one = n.track.filter(([a]) => a.x > 0); ok(far < -32 && far > -52, 'gone within some thirty metres', (-14 - far).toFixed(0) + ' m');
  ok(one[0][0].w === 0 && one[0][1].w > 0.7 && one.at(-1)[1].w < 0.1, 'from the rim of the puddle, fainter with every metre');
  ok(!drive({ paved: (x, z) => (z > -14.5 ? 1 : 0) }).track.length, 'none on the grass');
  ok(!drive({ pool: () => 0 }).track.length, 'none without a puddle');
}
console.log('what falls:');
{
  let rings = 0, blots = [], lip = []; for (let i = 0; i < 12; i++) { const n = drive({ v: 14 }); rings += n.stir.filter(s => s[7] > 0).length; blots.push(...n.blot); lip.push(...drive({ v: 14, ground: x => (x > 1.4 ? 0.15 : 0) }).blot); }
  ok(rings > 20 && blots.length > 20, 'rings on the water and blots round it', rings + ' / ' + blots.length);
  ok(blots.every(b => b[2] >= -10 || b[2] <= -14) && blots.every(b => b[8] > 0 && b[8] < 2), 'the blots on the dry street, when the drop is down');
  ok(lip.every(b => Math.abs(b[0] - 1.4) > 0.05), 'none of them over the edge of a kerb');
}
console.log('the sound:');
{
  const n = drive({ v: 12 }), slow = drive({ v: 4 });
  ok(n.sound.length === 2 && n.sound.every(s => s[2]), 'one splash for each axle', n.sound.length);
  ok(n.sound[0][1] > slow.sound[0][1] && n.sound[0][1] <= 1, 'louder when faster', slow.sound[0][1].toFixed(2) + ' → ' + n.sound[0][1].toFixed(2));
  const air = drive({ car: { air: true } }), away = drive({ eye: [200, 0] }); ok([air, away].every(q => !q.spray.length && !q.stir.length && !q.track.length && !q.sound.length), 'in the air and far away: nothing');
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
