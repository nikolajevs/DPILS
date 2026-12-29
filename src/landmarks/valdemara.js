import { hb, sh } from '../core/util.js';
import { BLACK, CONCRETE, solidThings, streetThings } from './street-things.js';
import { BINS, CABINETS, CONTAINERS, FLAGPOLES, ROW, SIGNS, at, kvSolids, mid } from './valdemara-street.mjs';

/* ---------- Krišjāņa Valdemāra iela ----------
   Its houses are described in src/landmarks/valdemara-data.mjs and built with the houses of the city (src/fortress/town.js). The
   street is laid by src/world/streets.js after the plan of src/landmarks/valdemara-street.mjs, the fences are data
   (tools/school-hand.js). Here is what stands on its walks: the signs, the containers and the bins (src/landmarks/street-things.js), and the
   squares of earth under the trees in the cobbles. */
const EARTH = hb('#4b4634'), LAWN = hb('#5d6b3a');

function lmValdemara(K) {
  const { bin, box, cabinet, flagpole, sign } = streetThings(K.plain, { at, mid });
  for (const q of SIGNS) sign(...q);
  for (const [s, d, n, col] of CONTAINERS) for (let i = 0; i < n; i++) { const u = s + (i - (n - 1) / 2) * 1.4, c = hb(col[i % col.length]); box(u, d, 0.6, 0.45, 0.2, 1.05, c); box(u, d, 0.66, 0.52, 1.05, 1.2, sh(c, 0.82)); for (const q of [-0.5, 0.5]) for (const v of [-0.35, 0.35]) box(u + q, d + v, 0.05, 0.05, 0, 0.2, BLACK); }
  for (const q of CABINETS) cabinet(...q);
  for (const q of BINS) bin(...q);
  for (const q of FLAGPOLES) flagpole(...q);
  // the squares of earth, a frame of stone round each
  for (const [s, d] of ROW) if (s > 180) { box(s, d, 0.62, 0.55, -0.2, -0.05, CONCRETE); box(s, d, 0.54, 0.47, -0.1, -0.035, s % 2 < 1 ? EARTH : LAWN); }
  solidThings(kvSolids());   // what stands in the way of a body
}

export { lmValdemara };
