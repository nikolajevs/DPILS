/* The way back into a fight after a lost connection, without a browser: what the panel says of the round and whether it
   offers the button (src/game/comeback.mjs), and the server's side — the same page takes the place of its own dead
   connection, another page of the account does not (server/game.mjs, sid). Run by npm test. */
import assert from 'node:assert/strict';
import { clock, comeback } from '../src/game/comeback.mjs';
import { createGame } from '../server/game.mjs';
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
console.log('comeback: ok');
