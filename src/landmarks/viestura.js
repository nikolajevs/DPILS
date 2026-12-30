import { polyA } from '../core/geometry.js';
import { hb } from '../core/util.js';
import { plantFlowers } from './unity-square.js';
import { solidThings, streetThings } from './street-things.js';
import { BINS, BOX, BOXES, CABINETS, GRATES, SIGNS, VI, viSolids } from './viestura-street.mjs';

/* ---------- Viestura iela ----------
   Its houses are described in src/landmarks/viestura-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/viestura-street.mjs, the railings and the wall of the park are data
   (tools/school-hand.js). Here is what stands along it: the signs, the bins, the cabinets, the grates round the young limes, the boxes
   of flowers on the railing between the carriageways. */
const BOX_WALL = hb('#a7a59d'), LEAF = hb('#4c6b2d'), IRON = hb('#4b4440'), EARTH = hb('#5a4a3a');
const KINDS = [0, 4, 5, 5, 6];   // of LM_FLOWERS (src/landmarks/tiles.js)
let seed = 2020; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function lmViestura(K) {
  const G = K.plain, { box, sign, cabinet, bin } = streetThings(G, VI), [a, b, y0, y1] = BOX, flowers = [];
  for (const q of SIGNS) sign(...q);
  for (const q of CABINETS) cabinet(...q);
  for (const q of BINS) bin(...q);
  for (const [s, d] of BOXES) {   // on the inner side of the railing, a cushion of flowers over each: petunias and geraniums, red, pink and white
    box(s, d, a, b, y0, y1, BOX_WALL); box(s, d, a - 0.05, b - 0.05, y1, y1 + 0.01, LEAF);
    for (let u = -a + 0.14; u < a - 0.06; u += 0.17) for (const v of [-0.13, 0, 0.13]) { const [x, z] = VI.at(s + u + rnd() * 0.06, d + v); flowers.push([KINDS[Math.floor(rnd() * KINDS.length)], x, y1 - 0.05, z, 0.8 + rnd() * 0.45]); }
  }
  // the grates: a square frame of iron on the cobbles with the earth in it
  for (const [s, d] of GRATES) for (const [r, h, col] of [[0.75, 0.025, IRON], [0.55, 0.035, EARTH]]) polyA(G, [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => { const q = VI.at(s + u, d + v); return [q[0], h, q[1]]; }), col, 0, 1, 0);
  plantFlowers(flowers, rnd); solidThings(viSolids());
}

export { lmViestura };
