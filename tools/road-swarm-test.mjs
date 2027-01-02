#!/usr/bin/env node
/* The senses of the road swarm (tools/road-swarm-sense.mjs) on roads made on purpose: what was hidden in the road is
   found where it lies and called by its name; a good road — straight, bent, uphill — is never blamed.
   Run: node tools/road-swarm-test.mjs (npm test). */
import assert from 'node:assert/strict';
import { CAR_KINDS } from '../server/vehicles.mjs';
import { Sense, steerAlong } from './road-swarm-sense.mjs';

const DT = 1 / 30, KINDS = ['car_vaz2107', 'car_uaz469', 'car_e60', 'car_m3', 'car_gaz24'];
// a drive north (−z) along a path; the road: HALF m to either side of it, ground(x, z), collide(c), blocked(c)
function drive(kind, top, { ground = () => 0, collide = null, blocked = null, path = [[0, 0], [0, -600]], road = () => 1, from = Math.min(top, 15), sec = 14 } = {}) {
  const felt = [], env = { ground, road, collide: collide || (() => null), blocked: blocked || (() => false) };
  const a = { c: { kind, x: path[0][0], z: path[0][1], y: ground(...path[0]), yaw: Math.atan2(path[0][0] - path[1][0], path[0][1] - path[1][1]), v: from, gear: 2, clutch: 1 }, path, i: 0 };
  const s = new Sense(env, (what, x, z, value, info) => felt.push({ what, x, z, value, info }));
  for (let t = 0; t < sec && !a.over; t += DT) s.step(a.c, steerAlong(a, top), DT);
  return { felt, c: a.c, off: a.off, kinds: new Set(felt.map(f => f.what)) };
}
const at = (r, what) => r.felt.find(f => f.what === what), say = r => r.felt.map(f => `${f.what} ${f.z.toFixed(0)}: ${f.info}`).join('; ') || 'nothing';
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

test('a level road, a hill of 8 %, a long crest and the camber: no car feels anything, at any speed', () => {
  const roads = { level: () => 0, hill: (x, z) => -0.08 * z, crest: (x, z) => 3 * Math.cos(z / 60), camber: x => -0.02 * Math.abs(x) };
  for (const kind of CAR_KINDS) for (const top of [8, 15, 27]) for (const k in roads) { const r = drive(kind, top, { ground: roads[k] }); assert.equal(r.felt.length, 0, `${kind} at ${top} on the ${k}: ${say(r)}`); }
});
test('the bends of the streets: the driver keeps the lane and blames nobody', () => {
  const bend = [[0, 0], [0, -120], [0, -124], [3, -130], [9, -133], [14, -133], [200, -133]], chicane = [[0, 0]]; for (let i = 1; i < 60; i++) chicane.push([6 * Math.sin(i / 6), -6 * i]);
  for (const kind of KINDS) for (const top of [8, 15, 27]) for (const path of [bend, chicane]) { const r = drive(kind, top, { path, sec: 30 }); assert.equal(r.felt.length, 0, `${kind} at ${top}: ${say(r)}`); assert.ok(r.off < 3, `${kind} at ${top} is ${r.off.toFixed(1)} m off`); }
});
test('a sheet of asphalt 10 cm higher in the middle of the road is a step', () => {
  for (const kind of KINDS) for (const top of [12, 27]) { const r = drive(kind, top, { ground: (x, z) => (z < -80 && z > -90 ? 0.1 : 0) }), f = at(r, 'step'); assert.ok(f, `${kind} at ${top}: ${say(r)}`); assert.ok(f.z < -78 && f.z > -93, `found at ${f.z}`); }
});
test('a washboard shakes the car', () => {
  for (const kind of KINDS) { const r = drive(kind, 15, { ground: (x, z) => (z < -80 && z > -110 ? 0.05 * Math.sin(z * 2.2) : 0) }); assert.ok(r.kinds.has('shake'), `${kind}: ${say(r)}`); const f = at(r, 'shake'); assert.ok(f.z < -78 && f.z > -125, `found at ${f.z}`); }
});
test('a hump throws the car up', () => {
  for (const kind of KINDS) { const r = drive(kind, 27, { ground: (x, z) => (z < -120 && z > -126 ? 0.9 * Math.sin((z + 120) / -6 * Math.PI) : 0), from: 22 }); assert.ok(r.kinds.has('launch'), `${kind}: ${say(r)}`); }
});
test('a wall across the road, and one that only brushes the side', () => {
  const wall = z0 => c => (c.z - 2 < z0 && c.z > z0 ? [0, 0.3, c.x, z0] : null), side = c => (c.z < -80 && c.z > -90 && c.x + 0.9 > 0.8 ? [-0.08, 0, 0.8, c.z] : null);
  for (const kind of KINDS) {
    const r = drive(kind, 15, { collide: c => { const p = wall(-90)(c); if (p) c.z += p[1]; return p; } }); assert.ok(at(r, 'wall'), `${kind}: ${say(r)}`); assert.ok(Math.abs(at(r, 'wall').z + 90) < 3);
    const q = drive(kind, 15, { collide: c => { const p = side(c); if (p) c.x += p[0]; return p; } }); assert.ok(at(q, 'wall'), `${kind}, the side: ${say(q)}`);
  }
});
test('the same wall off the asphalt is no fault of the road', () => {
  const r = drive('car_vaz2107', 15, { collide: c => (c.z < -80 && c.z > -90 ? [-0.08, 0, 5, c.z] : null), road: x => (Math.abs(x) < 4 ? 1 : 0) }); assert.equal(at(r, 'wall'), undefined, say(r));
});
test('a building that does not let in', () => { const r = drive('car_e60', 15, { blocked: c => c.z < -90 }); assert.ok(at(r, 'house'), say(r)); });
test('a pull aside turns the car off its way', () => {
  for (const kind of KINDS) { const r = drive(kind, 15, { ground: (x, z) => (z < -80 && z > -100 ? -0.35 * x : 0) }); assert.ok(r.kinds.has('swerve') || r.kinds.has('step'), `${kind}: ${say(r)}`); }
});
test('a place that carries the car over in one step is a jolt', () => {
  let once = true; const r = drive('car_vaz2107', 15, { collide: c => { if (once && c.z < -90) { once = false; c.z -= 1.5; } return null; } }); assert.ok(at(r, 'jolt'), say(r));
});
test('a step too high for the wheels takes the speed with no wall in sight', () => {
  for (const kind of KINDS) { const r = drive(kind, 12, { ground: (x, z) => (z < -80 ? 0.7 : 0) }); assert.ok(r.kinds.has('brake'), `${kind}: ${say(r)}`); }
});
console.log(`road-swarm: ${n} checks`);
