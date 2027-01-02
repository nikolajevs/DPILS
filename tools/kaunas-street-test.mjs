/* Kauņas iela (src/landmarks/kaunas-street.mjs): its carriageway is free from Siguldas iela to the roundabout, a body gets along every walk,
   over the crossings and along the mapped footways beside it; no lamp, sign, bin, cabinet, container or railing stands in a house, on the
   asphalt or in another one; the fences between the houses (tools/kaunas-fences.mjs) stand out of the houses and off the street.
   Run: node tools/kaunas-street-test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { BINS, CABINETS, CONTAINERS, CROSSINGS, FEET, K, KU, LAMPS, SIGNS, STOPS, TAILS, WALKS, kuSolids, kuWalk, railAt, rails } from '../src/landmarks/kaunas-street.mjs';
import { kuFences } from './kaunas-fences.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
const say = (s, d) => `${s.toFixed(1)}, ${d.toFixed(1)} (${K.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (s, d) => world.walkable(...K.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };
const bad = [];

// the lines of the street with their plan, the footways that give way to it and those it moves are in the map
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
assert.equal(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === KU).length, 9, 'the lines of the street with its plan');
for (const q of [...FEET, ...TAILS]) assert.ok(lines.some(l => l.cls === 6 && joins(l.pts, ...q)), `no footway from ${q.slice(0, 2)} to ${q.slice(2, 4)}`);

let n = 0;   // between the islands at Užvaldes iela beside them
for (let s = 2; s <= K.length - 2; s += 1) {
  const k0 = KU.kerbAt(-1, s), k1 = KU.kerbAt(1, s); assert.ok(k1 - k0 > 6.5 && k1 - k0 < 32, `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(s, 0)}`);
  for (const d of s > 2400 && s < 2448 ? [-3.4, 3.4] : [-2.6, 0, 2.6]) { n++; if (!free(s, d)) bad.push(`the carriageway is shut at ${say(s, d)}`); }
}
// a walk is passed from its one end to the other in steps of a quarter of a metre, never leaving it
for (const w of WALKS) {
  const N = Math.ceil((w.to - w.from) / STEP); let open = null;
  for (let i = 1; i < N; i++) {
    const s = w.from + (w.to - w.from) * i / N, [a, b] = KU.reach(w, s), on = k => k * STEP >= a && k * STEP <= b && free(s, w.side * k * STEP), now = new Set();
    for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP); k++) if (on(k) && (!open || open.has(k) || open.has(k - 1) || open.has(k + 1))) now.add(k);
    n++; if (!now.size) { bad.push(`the walk is shut at ${say(s, w.side * (a + b) / 2)}, ${a.toFixed(1)} to ${b.toFixed(1)} off the axis`); open = null; continue; }
    for (let more = true; more;) { more = false; for (const k of [...now]) for (const j of [k - 1, k + 1]) if (!now.has(j) && on(j)) { now.add(j); more = true; } }
    open = now;
  }
}
// along the mapped footways half a metre at a time: there is room on them or beside them
for (const q of TAILS) for (const l of lines) {
  if (l.cls !== 6 || !joins(l.pts, ...q)) continue;
  const m = { cls: 6, pts: l.pts.slice() }; if (!kuWalk(m)) continue;
  const p = m.pts;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, ux = (p[i + 2] - p[i]) / L, uz = (p[i + 3] - p[i + 1]) / L;
    for (let t = 0; t <= L; t += 0.5) { n++; if (![0, -0.5, 0.5, -0.9, 0.9, 1.3, -1.3].some(o => world.walkable(p[i] + ux * t - uz * o, p[i + 1] + uz * t + ux * o))) bad.push(`a footway is shut at ${(p[i] + ux * t).toFixed(1)}, ${(p[i + 1] + uz * t).toFixed(1)}`); }
  }
}
for (const [x, z] of CROSSINGS) if (!world.walkable(x, z) && !world.walkable(x + 0.8, z) && !world.walkable(x, z + 0.8)) bad.push(`a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// what stands along the street
const things = [...LAMPS.map(q => ['a lamp', ...q, 0.1]), ...SIGNS.map(([s, d]) => ['a sign', s, d, 0.06]), ...BINS.map(([s, d]) => ['a bin', s, d, 0.26]), ...CABINETS.map(([s, d, w]) => ['a cabinet', s, d, w]), ...CONTAINERS.map(([s, d]) => ['a container', s, d, 0.69]),
  ...rails().flatMap(([g, a, b]) => Array.from({ length: Math.ceil((b - a) / 2) }, (_, i) => a + 2 * i).map(s => ['a railing', s, railAt(g, s), 0.03]))];
things.forEach(([what, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...K.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05; if (what !== 'a sign' || Math.abs(d) > 0.5) if (d > KU.kerbAt(-1, s) - room && d < KU.kerbAt(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(s, d)}`);
  if (what !== 'a railing') for (const [other, s2, d2, r2] of things.slice(i + 1)) if (Math.hypot(s - s2, d - d2) < Math.min(0.5, r + r2 + 0.1)) bad.push(`${what} and ${other} in one place, ${say(s, d)}`);
});
// a tram (1.25 m to either side of the middle of its track) passes them all
const tracks = lines.filter(l => l.cls === 9).map(l => l.pts);
for (const [what, s, d] of things) { const [x, z] = K.at(s, d); if (tracks.some(p => { for (let i = 0; i + 3 < p.length; i += 2) { const ux = p[i + 2] - p[i], uz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ux + (z - p[i + 1]) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(p[i] + ux * t - x, p[i + 1] + uz * t - z) < 1.45) return true; } return false; })) bad.push(`${what} by the rails, ${say(s, d)}`); }
// the lamps are in the city as they stand in the plan; the stop is there
for (const q of LAMPS) if (free(...q)) bad.push(`no lamp at ${say(...q)}`);
for (const [ax, az, bx, bz] of kuSolids()) if (world.walkable((ax + bx) / 2, (az + bz) / 2)) bad.push(`one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
assert.equal(STOPS.length, 1);

// the fences: in yards.js as tools/kaunas-fences.mjs has them, a body does not pass, none in a house or over a carriageway
const w = {}; new Function('window', readFileSync(new URL('../yards.js', import.meta.url), 'utf8'))(w);
const have = new Set(w.YARDS.schoolWorks.map(r => r[2].join()));
let metres = 0;
for (const [kind, , p] of kuFences()) {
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
// and none across a street or a drive of the map
const turn = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
for (const { cls, pts } of lines) if (cls <= 4) for (const [kind, , p] of kuFences()) for (let i = 0; i + 3 < pts.length; i += 2) for (let j = 0; j + 3 < p.length; j += 2) {
  const a = pts.slice(i, i + 2), b = pts.slice(i + 2, i + 4), c = p.slice(j, j + 2), d = p.slice(j + 2, j + 4);
  if (turn(a, b, ...c) * turn(a, b, ...d) < 0 && turn(c, d, ...a) * turn(c, d, ...b) < 0) bad.push(`a fence (${kind}) across a street at ${c}`);
}
if (process.env.LIST) console.log(bad.join("\n"));
assert.deepEqual(bad, []);
console.log(`Kauņas iela: ${n} steps along its carriageways, walks, footways and fences, ${things.length} things clear, ${Math.round(metres)} m of fences`);
