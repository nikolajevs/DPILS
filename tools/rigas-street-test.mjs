/* Rīgas iela (src/landmarks/rigas-street.mjs): nothing of the street stands in a house or in the way. Every tree, lamp, bench, bed and box is
   clear of the walls, none of them on the red band, and a bot walks the band from Cietokšņa iela to the station and by "Solo" from end to end.
   Run: node tools/rigas-street-test.mjs */
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { BED, BENCH, BIN, BOWL, END, LAMP, M_BOX, M_CUBE, M_LAMP, M_TREE, RED, RG_TREES, SOLO_LENGTH, START, W_TREE, YOUNG, along, at, AXIS, boxAt, off, rgSolids, soloAt, west } from '../src/landmarks/rigas-street.mjs';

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
console.log(`Rīgas iela: ${n} things clear of the houses, the way open from end to end`);
