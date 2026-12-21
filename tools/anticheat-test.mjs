import assert from 'node:assert/strict';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { monitor } from '../server/anticheat.mjs';
import { budget } from '../server/ac-network.mjs';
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

// A single crossing of a high deck missing from the server grid is one advisory.
const deck = createGame({ world, area:{cx:0,cz:0}, dac:true, now:() => now });
try {
  const h = deck.attach({ send() {}, close() {} });
  h.message(JSON.stringify({ t:'join', dac:1, name:'walker', x:0, z:0, yaw:0 }));
  for (let i=0;i<300;i++) {
    now += 50;
    h.message(JSON.stringify({ t:'state', seq:i+1, x:0, y:1.7+Math.min(i*0.25,8), z:0, yaw:0, pitch:0 }));
  }
  assert.deepEqual(h.player.dac.events.map(e=>e.reason), ['float']);
  assert.equal(h.player.dac.score,10);
  assert.equal(h.player.dac.move.credit,3);
  assert.equal(h.player.dac.move.lift,3);
} finally { deck.stop(); }
console.log('DAC: movement, session, packet, aim, visibility, replay and collision checks passed');
