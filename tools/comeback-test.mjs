/* The way back into a fight after a lost connection, without a browser: what the panel says of the round and whether it
   offers the button (src/game/comeback.mjs), and the server's side — the same page takes the place of its own dead
   connection, another page of the account does not (server/game.mjs, sid), and what he finds in his own match: the score,
   the body, its things — and no way out of the storm's fire (server/comeback.mjs). Run by npm test. */
import assert from 'node:assert/strict';
import { clock, comeback } from '../src/game/comeback.mjs';
import { BACK, stormBody } from '../server/comeback.mjs';
import { createGame } from '../server/game.mjs';
import { createStash } from '../server/stash.mjs';
import { makePhysics } from '../server/physics.mjs';

const match = { n: 7, phase: 'fight', left: 3600000, stormIn: 2400000, joinLeft: 0, open: false };
const health = (m, storm) => ({ ok: true, servers: [{ id: 1, match: { n: 1, phase: 'over', left: 1 } }, { id: 2, match: m && { ...match, ...m }, storm }] });
const was = { srv: 2, n: 7, out: false };
const says = (h, w, can, word, late) => { const r = comeback(h, w, late); assert.equal(r.can, can, r.text); assert.match(r.text, word); };
says(null, was, false, /не отвечает/);
says({ ok: false }, was, false, /не отвечает/);
says(health({}), was, true, /шторм через 40:00/);
says(health({}), was, true, /шторм через 39:30/, 30000);   // the countdown goes on between the answers
says(health({ phase: 'storm' }, { alive: 9 }), was, true, /в живых 9.*Жизнь одна/);
says(health({ phase: 'storm' }, { alive: 9 }), { ...was, out: true }, false, /забрал вас.*1:00:00/);
says(health({ phase: 'over', left: 90000 }), was, false, /Новый через 1:30/);
says(health({ n: 8, open: true, joinLeft: 600000 }), was, true, /идёт новый.*10:00/);
says(health({ n: 8, open: true, joinLeft: 600000 }), was, false, /уже закрыт/, 600001);
says(health({ n: 8 }), was, false, /уже закрыт/);
says(health({ n: 8, phase: 'storm' }), { ...was, out: true }, false, /уже закрыт/);
says(health(null), was, true, /продолжается/);   // a server without matches
says(health({}), { ...was, srv: 5 }, false, /нет в списке/);
assert.equal(clock(3725000), '1:02:05');

const ground = () => 0, none = () => null;
const world = { ground, buildingAt: none, walkable: () => true, ...makePhysics(none, ground) };
const sessions = new Map(), game = createGame({ world, area: { cx: 0, cz: 0 }, dac: true, sessions, now: () => 100000, accounts: { byKey: name => ({ name }) } });
const join = sid => {
  const out = [], c = { closed: false }, h = game.attach({ send: s => out.push(JSON.parse(s)), close() { c.closed = true; } });
  h.message(JSON.stringify({ t: 'join', dac: 1, key: 'pilot', name: 'pilot', sid, x: 0, z: 0, yaw: 0 }));
  return { c, h, out, p: h.player };
};
try {
  const A = 'a'.repeat(24), B = 'b'.repeat(24), here = () => [...sessions.values()];
  const first = join(A);
  assert.ok(first.p.joined);
  const other = join(B); assert.equal(other.out.at(-1).t, 'duplicate'); assert.ok(!other.p.joined && !first.c.closed);
  const old = join(undefined); assert.equal(old.out.at(-1).t, 'duplicate');   // a page of an older build
  const bad = join({ x: 1 }); assert.equal(bad.out.at(-1).t, 'duplicate');
  const again = join(A);   // the connection of the first is dead, but nobody has told the server
  assert.ok(again.p.joined && first.c.closed); assert.deepEqual(here(), [again.p]);
  assert.equal(again.out.find(m => m.t === 'hello').board.filter(b => b.name === 'pilot').length, 1, 'one body of the player on the field');
  first.h.close();   // the dead connection is noticed at last: the new one stays
  assert.deepEqual(here(), [again.p]);
  again.h.close(); assert.equal(sessions.size, 0);
  const plain = join(undefined); assert.ok(plain.p.joined);
  assert.equal(join(undefined).out.at(-1).t, 'duplicate'); plain.h.close();   // no sid is not «the same page»
} finally { game.stop(); }

// the body in the storm: inside — as it was; outside — on the near edge for the health of the run
{
  const c = { x: 0, z: 0, r: 100 }, b = { x: 50, z: 0, hp: 40 };
  assert.deepEqual(stormBody(b, c, 10, 11), b);
  const near = stormBody({ x: 210, z: 0, hp: 80, burning: true }, c, 4, 11); assert.equal(near.hp, 40); assert.ok(near.x > 90 && near.x < 100);
  assert.equal(stormBody({ x: 900, z: 0, hp: 80, burning: true }, c, 4, 11), null);
  assert.equal(stormBody({ x: 900, z: 0, hp: 80 }, c, 4, 11).hp, BACK.minHp);
  assert.equal(stormBody({ x: 900, z: 0, hp: 9 }, c, 4, 11).hp, 9);
}

// back in the same match
{
  const L = 7200000, key = c => c.repeat(32), stash = createStash({ now: () => t }); let t = 1000 * L + 60000;
  const g = createGame({ world, area: { cx: 0, cz: 0 }, stash, now: () => t, match: { len: L, graceMs: 0 }, accounts: { byKey: k => ({ name: 'n' + k[0] }) } }); g.stop();
  const seat = (c, x = 0, z = 0) => {
    const out = [], conn = { closed: false }, h = g.attach({ send: s => out.push(JSON.parse(s)), close() { conn.closed = true; } });
    h.message(JSON.stringify({ t: 'join', key: key(c), name: 'n' + c, x, z, yaw: 0 }));
    return { h, p: h.player, conn, last: k => out.filter(m => m.t === k).at(-1) };
  };
  const wait = ms => { t += ms; g.stepMatch(); };
  seat('b', 50); seat('c', 60);
  let a = seat('a', 100);
  assert.equal(a.last('hello').back, undefined); assert.equal(a.last('spawn').back, undefined);
  const own0 = stash.view('na').items;
  Object.assign(a.p, { kills: 7, deaths: 2, hp: 30, streak: 4 }); a.p.mag[a.p.loadout[0]] = 3; a.p.nades = 0; a.p.pack[5] = 'optic';   // an optic he found
  const guns = a.p.loadout.slice(), attach = a.p.attach.slice();
  a.h.close(); wait(20000); a = seat('a', -500);
  assert.deepEqual([a.p.kills, a.p.deaths, a.p.hp, a.p.streak, a.p.x, a.p.z], [7, 2, 30, 4, 100, 0], 'the score, the health and the place');
  assert.equal(a.last('hello').back, 2); assert.equal(a.last('spawn').back, 1); assert.equal(a.last('spawn').hp, 30);
  assert.deepEqual([a.p.mag[guns[0]], a.p.nades, a.p.pack.filter(k => k === 'optic').length], [3, 0, 1], 'the rounds and the things, no free refill');
  assert.deepEqual(a.p.loadout, guns); assert.deepEqual(a.p.attach, attach);
  assert.deepEqual(stash.view('na').items, own0, 'the stash gave the same things back, none twice');

  a.h.close(); stash.sell('na', 'optic', 1); a = seat('a', -500);   // sold in the lobby: the kit goes on, the body is the same
  assert.equal(a.p.pack.includes('optic'), false); assert.equal(a.p.x, 100); assert.equal(a.p.hp, 30);
  a.h.close(); stash.setKit('na', { guns: [null, null], attach: [null, null], pack: ['med'] }); a = seat('a', -500);   // another kit put together
  assert.equal(a.p.meds, 1); assert.equal(a.p.x, 100);

  a.p.hurtAt = t; a.h.close(); assert.equal([...g.bags.values()].filter(b => b.gun == null).length, 1, 'in the middle of a fight the things lie on the ground'); a = seat('a', -500);
  assert.deepEqual([a.p.kills, a.p.hp, a.p.x], [7, 30, 100]);

  a.h.close(); wait(BACK.bodyMs + 1); a = seat('a', -500);   // too long away: a new body, the old score
  assert.deepEqual([a.p.kills, a.p.hp, a.p.x, a.last('hello').back], [7, 100, -500, 1]);
  a.p.alive = false; a.p.deaths = 3; a.h.close(); a = seat('a', 200);   // left dead: a new life where he asks
  assert.deepEqual([a.p.deaths, a.p.hp, a.p.x], [3, 100, 200]);

  t = 1001 * L - 1200000; g.stepMatch(); wait(600000);
  const cur = () => g.storm.cur, put = (p, x, z) => { p.x = x; p.z = z; }, all = [...g.players.values()];
  for (const p of all) { p.hp = 100; put(p, cur().x, cur().z); }
  put(a.p, cur().x + 20, cur().z); a.p.hp = 60;
  a.h.close(); wait(1000); a = seat('a');
  assert.ok(a.p.hp === 60 && Math.hypot(a.p.x - cur().x, a.p.z - cur().z) < cur().r, 'the storm: the same body inside the circle');
  put(a.p, cur().x + cur().r + 60, cur().z); a.p.hp = 60; a.h.close(); a = seat('a');
  assert.ok(a.p.joined && a.p.hp < 60 && a.p.hp > 0 && Math.hypot(a.p.x - cur().x, a.p.z - cur().z) < cur().r, 'burning, he left: on the edge, the run paid for');
  put(a.p, cur().x + cur().r + 3000, cur().z); a.h.close(); a = seat('a');
  assert.ok(!a.p.joined && a.conn.closed && a.last('closed').out === 1, 'too far to have run: the storm has him');
  assert.equal(seat('a').last('closed').out, 1);

  t = 1001 * L + 1000; g.stepMatch(); a = seat('a', 300);   // the next match knows nothing of it
  assert.deepEqual([a.p.kills, a.p.hp, a.p.x, a.last('hello').back], [0, 100, 300, undefined]);
}
console.log('comeback: ok');
