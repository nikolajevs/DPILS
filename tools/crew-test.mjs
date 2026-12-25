/* What hurts the people in a car (server/crew.mjs, game.mjs), no browser needed: node tools/crew-test.mjs (npm test runs it).
   1. The crash, on the car's own drive (driveStep) reported 20 times a second as the page reports it: no brake, drift, kerb
      or low jump hurts; a wall hurts by the speed it was met at; the seat at the struck side takes more.
   2. The door: what each weapon keeps of its damage behind it, the engine, the way down through the glass.
   3. The server: a crash hurts all in the car and is nobody's, a ram is the rammer's, his team is spared, a car put back
      by the server or taken by the water hurts nobody, a jump out on the move, a grenade, napalm. */
import { CAR_KINDS, CAR_SPEC, driveStep, seatOf, toWorld } from '../server/vehicles.mjs';
import { CRASH, SHIELD, blastThrough, crashHurt, jolt, platesOn, throughMetal } from '../server/crew.mjs';
import { NADE, NAPALM, WEAPONS, W_CRASH, W_NADE } from '../server/combat.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

/* ---------- 1. the crash ---------- */
console.log('the crash:');
// drives a car of `kind` from v m/s for secs; what each of the seats took, hp
function ride(kind, v, inp, secs, env, seats = [0]) {
  const c = { kind, x: 0, y: 0, z: 0, yaw: 0, v }, told = { kind }, took = seats.map(() => 0);
  for (let i = 1; i <= secs * 60; i++) {
    driveStep(c, typeof inp === 'function' ? inp(i / 60) : inp, 1 / 60, env); if (i % 3) continue;
    const J = jolt(Object.assign(told, { yaw: c.yaw, v: c.v, vl: c.vl, r: c.r, rise: Math.abs(c.vy) > 0.5 ? c.vy : 0 }), 1000 + i * 1000 / 60); if (!J) continue;
    seats.forEach((s, k) => { const more = crashHurt(told, J.d, s) - (J.done[s] || 0); if (more > 0) { took[k] += more; J.done[s] = (J.done[s] || 0) + more; } });
  }
  return took;
}
const flat = { ground: () => 0 }, wall = { ground: () => 0, collide: k => { const f = k.z - CAR_SPEC[k.kind].x1; if (f >= -8) return null; k.z += -8 - f; return [0, -8 - f]; } };
const step = (h, at = -10) => ({ ground: (x, z) => (z < at ? h : 0) });
for (const [name, v, inp, secs, env] of [
  ['the brakes from the top speed', 30, { thr: -1 }, 4, flat],
  ['a drift with the handbrake', 25, t => ({ thr: 1, str: t % 2 < 1 ? 1 : -1, hand: t % 1.5 < 0.4, dsc: false }), 10, flat],
  ['a kerb at 100 km/h', 28, { thr: 1 }, 2, step(0.12)],
  ['a jump off two metres', 15, {}, 3, step(-2, -3)],
]) {
  const hurt = CAR_KINDS.map(k => [k, ride(k, v, inp, secs, env)[0]]).filter(([, hp]) => hp);
  ok(!hurt.length, name + ': nobody is hurt in any car', JSON.stringify(hurt));
}
{
  const at = kmh => ride('car_vaz2107', kmh / 3.6, {}, 2, wall)[0], [a, b, c, d, e] = [30, 50, 70, 90, 115].map(at);
  ok(a <= 3 && b >= 8 && b <= 20 && c > b + 12 && c < 50 && d > c + 15 && d < 100 && e >= 100, 'a wall met flat: 30 km/h next to nothing, 50 a scratch, 70 a third, 90 the most of it, 115 kills', [a, b, c, d, e].join());
  const quad = ride('car_outlander', 60 / 3.6, {}, 2, wall)[0], car = ride('car_uaz469', 60 / 3.6, {}, 2, wall)[0];
  ok(quad > car * 1.3, 'the rider of a quad bike has no body round him', quad + ' / ' + car);
  const low = ride('car_vaz2107', 15, {}, 4, step(-5, -3))[0], high = ride('car_vaz2107', 15, {}, 5, step(-15, -3))[0];
  ok(low > 0 && low < 10 && high > 20 && high < 60, 'a fall from five metres is felt, from fifteen it is heavy', low + ' / ' + high);
  const side = { kind: 'car_vaz2107', yaw: 0 }, hit = [16, 0, 0];   // pushed to the right: struck on the driver's side
  ok(crashHurt(side, hit, 0) > crashHurt(side, hit, 1) * 1.4, 'struck in his door the driver takes more than the one beside him', crashHurt(side, hit, 0) + ' / ' + crashHurt(side, hit, 1));
  ok(crashHurt(side, [0, 0, 20], 0) > crashHurt(side, [0, 0, 20], 2) && crashHurt(side, [0, 0, -20], 0) < crashHurt(side, [0, 0, 20], 0), 'a wall ahead is worse for the front seats, a blow from behind is held by the back of the seat');
}

/* ---------- 2. the metal ---------- */
console.log('the metal:');
{
  const c = { kind: 'car_vaz2107', x: 0, y: 0, z: 0, yaw: 0, roll: 0 }, [sx, sy, sz] = seatOf(c), chest = [sx, sy - 0.4, sz];
  const to = (o, p) => { const d = p.map((q, i) => q - o[i]), l = Math.hypot(...d); return [d.map(q => q / l), l]; };
  // the share of its damage a bullet of weapon w brings from o to the point p
  const left = (w, o, p) => { const [d, l] = to(o, p), m = throughMetal([], platesOn(c, o, d, l) || [], WEAPONS[w].pen || 0, l); return m.end < l ? 0 : (m.walls.length ? m.walls.at(-1).f : 1) ** 2; };
  const beside = [-10, 0.8, sz], ahead = [sx, 0.7, -12], above = [-6, 7, sz];
  ok(left(0, beside, chest) > 0.4 && left(0, beside, chest) < 0.7, 'a rifle keeps about half of its damage behind a door', String(left(0, beside, chest)));
  ok(left(2, beside, chest) > left(4, beside, chest) && left(4, beside, chest) > left(0, beside, chest), 'the sniper more, the machine gun between them');
  ok(left(3, beside, chest) > 0 && left(3, beside, chest) < 0.25 && left(1, beside, chest) === 0, 'the pistol next to nothing, the shotgun nothing');
  ok(left(0, ahead, chest) === 0 && left(2, ahead, chest) === 0, 'the engine stops everything');
  ok(left(0, beside, [sx, sy, sz]) === 1 && left(0, above, chest) === 1, 'through the glass, from the side and from above, nothing is lost');
  ok(left(0, [10, 0.8, sz], [-10, 0.8, sz]) < left(0, beside, chest), 'two doors take more than one');
  const m = throughMetal([{ at: 3, f: 0.8 }], [{ at: 5, cost: 0.12 }], 0.45, 20);
  ok(m.end === 20 && m.walls.length === 2 && Math.abs(m.walls[1].f - (0.8 - 0.12 / 0.45)) < 1e-9 && throughMetal([{ at: 3, f: 0.2 }], [{ at: 5, cost: 0.12 }], 0.45, 20).end === 5, 'a wall and a door draw on one budget');
  ok(blastThrough(c, [-3, 0.3, sz], chest) === SHIELD && blastThrough(c, [sx, 1.3, sz - 0.2], chest) === 1 && blastThrough({ ...c, kind: 'car_outlander' }, [-3, 0.3, 0], [0, 1, 0]) === 1 && blastThrough(null, [0, 0, 0], [1, 1, 1]) === 1,
    'the metal holds the splinters of a blast outside, not of one in the cabin, and a quad bike has none');
}

/* ---------- 3. the server ---------- */
console.log('the server:');
function conn() { const msgs = []; return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t), all: t => msgs.filter(m => m.t === t) }; }
const msg = (c, m) => c.handle.message(JSON.stringify(m));
// a flat field with the cars and their people: spec [name, kind, x, z, yaw, seat owner or null]; everybody sits when it returns
function field(people, opts = {}) {
  let clock = 1e6;
  const buildingAt = () => null, ground = () => 0, world = { ...makePhysics(buildingAt, ground, null), ground, buildingAt, walkable: () => true, ...opts.world };
  const g = createGame({ world, area: { cx: 0, cz: 0 }, now: () => clock, name: 'crew' });
  const all = people.map(([name, car, x, z, yaw = 0]) => {
    const C = conn(); C.handle = g.attach(C); msg(C, { t: 'join', name, car: car || undefined, x, z, yaw }); const p = C.handle.player;
    msg(C, { t: 'state', x, y: 1.7, z, yaw, pitch: 0 }); if (car) { msg(C, { t: 'park', x, y: 0, z, yaw }); msg(C, { t: 'enter' }); }
    return { C, p, car: car && g.cars.get(p.id) };
  });
  clock += 5000;   // past the protection of the spawn
  const F = { g, all, wait: ms => { clock += ms; }, sit: (who, whose, s) => msg(all[who].C, { t: 'enter', id: all[whose].p.id, s }),
    // the driver `who` tells his car: x, z, yaw, the speeds along and to the side, up
    drive(who, x, z, v, { yaw = all[who].car.yaw, vl = 0, rise = 0, y = 0, ms = 50 } = {}) { clock += ms; msg(all[who].C, { t: 'state', x, y: 1.1, z, yaw: 0, pitch: 0, h: 1.1, c: [x, y, z, yaw, 0, 0, v, 0, 0, null, null, null, vl, 0, rise] }); },
    // up to v m/s along −z, from z
    speed(who, v, z = 0, x = all[who].car.x) { for (let s = 5; s < v; s += 5) F.drive(who, x, z, s, { ms: 400 }); F.drive(who, x, z, v, { ms: 400 }); } };
  return F;
}
{
  const F = field([['Водитель', 'car_vaz2107', 0, 0], ['Пассажир', null, 2, 0]]), [a, b] = F.all; F.sit(1, 0, 1);
  ok(a.p.drive && b.p.ride, 'the driver and the passenger sit in the car');
  F.speed(0, 20); for (let v = 20; v > 2; v -= 0.6) F.drive(0, 0, 0, v);
  ok(a.p.hp === 100 && b.p.hp === 100, 'the brakes hurt nobody');
  F.speed(0, 20); F.drive(0, 0, 0, -3); F.drive(0, 0, 0, -2);
  const h = b.C.last('hurt');
  ok(a.p.hp < 70 && a.p.hp > 40 && b.p.hp === a.p.hp && h.crash === 1 && h.by === b.p.id && h.dz < -1 && a.C.all('hurt').length === 1, 'a wall at 72 km/h hurts both, once, from ahead, and it is nobody\'s blow', JSON.stringify([a.p.hp, b.p.hp, h]));
  a.p.hp = b.p.hp = 100; F.drive(0, 0, 0, 20, { ms: 2000 }); F.drive(0, 0, 0, 16); F.drive(0, 0, 0, 8); F.drive(0, 0, 0, 0);
  ok(a.p.hp < 75, 'a crash spread over several states counts whole', String(a.p.hp));
  a.p.hp = b.p.hp = 100; F.drive(0, 0, 0, 0, { ms: 2000 }); F.drive(0, 0, 0, 0, { rise: -16, y: 3 }); F.wait(600); F.drive(0, 0, 0, 0, { rise: -17, y: 2 }); F.drive(0, 0, 0, 0);
  ok(a.p.hp < 95 && a.p.hp > 50, 'a hard landing hurts', String(a.p.hp));
  // put back by the server at speed: its page stands the car, and that is no crash
  a.p.hp = b.p.hp = 100; F.wait(2000); F.speed(0, 20); F.drive(0, 0, -400, 20); const back = a.C.last('correct'); F.drive(0, 0, 0, 20); F.drive(0, 0, 0, 0);
  ok(back && a.p.hp === 100, 'a car the server put back stands with nobody hurt', JSON.stringify([!!back, a.p.hp]));
  // the crash that kills
  F.wait(2000); F.speed(0, 36); F.drive(0, 0, 0, -4); const k = a.C.last('kill');
  ok(!a.p.alive && k.w === W_CRASH && k.killer === k.victim && !a.car.driver, 'at 130 km/h it kills; the feed names nobody', JSON.stringify(k));
  F.g.stop();
}
{
  const F = field([['Прыгун', 'car_vaz2107', 0, 0], ['Пассажир', null, 2, 0]]), [, b] = F.all; F.sit(1, 0, 1); F.speed(0, 18);
  msg(b.C, { t: 'exit', x: 2, y: 1.7, z: 0 });
  ok(!b.p.ride && b.p.hp < 95 && b.p.hp > 60, 'out of the door at 65 km/h: the road hurts', String(b.p.hp));
  F.g.stop();
}
{
  const F = field([['Водитель', 'car_vaz2107', 0, 0]], { world: { water: () => 0.5 } }), [a] = F.all;
  F.speed(0, 25); F.drive(0, 0, 0, 5);
  ok(a.p.hp === 100, 'the water takes the car softly');
  F.g.stop();
}
// a ram: B drives into the side of A's standing car; the same by a teammate
for (const mates of [false, true]) {
  const F = field([['Мишень', 'car_vaz2107', 0, 0, Math.PI / 2], ['Таран', 'car_uaz469', 0, 9, 0]]), [a, b] = F.all;
  if (mates) a.p.clan = b.p.clan = { id: 1, tag: 'DVN', name: 'Двина' };
  F.speed(1, 24, 9); F.drive(0, 0, 0, 0); F.drive(1, 0, 4, 24); F.drive(0, 0, 0, 0);
  // the knock pushes A's car along −z: to its right, for a nose to −x
  F.drive(0, 0, -0.5, 0, { vl: -15 }); F.drive(1, 0, 3, 12);
  if (mates) { ok(a.p.hp === 100, 'a teammate\'s ram spares him, as his bullets do', String(a.p.hp)); F.g.stop(); continue; }
  const h = a.C.last('hurt');
  ok(h && h.crash && h.by === b.p.id && h.dz > 1 && b.C.last('hit')?.id === a.p.id, 'a ram is the blow of the one who rammed, from his side', JSON.stringify([h, b.C.last('hit')]));
  ok(b.p.hp > a.p.hp && (!b.C.last('hurt') || b.C.last('hurt').by === b.p.id), 'he takes less, and from nobody', a.p.hp + ' / ' + b.p.hp);
  a.p.hp = 5; F.wait(2000); F.speed(1, 24, 9); F.drive(0, 0, 0, 0); F.drive(1, 0, 4, 24); F.drive(0, 0, 0, 0); F.drive(0, 0, -0.5, 0, { vl: -15 });
  const k = b.C.last('kill');
  ok(!a.p.alive && k?.w === W_CRASH && k.killer === b.p.id && b.p.kills === 1, 'and a kill is his', JSON.stringify(k));
  F.g.stop();
}
// the bullets, the grenade and the napalm
{
  const F = field([['Водитель', 'car_vaz2107', 0, 0], ['Стрелок', null, -10, 0.3], ['Пеший', null, 0, 20]]), [a, b, c] = F.all, [sx, sy, sz] = seatOf(a.car);
  const calm = () => { for (let i = 0; i < 6; i++) { F.drive(0, 0, 0, 0, { ms: 300 }); msg(b.C, { t: 'state', x: -10, y: 1.7, z: sz, yaw: 0, pitch: 0 }); msg(c.C, { t: 'state', x: 0, y: 1.7, z: 20, yaw: 0, pitch: 0 }); } };
  const shoot = (w, up) => { calm(); a.p.hp = 100; b.p.loadout = [w, 3]; b.p.mag[w] = 5; const d = [sx + 10, sy + up - 1.7, 0], l = Math.hypot(...d); msg(b.C, { t: 'shoot', w, rays: Array(WEAPONS[w].pellets).fill(d.map(q => q / l)) }); F.wait(150); F.g.stepBullets(); return 100 - a.p.hp; };
  const rifle = shoot(0, -0.4), sniper = shoot(2, -0.4), gauge = shoot(1, -0.4);
  ok(rifle > 7 && rifle < WEAPONS[0].dmg * 0.7 && sniper > rifle * 3 && gauge === 0, 'a door halves the bullet of a rifle, does little to a sniper\'s and holds the shot', [rifle, sniper, gauge].join());
  const ray = b.C.last('shot').rays[0]; shoot(0, -0.4); const seen = c.C.last('shot').rays[0];
  ok(seen[5]?.[0]?.[2] === 1 && Math.abs(seen[5][0][0] - (10 - CAR_SPEC.car_vaz2107.hw - 0.5)) < 0.6 && !ray[5], 'the pages are told of the door the bullet passed', JSON.stringify(seen));
  const blast = (v, at) => { calm(); v.p.hp = 100; F.g.nades.set(99, { id: 99, by: b.p.id, kind: 'nade', p: at, o: at, v: [0, 0, 0], t: 0, simT: 1e12 }); F.g.stepNades(); return 100 - v.p.hp; };
  const inside = blast(a, [-3, 0.1, sz]), foot = blast(c, [-2.65, 0.1, 20]);
  ok(inside > 10 && inside < foot * 0.6, 'a grenade beside the car hurts its driver less than a man on foot as near', inside + ' / ' + foot);
  ok(!a.C.last('push') && c.C.last('push'), 'and does not throw him out of his seat');
  const burn = (v, x, z) => { calm(); v.p.hp = 100; v.p.burnUntil = 0; F.g.nades.set(98, { id: 98, by: b.p.id, kind: 'napalm', p: [x, 0.1, z], o: [x, 0.1, z], v: [0, 0, 0], t: 0, simT: 1e12 }); F.g.stepNades(); F.wait(1500); F.g.stepNades(); return 100 - v.p.hp; };
  const cab = burn(a, 0, 0), man = burn(c, 0, 20);
  ok(cab > 0 && cab < man && !a.p.burnUntil && c.p.burnUntil, 'the napalm under the floor heats the cabin less and does not stick', cab + ' / ' + man);
  F.g.stop();
}

console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'all ' + pass + ' passed');
process.exit(fail ? 1 : 0);
