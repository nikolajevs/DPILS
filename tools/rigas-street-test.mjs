/* Rīgas iela (src/landmarks/rigas-street.mjs): nothing of the street stands in a house or in the way. Every tree, lamp, bench, bed and box is
   clear of the walls, none of them on the red band, and a bot walks the band from Cietokšņa iela to the station and by "Solo" from end to end.
   The vacant lot of Rīgas iela 57: no house on it, its fence holds a bot and hides what is behind, the wall of blocks stops a bullet, from the yards one walks in.
   Run: node tools/rigas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { BED, BENCH, BIN, BOWL, END, LAMP, M_BOX, M_CUBE, M_LAMP, M_TREE, RED, LOT, RG_TREES, SOLO_LENGTH, START, W_TREE, YOUNG, along, at, AXIS, boxAt, inLot, lotWalls, off, rgSolids, soloAt, west } from '../src/landmarks/rigas-street.mjs';

const world = loadWorld();
const inHouse = (p, what) => { const b = world.buildingAt(p[0], p[1]); assert.ok(!b, `${what} at ${p.map(v => v.toFixed(1))} stands in a house`); };
const round = (p, r) => [p, [p[0] + r, p[1]], [p[0] - r, p[1]], [p[0], p[1] + r], [p[0], p[1] - r]];
let n = 0; const clear = (p, r, what) => { n++; for (const q of round(p, r)) inHouse(q, what); };
for (const [s, d] of LAMP) clear(at(s, d), 0.2, `lamp ${s}`);
for (const [s, d] of YOUNG) clear(at(s, d), 0.5, `young tree ${s}`);
for (const [s, d] of BENCH) for (const u of [-0.9, 0, 0.9]) clear(at(s + u, d), 0.25, `bench ${s}`);
for (const [s, d] of BIN) clear(at(s, d), 0.25, `bin ${s}`);
for (const [s, d] of BOWL) clear(at(s, d), 0.9, `bowl ${s}`);
for (const [s0, s1, a, e] of BED) for (const s of [s0, (s0 + s1) / 2, s1]) for (const d of [a, e]) clear(at(s, d), 0.05, `bed ${s0}`);
for (const s of M_TREE) clear(soloAt(s, -4.7), 0.4, `tree by Solo ${s}`);
for (const s of M_LAMP) clear(soloAt(s, -4.1), 0.2, `lamp by Solo ${s}`);
for (const s of M_CUBE) clear(soloAt(s, -5.3), 0.3, `cube ${s}`);
for (const [s, side] of M_BOX) clear(soloAt(s, boxAt(side)), 0.5, `box ${s}`);
for (const [s] of W_TREE) clear(off(west(s), 4.1), 0.4, `tree by the park ${s}`);
for (const [x, z] of RG_TREES) { clear([x, z], 0.3, 'tree'); const [s, d] = along(AXIS, x, z); assert.ok(s < START || s > END || Math.abs(d) > RED + 0.3, `a tree on the red band at ${s.toFixed(1)}`); }
for (const [x1, z1, x2, z2, half] of rgSolids(true)) for (const [x, z] of [[x1, z1], [x2, z2]]) { const [s, d] = along(AXIS, x, z); assert.ok(s < START || s > END || Math.abs(d) - half > 1.4, `something solid on the red band at ${s.toFixed(1)}`); }

const walk = (name, f, from, to) => { const shut = []; for (let s = from; s <= to; s += 0.5) { const p = f(s); if (!world.walkable(p[0], p[1])) shut.push(s); } assert.deepEqual(shut, [], `${name}: a bot does not get through at ${shut}`); };
walk('the red band', s => at(s, 1.3), 1, END - 1); walk('its other half', s => at(s, -1.3), 1, END - 1); walk('by Solo', s => soloAt(s, 1.2), 3, SOLO_LENGTH - 3);

// the vacant lot
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], mean = mix(LOT[0], LOT[2], 0.5), dist = (p, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t); };
assert.ok(inLot(...mean)); for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const p = mix(mix(LOT[0], LOT[1], i / 10), mix(LOT[3], LOT[2], i / 10), j / 10); inHouse(p, 'the vacant lot'); assert.ok(world.walkable(...p), `the lot is shut at ${p}`); }
for (const [list, r, what] of [[LAMP, 0.2, 'lamp'], [YOUNG, 0.5, 'young tree'], [BENCH, 0.35, 'bench'], [BIN, 0.3, 'bin']]) for (const [s, d] of list) for (const w of lotWalls()) assert.ok(dist(at(s, d), w) > r + w[4], `${what} ${s} stands in the fence of the lot`);
walk('from the yards into the lot', s => mix(mix(LOT[2], LOT[3], 0.5), mean, s / 10 - 0.3), 0, 10);
for (const w of lotWalls()) {
  const m = mix(w, [w[2], w[3]], 0.5), L = Math.hypot(w[2] - w[0], w[3] - w[1]), n = [-(w[3] - w[1]) / L, (w[2] - w[0]) / L], y = world.ground(...m) + 1.2;
  assert.ok(!world.walkable(...m), `a bot walks through the fence of the lot at ${m}`);
  const h = world.fences.hits([m[0] + n[0] * 1.5, y, m[1] + n[1] * 1.5], [-n[0], 0, -n[1]], 3); assert.equal(h.length, 1, `one fence at ${m}`); assert.equal(h[0].stop, w[6] === 'block'); assert.ok(h[0].opaque);
}
console.log(`Rīgas iela: ${n} things clear of the houses, the way open from end to end`);
