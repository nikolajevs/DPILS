import * as THREE from 'three';
import { polyA, GB } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, rnd, sh } from '../core/util.js';
import { scene } from '../render/renderer.js';
import { WH, walkH } from '../world/walkgrid.js';
import { lmBar, lmLathe } from './helpers.js';
import { bench } from './bench.js';
import { lmStd } from './index.js';
import { BLACK, CONCRETE, solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { B, BEDS, BENCHES, BINS, CABINETS, CONTAINERS, ISLANDS, SCREEN, SCREENS, SIGNS, smSolids } from './smilsu-street.mjs';

/* ---------- Smilšu iela ----------
   Its houses are described in src/landmarks/smilsu-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/smilsu-street.mjs; its overpass is src/world/smilsu-overpass.js (lmSmilsu).
   Here is what stands on its walks: the signs, the cabinets of the cables, the bins, the benches, the containers, the round beds of
   flowers before the Culture Palace, the islands of cobbles at Tukuma iela, the end of the screens of the overpass. */
const STONE = '#77736c', LEAF = hb('#3f6b35'), BLOOM = ['#d9527c', '#e8d9dd', '#c93a4e', '#e9a13c'].map(hb), POST = hb('#1e2124'), TEAL = hb('#2f6f73'), PANE = hb('#d4e4ea'), RIM = hb('#a7a49c');
// a round bed: a rim of concrete, a mound of leaves with flowers all over it
function bed(G, X, s, d, k) {
  const [x, z] = X.at(s, d); lmLathe(G, x, z, 0, [[0.62, 0], [0.62, 0.3], [0.5, 0.3], [0.5, 0.22]], 14, RIM); lmLathe(G, x, z, 0, [[0.52, 0.2], [0.5, 0.5], [0.36, 0.72], [0.16, 0.84], [0, 0.86]], 12, LEAF);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, r = 0.5 * Math.sqrt((i + 0.5) / 46), y = 0.3 + 0.58 * Math.sqrt(Math.max(0, 1 - (r / 0.55) ** 2)), e = 0.05 + 0.02 * rnd(k, i), c = Math.cos(a), w = Math.sin(a), px = x + c * (r + 0.02), pz = z + w * (r + 0.02);
    polyA(G, [[px - w * e, y - e, pz + c * e], [px + w * e, y - e, pz - c * e], [px + w * e - c * e, y + e, pz - c * e - w * e], [px - w * e - c * e, y + e, pz + c * e - w * e]], BLOOM[(i + k) % 4], c, 0.6, w);
  }
}
/* The concrete wall with the clear screens from a to b: a barrier with a broad foot, over it every 2 m a black post that bends over the road, clear
   panels between them and a teal rail. side: the way they bend, 1 to +d */
function screens(G, glass, a, b, side) {
  const P = B.at(...a), Q = B.at(...b), L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), ux = (Q[0] - P[0]) / L, uz = (Q[1] - P[1]) / L, nx = -uz * side, nz = ux * side, at = (u, o, y) => [P[0] + ux * u + nx * o, y, P[1] + uz * u + nz * o];
  const n = Math.round(L / 2), F = [[0.3, 0], [0.3, 0.12], [0.16, 0.38], [0.11, SCREEN.h]], col = sh(CONCRETE, 1.2), bend = [[0, SCREEN.h], [0, 2.1], [0.12, 2.7], [0.4, 3.2], [0.75, SCREEN.top]];
  for (let i = 0; i < n; i++) {
    const u = L * i / n, v = L * (i + 1) / n;
    for (const g of [1, -1]) for (let k = 0; k < 3; k++) polyA(G, [at(u, g * F[k][0], F[k][1]), at(v, g * F[k][0], F[k][1]), at(v, g * F[k + 1][0], F[k + 1][1]), at(u, g * F[k + 1][0], F[k + 1][1])], i % 2 ? col : sh(col, 0.97), nx * g, 0.2, nz * g);
    polyA(G, [at(u, -0.11, SCREEN.h), at(v, -0.11, SCREEN.h), at(v, 0.11, SCREEN.h), at(u, 0.11, SCREEN.h)], sh(col, 1.06), 0, 1, 0);
    for (let k = 0; k + 1 < bend.length; k++) polyA(glass, [at(u, ...bend[k]), at(v, ...bend[k]), at(v, ...bend[k + 1]), at(u, ...bend[k + 1])], PANE, nx, 0, nz);
    lmBar(G, at(u, 0.12, 1.45), at(v, 0.12, 1.45), 0.05, TEAL); lmBar(G, at(u, ...bend[1]), at(v, ...bend[1]), 0.04, POST);
  }
  for (let i = 0; i <= n; i++) for (let k = 0; k + 1 < bend.length; k++) lmBar(G, at(L * i / n, ...bend[k]), at(L * i / n, ...bend[k + 1]), 0.11, POST);
  for (const [u, g] of [[0, -1], [L, 1]]) polyA(G, [...F.map(([o, y]) => at(u, o, y)), ...F.map(([o, y]) => at(u, -o, y)).reverse()], col, ux * g, 0, uz * g);
}
function lmSmilsuIela(K) {
  const G = K.plain, made = new Map(), of = X => made.get(X) || made.set(X, streetThings(G, X)).get(X), each = (L, what) => { for (const [X, ...q] of L) of(X)[what](...q); };
  each(SIGNS, 'sign'); each(CABINETS, 'cabinet'); each(BINS, 'bin');
  for (const [X, s, d, side] of BENCHES) { const [x, z] = X.at(s, d), [, , ux, uz] = X.mid(s); bench(x, z, Math.atan2(-uz * side, -ux * side), { length: 1.9, floor: walkH(x, z), wood: '#3c2f2a' }); }
  for (const [X, s, d, c, bell] of CONTAINERS) {
    const { box } = of(X), col = hb(c), [x, z] = X.at(s, d);
    if (bell) { lmLathe(G, x, z, 0, [[0.72, 0], [0.74, 0.12], [0.68, 0.18], [0.66, 0.9], [0.52, 1.3], [0.28, 1.52], [0, 1.58]], 16, col); continue; }
    box(s, d, 0.64, 0.5, 0.14, 1.12, col); box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); box(s, d, 0.5, 0.4, 0, 0.14, BLACK);
  }
  BEDS.forEach(([X, s, d], k) => bed(G, X, s, d, k));
  const { patch, done } = streetPatches(); for (const [X, s0, s1, d0, d1, e0, e1] of ISLANDS) patch(X.at, s0, s1, d0, d1, STONE, LAY.FIELD, WH, undefined, false, e0, e1); done();
  const glass = new GB(false); for (const q of SCREENS) screens(G, glass, ...q);
  const m = glass.mesh(lmStd({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.08, metalness: 0 }, 'sm-barrier')); if (m) { m.renderOrder = 5; scene.add(m); }
  solidThings(smSolids());
}

export { lmSmilsuIela };
