import assert from 'node:assert/strict';
import { FightMinutes } from '../src/game/fight-minutes.mjs';

// Different rates in minutes 1, 2–4 and 5. A partial window is never a finished measurement.
const run = new FightMinutes();
for (let i = 0; i < 3600; i++) run.frame(1000 + i * 60000 / 3600, false);
assert.equal(run.fps(run.first), null);
run.frame(61000, false);
assert.equal(run.fps(run.first), 60);
for (let i = 1; i <= 1800; i++) run.frame(61000 + i * 100, true);
for (let i = 1; i < 1800; i++) run.frame(241000 + i * 60000 / 1800, true);
assert.equal(run.fps(run.fifth), null);
run.frame(301000, true);
run.frame(601000, false);
assert.equal(run.fps(run.first), 60);
assert.equal(run.fps(run.fifth), 30);
assert.equal(run.first.modes, 1);
assert.equal(run.fifth.modes, 2);

// A hidden tab takes no time. A visible stall costs frames, even if it exceeds the game dt cap.
const paused = new FightMinutes();
for (let i = 0; i <= 1500; i++) paused.frame(i * 20, false);
paused.pause();
paused.frame(630000, true);
paused.frame(630000, true);
paused.frame(629000, true);
assert.equal(paused.elapsed, 30000);
paused.frame(640000, true);
for (let i = 1; i <= 1000; i++) paused.frame(640000 + i * 20, true);
assert.equal(paused.fps(paused.first), 41.7);
assert.equal(paused.first.modes, 3);
assert.equal(paused.fps(paused.fifth), null);

// Split a frame across each boundary instead of counting the whole frame twice.
const edge = new FightMinutes();
for (const t of [0, 59990, 60010, 239990, 240010, 299990, 300010]) edge.frame(t, false);
assert.equal(edge.first.frames, 1.5);
assert.equal(edge.fifth.frames, 2);
