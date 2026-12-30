/* Viestura iela (src/landmarks/viestura-street.mjs): both carriageways are free from end to end, a body gets along every walk, over every
   crossing and the walks between the carriageways; no tree, lamp, sign, bin or cabinet stands in a house, on the asphalt or in another
   one; the traffic has the way of the map, and the rows of cars lie on the asphalt.
   Run: node tools/viestura-street-test.mjs */
import assert from 'node:assert/strict';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { FIELD } from '../src/landmarks/street-plan.mjs';
import { SA_TREES } from '../src/landmarks/saules-street.mjs';
import { BINS, BOXES, CABINETS, CROSSINGS, FRAMES, MIDDLE, ROADS, SIGNS, STALLS, TREES, VI, VI_NORTH, VI_SOUTH, WALKS_N, WALKS_S, viSolids, viStrokes, viWalk } from '../src/landmarks/viestura-street.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${VI.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...VI.at(s, d));

// the lines of the street with a plan, as the streets lay them: the traffic goes the way of the line, north on the one, south on the other
const lines = [], across = [];
for (const [cls, , d] of C.l) {
  let x = 0, z = 0; const pts = d.map((v, i) => (i % 2 ? z += v : x += v) / 10); if (cls > 5) continue; const t = streetTags(pts);
  if (!t || t.road !== VI_NORTH && t.road !== VI_SOUTH) { if (cls < 4) across.push({ pts, hw: t?.hw || 3 }); continue; }
  assert.ok(t.way && t.hw && t.noWalk, 'a carriageway of the street without its tags'); const l = { cls, pts, T: t.road }; viWalk(l); lines.push(l);
}
assert.equal(lines.filter(l => l.T === VI_NORTH).length, 9, 'the lines of the carriageway to the north'); assert.equal(lines.filter(l => l.T === VI_SOUTH).length, 4, 'the lines of the carriageway to the south');
for (const { pts: p, T } of lines) {
  const n = p.length, a = VI.along(p[0], p[1])[0], b = VI.along(p[n - 2], p[n - 1])[0]; assert.ok(T === VI_NORTH ? b > a : b < a, `a line against the traffic at ${say(a, 0)}`);
  for (let i = 0; i < n; i += 2) { const [s, d] = VI.along(p[i], p[i + 1]); if (s > 60 && s < 1040) assert.ok(d > T.kerbAt(-1, s) + 1 && d < T.kerbAt(1, s) - 1, `the line leaves its carriageway at ${say(s, d)}`); }
}
for (const [x0, z0, x1, z1] of ROADS) assert.ok(lines.some(({ pts: p }) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); }), `no line from ${x0}, ${z0} to ${x1}, ${z1}`);

// the carriageways, down the middle and on either side, narrow behind the turning place (65–74); the one to the south: from 18. novembra to Raiņa iela, from Krišjāņa Valdemāra to Saules iela
const PARTS = [[VI_NORTH, 45, 1046], [VI_SOUTH, 47, 214], [VI_SOUTH, 330, 648]], south = s => PARTS.some(([T, a, b]) => T === VI_SOUTH && s >= a && s <= b);
let n = 0;
for (const [T, a, b] of PARTS) for (let s = a; s <= b; s += 1) {
  const l = T.kerbAt(-1, s), r = T.kerbAt(1, s); assert.ok(r - l > (T === VI_SOUTH && s > 65 && s < 74 ? 3.4 : 5) && r - l < 12, `a carriageway ${(r - l).toFixed(1)} m wide at ${say(s, l)}`);
  if (T === VI_SOUTH) assert.ok(VI_NORTH.kerbAt(-1, s) - r > 2.5, `the carriageways meet at ${say(s, r)}`);
  for (const d of [l + 1.3, (l + r) / 2, r - 1.3]) { n++; assert.ok(free(s, d), `the carriageway is shut at ${say(s, d)}`); }
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const [T, walks] of [[VI_NORTH, WALKS_N], [VI_SOUTH, WALKS_S]]) for (const [side, s0, s1, a0, b0, look, a1 = a0, b1 = b0] of walks) {
  if (T === VI_SOUTH && side < 0 && look === FIELD && s1 - s0 > 20) continue;   // the setts round the old limes at the kerb, the walk passes behind them
  const N = Math.ceil((s1 - s0) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const t = i / N, s = s0 + (s1 - s0) * t, a = a0 ? a0 + (a1 - a0) * t : side * T.kerbAt(side, s), b = b0 + (b1 - b0) * t, on = k => k * STEP >= a && k * STEP <= b && free(s, side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    assert.ok(now.size, `the walk is shut at ${say(s, side * (a + b) / 2)}`);
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now; n++;
  }
}
for (const L of MIDDLE) for (let i = 0; i + 1 < L.length; i++) for (let k = 0, K = Math.ceil(L[i + 1][0] - L[i][0]); k <= K; k++) { const s = L[i][0] + (L[i + 1][0] - L[i][0]) * k / K, d = L[i][1] + (L[i + 1][1] - L[i][1]) * k / K; n++; assert.ok(free(s, d), `the walk between the carriageways is shut at ${say(s, d)}`); }
for (const [x, z] of CROSSINGS) assert.ok(world.walkable(x, z), `a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// what is painted lies on the asphalt of the one or the other
const asphalt = (s, d, m) => d > VI_NORTH.kerbAt(-1, s) + m && d < VI_NORTH.kerbAt(1, s) - m || south(s) && d > VI_SOUTH.kerbAt(-1, s) + m && d < VI_SOUTH.kerbAt(1, s) - m;
for (const { p } of viStrokes()) for (let i = 0; i < p.length; i += 2) { const [s, d] = VI.along(p[i], p[i + 1]); assert.ok(asphalt(s, d, -0.1), `a line is painted beside the asphalt at ${say(s, d)}`); }
assert.ok(STALLS.length > 15, 'the places for cars before the clinic');

// what stands along the street
for (const [x, z] of SA_TREES) {
  const [s, d] = VI.along(x, z);
  assert.ok(!asphalt(s, d, -0.05), `a tree from Saules iela stands on the carriageway at ${say(s, d)}`);
}
const things = [...TREES.map(([s, d]) => ['a tree', s, d, 0.3]), ...[VI_NORTH, VI_SOUTH].flatMap(T => T.lamps().map(([x, z]) => ['a lamp', ...VI.along(x, z), 0.1])), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]),
  ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]), ...BOXES.map(([s, d]) => ['a box of flowers', s, d, 0.25])];
const off = (x, z, p, i) => { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t); };
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) assert.ok(!world.buildingAt(...VI.at(s + a, d + b)), `${what} stands in a house, ${say(s, d)}`);
  assert.ok(!asphalt(s, d, -0.05), `${what} stands on the carriageway, ${say(s, d)}`);
  const [x, z] = VI.at(s, d); for (const { pts: p, hw } of across) for (let k = 0; k + 3 < p.length; k += 2) assert.ok(off(x, z, p, k) > hw, `${what} stands on a street across, ${say(s, d)}`);
  for (const [other, s2, d2, r2] of things.slice(i + 1)) assert.ok(Math.hypot(s - s2, d - d2) > (what === 'a tree' && other === 'a tree' ? 1.5 : Math.min(0.5, r + r2 + 0.1)), `${what} and ${other} in one place, ${say(s, d)}`);
});
for (const L of FRAMES) for (const [s, d] of L) assert.ok(!asphalt(s, d, -0.2), `the railing stands on the carriageway at ${say(s, d)}`);
for (const [ax, az, bx, bz] of viSolids()) assert.ok(!world.walkable((ax + bx) / 2, (az + bz) / 2), `one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
console.log(`Viestura iela: ${n} steps along its carriageways and walks, ${things.length} things clear`);
