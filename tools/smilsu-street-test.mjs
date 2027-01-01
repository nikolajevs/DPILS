/* Smilšu iela (src/landmarks/smilsu-street.mjs): its carriageways are free from the overpass to the roundabout and on to Jātnieku iela, a body
   gets along every walk, over the crossings and along what is left of the mapped footways; no tree, lamp, sign, bin, cabinet, bench or container
   stands in a house, on the asphalt or in another one; the fences between the houses (tools/smilsu-fences.mjs) stand off the walks and out of the houses.
   Run: node tools/smilsu-street-test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { A, B, C as IN, D as OUT, BEDS, BENCHES, BINS, CABINETS, CONTAINERS, CROSSINGS, FEET, ISLANDS, LAMPS_A, LAMPS_B, LAMPS_D, SCREENS, SIGNS, SI_BARE, SM_A, SM_B, SM_C, SM_D, TAILS, TREES, WALKS_A, WALKS_B, WALKS_C, WALKS_D, smSolids, smWalk } from '../src/landmarks/smilsu-street.mjs';
import { smFences } from './smilsu-fences.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
const STREETS = [{ X: A, T: SM_A, name: 'A', walks: WALKS_A, from: 2, to: 1430, wide: [12, 27], lamps: LAMPS_A }, { X: B, T: SM_B, name: 'B', walks: WALKS_B, from: 3, to: 257, wide: [10.4, 16.2], lamps: LAMPS_B },
  { X: IN, T: SM_C, name: 'into the roundabout', walks: WALKS_C, from: 1, to: 42, wide: [4.5, 9.5], lamps: [] }, { X: OUT, T: SM_D, name: 'out of the roundabout', walks: WALKS_D, from: 1, to: 47, wide: [7.4, 7.9], lamps: LAMPS_D }];
const say = (X, s, d) => `${STREETS.find(t => t.X === X).name} ${s.toFixed(1)}, ${d.toFixed(1)} (${X.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (X, s, d) => world.walkable(...X.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };
const bad = [];

// the lines of the street with their plan and the footways it moves are in the map
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
for (const { T, name } of STREETS) assert.ok(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === T).length >= (T === SM_A || T === SM_B ? 2 : 1), `the lines of the street ${name} with its plan`);
for (const q of [...FEET, ...TAILS]) assert.ok(lines.some(l => l.cls === 6 && joins(l.pts, ...q)), `no footway from ${q.slice(0, 2)} to ${q.slice(2, 4)}`);

let n = 0;
const island = s => ISLANDS.some(([, a, b]) => s > a - 1 && s < b + 1);
for (const { X, T, from, to, wide } of STREETS) for (let s = from; s <= to; s += 1) {
  const k0 = T.kerbAt(-1, s), k1 = T.kerbAt(1, s); assert.ok(k1 - k0 > wide[0] && k1 - k0 < wide[1], `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(X, s, 0)}`);
  for (const d of X === A || X === B ? [k0 + 1.3, -3, 2.6, k1 - 1.3] : [k0 + 1.3, (k0 + k1) / 2, k1 - 1.3]) { n++; if (!free(X, s, d)) bad.push(`the carriageway is shut at ${say(X, s, d)}`); }
  if (X === A || X === B) n++; if ((X === A || X === B) && !(X === A && island(s)) && !free(X, s, -0.45)) bad.push(`the middle of the carriageway is shut at ${say(X, s, -0.45)}`);
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const { X, T, walks } of STREETS) for (const w of walks) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = T.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(X, s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    n++; if (!now.size) { bad.push(`the walk is shut at ${say(X, s, w.side * (a + b) / 2)}, ${a.toFixed(1)} to ${b.toFixed(1)} off the axis`); open = null; continue; }
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now;
  }
}
// what is left of the footways it moves, half a metre at a time: there is room on it or beside it
for (const q of [...FEET, ...TAILS]) for (const l of lines) {
  if (l.cls !== 6 || !joins(l.pts, ...q)) continue;
  const m = { cls: 6, pts: l.pts.slice() }; if (!smWalk(m)) { assert.equal(q[4], null); continue; }
  const p = m.pts;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, ux = (p[i + 2] - p[i]) / L, uz = (p[i + 3] - p[i + 1]) / L;
    if (q[4] === A || q[4] === B) if (Math.min(Math.hypot(p[i], p[i + 1]), 1e9) && q[4].along(p[i], p[i + 1])[0] < -60) continue;   // far beyond the street
    for (let t = 0; t <= L; t += 0.5) { n++; if (![0, -0.5, 0.5, -0.9, 0.9].some(o => world.walkable(p[i] + ux * t - uz * o, p[i + 1] + uz * t + ux * o))) bad.push(`a footway is shut at ${(p[i] + ux * t).toFixed(1)}, ${(p[i + 1] + uz * t).toFixed(1)}`); }
  }
}
for (const [x, z] of CROSSINGS) if (!world.walkable(x, z) && !world.walkable(x + 0.8, z) && !world.walkable(x, z + 0.8)) bad.push(`a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// what stands along the street
const things = [...TREES.map(([X, s, d, r]) => ['a tree', X, s, d, r < 1.5 ? 0.1 : 0.3]), ...LAMPS_A.map(([s, d]) => ['a lamp', A, s, d, 0.1]), ...LAMPS_B.map(([s, d]) => ['a lamp', B, s, d, 0.1]), ...SIGNS.map(([X, s, d]) => ['a sign', X, s, d, 0.06]),
  ...BINS.map(([X, s, d]) => ['a bin', X, s, d, 0.26]), ...CABINETS.map(([X, s, d, w]) => ['a cabinet', X, s, d, w]), ...BENCHES.map(([X, s, d]) => ['a bench', X, s, d, 0.9]), ...CONTAINERS.map(([X, s, d]) => ['a container', X, s, d, 0.68]), ...BEDS.map(([X, s, d]) => ['a bed', X, s, d, 0.6])];
things.forEach(([what, X, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...X.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(X, s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05, T = X === A ? SM_A : SM_B;
  if (s > 0 && s < X.length - 2 && d > T.kerbAt(-1, s) - room && d < T.kerbAt(1, s) + room && !(X === A && ISLANDS.some(([, a, b]) => s >= a && s <= b))) bad.push(`${what} stands on the carriageway, ${say(X, s, d)}`);
  for (const [other, X2, s2, d2, r2] of things.slice(i + 1)) if (X === X2 && Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(X, s, d)}`);
});
// the lamps are in the city as they stand in the plan, and no tree where the lidar took a lamp for one
for (const { X, lamps } of STREETS) for (const [s, d] of lamps) if (free(X, s, d)) bad.push(`no lamp at ${say(X, s, d)}`);
for (const [x, z] of SI_BARE) if (![[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([a, b]) => world.walkable(x + a, z + b)) && !world.buildingAt(x, z)) bad.push(`a tree at ${x.toFixed(1)}, ${z.toFixed(1)}`);
for (const [ax, az, bx, bz] of smSolids()) if (world.walkable((ax + bx) / 2, (az + bz) / 2)) bad.push(`one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
assert.equal(SCREENS.length, 2);

// the fences: in yards.js as tools/smilsu-fences.mjs has them, a body does not pass, none in a house or over a carriageway
const w = {}; new Function('window', readFileSync(new URL('../yards.js', import.meta.url), 'utf8'))(w);
const have = new Set(w.YARDS.schoolWorks.map(r => r[2].join()));
let metres = 0;
for (const [kind, , p] of smFences()) {
  if (!have.has(p.join())) bad.push(`yards.js lacks a fence at ${p.slice(0, 2)}: node tools/school-hand.js yards.js`);
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); metres += L;
    for (let t = 0.5; t < L - 0.4; t += 0.5) {
      const x = p[i] + (p[i + 2] - p[i]) * t / L, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t / L; n++;
      if (world.buildingAt(x, z)) bad.push(`a fence (${kind}) in a house at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      else if (world.walkable(x, z)) bad.push(`one walks through a fence (${kind}) at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
}
// and none across a street or a drive of the map: but Andreja Pumpura iela, which the barrier of the overpass closes
const turn = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
for (const { cls, pts } of lines) if (cls <= 4) for (const [kind, , p] of smFences()) for (let i = 0; i + 3 < pts.length; i += 2) for (let j = 0; j + 3 < p.length; j += 2) {
  const a = pts.slice(i, i + 2), b = pts.slice(i + 2, i + 4), c = p.slice(j, j + 2), d = p.slice(j + 2, j + 4);
  if (turn(a, b, ...c) * turn(a, b, ...d) < 0 && turn(c, d, ...a) * turn(c, d, ...b) < 0 && Math.hypot(c[0] + 253, c[1] - 449) > 12) bad.push(`a fence (${kind}) across a street at ${c}`);
}
assert.deepEqual(bad, []);
console.log(`Smilšu iela: ${n} steps along its carriageways, walks, footways and fences, ${things.length} things clear, ${Math.round(metres)} m of fences`);
