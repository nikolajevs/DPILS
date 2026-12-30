/* The lips of the lawns follow the paving. Check both the mesh drawn by the page and the ground
   one walks on against the actual park, including its diagonal paths, the fountain and what is built round it (dubrovin-plan.mjs). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dubrovinLawns, rimMesh, turfMesh } from '../src/world/dubrovin-lawns.mjs';
import { M, Y, floor, lay, oval } from '../src/landmarks/dubrovin-plan.mjs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';

const pk = readFileSync(new URL('../parks.js', import.meta.url), 'utf8');
const parks = JSON.parse(pk.slice(pk.indexOf('=') + 1).replace(/;\s*$/, ''));
const dec = a => { let x = 0, z = 0; return Float32Array.from(a, (v, i) => (i & 1 ? z += v : x += v) / 10); };
const { C } = loadBuildingPlans(), site = (x, z) => lay(x, z, -2.6), lawns = dubrovinLawns(C, parks, dec, site), h = lawns.height;   // a level ground with what the plan digs out of it
for (const [x, z] of [[-1487, 1263], [-1995, 1320], [-1724.3, 1376.8], [-1747.1, 1401.5], [-1781.3, 1409.8]]) {
  assert.equal(h(x, z), 0, 'outside, water and paving stay put at ' + [x, z]);
}
for (const [x, z] of [[-1823.5, 1439.2], [-1738.5, 1352.5], oval(1, 0.8), M.at(56, 8)]) assert.ok(Math.abs(site(x, z) + h(x, z) - floor(x, z)) < 1e-6, 'what is built has its own level at ' + [x, z]);

// Both sides of a straight two-metre walk.
const ax = -1852.9, az = 1500.2, bx = -1826.2, bz = 1484.8, len = Math.hypot(bx - ax, bz - az);
const across = d => h((ax + bx) / 2 + d * (az - bz) / len, (az + bz) / 2 + d * (bx - ax) / len);
for (const side of [-1, 1]) {
  assert.equal(across(side * 0.9), 0);
  // out of the joint without a step, and low: a shoulder rounded over at once looked blown up
  const [edge, start, lip] = [1, 1.12, 1.45].map(d => across(side * d));
  assert.ok(edge < 0.004 && edge <= start && start < 0.02 && start < lip && lip > 0.01 && lip < 0.09, [edge, start, lip].join(' '));
}
const world = loadWorld(), by = oval(5.6, 2.8), at = world.ground(by[0], by[1]);
assert.ok(at >= Y.lawn - 0.01 && at < Y.lawn + 0.2, 'the lawn behind the wall of the fountain lies at its level: ' + at);

// the mesh of the turf over level ground
const v = [], flat = dubrovinLawns(C, parks, dec, () => Y.lawn);
let area = 0, worst = 0, high = 0;
turfMesh(flat, (x, y, z) => v.push([x, y, z]) - 1, (i, j, k) => {
  const [a, b, c] = [v[i], v[j], v[k]];
  const size = ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2;
  assert.ok(size > 0, 'upward faces'); area += size;
  const mid = n => (a[n] + b[n] + c[n]) / 3;
  if (Number.isNaN(floor(mid(0), mid(2)))) worst = Math.max(worst, Math.abs(mid(1) - flat.height(mid(0), mid(2))));
  high = Math.max(high, mid(1));
});
assert.ok(area > 24000 && area < 32000 && high > 0.15 && high < 0.32, `${area} m², ${high} m`);
assert.ok(worst < 0.025, 'walk height follows the surface even on the lip: ' + worst);
// the sheet of its edge: on both sides of the line where the turf begins, r metres over the paving
const e = [], r = 0.26; let sheet = 0;
rimMesh(flat, r, (x, y, z, d) => { assert.ok(y === 0 && d > -r - 1e-5 && d < 0.05, 'a strip along the edge: ' + d); return e.push([x, z]) - 1; }, (i, j, k) => {
  const [a, b, c] = [e[i], e[j], e[k]]; sheet += Math.abs((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) / 2;
});
assert.ok(sheet > 700 && sheet < 2500, 'the edge of the lawns: ' + sheet + ' m²');
console.log('Dubrovin turf:', Math.round(area), 'm², largest difference at a triangle centre', (worst * 100).toFixed(1), 'cm, its edge', Math.round(sheet), 'm²');
