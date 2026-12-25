/* The bots before a car (server/bots.mjs carDodge) and the horn, no browser and no city:
     node tools/dodge-test.mjs
   A car drives at a standing bot; counted: how many get out of its way by level, by its speed and with the horn held,
   that nobody jumps from a car that passes beside, one behind a wall or on a bridge above, and who hears the horn. */
import { makePhysics } from '../server/physics.mjs';
import { createGame } from '../server/game.mjs';
import { CAR_SPEC } from '../server/vehicles.mjs';

let n = 0, bad = 0;
const ok = (what, cond, got) => { n++; if (!cond) { bad++; console.log('FAIL', what, got ?? ''); } };
const base = (cx, cz, r) => [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];
const flat = (wallCross = () => false) => ({ ...makePhysics(() => null, () => 0, null), ground: () => 0, buildingAt: () => null, walkable: () => true, wallCross });

// `times` cars, one after another, each at v m/s from `from` metres, `off` metres beside the bot; → the share it was hit by
function share({ level = 'normal', v = 12, off = 0, horn = false, from = 45, times = 200, wall, y = 0, stop = -6 }) {
  let clock = 1e6, hit = 0, moved = 0;
  const g = createGame({ world: flat(wall), area: { cx: 0, cz: 0 }, arena: { cx: 0, cz: 0, r: 80, bases: [base(0, -45, 4), base(0, 45, 4)] }, now: () => clock, name: 'dodge', dac: false }), bot = g.addBot(level), S = CAR_SPEC.car_vaz2107;
  for (let i = 0; i < times; i++) {
    const c = { id: 900 + i, kind: 'car_vaz2107', x: off, y, z: from, yaw: 0, v, vl: 0, r: 0, riders: [] }; clock += 9000; Object.assign(bot, { alive: true, hp: 100, x: 0, z: 0, y: 1.7 }); Object.assign(bot.bot, { path: null, target: 0, alert: null, suspect: null, dodge: null });
    g.cars.set(c.id, c); let was = false, x0 = 0, z0 = 0, side = 0;
    for (let t = 0; t < (from - stop) / v; t += 1 / 30) {
      clock += 1000 / 30; c.z -= v / 30; if (horn) c.hornAt = clock;
      if (!bot.bot.dodge) { bot.x = x0; bot.z = z0; } g.stepBots(1 / 30); if (!bot.bot.dodge) { bot.x = x0; bot.z = z0; } else { side = 1; x0 = bot.x; z0 = bot.z; }   // it stands but for the car: its own errands are not looked at here
      if (Math.abs(bot.x - c.x) < S.hw + 0.25 && bot.z - c.z < -S.x0 && c.z - bot.z < S.x1) was = true;
    }
    g.cars.delete(c.id); hit += was; moved += side;
  }
  g.stop?.(); return { hit: hit / times, moved: moved / times };
}
const near = (a, b, d) => Math.abs(a - b) <= d, T = {};
for (const [level, miss] of [['easy', 0.45], ['normal', 0.25], ['hard', 0.1]]) { const r = T[level] = share({ level, v: 10, times: 400 }); ok(`${level}: at 36 km/h most see it, some do not`, near(1 - r.moved, miss, 0.13), r); }
ok('the better the bot, the fewer are hit', T.easy.hit > T.normal.hit && T.normal.hit > T.hard.hit, T);
const fast = share({ v: 28, times: 400 }), honk = share({ v: 14, horn: true }), slow = share({ v: 3 });
ok('at 100 km/h more are caught than at 36', fast.hit > T.normal.hit + 0.02, [fast, T.normal]);
ok('the horn clears the way', honk.hit < 0.03 && honk.moved === 1, honk);
ok('a car that creeps frightens nobody', slow.moved === 0, slow);
ok('nor one that passes 3 m beside', share({ off: 3 }).moved === 0); ok('nor one behind a wall', share({ wall: (x0, z0, x1, z1) => (z0 - 3) * (z1 - 3) < 0, stop: 3.6 + CAR_SPEC.car_vaz2107.x1, horn: true }).moved === 0);
ok('nor on the bridge above', share({ y: 6, horn: true }).moved === 0);
console.log('hit by a car: ' + Object.entries(T).map(([k, r]) => `${k} ${Math.round(r.hit * 100)} %`).join(', ') + ` at 36 km/h; ${Math.round(fast.hit * 100)} % at 100 km/h; ${Math.round(honk.hit * 100)} % with the horn at 50`);

// the horn: only from the wheel, heard by the others, let go
{
  const g = createGame({ world: flat(), area: { cx: 0, cz: 4 }, name: 'horn', dac: false }), sit = name => { const msgs = [], c = { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, all: t => msgs.filter(m => m.t === t) }; c.handle = g.attach(c); c.handle.message(JSON.stringify({ t: 'join', name, x: 0, z: 4, yaw: 0 })); return c; }, msg = (c, m) => c.handle.message(JSON.stringify(m));
  const A = sit('Водитель'), B = sit('Друг'), a = A.handle.player; Object.assign(a, { x: 2, z: 4, y: 1.7, alive: true, car: 'car_vaz2107' });
  msg(A, { t: 'horn', on: 1 }); ok('no horn on foot', !B.all('horn').length);
  msg(A, { t: 'park', x: 1.5, y: 0, z: 4, yaw: 0 }); msg(A, { t: 'enter' }); msg(A, { t: 'horn', on: 1 }); msg(A, { t: 'horn', on: 0 });
  ok('the other hears it start and end', B.all('horn').map(m => m.on).join() === '1,0' && B.all('horn')[0].id === a.id, B.all('horn')); ok('he himself is not told', !A.all('horn').length); g.stop?.();
}
console.log(`dodge: ${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
