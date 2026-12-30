import { LAY } from '../core/paving.js';
import { walkH } from '../world/walkgrid.js';
import { bench } from './bench.js';
import { solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { A, BENCHES, BINS, CABINETS, PIT, PIT_AT, SIGNS, TACTILE, ctSolids } from './cietoksna-street.mjs';

/* ---------- Cietokšņa iela ----------
   Its houses are described in src/landmarks/cietoksna-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/cietoksna-street.mjs; its fences and low walls are data
   (tools/school-hand.js). Here is what lies and stands on its walks: the squares of earth round the trees, the yellow ribbed pavers
   along the platform, the signs, the bins, the cabinets of the cables, the benches. */
const YELLOW = '#c2a044';
function lmCietoksna(K) {
  const G = K.plain, on = new Map(), of = X => on.get(X) || on.set(X, streetThings(G, X)).get(X);
  for (const [X, ...q] of SIGNS) of(X).sign(...q);
  for (const [X, ...q] of CABINETS) of(X).cabinet(...q);
  for (const [X, ...q] of BINS) of(X).bin(...q);
  for (const [X, s, d, look] of BENCHES) { const [x, z] = X.at(s, d), [, , ux, uz] = X.mid(s); bench(x, z, Math.atan2(-uz * look, -ux * look), { length: 1.8, floor: walkH(x, z) }); }
  const { patch, pit, done } = streetPatches();
  for (const [s, d] of PIT_AT) pit(A.at, s, d, ...PIT);
  for (const [s0, s1, d0, d1, e0, e1] of TACTILE) patch(A.at, s0, s1, d0, d1, YELLOW, LAY.FLAT, undefined, undefined, false, e0, e1);
  done(); solidThings(ctSolids());
}

export { lmCietoksna };
