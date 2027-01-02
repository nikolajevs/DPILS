import { LAY } from '../core/paving.js';
import { polyA } from '../core/geometry.js';
import { hb, rnd, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';
import { WH, walkH } from '../world/walkgrid.js';
import { lmBar } from './helpers.js';
import { bench } from './bench.js';
import { solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { BENCHES, BINS, CABINETS, J, PLATFORMS, RAIL_H, SIGNS, WALL, WALL_D, jnSolids, platformAt, platformRails } from './jatnieku-street.mjs';

/* ---------- Jātnieku iela ----------
   Its houses are described in src/landmarks/jatnieku-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/jatnieku-street.mjs. Here is what stands on it: the signs, the cabinets of
   the cables, the bins, the benches, the platforms of the trams with their railings, the concrete wall under the houses 46 and 46A. */
const STONE = '#8b8880', TUBE = hb('#8f9496'), GREY = hb('#8e8a81'), LAWN = hb('#34481b');
// a railing of steel tube from (s0, d) to (s1, d): frames of 2 m, a rail half way up
function rails(G, [X, s0, s1, d]) {
  const n = Math.round((s1 - s0) / 2.1), at = (s, y) => { const [x, z] = X.at(s, d); return [x, y, z]; };
  for (let i = 0; i < n; i++) { const p = s0 + (s1 - s0) * i / n + 0.07, q = s0 + (s1 - s0) * (i + 1) / n - 0.07; for (const s of [p, q]) lmBar(G, at(s, 0), at(s, RAIL_H), 0.05, TUBE); for (const y of [RAIL_H - 0.02, 0.5]) lmBar(G, at(p, y), at(q, y), 0.045, TUBE); }
}
/* The concrete wall: pieces of 1.5 m, each a little darker or lighter than the next, its top a hand over the grass of the slope behind it, which a strip
   of grass meets */
function retaining(G) {
  const s0 = WALL[0][0], s1 = WALL[WALL.length - 1][0], n = Math.round((s1 - s0) / 1.5), row = s => { let k = 0; while (k < WALL.length - 2 && s > WALL[k + 1][0]) k++; const p = WALL[k], q = WALL[k + 1], t = (s - p[0]) / (q[0] - p[0]); return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
  const cut = s => { const [h, e] = row(s), top = terrainH(...J.at(s, 1)) + h, P = (d, y) => { const [x, z] = J.at(s, d); return [x, y - terrainH(x, z), z]; }; return { foot: P(WALL_D, terrainH(...J.at(s, WALL_D)) - 0.4), lip: P(WALL_D, top), back: P(WALL_D + 0.34, top), low: P(WALL_D + 0.34, top - 0.1), slope: P(e, top - 0.06) }; };
  for (let i = 0; i < n; i++) {
    const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, p = cut(a), q = cut(b), [, , ux, uz] = J.mid((a + b) / 2), nx = uz, nz = -ux, col = sh(GREY, 0.93 + 0.08 * rnd(i >> 2, 77) + 0.04 * rnd(i, 79));
    polyA(G, [p.foot, q.foot, q.lip, p.lip], col, nx, 0, nz); polyA(G, [p.lip, q.lip, q.back, p.back], sh(GREY, 1.12), 0, 1, 0); polyA(G, [p.back, q.back, q.low, p.low], GREY, -nx, 0, -nz);
    polyA(G, [p.low, q.low, q.slope, p.slope], sh(LAWN, 0.92 + 0.14 * rnd(i, 78)), 0, 1, 0);
    if (!i) polyA(G, [p.foot, p.lip, p.back, p.low], GREY, -ux, 0, -uz); if (i === n - 1) polyA(G, [q.foot, q.lip, q.back, q.low], GREY, ux, 0, uz);
  }
}
function lmJatniekuIela(K) {
  const G = K.plain, made = new Map(), of = X => made.get(X) || made.set(X, streetThings(G, X)).get(X), each = (L, what) => { for (const [X, ...q] of L) of(X)[what](...q); };
  each(SIGNS, 'sign'); each(CABINETS, 'cabinet'); each(BINS, 'bin');
  for (const [X, s, d, side] of BENCHES) { const [x, z] = X.at(s, d), [, , ux, uz] = X.mid(s); bench(x, z, Math.atan2(-uz * side, -ux * side), { length: 1.9, floor: walkH(x, z), wood: '#5a4636' }); }
  const { patch, done } = streetPatches(); for (const [s0, s1, w, g] of PLATFORMS) patch(platformAt(g).at, s0, s1, g < 0 ? 0 : -w, g < 0 ? w : 0, STONE, LAY.FLAT, WH); done();
  for (const q of platformRails()) rails(G, q);
  retaining(G); solidThings(jnSolids());
}

export { lmJatniekuIela };
