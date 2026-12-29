import { COL } from '../world/data.js';
import { addPole } from '../world/poles.js';
import { terrainH } from '../world/terrain.js';
import { wallTopSet } from '../buildings/roofs.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { lmLathe } from './helpers.js';
import { BINS, CABINETS, CONTAINERS, FLAGPOLES, ROW, SIGNS, at, kvSolids, mid } from './valdemara-street.mjs';

/* ---------- Krišjāņa Valdemāra iela ----------
   Its houses are described in src/landmarks/valdemara-data.mjs and built with the houses of the city (src/fortress/town.js). The
   street is laid by src/world/streets.js after the plan of src/landmarks/valdemara-street.mjs, the fences are data
   (tools/school-hand.js). Here is what stands on its walks: the signs, the containers and the bins, and the squares of earth under
   the trees in the cobbles. */
const STEEL = hb('#8d9192'), WHITE = hb('#eceae4'), RED = hb('#c3202b'), BLUE = hb('#1f58b0'), BLACK = hb('#22262a'), CONCRETE = hb('#8d8a82'), EARTH = hb('#4b4634'), LAWN = hb('#5d6b3a');

// a box standing on the walk, its long side along the street: the middle, half its sides along and across, from y0 to y1
function box(G, s, d, a, b, y0, y1, col) {
  const p = (u, v, y) => { const q = at(s + u, d + v); return [q[0], y, q[1]]; }, [, , ux, uz] = mid(s);
  for (const w of [-1, 1]) {
    polyA(G, [p(-a, w * b, y0), p(a, w * b, y0), p(a, w * b, y1), p(-a, w * b, y1)], col, -uz * w, 0, ux * w);
    polyA(G, [p(w * a, -b, y0), p(w * a, b, y0), p(w * a, b, y1), p(w * a, -b, y1)], sh(col, 0.94), ux * w, 0, uz * w);
  }
  polyA(G, [p(-a, -b, y1), p(a, -b, y1), p(a, b, y1), p(-a, b, y1)], sh(col, 1.07), 0, 1, 0);
}
/* A sign on its post: 'no' the red disc of no entry, 'one' the blue plate of a one-way street, 'walk' the blue plate of a crossing,
   'yield' the triangle on its point. look: where its face looks, degrees from the north; the back of the plate is grey */
const disc = r => Array.from({ length: 24 }, (_, i) => [r * Math.cos(i * Math.PI / 12), r * Math.sin(i * Math.PI / 12)]), quad = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]], tri = r => [[0, -r], [r * 0.87, r / 2], [-r * 0.87, r / 2]];
function sign(G, s, d, what, look) {
  const [x, z] = at(s, d), H = 2.75, a = look * Math.PI / 180, nx = Math.sin(a), nz = -Math.cos(a), y0 = H - 0.36;
  addPole(x, z, 0.04); lmLathe(G, x, z, 0, [[0.035, 0], [0.035, H], [0, H]], 8, STEEL);
  // a flat shape o before the post, [to the right of the one who reads it, up]; n −1 the back
  const face = (o, pts, col, n = 1) => { const P = pts.map(([v, h]) => [x + nx * o + nz * v, y0 + h, z + nz * o - nx * v]); for (let i = 1; i + 1 < P.length; i++) polyA(G, [P[0], P[i], P[i + 1]], col, nx * n, 0, nz * n); };
  const edge = what === 'no' ? disc(0.32) : what === 'yield' ? tri(0.42) : quad(0.31, 0.31);
  face(0.045, edge, sh(STEEL, 0.8), -1); face(0.055, edge, what === 'no' || what === 'yield' ? RED : WHITE);
  if (what === 'no') face(0.06, quad(0.24, 0.055), WHITE);
  else if (what === 'yield') face(0.06, tri(0.27), WHITE);
  else {
    face(0.06, quad(0.29, 0.29), BLUE);
    if (what === 'one') { face(0.065, quad(0.045, 0.2), WHITE); face(0.065, [[-0.15, 0.06], [0.15, 0.06], [0, 0.25]], WHITE); }
    else { face(0.065, [[-0.22, -0.2], [0.22, -0.2], [0, 0.22]], WHITE); face(0.07, [[-0.03, -0.14], [0.05, -0.14], [0.035, 0.03], [-0.03, 0.03]], BLACK); face(0.07, disc(0.035).map(([v, h]) => [v, h + 0.075]), BLACK); }
  }
}
function lmValdemara(K) {
  const G = K.plain;
  for (const q of SIGNS) sign(G, ...q);
  for (const [s, d, n, col] of CONTAINERS) for (let i = 0; i < n; i++) { const u = s + (i - (n - 1) / 2) * 1.4, c = hb(col[i % col.length]); box(G, u, d, 0.6, 0.45, 0.2, 1.05, c); box(G, u, d, 0.66, 0.52, 1.05, 1.2, sh(c, 0.82)); for (const q of [-0.5, 0.5]) for (const v of [-0.35, 0.35]) box(G, u + q, d + v, 0.05, 0.05, 0, 0.2, BLACK); }
  for (const [s, d, w, h] of CABINETS) { box(G, s, d, w, 0.22, 0, h, hb('#7b807f')); box(G, s, d, w + 0.04, 0.26, h, h + 0.05, hb('#5f6463')); }
  for (const [s, d] of BINS) { box(G, s, d, 0.26, 0.26, 0, 0.62, CONCRETE); box(G, s, d, 0.2, 0.2, 0.62, 0.63, BLACK); }
  for (const [s, d] of FLAGPOLES) { const [x, z] = at(s, d); lmLathe(G, x, z, 0, [[0.16, 0], [0.16, 0.25], [0.06, 0.3], [0.04, 8.4], [0.06, 8.45], [0, 8.55]], 10, WHITE); addPole(x, z, 0.12); }
  // the squares of earth, a frame of stone round each
  for (const [s, d] of ROW) if (s > 180) { box(G, s, d, 0.62, 0.55, -0.2, -0.05, CONCRETE); box(G, s, d, 0.54, 0.47, -0.1, -0.035, s % 2 < 1 ? EARTH : LAWN); }
  // what stands in the way of a body
  for (const [ax, az, bx, bz, r, h] of kvSolids()) { const k = COL.s.length / 6; COL.add(ax, az, bx, bz, r, 0); wallTopSet(k, k + 1, terrainH((ax + bx) / 2, (az + bz) / 2) + h); }
}

export { lmValdemara };
