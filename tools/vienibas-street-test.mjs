/* Vienības iela (src/landmarks/vienibas-street.mjs): the carriageways are free from Raiņa iela to the roundabout of Cietokšņa iela, a body
   gets along every walk, along the platform of the tram, over every crossing and to the shelters; no tree, lamp, sign, bin, cabinet or
   flagpole stands in a house, on the asphalt or in another one.
   Run: node tools/vienibas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { A, BINS, CABINETS, CONTAINERS, CROSSINGS, FEET, FLAGPOLES, N, SIGNS, SMALL, STOPS, VN_A, VN_DOWN, VN_N, VN_P, VN_R, VN_S, VN_TREES, VN_UP, WALKS_A, WALKS_N, WALKS_P, WALKS_S, vnSolids, vnWalk } from '../src/landmarks/vienibas-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
// the carriageways: [the axis, the plan, from s, to s]; between Saules and Rīgas iela the street is paved and belongs to src/landmarks/vienibas-rigas.js
const ROADS = [[A, VN_A, 2, 430], [A, VN_R, 551, 588], [A, VN_S, 589, 855], [A, VN_N, 616, 855], [N, VN_P, 4, 520], [N, VN_UP, 522, 546], [N, VN_DOWN, 522, 546]], PLANS = new Set(ROADS.map(r => r[1]));
const say = (X, s, d) => `${X === A ? 'A' : 'N'} ${s.toFixed(1)}, ${d.toFixed(1)} (${X.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (X, s, d) => world.walkable(...X.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };

// the lines of the street with its plan, and the footways it moves, are in the map
const roads = [], feet = [];
for (const [cls, , d] of C.l) { const pts = whole(d); if (cls === 6) { feet.push(pts); continue; } if (cls > 3) continue; const t = streetTags(pts); if (t && PLANS.has(t.road)) roads.push({ cls, pts, T: t.road }); }
assert.equal(roads.length, 11, 'the lines of the street with its plan');
for (const [x0, z0, x1, z1] of FEET) assert.ok(feet.some(p => joins(p, x0, z0, x1, z1)), `no footway from ${x0}, ${z0} to ${x1}, ${z1}`);
// a line keeps to the carriageway of its plan, up to where it turns onto the last roundabout
for (const { pts, T } of roads) { assert.ok(vnWalk({ cls: 1, pts })); const X = ROADS.find(r => r[1] === T)[0]; for (let i = 2; i + 3 < pts.length; i += 2) { const [s, d] = X.along(pts[i], pts[i + 1]); if (X === N && s > 538) continue; assert.ok(d > T.kerbAt(-1, s) + 0.7 && d < T.kerbAt(1, s) - 0.7, `the line leaves the carriageway at ${say(X, s, d)}`); } }

let n = 0;
for (const [X, T, a, b] of ROADS) for (let s = a; s <= b; s += 1) {
  const k0 = T.kerbAt(-1, s), k1 = T.kerbAt(1, s); assert.ok(k1 - k0 > 4 && k1 - k0 < 14, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(X, s, 0)}`);
  for (const d of [k0 + 1.3, (k0 + k1) / 2, k1 - 1.3]) { n++; assert.ok(free(X, s, d), `the carriageway is shut at ${say(X, s, d)}`); }
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const [X, T, walks] of [[A, VN_A, WALKS_A], [A, VN_S, WALKS_S], [A, VN_N, WALKS_N], [N, VN_P, WALKS_P]]) for (const w of walks) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = (T === VN_S && s < 588 ? VN_R : T).reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(X, s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    assert.ok(now.size, `the walk is shut at ${say(X, s, w.side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
for (const [x, z] of CROSSINGS) assert.ok(world.walkable(x, z), `a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);
for (const { at } of STOPS) for (const [x, z] of at) { const [s, d] = A.along(x, z); assert.ok(!world.buildingAt(x, z) && [1.1, 1.4, 1.8, 2.2].some(e => free(A, s, d + e) || free(A, s, d - e)), `no way to the shelter at ${say(A, s, d)}`); }

// what stands along the street
const near = (x, z) => { const [s, d] = A.along(x, z); return s < 858 && Math.abs(d) < 22 ? [A, s, d] : [N, ...N.along(x, z)]; };
const lamps = [...PLANS].flatMap(T => T.lamps().map(([x, z]) => ['a lamp', ...near(x, z), 0.1])), trees = VN_TREES.map(([x, z]) => ['a tree', ...near(x, z), 0.3]);
const things = [...trees, ...lamps, ...SIGNS.map(([X, s, d]) => ['a sign', X, s, d, 0.06]), ...BINS.map(([X, s, d]) => ['a bin', X, s, d, 0.26]), ...CABINETS.map(([X, s, d, w]) => ['a cabinet', X, s, d, w]), ...CONTAINERS.map(([X, s, d]) => ['a container', X, s, d, 0.6]), ...FLAGPOLES.map(([X, s, d]) => ['a flagpole', X, s, d, 0.06])];
const bad = [];
things.forEach(([what, X, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...X.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(X, s, d)}`); break; }
  if (SMALL.some(([Y, a, b, w]) => Y === X && s > a && s < b && Math.abs(d) < w)) return;   // on a raised strip in the middle
  const room = what === 'a lamp' ? 0.3 : 0.05; for (const [Y, T, a, b] of ROADS) if (Y === X && s > a && s < b && d > T.kerbAt(-1, s) - room && d < T.kerbAt(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(X, s, d)}`);
  for (const [other, Y, s2, d2, r2] of things.slice(i + 1)) if (X === Y && Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(X, s, d)}`);
});
assert.deepEqual(bad, []);
for (const [ax, az, bx, bz] of vnSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
console.log(`Vienības iela: ${n} steps along its carriageways and walks, ${things.length} things clear`);
