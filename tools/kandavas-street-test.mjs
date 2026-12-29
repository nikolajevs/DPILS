/* Kandavas iela (src/landmarks/kandavas-street.mjs): both carriageways of the boulevard and the single ones past the roundabouts are free
   from end to end, a body gets along every walk, over every crossing and between the parking and the shops; no tree, lamp, sign, bin or
   cabinet stands in a house, on the asphalt or in another one.
   Run: node tools/kandavas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { BAY, BINS, BOX, BOXES, CABINETS, CROSSINGS, E, FLAGPOLES, HALF, ISLANDS_E, ISLANDS_W, ISLETS, KA_EAST, KA_POND, KA_RAIL, KA_WEST, PYLON, R, ROADS, SIGNS, TENTS, TREES, V, W, WALKS_E, WALKS_R, WALKS_V, WALKS_W, kaSolids, kaWalk } from '../src/landmarks/kandavas-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25, NAME = new Map([[W, 'W'], [E, 'E'], [R, 'R'], [V, 'V']]);
const say = (X, s, d) => `${NAME.get(X)} ${s.toFixed(1)}, ${d.toFixed(1)}`, free = (X, s, d) => world.walkable(...X.at(s, d));
const GAP = new Map([[W, 16], [E, 9.65]]), PLAN = new Map([[W, KA_WEST], [E, KA_EAST], [R, KA_RAIL], [V, KA_POND]]), ISLANDS = new Map([[W, ISLANDS_W], [E, ISLANDS_E]]);
// the middles of the carriageways on either side: of a pair off the two lines, of a single one the middle between its kerbs
const middle = (X, side, s) => { let best = null; for (const { pts } of lines) for (let i = 0; i + 3 < pts.length; i += 2) { const a = X.along(pts[i], pts[i + 1]), b = X.along(pts[i + 2], pts[i + 3]); if ((a[0] - s) * (b[0] - s) > 0 || Math.abs(a[0] - b[0]) < 0.3) continue; const d = a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); if (Math.abs(d) < 15 && (side < 0 ? best === null || d < best : best === null || d > best)) best = d; } return best; };

// the lines of the street with a plan, as the streets lay them
const lines = [];
for (const [cls, , d] of C.l) {
  let x = 0, z = 0; const pts = d.map((v, i) => (i % 2 ? z += v : x += v) / 10); if (cls > 5) continue; const t = streetTags(pts); if (!t || ![...PLAN.values()].includes(t.plan || t.road)) continue;
  const l = { cls, pts }; kaWalk(l); lines.push(l);
}
assert.equal(lines.length, 8, 'the lines of the street with its plan');
for (const [x0, z0, x1, z1] of ROADS) assert.ok(lines.some(({ pts: p }) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); }), `no line from ${x0}, ${z0} to ${x1}, ${z1}`);

// the carriageways, a line on either side
const kerbs = (X, side, s) => { const T = PLAN.get(X); if (T.kerbAt) return [T.kerbAt(-1, s), T.kerbAt(1, s)]; const m = middle(X, side, s); return m === null ? null : side < 0 ? [m - T.outer(-1, s), m + HALF] : [m - HALF, m + T.outer(1, s)]; };
let n = 0;
for (const [X, side, a, b] of [[W, -1, 22, 245], [W, 1, 22, 245], [E, -1, 28, 232], [E, 1, 28, 232], [R, 0, 32, 320], [V, 0, 24, 204]]) for (let s = a; s <= b; s += 1) {
  const m = side ? middle(X, side, s) : 0; assert.ok(m !== null, `no carriageway at ${say(X, s, side)}`);
  for (const d of side ? [m - 1.5, m + 1.5] : [kerbs(X, 0, s)[0] + 1.6, kerbs(X, 0, s)[1] - 1.6]) { n++; assert.ok(free(X, s, d), `the carriageway is shut at ${say(X, s, d)}`); }   // past the islets of grass between the lanes of R
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const [X, walks] of [[W, WALKS_W], [E, WALKS_E], [R, WALKS_R], [V, WALKS_V]]) for (const [side, s0, s1, a0, b0, , a1 = a0, b1 = b0] of walks) {
  const N = Math.ceil((s1 - s0) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const t = i / N, s = s0 + (s1 - s0) * t, K = kerbs(X, side, s), a = a0 || !K ? a0 + (a1 - a0) * t : side * (side < 0 ? K[0] : K[1]), b = b0 + (b1 - b0) * t, on = k => k * STEP >= a && k * STEP <= b && free(X, s, side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    assert.ok(now.size, `the walk is shut at ${say(X, s, side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
for (const [x, z] of CROSSINGS) assert.ok(world.walkable(x, z), `a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);
for (let s = BAY[1]; s < BAY[2]; s += 1) for (const d of [12, 16]) assert.ok(free(E, s, d), `the parking is shut at ${say(E, s, d)}`);

// what stands along the street
const inside = (P, x, z) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; };
const lamps = [...PLAN].flatMap(([X, T]) => T.lamps().map(([x, z]) => ['a lamp', X, ...X.along(x, z), 0.1]));
const things = [...TREES.map(([X, s, d]) => ['a tree', X, s, d, 0.3]), ...lamps, ...SIGNS.map(([X, s, d]) => ['a sign', X, s, d, 0.06]), ...BINS.map(([X, s, d]) => ['a bin', X, s, d, 0.26]), ...CABINETS.map(([X, s, d, w]) => ['a cabinet', X, s, d, w]),
  ...FLAGPOLES.map(([X, s, d]) => ['a flagpole', X, s, d, 0.16]), ['the board', ...PYLON, 0.75], ...BOXES.map(s => ['a box of flowers', E, s, BOX[0], BOX[1]]), ...TENTS.map(([s, d]) => ['a tent', W, s, d, 1.7])];
things.forEach(([what, X, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) assert.ok(!world.buildingAt(...X.at(s + a, d + b)), `${what} stands in a house, ${say(X, s, d)}`);
  for (const side of GAP.has(X) ? [-1, 1] : [0]) {
    if (X === E && what === 'a sign' && s < 28 || ISLETS.some(([Y, ring]) => Y === X && inside(ring, s, d))) continue;   // on the island before the light, on the islets of grass between the lanes of R
    const K = kerbs(X, side, s); if (K && s > 24 && s < X.length - 14) assert.ok(d < K[0] - 0.05 || d > K[1] + 0.05, `${what} stands on the carriageway, ${say(X, s, d)} between ${K.map(v => v.toFixed(1))}`);
  }
  for (const [other, Y, s2, d2, r2] of things.slice(i + 1)) if (X === Y) assert.ok(Math.hypot(s - s2, d - d2) > (what === 'a tree' && other === 'a tree' ? 1.5 : Math.min(0.5, r + r2 + 0.1)), `${what} and ${other} in one place, ${say(X, s, d)}`);
});
for (const [X, s, d] of TREES) { const I = ISLANDS.get(X), T = PLAN.get(X); if (I && d > middle(X, -1, s) && d < middle(X, 1, s)) assert.ok(I.some(([a, b]) => s > a + 0.8 && s < b - 0.8) && T, `a tree stands in the gap, ${say(X, s, d)}`); }
for (const [ax, az, bx, bz] of kaSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
console.log(`Kandavas iela: ${n} steps along its carriageways and walks, ${things.length} things clear`);
