import assert from 'node:assert/strict';
import { alignFoot, followFoot, footAim } from '../src/game/foot-camera.mjs';

const player = Object.freeze({ x: 10, y: 1.7, z: -16, yaw: 0, pitch: 0 });
const settings = { camDistance: 4.8, camElevation: 26, camSide: 0, camReturn: 0.35 };
const open = () => false, unobstructed = (o, d, length) => length;
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, `${x} ≠ ${y}`);

// The orbit leaves the player's position and mouse input untouched.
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

// Changing depth at a wall edge must affect the shot, never the camera.
// Check where the shot crosses each plane using the camera's right and up axes.
for (const camSide of [-1, 0, 1]) for (const pitch of [-0.7, 0, 0.4]) {
  const p = Object.freeze({ ...player, yaw: -3.2, pitch });
  const s = { ...settings, camSide, camElevation: camSide < 0 ? 12 : 36 };
  const c = Object.freeze(followFoot({}, p, 0, s, open, unobstructed));
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch);
  const front = [-sy * cp, sp, -cy * cp], right = [cy, 0, -sy], up = [sy * sp, cp, cy * sp];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const eye = [p.x - c.x, p.y - c.y, p.z - c.z];
  for (const depth of [160, 1, 5, 400, 0]) {
    const { yaw: y, pitch: a } = footAim(p, c, front, (o, d) => {
      close(dot([o[0] - p.x, o[1] - p.y, o[2] - p.z], d), 0);
      return depth;
    });
    const shot = [-Math.sin(y) * Math.cos(a), Math.sin(a), -Math.cos(y) * Math.cos(a)];
    assert.ok(dot(shot, front) > 0, 'never shoot back towards the camera');
    const t = Math.max(depth, 0.3) / dot(shot, front);
    const point = eye.map((v, i) => v + shot[i] * t);
    close(dot(point, right), 0);
    close(dot(point, up), 0);
  }
}

// Moving against a wall carries the weapon direction into first person once.
// The correction must not change the collision probe or accumulate on return.
{
  const p = { ...player }, state = {}, s = { ...settings, camSide: 0.8, camReturn: 0 };
  const step = path => followFoot(state, p, 0, s, open, path);
  const c = step(unobstructed);
  const d = [0, Math.sin(c.pitch), -Math.cos(c.pitch)];
  const target = state.aim = footAim(p, c, d, () => 6);
  state.deltaPitch = target.pitch - p.pitch; state.deltaYaw = target.yaw - p.yaw;
  let probe;
  const wall = (o, ray) => { if (probe) ray.forEach((v, i) => close(v, probe[i])); probe = ray; return 1; };
  assert.equal(step(wall), null);
  assert.ok(alignFoot(state, p, false));
  close(p.pitch, target.pitch); close(p.yaw, target.yaw);
  assert.equal(step(wall), null);
  assert.ok(!alignFoot(state, p, false));
  p.pitch += 0.04; p.yaw -= 0.05;
  assert.ok(step(unobstructed));
  assert.ok(alignFoot(state, p, true));
  close(p.pitch, 0.04); close(p.yaw, -0.05);
  assert.ok(!alignFoot(state, p, true));
}
console.log('foot camera: framing, shoulder offset, obstructions, recovery, centred shots and aim transitions');
