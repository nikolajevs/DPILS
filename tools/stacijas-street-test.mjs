/* Stacijas iela (src/landmarks/stacijas-street.mjs): the carriageway is free from 18. novembra iela to Kraujas iela, a body gets along every
   walk, over every crossing and to the shelters; no tree, lamp, sign, bin, cabinet or support of the heating pipes stands in a house, on
   the asphalt or in another one, and the pipes go clear of whoever walks or drives under them.
   Run: node tools/stacijas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { A, BINS, CABINETS, CROSSINGS, FEET, ISLANDS, ISLETS, PIPE, POSTS, SIGNS, ST, STOPS, TREES, WALKS, stSolids, stWalk } from '../src/landmarks/stacijas-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${A.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...A.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };

// the lines of the street with its plan, and the footways it moves, are in the map; a line keeps to the carriageway
const roads = [], feet = [];
for (const [cls, , d] of C.l) { const pts = whole(d); if (cls === 6) { feet.push(pts); continue; } if (cls > 3) continue; if (streetTags(pts)?.road === ST) roads.push(pts); }
assert.equal(roads.length, 7, 'the lines of the street with its plan');
for (const [x0, z0, x1, z1, M] of FEET) {
  const p = feet.find(q => joins(q, x0, z0, x1, z1)); assert.ok(p, `no footway from ${x0}, ${z0} to ${x1}, ${z1}`);
  const l = { cls: 6, pts: p.slice() }; assert.equal(stWalk(l), !!M, `the footway from ${x0}, ${z0}`); if (!M) continue;
  const E = A.at(...M.end), at = [[0, 1], [l.pts.length - 2, l.pts.length - 1]].findIndex(([i, j]) => Math.hypot(l.pts[i] - E[0], l.pts[j] - E[1]) < 0.01); assert.ok(at >= 0 && l.pts.length >= 4, `what is left of the footway from ${x0}, ${z0} does not reach the walk`);
}
for (const pts of roads) for (let i = 0; i < pts.length; i += 2) { const [s, d] = A.along(pts[i], pts[i + 1]); assert.ok(d > ST.kerbAt(-1, s) + 0.7 && d < ST.kerbAt(1, s) - 0.7, `the line leaves the carriageway at ${say(s, d)}`); }

// the islands between the lanes: cobbles and grass, a sign stands on them
const island = (s, d) => ISLANDS.some(([a, b, , , e, f]) => s > a && s < b && d > e && d < f) || ISLETS.some(L => L.some(([b, c1, d1], k) => { if (!k || s < L[k - 1][0] || s > b) return false; const [a, c0, d0] = L[k - 1], t = (s - a) / (b - a); return d > c0 + (c1 - c0) * t && d < d0 + (d1 - d0) * t; }));
let n = 0; const LENGTH = 2645;
for (let s = 2; s <= LENGTH; s += 1) {
  const k0 = ST.kerbAt(-1, s), k1 = ST.kerbAt(1, s); assert.ok(k1 - k0 > 6.2 && k1 - k0 < 17, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(s, 0)}`);
  for (const d of [k0 + 1.3, (k0 + k1) / 2, k1 - 1.3]) { if ([-0.8, 0, 0.8].some(e => island(s + e, d))) continue; n++; assert.ok(free(s, d), `the carriageway is shut at ${say(s, d)}`); }
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const w of WALKS) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = ST.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    assert.ok(now.size, `the walk is shut at ${say(s, w.side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
for (const [x, z] of CROSSINGS) assert.ok(world.walkable(x, z), `a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);
for (const { at } of STOPS) for (const [x, z] of at) { const [s, d] = A.along(x, z); assert.ok(!world.buildingAt(x, z) && [1.1, 1.4, 1.8, 2.2].some(e => free(s, d + e) || free(s, d - e)), `no way to the shelter at ${say(s, d)}`); }

// what stands along the street
const things = [...TREES.map(([s, d]) => ['a tree', s, d, 0.3]), ...ST.lamps().map(([x, z]) => ['a lamp', ...A.along(x, z), 0.1]), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]), ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]), ...POSTS.map(([s, d]) => ['a support of the pipes', s, d, 0.2])];
const bad = [];
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...A.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(s, d)}`); break; }
  const room = what === 'a lamp' ? 0.3 : 0.05; if (d > ST.kerbAt(-1, s) - room && d < ST.kerbAt(1, s) + room && !(what === 'a sign' && island(s, d))) bad.push(`${what} stands on the carriageway, ${say(s, d)}`);
  for (const [other, s2, d2, r2] of things.slice(i + 1)) if (Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(s, d)}`);
});
assert.deepEqual(bad, []);
for (const [ax, az, bx, bz] of stSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
// the pipes: low only behind the kerb, high enough over whatever is before the garages
for (const [s, d, h] of PIPE) assert.ok(h > 2.4 || d > ST.kerbAt(1, s) + 1.5, `the pipes lie on the way at ${say(s, d)}`);
console.log(`Stacijas iela: ${n} steps along its carriageway and walks, ${things.length} things clear`);
