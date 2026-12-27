// Timing/position checks for browser audio. No audio device or real-time waits.
import assert from 'node:assert/strict';
import { hearReload, motionCue, passEnvelope, reloadCues, reloadStage, strideGear } from '../src/game/combat-audio.mjs';
import { reloadMs } from '../server/gunplay.mjs';

function stages(w, dry, step = 16) {
  const event = hearReload(w, dry, 1000), heard = [];
  assert.equal(event.duration, reloadMs(w, dry ? 0 : 1));
  for (let t = 980; t < 1400 + event.duration; t += step) {
    const k = reloadStage(event, t, w);
    if (k) heard.push(k);
  }
  return heard;
}
for (const dt of [8, 33, 100]) {
  assert.deepEqual(stages(3, false, dt), ['magOut', 'magIn']);
  assert.deepEqual(stages(3, true, dt), ['magOut', 'magIn', 'slide']);
  assert.deepEqual(stages(0, true, dt), ['magOut', 'magIn', 'bolt']);
  assert.deepEqual(stages(4, true, dt), ['cover', 'magOut', 'magIn', 'belt', 'cover']);
  for (const w of [1, 8]) assert.deepEqual(stages(w, true, dt), ['shell']);
}
const quick = hearReload(3, false, 1000, 900);
assert.equal(reloadStage(quick, 1050, 0), null);   // a pose from before the reload
assert.equal(reloadStage(quick, 1269, 3), null);
assert.equal(reloadStage(quick, 1270, 3), 'magOut');
assert.equal(reloadStage(quick, 1666, 3), 'magIn');
const change = hearReload(0, true, 0);
assert.equal(reloadStage(change, 0, 0), null);
assert.equal(reloadStage(change, 530, 0), 'magOut');
assert.equal(reloadStage(change, 550, 3), null);
assert.equal(reloadStage(change, 1300, 0), null);   // a switch cancels even if the player switches back
assert.equal(reloadStage(hearReload(4, false, 500), 10000, 4), null);   // tab in the background
for (let w = 0; w < 9; w++) {
  for (const dry of [true, false]) {
    let last = 0;
    for (const [t] of reloadCues(w, dry)) { assert(t > last && t <= 1); last = t; }
  }
}

const fast = passEnvelope(1, 0.1, 800, -0.3, 1, 60), slow = passEnvelope(1, 0.1, 270, 0, -1, 60);
assert(fast.shock && !fast.lead && fast.start === fast.pan && fast.end > fast.pan);
assert(!slow.shock && slow.start > 0 && slow.end < 0 && slow.lead > 0);
assert.equal(fast.at, 0.1 + 1 / 343);
assert(fast.tail < slow.tail && fast.high > slow.high);
assert.equal(passEnvelope(1, 0.01, 300, 0, 1, 3).lead, 0.01);
const stop = passEnvelope(1, 0.1, 270, 0.1, 1, 0);
assert(stop.tail < 0.02 && stop.end === stop.pan);
assert.equal(passEnvelope(6, 0, 343, 0, 0, 1).level, 0);
assert(fast.level > passEnvelope(2, 0.1, 800, 0, 1, 60).level);
for (const d of [-1, 1]) {
  const edge = passEnvelope(0, 0, 342, d, -d, 500);
  assert(edge.at >= edge.lead && Math.abs(edge.start) <= 1 && Math.abs(edge.end) <= 1);
}

const gear = { running: 0, loaded: false };
const move = (speed, n) => Array.from({ length: n }, () => strideGear(gear, speed, 0.05)).filter(Boolean);
assert.deepEqual(move(10, 4), []);   // small tap on the run key
assert.deepEqual(move(0, 10), []);
assert.deepEqual(move(10, 6), ['sling']);
assert.deepEqual(move(7, 4), []);   // no chatter around the threshold
assert.deepEqual(move(11, 50), []);
assert.deepEqual(move(0, 50), ['settle']);
assert.deepEqual(move(10, 7), ['sling']);
assert.deepEqual(move(5, 6), []);

// Holding a pose or a key must never retrigger a local sound every frame.
for (const dt of [1 / 144, 1 / 30, 0.05]) {
  const s = {}, ground = { up: 0, vy: 0, crouch: false };
  const hear = (p, jump = false) => motionCue(s, p, jump);
  const hold = (p, jump = false) => Array.from({ length: 40 }, () => hear(p, jump)).filter(Boolean);
  assert.deepEqual(hold(ground, true), []);   // blocked
  assert.deepEqual(hold({ ...ground, crouch: true }), ['crouch']);
  assert.deepEqual(hold(ground), ['stand']);
  assert.deepEqual(hold({ up: 0.4, vy: -2 }, true), []);   // stepped off an edge
  hear(ground);
  assert.deepEqual(hold({ up: 0.2, vy: 6 }), []);   // blast
  hear(ground);
  assert.deepEqual(hold({ up: 0.05, vy: 5 }, true), ['jump']);
  hear(ground);
  assert.deepEqual(hold({ up: 0.05, vy: 3, wade: 0.45 }, true), ['wetJump']);
  assert.deepEqual(hold({ swim: true, splash: 5 }), []);   // the impact already has a splash
  assert.deepEqual(hold(ground), ['drain']);
  assert.deepEqual(hold({ swim: true }), ['submerge']);
  hear(ground);
  const lad = {};
  assert.deepEqual(hold({ lad }), ['rail']);
  assert.deepEqual(hold({ lad, mantle: { up: true } }), ['haul']);
  assert.deepEqual(hold(ground), []);
  assert.deepEqual(hold({ lad, mantle: { up: false } }), ['rail']);
  assert.deepEqual(hold({ lad }), []);
  assert.deepEqual(hold({ up: 0.002, vy: 2.5 }, true), ['pushOff']);
  for (const quick of [false, true]) {
    const vault = { quick, t: 0, T: 0.87, a: 0.62 }, heard = [];
    for (vault.t = dt; vault.t < vault.T; vault.t += dt) {
      const cue = hear({ vault }, true);
      if (cue) heard.push(cue);
    }
    assert.deepEqual(heard, quick ? ['brace'] : ['brace', 'haul']);
    assert.equal(hear(ground), null);
  }
  assert.equal(hear({ vault: { t: dt, T: 1.4, a: 0.7 } }), 'brace');
  assert.deepEqual(hold(ground), []);   // server correction interrupted the climb
}
console.log('Combat sound timing, direction and movement OK');
