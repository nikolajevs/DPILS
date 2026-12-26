/* The radio (server/voice.mjs, game.mjs voice), no browser needed: node tools/voice-test.mjs (npm test runs it).
   1. The coding: a voice comes out of the frame close to how it went in, a frame stands on its own.
   2. The server: the own team hears at any distance, the others within 30 m and quieter with the distance, bots and the
      speaker himself get nothing; the first frame is answered with who hears; junk, a flood, a closed chat and a
      listener whose line is jammed. */
import { FIRST, FLOW, FRAME, HEAR, LAST, RATE, UP, decode, encoder, loudness } from '../server/voice.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const speech = n => Float32Array.from({ length: FRAME }, (_, k) => { const t = (n * FRAME + k) / RATE; return 0.35 * Math.sin(2 * Math.PI * 180 * t) + 0.2 * Math.sin(2 * Math.PI * 900 * t) * Math.sin(2 * Math.PI * 4 * t) + 0.05 * Math.sin(2 * Math.PI * 2600 * t); });
const err = (a, b) => { let e = 0, s = 0; for (let i = 0; i < FRAME; i++) { e += (a[i] - b[i]) ** 2; s += a[i] ** 2; } return 10 * Math.log10(s / e); };   // dB of the voice over the noise of the coding

console.log('the server:');
let clock = 1e6; const muted = new Set();
const ground = () => 0, buildingAt = () => null;
const world = { ...makePhysics(buildingAt, ground, null), ground, buildingAt, walkable: () => true };
const KEY = { Аня: 'a'.repeat(32), Боря: 'b'.repeat(32), Вера: 'c'.repeat(32), Глеб: 'd'.repeat(32) }, TEAM = { Аня: 't1', Боря: 't1' };
const g = createGame({ world, area: { cx: 0, cz: 0 }, now: () => clock, name: 'voice',
  accounts: { byKey: k => { const n = Object.keys(KEY).find(n => KEY[n] === k); return n ? { name: n } : null; }, nickOwner: () => null, seen() {}, owner: () => null },
  clans: n => (TEAM[n] ? { id: TEAM[n], tag: 'TT', name: 'Team' } : null),
  mod: { silenced: n => (muted.has(n) ? { why: '' } : null), banOf: () => null } });
function join(name, x, z) {
  const c = { text: [], heard: [], lag: 0, close() {}, send(m) { if (typeof m === 'string') c.text.push(JSON.parse(m)); else c.heard.push(decode(new Uint8Array(m).buffer)); } };
  c.h = g.attach(c); c.h.message(JSON.stringify({ t: 'join', name, key: KEY[name], x, z, yaw: 0 })); c.p = c.h.player; Object.assign(c.p, { x, y: 1.7, z }); return c;
}
const anya = join('Аня', 0, 0), borya = join('Боря', 900, 0), vera = join('Вера', 10, 0), gleb = join('Глеб', HEAR + 1, 0), all = [anya, borya, vera, gleb];
ok(all.every(c => c.p.joined), 'four are in the fight: two of one team 900 m apart, a stranger at 10 m, a stranger at 31 m');
const code = encoder(), say = (c, n, flags = 0) => { clock += 60; const pcm = speech(n); c.h.voice(Buffer.from(code(pcm, flags))); return pcm; };
const reset = () => { for (const c of all) { c.heard.length = 0; c.text.length = 0; } };
reset(); const said = [say(anya, 0, FIRST), say(anya, 1), say(anya, 2, LAST)];
ok(borya.heard.length === 3 && borya.heard.every(f => f && f.radio && f.gain === 1 && f.id === anya.p.id), 'the teammate hears every frame at full voice, over the radio');
ok(borya.heard[0].first && !borya.heard[1].first && !borya.heard[1].last && borya.heard[2].last, 'the first and the last frame are marked');
ok(vera.heard.length === 3 && !vera.heard[0].radio && Math.abs(vera.heard[0].gain - loudness(10)) < 0.005, 'the stranger near by hears a voice in the street, quieter', String(vera.heard[0]?.gain));
ok(gleb.heard.length === 0 && anya.heard.length === 0, 'the one past 30 m and the speaker himself hear nothing');
const air = anya.text.filter(m => m.t === 'air');
ok(air.length === 1 && air[0].mates.join() === String(borya.p.id), 'the speaker learns once who of the team hears', JSON.stringify(air));
reset(); say(gleb, 0, FIRST);
ok(gleb.text.find(m => m.t === 'air')?.mates.length === 0 && borya.heard.length === 0 && anya.heard.length === 0 && vera.heard.length === 1, 'without a team only those near by hear, and the speaker is told that nobody of his is there');
reset(); borya.lag = FLOW.lag + 1; say(anya, 0, FIRST); borya.lag = 0;
ok(borya.heard.length === 0 && vera.heard.length === 1, 'a listener whose line is jammed misses the voice, the others do not');
reset(); muted.add('Аня'); say(anya, 0, FIRST); say(anya, 1); muted.clear();
ok(!borya.heard.length && !vera.heard.length && anya.text.length === 1 && anya.text[0].mute === 1, 'a chat closed by the admin closes the radio');
reset(); for (const b of [Buffer.alloc(0), Buffer.alloc(UP), Buffer.alloc(UP + 1, 0x56), Buffer.from(JSON.stringify({ t: 'chat', text: 'x' }))]) anya.h.voice(b);
{ const bad = Buffer.from(code(speech(0))); bad[4] = 200; anya.h.voice(bad); }
ok(all.every(c => !c.heard.length && !c.text.length), 'anything but a frame is dropped without a word');
reset(); clock += 10000; const f = Buffer.from(code(speech(0))); for (let i = 0; i < 500; i++) anya.h.voice(f);
ok(borya.heard.length === FLOW.burst, 'a flood is cut at ' + FLOW.burst + ' frames', String(borya.heard.length));
reset(); clock += 10000; anya.h.close(); say(anya, 0, FIRST); ok(!borya.heard.length, 'who left says nothing');

console.log('the coding:');
{
  const c = encoder(), frames = [0, 1, 2, 3].map(n => c(speech(n)));
  ok(frames.every(f => f.length === UP) && UP * 8 / (FRAME / RATE) < 66000, 'a frame of 60 ms is ' + UP + ' bytes, under 66 kbit/s');
  reset(); clock += 10000; vera.h.voice(Buffer.from(frames[3]));   // frame 3 alone, the three before it lost
  const near = join('Аня', 10, 0); vera.h.voice(Buffer.from(frames[3])); const alone = near.heard[0];
  ok(alone && err(speech(3), alone.pcm) > 20, 'a frame alone decodes to the voice', alone && err(speech(3), alone.pcm).toFixed(1) + ' dB');
}
console.log(`\n${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
