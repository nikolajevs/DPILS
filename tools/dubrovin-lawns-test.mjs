/* The lips of the lawns follow the paving. Check both the mesh drawn by the page and the ground
   one walks on against the actual park, including its diagonal paths and the fountain pond. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dubrovinLawns, turfMesh } from '../src/world/dubrovin-lawns.mjs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';

const pk = readFileSync(new URL('../parks.js', import.meta.url), 'utf8');
const parks = JSON.parse(pk.slice(pk.indexOf('=') + 1).replace(/;\s*$/, ''));
const dec = a => { let x = 0, z = 0; return Float32Array.from(a, (v, i) => (i & 1 ? z += v : x += v) / 10); };
const { C } = loadBuildingPlans(), lawns = dubrovinLawns(C, parks, dec), h = lawns.height;
for (const [x, z] of [[-1487, 1263], [-1995, 1320], [-1724.3, 1376.8], [-1823.5, 1439.2], [-1737.6, 1353.2], [-1747.1, 1401.5], [-1781.3, 1409.8]]) {
  assert.equal(h(x, z), 0, 'outside, water, monuments and paving stay put at ' + [x, z]);
}

// Both sides of the two-metre walk leading to the memorial.
const ax = -1815.6, az = 1431.7, bx = -1797.3, bz = 1420.4, len = Math.hypot(bx - ax, bz - az);
const across = d => h((ax + bx) / 2 + d * (az - bz) / len, (az + bz) / 2 + d * (bx - ax) / len);
for (const side of [-1, 1]) {
  assert.equal(across(side * 0.9), 0);
  const edge = across(side), start = across(side * 1.12), lip = across(side * 1.3);
  assert.ok(edge < 0.01 && edge < start && start < lip && lip > 0.03 && lip < 0.13);
}
const world = loadWorld();   // the lidar here is level across the path and the grass
assert.ok(Math.abs(world.ground(-1804, 1427) - world.ground(-1807, 1426) - h(-1804, 1427)) < 0.001);

const v = [];
let area = 0, worst = 0, high = 0;
turfMesh(lawns, (x, y, z) => v.push([x, y, z]) - 1, (i, j, k) => {
  const [a, b, c] = [v[i], v[j], v[k]];
  const size = ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2;
  assert.ok(size > 0, 'upward faces'); area += size;
  const mid = n => (a[n] + b[n] + c[n]) / 3;
  worst = Math.max(worst, Math.abs(mid(1) - h(mid(0), mid(2))));
  high = Math.max(high, mid(1));
});
assert.ok(area > 24000 && area < 32000 && high > 0.15 && high < 0.32);
assert.ok(worst < 0.025, 'walk height follows the surface even on the lip');
console.log('Dubrovin turf:', Math.round(area), 'm², largest difference at a triangle centre', (worst * 100).toFixed(1), 'cm');
