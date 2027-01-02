/* Varšavas iela (src/landmarks/varsavas-street.mjs): its carriageway is free from Jātnieku iela to 18. novembra iela on both sides of the island
   under the overpass, a body gets along every walk, over the crossings and along the mapped footways that it moves; no tree, lamp, sign, bin,
   cabinet, bench or container stands in a house, on the asphalt or in another one; the fences (tools/varsavas-fences.mjs) stand out of the houses
   and off the streets and the drives.
   Run: node tools/varsavas-street-test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { BAYS, BENCHES, BINS, CABINETS, CONTAINERS, CROSSINGS, ENDS, FEET, FLAGS, ISLANDS, LAMPS, SIGNS, TREES, V, VA, WALKS, vaSolids, vaWalk } from '../src/landmarks/varsavas-street.mjs';
import { VA_OUT, vaFences, vaHedges } from './varsavas-fences.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25, TO = 1349;
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${V.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...V.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const end = (p, i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3, joins = (p, x0, z0, x1, z1) => { const n = p.length; return end(p, 0, x0, z0) && end(p, n - 2, x1, z1) || end(p, 0, x1, z1) && end(p, n - 2, x0, z0); };
const bad = [];

// the lines of the street with their plan and the footways it moves are in the map
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
assert.equal(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === VA).length, 6, 'the six lines of the street with its plan');
for (const q of FEET) assert.ok(lines.some(l => (l.cls === 6 || l.cls === 15) && joins(l.pts, ...q)), `no footway from ${q.slice(0, 2)} to ${q.slice(2, 4)}`);
for (const [x, z] of ENDS) assert.ok(lines.some(l => l.cls === 6 && (end(l.pts, 0, x, z) || end(l.pts, l.pts.length - 2, x, z))), `no footway ends at ${x}, ${z}`);

let n = 0;
const island = (s, d, r = 0) => ISLANDS.some(([a, b, c, e, f, g]) => s >= a - r && s <= b + r && d >= Math.min(c, f) - r && d <= Math.max(e, g) + r);
for (let s = 2; s <= TO; s += 1) {
  const k0 = VA.kerbAt(-1, s), k1 = VA.kerbAt(1, s); assert.ok(k1 - k0 > 7.3 && k1 - k0 < 17.5, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(s, 0)}`);
  for (const d of [k0 + 1.3, 0, k1 - 1.3]) { n++; if (!free(s, d)) bad.push(`the carriageway is shut at ${say(s, d)}`); }
}
// beside the island a lane on either side; the line the buses keep to runs over it
for (let s = 346; s <= 431; s += 1) assert.ok(-VA.kerbAt(-1, s) - 4.4 > 2.6 && VA.kerbAt(1, s) + 0.9 > 7, `no lane beside the island at ${say(s, -2.65)}`);
const ring = { cls: 2, pts: lines.find(l => l.cls <= 3 && joins(l.pts, -378.6, 441.5, -367.9, 553.7)).pts.slice() }; vaWalk(ring);
assert.ok(Math.abs(V.along(ring.pts[4], ring.pts[5])[1] + 2.65) < 0.05 || Math.abs(V.along(ring.pts[2], ring.pts[3])[1] + 2.65) < 2.7, 'the line of the street goes round the island');
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const w of WALKS) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = VA.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    n++; if (!now.size) { bad.push(`the walk is shut at ${say(s, w.side * (a + b) / 2)}, ${a.toFixed(1)} to ${b.toFixed(1)} off the axis`); open = null; continue; }
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now;
  }
}
// the footways it moves, half a metre at a time: there is room on them or beside them
for (const l of lines) {
  const q = l.cls === 6 && FEET.find(f => joins(l.pts, ...f)); if (!q) continue;
  const m = { cls: 6, pts: l.pts.slice() }; if (!vaWalk(m)) { assert.equal(q[4], null); continue; }
  const p = m.pts;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, ux = (p[i + 2] - p[i]) / L, uz = (p[i + 3] - p[i + 1]) / L;
    for (let t = 0; t <= L; t += 0.5) { n++; if (![0, -0.5, 0.5, -0.9, 0.9].some(o => world.walkable(p[i] + ux * t - uz * o, p[i + 1] + uz * t + ux * o))) bad.push(`a footway is shut at ${(p[i] + ux * t).toFixed(1)}, ${(p[i + 1] + uz * t).toFixed(1)}`); }
  }
}
for (const [x, z] of CROSSINGS) if (!world.walkable(x, z) && !world.walkable(x + 0.8, z) && !world.walkable(x, z + 0.8)) bad.push(`a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// what stands along the street
const things = [...TREES.map(([s, d, r]) => ['a tree', s, d, r < 2 ? 0.1 : 0.3]), ...LAMPS.map(([s, d]) => ['a lamp', s, d, 0.1]), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]), ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]),
  ...BENCHES.map(([s, d]) => ['a bench', s, d, 0.9]), ...CONTAINERS.map(([s, d]) => ['a container', s, d, 0.68]), ...FLAGS.map(([s, d]) => ['a flagpole', s, d, 0.12])];
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...V.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05;
  if (s < V.length - 2 && d > VA.kerbAt(-1, s) - room && d < VA.kerbAt(1, s) + room && !island(s, d, 0.1)) bad.push(`${what} stands on the carriageway, ${say(s, d)}`);
  for (const [other, s2, d2, r2] of things.slice(i + 1)) if (Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(s, d)}`);
});
// the lamps are in the city as they stand in the plan
for (const [s, d] of LAMPS) if (free(s, d)) bad.push(`no lamp at ${say(s, d)}`);
for (const [ax, az, bx, bz] of vaSolids()) if (world.walkable((ax + bx) / 2, (az + bz) / 2)) bad.push(`one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
for (const [side, a, b, w] of BAYS) for (const s of [a, b]) assert.ok(Math.abs(VA.kerbAt(side, s)) - w > 3.5, `the bay at ${say(s, side * 5)} takes the lane`);

// the fences: in yards.js as tools/varsavas-fences.mjs has them, a body does not pass, none in a house or over a carriageway
const w = {}; new Function('window', readFileSync(new URL('../yards.js', import.meta.url), 'utf8'))(w);
const have = new Set([...w.YARDS.schoolWorks, ...w.YARDS.hedges].map(r => r[2].join()));
let metres = 0;
for (const [x, z] of VA_OUT) assert.ok(!w.YARDS.works.some(([, , p]) => Math.hypot(p[0] - x, p[1] - z) < 0.6), `the fence of the works at ${x}, ${z} is back: node tools/school-hand.js yards.js`);
for (const [kind, , p] of [...vaFences(), ...vaHedges()]) {
  if (!have.has(p.join())) bad.push(`yards.js lacks a fence at ${p.slice(0, 2)}: node tools/school-hand.js yards.js`);
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); metres += L;
    for (let t = 0.5; t < L - 0.4; t += 0.5) {
      const x = p[i] + (p[i + 2] - p[i]) * t / L, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t / L, [s, d] = V.along(x, z); n++;
      if (world.buildingAt(x, z)) bad.push(`a fence (${kind}) in a house at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      else if (world.walkable(x, z)) bad.push(`one walks through a fence (${kind}) at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      if (s > 0 && d > VA.kerbAt(-1, s) - 0.15 && d < VA.kerbAt(1, s) + 0.15) bad.push(`a fence (${kind}) on the carriageway, ${say(s, d)}`);
    }
  }
}
const turn = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
for (const { cls, pts } of lines) if (cls <= 4) for (const [kind, , p] of vaFences()) for (let i = 0; i + 3 < pts.length; i += 2) for (let j = 0; j + 3 < p.length; j += 2) {
  const a = pts.slice(i, i + 2), b = pts.slice(i + 2, i + 4), c = p.slice(j, j + 2), d = p.slice(j + 2, j + 4);
  if (turn(a, b, ...c) * turn(a, b, ...d) < 0 && turn(c, d, ...a) * turn(c, d, ...b) < 0) bad.push(`a fence (${kind}) across a street at ${c}`);
}
assert.deepEqual(bad, []);
console.log(`Varšavas iela: ${n} steps along its carriageway, walks, footways and fences, ${things.length} things clear, ${Math.round(metres)} m of fences`);
