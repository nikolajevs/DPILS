import { GAZ, TOWER } from './yard-plan.mjs';
import { fortP } from './parts.js';
import { groundH } from './ground-height.js';
import { standing } from './stand.js';
import { lmBar, lmBoxL } from '../landmarks/helpers.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';

/* ---------- the south-west corner of the museum's yard ----------
   The stair of the fire escape in a cage of black steel, clad with dark sheets to the south, its landing before a door in
   a lunette of the upper floor; the red truck GAZ-66 beside it (street photographs of 2024, only looked at). */
const BLACK = hb('#1f2123'), SHEET = hb('#2f3335'), RED = hb('#8a211a'), DARK = hb('#1d1e20'), GLASS = hb('#20282d'), PALE = hb('#c9c7c0');
const on = (f, build) => standing(groundH(f[0], f[1]), () => build((u, v, y) => fortP(f, u, v, y)), false);

function stairTower(K) {
  const { f, box: [a, b, c, d], h } = TOWER, G = K.cap, UPPER = 5.35;
  on(f, P => {
    const bar = (p, q, w = 0.1) => lmBar(G, P(...p), P(...q), w, BLACK), m = (a + b) / 2, box = (...q) => lmBoxL(G, f, ...q);
    for (const u of [a, m, b]) for (const v of [c, d]) bar([u, v, -0.3], [u, v, h], 0.14);
    for (const y of [0.12, UPPER / 2, UPPER, h]) { for (const v of [c, d]) bar([a, v, y], [b, v, y], 0.12); for (const u of [a, m, b]) bar([u, c, y], [u, d, y], 0.12); }
    for (const v of [c, d]) for (const [p, q, s] of [[a, m, 1], [m, b, -1]]) for (const [y0, y1] of [[0.12, UPPER / 2], [UPPER / 2, UPPER]]) bar(s > 0 ? [p, v, y0] : [q, v, y0], s > 0 ? [q, v, y1] : [p, v, y1], 0.07);
    for (const v of [c, d]) for (let u = a + 0.3; u < b; u += 0.3) bar([u, v, UPPER], [u, v, h], 0.025);   // the railing of the upper level
    box(b - 0.03, b + 0.03, c, d, 0.1, h, SHEET); for (let y = 0.9; y < h; y += 0.9) box(b + 0.03, b + 0.045, c, d, y, y + 0.04, BLACK);   // the sheets to the south
    // two flights between stringers, the floors
    const flight = (u0, u1, v0, v1, y0, y1) => { const n = 15; for (let i = 0; i < n; i++) { const p = u0 + (u1 - u0) * i / n, q = u0 + (u1 - u0) * (i + 1) / n, y = y0 + (y1 - y0) * (i + 1) / n; box(Math.min(p, q), Math.max(p, q) + 0.03, v0, v1, y - 0.04, y, SHEET); } for (const v of [v0, v1]) { bar([u0, v, y0], [u1, v, y1], 0.12); bar([u0, v, y0 + 1], [u1, v, y1 + 1], 0.05); } };
    flight(a + 1.3, b - 1.3, c + 0.25, -0.15, 0, UPPER / 2); flight(b - 1.3, a + 1.3, 0.15, d - 0.25, UPPER / 2, UPPER);
    box(b - 1.3, b, c, d, UPPER / 2 - 0.08, UPPER / 2, SHEET); box(a, a + 1.3, c, d, UPPER - 0.08, UPPER, SHEET);
    // the landing along the wall to the door
    box(a - 4.7, a, 0.7, d - 0.02, UPPER - 0.1, UPPER, SHEET); for (const u of [a - 4.7, a - 2.35]) for (const v of [0.7, d - 0.1]) bar([u, v, -0.3], [u, v, UPPER], 0.1);
    for (const y of [UPPER + 0.55, UPPER + 1.05]) { bar([a - 4.7, 0.7, y], [a, 0.7, y], 0.05); bar([a - 4.7, 0.7, y], [a - 4.7, d - 0.05, y], 0.05); } for (let k = 0; k <= 4; k++) bar([a - 4.7 + k * 1.17, 0.7, UPPER], [a - 4.7 + k * 1.17, 0.7, UPPER + 1.05], 0.05);
  });
}
function gazTruck(K, wheel, prism) {
  const { f } = GAZ, G = K.cap; 
  on(f, P => {
    const box = (...q) => lmBoxL(G, f, ...q), side = (s, a, b, c, d, y, col) => polyA(G, [P(a, s * y, c), P(b, s * y, c), P(b, s * y, d), P(a, s * y, d)], col, -s * f[3], 0, s * f[2]);
    for (const s of [-0.4, 0.4]) box(-2.75, 2.5, s - 0.06, s + 0.06, 0.7, 0.92, DARK);
    for (const s of [-1, 1]) for (const u of [1.62, -1.68]) wheel(G, P, f, u, s * 0.78, s, 0.55, 0.33);
    // the cab over the engine: its sides, the glass, the grille with the lamps, the bumper
    prism(G, f, [[0.95, 0.98], [2.68, 0.98], [2.76, 1.5], [2.42, 2.24], [2.28, 2.36], [0.95, 2.36]], -1.04, 1.04, RED); prism(G, f, [[1.02, 0.78], [2.25, 0.78], [2.62, 0.98], [0.95, 0.98]], -1.02, 1.02, sh(RED, 0.8));
    polyA(G, [P(2.735, -0.93, 1.56), P(2.735, 0.93, 1.56), P(2.445, 0.93, 2.2), P(2.445, -0.93, 2.2)], GLASS, f[2] * 0.9, 0.42, f[3] * 0.9); lmBar(G, P(2.74, 0, 1.56), P(2.45, 0, 2.2), 0.05, RED);
    for (const s of [-1, 1]) { side(s, 1.3, 2.35, 1.55, 2.18, 1.045, GLASS); side(s, 1.12, 1.15, 1, 2.3, 1.046, sh(RED, 0.5)); side(s, 2.42, 2.45, 1, 1.5, 1.046, sh(RED, 0.5)); box(2.68, 2.75, s * 0.78 - 0.13, s * 0.78 + 0.13, 1.1, 1.34, PALE); lmBar(G, P(2.5, s * 1.05, 1.75), P(2.62, s * 1.28, 1.8), 0.04, DARK); box(2.56, 2.62, s * 1.32 - 0.1, s * 1.32 + 0.1, 1.68, 2.02, DARK); }
    box(2.7, 2.75, -0.55, 0.55, 1.04, 1.4, DARK); for (let v = -0.48; v < 0.5; v += 0.16) box(2.75, 2.765, v - 0.03, v + 0.03, 1.06, 1.38, PALE); box(2.62, 2.8, -1.1, 1.1, 0.62, 0.84, PALE);
    // the body: a floor and four boards on posts
    box(-2.8, 0.82, -1.12, 1.12, 0.98, 1.08, sh(RED, 0.75)); for (const s of [-1, 1]) { box(-2.8, 0.82, s * 1.1 - 0.03, s * 1.1 + 0.03, 1.06, 1.78, RED); for (let u = -2.7; u < 0.9; u += 0.58) box(u - 0.03, u + 0.03, s * 1.13 - 0.02, s * 1.13 + 0.02, 0.98, 1.78, sh(RED, 0.8)); for (const y of [1.3, 1.54]) side(s, -2.8, 0.82, y, y + 0.015, 1.132, sh(RED, 0.5)); }
    for (const u of [-2.8, 0.78]) box(u, u + 0.05, -1.1, 1.1, 1.06, 1.78, RED); box(-2.6, 0.6, -1.05, 1.05, 1.085, 1.09, DARK);
  });
}

export { gazTruck, stairTower };
