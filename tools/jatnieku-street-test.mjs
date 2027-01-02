/* Jātnieku iela (src/landmarks/jatnieku-street.mjs): its carriageways are free from Varšavas to Vaiņodes iela, a body gets along every walk,
   over the crossings and along the mapped footways of the boulevard; no lamp, sign, bin, cabinet or bench stands in a house, on the asphalt or
   in another one; the concrete wall under the houses 46 stops a body, the path over it does not; the fences between the houses
   (tools/jatnieku-fences.mjs) stand off the walks and out of the houses.
   Run: node tools/jatnieku-street-test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { streetTags } from '../src/world/street-tags.js';
import { B0, BENCHES, BINS, C as AXIS, CABINETS, CE, CROSSINGS, CW, D, DT, FEET, J, JN_BARE, JT, LAMPS_E, LAMPS_J, LAMPS_W, OWN, PLATFORMS, SIGNS, STOPS, TAILS, WALKS_D, WALKS_J, WALL, WALL_D, jnSolids, jnWalk, platformAt } from '../src/landmarks/jatnieku-street.mjs';
import { jnFences } from './jatnieku-fences.mjs';

const { C } = loadBuildingPlans(), world = loadWorld(), STEP = 0.25;
const STREETS = [{ X: J, T: JT, name: 'J', walks: WALKS_J, from: 1, to: 1483, wide: [6.6, 20], lines: 5 }, { X: AXIS, T: CW, name: 'C west', walks: [], from: 1, to: 1148, wide: [6, 16.5], lines: 7 },
  { X: AXIS, T: CE, name: 'C east', walks: [], from: 1, to: 1148, wide: [5, 24], lines: 6 }, { X: D, T: DT, name: 'D', walks: WALKS_D, from: 2, to: 200, wide: [6.5, 13.5], lines: 4 }];
const say = (X, s, d) => `${X === J ? 'J' : X === D ? 'D' : 'C'} ${s.toFixed(1)}, ${d.toFixed(1)} (${X.at(s, d).map(v => v.toFixed(1)).join(', ')})`, free = (X, s, d) => world.walkable(...X.at(s, d));
const whole = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
const joins = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) || e(0, x1, z1) && e(n - 2, x0, z0); };
const bad = [];

// the lines of the street with their plan, the footways that give way to it and those it paves are in the map
const lines = C.l.map(([cls, , d]) => ({ cls, pts: whole(d) }));
for (const { T, name, lines: k } of STREETS) assert.equal(lines.filter(l => l.cls <= 3 && streetTags(l.pts)?.road === T).length, k, `the lines of the street ${name} with its plan`);
for (const q of [...FEET, ...TAILS, ...OWN]) assert.ok(lines.some(l => l.cls === 6 && joins(l.pts, ...q)), `no footway from ${q.slice(0, 2)} to ${q.slice(2, 4)}`);

let n = 0;
for (const { X, T, from, to, wide } of STREETS) for (let s = from; s <= to; s += 1) {
  const k0 = T.kerbAt(-1, s), k1 = T.kerbAt(1, s); assert.ok(k1 - k0 > wide[0] && k1 - k0 < wide[1], `the carriageway is ${(k1 - k0).toFixed(1)} m wide at ${say(X, s, 0)}`);
  for (const d of [k0 + 1.3, (k0 + k1) / 2, k1 - 1.3]) { n++; if (!free(X, s, d)) bad.push(`the carriageway is shut at ${say(X, s, d)}`); }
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
// along the mapped footways half a metre at a time: there is room on them or beside them
for (const q of [...FEET, ...TAILS, ...OWN]) for (const l of lines) {
  if (l.cls !== 6 || !joins(l.pts, ...q)) continue;
  const m = { cls: 6, pts: l.pts.slice() }; if (!jnWalk(m)) { assert.ok(FEET.includes(q)); continue; }
  assert.ok(OWN.includes(q) === (m.lay !== undefined)); const p = m.pts;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, ux = (p[i + 2] - p[i]) / L, uz = (p[i + 3] - p[i + 1]) / L;
    for (let t = 0; t <= L; t += 0.5) { n++; if (![0, -0.5, 0.5, -0.9, 0.9, 1.3, -1.3].some(o => world.walkable(p[i] + ux * t - uz * o, p[i + 1] + uz * t + ux * o))) bad.push(`a footway is shut at ${(p[i] + ux * t).toFixed(1)}, ${(p[i + 1] + uz * t).toFixed(1)}`); }
  }
}
for (const [x, z] of CROSSINGS) if (!world.walkable(x, z) && !world.walkable(x + 0.8, z) && !world.walkable(x, z + 0.8)) bad.push(`a crossing is shut at ${x.toFixed(1)}, ${z.toFixed(1)}`);

// what stands along the street
const lamps = [...LAMPS_J.map(([s, g]) => [J, s, JT.kerbAt(g, s) + g * 0.62]), ...LAMPS_W.map(q => q.length ? [AXIS, ...q] : [AXIS, q, CW.kerbAt(-1, q) - 0.62]), ...LAMPS_E.map(q => q.length ? [AXIS, ...q] : [AXIS, q, CE.kerbAt(1, q) + 0.62])];
const things = [...lamps.map(q => ['a lamp', ...q, 0.1]), ...SIGNS.map(([X, s, d]) => ['a sign', X, s, d, 0.06]), ...BINS.map(([X, s, d]) => ['a bin', X, s, d, 0.26]), ...CABINETS.map(([X, s, d, w]) => ['a cabinet', X, s, d, w]), ...BENCHES.map(([X, s, d]) => ['a bench', X, s, d, 0.9])];
const roads = X => STREETS.filter(t => t.X === X).map(t => t.T);
things.forEach(([what, X, s, d, r], i) => {
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, Math.min(r, 0.3)], [0, -Math.min(r, 0.3)]]) if (world.buildingAt(...X.at(s + a, d + b))) { bad.push(`${what} stands in a house, ${say(X, s, d)}`); break; }
  const room = what === 'a lamp' ? 0.4 : 0.05; for (const T of roads(X)) if (d > T.kerbAt(-1, s) - room && d < T.kerbAt(1, s) + room) bad.push(`${what} stands on the carriageway, ${say(X, s, d)}`);
  for (const [other, X2, s2, d2, r2] of things.slice(i + 1)) if (X === X2 && Math.hypot(s - s2, d - d2) < Math.min(0.5, r + r2 + 0.1)) bad.push(`${what} and ${other} in one place, ${say(X, s, d)}`);
});
// a tram (1.25 m to either side of the middle of its track) passes them all
const tracks = lines.filter(l => l.cls === 9).map(l => l.pts);
for (const [what, X, s, d] of things) { const [x, z] = X.at(s, d); if (tracks.some(p => { for (let i = 0; i + 3 < p.length; i += 2) { const ux = p[i + 2] - p[i], uz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ux + (z - p[i + 1]) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(p[i] + ux * t - x, p[i + 1] + uz * t - z) < 1.45) return true; } return false; })) bad.push(`${what} stands by the rails, ${say(X, s, d)}`); }
// the lamps are in the city as they stand in the plan, and no tree where the lidar took a lamp for one
for (const q of lamps) if (free(...q)) bad.push(`no lamp at ${say(...q)}`);
for (const [x, z] of JN_BARE) if (![[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([a, b]) => world.walkable(x + a, z + b)) && !world.buildingAt(x, z)) bad.push(`a tree at ${x.toFixed(1)}, ${z.toFixed(1)}`);
for (const [ax, az, bx, bz] of jnSolids()) if (world.walkable((ax + bx) / 2, (az + bz) / 2)) bad.push(`one walks through a thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`);
// the platforms: room to stand between the railing and the rails; a feed stop of every shelter and pole is in the city
for (const [s0, s1, w, g] of PLATFORMS) { let k = 0; for (let s = s0 + 1; s < s1; s += 1) { n++; if (!free(platformAt(g), s, -g * (w - 0.5))) k++; } if (k > 9) bad.push(`the platform at C ${s0} is shut on ${k} m`); }
assert.equal(STOPS.length, 13);
// the wall: a body stays before it, and gets along the path between its railing and the houses
for (let s = WALL[1][0]; s < WALL[WALL.length - 2][0]; s += 0.5) { n++; if (free(J, s, WALL_D + 0.3)) bad.push(`one walks into the concrete wall at ${say(J, s, WALL_D)}`); if (s > B0 + 604 && s < B0 + 652 && !free(J, s, 8.4) && !free(J, s, 9.2)) bad.push(`the path over the wall is shut at ${say(J, s, 8.4)}`); }

// the fences: in yards.js as tools/jatnieku-fences.mjs has them, a body does not pass, none in a house or over a carriageway
const w = {}; new Function('window', readFileSync(new URL('../yards.js', import.meta.url), 'utf8'))(w);
const have = new Set(w.YARDS.schoolWorks.map(r => r[2].join()));
let metres = 0;
for (const [kind, , p] of jnFences()) {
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
for (const { cls, pts } of lines) if (cls <= 4) for (const [kind, , p] of jnFences()) for (let i = 0; i + 3 < pts.length; i += 2) for (let j = 0; j + 3 < p.length; j += 2) {
  const a = pts.slice(i, i + 2), b = pts.slice(i + 2, i + 4), c = p.slice(j, j + 2), d = p.slice(j + 2, j + 4);
  if (turn(a, b, ...c) * turn(a, b, ...d) < 0 && turn(c, d, ...a) * turn(c, d, ...b) < 0) bad.push(`a fence (${kind}) across a street at ${c}`);
}
if (process.env.LIST) console.log(bad.join("\n"));
assert.deepEqual(bad, []);
console.log(`Jātnieku iela: ${n} steps along its carriageways, walks, footways and fences, ${things.length} things clear, ${Math.round(metres)} m of fences`);
