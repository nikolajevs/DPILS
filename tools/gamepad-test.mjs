#!/usr/bin/env node
// The gamepad without a page (src/game/pad-map.mjs): the standard layout, the raw USB pads, the dead zone, the bindings.
import assert from 'node:assert/strict';
import { BUTTONS, DPAD_KEYS, PAD_ACTIONS, PAD_KEYS, bindKey, cleanKeys, deadZone, dpadOnly, dpadSticks, fitsPad, hat, kindOf, nameOf, padLabel, pressed, readPad } from '../src/game/pad-map.mjs';

const out = () => ({ b: new Float32Array(BUTTONS), ax: [0, 0, 0, 0], raw: null });
const btn = (n, on = [], v = 1) => Array.from({ length: n }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? v : 0 }));
const near = (a, b) => Math.abs(a - b) < 1e-6;

{   // ACME GS-03, as Chrome on Windows exposes it after the first press
  const pad = { connected: true, mapping: 'standard', id: 'USB Gamepad  (STANDARD GAMEPAD Vendor: 0079 Product: 0011)', buttons: btn(16, [12, 14]), axes: [] };
  assert.ok(fitsPad(pad) && dpadOnly(pad));
  assert.equal(nameOf(pad.id), 'USB Gamepad');
  const S = readPad(pad, out());
  assert.equal(S.b[12], 1); assert.equal(S.b[14], 1); assert.deepEqual(S.ax, [0, 0, 0, 0]);
  const kind = kindOf(pad.id, true);
  assert.equal(padLabel(DPAD_KEYS.aim, kind), 'L1'); assert.equal(padLabel(DPAD_KEYS.fire, kind), 'R1');
  assert.equal(padLabel(DPAD_KEYS.jump, kind), 'кн. 3'); assert.equal(padLabel(DPAD_KEYS.med, kind), '—');
  dpadSticks(S.ax, S.b, false); assert.deepEqual(S.ax, [-1, -1, 0, 0]);
  dpadSticks(S.ax, S.b, true); assert.deepEqual(S.ax, [0, 0, -1, -1]);
  readPad({ ...pad, buttons: btn(16, [13, 15]) }, S);
  dpadSticks(S.ax, S.b, false); assert.deepEqual(S.ax, [1, 1, 0, 0]);
  dpadSticks(S.ax, new Uint8Array(BUTTONS), false); assert.deepEqual(S.ax, [0, 0, 0, 0]);
  for (const bad of [null, { ...pad, connected: false }, { ...pad, mapping: '' }, { ...pad, buttons: btn(15) }]) assert.ok(!fitsPad(bad));
  for (const mapping of ['standard', '']) {
    const sticks = { ...pad, axes: [0, 0], buttons: btn(10), mapping };
    assert.ok(fitsPad(sticks) && !dpadOnly(sticks));
  }
}
{   // The cross cannot fire another action. Rebinding a shoulder leaves the old action unbound on this layout only.
  const K = cleanKeys(null, DPAD_KEYS);
  assert.ok(Object.values(K).every(b => b < 12)); assert.equal(bindKey(K, 'grenade', 5), 'fire');
  assert.equal(K.fire, -1); assert.deepEqual(cleanKeys(K, DPAD_KEYS), K); assert.equal(PAD_KEYS.fire, 7);
  assert.deepEqual(cleanKeys({ ...K, fire: 12 }, DPAD_KEYS), DPAD_KEYS);
  assert.deepEqual(cleanKeys({ ...K, fire: 5 }, DPAD_KEYS), DPAD_KEYS);
}
{   // a pad the browser knows: as it is, the triggers by their value
  const S = readPad({ mapping: 'standard', id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', buttons: btn(17, [0, 12]), axes: [0.5, -1, 0.25, 0] }, out());
  assert.equal(S.raw, null); assert.equal(S.b[0], 1); assert.equal(S.b[12], 1); assert.equal(S.b[1], 0); assert.deepEqual(S.ax, [0.5, -1, 0.25, 0]);
  const half = btn(17); half[7] = { pressed: false, value: 0.4 };
  assert.ok(near(readPad({ mapping: 'standard', id: '', buttons: half, axes: [0, 0, 0, 0] }, out()).b[7], Math.fround(0.4)));
}
{   // the cheap USB pad: △ ○ ✕ □ from 0, the right stick on 2 and 5, the cross on the hat (axis 9)
  const id = 'Generic USB Joystick (Vendor: 0079 Product: 0006)', seen = new Set(), ax = (o = {}) => Object.assign(Array(10).fill(0), { 9: 1.2857 }, o);
  let S = readPad({ mapping: '', id, buttons: btn(12, [2, 9]), axes: ax() }, out(), seen);
  assert.equal(S.b[0], 1, '✕ is the lower button'); assert.equal(S.b[9], 1, 'Start'); assert.equal([...S.b].filter(Boolean).length, 2);
  assert.equal(padLabel(0, 'x360', S.raw), 'кн. 3'); assert.equal(padLabel(12, 'x360', S.raw), '↑');
  S = readPad({ mapping: '', id, buttons: btn(12), axes: ax({ 2: 1, 5: -0.5, 9: -1 }) }, S, seen);
  assert.deepEqual(S.ax, [0, 0, 1, -0.5]); assert.equal(S.b[12], 1, 'the cross up'); assert.equal(S.b[13] + S.b[14] + S.b[15], 0);
}
{   // an axis that rests at its end is a trigger: it must not turn the view; the pair set by hand wins
  const id = 'USB Gamepad', seen = new Set(), rest = [0, 0, -1, 0, 0, -1];
  assert.deepEqual(readPad({ mapping: '', id, buttons: btn(12), axes: rest }, out(), seen).ax, [0, 0, 0, 0]);
  assert.deepEqual(readPad({ mapping: '', id, buttons: btn(12), axes: [0, 0, -1, 0.5, 1, -1] }, out(), seen, '3,4').ax, [0, 0, 0.5, 1]);
}
{   // an Xbox pad as Linux gives it: the triggers and the cross are axes, 0 before the first move
  const id = 'Microsoft X-Box 360 pad', seen = new Set();
  let S = readPad({ mapping: '', id, buttons: btn(11, [7, 9]), axes: [0, 0, 0, 0, 0, 0, 0, 0] }, out(), seen);
  assert.equal(S.b[7], 0); assert.equal(S.b[9], 1); assert.equal(S.b[10], 1);
  S = readPad({ mapping: '', id, buttons: btn(11), axes: [0, 0, -1, 0.3, 0.2, 1, -1, 0] }, S, seen);
  assert.equal(S.b[6], 0); assert.equal(S.b[7], 1); assert.equal(S.b[14], 1); assert.deepEqual(S.ax, [0, 0, 0.3, 0.2]);
}
// the hat: eight ways round and the rest
const HAT = [[1, 0, 0, 0], [1, 0, 0, 1], [0, 0, 0, 1], [0, 1, 0, 1], [0, 1, 0, 0], [0, 1, 1, 0], [0, 0, 1, 0], [1, 0, 1, 0]];
HAT.forEach((want, i) => assert.deepEqual(hat(-1 + i * 2 / 7), want, 'hat ' + i));
for (const v of [0, 1.2857, 3.2857, undefined]) assert.deepEqual(hat(v), [0, 0, 0, 0]);
// the dead zone: nothing inside, from nothing at its rim, the whole at the end, the direction kept
assert.deepEqual(deadZone(0.08, 0.08, 0.12), [0, 0]); assert.deepEqual(deadZone(NaN, 0, 0.12), [0, 0]);
assert.ok(deadZone(0.13, 0, 0.12)[0] < 0.02); assert.ok(near(deadZone(0.95, 0, 0.12)[0], 1));
{ const [x, y] = deadZone(1, 1, 0.12); assert.ok(near(Math.hypot(x, y), 1)); assert.ok(near(x, y)); }
// a trigger does not chatter: past a third down, under a fifth up
assert.equal(pressed(0.3, 0), false); assert.equal(pressed(0.3, 1), true); assert.equal(pressed(0.4, 0), true); assert.equal(pressed(0.1, 1), false);
// the bindings: each action its own button by default, a swap, what was saved made whole
assert.equal(new Set(PAD_ACTIONS.map(a => a[2])).size, PAD_ACTIONS.length);
{
  const K = { ...PAD_KEYS }, other = bindKey(K, 'jump', PAD_KEYS.reload);
  assert.equal(other, 'reload'); assert.equal(K.jump, PAD_KEYS.reload); assert.equal(K.reload, PAD_KEYS.jump); assert.deepEqual(cleanKeys(K), K);
  assert.equal(bindKey(K, 'jump', 16), undefined); assert.equal(K.jump, 16);
  for (const bad of [undefined, null, {}, { jump: 99 }, { jump: 'x' }, { jump: PAD_KEYS.fire }]) assert.deepEqual(cleanKeys(bad), PAD_KEYS);
}
// whose pad: the names on its buttons
assert.equal(kindOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'ps'); assert.equal(kindOf('054c-05c4-Wireless Controller'), 'ps');
assert.equal(kindOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'x360'); assert.equal(padLabel(0, 'ps', null), '✕'); assert.equal(padLabel(9, 'x360', null), 'Start');
assert.equal(nameOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'Xbox 360 Controller'); assert.equal(nameOf('054c-05c4-Wireless Controller'), 'Wireless Controller');
assert.equal(nameOf('Generic USB Joystick (Vendor: 0079 Product: 0006)'), 'Generic USB Joystick'); assert.equal(nameOf(''), 'Геймпад');
console.log('gamepad: the layouts, the hat, the dead zone and the bindings hold');
