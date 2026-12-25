import assert from 'node:assert/strict';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { monitor } from '../server/anticheat.mjs';
import { addressOf, budget, honestPing } from '../server/ac-network.mjs';
import { observeHit, fire, validRay } from '../server/ac-aim.mjs';
import { trunkIndex, visible } from '../server/ac-visibility.mjs';

const ground = () => 0;
const buildingAt = (x,z) => x > 1 && x < 2 && Math.abs(z) < 6 ? { top: 10 } : null;
const world = { ground, buildingAt, walkable: (x,z) => !buildingAt(x,z), ...makePhysics(buildingAt, ground) };
let now = 100000;
const sessions = new Map();
const game = createGame({ world, area: { cx: 0, cz: 0 }, dac: true, sessions, now: () => now, accounts: { byKey: name => ({ name }) } });
function join(key) {
  const out = [];
  const h = game.attach({ send: s => out.push(JSON.parse(s)), close() {} });
  let seq = 0;
  const send = m => h.message(JSON.stringify({ seq: ++seq, ...m }));
  send({ t: 'join', dac: 1, key, name: key, x: 0, z: 0, yaw: 0 });
  return { h, send, out, p: h.player };
}
try {
  const { h, send, out, p } = join('pilot');
  assert.equal(join('pilot').out.at(-1).t, 'duplicate');
  const move = (x,y=1.7,z=0) => send({ t:'state', x,y,z,yaw:0,pitch:0 });
  move(0);
  now += 100; move(2.5);
  assert.equal(p.x, 0);
  assert.equal(p.dac.events[0].reason,'wall');
  assert.deepEqual(p.dac.events[0].detail, { distance:2.5, rise:0, ms:100, car:false });
  move(-80); move(0,40);
  assert.equal(p.y,1.7);
  assert.equal(out.at(-1).t,'correct');
  for (let i = 1; i <= 10; i++) move(-i);
  assert.ok(p.x >= -5);
  now += 500; move(-6);
  assert.equal(p.x,-6);
  // Changing stance changes eye height, not the height of the feet.
  now += 50; send({ t:'state', x:-6, y:1.1, h:1.1, z:0, yaw:0, pitch:0 });
  assert.equal(p.dac.air, false);
  now += 50; move(-6);
  assert.equal(p.dac.air, false);
  now += 50; move(-6,2.1);
  now += 50; move(-6,2.2);
  assert.equal(p.dac.air, true);
  now += 50; move(-6);
  now += 300; move(-6);
  assert.equal(p.dac.air, false);
  const shot = { t:'shoot', aim:[0,0,-1], w:0, seq:100 };
  send(shot);
  assert.equal(out.at(-1).t,'shot');
  const mag = p.mag[0];
  now += 500; send(shot);
  assert.equal(p.mag[0],mag);
  send({ ...shot, seq:101, aim:[0,0,0] });
  assert.equal(p.mag[0],mag);
  assert.ok(!validRay([NaN,0,1]));
  assert.equal(fire(p,1,[0,0,-1],now,()=>0.5).rays.length,8);
  assert.ok(game.dacReport(p.id).frames.length);
  assert.equal(game.dacReport().rows[0].score,75);
  now += 300000;
  assert.equal(game.dacReport().rows[0].score,70);
  assert.equal(game.dacReport(p.id).frames.length,0);
  assert.ok(game.dacReport(p.id,true).frames.length);
  h.close();
  assert.ok(game.dacReport().rows[0].offline);
  assert.equal(sessions.size,0);
  assert.ok(join('pilot').p.joined);
} finally { game.stop(); }

const p = { x:0, y:1.7, z:0, yaw:0, pitch:0 }, v = { id:2,x:12,y:1.7,z:0 };
p.dac = monitor(p);
const no = () => false;
assert.equal(visible(p,v,world,[],now,no),false);
assert.ok(visible(p,v,world,[],now,()=>true));
assert.ok(visible(p,v,{ ground },[],now,no));
assert.equal(visible(p,v,{ ground },[{ x:6,y:0,z:0,rc:5,hc:4 }],now,no),false);
const path = trunkIndex([100,0,30],ground);
assert.ok(Math.abs(path([0,1,0],[1,0,0],20,560,0)-9.7)<1e-6);
assert.equal(path([0,5,0],[1,0,0],20,560,0),20);
const accept = budget(10,2,0);
assert.ok(accept(0) && accept(0) && !accept(0) && accept(100));
for (let i=0;i<24;i++) {
  now += 200;
  const target = { ...v, id:2+i%2, x:30 };
  observeHit(p,target,{ aim:{ turn:i<12?0:1, at:now }, w:0, o:[0,0,0] },true,now);
  if (i===11) assert.equal(p.dac.score,0);
}
assert.equal(p.dac.score,10);
assert.deepEqual(p.dac.events[0].detail, { weapon:'Автомат', heads:12, snaps:12, hits:12 });
p.dac.reset();
p.dac.seen.set(v.id, now - 40);
p.attach = [];
const click = fire(p,0,[0,0,-1],now,()=>0.5);
p.dac.seen.clear();
assert.ok(click.recent.has(v.id));
assert.equal(p.dac.stats.length,0);

// A single crossing of a high deck missing from the server grid, up its ramp, is one advisory.
const deck = createGame({ world, area:{cx:0,cz:0}, dac:true, now:() => now });
try {
  const h = deck.attach({ send() {}, close() {} });
  h.message(JSON.stringify({ t:'join', dac:1, name:'walker', x:0, z:0, yaw:0 }));
  for (let i=0;i<300;i++) {
    now += 50;
    h.message(JSON.stringify({ t:'state', seq:i+1, x:0, y:1.7+Math.min(i*0.25,8), z:-Math.min(i*0.5,16), yaw:0, pitch:0 }));
  }
  assert.deepEqual(h.player.dac.events.map(e=>e.reason), ['float']);
  assert.equal(h.player.dac.score,10);
  assert.equal(h.player.dac.move.credit,3);
  assert.equal(h.player.dac.move.lift,3);
} finally { deck.stop(); }

// ---- the cheats of a changed page, each beside the honest play it resembles
const open = { ground, floorAt: ground, buildingAt: () => null, walkable: () => true, ...makePhysics(() => null, ground),
  ladders: [{ x: 500, z: 500 }], waterAt: (x) => x < -900 };
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
function field(run, w = open) {
  const g = createGame({ world: w, area: { cx: 0, cz: 0 }, dac: true, now: () => now });
  const enter = (name, x, z, extra) => {
    const out = [], conn = { send: s => out.push(JSON.parse(s)), close() {} }, h = g.attach(conn);
    let seq = 0;
    const send = m => h.message(JSON.stringify({ seq: ++seq, ...m }));
    send({ t: 'join', dac: 1, name, x, z, yaw: 0, ...extra });
    const p = h.player, at = { x, y: 1.7, z, yaw: 0, pitch: 0 };
    const state = (m = {}) => { Object.assign(at, m); send({ t: 'state', ...at }); };
    state();
    return { p, out, conn, send, state, at, reasons: () => p.dac.events.map(e => e.reason) };
  };
  try { run(enter, g); } finally { g.stop(); }
}
// the sprint: 11 m/s for two minutes over a jittery network with stalls of a second and a half gives no signal;
// the same legs at 17 m/s are held to the honest pace
for (const [pace, honest] of [[11, true], [17, false]]) field(enter => {
  const a = enter('runner', 0, 3000), z0 = a.at.z, t0 = now;
  let clock = now, stall = 0;
  for (let i = 1; i <= 2400; i++) {
    clock += 50;
    if (i % 400 === 0) stall = clock + 1500;
    now = Math.max(now, clock + rnd() * 40, stall);
    if (honest) a.state({ z: z0 - pace * (clock - t0) / 1000 });
    else a.state({ z: a.p.z - pace * 0.05 });   // put back, it runs on from there
  }
  const speed = (z0 - a.p.z) / (now - t0) * 1000;
  if (honest) { assert.deepEqual(a.reasons(), []); assert.equal(a.p.z, a.at.z); }
  else { assert.ok(a.reasons().includes('speed')); assert.ok(speed < 12.2, 'the hack ran at ' + speed); }
});
// up a wall with no ladder; up a ladder, thrown by a blast and up a stair
const up = (a, v, along = 0) => { for (let i = 0; i < 60 && a.at.y < 12; i++) { now += 50; a.state({ y: a.at.y + v * 0.05, x: a.at.x + along * 0.05 }); } };
field(enter => { const a = enter('fly', 0, 0); up(a, 6); assert.ok(a.reasons().includes('climb')); assert.ok(a.p.y < 7.5); });
field(enter => { const a = enter('ladder', 500, 500.5); up(a, 3.4); assert.deepEqual(a.reasons(), []); assert.ok(a.p.y > 11); });
field(enter => { const a = enter('unknown ladder', 0, 0); up(a, 3.4); assert.deepEqual(a.reasons(), []); });
field(enter => { const a = enter('stair', 0, 0); up(a, 6, 9); assert.deepEqual(a.reasons(), []); assert.ok(a.p.y > 11); });
field(enter => { const a = enter('blast', 0, 0); a.p.dac.pushedAt = now; up(a, 9); assert.deepEqual(a.reasons(), []); });
// a fall of eleven metres (under the deadly height): reported, kept quiet, understated, into the river, down a slope at a run
function drop(name, x, said, along = 0) {
  field(enter => {
    const a = enter(name, x, 0); a.p.dac.pushedAt = now;
    for (let i = 0; i < 24; i++) { now += 50; a.state({ y: 1.7 + 11 * (i + 1) / 24 }); }
    now += 200; a.state();
    for (let t = 0.05; a.at.y > 1.7; t += 0.05) { now += 50; const y = Math.max(1.7, 12.7 - (along ? 9 * t : 10.5 * t * t)); if (y === 1.7 && said) a.send({ t: 'fall', h: said }); a.state({ y, x: a.at.x + along * 0.05 }); }
    for (let i = 0; i < 40; i++) { now += 50; a.state(); }
    assert.deepEqual(a.reasons(), ['quiet', 'liar'].includes(name) ? ['fall'] : [], name);
  });
}
drop('honest', 0, 11); drop('quiet', 0, 0); drop('liar', 0, 3.1); drop('river', -950, 0); drop('slope', 0, 0, 11);
// the shots aside of the view; the flick of a hand passes through the target
for (const honest of [true, false]) field((enter, g) => {
  const a = enter('shooter', 0, 0), b = enter('target', 0, -30);
  now += 3000; a.state({ ads: true }); b.state();   // over the sights: the scatter must not lose the hits
  const aside = 0.5;   // the view stands half a radian off the target
  for (let i = 0; i < 6; i++) {
    b.p.hp = 1000;
    now += 700; b.state(); a.state({ yaw: aside });
    now += 30; a.send({ t: 'shoot', w: 0, aim: [0, -0.01, -Math.sqrt(1 - 0.0001)] });
    now += 20; a.state({ yaw: honest ? -0.1 : aside });
    now += 100; g.stepBullets();
  }
  assert.ok(b.p.hp < 1000);
  assert.deepEqual(a.reasons(), honest ? [] : ['silent']);
  if (!honest) assert.equal(a.p.dac.events[0].detail.aside, 29);
});
// the ping is the server's measure, not the page's word
field(enter => {
  const a = enter('laggy', 0, 0);
  a.send({ t: 'ping', c: 1, rtt: 1000 }); assert.equal(a.p.rtt, 250);
  a.conn.rtt = 20; a.send({ t: 'ping', c: 1, rtt: 1000 }); assert.equal(a.p.rtt, 100);
  a.send({ t: 'ping', c: 1, rtt: 35 }); assert.equal(a.p.rtt, 35);
});
assert.equal(honestPing(400, 390), 400);
// the run-over: a standing car that tells of 40 m/s, and one that drives; no gun at the wheel
for (const real of [false, true]) field(enter => {
  const a = enter('driver', 0, 0, { car: 'car_vaz2107' }), b = enter('walker', 0, -40);
  now += 3000;
  a.send({ t: 'park', x: 2, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }); a.send({ t: 'enter' });
  assert.ok(a.p.drive);
  const mag = a.p.mag[0]; a.send({ t: 'shoot', w: 0, aim: [0, 0, -1] }); assert.equal(a.p.mag[0], mag);
  if (!real) b.state({ x: 2, z: 0 }), Object.assign(b.p, { x: 2, z: -1 });
  else Object.assign(b.p, { x: 2, z: -24 });
  let z = 0;
  for (let i = 1; i <= 60; i++) { now += 50; const v = Math.min(20, i); if (real) z -= v * 0.05; a.state({ c: [2, 0, z, 0, 0, 0, v, 0] }); }
  assert.deepEqual(a.reasons(), []);
  assert.equal(b.p.hp < 100, real);
});
// the passenger: carried at 30 m/s and out on the move without a flag; a state sent before the page knew that it had the
// wheel is no broken packet
field(enter => {
  const a = enter('owner', 0, 0, { car: 'car_vaz2107' }), b = enter('driver', 0, 3), c = enter('rider', 0, -3);
  now += 3000; a.send({ t: 'park', x: 2, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  b.send({ t: 'enter', id: a.p.id, s: 0 }); c.send({ t: 'enter', id: a.p.id, s: 1 }); b.state(); c.state();
  assert.ok(b.p.drive && c.p.ride === b.p.drive);
  let z = 0;
  for (let i = 1; i <= 80; i++) { now += 50; const v = Math.min(30, i); z -= v * 0.05; b.state({ c: [2, 0, z, 0, 0, 0, v, 0] }); c.state({ x: 2.3, y: 1.1, h: 1.1, z: z + 4 }); }
  for (let v = 29.5; v >= 0; v -= 0.5) { now += 50; z -= v * 0.05; b.state({ c: [2, 0, z, 0, 0, 0, v, 0] }); c.state({ z: z + 4 }); }   // the brakes, not a wall: nobody is hurt
  assert.equal(c.p.hp, 100);
  // he shoots on the move: the page's look and shots raise no flag, the driver has no gun
  const wide = V => {   // the widest of forty single shots from a car at V m/s
    let most = 0, v = 0;
    for (let i = 0; i < 40; i++) {
      for (let k = 0; k < 10; k++) { now += 50; v = Math.min(V, v + 1); z -= v * 0.05; b.state({ c: [2, 0, z, 0, 0, 0, v, 0] }); c.state({ z }); }
      c.p.mag[0] = 30; c.send({ t: 'shoot', w: 0, aim: [0, 0, -1] }); assert.equal(c.p.mag[0], 29);
      const [x, y] = c.out.findLast(m => m.t === 'shot').rays[0]; most = Math.max(most, Math.hypot(x, y));
    }
    return most;
  };
  const still = wide(0), fast = wide(20);
  assert.ok(still < 0.009 && fast > still && fast < 0.02, `the aim from a standing car ${still}, at 72 km/h ${fast}`);
  const mag = b.p.mag[0]; b.send({ t: 'shoot', w: 0, aim: [0, 0, -1] }); assert.equal(b.p.mag[0], mag);
  now += 50; c.send({ t: 'exit', x: 4, y: 1.7, z: z + 5 }); assert.ok(!c.p.ride && c.p.z === z + 5);
  assert.ok(c.p.hp < 100 && c.p.hp > 50 && b.p.hp === 100, 'a jump at 72 km/h hurts the one who jumps, and only him: ' + c.p.hp);
  for (let i = 1; i <= 20; i++) { now += 50; c.state({ x: 4 + i * 0.3, y: 1.7, h: 1.7, z: z + 5 }); }
  for (const q of [b, c]) assert.deepEqual(q.reasons(), []);
  assert.ok(Math.abs(c.p.x - 10) < 0.01);
});
// a hidden shooter: the victim learns the side to ten degrees, not the place; the far third learns nothing of the hit
field((enter, g) => {
  const a = enter('hidden', 7, 0), b = enter('victim', 0, -40), far = enter('far', 300, 300);
  now += 3000; for (const q of [a, b, far]) q.state({ ads: true });   // over the sights: from the hip the scatter alone may miss at 40 m
  const d = [-7, -0.3, -40], l = Math.hypot(...d);
  a.send({ t: 'shoot', w: 0, aim: d.map(x => x / l) }); now += 200; g.stepBullets();
  const hurt = b.out.find(m => m.t === 'hurt');
  assert.ok(Math.abs(Math.hypot(hurt.dx, hurt.dz) - 1) < 0.01);
  assert.ok(Math.abs(Math.atan2(hurt.dx, hurt.dz) - Math.PI / 18) < 0.01);
  assert.ok(a.out.some(m => m.t === 'bhit'));
  assert.ok(!b.out.some(m => m.t === 'bhit') && !far.out.some(m => m.t === 'bhit'));
  b.p.dac.seen.set(a.p.id, now); now += 200;
  a.send({ t: 'shoot', w: 0, aim: d.map(x => x / l) }); now += 200; g.stepBullets();
  assert.equal(b.out.filter(m => m.t === 'hurt').at(-1).dx, 7);
});
// a wall is a wall at the chest and at the shins: in at a window over its sill, under a canopy on posts, and through
const inside = (x, z) => x > 5 && x < 9 && Math.abs(z) < 4;
const room = { ring: [], top: 6, wh: { top: 6 } }, canopy = { ring: [], top: 3, base: 2.75 };
const street = { ...open, buildingAt: (x, z, y = 1) => (inside(x, z) ? (x < 5.4 && y > 1.2 && y < 2.6 ? null : room) : inside(x + 20, z) ? canopy : null) };
field(enter => { const a = enter('window', 0, 0); for (let x = 0; x < 5.3; x += 0.4) { now += 50; a.state({ x, y: 1.7 + Math.min(1.3, Math.max(0, x - 3)) }); } assert.deepEqual(a.reasons(), []); }, street);
field(enter => { const a = enter('canopy', -20, 0); for (let i = 0; i < 40; i++) { now += 50; a.state({ x: a.at.x + 0.5 }); if (a.at.x > -10) break; } assert.deepEqual(a.reasons(), []); }, street);
field(enter => {
  const a = enter('through', 3, 0);
  for (let i = 0; i < 5; i++) { now += 5000; a.state({ x: 4.8 }); now += 100; a.state({ x: 6 }); assert.equal(a.p.x, 4.8); }
  assert.deepEqual(a.reasons(), ['wall']);   // held every time, the points once a house
}, street);
const visitor = (remoteAddress, forwarded) => addressOf({ socket: { remoteAddress }, headers: { 'x-forwarded-for': forwarded } });
assert.equal(visitor('127.0.0.1', '1.2.3.4, 5.6.7.8'), '5.6.7.8');
assert.equal(visitor('::ffff:127.0.0.1'), '::ffff:127.0.0.1');
assert.equal(visitor('9.9.9.9', '5.6.7.8'), '9.9.9.9');   // no proxy of ours: the header is the visitor's own word
console.log('DAC: movement, session, packet, aim, visibility, replay, collision, speed, climb, fall, silent aim, ping, run-over and passenger checks passed');
