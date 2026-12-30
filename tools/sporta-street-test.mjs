/* Sporta iela (src/landmarks/sporta-street.mjs): the carriageway is free from Cietokšņa iela to the roundabout of Kandavas iela, a body gets
   along the walk and the footways, up both flights of steps to the door of the hostel and over the crossing; no tree, lamp, sign, bin,
   cabinet, bench or container stands in a house, on the asphalt or in another one.
   Run: node tools/sporta-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { A, BENCHES, BINS, BOARD, CABINETS, CONTAINERS, CROSSINGS, FEET, FLIGHTS, LAMP_AT, PLANTER, SHRUBS, SIGNS, SP, SP_BARE, SP_TREES, STAIRS, WALKS, cheeks, spSolids, spWalk } from '../src/landmarks/sporta-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${A.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...A.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };

// the lines of the street with its plan, the footways it moves and the steps it draws are in the map
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
assert.equal(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === SP).length, 2, 'the lines of the street with its plan');
for (const q of FEET) assert.ok(lines.some(l => l.cls === 6 && joins(l.pts, ...q)), `no footway from ${q.slice(0, 2)} to ${q.slice(2, 4)}`);
for (const q of FLIGHTS) { const l = lines.find(l => l.cls === 15 && joins(l.pts, ...q)); assert.ok(l && !spWalk(l), `no steps from ${q.slice(0, 2)} to ${q.slice(2, 4)}`); }

let n = 0;
for (let s = 3; s <= 374; s += 1) {
  const k0 = SP.kerbAt(-1, s), k1 = SP.kerbAt(1, s); assert.ok(k1 - k0 > 7.8 && k1 - k0 < 20.6, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(s, 0)}`);
  for (const d of [k0 + 1.3, -2.5, 0.3, 3, k1 - 1.3]) { n++; assert.ok(free(s, d), `the carriageway is shut at ${say(s, d)}`); }
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const w of WALKS) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = SP.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    assert.ok(now.size, `the walk is shut at ${say(s, w.side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
// along a way of places (x, z), half a metre at a time, there is room on it or beside it
const way = (P, what, side = [0, -0.4, 0.4, -0.8, 0.8]) => { for (let i = 0; i + 1 < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[i + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1, m = Math.ceil(L / 0.5); for (let k = 0; k <= m; k++) { const x = x0 + (x1 - x0) * k / m, z = z0 + (z1 - z0) * k / m; n++; assert.ok(side.some(e => world.walkable(x - (z1 - z0) / L * e, z + (x1 - x0) / L * e)), `${what} is shut at ${say(...A.along(x, z))}`); } } };
for (const [x0, z0, x1, z1, M] of FEET) if (M) way([[x0, z0], ...M.map(q => A.at(...q)), [x1, z1]], 'a footway');
for (const { a, b, hw } of STAIRS) for (const v of [-0.6, 0, 0.6]) { const P = A.at(...a), Q = A.at(...b), L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), o = p => [p[0] - (Q[1] - P[1]) / L * v * hw, p[1] + (Q[0] - P[0]) / L * v * hw]; way([o(P), o(Q)], 'a flight of steps', [0]); }
way([[167.1, -7], STAIRS[0].a, STAIRS[0].b, [168, -21], [177, -24.5], [178.8, -25.6]].map(q => A.at(...q)), 'the way to the door of the hostel'); way([[198, -13.5], STAIRS[1].a, STAIRS[1].b, [178.8, -24.8]].map(q => A.at(...q)), 'the way to the door of the hostel');
for (const [x, z] of CROSSINGS) for (const e of [-3, 0, 3]) { const [s, d] = A.along(x, z); assert.ok(free(s, d + e), `a crossing is shut at ${say(s, d + e)}`); }

// what stands along the street
const things = [...SP_TREES.map(([x, z, , r]) => ['a tree', ...A.along(x, z), r < 1.5 ? 0.1 : 0.3]), ...LAMP_AT.map(([s, d]) => ['a lamp', s, d, 0.1]), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]), ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]), ...BENCHES.map(([s, d]) => ['a bench', s, d, 0.9]), ...CONTAINERS.map(([s, d]) => ['a container', s, d, 0.69]), ...SHRUBS.map(([s, d, w]) => ['a shrub', s, d, w / 2]), ['a board', BOARD[0], BOARD[1], BOARD[2]]];
const bad = [];
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...A.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05; if (s < 375 && d > SP.kerbAt(-1, s) - room && d < SP.kerbAt(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(s, d)}`);
  for (const [other, s2, d2, r2] of things.slice(i + 1)) if (Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(s, d)}`);
});
assert.deepEqual(bad, []);
// the lamps are in the city as they stand in the plan, and no tree where the lidar took a lamp for one
for (const [s, d] of LAMP_AT) assert.ok(!world.walkable(...A.at(s, d)), `no lamp at ${say(s, d)}`);
for (const [x, z] of SP_BARE) assert.ok(world.walkable(x + 0.3, z) || world.walkable(x, z), `a tree at ${say(...A.along(x, z))}`);
for (const [ax, az, bx, bz] of spSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
assert.equal(cheeks().length, 4); assert.ok(!free((PLANTER.from + PLANTER.to) / 2, PLANTER.d));
console.log(`Sporta iela: ${n} steps along its carriageway, walks and steps, ${things.length} things clear`);
