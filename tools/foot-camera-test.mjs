import assert from 'node:assert/strict';
import { followFoot } from '../src/game/foot-camera.mjs';

const player = Object.freeze({ x: 10, y: 1.7, z: -16, yaw: 0, pitch: 0 });
const settings = { camDistance: 4.8, camElevation: 26, camSide: 0, camReturn: 0.35 };
const open = () => false, unobstructed = (o, d, length) => length;
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, `${x} ≠ ${y}`);

// The position and aim sent to the server stay untouched.
for (const yaw of [0, Math.PI / 2, Math.PI, -2.4]) {
  const p = Object.freeze({ ...player, yaw });
  const c = followFoot({}, p, 1 / 60, settings, open, unobstructed);
  const dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z, back = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  close(Math.hypot(dx, dy, dz), settings.camDistance);
  close(dx * Math.cos(yaw) - dz * Math.sin(yaw), 0);
  assert.ok(dy > 2 && back > 4 && c.pitch < 0);
  assert.ok(Math.atan2(dy, back) + c.pitch > 0);
  assert.ok(Math.atan2(c.y, back) + c.pitch < Math.PI / 6, 'feet visible at 60° FOV');
}
for (const camSide of [-1, 1]) {
  const s = { ...settings, camSide, camDistance: 6, camElevation: 35 };
  const c = followFoot({}, player, 0, s, open, unobstructed);
  close(c.x - player.x, camSide);
  close(Math.hypot(c.x - player.x, c.y - player.y, c.z - player.z), 6);
  assert.ok(c.y > player.y + 3);
  const wall = x => (x - player.x) * camSide >= 0.5;
  const near = followFoot({}, player, 0, s, wall, unobstructed);
  assert.ok(near.distance < 3 && near.distance > 2.98, 'shoulder cannot cross the wall');
}
{
  const state = {};
  const step = (limit, dt = 1 / 60, s = settings) => followFoot(state, player, dt, s, open, (o, d, l) => Math.min(l, limit));
  close(step(10).distance, 4.8);
  close(step(2.5).distance, 2.2);
  assert.equal(step(1.2), null);
  assert.equal(step(1.7), null);
  close(step(10, 0, { ...settings, camReturn: 0 }).distance, 4.8);
  const ceiling = (_, y) => y > player.y + 1;
  const c = followFoot(state, player, 1 / 60, settings, ceiling, unobstructed);
  assert.ok(c.y <= player.y + 1 && c.y >= player.y + 0.99);
}
const after = frames => {
  const state = { distance: 2 };
  for (let i = 0; i < frames; i++) followFoot(state, player, settings.camReturn / frames, settings, open, unobstructed);
  return state.distance;
};
close(after(10), after(50));
assert.ok(after(10) > 4.6 && after(10) < 4.8);
console.log('foot camera: framing, shoulder offset, obstructions and recovery');
