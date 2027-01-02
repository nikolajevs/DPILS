import { polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, sh } from '../core/util.js';
import { WH, walkH } from '../world/walkgrid.js';
import { lmLathe } from './helpers.js';
import { bench } from './bench.js';
import { BLACK, solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { BENCHES, BINS, CABINETS, CONTAINERS, FLAGS, ISLANDS, SIGNS, V, vaSolids } from './varsavas-street.mjs';

/* ---------- Varšavas iela ----------
   Its houses are described in src/landmarks/varsavas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/varsavas-street.mjs. Here is what stands on its walks: the signs, the
   cabinets of the cables, the bins, the benches, the containers, the flags of the filling station and of the works, the island of cobbles
   under the overpass. */
const STONE = '#77736c';
// a flag on its pole, hanging in a light wind: three pieces of cloth, each turned a little from the one before
function flag(G, s, d, c) {
  const [x, z] = V.at(s, d), col = hb(c); let px = x, pz = z, top = 8.3;
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + 0.55 * i, qx = px + 0.5 * Math.cos(a), qz = pz + 0.5 * Math.sin(a), y = top - 0.16;
    for (const n of [1, -1]) polyA(G, [[px, top, pz], [qx, y, qz], [qx, y - 1, qz], [px, top - 1, pz]], i % 2 ? sh(col, 0.9) : col, -Math.sin(a) * n, 0, Math.cos(a) * n);
    px = qx; pz = qz; top = y;
  }
}
function lmVarsavasIela(K) {
  const G = K.plain, { box, sign, cabinet, bin, flagpole } = streetThings(G, V);
  for (const q of SIGNS) sign(...q); for (const q of CABINETS) cabinet(...q); for (const q of BINS) bin(...q);
  for (const [s, d, side] of BENCHES) { const [x, z] = V.at(s, d), [, , ux, uz] = V.mid(s); bench(x, z, Math.atan2(-uz * side, -ux * side), { length: 1.9, floor: walkH(x, z), wood: '#3c2f2a' }); }
  for (const [s, d, c, bell] of CONTAINERS) {
    const col = hb(c), [x, z] = V.at(s, d);
    if (bell) { lmLathe(G, x, z, 0, [[0.72, 0], [0.74, 0.12], [0.68, 0.18], [0.66, 0.9], [0.52, 1.3], [0.28, 1.52], [0, 1.58]], 16, col); continue; }
    box(s, d, 0.64, 0.5, 0.14, 1.12, col); box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); box(s, d, 0.5, 0.4, 0, 0.14, BLACK);
  }
  for (const [s, d, c] of FLAGS) { flagpole(s, d); flag(G, s, d, c); }
  const { patch, done } = streetPatches(); for (const [s0, s1, d0, d1, e0, e1] of ISLANDS) patch(V.at, s0, s1, d0, d1, STONE, LAY.FIELD, WH, undefined, false, e0, e1); done();
  solidThings(vaSolids());
}

export { lmVarsavasIela };
