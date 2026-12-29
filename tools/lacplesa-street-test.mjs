/* Lāčplēša iela (src/landmarks/lacplesa-street.mjs): the plan and the tags of the street (src/world/street-tags.js) say the same
   widths and pavings, no piece of the street is forgotten; the carriageway and both walks are free from end to end, the driveway
   through Vienības iela 11 as well; the walks end at the walls of the houses and not in them; no tree, pole or wall stands on the
   carriageway or shuts a walk.
   Run: node tools/lacplesa-street-test.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { ASPHALT, CROSS, CROSSINGS, LC_TREES, LENGTH, MURAL, NODES, ROADS, ROW, along, at, edge, lcLine, lcSolids } from '../src/landmarks/lacplesa-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), say = p => `s ${along(...p).map(v => v.toFixed(1)).join(', d ')}`;
const inHouse = (p, what) => assert.ok(!world.buildingAt(p[0], p[1]), `${what} stands in a house: ${say(p)}`);
const road = s => ROADS.find(([a, b]) => s >= a && s <= b);

// the lines of the street: the tags give the widths of the plan, the setts between their strips, the side of asphalt
const lines = [], drive = [];
for (const [cls, , d] of C.l) {
  let x = 0, z = 0; const pts = d.map((v, i) => (i % 2 ? z += v : x += v) / 10); if (cls > 5) continue;
  const l = { cls, pts: [...pts] }; lcLine(l); if (l.pts.some((v, i) => v !== pts[i])) drive.push(l.pts);
  const P = []; for (let i = 0; i < pts.length; i += 2) P.push(along(pts[i], pts[i + 1]));
  const s = P.map(p => p[0]), a = Math.min(...s), b = Math.max(...s); if (cls > 3 || P.some(p => Math.abs(p[1]) > 2) || b - a < 3 || a < -1 || b > LENGTH + 1) continue;
  const t = streetTags(pts), r = road((a + b) / 2), where = `s ${a.toFixed(1)}–${b.toFixed(1)}`; assert.ok(t?.walls === 'lacplesa', `a piece of the street without its tag: ${where}`); assert.ok(r, `no road of the plan at ${where}`);
  assert.equal(t.hw, r[2], `half the width at ${where}`); assert.equal(t.strip ?? 0, r[3], `the strip of cobbles at ${where}`); assert.equal(!!t.sett, r[3] > 0, `the setts at ${where}`);
  // all lines of the street run from the east to the west: the right of the way is the north
  assert.ok(s[0] > s[s.length - 1], `the line runs to the east: ${where}`);
  const side = ASPHALT.find(([q0, q1]) => (a + b) / 2 > q0 && (a + b) / 2 < q1)?.[2]; assert.equal(t.asph, side && -side, `the side of asphalt at ${where}`);
  lines.push([a, b]);
}
lines.sort((p, q) => p[0] - q[0]); let end = 0;
for (const [a, b] of lines) { assert.ok(a < end + 0.6, `the street is missing at s ${end.toFixed(1)}–${a.toFixed(1)}`); end = Math.max(end, b); }
assert.ok(end > LENGTH - 1, `the street ends at s ${end.toFixed(1)}`);

// the carriageway, the walks from the kerb to the walls, the driveway through the house
const shut = [], crossed = s => CROSS.some(([q, w]) => Math.abs(s - q) < w + 1.5); let n = 0; const bare = [];
for (const [a, b, hw] of ROADS) for (let s = a + 2; s < b - 2; s += 1) for (const d of [-1.5, 1.5]) if (!crossed(s) && !world.walkable(...at(s, d))) shut.push(say(at(s, d)));
for (const side of [-1, 1]) for (let s = 1; s < LENGTH - 1; s += 0.5) {
  const e = edge(s, side), hw = road(s)[2]; if (crossed(s)) continue; if (e < hw + 0.8) { bare.push([s, side]); continue; }
  n++; if (side < 0 && s > 958 && s < 985) continue;
  let free = false; for (let d = hw + 0.45; d < e + 0.7 && !free; d += 0.25) free = world.walkable(...at(s, side * d));   // round a shelter of the buses as well
  if (!free) shut.push(say(at(s, side * (hw + 0.6))));
  assert.ok(!world.buildingAt(...at(s, side * (Math.min(e, hw + 1.6) - 0.35))), `the walk runs into a house at s ${s}, ${side > 0 ? 'south' : 'north'}`);
}
// on the north the park comes to the kerb behind Vienības iela, and before the houses 79 and 81 only a ledge is left
const none = bare.filter(([s, side]) => side > 0 || !(s > 262 && s < 390 || s > 958 && s < 985)); assert.deepEqual(none, [], `no walk at ${none.join('; ')}`);
assert.ok(drive.length >= 5 && NODES.length === 5, `${drive.length} lines of the driveway of Vienības iela 11`);
for (let d = 4.5; d < 22; d += 0.25) if (!world.walkable(...at(195.75, d))) shut.push(`the driveway, d ${d}`);
assert.deepEqual(shut, [], `shut at ${shut.join('; ')}`);

// what stands on the street
for (const [x, z] of LC_TREES) inHouse([x, z], 'a tree');
for (const [s, d] of ROW) assert.ok(Math.abs(d) > edge(s, d) + 0.4, `a tree on the walk: s ${s}, d ${d}`);
for (const [x, z] of CROSSINGS) inHouse([x, z], 'a crossing');
for (const [ax, az, bx, bz, half, h] of lcSolids()) { assert.ok(h > 1.8 && Math.abs(along(ax, az)[1]) - half > road(MURAL.s0)[2] + 1.5, 'the painted wall leaves no walk'); for (let k = 0; k <= 1; k += 0.02) inHouse([ax + (bx - ax) * k, az + (bz - az) * k], 'the painted wall'); }
const win = {}; new Function('window', fs.readFileSync(new URL('../poles.js', import.meta.url), 'utf8'))(win); const { POLES } = win; let poles = 0;
for (let i = 0; i < POLES.length; i += 3) {
  const p = [POLES[i], POLES[i + 1]], [s, d] = along(...p); if (s < 3 || s > LENGTH - 3 || Math.abs(d) > 9 || crossed(s)) continue;
  poles++; assert.ok(Math.abs(d) > road(s)[2] + 0.05, `a pole on the carriageway: ${say(p)}`);
}
console.log(`lacplesa street OK: ${lines.length} lines, ${n} places of the walks, ${poles} poles, ${LC_TREES.length} trees`);
