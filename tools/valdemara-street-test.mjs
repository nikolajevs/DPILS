/* Krišjāņa Valdemāra iela (src/landmarks/valdemara-street.mjs): the plan and the tags of the street (src/world/street-tags.js) say
   the same widths; the carriageway and both walks are free from end to end, the driveway through the house by Ģimnāzijas iela as
   well; no tree, sign, container, cabinet, bin or pole stands in a house, on the asphalt or in the way of the walk.
   Run: node tools/valdemara-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { BINS, CABINETS, CONTAINERS, FLAGPOLES, KV_TREES, LENGTH, PARK, ROADS, ROW, SIGNS, along, at, kvPaths, kvSolids, kvWalk } from '../src/landmarks/valdemara-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), say = p => `s ${along(...p).map(v => v.toFixed(1)).join(', d ')}`;
const inHouse = (p, what) => assert.ok(!world.buildingAt(p[0], p[1]), `${what} stands in a house: ${say(p)}`);
const road = s => ROADS.find(([a, b]) => s >= a && s <= b);

// the lines of the street: the tags give the widths of the plan, the walks of each side
const lines = [];
for (const [cls, name, d] of C.l) {
  let x = 0, z = 0; const pts = d.map((v, i) => (i % 2 ? z += v : x += v) / 10); if (cls > 5) continue;
  const P = []; for (let i = 0; i < pts.length; i += 2) P.push(along(pts[i], pts[i + 1])); if (P.some(p => Math.abs(p[1]) > 2) || Math.abs(P[0][0] - P[P.length - 1][0]) < 5) continue;
  const t = streetTags(pts); if (!t?.hw) continue;
  kvWalk({ cls, pts }); const s = P.map(p => p[0]), a = Math.min(...s), b = Math.max(...s), r = road((a + b) / 2); assert.ok(r, `no road of the plan at s ${a.toFixed(1)}–${b.toFixed(1)}`);
  assert.equal(t.hw, r[2], `half the width at s ${a.toFixed(1)}`); assert.equal(t.strip ?? 0, r[3], `the strip of cobbles at s ${a.toFixed(1)}`);
  lines.push({ a, b, t, back: s[0] > s[s.length - 1] });
}
assert.ok(lines.length >= ROADS.length, `${lines.length} lines of the street`);

// the carriageway, the walks at the kerb
const shut = []; let n = 0;
for (const [a, b, hw] of ROADS) for (let s = a + 2; s < b - 2; s += 1) for (const d of [-1.5, 1.5]) if (!world.walkable(...at(s, d))) shut.push(say(at(s, d)));
for (const { a, b, t, back } of lines) if (t.walk) for (const side of [-1, 1]) {
  const w = t.walk[(side > 0) !== back ? 'right' : 'left'] ?? t.walk, c = t.hw + w.verge + w.hw;
  for (let s = a + 6; s < b - 6; s += 0.5) { n++; if (![0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9].some(k => world.walkable(...at(s, side * (c + k * Math.min(1, w.hw)))))) shut.push(say(at(s, side * c))); }
}
for (const { pts } of kvPaths()) for (let i = 0; i + 3 < pts.length; i += 2) for (let [ax, az, bx, bz] = pts.slice(i), k = 0; k <= 1; k += 0.02) { const p = [ax + (bx - ax) * k, az + (bz - az) * k]; if (!world.walkable(...p)) shut.push(`the driveway, ${say(p)}`); }
assert.deepEqual(shut, [], `shut at ${shut.join('; ')}`);

// what stands on the street
for (const [x, z] of KV_TREES) inHouse([x, z], 'a tree');
for (const [s, d] of ROW) { const [, , hw, strip] = road(s); assert.ok(strip ? Math.abs(d) > hw - strip + 0.4 && Math.abs(d) < hw - 0.4 : Math.abs(d) > hw + 0.5, `a tree on the asphalt or on the kerb: s ${s}, d ${d}`); }
const things = [...SIGNS.map(q => [q, 0.35]), ...CONTAINERS.map(q => [q, 0.5]), ...CABINETS.map(q => [q, 0.3]), ...BINS.map(q => [q, 0.3]), ...FLAGPOLES.map(q => [q, 0.2])];
for (const [[s, d], r] of things) {
  for (const [u, v] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) inHouse(at(s + u, d + v), 'a thing of the walk');
  const q = road(s); if (q) assert.ok(Math.abs(d) - r > q[2] - 0.15, `on the carriageway: s ${s}, d ${d}`); assert.ok(s < PARK[0] || s > PARK[1], `in the park: s ${s}`); assert.ok(s < LENGTH);
}
for (const [ax, az, bx, bz] of kvSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through: ${say([ax, az])}`);
console.log(`Krišjāņa Valdemāra iela: ${lines.length} lines, ${n} points of the walks open, ${KV_TREES.length} trees, ${things.length} things on the walks`);
