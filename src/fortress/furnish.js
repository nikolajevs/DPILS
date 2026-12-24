import { BEDS, FIRE, HORSE, KERB, MORTAR, TRAM, TRUCK, WELL, YARD, fortExhibits } from './yard-plan.mjs';
import { yardWall } from './ramps.mjs';
import { gallery } from './gallery.js';
import { gazTruck, stairTower } from './yard-tower.js';
import { southYard } from './ramps.js';
import { fortP, fortTBox } from './parts.js';
import { fortLatheAx } from './monuments.js';
import { groundH } from './ground-height.js';
import { standing } from './stand.js';
import { lmBar, lmBoxL, lmLathe } from '../landmarks/helpers.js';
import { lmW } from '../landmarks/frame.mjs';
import { hedge, shrub } from '../landmarks/hedges.js';
import { tramModel } from '../transit/tram-models.js';
import { wallSegment } from '../buildings/roofs.js';
import { walkSlab } from '../world/walkgrid.js';
import { grassCut } from '../world/grass.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { polyA } from '../core/geometry.js';
import { hash, hb, sh } from '../core/util.js';

/* ---------- what stands in the yards, on the squares and on the slopes of the fortress ----------
   The exhibits of yard-plan.mjs (the tram, the crane truck, the well and the beds in the yard of the engineering arsenal;
   the white horse; the mortar on its round of setts), the stairs up the ramparts with their steel rails, the benches,
   the bins, the boards with the history of the place, the flags, the white balls and the shrubs in pots before the
   artillery arsenal, the umbrellas of its café. Places: OpenStreetMap and the aerial photograph of LGIA; shapes: street
   photographs (Mapillary, 2020–2024, only looked at). */
const IRON = hb('#26282b'), DARK = hb('#1d1e20'), STEEL = hb('#a9adaf'), GRANITE = hb('#9a948b'), PAVER = hb('#a0978a'), TIMBER = hb('#4a3a2e'), WHITE = hb('#e6e4dc');
const on = (f, build, feet = false) => standing(groundH(f[0], f[1]), () => build((u, v, y) => fortP(f, u, v, y)), feet);

// a prism across the frame: its outline [[u, y]…] (convex) from v0 to v1
function prism(G, f, prof, v0, v1, col) {
  const P = (u, v, y) => fortP(f, u, v, y), n = prof.length; let A = 0; for (let i = 0; i < n; i++) { const [a, b] = prof[i], [c, d] = prof[(i + 1) % n]; A += a * d - c * b; }
  for (let i = 0; i < n; i++) {
    const [a, b] = prof[i], [c, d] = prof[(i + 1) % n], l = Math.hypot(c - a, d - b) || 1, s = A > 0 ? 1 : -1, nu = s * (d - b) / l, ny = -s * (c - a) / l;
    polyA(G, [P(a, v0, b), P(a, v1, b), P(c, v1, d), P(c, v0, d)], ny > 0.7 ? sh(col, 1.05) : col, nu * f[2], ny, nu * f[3]);
  }
  for (const [v, s] of [[v0, -1], [v1, 1]]) for (let i = 1; i < n - 1; i++) polyA(G, [P(prof[0][0], v, prof[0][1]), P(prof[i][0], v, prof[i][1]), P(prof[i + 1][0], v, prof[i + 1][1])], col, -s * f[3], 0, s * f[2]);
}
// a bent sheet: from the outer line to the inner one, between v0 and v1 (the wings of the truck)
function wing(G, f, outer, inner, v0, v1, col) {
  for (let i = 0; i + 1 < outer.length; i++) prism(G, f, [inner[i], inner[i + 1], outer[i + 1], outer[i]], v0, v1, col);
}
const wheel = (G, P, f, u, v, s, r, w) => fortLatheAx(G, P(u, v, r), [-f[3] * s, 0, f[2] * s], [[0, 0.04], [r * 0.3, 0.02], [r * 0.52, 0.05], [r * 0.6, 0], [r * 0.93, 0], [r, 0.05], [r, w - 0.05], [r * 0.93, w], [0, w]], 16, DARK);

/* The tram RVZ-6 on its piece of track, which the city draws with the streets: the model of the city's trams
   (src/transit/tram-models.js) in the brown and yellow it is shown in, its pantograph down */
function museumTram(K) {
  const { f } = TRAM, [M] = tramModel('rvz', { top: '#a0834c', roof: '#9c9078', low: '#33181a', side: '#33181a', down: true });
  on(f, P => {
    const G = K.cap, k = [], RAIL = 0.17;   // the front of the model is +z, its right side −x: u and v of the frame
    for (let i = 0; i < M.v; i++) {
      const p = M.pos, q = M.nrm, c = M.col, [x, z] = lmW(f, p[3 * i + 2], -p[3 * i]), nu = q[3 * i + 2] / 127, nv = -q[3 * i] / 127;
      k.push(G.vert(x, p[3 * i + 1] + RAIL, z, nu * f[2] - nv * f[3], q[3 * i + 1] / 127, nu * f[3] + nv * f[2], [c[3 * i], c[3 * i + 1], c[3 * i + 2]]));
    }
    for (let i = 0; i < M.ni; i += 3) G.tri(k[M.idx[i]], k[M.idx[i + 1]], k[M.idx[i + 2]]);
    for (const s of [-1, 1]) for (const u of [-4.9, -3.1, 3.1, 4.9]) fortLatheAx(G, P(u, s * 1.1, RAIL + 0.34), [-f[3] * s, 0, f[2] * s], [[0.36, 0], [0.36, 0.06], [0.3, 0.07], [0.27, 0.06], [0, 0.04]], 14, hb('#8d8a84'));
  });
}

// the cab of a ZIL truck, its glass, the bonnet, the wings, the lamps, the grille, the bumper: the front of it at u = 3.46
const GLASS = hb('#20282d');
function zilCab(G, f, P, col) {
  const box = (...a) => lmBoxL(G, f, ...a), bar = (a, b, w, c) => lmBar(G, P(...a), P(...b), w, c);
  prism(G, f, [[0.6, 1.0], [2.05, 1.0], [2.05, 1.74], [1.74, 2.3], [1.66, 2.37], [0.72, 2.37], [0.63, 2.28]], -0.98, 0.98, col);
  for (const s of [-1, 1]) polyA(G, [P(0.98, s * 0.99, 1.74), P(1.88, s * 0.99, 1.74), P(1.62, s * 0.99, 2.22), P(0.98, s * 0.99, 2.22)], GLASS, -s * f[3], 0, s * f[2]);
  polyA(G, [P(0.6, -0.55, 1.8), P(0.6, 0.55, 1.8), P(0.615, 0.55, 2.16), P(0.615, -0.55, 2.16)], GLASS, -f[2], 0, -f[3]);
  polyA(G, [P(2.045, -0.86, 1.79), P(2.045, 0.86, 1.79), P(1.775, 0.8, 2.27), P(1.775, -0.8, 2.27)], GLASS, f[2] * 0.87, 0.48, f[3] * 0.87);
  prism(G, f, [[2.05, 1.0], [3.3, 1.0], [3.32, 1.42], [3.16, 1.6], [2.3, 1.74], [2.05, 1.74]], -0.62, 0.62, col);
  for (const s of [-1, 1]) {
    wing(G, f, [[1.2, 0.84], [1.55, 1.14], [1.85, 1.36], [2.55, 1.4], [3.05, 1.26], [3.34, 0.9]], [[1.45, 0.8], [1.66, 1.02], [1.92, 1.12], [2.42, 1.12], [2.72, 1.0], [2.94, 0.8]], ...(s < 0 ? [-1.16, -0.6] : [0.6, 1.16]), col);
    fortLatheAx(G, P(3.24, s * 0.86, 1.06), [f[2], 0, f[3]], [[0.13, -0.1], [0.13, 0.03], [0.1, 0.05], [0, 0.06]], 12, hb('#c9ccca')); bar([1.98, s * 1.0, 1.55], [2.12, s * 1.2, 1.7], 0.03, IRON); box(2.1, 2.14, s * 1.2 - 0.08, s * 1.2 + 0.08, 1.6, 1.92, DARK);
  }
  box(3.31, 3.36, -0.52, 0.52, 0.8, 1.4, hb('#c4c6c1')); for (let k = 0; k < 5; k++) box(3.35, 3.37, -0.46, 0.46, 0.88 + k * 0.1, 0.92 + k * 0.1, DARK);
  box(3.38, 3.46, -1.12, 1.12, 0.6, 0.8, IRON);
}

/* A crane KS-2561 on the chassis of a ZIL-130, its jib laid forward over the cab */
function craneTruck(K) {
  const G = K.cap, { f } = TRUCK, BLUE = hb('#2b4d86'), YEL = hb('#b98a1c'), RED = hb('#8c2620'), box = (...a) => lmBoxL(G, f, ...a);
  on(f, P => {
    const bar = (a, b, w, c = YEL) => lmBar(G, P(...a), P(...b), w, c);
    // the chassis, the platform with its outriggers, the wheels
    for (const s of [-0.42, 0.42]) box(-3.3, 3.2, s - 0.06, s + 0.06, 0.72, 0.96, DARK);
    box(-3.35, 0.5, -1.18, 1.18, 1.1, 1.26, IRON); box(-2.3, -1, -0.4, 0.4, 0.5, 0.8, DARK);
    for (const s of [-1, 1]) {
      wheel(G, P, f, -1.65, s * 0.66, s, 0.51, 0.54); wheel(G, P, f, 2.15, s * 0.84, s, 0.51, 0.27);
      for (const u of [-3.05, 0.3]) {
        box(u - 0.09, u + 0.09, s * 1.1 - 0.09, s * 1.1 + 0.09, 0.42, 1.12, IRON); box(u - 0.2, u + 0.2, s * 1.1 - 0.2, s * 1.1 + 0.2, 0.34, 0.42, IRON);
        const lean = u < 0 ? 0.5 : -0.5;   // the striped boards on the outriggers
        for (let k = 0; k < 6; k++) { const a = k / 6, b = (k + 1) / 6, u0 = u - 0.05, q = t => u0 + lean * 1.5 * t; polyA(G, [P(q(a), s * 1.21, 1.24 - 0.62 * a), P(q(b), s * 1.21, 1.24 - 0.62 * b), P(q(b), s * 1.21, 0.98 - 0.62 * b), P(q(a), s * 1.21, 0.98 - 0.62 * a)], k & 1 ? DARK : YEL, -s * f[3], 0, s * f[2]); }
      }
    }
    zilCab(G, f, P, BLUE);
    // the crane: the turntable, the machinery house with its ballast, the driver's cabin, the frame with the red sheave
    fortLatheAx(G, P(-1.5, 0, 1.26), [0, 1, 0], [[0.72, 0], [0.72, 0.16], [0, 0.16]], 18, YEL);
    prism(G, f, [[-3.45, 1.62], [-2.9, 1.42], [0.25, 1.42], [0.25, 2.14], [-3.45, 2.2]], -1.15, 1.15, YEL);
    prism(G, f, [[-1.05, 2.12], [0.15, 2.12], [0.22, 2.6], [0.02, 3.2], [-1.05, 3.2]], -1.12, -0.24, YEL);
    for (const v of [-1.13, -0.23]) { const s = v < -0.5 ? -1 : 1; polyA(G, [P(-0.9, v, 2.5), P(0.1, v, 2.5), P(-0.06, v, 3.06), P(-0.9, v, 3.06)], GLASS, -s * f[3], 0, s * f[2]); }
    polyA(G, [P(0.215, -1.02, 2.62), P(0.215, -0.34, 2.62), P(0.045, -0.34, 3.12), P(0.045, -1.02, 3.12)], GLASS, f[2] * 0.95, 0.3, f[3] * 0.95);
    fortLatheAx(G, P(-1.7, 0.5, 2.3), [-f[3], 0, f[2]], [[0, -0.3], [0.32, -0.3], [0.32, 0.3], [0, 0.3]], 14, YEL);
    for (const s of [-1, 1]) { bar([-3.0, s * 0.62, 2.15], [-2.75, s * 0.12, 3.7], 0.1); bar([-2.7, s * 0.14, 3.66], [0.2, s * 0.5, 2.1], 0.1); }
    fortLatheAx(G, P(-2.74, -0.16, 3.72), [-f[3], 0, f[2]], [[0, 0], [0.24, 0], [0.24, 0.32], [0, 0.32]], 14, RED);
    // the lattice of the jib, its stand on the bumper, the ropes, the hook
    const J = [[0.25, 2.24], [6.4, 2.72]], at = t => [J[0][0] + (J[1][0] - J[0][0]) * t, J[0][1] + (J[1][1] - J[0][1]) * t], N = 13, H = t => 0.17 + 0.09 * Math.min(1, 4 * t, 4 - 4 * t);
    for (let k = 0; k < N; k++) {
      const a = k / N, b = (k + 1) / N, [u0, y0] = at(a), [u1, y1] = at(b), h0 = H(a), h1 = H(b), o = k & 1 ? 1 : -1;
      for (const v of [-1, 1]) for (const y of [-1, 1]) bar([u0, v * h0, y0 + y * h0], [u1, v * h1, y1 + y * h1], 0.065);
      for (const v of [-1, 1]) bar([u0, v * h0, y0 - o * h0], [u1, v * h1, y1 + o * h1], 0.035); for (const y of [-1, 1]) bar([u0, -o * h0, y0 + y * h0], [u1, o * h1, y1 + y * h1], 0.035);
    }
    for (const s of [-1, 1]) bar([2.75, s * 0.24, 2.24], [3.42, s * 0.5, 0.8], 0.08);
    for (const s of [-1, 1]) { bar([-2.74, s * 0.1, 3.92], [6.4, s * 0.08, 2.94], 0.022, DARK); bar([-1.7, s * 0.3, 2.6], [6.4, s * 0.05, 2.9], 0.018, DARK); }
    fortLatheAx(G, P(6.42, -0.12, 2.72), [-f[3], 0, f[2]], [[0, 0], [0.2, 0], [0.2, 0.24], [0, 0.24]], 12, RED); bar([6.6, 0, 2.7], [6.6, 0, 1.95], 0.03, DARK); box(6.5, 6.7, -0.08, 0.08, 1.6, 1.95, RED);
    fortLatheAx(G, P(6.6, 0, 1.42), [-f[3], 0, f[2]], [[0.1, -0.03], [0.16, -0.03], [0.16, 0.03], [0.1, 0.03]], 10, RED);
  });
}

/* The fire engine AC-40 on the chassis of a ZIL-131: a second cab for the crew, the lockers of the body behind rolled
   shutters, the ladder and the hoses on its roof */
function fireEngine(K) {
  const G = K.cap, { f } = FIRE, RED = hb('#8a211a'), W = hb('#cfcdc6'), ALU = hb('#9ea3a5'), box = (...a) => lmBoxL(G, f, ...a);
  on(f, P => {
    for (const s of [-0.42, 0.42]) box(-3.5, 3.3, s - 0.06, s + 0.06, 0.74, 0.98, DARK);
    for (const s of [-1, 1]) for (const u of [2.15, -1.55, -2.75]) wheel(G, P, f, u, s * 0.82, s, 0.56, 0.32);
    zilCab(G, f, P, RED); box(-0.55, 0.62, -0.99, 0.99, 1.0, 2.4, RED);   // the crew's cab
    for (const s of [-1, 1]) {
      const side = (a, b, c, d, y, col) => polyA(G, [P(a, s * y, c), P(b, s * y, c), P(b, s * y, d), P(a, s * y, d)], col, -s * f[3], 0, s * f[2]);
      side(-0.42, 0.5, 1.72, 2.2, 1.0, GLASS); side(-0.55, 2.05, 1.42, 1.56, 0.998, W); side(-3.6, -0.6, 1.42, 1.56, 1.226, W);
      for (const [a, b] of [[-3.45, -2.65], [-2.55, -1.75], [-1.65, -0.8]]) { side(a, b, 1.62, 2.4, 1.224, ALU); for (let y = 1.7; y < 2.4; y += 0.1) side(a, b, y, y + 0.012, 1.227, sh(ALU, 0.6)); }
      wing(G, f, [[-3.35, 0.8], [-3.1, 1.2], [-1.2, 1.2], [-0.95, 0.8]], [[-3.3, 0.78], [-3.05, 1.12], [-1.25, 1.12], [-1.0, 0.78]], ...(s < 0 ? [-1.2, -0.6] : [0.6, 1.2]), DARK);
      lmBar(G, P(-3.5, s * 0.34, 2.72), P(1.3, s * 0.34, 2.72), 0.06, ALU);
    }
    box(-3.65, -0.58, -1.22, 1.22, 1.2, 2.52, RED); box(-3.68, -0.56, -1.24, 1.24, 2.52, 2.57, ALU); box(-3.67, -3.64, -0.5, 0.5, 1.3, 2.3, ALU);
    for (let u = -3.3; u < 1.3; u += 0.36) lmBar(G, P(u, -0.34, 2.72), P(u, 0.34, 2.72), 0.035, ALU);
    for (const s of [-1, 1]) fortLatheAx(G, P(-3.4, s * 0.85, 2.72), [f[2], 0, f[3]], [[0, 0], [0.13, 0], [0.13, 2.6], [0, 2.6]], 8, hb('#6d6a62'));
    for (const s of [-0.5, 0.5]) lmLathe(G, ...lmW(f, 1.35, s), 2.37, [[0.09, 0], [0.09, 0.14], [0.05, 0.2], [0, 0.21]], 10, hb('#2a4f9c'));
  });
}

/* The café in the yard's lodge: the deck of grey boards along its north side, black boxes of flowers round it */
function cafe(K) {
  const f = [-2552, -324.4, 0.9906, 0.137], G = K.cap, B = hb('#6c7a86'), H = 0.26, V = -4.4;
  on(f, P => {
    const n = 30; for (let k = 0; k < n; k++) lmBoxL(G, f, -2.6, 10.6, V + -V * k / n + 0.006, V + -V * (k + 1) / n - 0.006, H - 0.05, H, sh(B, 0.92 + 0.16 * hash(k * 3.1)), false);
    for (const [a, b, c, d] of [[-2.58, 10.58, V + 0.02, V + 0.06], [-2.58, -2.54, V + 0.02, 0], [10.54, 10.58, V + 0.02, 0]]) lmBoxL(G, f, a, b, c, d, -0.2, H - 0.05, sh(B, 0.6), false);   // the skirt under the ends of the boards
    for (let k = 0; k < 6; k++) { const u = 0.2 + k * 1.8; lmBoxL(G, f, u - 0.85, u + 0.85, V + 0.1, V + 0.62, H, H + 0.62, DARK); for (const d of [-0.45, 0.42]) { const [x, z] = lmW(f, u + d, V + 0.36); shrub(x, z, 0.85, 0.36, { y: H + 0.55, green: 'bush' }); } blooms(G, P, u, V + 0.36, 0.82, 0.32, H + 0.62, 0.36, 60, k * 17); }
    for (const [u, v] of [[2.2, -2], [5.6, -2.1], [8.9, -1.9]]) {   // tables with two chairs each
      const [x, z] = lmW(f, u, v); lmLathe(G, x, z, H, [[0.2, 0], [0.03, 0.04], [0.03, 0.7], [0.38, 0.71], [0.38, 0.74], [0, 0.74]], 12, DARK);
      for (const s of [-1, 1]) { const c = u + s * 0.72; lmBoxL(G, f, c - 0.2, c + 0.2, v - 0.21, v + 0.21, H + 0.42, H + 0.46, TIMBER); lmBoxL(G, f, c + s * 0.18 - 0.02, c + s * 0.18 + 0.02, v - 0.21, v + 0.21, H + 0.46, H + 0.88, TIMBER); for (const [p, q] of [[-0.17, -0.18], [0.17, -0.18], [0.17, 0.18], [-0.17, 0.18]]) lmBar(G, P(c + p, v + q, H), P(c + p, v + q, H + 0.42), 0.03, IRON); }
    }
  });
  walkSlab([[-2.6, V], [10.6, V], [10.6, 0], [-2.6, 0]].flatMap(([u, v]) => lmW(f, u, v)), H);
}
const FLOWERS = ['#c07d14', '#b4560f', '#c99a22', '#8f2f1c', '#c07d14'].map(hb);
// flowers on the top of a bush of the half sizes a × b and the height h: small heads of four petals, more of them near its middle
function blooms(G, P, u, v, a, b, y, h, n, seed) {
  for (let k = 0; k < n; k++) {
    const r = t => hash(k * t + seed), p = (2 * r(1.7) - 1) * 0.96, q = (2 * r(2.9) - 1) * 0.96, d = 1 - Math.max(Math.abs(p) ** 4, q * q); if (d < 0.05) continue;
    const c = FLOWERS[Math.floor(r(4.3) * 5)], w = 0.03 + 0.022 * r(5.1), Y = y + h * (0.55 + 0.5 * Math.sqrt(d)) * (0.85 + 0.25 * r(3.7)), at = (i, j, o) => P(u + p * a + i * w, v + q * b + j * w, Y + o), top = at(0, 0, 0.03), R = [at(-1, -1, 0), at(1, -1, 0), at(1, 1, 0), at(-1, 1, 0)];
    for (let i = 0; i < 4; i++) polyA(G, [R[i], R[(i + 1) & 3], top], sh(c, 0.8 + 0.1 * i), [0, 0.6, 0, -0.6][i], 0.7, [-0.6, 0, 0.6, 0][i]);
  }
}

// a tuft of tall grass at (u, v): thin blades from a patch of soil, straight below and bent above, a third of them with a pale plume
function tuft(G, P, u, v, y, h, seed) {
  for (let k = 0; k < 34; k++) {
    const r = t => hash(k * t + seed), a = k * 2.4 + seed, c = Math.cos(a), s = Math.sin(a), o = 0.24 * Math.sqrt(r(1.9)), H = h * (0.6 + 0.6 * r(2.7)), lean = H * (0.08 + 0.4 * r(1.3) * r(3.3)), ear = k % 3 === 0;
    const at = (t, w) => [-1, 1].map(q => P(u + c * (o + lean * t * t) - s * w * q, v + s * (o + lean * t * t) + c * w * q, y + H * t)), col = sh(ear ? hb('#7f7a48') : hb('#56662f'), 0.75 + 0.5 * r(4.1)), rows = ear ? [at(0, 0.007), at(0.5, 0.006), at(0.78, 0.007), at(0.9, 0.022)] : [at(0, 0.011), at(0.45, 0.01), at(0.8, 0.007)], [tip] = at(1, 0);
    for (const q of [1, -1]) {
      for (let i = 0; i + 1 < rows.length; i++) polyA(G, [rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]], i === 2 ? hb('#ab9c70') : sh(col, i ? 1 : 0.7), 0, 0.85, q * 0.5);
      const e = rows.at(-1); polyA(G, [e[0], e[1], tip], ear ? hb('#b8a980') : sh(col, 1.15), 0, 0.85, q * 0.5);
    }
  }
}
// a brick kerb round a bed of tall grass; the well: a brick ring under a granite coping and a lid of boards
function yardBeds(K) {
  const BR = [232, 206, 192];
  for (const [u0, u1, v0, v1] of BEDS) {
    const f = [...lmW(YARD, (u0 + u1) / 2, (v0 + v1) / 2), YARD[2], YARD[3]], a = (u1 - u0) / 2, b = (v1 - v0) / 2, w = KERB.w, h = KERB.h;
    on(f, P => {
      for (const [p, q, r, s] of [[-a, a, -b, -b + w], [-a, a, b - w, b], [-a, -a + w, -b + w, b - w], [a - w, a, -b + w, b - w]]) fortTBox(K.brk, f, p, q, r, s, -0.4, h, 3, BR);
      polyA(K.cap, [P(-a + w, -b + w, h - 0.1), P(a - w, -b + w, h - 0.1), P(a - w, b - w, h - 0.1), P(-a + w, b - w, h - 0.1)], hb('#3f3427'), 0, 1, 0);
    });
    on(f, P => { for (let u = -a + 0.65, k = 0; u < a - 0.4; u += 0.62, k++) for (const v of [-b * 0.42, b * 0.42]) tuft(K.cap, P, u + 0.3 * hash(k * 3.1 + v), v + 0.3 * hash(k * 5.3 + v) - 0.15, h - 0.12, 0.65 + 0.6 * hash(k * 1.7 + v + u0), k + v + u0); });
  }
  const { f, r, h } = WELL, [x, z] = f;
  on(f, P => {
    const n = 18; for (let k = 0; k < n; k++) { const p = t => { const a = t / n * 2 * Math.PI; return [Math.cos(a), Math.sin(a), a]; }, [c0, s0, a0] = p(k), [c1, s1, a1] = p(k + 1), m = (a0 + a1) / 2; K.brk.q(P(c0 * r, s0 * r, -0.4), P(c1 * r, s1 * r, -0.4), P(c1 * r, s1 * r, h - 0.08), P(c0 * r, s0 * r, h - 0.08), [Math.cos(m) * f[2] - Math.sin(m) * f[3], 0, Math.cos(m) * f[3] + Math.sin(m) * f[2]], [a0 * r / 3, -0.13, a1 * r / 3, -0.13, a1 * r / 3, h / 3, a0 * r / 3, h / 3], BR); }
    lmLathe(K.cap, x, z, h - 0.08, [[r + 0.05, 0], [r + 0.05, 0.1], [r - 0.3, 0.1]], 24, GRANITE);
    for (let k = -3; k < 3; k++) lmBoxL(K.cap, f, k * 0.21 + 0.01, k * 0.21 + 0.2, -0.62, 0.62, h - 0.02, h + 0.05, sh(TIMBER, 1.3 + 0.12 * (k & 1)));
  });
}

/* A smooth skin over oval sections [u, y, half its height, half its width, how far it leans back from the upright, v], with
   rings of folds between them: the cloth the horse is wrapped in */
function wrapped(G, f, S, rings, seg, col, seed) {
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), R = [];
  for (let j = 0; j <= rings; j++) {
    const s = j / rings * (S.length - 1), i = Math.min(S.length - 2, Math.floor(s)), t = s - i, at = k => S[Math.max(0, Math.min(S.length - 1, k))], [u, y, a, b, l, v] = [0, 1, 2, 3, 4, 5].map(m => cr(at(i - 1)[m] || 0, at(i)[m] || 0, at(i + 1)[m] || 0, at(i + 2)[m] || 0, t));
    const w = 1 + 0.05 * (hash(j * 3.7 + seed) - 0.5);
    R.push(Array.from({ length: seg }, (_, k) => { const q = k / seg * 2 * Math.PI, up = Math.cos(q) * Math.max(a, 0.01) * w * (1 + 0.03 * (hash(j * 1.3 + k * 5.1 + seed) - 0.5)); return fortP(f, u - Math.sin(l) * up, v + Math.sin(q) * Math.max(b, 0.01) * w, y + Math.cos(l) * up); }));
  }
  const id = R.map((r, j) => r.map((p, k) => {
    const a = r[(k + 1) % seg], b = r[(k + seg - 1) % seg], c = R[Math.min(rings, j + 1)][k], d = R[Math.max(0, j - 1)][k], e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], g = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    let n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; const m = r.reduce((q, o) => [q[0] + o[0] / seg, q[1] + o[1] / seg, q[2] + o[2] / seg], [0, 0, 0]), L = Math.hypot(...n) || 1, s = n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) + n[2] * (p[2] - m[2]) < 0 ? -1 : 1; n = n.map(q => q * s / L);
    return G.vert(...p, ...n, sh(col, 0.66 + 0.34 * Math.sqrt(hash(j * 7.9 + Math.floor((k + j * 0.4) / 3) + seed))));
  }));
  for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const a = id[j][k], b = id[j][(k + 1) % seg], c = id[j + 1][(k + 1) % seg], d = id[j + 1][k]; G.tri(a, b, c); G.tri(a, c, d); }
}
function whiteHorse(K) {
  const { f } = HORSE, G = K.cap, C = hb('#cfcdc2'), A = Math.PI / 2;
  on(f, P => {
    wrapped(G, f, [[-1.4, 2.05, 0.02, 0.02, 0], [-1.36, 2.05, 0.25, 0.2, 0], [-1.2, 2.06, 0.43, 0.35, 0], [-0.94, 2.07, 0.5, 0.45, 0], [-0.54, 2.08, 0.5, 0.47, 0], [0, 2, 0.5, 0.47, 0], [0.49, 2.02, 0.56, 0.46, 0], [0.89, 2.12, 0.6, 0.42, 0.1], [1.23, 2.22, 0.54, 0.34, 0.42], [1.48, 2.44, 0.42, 0.25, 0.7], [1.72, 2.72, 0.31, 0.19, 0.75], [1.95, 2.92, 0.25, 0.16, 0.6], [2.1, 3, 0.2, 0.15, 0.35], [2.2, 3.02, 0.05, 0.05, 0.2]], 76, 16, C, 1);
    wrapped(G, f, [[2.12, 3.2, 0.03, 0.03, A], [2.13, 3.12, 0.16, 0.12, A], [2.15, 3.0, 0.22, 0.15, A], [2.18, 2.79, 0.24, 0.155, A], [2.17, 2.54, 0.18, 0.12, A], [2.16, 2.32, 0.14, 0.1, A], [2.16, 2.2, 0.11, 0.085, A], [2.16, 2.15, 0.02, 0.02, A]], 18, 12, C, 2);
    for (const s of [-1, 1]) {
      lmBar(G, P(2.06, s * 0.09, 3.1), P(2.05, s * 0.13, 3.34), 0.075, C);   // the ears
      wrapped(G, f, [[1.05, 2, 0.26, 0.2, A, s * 0.22], [1.02, 1.55, 0.2, 0.16, A, s * 0.24], [1, 1.2, 0.145, 0.12, A, s * 0.24], [1, 0.88, 0.14, 0.115, A, s * 0.24], [1, 0.6, 0.1, 0.09, A, s * 0.24], [1, 0.35, 0.1, 0.085, A, s * 0.24], [1.03, 0.22, 0.12, 0.1, A, s * 0.24], [1.1, 0.08, 0.15, 0.12, A, s * 0.24], [1.12, 0, 0.16, 0.13, A, s * 0.24]], 20, 9, C, 3 + s);
    }
    // the hind legs, one ahead of the other; the tail held out
    for (const [s, d] of [[1, 0], [-1, 1]]) wrapped(G, f, [[-0.75, 1.9, 0.42, 0.2, A], [-0.82, 1.5, 0.3, 0.17, A], [-0.95, 1.15, 0.19, 0.13, A], [-1.08, 0.85, 0.14, 0.11, A], [-1, 0.55, 0.1, 0.09, A], [-0.93, 0.3, 0.1, 0.085, A], [-0.9, 0.2, 0.12, 0.1, A], [-0.83, 0.08, 0.15, 0.12, A], [-0.8, 0, 0.16, 0.13, A]].map((q, i) => [q[0] - d * [0.15, 0.3, 0.36, 0.38, 0.5, 0.6, 0.64, 0.7, 0.72][i], ...q.slice(1), s * 0.24]), 20, 9, C, 7 + s);
    wrapped(G, f, [[-1.25, 2.42, 0.08, 0.08, 0], [-1.5, 2.4, 0.1, 0.1, -0.3], [-1.68, 2.25, 0.12, 0.11, -0.9], [-1.78, 2.05, 0.12, 0.11, -1.3], [-1.83, 1.88, 0.08, 0.08, -1.4], [-1.84, 1.85, 0.01, 0.01, -1.4]], 14, 8, C, 11);
    const n = 24, E = (t, r, y) => { const a = t / n * 2 * Math.PI; return P(-0.1 + Math.cos(a) * 2.2 * r, Math.sin(a) * 0.95 * r, y); }, uv = p => [p[0] / 2.6, p[2] / 2.6];   // a low bed of field stones
    for (let k = 0; k < n; k++) for (const [r0, y0, r1, y1] of [[1.1, -0.1, 1, 0.1], [1, 0.1, 0.5, 0.13], [0.5, 0.13, 0.02, 0.13]]) { const q = [E(k, r0, y0), E(k + 1, r0, y0), E(k + 1, r1, y1), E(k, r1, y1)]; K.rub.q(...q, [0, 1, 0], q.flatMap(uv), [236, 226, 214]); }
  });
}

// the steel mortar on a block of granite, on a round of setts within a granite kerb; its balls in a pile
function steelMortar(K) {
  const { f, r } = MORTAR, [x, z] = f;
  on(f, P => {
    lmLathe(K.cap, x, z, -0.5, [[r, 0], [r, 0.62], [r - 0.26, 0.62], [r - 0.26, 0.56]], 36, GRANITE);
    const n = 24, R = r - 0.26, E = t => { const a = t / n * 2 * Math.PI; return P(Math.cos(a) * R, Math.sin(a) * R, 0.07); }, uv = p => [p[0] / 2.4, p[2] / 2.4], O = P(0, 0, 0.09);
    for (let k = 0; k < n; k += 2) { const q = [O, E(k), E(k + 1), E(k + 2)]; K.cob.q(...q, [0, 1, 0], q.flatMap(uv), [180, 176, 170]); }
    prism(K.cap, f, [[-0.72, 0], [0.6, 0], [0.46, 1.06], [-0.6, 1.06]], -0.44, 0.44, hb('#8f8577'));
    const c = Math.cos(0.47), s = Math.sin(0.47); fortLatheAx(K.cap, P(-0.72, 0, 1.12), [f[2] * c, s, f[3] * c], [[0, -0.16], [0.17, -0.14], [0.31, 0], [0.35, 0.06], [0.35, 0.5], [0.32, 0.56], [0.31, 1.1], [0.255, 1.18], [0.245, 2.02], [0.28, 2.08], [0.28, 2.22], [0.2, 2.24], [0.19, 1.7]], 18, IRON);
    lmBar(K.cap, P(-0.02, -0.46, 1.44), P(-0.02, 0.46, 1.44), 0.16, IRON);
    const [bx, bz] = lmW(f, -1.05, 1.05); lmLathe(K.cap, bx, bz, 0, [[0.56, 0], [0.56, 0.3], [0, 0.3]], 20, GRANITE);
    for (const [m, y] of [[3, 0.4], [2, 0.555], [1, 0.71]]) for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const a = (i - (m - 1) / 2) * 0.215, b = (j - (m - 1) / 2) * 0.215; lmLathe(K.cap, bx + a, bz + b, y, [[0, -0.108], [0.076, -0.076], [0.108, 0], [0.076, 0.076], [0, 0.108]], 14, IRON); }
  });
}

/* The stairs of the ramparts: [foot x, z, head x, z, width, steps, what of]. The body walks on the slope the lidar gives
   them, the treads lie on it. */
const FLIGHTS = [[-2704.6, -108, -2709.4, -100.8, 3.4, 29, 'pave'], [-2713.8, -94.8, -2716.4, -91.6, 3.2, 11, 'pave'], [-2682, -59, -2689, -60.9, 2.2, 16, 'pave'], [-2569.2, -154.5, -2568.6, -162.6, 2.4, 18, 'stone'], [-2772, -135.5, -2773.9, -132.9, 1.5, 12, 'wood']];
function flight(K, [ax, az, bx, bz, w, n, kind]) {
  const L = Math.hypot(bx - ax, bz - az), f = [ax, az, (bx - ax) / L, (bz - az) / L], y0 = groundH(ax, az), h = w / 2; if (groundH(bx, bz) - y0 < 0.3) return;
  // the slope under them, across and along: the highest ground of each cross line, smoothed, never falling back
  let Y = Array.from({ length: n + 1 }, (_, k) => Math.max(...[-h, 0, h].map(v => groundH(...lmW(f, L * k / n, v)))) - y0);
  for (let i = 0; i < 3; i++) Y = Y.map((y, k) => k && k < n ? (Y[k - 1] + 2 * y + Y[k + 1]) / 4 : y); for (let k = 1; k <= n; k++) Y[k] = Math.max(Y[k], Y[k - 1]);
  const G = K.cap, wood = kind === 'wood', col = wood ? hb('#6b5641') : kind === 'stone' ? hb('#b9b4a8') : PAVER, P = (u, v, y) => fortP(f, u, v, y), at = u => { const s = Math.max(0, Math.min(n - 1e-6, u / L * n)), i = Math.floor(s); return Y[i] + (Y[i + 1] - Y[i]) * (s - i) + 0.05; };
  for (let u = 0; u < L + 0.5; u += 0.9) for (const v of [-0.55, 0.55]) { const [x, z] = lmW(f, u, v * h); grassCut(`steps${ax},${u},${v}`, x, z, h * 0.62 + 0.15); }   // no blades through the treads
  standing(y0, () => {
    for (let k = 0; k < n; k++) { const y = at(L * (k + 0.6) / n); lmBoxL(G, f, k * L / n, (k + 1) * L / n + 0.02, -h, h, y - 0.4, y, sh(col, 0.94 + 0.12 * hash(k * 3.3 + ax)), false); }
    const m = Math.max(2, Math.round(L / 1.6)), post = wood ? col : kind === 'stone' ? IRON : STEEL;
    for (const s of [-1, 1]) for (let k = 0; k <= m; k++) {
      const v = s * (h + 0.14), u = L * k / m, u1 = L * (k + 1) / m; lmBar(G, P(u, v, at(u) - 0.1), P(u, v, at(u) + 1.0), 0.06, post); if (k === m) break;
      if (kind === 'pave') prism(G, f, [[u, at(u) - 0.6], [u1, at(u1) - 0.6], [u1, at(u1) + 0.14], [u, at(u) + 0.14]], v - 0.14, v + 0.14, sh(GRANITE, 1.05));
      for (const [e, q] of [[1.0, 0.075], [0.55, 0.04]]) lmBar(G, P(u, v, at(u) + e), P(u1, v, at(u1) + e), q, post);
    }
  }, false);
}

// a bench of one dark beam on two legs, with a back where OSM gives it one; its place and the way it runs
const ROW = [0.82, 0.573];   // along the rampart before the artillery arsenal
const BENCHES = [[-2716.2, -120.4], [-2712.2, -117.6], [-2707.8, -114.6], [-2697.5, -107.2], [-2693.7, -104.5], [-2689.5, -101.7], [-2685.3, -98.8], [-2680.1, -98.1, 1, 0.1], [-2673.9, -97.5, 1, 0.1], [-2702.4, -121.5], [-2706.6, -124.3], [-2710.6, -127.1], [-2690.8, -113.5], [-2687, -110.9], [-2682.8, -107.8],
  [-2727.3, -106.6], [-2723.2, -103.7], [-2719.1, -100.8], [-2707.7, -92.7], [-2703.5, -89.8], [-2699.4, -86.9], [-2746.8, -151], [-2748.8, -144.3], [-2618.2, -76.8, 0.49, -0.87],
  [-2779.7, -163, 0.5, -0.87, 1], [-2778.9, -164.5, 0.5, -0.87, 1], [-2692.7, -155.9, 0.87, 0.49, 1], [-2694.1, -152.5, 0.87, 0.49, 1], [-2788.7, -246.4, 0.87, 0.49, 1], [-2836.4, -340.3, 0.87, 0.49, 1], [-2765.4, -343, 0.5, -0.87, 1], [-2890.6, -370.9, 0.87, 0.49, 1], [-2673.3, -433.2, 0.5, -0.87, 1], [-2811.1, -488.7, 0.87, 0.49, 1]];
function bench(G, [x, z, dx = ROW[0], dz = ROW[1], back]) {
  const f = [x, z, dx, dz];
  on(f, P => {
    for (const u of [-0.72, 0.72]) lmBoxL(G, f, u - 0.06, u + 0.06, -0.19, 0.19, 0, 0.4, IRON, false);
    lmBoxL(G, f, -1, 1, -0.22, 0.22, 0.4, 0.5, TIMBER); if (!back) return;
    for (const u of [-0.72, 0.72]) lmBar(G, P(u, -0.2, 0.42), P(u, -0.3, 0.95), 0.06, IRON); for (const y of [0.66, 0.85]) lmBoxL(G, f, -1, 1, -0.29, -0.25, y - 0.06, y + 0.06, TIMBER);
  }, true);
}
const BINS = [[-2713.5, -129], [-2693.2, -115.2], [-2683.1, -97.3], [-2712.3, -95.4], [-2692.1, -63.3], [-2707, -181.2], [-2750.2, -144.9], [-2781.2, -160.7], [-2771.1, -168.3], [-2670.4, -58.7], [-2592.3, -128], [-2611.6, -93.1], [-2714.6, -150], [-2699.2, -146.6], [-2693, -157.7], [-2654, -139.1], [-2843, -144.6]];
function bin(G, x, z) {   // a drum under a little roof on two straps
  on([x, z, ROW[0], ROW[1]], P => { lmLathe(G, x, z, 0.08, [[0.2, 0], [0.2, 0.68], [0.17, 0.7], [0.02, 0.6]], 12, IRON); for (const s of [-0.19, 0.19]) lmBar(G, P(s, 0, 0), P(s, 0, 1.02), 0.035, IRON); lmBoxL(G, [x, z, ROW[0], ROW[1]], -0.27, 0.27, -0.2, 0.2, 1.02, 1.06, IRON); }, true);
}
// the boards: a slanted desk of iron with the history of the place, its reader looking along (dx, dz)
const BOARDS = [[-2744.6, -155.2, 0.87, 0.49], [-2729.3, -107, 0.82, 0.573], [-2834.3, -373, -0.49, 0.87], [-2480, -470.4, 0.6, -0.8], [-2732.1, -123.7, -0.57, 0.82], [-2566.8, -154.7, 0, -1]];
function board(G, [x, z, dx, dz]) {
  const f = [x, z, dx, dz], PAPER = hb('#c9c2b0'), INK = hb('#5a564e');
  on(f, P => {
    for (const v of [-0.34, 0.34]) lmBar(G, P(0.05, v, 0), P(0.05, v, 0.92), 0.06, IRON);
    const at = (s, v, e = 0) => P(-0.24 + 0.5 * s, v, 0.86 + 0.34 * s + e), q = (s0, s1, v0, v1, c, e) => polyA(G, [at(s0, v0, e), at(s1, v0, e), at(s1, v1, e), at(s0, v1, e)], c, -dx * 0.56, 0.83, -dz * 0.56);
    lmBar(G, at(0, -0.47), at(0, 0.47), 0.05, IRON); lmBar(G, at(1, -0.47), at(1, 0.47), 0.05, IRON); q(0, 1, -0.47, 0.47, IRON, 0); q(0.05, 0.95, -0.44, 0.44, PAPER, 0.012); q(0.5, 0.9, -0.4, -0.02, hb('#7d8a86'), 0.018); for (let k = 0; k < 6; k++) q(0.84 - k * 0.12, 0.88 - k * 0.12, 0.04, 0.4 - 0.08 * (k & 1), INK, 0.018);
    polyA(G, [at(0, -0.47, -0.03), at(1, -0.47, -0.03), at(1, 0.47, -0.03), at(0, 0.47, -0.03)], IRON, dx * 0.56, -0.83, dz * 0.56);
  }, true);
}

/* Flags on white poles: a cloth hanging a little open in a light wind, in folds. bands: [its share of the height, colour]
   from the top; stars: the ring of the European flag */
function flag(G, x, z, h, w, t, dir, bands, stars) {
  const f = [x, z, Math.cos(dir), Math.sin(dir)];
  on(f, P => {
    lmLathe(G, x, z, 0, [[0.06, 0], [0.045, h], [0.07, h + 0.02], [0.05, h + 0.12], [0, h + 0.14]], 8, hb('#d8d8d4')); lmLathe(G, x, z, 0, [[0.16, 0], [0.16, 0.06], [0.06, 0.08]], 10, STEEL);
    const n = 7, at = (k, e) => { const s = k / n; return P(0.05 + w * s * 0.94, Math.sin(s * 5.2 + x) * 0.11 * s, h - 0.12 - e * t - s * 0.22 * w); }; let e0 = 0;
    for (const [share, c] of bands) { for (let k = 0; k < n; k++) { const q = [at(k, e0), at(k + 1, e0), at(k + 1, e0 + share), at(k, e0 + share)], m = Math.cos(k / n * 5.2 + x) * 0.5, nu = -m, L = Math.hypot(1, m); for (const s of [1, -1]) polyA(G, q, sh(c, 0.92 + 0.1 * Math.cos(k * 1.7)), s * (nu * f[2] - f[3]) / L, 0, s * (nu * f[3] + f[2]) / L); } e0 += share; }
    if (stars) for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * Math.PI, s = 0.5 + Math.cos(a) * 0.3 * t / w, e = 0.5 + Math.sin(a) * 0.3, p = at(s * n, e); for (const o of [-0.025, 0.025]) lmBoxL(G, [p[0] - f[3] * o, p[2] + f[2] * o, f[2], f[3]], -0.035, 0.035, -0.006, 0.006, p[1] - 0.035, p[1] + 0.035, hb('#d9b52c')); }
  });
}
// what is left of the Jesuit church on its mound by the Michael gate: two pieces of its white cornice
function churchStones(G) {
  const W = hb('#bdb9ad');
  for (const [x, z, k] of [[-2575.8, -169.8, 1], [-2563.5, -172, 0.75]]) { const f = [x, z, 0.8713, 0.4907]; on(f, () => { for (const [a, b, y0, y1] of [[1.25, 0.8, -0.4, 0.95], [1.4, 0.95, 0.95, 1.1], [1.6, 1.15, 1.1, 1.24], [1.75, 1.3, 1.24, 1.5]]) lmBoxL(G, f, -a * k, a * k, -b * k, b * k, y0 * k, y1 * k, sh(W, 0.95 + 0.1 * hash(y1 * 7 + x))); }); }
}
function flags(G) {
  const RED = hb('#6e1f2b'), BLUE = hb('#24417f'), W = hb('#e9e8e2');
  for (let k = 0; k < 5; k++) flag(G, -2682 + 2.5 * k, -92 + 1.5 * k, 9, 1.05, 2.1, -0.35, [[0.3, W], [0.7, BLUE]]);   // the banners of the art centre
  flag(G, -2772.3, -130.4, 9, 2, 1, -0.35, [[0.4, RED], [0.2, W], [0.4, RED]]); flag(G, -2769.4, -128.7, 9, 1.7, 1.1, -0.35, [[1, BLUE]], true); flag(G, -2767.4, -127.2, 9, 1.8, 1.1, -0.35, [[0.5, W], [0.5, BLUE]]);
}

// before the artillery arsenal: white balls along the edges of the paving, shrubs in pots between them, the umbrellas of the café
const POTS = [[-2684.2, -128.4], [-2680.1, -126.3], [-2675.2, -123.6], [-2670.4, -120.5], [-2665.7, -117.7], [-2661.1, -115.1], [-2657.2, -112.9]];
function forecourt(K) {
  const G = K.cap, ball = (x, z) => on([x, z, 1, 0], () => lmLathe(G, x, z, 0.1, [[0.11, -0.12], [0.17, -0.04], [0.19, 0.06], [0.15, 0.17], [0.08, 0.23], [0, 0.25]], 10, WHITE));
  for (const [ax, az, bx, bz, n] of [[-2674.2, -145.3, -2682, -131, 9], [-2645.5, -130.2, -2651.5, -118, 8]]) for (let k = 0; k < n; k++) ball(ax + (bx - ax) * k / (n - 1), az + (bz - az) * k / (n - 1));
  for (let i = 0; i < POTS.length; i++) {
    const [x, z] = POTS[i]; on([x, z, 1, 0], () => { lmLathe(G, x, z, 0, [[0.42, 0], [0.56, 0.42], [0.58, 0.5], [0.5, 0.5], [0.48, 0.44], [0, 0.44]], 16, hb('#b3aea4')); }, true); shrub(x, z, 1.15, 0.75, { y: 0.4 });
    if (i) ball((x + POTS[i - 1][0]) / 2, (z + POTS[i - 1][1]) / 2);
  }
  // the clipped hedges between the fieldstones and the paving
  for (const h of [[-2717.6, -130.5, -2700.7, -119], [-2694.2, -114.7, -2681.6, -106]]) hedge(h, 1.5, 0.7);
  const CLOTH = hb('#d8d2c2');
  for (const [x, z] of [[-2632.8, -122.3], [-2634.5, -118.3], [-2636.4, -114.4]]) {
    const f = [x, z, -0.8713, -0.4907];
    on(f, P => {
      lmBar(G, P(0, 0, 0), P(0, 0, 3.1), 0.08, STEEL); lmBoxL(G, f, -0.4, 0.4, -0.4, 0.4, 0, 0.12, GRANITE, false);
      for (const [a, b] of [[[-1.95, -1.95], [1.95, -1.95]], [[1.95, -1.95], [1.95, 1.95]], [[1.95, 1.95], [-1.95, 1.95]], [[-1.95, 1.95], [-1.95, -1.95]]]) {
        const nu = (a[0] + b[0]) / 3.9, nv = (a[1] + b[1]) / 3.9, w = (s, y) => [s * (nu * f[2] - nv * f[3]), y, s * (nu * f[3] + nv * f[2])], T = [P(a[0], a[1], 2.42), P(b[0], b[1], 2.42), P(0, 0, 3.12)], S = [P(a[0], a[1], 2.22), P(b[0], b[1], 2.22), P(b[0], b[1], 2.42), P(a[0], a[1], 2.42)];
        polyA(G, T, CLOTH, ...w(0.34, 0.94)); polyA(G, T, sh(CLOTH, 0.8), ...w(-0.34, -0.94)); polyA(G, S, CLOTH, ...w(1, 0)); polyA(G, S, sh(CLOTH, 0.8), ...w(-1, 0));
      }
      for (const [u, v] of [[-1.1, 0], [1.1, 0]]) {
        const [tx, tz] = lmW(f, u, v); lmLathe(G, tx, tz, 0, [[0.2, 0], [0.03, 0.04], [0.03, 0.7], [0.38, 0.71], [0.38, 0.74], [0, 0.74]], 12, TIMBER);
        for (const s of [-1, 1]) { const c = v + s * 0.68; lmBoxL(G, f, u - 0.21, u + 0.21, c - 0.2, c + 0.2, 0.42, 0.46, TIMBER); lmBoxL(G, f, u - 0.21, u + 0.21, c + s * 0.18 - 0.02, c + s * 0.18 + 0.02, 0.46, 0.88, TIMBER); for (const [p, q] of [[-0.18, -0.17], [0.18, -0.17], [0.18, 0.17], [-0.18, 0.17]]) lmBar(G, P(u + p, c + q, 0), P(u + p, c + q, 0.42), 0.03, IRON); }
      }
    });
  }
}

function fortFurnish(K) {
  museumTram(K); craneTruck(K); fireEngine(K); southYard(K); gallery(K); stairTower(K); gazTruck(K, wheel, prism); cafe(K); yardBeds(K); whiteHorse(K); steelMortar(K);
  for (const s of FLIGHTS) flight(K, s); for (const b of BENCHES) bench(K.cap, b); for (const [x, z] of BINS) bin(K.cap, x, z); for (const b of BOARDS) board(K.cap, b);
  churchStones(K.cap); flags(K.cap); forecourt(K);
  // what stops the body (yard-plan.mjs), in pieces of 2 m, each to its height over the ground under it: the low ones are
  // climbed onto (slabs), the tall ones are not, or one would land inside the tram
  for (const [u0, u1, v0, v1] of BEDS) walkSlab([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => lmW(YARD, u, v)), KERB.h);
  walkSlab(Array.from({ length: 12 }, (_, k) => { const a = k / 6 * Math.PI; return [WELL.f[0] + Math.cos(a) * WELL.r, WELL.f[1] + Math.sin(a) * WELL.r]; }).flat(), WELL.h);
  for (const [ax, az, bx, bz, h, half, kind] of [...fortExhibits(), ...yardWall()]) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2)), at = k => [ax + (bx - ax) * k / n, az + (bz - az) * k / n];
    for (let k = 0; k < n; k++) { const [x0, z0] = at(k), [x1, z1] = at(k + 1); wallSegment(x0, z0, x1, z1, half, Math.max(groundH(x0, z0), groundH(x1, z1)) + h, -Infinity, h < 1.2 || kind === 'brick' ? WALL_TAG : 0); }
  }
}

export { fortFurnish };
