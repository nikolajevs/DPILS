// Exercise the actual steering, wheelspin and suspension through a change of side.
import assert from 'node:assert/strict';
import { CAR_KINDS, driveStep } from '../server/vehicles.mjs';
import { angleDelta, updateChase } from '../src/game/vehicle-camera.mjs';

const lot = { ground: () => 0, bumps: true };
for (const kind of CAR_KINDS) for (const fps of [30, 60, 120]) {
  const c = { kind, x: 0, y: 0, z: 0, yaw: 3, v: 0, crew: 1 };
  const s = { yaw: c.yaw }, dt = 1 / fps, name = kind + ' at ' + fps + ' fps';
  let eye = c.yaw, rate = 0, orbit = 0, peak = 0, error = 0, reversal = Infinity;
  const run = (str, seconds) => {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      driveStep(c, { dsc: false, thr: 1, str }, dt, lot);
      // The driver has continuous yaw, a passenger gets angles wrapped at ±π.
      const step = updateChase(s, { ...c, yaw: angleDelta(c.yaw) }, dt);
      const next = s.yaw - s.lag, nextRate = step / dt, nextOrbit = (next - eye) / dt;
      peak = Math.max(peak, Math.abs(nextRate - rate) / dt, Math.abs(nextOrbit - orbit) / dt);
      rate = nextRate; eye = next; orbit = nextOrbit;
      if (str < 0) {
        if (rate < 0) reversal = Math.min(reversal, i * dt);
        const path = c.yaw + Math.atan2(c.vl, c.v);
        error = Math.max(error, Math.abs(angleDelta(path - s.yaw)));
      }
    }
  };
  run(1, 5.25);
  assert.ok(angleDelta(c.yaw - s.yaw) > 0.45, name + ': left slide visible');
  run(-1, 2.1);
  assert.ok(angleDelta(c.yaw - s.yaw) < -0.45, name + ': right slide visible');
  assert.ok(reversal > 0.3 && reversal < 0.85 && error < 0.25, name + ': follows the road through the crossing');
  run(0, 2.2);   // the slide closes by itself, unhurried (DRIFT.home)
  assert.ok(Math.abs(angleDelta(c.yaw - s.yaw)) < 0.06, name + ': follows the exit');
  assert.ok(peak < 5.1, name + ': no snap of the eye or aim (' + peak + ' rad/s²)');
}

// With steady steering, alternating frame lengths must not pump the camera.
const c = { yaw: 0, v: 4, vl: -6, shaft: 10, ax: 6, ay: 4 };
const s = {};
for (let i = 0; i < 180; i++) {
  const dt = i % 2 ? 1 / 120 : 1 / 25;
  c.yaw += dt * 1.4;
  updateChase(s, c, dt);
  if (i > 120) assert.ok(Math.abs(s.lag - 1.4 * 0.065) < 0.003, 'the orbit stays steady across long frames');
}
const reduced = {};
updateChase(reduced, c, 1 / 60, true);
assert.ok(!reduced.lag && !reduced.power && s.extra > reduced.extra + 0.4, 'reduced motion omits pull and orbit lag');
const reverse = {};
for (let i = 0; i < 60; i++) updateChase(reverse, { yaw: 1, v: -5, vl: -2 }, 1 / 60);
assert.equal(reverse.yaw, 1, 'reversing does not turn the view around');
console.log('Chase camera passed for all cars at 30, 60 and 120 fps');
