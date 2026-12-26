/* The protection of a player whose page measures the video card (quiet, server/game.mjs; src/game/gpu-test.js): when it is
   given, and what ends it. Run by npm test. */
import assert from 'node:assert/strict';
import { QUIET } from '../server/combat.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';

const ground = () => 0, none = () => null;
const world = { ground, buildingAt: none, walkable: () => true, ...makePhysics(none, ground) };
let t = 100000; const game = createGame({ world, area: { cx: 0, cz: 0 }, now: () => t });
const out = [], h = game.attach({ send: s => out.push(JSON.parse(s)), close() {} }), say = m => h.message(JSON.stringify(m)), p = h.player;
const ask = () => { say({ t: 'measure', on: true }); return out.findLast(m => m.t === 'measure'); }, safe = () => t <= p.protectUntil, wait = ms => new Promise(r => setTimeout(r, ms));
try {
  say({ t: 'join', name: 'pilot', x: 0, z: 0, yaw: 0 }); assert.ok(p.alive);
  t += 60000; assert.ok(!safe(), 'the protection of the spawn is over');
  p.woundAt = t - 1000; let a = ask(); assert.deepEqual([a.on, a.why, a.left], [false, 'hurt', QUIET.calmMs - 1000]); assert.ok(!safe());
  p.woundAt = 0; p.lastShot = t - QUIET.calmMs; a = ask(); assert.equal(a.on, true);
  t += QUIET.ms - 1; assert.ok(safe(), 'for the whole measure'); t += 2; assert.ok(!safe(), 'and no longer');
  p.quiet = null; t = p.quietAt + QUIET.againMs - 4000; a = ask(); assert.deepEqual([a.on, a.why, a.left], [false, 'again', 4000]);
  t += 4000; assert.equal(ask().on, true); say({ t: 'measure', on: false }); assert.ok(safe()); t += QUIET.afterMs + 1; assert.ok(!safe(), 'the table is closed');
  t += QUIET.againMs; assert.equal(ask().on, true); p.x += QUIET.step + 0.1; await wait(300); t += 1; assert.ok(!safe(), 'a step ends it');
  t += QUIET.againMs; assert.equal(ask().on, true); say({ t: 'shoot', w: p.loadout[0], rays: [[0, 0, -1]] }); t += 1; assert.ok(!safe(), 'a shot ends it');
  t += QUIET.againMs; p.drive = {}; assert.equal(ask().why, 'car'); p.drive = null;
  p.siege = 'a'; assert.equal(ask().why, 'event'); p.siege = null;
} finally { game.stop(); }
console.log('quiet: ok');
