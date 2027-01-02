/* Piekrastes iela (src/landmarks/piekrastes-street.mjs): its carriageway is free from Vidzemes iela to the bridge and from there to Rēzeknes iela,
   a body gets along every platform, footway and crossing, under the roof of the car park and through the car wash; no tree, lamp, sign, bin, cabinet,
   bench or container stands in a house, on the asphalt or in another one; the fences (tools/piekrastes-fences.mjs) stand out of the houses and off
   the streets and the drives.
   Run: node tools/piekrastes-street-test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { BENCHES, BINS, CABINETS, CONTAINERS, CROSSINGS, LAMPS, MASTS, OWN, PATHS, PK, POSTER, PX, SHED, SIGNS, TREES, WALKS, WASH, pkSolids, pkWalk, shedPosts } from '../src/landmarks/piekrastes-street.mjs';
import { pkFences, pkHedges } from './piekrastes-fences.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25, BRIDGE = [284, 366];
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${PX.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...PX.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const end = (p, i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3, joins = (p, x0, z0, x1, z1) => { const n = p.length; return end(p, 0, x0, z0) && end(p, n - 2, x1, z1) || end(p, 0, x1, z1) && end(p, n - 2, x0, z0); };
const bad = [];

// the lines of the street with their plan and the footways it moves are in the map
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
assert.equal(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === PK).length, 3, 'the three lines of the street with its plan');
for (const q of OWN) assert.ok(lines.some(l => l.cls === 6 && joins(l.pts, ...q)), `no footway from ${q.slice(0, 2)} to ${q.slice(2, 4)}`);

let n = 0;
for (let s = 2; s < PX.length - 2; s += 1) {
  if (s > BRIDGE[0] && s < BRIDGE[1]) continue;
  const k0 = PK.kerbAt(-1, s), k1 = PK.kerbAt(1, s); assert.ok(k1 - k0 > 7.5 && (k1 - k0 < 14 || s > 864 && s < 924), `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(s, 0)}`);
  for (const d of [k0 + 1.3, 0, k1 - 1.3]) { n++; if (!free(s, d)) bad.push(`the carriageway is shut at ${say(s, d)}`); }
}
// a platform is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const w of WALKS) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = PK.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    n++; if (!now.size) { bad.push(`the walk is shut at ${say(s, w.side * (a + b) / 2)}, ${a.toFixed(1)} to ${b.toFixed(1)} off the axis`); open = null; continue; }
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now;
  }
}
// the footways, half a metre at a time: there is room on them or beside them
const passes = (p, what) => {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, ux = (p[i + 2] - p[i]) / L, uz = (p[i + 3] - p[i + 1]) / L;
    for (let t = 0; t <= L; t += 0.5) { n++; const x = p[i] + ux * t, z = p[i + 1] + uz * t; if (![0, -0.5, 0.5, -0.9, 0.9].some(o => world.walkable(x - uz * o, z + ux * o))) bad.push(`${what} is shut at ${say(...PX.along(x, z))}`); }
  }
};
for (const l of lines) { const q = l.cls === 6 && OWN.find(f => joins(l.pts, ...f)); if (!q) continue; const m = { cls: 6, pts: l.pts.slice() }; assert.ok(pkWalk(m) && m.hw === q[5] && joins(m.pts, ...q), 'a footway keeps its ends'); passes(m.pts, 'a footway'); }
for (const [pts] of PATHS.slice(0, 4)) passes(PX.way(pts).flatMap(q => PX.at(...q)), 'a path');
for (const [x, z] of CROSSINGS) if (!world.walkable(x, z) && !world.walkable(x + 0.8, z) && !world.walkable(x, z + 0.8)) bad.push(`a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// the car park is open from its gates through under the whole roof, the car wash from both its sides
{
  const at = (e, t) => [SHED.front[0][0] + (SHED.front[1][0] - SHED.front[0][0]) * t - e * 0.142, SHED.front[0][1] + (SHED.front[1][1] - SHED.front[0][1]) * t + e * 0.99];
  for (const e of [3, 6, 13, 16]) for (let t = 0; t <= 1; t += 0.01) { n++; if (!free(...at(e, t))) bad.push(`shut under the roof of the car park at ${say(...at(e, t))}`); }
  for (const [s, d] of shedPosts()) if (free(s, d)) bad.push(`one walks through a column at ${say(s, d)}`);
  for (const [a, b] of [[[831.8, 2], [831.8, 11]], [[783, 3], [784, 12]], [[893, 14], [892.5, 30]], [[1293.6, 28], [1293.6, 15]], [[1540, 3], [1540, 14]]]) passes([...PX.at(...a), ...PX.at(...b)], 'a gate');
  const [A, B, D, E] = WASH.roof.map(q => PX.at(...q)), mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  for (const t of [0.15, 0.385, 0.615, 0.85]) passes([...mix(mix(A, E, t), mix(B, D, t), -0.15), ...mix(mix(A, E, t), mix(B, D, t), 1.15)], 'the car wash');
}

// what stands along the street
const things = [...TREES.filter(q => q[4] !== 4).map(([s, d, r]) => ['a tree', s, d, r < 2 ? 0.1 : 0.3]), ...LAMPS.map(([s, d]) => ['a lamp', s, d, 0.1]), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]), ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]),
  ...BENCHES.map(([s, d]) => ['a bench', s, d, 0.9]), ...CONTAINERS.map(([s, d]) => ['a container', s, d, 0.68]), ...MASTS.map(([s, d]) => ['a flagpole', s, d, 0.12]), ['the advertisement', ...POSTER, 0.1]];
const clear = [...OWN.filter(q => q[6] === undefined && q[5] >= 0.9)].map(q => { const m = { cls: 6, pts: [q[0], q[1], q[2], q[3]] }; pkWalk(m); return [m.pts, q[5]]; });
const off = (p, x, z) => { let b = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t)); } return b; };
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...PX.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05;
  if (d > PK.kerbAt(-1, s) - room && d < PK.kerbAt(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(s, d)}`);
  if (what !== 'a bench' && what !== 'a bin') for (const [p, hw] of clear) if (off(p, ...PX.at(s, d)) < hw - 0.35) { bad.push(`${what} stands on a footway, ${say(s, d)}`); break; }
  for (const [other, s2, d2, r2] of things.slice(i + 1)) if (Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 2.5 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(s, d)}`);
});
// the lamps are in the city as they stand in the plan
for (const [s, d] of LAMPS) if (free(s, d)) bad.push(`no lamp at ${say(s, d)}`);
for (const [ax, az, bx, bz] of pkSolids()) if (world.walkable((ax + bx) / 2, (az + bz) / 2)) bad.push(`one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);

// the fences: in yards.js as tools/piekrastes-fences.mjs has them, a body does not pass, none in a house or over a carriageway
const w = {}; new Function('window', readFileSync(new URL('../yards.js', import.meta.url), 'utf8'))(w);
const have = new Set([...w.YARDS.schoolWorks, ...w.YARDS.hedges].map(r => r[2].join()));
let metres = 0;
for (const [kind, , p] of [...pkFences(), ...pkHedges()]) {
  if (!have.has(p.join())) bad.push(`yards.js lacks a fence at ${p.slice(0, 2)}: node tools/school-hand.js yards.js`);
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); metres += L;
    for (let t = 0.5; t < L - 0.4; t += 0.5) {
      const x = p[i] + (p[i + 2] - p[i]) * t / L, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t / L, [s, d] = PX.along(x, z); n++;
      if (world.buildingAt(x, z)) bad.push(`a fence (${kind}) in a house at ${say(s, d)}`);
      else if (world.walkable(x, z)) bad.push(`one walks through a fence (${kind}) at ${say(s, d)}`);
      if (d > PK.kerbAt(-1, s) - 0.15 && d < PK.kerbAt(1, s) + 0.15) bad.push(`a fence (${kind}) on the carriageway, ${say(s, d)}`);
    }
  }
}
const turn = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
for (const { cls, pts } of lines) if (cls <= 4) for (const [kind, , p] of pkFences()) for (let i = 0; i + 3 < pts.length; i += 2) for (let j = 0; j + 3 < p.length; j += 2) {
  const a = pts.slice(i, i + 2), b = pts.slice(i + 2, i + 4), c = p.slice(j, j + 2), d = p.slice(j + 2, j + 4);
  if (turn(a, b, ...c) * turn(a, b, ...d) < 0 && turn(c, d, ...a) * turn(c, d, ...b) < 0) bad.push(`a fence (${kind}) across a street at ${say(...PX.along(...c))}`);
}
assert.deepEqual(bad, []);
console.log(`Piekrastes iela: ${n} steps along its carriageway, walks, footways and fences, ${things.length} things clear, ${Math.round(metres)} m of fences`);
