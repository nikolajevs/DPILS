/* Cietokšņa iela (src/landmarks/cietoksna-street.mjs): the carriageway is free from 18. novembra iela to the roundabout of Daugavas iela,
   a body gets along every walk, over every crossing and to the shelters; no tree, lamp, sign, bin, cabinet or bench stands in a house, on
   the asphalt or in another one.
   Run: node tools/cietoksna-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { A, ARCADE, B, BENCHES, BINS, CABINETS, CROSSINGS, CT_A, CT_B, FEET, PIT, PITS, PIT_AT, ROADS, SIGNS, STOPS, WALKS_A, WALKS_B, ctPit, ctSolids, ctWalk, CT_TREES } from '../src/landmarks/cietoksna-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25, PLAN = new Map([[A, CT_A], [B, CT_B]]);
const say = (X, s, d) => `${X === A ? 'A' : 'B'} ${s.toFixed(1)}, ${d.toFixed(1)} (${X.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (X, s, d) => world.walkable(...X.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };

// the lines of the street with its plan, and the footways it moves, are in the map
const roads = [], feet = [];
for (const [cls, , d] of C.l) { const pts = whole(d); if (cls === 6) { feet.push(pts); continue; } if (cls > 3) continue; const t = streetTags(pts); if (t && [CT_A, CT_B].includes(t.road)) roads.push({ cls, pts }); }
assert.equal(roads.length, 15, 'the lines of the street with its plan');
for (const [x0, z0, x1, z1] of ROADS) assert.ok(roads.some(l => joins(l.pts, x0, z0, x1, z1)), `no line from ${x0}, ${z0} to ${x1}, ${z1}`);
for (const [x0, z0, x1, z1] of FEET) assert.ok(feet.some(p => joins(p, x0, z0, x1, z1)), `no footway from ${x0}, ${z0} to ${x1}, ${z1}`);
// a line laid after it keeps to the carriageway
for (const l of roads) { ctWalk(l); const X = CT_A === streetTags(l.pts)?.road || A.along(l.pts[0], l.pts[1])[0] < A.length - 1 && Math.abs(A.along(l.pts[0], l.pts[1])[1]) < 9 ? A : B; for (let i = 2; i + 3 < l.pts.length; i += 2) { const [s, d] = X.along(l.pts[i], l.pts[i + 1]), T = PLAN.get(X); assert.ok(d > T.kerbAt(-1, s) + 1 && d < T.kerbAt(1, s) - 1, `the line leaves the carriageway at ${say(X, s, d)}`); } }

let n = 0;
for (const [X, a, b] of [[A, 3, 1340], [B, 40, 145], [B, 274, 340], [B, 362, 648]]) for (let s = a; s <= b; s += 1) {   // between them the bridge: water under it for the server, as under every small one
  const T = PLAN.get(X), k0 = T.kerbAt(-1, s), k1 = T.kerbAt(1, s); assert.ok(k1 - k0 > 6.2 && k1 - k0 < 14, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(X, s, 0)}`);
  for (const d of [k0 + 1.3, (k0 + k1) / 2, k1 - 1.3]) { n++; assert.ok(free(X, s, d), `the carriageway is shut at ${say(X, s, d)}`); }
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it (past the shelter between the carriageway and the track one steps down to the pavers of the track)
for (const [X, walks] of [[A, WALKS_A], [B, WALKS_B]]) for (const w of walks) {
  const T = PLAN.get(X), N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b0] = T.reach(w, s), b = b0 + (X === A && w.side > 0 && w.from === 1016 ? 1.4 : 0), on = k => k * STEP >= a && k * STEP <= b && free(X, s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    assert.ok(now.size, `the walk is shut at ${say(X, s, w.side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
// and so are the footways beside the northern part
for (const [, , , , M] of FEET) if (M) for (let i = 0; i + 1 < M.length; i++) { const [X, s0, d0] = M[i], [, s1, d1] = M[i + 1], L = Math.hypot(s1 - s0, d1 - d0), m = Math.ceil(L / 0.5); for (let k = 0; k <= m; k++) { const s = s0 + (s1 - s0) * k / m, d = d0 + (d1 - d0) * k / m; n++; assert.ok([0, -0.4, 0.4, -0.75, 0.75].some(e => free(X, s, d + e)), `the footway is shut at ${say(X, s, d)}`); } }
for (const t of [0.18, 0.5, 0.82]) for (let d = -5; d > -18; d -= 0.5) { const [a, b] = [ARCADE.a, ARCADE.b]; assert.ok(free(A, a[0] + (b[0] - a[0]) * t, d), `the arcade by the gymnasium is shut at d ${d}`); n++; }
for (const [x, z] of CROSSINGS) assert.ok(world.walkable(x, z), `a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);
for (const { at } of STOPS) for (const [x, z] of at) { const X = Math.abs(A.along(x, z)[1]) < 12 ? A : B, [s, d] = X.along(x, z), g = d < 0 ? 1 : -1; assert.ok(!world.buildingAt(x, z) && [1.1, 1.4, 1.8, 2.2].some(e => free(X, s, d + g * e)), `no way to the shelter at ${say(X, s, d)}`); }

// what stands along the street
const lamps = [...PLAN].flatMap(([X, T]) => T.lamps().map(([x, z]) => ['a lamp', X, ...X.along(x, z), 0.1])), trees = CT_TREES.map(([x, z]) => ['a tree', A, ...A.along(x, z), 0.3]);
const things = [...trees, ...lamps, ...SIGNS.map(([X, s, d]) => ['a sign', X, s, d, 0.06]), ...BINS.map(([X, s, d]) => ['a bin', X, s, d, 0.26]), ...CABINETS.map(([X, s, d, w]) => ['a cabinet', X, s, d, w]), ...BENCHES.map(([X, s, d]) => ['a bench', X, s, d, 0.9])];
const bad = [];
things.forEach(([what, X, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...X.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(X, s, d)}`); break; }
  const T = PLAN.get(X), room = what === 'a lamp' ? 0.3 : 0.05; if (!(X === B && (s < 38 || s > 145 && s < 273)) && d > T.kerbAt(-1, s) + T.strip(-1, s) - room && d < T.kerbAt(1, s) - T.strip(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(X, s, d)}`);
  for (const [other, Y, s2, d2, r2] of things.slice(i + 1)) if (X === Y && Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(X, s, d)}`);
});
assert.deepEqual(bad, []);
// a square of earth leaves room to pass between it and the wall
for (const [s, d] of PIT_AT) { const g = Math.sign(d), w = WALKS_A.find(w => w.side === g && s > w.from && s < w.to); assert.ok(w && CT_A.reach(w, s)[1] - g * d - PIT[1] > 0.8, `no room beside the tree at ${say(A, s, d)}`); assert.ok(ctPit(...A.at(s, d)), 'the foot of a tree in its square'); }
for (const [ax, az, bx, bz] of ctSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
console.log(`Cietokšņa iela: ${n} steps along its carriageway and walks, ${things.length} things clear`);
