// Physical inputs to the vehicle mix, independent of the audio device.
import assert from 'node:assert/strict';
import { cabinSeal, doppler, tyreMix } from '../src/game/vehicle-audio.mjs';

const c = { tyreSurface: [0, 1, 0, 1], rearSlip: [1, 1] };
const verge = tyreMix(c, true);
assert.equal(verge.road, 0.5);
assert.equal(verge.grit, 0.5);
assert.equal(verge.gritSide, -1);
assert.equal(verge.skidSide, 1);
assert.equal(verge.skid, 0.5);
c.loads = [2, 2, 2, 0];
assert.equal(tyreMix(c, true).skid, 0);   // right rear lifted
assert.equal(tyreMix(c, false).skid, 0.5);   // snapshots do not carry the loads
c.brakeSlip = [0, 1, 0, 0];
assert.equal(tyreMix(c, true).skidSide, 1);   // locked right front
for (const state of ['air', 'tumble']) {
  const away = tyreMix({ ...c, [state]: true }, true);
  assert.deepEqual([away.contact, away.grit, away.skid, away.road], [0, 0, 0, 0]);
}
const tile = tyreMix({ tyreSurface: [2, 2, 2, 2] }, true);
assert.equal(tile.stones, 1);
assert.equal(tile.road, 1);
assert.equal(tile.gritSide, 0);
assert(tile.grit > 0 && tile.grit < 1);

assert.equal(cabinSeal({}, false), 0);
const pane = { craze: 1, gone: 0 };
c.glass = { p: [pane] };
assert.equal(cabinSeal(c, true), 1);   // cracked but not yet gone
pane.gone = 0.5;
const mid = cabinSeal(c, true);
pane.gone = 1.05;
assert(cabinSeal(c, true) < mid && mid < 1 && cabinSeal(c, true) > 0);
assert.equal(cabinSeal(c, false), 0);

for (const dt of [0.01, 0.05, 0.1]) {
  const h = {};
  assert.equal(doppler(h, 55, dt), 1);
  let pitch;
  for (let i = 1; i <= 1 / dt; i++) pitch = doppler(h, 55 - 20 * dt * i, dt);
  assert(Math.abs(pitch - 343 / 323) < 0.00001);
  for (let i = 1; i <= 1 / dt; i++) pitch = doppler(h, 35 + 20 * dt * i, dt);
  assert(Math.abs(pitch - 343 / 363) < 0.00001);
  assert.equal(doppler(h, null, dt), 1);   // enter
  assert.equal(doppler(h, 3, dt), 1);   // leave
  assert.equal(doppler(h, 65, 1), 1);   // browser resumed
}
console.log('Vehicle sound: tyre contact, panes, pass-by and seat changes OK');
