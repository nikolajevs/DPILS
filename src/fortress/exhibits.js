import { HALL } from './hall-material.js';
import { K, quad } from './hall-mesh.js';
import { lmW } from '../landmarks/frame.mjs';

/* ---------- the things in the halls, drawn (what and where: exhibits.mjs) ----------
   Small machines of tubes, rings, turned and lofted shapes, of no make and no model; on the walls photographs one does not
   make out and pictures of nobody's (hall-material.js draws them). Every thing has its own frame: l along it, y up, w
   across it, away from its wall. */
const Z = [[0, 0], [0, 0], [0, 0], [0, 0]], RUBBER = K('#1b1b1c', HALL.paint, 0.85), IRON = K('#33363a', HALL.paint, 0.5), CAST = K('#41504a', HALL.paint, 0.42), CHROME = K('#c9ccd0', HALL.metal, 0.16), ALU = K('#8f9396', HALL.metal, 0.42), LEATHER = K('#2b211b', HALL.paint, 0.55), BRASS = K('#b08a45', HALL.metal, 0.3), GLASSY = K('#0c1013', HALL.paint, 0.06), PLANK = K('#8a6a48', HALL.wood, 0.1), WHITE = K('#e8e6e0', HALL.paint, 0.5), CARD = K('#24272b', HALL.paint, 0.5);
const PAINTS = ['#7d1f1b', '#1f3a52', '#23402f', '#191a1c', '#8a6f35', '#6a7076', '#5c2f22', '#c9c2ae'];

class Thing {
  constructor(R, t) { this.R = R; this.B = R.B; this.seed = t.seed; const { f } = R.plan, q = t.wall; this.o = [t.u, t.v]; this.f = f; this.L = [t.du * q, t.dv * q]; this.W = Math.abs(t.du) > 0.5 ? [0, q] : [q, 0]; }
  P(l, y, w) { const [x, z] = lmW(this.f, this.o[0] + this.L[0] * l + this.W[0] * w, this.o[1] + this.L[1] * l + this.W[1] * w); return [x, this.R.Y + y, z]; }
  N(l, y, w) { const { f, L, W } = this, u = L[0] * l + W[0] * w, v = L[1] * l + W[1] * w; return [f[2] * u - f[3] * v, y, f[3] * u + f[2] * v]; }
  r(i) { const v = Math.sin((this.seed * 13.7 + i * 7.31) * 12.9898) * 43758.5453; return v - Math.floor(v); }
  face(P, n, k, T) { quad(this.B, P.map(p => this.P(...p)), this.N(...n), T || Z, k); }
  box(l0, l1, y0, y1, w0, w1, k, faces = 'lrfbt') {
    const uv = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];
    if (faces.includes('f')) this.face([[l0, y0, w1], [l1, y0, w1], [l1, y1, w1], [l0, y1, w1]], [0, 0, 1], k, uv(l0, l1, y0, y1)); if (faces.includes('b')) this.face([[l0, y0, w0], [l1, y0, w0], [l1, y1, w0], [l0, y1, w0]], [0, 0, -1], k, uv(l0, l1, y0, y1));
    if (faces.includes('l')) this.face([[l0, y0, w0], [l0, y0, w1], [l0, y1, w1], [l0, y1, w0]], [-1, 0, 0], k, uv(w0, w1, y0, y1)); if (faces.includes('r')) this.face([[l1, y0, w0], [l1, y0, w1], [l1, y1, w1], [l1, y1, w0]], [1, 0, 0], k, uv(w0, w1, y0, y1));
    if (faces.includes('t')) this.face([[l0, y1, w0], [l1, y1, w0], [l1, y1, w1], [l0, y1, w1]], [0, 1, 0], k, uv(l0, l1, w0, w1)); if (faces.includes('u')) this.face([[l0, y0, w0], [l1, y0, w0], [l1, y0, w1], [l0, y0, w1]], [0, -1, 0], k, uv(l0, l1, w0, w1));
  }
  // a surface through rows of points, smooth: G[i][j] = [l, y, w]; out: a point its faces look away from, for each row
  net(G, k, closed = false, out = null) {
    const n = G.length, m = G[0].length, at = (i, j) => G[Math.max(0, Math.min(n - 1, i))][closed ? (j + m) % m : Math.max(0, Math.min(m - 1, j))], NN = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), p = at(i, j), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; const o = out ? out(i) : [0, 0, 0]; let q = Math.hypot(x, y, z); if (q < 1e-9) { x = p[0] - o[0]; y = p[1] - o[1]; z = p[2] - o[2]; q = Math.hypot(x, y, z) || 1; } const s = x * (p[0] - o[0]) + y * (p[1] - o[1]) + z * (p[2] - o[2]) < 0 ? -1 / q : 1 / q; NN.push([x * s, y * s, z * s]);
    }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < (closed ? m : m - 1); j++) { const q = [[i, j], [i, (j + 1) % m], [i + 1, (j + 1) % m], [i + 1, j]]; quad(this.B, q.map(([a, b]) => this.P(...G[a][b])), q.map(([a, b]) => this.N(...NN[a * m + b])), Z, k); }
  }
  tube(p, q, r0, k, n = 5, r1 = r0, cap = false) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d) || 1, t = d.map(v => v / L), a = Math.abs(t[1]) < 0.9 ? [t[2], 0, -t[0]] : [1, 0, 0], la = Math.hypot(...a), e = a.map(v => v / la), g = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
    const c = (o, r, i) => { const f = 2 * Math.PI * i / n; return [0, 1, 2].map(h => o[h] + (e[h] * Math.cos(f) + g[h] * Math.sin(f)) * r); }, N = i => { const f = 2 * Math.PI * i / n; return this.N(...[0, 1, 2].map(h => e[h] * Math.cos(f) + g[h] * Math.sin(f))); };
    for (let i = 0; i < n; i++) quad(this.B, [c(p, r0, i), c(p, r0, i + 1), c(q, r1, i + 1), c(q, r1, i)].map(v => this.P(...v)), [N(i), N(i + 1), N(i + 1), N(i)], Z, k);
    if (cap) for (const [o, r, s] of [[p, r0, -1], [q, r1, 1]]) quad(this.B, Array.from({ length: n }, (_, i) => this.P(...c(o, r, i))), this.N(...t.map(v => v * s)), Array(n).fill([0, 0]), k);
  }
  pipe(P, r, k, n = 5) { for (let i = 0; i + 1 < P.length; i++) this.tube(P[i], P[i + 1], r, k, n); }
  // a tyre: a ring round the axis w, or a part of one (a mudguard: from a to b, flat: its width)
  hoop(c, R, r, k, { n = 18, a = 0, b = 2 * Math.PI, flat = 0, m = 6 } = {}) {
    const G = Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n, C = Math.cos(t), S = Math.sin(t); return flat ? [-1, -0.6, 0, 0.6, 1].map(q => { const e = R + r * (1 - q * q * 0.9); return [c[0] + C * e, c[1] + S * e, c[2] + q * flat]; }) : Array.from({ length: m }, (_, j) => { const f = 2 * Math.PI * j / m, e = R + r * Math.cos(f); return [c[0] + C * e, c[1] + S * e, c[2] + r * Math.sin(f)]; }); });
    this.net(G, k, !flat, i => { const t = a + (b - a) * i / n; return flat ? c : [c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R, c[2]]; });
  }
  // the spokes, the rim and a flat tyre, seen from both sides
  spokes(c, R, thick, k) { const s = K('#000000', HALL.wheel, thick); s.c = k.c; for (const q of [-1, 1]) this.face([[c[0] - R, c[1] - R, c[2] + q * 0.004], [c[0] + R, c[1] - R, c[2] + q * 0.004], [c[0] + R, c[1] + R, c[2] + q * 0.004], [c[0] - R, c[1] + R, c[2] + q * 0.004]], [0, 0, q], s, [[-1, -1], [1, -1], [1, 1], [-1, 1]]); }
  blob(c, [a, b, d], k, n = 8, m = 5) { const G = Array.from({ length: m + 1 }, (_, i) => { const p = Math.PI * i / m; return Array.from({ length: n }, (_, j) => { const t = 2 * Math.PI * j / n; return [c[0] + a * Math.sin(p) * Math.cos(t), c[1] + b * Math.cos(p), c[2] + d * Math.sin(p) * Math.sin(t)]; }); }); this.net(G, k, true, () => c); }
  // turned round the upright axis at (l, w): prof [r, y]
  turned(l, w, prof, k, n = 12) { this.net(prof.map(([r, y]) => Array.from({ length: n }, (_, j) => { const t = 2 * Math.PI * j / n; return [l + r * Math.cos(t), y, w + r * Math.sin(t)]; })), k, true, i => [l, prof[i][1], w]); }
}

const DRAW = {
  moto(t) {
    const c = K(PAINTS[Math.floor(t.r(1) * 6)], HALL.paint, 0.18), R = 0.3, F = 0.7, A = -0.66, y0 = R + 0.05, dark = K('#1a1b1d', HALL.paint, 0.3), old = t.r(2) < 0.5;
    for (const l of [F, A]) { t.hoop([l, y0, 0], R, 0.05, RUBBER); t.spokes([l, y0, 0], R - 0.01, 0.02, ALU); t.tube([l, y0, -0.09], [l, y0, 0.09], 0.045, ALU, 8, 0.045, true); }
    t.hoop([F, y0, 0], R + 0.075, 0.018, c, { a: 0.35, b: 2.6, flat: 0.075, n: 9 }); t.hoop([A, y0, 0], R + 0.08, 0.02, c, { a: 0.15, b: 2.75, flat: 0.085, n: 9 });
    for (const w of [-0.085, 0.085]) { t.tube([F, y0, w], [0.41, 0.93, w], 0.021, old ? c : CHROME, 6); t.tube([A, y0, w], [-0.12, 0.36, w], 0.016, dark); t.tube([A + 0.02, y0 + 0.02, w * 1.25], [-0.44, 0.72, w * 1.2], 0.024, CHROME, 6); t.tube([-0.13, 0.36, w], [-0.42, 0.7, w], 0.014, dark); }
    t.pipe([[0.4, 0.86, 0], [0.27, 0.34, 0], [-0.13, 0.32, 0], [-0.15, 0.72, 0], [0.38, 0.82, 0]], 0.019, dark); t.pipe([[-0.15, 0.7, 0], [-0.62, 0.72, 0]], 0.018, dark);
    // the crankcase, the finned cylinder leaning forward, the gearbox, the exhaust down one side
    t.tube([0.1, 0.37, -0.12], [0.1, 0.37, 0.12], 0.125, ALU, 10, 0.125, true); t.box(-0.17, 0.05, 0.28, 0.45, -0.1, 0.1, ALU, 'lrfbtu'); for (let i = 0; i < 6; i++) { const y = 0.5 + 0.036 * i, l = 0.12 + 0.008 * i, s = i > 4 ? 0.072 : 0.088; t.box(l - s, l + s, y, y + 0.016, -s, s, IRON, 'lrfbtu'); } t.box(0.09, 0.2, 0.48, 0.72, -0.05, 0.05, IRON, 'lrfbt');
    t.pipe([[0.22, 0.62, 0.05], [0.33, 0.52, 0.09], [0.24, 0.27, 0.14], [-0.2, 0.25, 0.15]], 0.02, CHROME, 6); t.tube([-0.2, 0.25, 0.15], [-0.82, 0.31, 0.16], 0.04, CHROME, 8, 0.028, true);
    // the tank, the saddle, a second one or a rack, the headlight, the bars
    t.blob([0.14, 0.82, 0], [0.27, 0.115, 0.135], c, 10, 6); t.box(0.02, 0.24, 0.775, 0.83, -0.139, 0.139, CHROME, 'fb'); t.blob([-0.26, 0.79, 0], [0.2, 0.055, 0.125], LEATHER, 10, 5); if (old) { t.blob([-0.6, 0.86, 0], [0.15, 0.045, 0.11], LEATHER, 8, 4); t.box(-0.7, -0.5, 0.76, 0.83, -0.05, 0.05, dark); } else for (const w of [-0.08, 0, 0.08]) t.tube([-0.42, 0.79, w], [-0.82, 0.78, w], 0.009, CHROME, 4);
    t.blob([0.56, 0.86, 0], [0.09, 0.095, 0.095], c, 8, 5); t.tube([0.6, 0.86, 0], [0.655, 0.86, 0], 0.092, CHROME, 10, 0.088); t.face([[0.652, 0.79, -0.07], [0.652, 0.79, 0.07], [0.652, 0.93, 0.07], [0.652, 0.93, -0.07]], [1, 0, 0], K('#b9c2c4', HALL.paint, 0.08));
    t.pipe([[0.24, 1.0, -0.36], [0.4, 1.02, -0.14], [0.41, 0.97, 0], [0.4, 1.02, 0.14], [0.24, 1.0, 0.36]], 0.012, CHROME); for (const w of [-1, 1]) t.tube([0.3, 1.008, w * 0.26], [0.22, 0.998, w * 0.39], 0.018, RUBBER, 6, 0.018, true); t.tube([-0.05, 0.3, -0.12], [-0.12, 0, -0.3], 0.012, dark);
  },
  bike(t) {
    const c = K(PAINTS[Math.floor(t.r(1) * PAINTS.length)], HALL.paint, 0.22), R = 0.33, F = 0.52, A = -0.5, y = 0.345, s = t.r(3) < 0.4;   // s: a frame with a low bar
    for (const l of [F, A]) { t.spokes([l, y, 0], R, 0, ALU); t.hoop([l, y, 0], R - 0.004, 0.017, RUBBER, { n: 22, m: 4 }); }
    const H = [0.36, 0.86, 0], B = [-0.06, 0.29, 0], S = [-0.2, 0.78, 0]; t.tube(H, B, 0.015, c); t.tube(B, S, 0.015, c); t.tube([S[0] + (s ? 0.05 : 0), s ? 0.6 : 0.76, 0], [0.35, s ? 0.8 : 0.84, 0], 0.014, c);
    for (const w of [-0.05, 0.05]) { t.tube([A, y, w], [B[0], B[1], w * 0.5], 0.008, c, 4); t.tube([A, y, w], [S[0], 0.72, w * 0.4], 0.008, c, 4); t.tube([F, y, w], [0.375, 0.76, w * 0.7], 0.01, c, 4); } t.tube([0.375, 0.76, 0], [0.34, 0.97, 0], 0.016, c);
    t.pipe([[0.16, 0.95, -0.28], [0.33, 0.99, -0.16], [0.35, 0.97, 0], [0.33, 0.99, 0.16], [0.16, 0.95, 0.28]], 0.011, CHROME); for (const w of [-1, 1]) t.tube([0.24, 0.965, w * 0.225], [0.14, 0.945, w * 0.29], 0.016, RUBBER, 5, 0.016, true);
    t.tube(S, [-0.22, 0.9, 0], 0.012, CHROME); t.blob([-0.24, 0.93, 0], [0.14, 0.035, 0.09], LEATHER, 8, 4); t.tube([B[0], B[1], -0.06], [B[0], B[1], 0.07], 0.02, CHROME, 6); t.tube([B[0], B[1], 0.05], [B[0], B[1], 0.06], 0.09, CHROME, 12, 0.09, true); t.tube([B[0], B[1], 0.07], [B[0] + 0.05, B[1] - 0.16, 0.08], 0.01, CHROME, 4); t.box(B[0] + 0.01, B[0] + 0.1, B[1] - 0.18, B[1] - 0.15, 0.07, 0.17, RUBBER);
    for (const l of [F, A]) t.hoop([l, y, 0], R + 0.025, 0.006, c, { a: l > 0 ? 0.5 : 0.2, b: l > 0 ? 2.3 : 2.7, flat: 0.028, n: 9 }); if (t.r(5) < 0.5) { t.blob([0.45, 0.83, 0], [0.05, 0.05, 0.05], CHROME, 7, 4); for (const w of [-0.06, 0.06]) t.tube([-0.3, 0.72, w], [-0.72, 0.72, w], 0.006, CHROME, 4); }
  },
  // a stationary engine on two timbers: the bed, one cylinder lying, the hopper over it, two flywheels
  engine(t) {
    const c = K(['#3f4f43', '#5a4c3a', '#4a2f2a', '#39424d'][Math.floor(t.r(1) * 4)], HALL.paint, 0.4), y = 0.24; for (const w of [-0.24, 0.24]) t.box(-0.62, 0.62, 0, 0.17, w - 0.09, w + 0.09, PLANK); t.box(-0.5, 0.5, 0.17, y, -0.26, 0.26, IRON);
    if (t.r(2) < 0.6) {
      t.box(-0.42, 0.2, y, 0.52, -0.17, 0.17, c); t.tube([-0.1, 0.6, 0], [0.46, 0.6, 0], 0.16, c, 12, 0.15, true); t.box(0.0, 0.36, 0.66, 1.02, -0.15, 0.15, c); t.box(0.03, 0.33, 0.985, 1.021, -0.12, 0.12, K('#1c211f', HALL.paint, 0.6), 't'); t.tube([0.46, 0.6, 0], [0.52, 0.6, 0], 0.12, IRON, 10, 0.12, true);
      t.tube([-0.3, 0.62, -0.42], [-0.3, 0.62, 0.42], 0.035, ALU, 8); for (const w of [-0.34, 0.34]) { t.hoop([-0.3, 0.62, w], 0.4, 0.045, c, { n: 20 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t.r(4); t.tube([-0.3 + 0.05 * Math.cos(a), 0.62 + 0.05 * Math.sin(a), w], [-0.3 + 0.38 * Math.cos(a), 0.62 + 0.38 * Math.sin(a), w], 0.026, c, 5, 0.018); } t.tube([-0.3, 0.62, w - 0.07], [-0.3, 0.62, w + 0.07], 0.075, c, 9, 0.075, true); }
      t.pipe([[0.4, 0.74, 0.08], [0.4, 1.1, 0.08]], 0.03, IRON, 7); t.tube([0.4, 1.1, 0.08], [0.4, 1.24, 0.08], 0.06, IRON, 9, 0.05, true); t.turned(-0.05, 0.1, [[0.045, 0.74], [0.05, 0.8], [0.02, 0.84], [0.001, 0.85]], BRASS, 8); t.tube([0.1, 0.44, 0.2], [0.42, 0.44, 0.2], 0.012, ALU, 5); t.blob([0.2, 0.47, 0.21], [0.05, 0.06, 0.05], BRASS);
    } else {   // an upright one, of four cylinders
      t.box(-0.42, 0.36, y, 0.58, -0.17, 0.17, CAST); t.box(-0.38, 0.32, 0.58, 0.9, -0.12, 0.12, c); t.box(-0.4, 0.34, 0.9, 0.99, -0.14, 0.14, ALU); for (let i = 0; i < 4; i++) { const l = -0.3 + 0.18 * i; t.tube([l, 0.99, 0.02], [l, 1.07, 0.02], 0.016, WHITE, 6, 0.01, true); t.tube([l, 0.78, 0.12], [l, 0.72, 0.24], 0.03, IRON, 6); } t.tube([-0.38, 0.71, 0.25], [0.34, 0.71, 0.25], 0.04, IRON, 7, 0.04, true); t.pipe([[0.34, 0.71, 0.25], [0.44, 0.6, 0.25], [0.44, 0.36, 0.25]], 0.032, IRON, 7);
      t.tube([0.36, 0.55, 0], [0.42, 0.55, 0], 0.24, IRON, 16, 0.24, true); t.tube([-0.42, 0.45, 0], [-0.47, 0.45, 0], 0.11, ALU, 12, 0.11, true); t.tube([-0.42, 0.78, 0], [-0.47, 0.78, 0], 0.08, ALU, 10, 0.08, true); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5; t.tube([-0.49, 0.78, 0], [-0.49, 0.78 + 0.2 * Math.sin(a), 0.2 * Math.cos(a)], 0.02, c, 4, 0.045); } t.blob([-0.1, 0.72, -0.2], [0.09, 0.11, 0.08], BRASS); t.box(0.08, 0.26, 0.62, 0.78, -0.24, -0.12, IRON);
    }
  },
  // a drill on a pillar: the foot, the column, the head with its wheel, the table
  press(t) {
    const c = K(['#3d5148', '#4c5560', '#5b5340'][Math.floor(t.r(1) * 3)], HALL.paint, 0.38); t.box(-0.32, 0.42, 0, 0.09, -0.26, 0.26, c); t.tube([-0.18, 0.09, 0], [-0.18, 1.52, 0], 0.06, ALU, 10); t.tube([-0.18, 0.09, 0], [-0.18, 0.2, 0], 0.11, c, 10, 0.08);
    t.box(-0.3, 0.3, 1.22, 1.44, -0.13, 0.13, c); t.tube([0.2, 1.22, 0], [0.2, 0.98, 0], 0.05, ALU, 9, 0.03, true); t.tube([0.2, 0.98, 0], [0.2, 0.86, 0], 0.01, IRON, 5); t.box(-0.02, 0.4, 0.68, 0.74, -0.2, 0.2, c, 'lrfbtu'); t.box(-0.2, 0.05, 0.6, 0.72, -0.07, 0.07, c); t.tube([-0.2, 1.44, 0], [-0.2, 1.7, 0], 0.13, c, 12, 0.13, true); t.tube([0.2, 1.44, 0], [0.2, 1.62, 0], 0.14, c, 12, 0.08, true);
    t.tube([0.12, 1.3, 0.13], [0.12, 1.3, 0.2], 0.03, ALU, 7); for (let i = 0; i < 3; i++) { const a = i * 2.094 + t.r(2) * 2; const p = [0.12 + 0.22 * Math.cos(a), 1.3 + 0.22 * Math.sin(a), 0.2]; t.tube([0.12, 1.3, 0.2], p, 0.009, CHROME, 4); t.blob(p, [0.024, 0.024, 0.024], RUBBER, 6, 4); }
  },
  /* a saloon of the thirties: the body a net of sections from the radiator to the boot, wings over the wheels */
  car(t) {
    const c = K(['#d8d2c0', '#3a1414', '#1d2f27', '#15181c'][Math.floor(t.r(1) * 4)], HALL.paint, 0.14), dark = K('#17181a', HALL.paint, 0.4), R = 0.33, F = 1.36, A = -1.3;
    const ring = ([l, w, yb, y1, y2, wt, tum]) => { const P = []; for (const [q, y, k] of [[1, yb, 1], [1.02, yb + (y1 - yb) * 0.45, 1], [1, y1, 1], [1 - tum * 0.5, y1 + (y2 - y1) * 0.45, 1], [1 - tum, y1 + (y2 - y1) * 0.8, 1], [wt, y2, 1], [0, y2 + 0.02, 1]]) P.push([l, y, q * w * k]); return [...P, ...P.slice(0, 6).reverse().map(p => [p[0], p[1], -p[2]])]; };
    const hood = [[1.72, 0.22, 0.42, 0.72, 0.98, 0.5, 0.12], [1.66, 0.27, 0.4, 0.74, 1.03, 0.5, 0.12], [1.2, 0.36, 0.38, 0.78, 1.07, 0.5, 0.14], [0.72, 0.47, 0.36, 0.84, 1.11, 0.5, 0.14]], cabin = [[0.72, 0.5, 0.33, 0.95, 1.12, 0.6, 0.1], [0.62, 0.62, 0.32, 1.02, 1.17, 0.62, 0.1], [0.42, 0.66, 0.32, 1.05, 1.5, 0.6, 0.2], [0.2, 0.67, 0.32, 1.06, 1.6, 0.58, 0.2], [-0.5, 0.68, 0.32, 1.06, 1.64, 0.58, 0.2], [-1.0, 0.66, 0.33, 1.04, 1.58, 0.56, 0.22], [-1.38, 0.6, 0.35, 0.98, 1.38, 0.55, 0.24], [-1.72, 0.52, 0.38, 0.8, 1.06, 0.5, 0.24], [-1.95, 0.42, 0.42, 0.56, 0.7, 0.5, 0.2]];
    for (const G of [hood, cabin]) t.net(G.map(ring), c, false, i => [G[i][0], 0.75, 0]); t.face(ring(hood[0]).map(p => p), [1, 0, 0], dark, Array(13).fill([0, 0])); for (let i = -3; i <= 3; i++) t.box(1.722, 1.732, 0.46, 0.96 - 0.02 * Math.abs(i), i * 0.055 - 0.008, i * 0.055 + 0.008, CHROME, 'rfb'); 
    // the glass: a pair of windows a side, the windscreen, one behind
    for (const q of [-1, 1]) for (const [a, b] of [[0.3, -0.32], [-0.4, -1.02]]) { const W = l => (l > -0.6 ? 0.675 : 0.66) * 0.905 + 0.006, P = [[a, 1.12, q * W(a) * 1.055], [b, 1.12, q * W(b) * 1.055], [b + 0.04, 1.46, q * W(b) * 0.95], [a - 0.13, 1.46, q * W(a) * 0.95]]; t.face(P, [0, 0.2, q], GLASSY); }
    t.face([[0.6, 1.19, -0.48], [0.6, 1.19, 0.48], [0.43, 1.47, 0.44], [0.43, 1.47, -0.44]], [0.85, 0.5, 0], GLASSY); t.box(0.52, 0.535, 1.19, 1.47, -0.012, 0.012, c, 'rfbt'); t.face([[-1.42, 1.34, -0.24], [-1.42, 1.34, 0.24], [-1.25, 1.48, 0.2], [-1.25, 1.48, -0.2]], [-0.7, 0.7, 0], GLASSY);
    for (const q of [-1, 1]) {
      for (const l of [F, A]) { t.hoop([l, R + 0.02, q * 0.66], R - 0.055, 0.07, RUBBER, { n: 16 }); t.tube([l, R + 0.02, q * 0.6], [l, R + 0.02, q * 0.7], 0.22, c, 14, 0.2, true); t.tube([l, R + 0.02, q * 0.7], [l, R + 0.02, q * 0.725], 0.09, CHROME, 10, 0.05, true); }
      // the wings, front and back, the running board between them
      const wing = (pts, w0, w1) => t.net(pts.map(([l, y, k]) => [0, 0.25, 0.5, 0.75, 1].map(s => [l, y - 0.13 * k * (2 * s - 1) ** 2 - 0.03 * k * s, q * (w0 + (w1 - w0) * s)])), c, false, i => [pts[i][0], pts[i][1] - 0.5, q * 0.7]);
      wing([[1.94, 0.36, 0.6], [1.9, 0.56, 0.8], [1.74, 0.76, 1], [1.5, 0.86, 1], [1.24, 0.84, 1], [0.98, 0.68, 1], [0.78, 0.48, 0.8], [0.6, 0.35, 0.4]], 0.34, 0.86); wing([[-0.72, 0.36, 0.4], [-0.84, 0.56, 0.8], [-1.02, 0.76, 1], [-1.3, 0.84, 1], [-1.58, 0.76, 1], [-1.8, 0.56, 0.9], [-1.92, 0.36, 0.6]], 0.5, 0.87); t.box(-0.74, 0.62, 0.3, 0.35, Math.min(q * 0.6, q * 0.85), Math.max(q * 0.6, q * 0.85), dark, 'lrfbtu');
      t.blob([1.68, 0.86, q * 0.42], [0.15, 0.105, 0.105], CHROME, 9, 6); t.tube([1.76, 0.86, q * 0.42], [1.8, 0.86, q * 0.42], 0.1, K('#d9dedd', HALL.paint, 0.07), 12, 0.09, true); t.tube([1.66, 0.6, q * 0.42], [1.67, 0.78, q * 0.42], 0.02, CHROME);
      t.box(-0.42, -0.3, 1.0, 1.02, Math.min(q * 0.69, q * 0.71), Math.max(q * 0.69, q * 0.71), CHROME);
    }
    for (const [l, y] of [[2.03, 0.42], [-2.02, 0.42]]) { t.tube([l, y, -0.74], [l, y, 0.74], 0.035, CHROME, 7, 0.035, true); for (const q of [-1, 1]) t.tube([l, y, q * 0.3], [l * 0.88, y, q * 0.3], 0.015, IRON, 4); }
    t.box(-1.7, 1.6, 0.24, 0.34, -0.45, 0.45, dark, 'lrfb'); t.box(1.955, 1.965, 0.44, 0.55, -0.2, 0.2, WHITE, 'rlt');
  },
  // a showcase: a steel frame, glass, helmets or radios on three shelves
  case(t) {
    for (const l of [-0.6, 0.6]) for (const w of [-0.28, 0.28]) t.box(l - 0.015, l + 0.015, 0, 1.95, w - 0.015, w + 0.015, CARD, 'lrfb'); for (const y of [0.0, 0.32, 0.86, 1.38, 1.93]) t.box(-0.61, 0.61, y, y + (y ? 0.02 : 0.32), -0.29, 0.29, y && y < 1.9 ? WHITE : CARD, 'lrfbtu');
    for (const [i, y] of [0.34, 0.88, 1.4].entries()) for (const l of [-0.38, 0, 0.38]) {
      const k = K(['#c9c4b6', '#8c1f1c', '#1d4e7a', '#d08a1e', '#20262c', '#3f6b45'][Math.floor(t.r(i * 3 + l * 5 + 7) * 6)], HALL.paint, 0.12);
      if (t.seed % 2) { t.blob([l, y + 0.13, 0], [0.13, 0.12, 0.115], k, 10, 6); t.box(l - 0.12, l + 0.12, y + 0.0, y + 0.05, -0.1, 0.1, K('#17181a', HALL.paint, 0.5)); t.box(l - 0.08, l + 0.08, y + 0.09, y + 0.16, 0.06, 0.122, GLASSY, 'f'); }
      else { t.box(l - 0.15, l + 0.15, y, y + 0.22, -0.09, 0.09, i === 1 ? K('#5b3a22', HALL.wood, t.r(i + l)) : k); t.box(l - 0.13, l + 0.02, y + 0.05, y + 0.19, 0.09, 0.094, K('#b9a77c', HALL.paint, 0.7), 'f'); t.tube([l + 0.08, y + 0.12, 0.09], [l + 0.08, y + 0.12, 0.115], 0.035, CHROME, 9, 0.03, true); }
    }
    const { panes } = t.R; for (const [a, b] of [[[-0.6, 0.29], [0.6, 0.29]], [[-0.61, -0.28], [-0.61, 0.28]], [[0.61, 0.28], [0.61, -0.28]]]) {   // glass of the windows, without sashes
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = t.N(-(b[1] - a[1]) / L, 0, (b[0] - a[0]) / L), v = [[a, 0.32, -1, -1], [b, 0.32, 1, -1], [b, 1.93, 1, 1], [a, 1.93, -1, 1]].map(([p, y, i, j]) => { const q = t.P(p[0], y, p[1]); return panes.vert(q[0], q[1], q[2], n[0], n[1], n[2], [40, 42, 45], i * L / 2, j * 0.8, 1, 0, 2); }); panes.tri(v[0], v[1], v[2]); panes.tri(v[0], v[2], v[3]);
    }
  },
  plinth(t) {
    t.box(-0.2, 0.2, 0, 1.08, -0.2, 0.2, WHITE); const k = K(['#38566a', '#8c5a34', '#d8d0be', '#2a2f2c', '#6d7f58', '#94402c'][t.seed % 6], HALL.paint, 0.16 + 0.4 * t.r(2)), s = 0.8 + 0.35 * t.r(3), P = [[[0.05, 0], [0.12, 0.05], [0.16, 0.16], [0.13, 0.28], [0.05, 0.36], [0.06, 0.42], [0.045, 0.42]], [[0.06, 0], [0.07, 0.02], [0.03, 0.06], [0.05, 0.12], [0.19, 0.2], [0.2, 0.23], [0.18, 0.225]], [[0.09, 0], [0.13, 0.1], [0.1, 0.22], [0.14, 0.34], [0.08, 0.46], [0.02, 0.5], [0.001, 0.5]]][t.seed % 3];
    t.turned(0, 0, P.map(([r, y]) => [r * s, 1.08 + y * s]), k, 14);
  },
  bench(t) { t.box(-0.85, 0.85, 0.4, 0.46, -0.24, 0.24, K('#b08a5c', HALL.wood, 0.02), 'lrfbtu'); for (const l of [-0.62, 0.62]) { for (const w of [-0.2, 0.2]) t.box(l - 0.02, l + 0.02, 0, 0.4, w - 0.02, w + 0.02, CARD, 'lrfb'); t.box(l - 0.02, l + 0.02, 0, 0.03, -0.2, 0.2, CARD); } },
  // a forge: the hearth of brick with its pit of ash, the hood over it into the vault, the bellows' pipe
  hearth(t) {
    const br = K('#6d4334', HALL.brick, 1), soot = K('#4a382f', HALL.brick, 1, 0.45), ash = K('#4a423c', HALL.earth, 0, 0.7), Y = 0.85, V = 3.2; t.box(-1.15, 1.15, 0, Y, -0.8, 0.8, br); t.box(-0.7, 0.7, Y, Y + 0.16, -0.75, -0.6, soot); for (const l of [-0.78, 0.66]) t.box(l, l + 0.12, Y, Y + 0.16, -0.75, 0.55, soot); t.face([[-0.66, Y + 0.05, -0.6], [0.66, Y + 0.05, -0.6], [0.66, Y + 0.05, 0.5], [-0.66, Y + 0.05, 0.5]], [0, 1, 0], ash, [[0, 0], [1.3, 0], [1.3, 1.1], [0, 1.1]]); for (let i = 0; i < 34; i++) { const l = (t.r(i) - 0.5) * 1.1, w = (t.r(i + 40) - 0.6) * 0.9, hot = Math.hypot(l, w) < 0.34; t.blob([l, Y + (hot ? 0.1 : 0.07), w], [0.065, 0.045, 0.055], hot && t.r(i + 80) < 0.72 ? K(t.r(i + 7) < 0.5 ? '#ff5a12' : '#ff8a24', HALL.lamp, t.r(i + 90)) : K('#171514', HALL.paint, 0.9, hot ? 0.3 : 0), 5, 3); }
    t.face([[-1.1, 1.75, 0.72], [1.1, 1.75, 0.72], [0.45, V, 0.05], [-0.45, V, 0.05]], [0, 0.42, 0.9], br, [[-1.1, 0], [1.1, 0], [0.45, 1.6], [-0.45, 1.6]]); for (const q of [-1, 1]) t.face([[q * 1.1, 1.75, 0.72], [q * 1.1, 1.75, -0.8], [q * 0.45, V, -0.8], [q * 0.45, V, 0.05]], [q * 0.9, 0.42, 0], br, [[0, 0], [1.5, 0], [1.5, 1.6], [0.7, 1.6]]); t.box(-1.14, 1.14, 1.6, 1.75, 0.6, 0.76, IRON, 'lrfbtu'); for (const q of [-1, 1]) t.box(q * 1.09 - 0.05, q * 1.09 + 0.05, 1.6, 1.75, -0.8, 0.6, IRON, 'lrtu'); t.box(-0.45, 0.45, V, 4.6, -0.8, 0.05, soot, 'lrf');
    t.pipe([[-0.95, 0.4, 0.86], [-0.95, 0.72, 0.86], [-0.5, 0.9, 0.7]], 0.05, IRON, 7);
  },
  anvil(t) {
    t.turned(0, 0, [[0.27, 0], [0.25, 0.1], [0.24, 0.5], [0.001, 0.5]], K('#5a4634', HALL.wood, 0.4), 11); const k = K('#4b4d50', HALL.metal, 0.5); t.box(-0.17, 0.17, 0.5, 0.56, -0.12, 0.12, k); t.box(-0.1, 0.1, 0.56, 0.7, -0.06, 0.06, k); t.box(-0.24, 0.16, 0.7, 0.84, -0.065, 0.065, k, 'lrfbtu'); t.tube([0.16, 0.78, 0], [0.42, 0.81, 0], 0.06, k, 8, 0.008); t.tube([-0.05, 0.86, -0.12], [0.1, 0.86, 0.14], 0.013, K('#6b4d33', HALL.wood, 0.2), 5); t.box(0.06, 0.15, 0.84, 0.89, 0.09, 0.16, IRON, 'lrfbtu');
  },
  work(t) {
    const w = K('#5d4a37', HALL.wood, 0.35); t.box(-1.1, 1.1, 0.8, 0.88, -0.34, 0.34, w, 'lrfbtu'); for (const l of [-0.98, 0.98]) for (const d of [-0.27, 0.27]) t.box(l - 0.05, l + 0.05, 0, 0.8, d - 0.05, d + 0.05, w, 'lrfb'); t.box(-1, 1, 0.2, 0.24, -0.27, 0.27, w, 'lrfbtu');
    t.box(0.62, 0.78, 0.88, 1.03, 0.12, 0.3, IRON, 'lrfbt'); t.box(0.6, 0.8, 1.0, 1.08, 0.3, 0.38, IRON, 'lrfbtu'); t.tube([0.7, 0.96, 0.38], [0.7, 0.96, 0.52], 0.016, ALU, 6); t.tube([0.58, 0.96, 0.52], [0.82, 0.96, 0.52], 0.009, ALU, 4); t.box(-0.8, -0.35, 0.88, 1.04, -0.2, 0.1, K('#4d5b4c', HALL.paint, 0.6)); t.tube([0.05, 0.9, -0.1], [0.35, 0.9, 0.05], 0.014, IRON, 5); t.tube([-0.2, 0.9, 0.15], [0.15, 0.9, 0.2], 0.014, K('#6b4d33', HALL.wood, 0.7), 5); t.turned(0.2, -0.2, [[0.06, 0.88], [0.065, 1.02], [0.05, 1.02]], K('#7c7f80', HALL.metal, 0.55), 9);
  },
  rubble(t) {
    const br = ['#7a4635', '#8a5641', '#6b3c2d', '#8b8074'].map(c => K(c, HALL.plaster)); t.net(Array.from({ length: 6 }, (_, i) => Array.from({ length: 8 }, (_, j) => { const p = i / 5 - 0.5, q = j / 7, e = Math.max(0, 1 - (2 * p) ** 2) * (1 - q) ** 0.8; return [p * 2.3, e * (0.32 + 0.12 * t.r(i * 9 + j)), -0.6 + 1.25 * q]; })), K('#6a5a4d', HALL.earth), false, () => [0, -2, -0.6]);
    for (let i = 0; i < 26; i++) { const p = t.r(i) - 0.5, q = t.r(i + 40), e = Math.max(0, 1 - (2 * p) ** 2) * (1 - q) ** 0.8 * 0.36, l = p * 2.2, w = -0.6 + 1.3 * q, a = 0.06 + 0.07 * t.r(i + 80), b = 0.05 + 0.03 * t.r(i + 90); t.box(l - a, l + a, Math.max(0, e - 0.02), e + 0.07, w - b, w + b, br[i % 4]); }
  },
  beams(t) { for (let i = 0; i < 6; i++) { const w = -0.28 + 0.12 * (i % 4) + 0.03 * t.r(i), y = 0.075 + 0.15 * Math.floor(i / 4), a = -1.6 + 0.3 * t.r(i + 5), b = 1.6 - 0.4 * t.r(i + 9); t.box(a, b, y - 0.07, y + 0.07, w - 0.055, w + 0.055, K(['#57452f', '#6a5540', '#4a3b2c'][i % 3], HALL.wood, 0.1 * i)); } t.tube([-0.9, 0.0, 0.28], [-0.6, 2.3, -0.3], 0.05, K('#5e4a36', HALL.wood, 0.8), 6); t.tube([0.2, 0.0, 0.3], [0.35, 2.6, -0.31], 0.04, K('#6a5540', HALL.wood, 0.3), 6); },
  barrel(t) { t.turned(0, 0, [[0.27, 0], [0.31, 0.2], [0.325, 0.44], [0.31, 0.68], [0.27, 0.88], [0.25, 0.88], [0.25, 0.84], [0.001, 0.84]], t.seed % 2 ? K('#5a4632', HALL.wood, 0.3) : K('#4d3a30', HALL.paint, 0.75), 14); for (const [y, r] of [[0.14, 0.302], [0.32, 0.325], [0.56, 0.325], [0.74, 0.302]]) t.tube([0, y, 0], [0, y + 0.045, 0], r, IRON, 14); },
  // a cart wheel leaning at the wall
  cart(t) { const c = [0, 0.6, 0], w = K('#5b4836', HALL.wood, 0.4); t.hoop(c, 0.53, 0.045, w, { n: 20, m: 4 }); t.hoop(c, 0.585, 0.008, IRON, { n: 20, flat: 0.035 }); t.tube([0, 0.6, -0.13], [0, 0.6, 0.15], 0.1, w, 10, 0.075, true); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; t.tube([0.08 * Math.cos(a), 0.6 + 0.08 * Math.sin(a), 0], [0.5 * Math.cos(a), 0.6 + 0.5 * Math.sin(a), 0], 0.026, w, 5, 0.02); } }
};

/* Pictures on the walls between the arches: [side, the stretches of the wall that are free from s0 to s1] */
function pictures(R, W, holes, art) {
  const { L } = W.e, cuts = holes.filter(h => h.o.k === 'arch').map(h => [h.s - h.hw - 0.45, h.s + h.hw + 0.45]).sort((a, b) => a[0] - b[0]), free = []; let s = 0.4; for (const [a, b] of cuts) { if (a - s > 1.5) free.push([s, a]); s = Math.max(s, b); } if (L - 0.4 - s > 1.5) free.push([s, L - 0.4]);
  const id = (R.r.a0 * 7.3 + R.st * 31 + (W.side === 'a0' ? 5 : 11)) % 97, rnd = i => { const v = Math.sin((id + i * 17.3) * 12.9898) * 43758.5453; return v - Math.floor(v); }, frame = art ? WHITE : CARD;
  free.forEach(([a, b], i) => {
    const w = b - a, n = art ? (w > 5 && rnd(i) < 0.55 ? 2 : 1) : w > 5 ? 3 : w > 3 ? 2 : 1, step = w / n;
    for (let q = 0; q < n; q++) {
      const z = rnd(i * 7 + q + 1), hw = art ? Math.min(step * 0.36, 0.5 + 0.75 * z) : 0.42 + 0.12 * z, hh = art ? Math.min(0.95, hw * (0.75 + 0.55 * rnd(i * 5 + q + 9))) : hw * 0.7, c = a + step * (q + 0.5), y = art ? 1.55 : 1.62, seed = rnd(i * 11 + q + 23); if (hw < 0.3) continue;
      W.box(c - hw - 0.02, c + hw + 0.02, 0, art ? 0.045 : 0.02, y - hh - 0.02, y + hh + 0.02, frame, 'flrtb'); const d = art ? 0.0465 : 0.0215, { e } = W, P = (s, y) => [e.x1 + e.tx * s + e.nx * d, R.Y + y, e.z1 + e.tz * s + e.nz * d];
      quad(R.B, [P(c - hw, y - hh), P(c + hw, y - hh), P(c + hw, y + hh), P(c - hw, y + hh)], [e.nx, 0, e.nz], [[0, 0], [1, 0], [1, 1], [0, 1]], K('#ffffff', art ? HALL.canvas : HALL.photo, seed)); if (art) W.box(c + hw + 0.14, c + hw + 0.26, 0, 0.006, y - 0.32, y - 0.24, WHITE, 'f');
    }
  });
}
function* exhibits(R, index) { for (const t of R.plan.things) if (t.st === R.st && t.room === index) { DRAW[t.kind](new Thing(R, t)); yield; } }

export { exhibits, pictures };
