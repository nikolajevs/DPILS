import { hb } from '../core/util.js';
import { lmW } from '../landmarks/frame.mjs';
import { groundH } from './ground-height.js';
import { standing } from './stand.js';
import { KIND } from './town-material.js';
import { GALLERY, RAMPS, UP, archAt, galleryShare, galleryTop } from './ramps.mjs';
import { rampBody, rampSteps } from './ramps.js';
import { Wall, townDraw } from './town.js';

/* ---------- the gallery in the yard of the engineers' arsenal ----------
   Two flights of steps along the west wing meet on a landing before the doors of the upper floor, behind a wall of the
   same orange brick on five arches under a capping of zinc (the plan and what stops the body: ramps.mjs; street
   photographs of 2024, only looked at). One walks through the arches under the landing, where the doors of the museum are. */
const BRICK = '#c07a58', ZINC = '#9aa1a2';
function gallery(K) {
  const { f, front, wall, half, feet, heads, hollow, slab, arches } = GALLERY, base = groundH(...lmW(f, (heads[0] + heads[1]) / 2, front - 1)) + 0.02;
  for (const r of RAMPS) if (r.gallery) { standing(base, () => rampSteps(K, r), false); rampBody(r, base); }
  const [x1, z1] = lmW(f, 0, front), e = { x1, z1, tx: f[2], tz: f[3], nx: f[3], nz: -f[2], L: feet[1] };   // s is u, d out into the yard
  townDraw(...lmW(f, (heads[0] + heads[1]) / 2, front), base, (B, G) => {
    const W = new Wall(B, G, e, 0, 0, 0, 7), brick = W.look(hb(BRICK), KIND.brick), dim = W.look(hb('#a4664a'), KIND.brick), deep = W.look(hb('#5e3c2e'), KIND.brick), lime = W.look(hb('#6a645a'), KIND.render, 0.15), zinc = W.look(hb(ZINC), KIND.plain), seam = W.look(hb('#6f7678'), KIND.plain), stone = W.look(hb('#a79c8c'), KIND.plain), foot = -0.5, D = -2 * half, IN = wall - front;
    const arch = m => arches.find(A => Math.abs(m - A[0]) < A[1]), floor = u => UP * galleryShare(u), N = 14;
    const at = [...feet, ...heads, ...hollow, 42, 46, 83, 87, ...arches.flatMap(([m, w]) => Array.from({ length: N + 1 }, (_, i) => m - w * Math.cos(Math.PI * i / N)))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i++) {
      const a = at[i], b = at[i + 1], m = (a + b) / 2, A = arch(m), lo = u => (A ? Math.max(A[2], archAt(A, u)) : foot), inside = m > hollow[0] && m < hollow[1]; if (b - a < 1e-3) continue;
      W.face([[a, 0, lo(a)], [b, 0, lo(b)], [b, 0, galleryTop(b)], [a, 0, galleryTop(a)]], [0, 1, 0], brick);   // to the yard
      W.face([[a, D, floor(a)], [b, D, floor(b)], [b, D, galleryTop(b)], [a, D, galleryTop(a)]], [0, -1, 0], brick);   // the parapet from the steps
      if (!inside) continue;
      W.face([[a, D, lo(a)], [b, D, lo(b)], [b, D, floor(b) - slab], [a, D, floor(a) - slab]], [0, -1, 0], deep); W.face([[a, D, floor(a) - slab], [b, D, floor(b) - slab], [b, -IN, floor(b) - slab], [a, -IN, floor(a) - slab]], [0, 0, -1], lime);   // under the landing
    }
    for (const [m, w, ys, y] of arches) {
      const h = { s: m, hw: w, y0: foot, y1: y, ys, sh: 'round' }; W.reveal(h, 0, D, dim, foot, y, false); W.arc(h, 0.38, 0, 0.025, dim); W.wedge(m, y - 0.01, 0.13, 0.27, 0.78, 0, 0.05, brick);
    }
    // the vault is dim: its ends, the wall behind it round the doors of the museum
    for (const [u, q] of [[hollow[0], 1], [hollow[1], -1]]) W.face([[u, D, foot], [u, -IN, foot], [u, -IN, floor(u)], [u, D, floor(u)]], [q, 0, 0], deep);
    const mid = arches[2][0]; for (const [a, b, y] of [[hollow[0], mid - 1.25, foot], [mid - 1.25, mid + 1.25, 2.62], [mid + 1.25, hollow[1], foot]]) for (let i = 0; i < 4; i++) { const p = a + (b - a) * i / 4, q = a + (b - a) * (i + 1) / 4; W.face([[p, 0.13 - IN, y], [q, 0.13 - IN, y], [q, 0.13 - IN, floor(q)], [p, 0.13 - IN, floor(p)]], [0, 1, 0], deep); }
    for (const [u, q] of [[feet[0], -1], [feet[1], 1]]) W.box(u - 0.25, u + 0.25, D - 0.05, 0.05, foot, 0.62, brick);
    // blocks of granite under the piers, the floor of the landing with two steps up to the doors
    const edge = [feet[0], ...arches.slice().sort((a, b) => a[0] - b[0]).flatMap(([m, w]) => [m - w, m + w]), feet[1]]; for (let i = 0; i < edge.length; i += 2) W.box(edge[i] - (i ? 0.05 : 0), edge[i + 1] + (i + 2 < edge.length ? 0.05 : 0), D - 0.05, 0.06, foot, 0.3, stone);
    W.face([[heads[0], D, UP], [heads[1], D, UP], [heads[1], -IN, UP], [heads[0], -IN, UP]], [0, 0, 1], stone); const c = (heads[0] + heads[1]) / 2; for (const i of [0, 1]) W.box(c - 1.9 - 0.3 * i, c + 1.9 + 0.3 * i, -IN - 0.1, -IN + 0.45 + 0.35 * i, UP, UP + 0.44 - 0.22 * i, stone);
    // the capping, in sheets of a metre with a standing seam between them
    const n = Math.round(feet[1] - feet[0]), y = u => galleryTop(u) + 0.05; for (let i = 0; i < n; i++) {
      const a = feet[0] + (feet[1] - feet[0]) * i / n, b = feet[0] + (feet[1] - feet[0]) * (i + 1) / n, m = D / 2, sl = (y(a) - y(b)) / (b - a), up = [sl * 0.9, 0.24, 0.93];
      W.face([[a, 0.08, y(a)], [b, 0.08, y(b)], [b, m, y(b) + 0.07], [a, m, y(a) + 0.07]], up, zinc); W.face([[a, m, y(a) + 0.07], [b, m, y(b) + 0.07], [b, D - 0.08, y(b)], [a, D - 0.08, y(a)]], [up[0], -up[1], up[2]], zinc);
      for (const [d, q] of [[0.08, 1], [D - 0.08, -1]]) W.face([[a, d, y(a) - 0.12], [b, d, y(b) - 0.12], [b, d, y(b)], [a, d, y(a)]], [0, q, 0], zinc, 0.9); W.box(a - 0.013, a + 0.013, D - 0.08, 0.08, y(a) - 0.02, y(a) + 0.085, seam, 'flrt');
    }
    for (const u of [57, 62.1, 67, 72.1]) W.box(u - 0.15, u + 0.15, 0.04, 0.26, 3.95, 4.12, W.look(hb('#242628'), KIND.plain));   // floodlights
  });
}

export { gallery };
