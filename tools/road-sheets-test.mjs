#!/usr/bin/env node
/* The asphalt under the tyres (src/world/road-sheets.mjs) where the sheets of two streets lie one over the other at
   different heights: a wheel crosses from one to the other without a step. Run: node tools/road-sheets-test.mjs (npm test). */
import assert from 'node:assert/strict';
import { CAR_KINDS } from '../server/vehicles.mjs';
import { laySheets } from '../src/world/road-sheets.mjs';
import { Sense, steerAlong } from './road-swarm-sense.mjs';

// the sheets of streets: each [[x, z] of its line …], its half-width, its height over the ground at a point
function lay(streets) {
  const pos = [], idx = [];
  for (const { line, hw, h } of streets) {
    const v0 = pos.length / 3;
    line.forEach(([x, z], i) => { const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (const s of [-1, 1]) { const px = x + nx * hw * s, pz = z + nz * hw * s; pos.push(px, h(px, pz), pz); } });
    for (let i = 0; i + 1 < line.length; i++) { const k = v0 + 2 * i; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  return laySheets(pos, idx, idx.length, () => 0, 300, 300);
}
const long = { line: [[0, 200], [0, 60], [0, 10], [0, -30], [0, -200]], hw: 4, h: () => 0 }, side = { line: [[0, 0], [30, 0], [150, 0]], hw: 3, h: () => 0.16 }, cross = { line: [[-100, -100], [100, -100]], hw: 3.5, h: () => -0.14 };
const road = lay([long, side, cross]), steps = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.05); let most = 0, prev = null; for (let i = 0; i <= n; i++) { const h = road(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, 0); if (h !== null && prev !== null) most = Math.max(most, Math.abs(h - prev)); prev = h; } return most; };

// one sheet is what it was; off the asphalt there is none; a deck high over the level is not taken
assert.equal(road(0, 100, 0), 0); assert.ok(Math.abs(road(60, 1, 0) - 0.16) < 1e-6); assert.equal(road(60, 60, 0), null); assert.equal(road(0, 100, 5), null);
// along the main street, across it into the side street, over the crossing both ways, and askew: 5 cm of way change the height by no more than a few millimetres (a tyre's thud needs 5 cm)
for (const way of [[2, 50, 2, -150], [-2, 50, -2, -150], [-3.5, 0, 100, 0], [-3.5, 2, 100, -2], [-90, -99, 90, -101], [3.6, 30, -3.6, -30], [-20, -80, 20, -120]]) assert.ok(steps(...way) < 0.012, `a step of ${(100 * steps(...way)).toFixed(1)} cm along ${way}`);
// between the two sheets, never outside them
for (let x = -4; x <= 4; x += 0.25) for (let z = -3; z <= 3; z += 0.25) { const h = road(x, z, 0); assert.ok(h >= -1e-6 && h <= 0.1601, `${h} at ${x}, ${z}`); }

// and the cars feel nothing of it, turning or not
for (const kind of CAR_KINDS) for (const top of [8, 15, 27]) for (const path of [[[2, 150], [2, -190]], [[2, 100], [2, 6], [5, 2], [140, 2]]]) {
  const felt = [], a = { c: { kind, x: path[0][0], z: path[0][1], y: 0, yaw: 0, v: 8, gear: 1, clutch: 1 }, path, i: 0 };
  const s = new Sense({ ground: (x, z) => road(x, z, 0) ?? 0, road: (x, z) => (road(x, z, 0) === null ? 0 : 1), collide: () => null, blocked: () => false }, (what, x, z, v, info) => felt.push(`${what} ${x.toFixed(0)}, ${z.toFixed(0)}: ${info}`));
  for (let t = 0; t < 40 && !a.over; t += 1 / 30) s.step(a.c, steerAlong(a, top), 1 / 30);
  assert.deepEqual(felt.filter(f => !f.startsWith('shake')), [], `${kind} at ${top}`);
}
console.log('road-sheets: no step between the sheets of two streets OK');
