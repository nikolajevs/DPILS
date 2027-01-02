import { COL } from '../world/data.js';
import { addPole } from '../world/poles.js';
import { standPost } from '../world/street-posts.js';
import { terrainH } from '../world/terrain.js';
import { wallTopSet } from '../buildings/roofs.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { lmBar, lmLathe } from './helpers.js';
import { MAST, TABLE, TENTS, UMBRELLAS, at, tables, vkSolids } from './valkas-street.mjs';

/* ---------- Valkas iela ----------
   Its houses are described in src/landmarks/valkas-data.mjs and built with the houses of the city (src/fortress/town.js,
   town-cottage.js). The street is laid by src/world/streets.js after the plan of src/landmarks/valkas-street.mjs, the fences and
   the hedges are data (tools/fences.mjs, src/landmarks/fence-finish.mjs, tools/school-hand.js). Here is what stands on the
   market before the pavilions, and the mast of the crossing by Lielā Dārza iela. */
const STEEL = hb('#8d9192'), LATH = hb('#4d2a27'), POLE = hb('#d9dad6');
const P = (s, y, d) => { const p = at(s, d); return [p[0], y, p[1]]; };

// a table for trading: laths of dark red wood on two frames of steel
function table(G, s, d) {
  const { half: l, deep: w, h } = TABLE, n = 5, step = 2 * w / n;
  for (let i = 0; i < n; i++) { const v = d - w + (i + 0.5) * step; lmBar(G, P(s - l, h - 0.02, v), P(s + l, h - 0.02, v), step * 0.8, sh(LATH, 0.88 + 0.06 * ((i * 3 + Math.round(s)) % 5))); }
  for (const u of [s - l + 0.25, s + l - 0.25]) {
    for (const g of [-1, 1]) lmBar(G, P(u, 0, d + g * w * 0.85), P(u, h - 0.1, d + g * w * 0.85), 0.04, STEEL);
    for (const y of [0.12, h - 0.1]) lmBar(G, P(u, y, d - w * 0.85), P(u, y, d + w * 0.85), 0.035, STEEL);
  }
}
// a roof of cloth over its rim (points round the middle), seen from above and from below, with a skirt
function cloth(G, s, d, rim, y0, y1, skirt, col) {
  const top = P(s, y1, d), n = rim.length;
  for (let i = 0; i < n; i++) {
    const [u0, v0] = rim[i], [u1, v1] = rim[(i + 1) % n], a = P(s + u0, y0, d + v0), b = P(s + u1, y0, d + v1), m = P(s + (u0 + u1) / 2, 0, d + (v0 + v1) / 2);
    const nx = m[0] - top[0], nz = m[2] - top[2], l = Math.hypot(nx, nz), c = sh(col, i & 1 ? 0.93 : 1.04);
    polyA(G, [a, b, top], c, nx / l * 0.4, 0.92, nz / l * 0.4); polyA(G, [a, b, top], sh(col, 0.62), 0, -1, 0);
    const q = [a, b, [b[0], y0 - skirt, b[2]], [a[0], y0 - skirt, a[2]]]; polyA(G, q, sh(c, 0.9), nx / l, 0, nz / l); polyA(G, q, sh(col, 0.6), -nx / l, 0, -nz / l);
  }
}
function lmValkas(K) {
  const G = K.plain;
  for (const [s, d] of tables()) table(G, s, d);
  for (const [s, d, r, col] of TENTS) {
    const rim = [[-r, -r], [r, -r], [r, r], [-r, r]]; cloth(G, s, d, rim, 2.15, 2.95, 0.25, hb(col));
    for (const [u, v] of rim) { const k = 0.97; lmBar(G, P(s + u * k, 0, d + v * k), P(s + u * k, 2.15, d + v * k), 0.04, STEEL); addPole(...at(s + u * k, d + v * k), 0.03); }
  }
  for (const [s, d, r, col] of UMBRELLAS) { cloth(G, s, d, Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r]), 2.05, 2.45, 0.14, hb(col)); lmBar(G, P(s, 0, d), P(s, 2.45, d), 0.045, POLE); }
  {
    const [s, d, arm, way] = MAST, [x, z] = at(s, d), H = 5.6, BLACK = hb('#26282a'), WHITE = hb('#e4e4e0');
    standPost(x, z, { kind: 'signal', h: H, r: 0.1 }, ({ plain: G }) => {
      for (let i = 0; i < 6; i++) lmLathe(G, x, z, 0, [[0.09, i * 0.5], [0.09, i * 0.5 + 0.5]], 10, i & 1 ? WHITE : BLACK);
      lmLathe(G, x, z, 0, [[0.085, 3], [0.07, H]], 10, STEEL);
      // the arm goes over the carriageway, across the street
      const e = d - arm; lmBar(G, P(s, H - 0.15, d), P(s, H - 0.05, e), 0.07, STEEL); lmBar(G, P(s, H - 0.9, d), P(s, H - 0.12, d - 1.1), 0.045, STEEL);
      // the sign of the crossing: a blue plate, a white triangle; its back is grey
      const o = way * 0.05, y = H - 0.55, plate = (r, off, col, n) => { const q = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([v, h]) => P(s + off, y + h, e + v)), f = P(1, 0, 0), g = P(0, 0, 0); polyA(G, q, col, (f[0] - g[0]) * n, 0, (f[2] - g[2]) * n); };
      plate(0.45, o, hb('#1f4fa3'), way); plate(0.45, 0, hb('#8b9094'), -way);
      const f = P(1, 0, 0), g = P(0, 0, 0); polyA(G, [P(s + o * 1.3, y - 0.3, e - 0.33), P(s + o * 1.3, y - 0.3, e + 0.33), P(s + o * 1.3, y + 0.32, e)], WHITE, (f[0] - g[0]) * way, 0, (f[2] - g[2]) * way);
    });
  }
  for (const [ax, az, bx, bz, r, h] of vkSolids()) { const k = COL.s.length / 6; COL.add(ax, az, bx, bz, r, 0); wallTopSet(k, k + 1, terrainH((ax + bx) / 2, (az + bz) / 2) + h); }
}

export { lmValkas };
