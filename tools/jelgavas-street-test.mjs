/* Jelgavas iela (src/landmarks/jelgavas-street.mjs): its carriageway is free from Jātnieku iela to Nometņu iela, over the railway and past the shoulders of
   gravel; a body gets along every walk, over the crossings and along what stays of the mapped footways; no tree, lamp, sign, bin, cabinet, bench,
   container or flagpole stands in a house, on the asphalt or in another one; the painted wall, the pylons of the pipes, the gates of the level crossing and
   the shelters stop a body; the fences (tools/jelgavas-fences.mjs) stand out of the houses and off the streets and the drives.
   Run: node tools/jelgavas-street-test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { BARE, BENCHES, BINS, CABINETS, CONTAINERS, CROSSINGS, FLAGS, GATES, J, JE, LAMPS, MURAL, SHELTERS, SIGNS, STOPS, TREES, WALKS, jeSolids, jeWalk } from '../src/landmarks/jelgavas-street.mjs';
import { JE_OUT, JE_OUT_CITY, jeFences, jeHedges } from './jelgavas-fences.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25, TO = J.length - 3;
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${J.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...J.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const bad = [];

// the lines of the street are in the map with their plan
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
assert.equal(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === JE).length, 6, 'the six lines of the street with its plan');

let n = 0;
for (let s = 2; s <= TO; s += 1) {
  const k0 = JE.kerbAt(-1, s), k1 = JE.kerbAt(1, s); assert.ok(k1 - k0 > 6.3 && k1 - k0 < 14.2, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(s, 0)}`);
  for (const d of [k0 + 1.1, (k0 + k1) / 2, k1 - 1.1]) { n++; if (!free(s, d)) bad.push(`the carriageway is shut at ${say(s, d)}`); }
}
// a shoulder of gravel instead of the kerb: as wide as the plan says, none where the town's kerbs are
for (const [side, a, b, w] of BARE) for (const s of [a + 0.5, (a + b) / 2, b - 0.5]) assert.ok(JE.shoulder(side, s) >= Math.min(w, 0.6), `no shoulder at ${say(s, side * 5)}`);
for (let s = 1; s < 2149; s += 7) assert.ok(!JE.shoulder(-1, s) && !JE.shoulder(1, s), `a shoulder in the town at ${say(s, 0)}`);
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const w of WALKS) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = JE.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    n++; if (!now.size) { bad.push(`the walk is shut at ${say(s, w.side * (a + b) / 2)}, ${a.toFixed(1)} to ${b.toFixed(1)} off the axis`); open = null; continue; }
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now;
  }
}
/* the mapped footways: those that lie where a walk of the plan does are gone, what stays of the others is no scrap and has room on it or beside it */
let gone = 0, cut = 0;
for (const l of lines) {
  if (l.cls !== 6) continue; const m = { cls: 6, pts: l.pts.slice() }; if (!jeWalk(m)) { gone++; continue; } if (m.pts.length === l.pts.length && m.pts.every((v, i) => v === l.pts[i])) continue;
  cut++; const p = m.pts; let all = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, ux = (p[i + 2] - p[i]) / L, uz = (p[i + 3] - p[i + 1]) / L; all += L;
    for (let t = 0; t <= L; t += 0.5) { n++; if (![0, -0.5, 0.5, -0.9, 0.9].some(o => world.walkable(p[i] + ux * t - uz * o, p[i + 1] + uz * t + ux * o))) bad.push(`a footway is shut at ${(p[i] + ux * t).toFixed(1)}, ${(p[i + 1] + uz * t).toFixed(1)}`); }
  }
  assert.ok(all >= 3.4, `a scrap of a footway, ${all.toFixed(1)} m, at ${p.slice(0, 2)}`);
}
assert.ok(gone > 20 && cut > 3, `${gone} mapped footways gone, ${cut} cut`);
for (const [x, z] of CROSSINGS) if (!world.walkable(x, z) && !world.walkable(x + 0.8, z) && !world.walkable(x, z + 0.8)) bad.push(`a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// what stands along the street
const things = [...TREES.map(([s, d, r]) => ['a tree', s, d, r < 2 ? 0.1 : 0.3]), ...LAMPS.map(([s, d]) => ['a lamp', s, d, 0.1]), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]), ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]),
  ...BENCHES.map(([s, d]) => ['a bench', s, d, 0.9]), ...CONTAINERS.map(([s, d]) => ['a container', s, d, 0.68]), ...FLAGS.map(([s, d]) => ['a flagpole', s, d, 0.12]), ...GATES.map(([s, d]) => ['a gate of the railway', s, d, 0.3]),
  ...STOPS.flatMap(q => (q.pole ? [q.pole] : q.at).map(p => ['a stop', ...J.along(...p), 0.3])), ...SHELTERS.map(([, s, d]) => ['a shelter', s, d, 0.3])];
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...J.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05;
  if (s < J.length - 2 && d > JE.kerbAt(-1, s) - room && d < JE.kerbAt(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(s, d)}`);
  for (const [other, s2, d2, r2] of things.slice(i + 1)) if (Math.hypot(s - s2, d - d2) < (what === 'a tree' && other === 'a tree' ? 1.9 : Math.min(0.5, r + r2 + 0.1))) bad.push(`${what} and ${other} in one place, ${say(s, d)}`);
});
// the lamps are in the city as they stand in the plan
for (const [s, d] of LAMPS) if (free(s, d)) bad.push(`no lamp at ${say(s, d)}`);
for (const [ax, az, bx, bz] of jeSolids()) if (world.walkable((ax + bx) / 2, (az + bz) / 2)) bad.push(`one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);

// the fences: in yards.js as tools/jelgavas-fences.mjs has them, a body does not pass, none in a house or over a carriageway
const w = {}; new Function('window', readFileSync(new URL('../yards.js', import.meta.url), 'utf8'))(w);
const have = new Set([...w.YARDS.schoolWorks, ...w.YARDS.hedges].map(r => r[2].join())), FENCES = jeFences();
let metres = 0;
for (const [list, L] of [[w.YARDS.works, JE_OUT], [w.YARDS.city, JE_OUT_CITY]]) for (const [x, z] of L) assert.ok(!list.some(([, , p]) => Math.hypot(p[0] - x, p[1] - z) < 0.6), `the old fence at ${x}, ${z} is back: node tools/school-hand.js yards.js`);
for (const [kind, , p] of [...FENCES, ...jeHedges()]) {
  if (!have.has(p.join())) bad.push(`yards.js lacks a fence at ${p.slice(0, 2)}: node tools/school-hand.js yards.js`);
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); metres += L;
    for (let t = 0.5; t < L - 0.4; t += 0.5) {
      const x = p[i] + (p[i + 2] - p[i]) * t / L, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t / L, [s, d] = J.along(x, z); n++;
      if (world.buildingAt(x, z)) bad.push(`a fence (${kind}) in a house at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      else if (world.walkable(x, z)) bad.push(`one walks through a fence (${kind}) at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      if (s > 0 && d > JE.kerbAt(-1, s) - 0.15 && d < JE.kerbAt(1, s) + 0.15) bad.push(`a fence (${kind}) on the carriageway, ${say(s, d)}`);
    }
  }
}
for (let s = MURAL.from + 0.5; s < MURAL.to; s += 1) assert.ok(!free(s, MURAL.d + 0.2), `no wall behind the painting at ${say(s, MURAL.d)}`);
const turn = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
for (const { cls, pts } of lines) if (cls <= 4) for (const [kind, , p] of FENCES) for (let i = 0; i + 3 < pts.length; i += 2) for (let j = 0; j + 3 < p.length; j += 2) {
  const a = pts.slice(i, i + 2), b = pts.slice(i + 2, i + 4), c = p.slice(j, j + 2), d = p.slice(j + 2, j + 4);
  if (turn(a, b, ...c) * turn(a, b, ...d) < 0 && turn(c, d, ...a) * turn(c, d, ...b) < 0) bad.push(`a fence (${kind}) across a street at ${c} (${J.along(...c).map(v => v.toFixed(1))})`);
}
assert.deepEqual(bad, []);
console.log(`Jelgavas iela: ${n} steps along its carriageway, walks, footways and fences, ${things.length} things clear, ${Math.round(metres)} m of fences, ${gone} mapped footways replaced`);
