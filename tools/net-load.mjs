/* What the fight sends to a page, by the kind of message: node tools/net-load.mjs (a local simulation, no network).
     SECONDS=60  how long it is measured (the first 5 s after the join are left out)
     PEOPLE=1    the players; the rest of the 64 are bots
     DAC=off     as a server with the anticheat off: everybody gets everybody
     OLD=1       the page of before the short table (it does not say net: 1 at the join): the whole table every time
   The first player walks about the middle of the town, the others stand round it. */
import { setTimeout as wait } from 'node:timers/promises';
import { loadWorld } from '../server/world.mjs';
import { createGame } from '../server/game.mjs';

const SECONDS = +process.env.SECONDS || 60, PEOPLE = Math.min(64, +process.env.PEOPLE || 1), DAC = process.env.DAC !== 'off', OLD = !!process.env.OLD;
const world = loadWorld(), sum = new Map(), pages = [];
const game = createGame({ world, dac: DAC, accounts: { byKey: k => ({ name: k }) }, match: null });
let on = false, longest = 0;
for (let i = 0; i < PEOPLE; i++) {
  const c = { lag: 0, rtt: 40, close() {}, send(s) {
    if (typeof s !== 'string') return;
    const m = JSON.parse(s); if (m.t === 'snap') c.got = (c.got || 0) + 1; if (m.t === 'hello') { c.x = -1487 + 12 * (i % 8); c.z = 1263 + 12 * (i >> 3); }
    if (m.t === 'correct') { c.x = m.x; c.z = m.z; }
    if (!on || i) return;   // the first one is measured
    const e = sum.get(m.t) || { n: 0, bytes: 0 }; e.n++; e.bytes += Buffer.byteLength(s); sum.set(m.t, e); if (m.t === 'board') longest = Math.max(longest, s.length);
  } };
  c.h = game.attach(c); c.seq = 0;
  c.h.message(JSON.stringify({ t: 'join', dac: 1, net: OLD ? undefined : 1, key: 'P' + i, name: 'P' + i, x: -1487 + 12 * (i % 8), z: 1263 + 12 * (i >> 3), yaw: 0 }));
  if (!c.h.player.joined) throw Error('not joined'); pages.push(c);
}
for (let i = PEOPLE; i < 64; i++) game.addBot('normal');
let ticks = 0;
const step = setInterval(() => {
  ticks++;
  for (const [i, c] of pages.entries()) {
    const p = c.h.player, say = m => c.h.message(JSON.stringify({ ...m, seq: ++c.seq }));
    if (!p.alive) { if (ticks % 20 === 0) say({ t: 'respawn' }); if (ticks % 4 === 0) say({ t: 'ack', s: c.got }); continue; }
    c.a ??= i; let x = p.x + (i ? 0 : Math.cos(c.a) * 0.25), z = p.z + (i ? 0 : Math.sin(c.a) * 0.25);
    if (!world.walkable(x + Math.cos(c.a), z + Math.sin(c.a))) { x = p.x; z = p.z; c.a += 0.3; }   // a wall ahead: he turns
    say({ t: 'state', s: c.got, x, y: world.ground(x, z) + 1.7, z, yaw: -c.a - Math.PI / 2, pitch: 0, h: 1.7, w: 0 });
    if (ticks % 40 === i % 40) say({ t: 'ping', c: ticks, rtt: 40 + Math.round(Math.random() * 12) });
  }
}, 50);
await wait(5000); on = true; const t0 = performance.now(); await wait(SECONDS * 1000); on = false; clearInterval(step); game.stop();
const s = (performance.now() - t0) / 1000, all = [...sum.values()].reduce((n, e) => n + e.bytes, 0);
console.log(`${PEOPLE} players, ${64 - PEOPLE} bots, DAC ${DAC ? 'on' : 'off'}, ${OLD ? 'the old page' : 'this page'}: ${(all / s / 1024).toFixed(2)} KB/s to one player`);
for (const [t, e] of [...sum].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 8)) console.log(`  ${t.padEnd(10)} ${(e.bytes / s / 1024).toFixed(2).padStart(6)} KB/s  ${(100 * e.bytes / all).toFixed(0).padStart(3)} %  ${(e.n / s).toFixed(2).padStart(6)} a second, ${Math.round(e.bytes / e.n)} bytes each`);
if (longest) console.log('  the longest table: ' + longest + ' characters');
process.exit(0);
