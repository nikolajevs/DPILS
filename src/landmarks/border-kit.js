import { rnd } from '../core/util.js';
import { BK } from './border-material.js';
import { K, Pen } from './fuel-mesh.js';
import { SG } from './fuel-signs.js';

/* ---------- what stands at the quarantine posts: the small things, the towers, the tents, the walls ----------
   The numbers of each thing: border-posts.mjs; the vehicles: border-cars.js; who draws what, and when: border.js. A thing
   is drawn by its own pen: s along its axis, v across it, y over the ground, its middle at (0, 0); o: the thing (a, b: half
   its length and depth, h, look, no). o.city: which side of v the city is on, for what is read from there. */
const M = {
  conc: K('#a9a69e', BK.conc), pale: K('#bcb8ad', BK.conc), stripe: K('#a9a69e', BK.stripe, 0.6 / 2.55), arm: K('#8d8f8c', BK.stripe, 0.5 / 2.55), zinc: K('#8f9598', BK.metal, 0.45), dark: K('#2a2e30', BK.paint, 0.5), black: K('#121415', BK.paint, 0.2), olive: K('#59603f', BK.paint, 0.6), drab: K('#474d34', BK.paint, 0.6),
  camo: K('#6a7048', BK.camo, 0.45), canvas: K('#666c4e', BK.cloth), shade: K('#2c2f24', BK.cloth), bag: K('#a5966f', BK.bag), bag2: K('#8e8a68', BK.bag), rubber: K('#1c1d1e', BK.rubber, 1), rust: K('#6b4532', BK.rust), beam: K('#7a5440', BK.rust), glass: K('#1f292e', BK.glass, 0.5), white: K('#d9d7cf', BK.paint, 0.35), cream: K('#d8d2bf', BK.paint, 0.5),
  wood: K('#8f7a5a', BK.wood, 0.16 / 2.55), post: K('#80694a', BK.wood), log: K('#94744c', BK.wood), cut: K('#c39c67', BK.wood), ply: K('#b0915f', BK.wood), lamp: K('#fff2d6', BK.lamp, 1), red: K('#a32a20', BK.paint, 0.5), yellow: K('#d3a31a', BK.paint, 0.55), earth: K('#54432f', BK.earth, 1), mesh: K('#8f9698', BK.mesh, 0.1 / 2.55), sheet: K('#8d9396', BK.rib, 0.4), white2: K('#e3e2dc', BK.cloth), blue: K('#2a55b4', BK.paint, 0.4), hole: K('#0b0c0c', BK.glass, 1),
};
const paint = (c, much = 0.4) => K(c, BK.paint, much);

class BPen extends Pen {
  at(s, v, q = 0) { const p = super.at(s, v, q); return new BPen(this.B, p.x, p.z, p.ux, p.uz, p.vx, p.vz); }
  // turned about its middle by the angle a
  spun(s, v, a) { const [x, , z] = this.p(s, v, 0), c = Math.cos(a), n = Math.sin(a); return new BPen(this.B, x, z, this.ux * c + this.vx * n, this.uz * c + this.vz * n, this.vx * c - this.ux * n, this.vz * c - this.uz * n); }
  // a sign of border-signs.js on the upright plane v, read from the side q; w: its width when it is not that of the picture
  mark(name, s, y0, y1, v, q, { tint = '#ffffff', glow = 0, w = 0 } = {}) { this.sign('b_' + name, s, y0, y1, v, q, { tint, glow, w, kind: BK.sign }); }
  // the same on a flank that leans, v = ±w(y), over any seam of it
  painted(name, s, y0, y1, w, q, { tint = '#ffffff', off = 0.012 } = {}) { const t = SG['b_' + name], W = (y1 - y0) * t.a / 2, [a, b] = this.ux * this.vz - this.uz * this.vx < 0 !== q < 0 ? [t.u1, t.u0] : [t.u0, t.u1], v0 = q * (w(y0) + off), v1 = q * (w(y1) + off); this.face([[s - W, v0, y0], [s + W, v0, y0], [s + W, v1, y1], [s - W, v1, y1]], [0, q, 0], K(tint, BK.sign, 0.35, 0), [[a, t.v0], [b, t.v0], [b, t.v1], [a, t.v1]]); }
  // a round timber: the grain runs along it
  log(a, b, r, k, n = 8, ends = true, r1 = r) { this.face = (P, nn, kk, T, g) => super.face(P, nn, kk, T && T.map(([x, y]) => [y, x]), g); this.rod(a, b, r, k, n, ends, r1); delete this.face; }
  /* A body of the same outline all along: from s0 to s1, prof [[half its width, height], …] from the foot up, over y0 */
  bar(s0, s1, prof, y0, k, { ends = true, top = k, v = 0 } = {}) {
    const N = prof.length; let run = 0;
    for (let i = 1; i < N; i++) { const [a, ya] = prof[i - 1], [b, yb] = prof[i], l = Math.hypot(b - a, yb - ya) || 1e-6; for (const q of [-1, 1]) this.face([[s0, v + q * a, y0 + ya], [s1, v + q * a, y0 + ya], [s1, v + q * b, y0 + yb], [s0, v + q * b, y0 + yb]], [0, q * (yb - ya) / l, (a - b) / l], k, [[s0, run], [s1, run], [s1, run + l], [s0, run + l]]); run += l; }
    const [t, yt] = prof[N - 1]; if (t > 0.002) this.face([[s0, v - t, y0 + yt], [s1, v - t, y0 + yt], [s1, v + t, y0 + yt], [s0, v + t, y0 + yt]], [0, 0, 1], top, [[s0, 0], [s1, 0], [s1, 2 * t], [s0, 2 * t]]);
    if (ends) for (const [s, q] of [[s0, -1], [s1, 1]]) for (let i = 1; i < N; i++) { const [a, ya] = prof[i - 1], [b, yb] = prof[i]; this.face([[s, v - a, y0 + ya], [s, v + a, y0 + ya], [s, v + b, y0 + yb], [s, v - b, y0 + yb]], [q, 0, 0], k, [[-a, ya], [a, ya], [b, yb], [-b, yb]]); }
  }
  /* A body seen from its side: a convex outline [[s, y], …], as wide as w(y) to each side of v = 0; kinds: of each edge from
     its point to the next (null: left open), k: of the two flanks */
  hull(pts, w, k, kinds = null) {
    let A = 0; const n = pts.length; for (let i = 0; i < n; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % n]; A += a * d - c * b; } const g = Math.sign(A);
    for (let i = 0; i < n; i++) { const kk = kinds ? kinds[i] : k; if (!kk) continue; const [a, b] = pts[i], [c, d] = pts[(i + 1) % n], l = Math.hypot(c - a, d - b); if (l < 1e-4) continue; this.face([[a, -w(b), b], [c, -w(d), d], [c, w(d), d], [a, w(b), b]], [g * (d - b) / l, 0, -g * (c - a) / l], kk, [[-w(b), 0], [-w(d), l], [w(d), l], [w(b), 0]]); }
    if (k) for (const q of [-1, 1]) { const ys = pts.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), t = (w(lo) - w(hi)) / (hi - lo || 1), m = Math.hypot(1, t); this.face(pts.map(([s, y]) => [s, q * w(y), y]), [0, q / m, t / m], k, pts); }
  }
  // a flat piece on a flank of such a body: the outline [[s, y], …] lies `off` before it
  flank(pts, w, off, k, sides = [-1, 1]) { for (const q of sides) this.face(pts.map(([s, y]) => [s, q * (w(y) + off), y]), [0, q, 0], k, pts); }
  // a box with its upper edges taken off by r
  crate(s0, s1, v0, v1, y0, y1, r, k, top = k) {
    const ys = y1 - r; this.box(s0, s1, v0, v1, y0, ys, k, 'fblr'); const o = [[s0, v0], [s1, v0], [s1, v1], [s0, v1]], i = [[s0 + r, v0 + r], [s1 - r, v0 + r], [s1 - r, v1 - r], [s0 + r, v1 - r]], nn = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let j = 0; j < 4; j++) { const q = (j + 1) % 4, l = Math.hypot(o[q][0] - o[j][0], o[q][1] - o[j][1]); this.face([[...o[j], ys], [...o[q], ys], [...i[q], y1], [...i[j], y1]], [nn[j][0] * 0.7, nn[j][1] * 0.7, 0.71], k, [[0, ys], [l, ys], [l - r, y1], [r, y1]]); } this.face(i.map(p => [...p, y1]), [0, 0, 1], top, i);
  }
}

// ---- the lamps: a housing and its glass at (s, v, y), the light goes to (ds, dv), down by a third
function flood(q, s, v, y, ds, dv, w = 0.2) {
  const p = (a, d, h) => [s - dv * a + ds * d, v + ds * a + dv * d, y + h], f = (P, n, k) => q.face(P, n, k, P.map((_, i) => [[0, 0], [2 * w, 0], [2 * w, 0.3], [0, 0.3]][i]));
  const F = [p(-w, 0.09, -0.14), p(w, 0.09, -0.14), p(w, 0.17, 0.13), p(-w, 0.17, 0.13)], R = [p(-w * 0.8, -0.09, -0.07), p(w * 0.8, -0.09, -0.07), p(w * 0.8, -0.07, 0.11), p(-w * 0.8, -0.07, 0.11)];
  f(F, [ds, dv, -0.3], M.lamp); f(R, [-ds, -dv, 0], M.dark); f([F[3], F[2], R[2], R[3]], [0, 0, 1], M.dark); f([F[0], F[1], R[1], R[0]], [0, 0, -1], M.dark); f([F[1], F[2], R[2], R[1]], [-dv, ds, 0], M.dark); f([F[0], F[3], R[3], R[0]], [dv, -ds, 0], M.dark);
}
const TYRE = [[1, 0], [0.55, 0.83], [0, 1], [-0.55, 0.83], [-1, 0]];   // the normals of its rings, across and out
// a wheel on an axle across the pen: its middle at (s, v, r)
function wheel(q, s, v, r, w, { tyre = M.rubber, rim = M.drab, flat = 0, n = 16 } = {}) {
  const y0 = r - flat, prof = [[w, 0.60], [w, 0.87], [0.72 * w, 1], [-0.72 * w, 1], [-w, 0.87], [-w, 0.60]], P = (i, [d, f]) => { const t = 2 * Math.PI * i / n; return [s + r * f * Math.cos(t), v + d, Math.max(0.01, y0 + r * f * Math.sin(t))]; };
  for (let i = 0; i < n; i++) {
    const t = 2 * Math.PI * (i + 0.5) / n, c = Math.cos(t), z = Math.sin(t);
    prof.slice(1).forEach((b, j) => { const a = prof[j], [nv, nr] = TYRE[j], u0 = i * 2 * Math.PI * r / n, u1 = u0 + 2 * Math.PI * r / n; q.face([P(i, a), P(i + 1, a), P(i + 1, b), P(i, b)], [c * nr, nv, z * nr], tyre, [[u0, a[0]], [u1, a[0]], [u1, b[0] + 0.03], [u0, b[0] + 0.03]]); });
    for (const g of [-1, 1]) { const O = [w * g, 0.60], I = [w * 0.45 * g, 0.50], C = [w * 0.45 * g, 0.16], D = [w * 0.8 * g, 0.13]; for (const [a, b, m] of [[O, I, 0], [I, C, 1], [C, D, 0.3]]) q.face([P(i, a), P(i + 1, a), P(i + 1, b), P(i, b)], [-c * (1 - m), g * Math.max(0.2, m), -z * (1 - m)], rim, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]); }
  }
  for (const g of [-1, 1]) q.face(Array.from({ length: 8 }, (_, i) => { const t = Math.PI * i / 4; return [s + 0.13 * r * Math.cos(t), v + 0.8 * w * g, y0 + 0.13 * r * Math.sin(t)]; }), [0, g, 0], rim, Array.from({ length: 8 }, (_, i) => [i * 0.02, 0]));
}

// ---- concrete
const JERSEY = [[0.3, 0], [0.3, 0.08], [0.18, 0.27], [0.105, 0.82], [0.08, 0.85]];
function jersey(q, a, y, look, no) {
  const l = a - 0.02; q.bar(-l, l, JERSEY, y, look ? M.stripe : K(['#a9a69e', '#9c9a92', '#b4b0a5'][no % 3], BK.conc));
  for (const s of [-0.55, 0.55]) { q.path([[s - 0.07, 0, y + 0.83], [s - 0.07, 0, y + 0.92], [s + 0.07, 0, y + 0.92], [s + 0.07, 0, y + 0.83]], 0.011, M.rust, 4); for (const g of [-1, 1]) q.box(s - 0.13, s + 0.13, g > 0 ? 0.29 : -0.302, g > 0 ? 0.302 : -0.29, y, y + 0.075, M.hole, g > 0 ? 'b' : 'f'); }
}
function twall(q, o) {
  const c = K(['#b1ada2', '#a5a298', '#bbb7ac'][o.no % 3], BK.conc); q.bar(-o.a, o.a, [[0.3, 0], [0.3, 0.14], [0.16, 0.5], [0.11, o.h - 0.06], [0.07, o.h]], 0, c); for (const s of [-0.4, 0.4]) q.path([[s - 0.06, 0, o.h - 0.02], [s - 0.06, 0, o.h + 0.1], [s + 0.06, 0, o.h + 0.1], [s + 0.06, 0, o.h - 0.02]], 0.012, M.rust, 4);
  q.box(-o.a, o.a, -0.302, 0.302, 0.16, 0.2, K('#8a867c', BK.conc), 'fb');
}
// ---- a sack: its middle at (s, v, y: its foot), turned by a little
function sack(q, s, v, y, turn, k, L = 0.31, W = 0.18, H = 0.172) {
  const c = Math.cos(turn), n = Math.sin(turn), R = [[-1, 0.55], [-0.66, 1], [0.66, 1], [1, 0.55]], A = [-0.95, -0.35, 0.25, 0.9, 1.571, 2.24, 2.89, 3.49, 4.09], P = ([t, f], a) => { const x = t * L, d = W * f * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6, h = H * (0.5 + 0.5 * (0.7 + 0.3 * f) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7); return [s + x * c - d * n, v + x * n + d * c, y + h]; }, N = (t, a) => { const x = t * 0.5, d = Math.cos(a), l = Math.hypot(x, 1); return [(x * c - d * n) / l, (x * n + d * c) / l, Math.sin(a) / l]; };
  for (let i = 1; i < 4; i++) for (let j = 1; j < A.length; j++) { const a = R[i - 1], b = R[i], g = i === 1 ? -1 : 0, e = i === 3 ? 1 : 0; q.face([P(a, A[j - 1]), P(b, A[j - 1]), P(b, A[j]), P(a, A[j])], [N(g, A[j - 1]), N(e, A[j - 1]), N(e, A[j]), N(g, A[j])], k, [[a[0] * L + s, j * 0.09], [b[0] * L + s, j * 0.09], [b[0] * L + s, j * 0.09 + 0.09], [a[0] * L + s, j * 0.09 + 0.09]]); }
  for (const e of [-1, 1]) q.face(A.map(a => P([e, 0.55], a)), [e * c, e * n, 0], k, A.map((a, j) => [j * 0.05, e]));
}
// a wall of them, 2 a long, two deep, h high, from the level y on
function bagWall(q, a, h, no, y = 0, deep = true) {
  const rows = Math.max(1, Math.round(h / 0.15)); for (let r = 0; r < rows; r++) for (const g of deep ? [-1, 1] : [0]) { const off = r % 2 ? 0.29 : 0, n = Math.floor((2 * a) / 0.58) + (r % 2 ? 0 : 1); for (let k = 0; k < n; k++) { const i = no * 97 + r * 13 + k * 5 + g, s = Math.max(-a + 0.2, Math.min(a - 0.2, -a + 0.27 + off + k * 0.58)); sack(q, s, g * 0.165 + 0.03 * (rnd(i, 3) - 0.5), y + r * 0.146 - 0.008 * rnd(i, 4), 0.14 * (rnd(i, 5) - 0.5), rnd(i, 7) < 0.7 ? M.bag : M.bag2); } }
}
// razor wire in a coil from (s0, v0) to (s1, v1), its axis at y, of the radius r
function coil(q, s0, v0, s1, v1, y, r, step = 0.32) {
  const L = Math.hypot(s1 - s0, v1 - v0), ds = (s1 - s0) / L, dv = (v1 - v0) / L, n = Math.max(6, Math.round(L / step) * 8), P = i => { const t = L * i / n, a = 2 * Math.PI * i / 8 + 0.4; const w = r * (0.95 + 0.1 * rnd(i >> 3, 7)); return [s0 + ds * t - dv * w * Math.cos(a), v0 + dv * t + ds * w * Math.cos(a), y + w * Math.sin(a)]; };
  let p = P(0); for (let i = 1; i <= n; i++) { const e = P(i); q.rod(p, e, 0.0075, M.zinc, 3); if (i % 2) q.face([[p[0], p[1], p[2] - 0.02], [p[0] + ds * 0.035, p[1] + dv * 0.035, p[2]], [p[0], p[1], p[2] + 0.02], [p[0] - ds * 0.035, p[1] - dv * 0.035, p[2]]], [-dv, ds, 0], M.zinc, [[0, 0], [0.03, 0], [0.03, 0.03], [0, 0.03]]); p = e; }
}

// ---- the towers: feet at y = 0, u along the pen; T: { half, floor, wall, roof } (border-posts.mjs TOWERS)
const corners = h => [[-h, -h], [h, -h], [h, h], [-h, h]];
function ladder(q, s, y1, lean = 0.55) { for (const v of [-0.24, 0.24]) q.rod([s + lean, v, 0], [s, v, y1 + 0.9], 0.026, M.zinc, 6); for (let y = 0.3; y < y1 + 0.8; y += 0.3) { const t = s + lean * (1 - y / (y1 + 0.9)); q.rod([t, -0.24, y], [t, 0.24, y], 0.014, M.zinc, 4); } }
function hip(q, h, y0, y1, k, soffit = M.shade) { const C = corners(h); C.forEach((c, i) => { const d = C[(i + 1) % 4], n = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], l = Math.hypot(...n) || 1; q.face([[...c, y0], [...d, y0], [0, 0, y1]], [n[0] / l * 0.45, n[1] / l * 0.45, 0.89], k, [[0, 0], [2 * h, 0], [h, h * 1.1]]); }); q.face(C.map(c => [...c, y0]), [0, 0, -1], soffit, C); q.box(-h, h, -h, h, y0 - 0.07, y0, k, 'fblr'); }
// a cabin of boards: walls to the height of the breast, the posts, a net let down at the back
function cabin(q, T, wall, roof, no) {
  const { half: h, floor: f, wall: w, roof: r } = T, e = h + 0.12; q.box(-h - 0.35, h + 0.35, -h - 0.35, h + 0.35, f - 0.16, f, M.wood, 'fblrtd');
  for (const s of [-1, 1]) { q.box(s * e - 0.03, s * e + 0.03, -e, e, f, w, wall, 'lr'); q.box(s * e - 0.045, s * e + 0.045, -e, e, w, w + 0.05, M.post, 'fblrt'); q.box(-e, e, s * e - 0.03, s * e + 0.03, f, w, wall, 'fb'); q.box(-e, e, s * e - 0.045, s * e + 0.045, w, w + 0.05, M.post, 'fblrt'); }
  for (const [a, b] of corners(e)) q.box(a - 0.055, a + 0.055, b - 0.055, b + 0.055, f, r, M.post, 'fblr');
  hip(q, h + 0.62, r, r + 0.72, roof); q.path([[h - 0.2, -h, r + 0.1], [h - 0.2, -h - 0.02, f + 0.6]], 0.012, M.black, 4);
  bagWall(q.at(-e + 0.18, 0, 1), h * 0.9, 0.45, no, f, false); q.box(h * 0.2, h * 0.75, h * 0.35, h * 0.9, f, f + 0.36, M.olive); q.box(-0.25, 0.25, -h * 0.95, -h * 0.5, f, f + 0.3, M.ply);   // an ammunition box, a crate to stand on
  q.rod([h * 0.7, h * 0.7, r + 0.35], [h * 0.7, h * 0.7, r + 2.6], 0.014, M.black, 4); q.rod([0, 0, r + 0.6], [0, 0, r + 0.86], 0.08, M.dark, 8);   // the aerial, the foot of the searchlight
}
const TOWER = {
  wood(q, T, no) {
    const { half: h, floor: f } = T, C = corners(h); C.forEach(([a, b], i) => { const [c, d] = C[(i + 1) % 4]; q.log([a * 1.16, b * 1.16, 0], [a, b, f], 0.13, M.log, 9, false); for (const [y0, y1] of [[0.3, f / 2], [f / 2, f - 0.25]]) { q.log([a * 1.1, b * 1.1, y0], [c * 1.05, d * 1.05, y1], 0.055, M.post, 6); q.log([c * 1.1, d * 1.1, y0], [a * 1.05, b * 1.05, y1], 0.055, M.post, 6); } for (const y of [f / 2, f - 0.25]) q.log([a * 1.12, b * 1.12, y], [c * 1.12, d * 1.12, y], 0.075, M.log, 7); });
    cabin(q, T, M.wood, K('#4d5443', BK.rib, 0.5), no); ladder(q, h + 0.4, f);
  },
  steel(q, T, no) {
    const { half: h, floor: f } = T, C = corners(h), w = h * 1.35, at = (i, y) => { const k = 1.35 - 0.35 * y / f; return [C[i % 4][0] * k, C[i % 4][1] * k, y]; };
    for (const [a, b] of corners(w)) q.box(a - 0.28, a + 0.28, b - 0.28, b + 0.28, 0, 0.3, M.pale, 'fblrt');
    for (let i = 0; i < 4; i++) { q.rod(at(i, 0.2), at(i, f), 0.07, M.zinc, 8); const n = 4; for (let j = 0; j < n; j++) { const y0 = 0.35 + (f - 0.45) * j / n, y1 = 0.35 + (f - 0.45) * (j + 1) / n; q.rod(at(i, y0), at(i + 1, y1), 0.026, M.zinc, 5); q.rod(at(i + 1, y0), at(i, y1), 0.026, M.zinc, 5); q.rod(at(i, y1), at(i + 1, y1), 0.032, M.zinc, 5); } }
    cabin(q, T, K('#59603f', BK.rib, 0.55), K('#59603f', BK.rib, 0.55), no); ladder(q, h + 0.45, f, 0.1); for (let y = 2.6; y < f + 0.4; y += 0.9) q.path([[h + 0.5, -0.36, y], [h + 0.95, -0.3, y], [h + 1.05, 0, y], [h + 0.95, 0.3, y], [h + 0.5, 0.36, y]], 0.014, M.zinc, 4);
  },
  // a nest of sandbags on two containers, a roof of sheet over it, a net at its side
  cont(q, T, no) {
    const { half: h, floor: f, wall: w, roof: r } = T; for (const [s, v, t] of [[-h, 0, 1], [h, 0, 1], [0, -h, 0], [0, h, 0]]) bagWall(q.at(s, v, t), h + 0.12, w - f, no + t, f, false);
    for (const [a, b] of corners(h - 0.12)) q.log([a, b, f], [a, b, r], 0.055, M.post, 6, false); q.face([[-h - 0.4, -h - 0.4, r - 0.1], [h + 0.4, -h - 0.4, r + 0.06], [h + 0.4, h + 0.4, r + 0.06], [-h - 0.4, h + 0.4, r - 0.1]], [0, 0, 1], M.sheet, [[0, 0], [0, 4], [4, 4], [4, 0]]); q.face([[-h - 0.4, -h - 0.4, r - 0.13], [h + 0.4, -h - 0.4, r + 0.03], [h + 0.4, h + 0.4, r + 0.03], [-h - 0.4, h + 0.4, r - 0.13]], [0, 0, -1], M.shade, [[0, 0], [4, 0], [4, 4], [0, 4]]);
    for (const [a, b] of [[-h, -h], [h, h * 0.4], [0.2, -h * 0.8]]) sack(q, a * 0.9, b * 0.9, r, 0.5, M.bag); q.rod([0, 0, r], [0, 0, r + 0.86], 0.05, M.dark, 8); q.box(h * 0.1, h * 0.7, h * 0.2, h * 0.7, f, f + 0.36, M.olive); ladder(q, h + 0.55, f, 0.7);
  },
  hut(q, T, no) { const { half: h, floor: f } = T, C = corners(h); C.forEach(([a, b], i) => { const [c, d] = C[(i + 1) % 4]; q.log([a * 1.12, b * 1.12, 0], [a, b, f], 0.12, M.log, 8, false); q.log([a * 1.1, b * 1.1, 0.3], [c * 1.02, d * 1.02, f - 0.3], 0.05, M.post, 6); q.log([a * 1.06, b * 1.06, f - 0.24], [c * 1.06, d * 1.06, f - 0.24], 0.07, M.log, 7); }); cabin(q, T, M.wood, K('#5b4a3a', BK.rib, 0.8), no); ladder(q, h + 0.4, f, 0.5); },
};

// ---- the things
const DRAW = {
  block: (q, o) => jersey(q, o.a, 0, o.look, o.no),
  stack(q, o) { jersey(q, o.a, 0, 0, o.no); jersey(q.at(0.03 * (rnd(o.no, 2) - 0.5), 0), o.a, 0.85, 0, o.no + 1); coil(q, -o.a + 0.05, 0, o.a - 0.05, 0, o.h + 0.24, 0.24, 0.4); if (o.no % 4 === 1 && o.p.kind !== 'main') q.mark(['st0', 'st1', 'st2'][o.no % 3], 0, 1.02, 1.36, o.city * 0.17, o.city, { tint: '#b3211b' }); },
  twall(q, o) { twall(q, o); if (o.look === 1) q.mark('st' + o.p.no % 3, 0, 1.7, 2.1, o.city * 0.19, o.city, { tint: '#a8231c', w: 1.36 }); if (o.look === 2) q.mark('hand' + o.p.no % 2, 0, 1.15, 1.55, o.city * 0.2, o.city, { tint: '#23262a', w: 1.4 }); coil(q, -o.a, 0, o.a, 0, o.h + 0.26, 0.24, 0.4); },
  bags: (q, o) => bagWall(q, o.a, o.h, o.no),
  crate(q, o) {
    const n = o.h > 0.8 ? 2 : 1, h = o.h / n, k = [M.ply, M.olive, M.wood][o.look % 3]; for (let i = 0; i < n; i++) { const c = q.spun(0, 0, 0.1 * (rnd(o.no, i) - 0.5)), y = i * h, m = 0.03 * i, a = o.a - m, b = o.b - m; c.box(-a + 0.02, a - 0.02, -b + 0.02, b - 0.02, y + 0.03, y + h - 0.02, k); for (const s of [-a + 0.05, a - 0.05]) for (const v of [-b, b]) c.box(s - 0.045, s + 0.045, v - 0.012, v + 0.012, y, y + h, M.post, 'fblrt'); for (const v of [-b, b]) for (const e of [0.06, h - 0.07]) c.box(-a, a, v - 0.012, v + 0.012, y + e - 0.04, y + e + 0.04, M.post, 'fbtd'); }
    if (o.look === 1) q.mark('star', 0, 0.12, 0.36, -o.b - 0.004, -1, { tint: '#cfcab4' });
  },
  barrels(q, o) {
    const c = [['#2a55a0', '#24488a'], ['#7a3a22', '#5d3324'], ['#5a6142', '#474d34'], ['#d3a31a', '#c4951a']][o.look % 4]; [[-0.3, -0.3], [0.32, -0.28], [-0.27, 0.33], [0.34, 0.36]].forEach(([s, v], i) => { const k = K(c[i % 2], o.look === 1 ? BK.rust : BK.paint, 0.7); q.lathe(s, v, [[0.285, 0], [0.285, 0.28], [0.3, 0.3], [0.285, 0.32], [0.285, 0.58], [0.3, 0.6], [0.285, 0.62], [0.285, 0.88], [0.29, 0.9], [0.265, 0.9], [0.262, 0.87], [0, 0.87]], k, 14); if (o.look === 3) q.mark('bio', s, 0.36, 0.56, v - 0.302, -1); });
  },
  hog(q, o) { const r = 0.78; for (let i = 0; i < 3; i++) { const t = 0.5 + i * 2.094, a = [-r * Math.cos(t) * 0.82, -r * Math.sin(t) * 0.82, 0.03], b = [r * Math.cos(t) * 0.82, r * Math.sin(t) * 0.82, 1.14], n = [-Math.sin(t), Math.cos(t)]; for (const [e, w] of [[-0.055, 0.075], [0.055, 0.075], [0, 0.012]]) { const P = (p, x, y) => [p[0] + n[0] * x + Math.cos(t) * y * -0.55, p[1] + n[1] * x + Math.sin(t) * y * -0.55, p[2] + y * 0.8], th = e ? 0.008 : 0.05, c = [[-w, e - th], [w, e - th], [w, e + th], [-w, e + th]]; for (let j = 0; j < 4; j++) { const A = c[j], B = c[(j + 1) % 4], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - e], l = Math.hypot(...m) || 1; q.face([P(a, ...A), P(b, ...A), P(b, ...B), P(a, ...B)], [n[0] * m[0] / l, n[1] * m[0] / l, m[1] / l], M.beam, [[0, A[0]], [1.7, A[0]], [1.7, B[0]], [0, B[0]]]); } } } },
  tyres(q, o) { const r = 0.33, w = 0.2, rows = Math.max(1, Math.round(o.h / w)), n = Math.floor(2 * o.a / (2 * r)), P = [[0.6, 0], [0.88, 0.01], [1, 0.05], [1, 0.15], [0.88, 0.19], [0.6, 0.2], [0.56, 0.1]].map(([a, b]) => [a * r, b]); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const s = -o.a + r + i * 2 * r + (rnd(i, j) - 0.5) * 0.07, v = (rnd(i, j + 9) - 0.5) * 0.09, y = j * w; if (j === rows - 1 && rnd(i, 40 + o.no) < 0.25) continue; q.lathe(s, v, P.map(([a, b]) => [a, b + y]), i % 4 === 1 && j % 2 ? K('#b8b4a8', BK.rubber, 0.6) : M.rubber, 12); if (j === rows - 1) q.lathe(s, v, [[P[6][0], y + 0.1], [0, y + 0.05]], M.hole, 8); } },
  cone(q) { const k = K('#cf4a17', BK.paint, 0.25); q.crate(-0.17, 0.17, -0.17, 0.17, 0, 0.045, 0.01, M.black); q.lathe(0, 0, [[0.125, 0.045], [0.093, 0.26]], k, 12); q.lathe(0, 0, [[0.095, 0.26], [0.066, 0.44]], M.white, 12); q.lathe(0, 0, [[0.065, 0.44], [0.026, 0.7], [0, 0.7]], k, 12); },
  plast(q, o) { const k = o.look ? M.white : K('#b8301f', BK.paint, 0.2), a = o.a - 0.02; q.bar(-a, a, [[0.24, 0], [0.24, 0.13], [0.15, 0.32], [0.115, 0.78], [0.09, 0.85]], 0, k); for (const s of [-0.42, 0.42]) q.box(s - 0.14, s + 0.14, -0.2415, 0.2415, 0.0, 0.09, M.hole, 'fb'); for (const g of [-1, 1]) q.face([[-a * 0.8, g * 0.139, 0.5], [a * 0.8, g * 0.139, 0.5], [a * 0.8, g * 0.128, 0.64], [-a * 0.8, g * 0.128, 0.64]], [0, g, 0.1], o.look ? K('#b8301f', BK.paint, 0.2) : M.white, [[0, 0], [1.4, 0], [1.4, 0.14], [0, 0.14]]); for (const s of [-0.5, 0.5]) q.lathe(s, 0, [[0.05, 0.85], [0.05, 0.885], [0, 0.885]], M.black, 8); },
  logs(q, o) { const L = o.a, r = 0.13; [[-2, 0], [-1, 0], [0, 0], [1, 0], [-1.5, 1], [-0.5, 1], [0.5, 1], [-1, 2], [0, 2]].forEach(([i, j], n) => { const v = (i + 0.5) * 2.05 * r, y = r + j * 1.75 * r, d = 0.12 * (rnd(n, o.no) - 0.5); q.log([-L + 0.05 + d, v, y], [L - 0.05 + d, v, y], r * (0.88 + 0.12 * rnd(n, 3)), M.log, 9, false); for (const g of [-1, 1]) q.face(Array.from({ length: 9 }, (_, t) => { const a = 2 * Math.PI * t / 9; return [g * (L - 0.05) + d, v + r * 0.93 * Math.cos(a), y + r * 0.93 * Math.sin(a)]; }), [g, 0, 0], M.cut, Array.from({ length: 9 }, (_, t) => [0.02 * t, 0])); }); for (const s of [-L * 0.7, L * 0.7]) for (const v of [-0.6, 0.6]) q.log([s, v, 0], [s, v * 0.98, 0.8], 0.035, M.post, 6); },
  berm(q, o) {   // a bank of earth thrown up by a digger, blocks and a root in it
    const n = 18, m = 7, H = (i, j) => { const t = i / n * 2 - 1, d = j / m * 2 - 1, e = Math.max(0, 1 - Math.abs(t) ** 5) * Math.max(0, 1 - Math.abs(d) ** 1.7); return o.h * e * (0.78 + 0.34 * rnd(i * 31 + j, o.p.no)); }, P = (i, j) => [(i / n * 2 - 1) * o.a, (j / m * 2 - 1) * o.b, i % n && j % m ? H(i, j) : -0.05];
    const N = (i, j) => { const f = (a, b) => P(Math.max(0, Math.min(n, a)), Math.max(0, Math.min(m, b))), a = f(i - 1, j), b = f(i + 1, j), c = f(i, j - 1), d = f(i, j + 1), x = -(b[2] - a[2]) / (b[0] - a[0]), z = -(d[2] - c[2]) / (d[1] - c[1]), l = Math.hypot(x, z, 1); return [x / l, z / l, 1 / l]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const Q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; q.face(Q.map(c => P(...c)), Q.map(c => N(...c)), M.earth, Q.map(c => P(...c).slice(0, 2))); }
    for (const [s, v, t] of [[-0.45, -0.75, 0.5], [0.35, 0.8, -0.8], [0.7, -0.6, 1.4]]) { const c = q.spun(s * o.a, v * o.b, t); c.crate(-0.45, 0.45, -0.22, 0.22, 0, 0.55, 0.05, M.pale); } q.log([-0.3 * o.a, 0.2, o.h * 0.75], [0.25 * o.a, -0.35, o.h * 1.05], 0.09, M.log, 7);
  },
  fire(q, o) { q.lathe(0, 0, [[0.285, 0], [0.285, 0.3], [0.3, 0.31], [0.285, 0.33], [0.285, 0.6], [0.3, 0.61], [0.285, 0.63], [0.285, 0.9], [0.27, 0.9], [0.27, 0.72], [0, 0.72]], M.rust, 14); q.lathe(0, 0, [[0.25, 0.74], [0, 0.8]], K('#ff7a22', BK.lamp, 0.5), 10); for (let i = 0; i < 3; i++) { const t = i * 1.047 + 0.4, c = Math.cos(t) * 0.3, n = Math.sin(t) * 0.3; for (const g of [-1, 1]) q.face([[-c, -n, 0.76], [c, n, 0.76], [c, n, 1.75], [-c, -n, 1.75]], [-g * Math.sin(t), g * Math.cos(t), 0], K('#ffffff', BK.fire, 0.13 + 0.29 * i), [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]); } for (let i = 0; i < 4; i++) { const a = i * 1.7 + o.no; q.log([0.62 * Math.cos(a), 0.62 * Math.sin(a), 0.05], [0.62 * Math.cos(a) + 0.4, 0.62 * Math.sin(a) + 0.12, 0.05 + 0.04 * (i % 2)], 0.05, M.log, 6); } },
  mast(q, o) {
    const g = -Math.sign(o.v) || 1; q.crate(-0.42, 0.42, -0.42, 0.42, 0, 0.42, 0.05, M.pale); q.lathe(0, 0, [[0.13, 0.42], [0.1, 0.8], [0.05, o.h]], M.zinc, 10); q.rod([-0.85, 0, o.h - 0.12], [0.85, 0, o.h - 0.12], 0.035, M.zinc, 6, true); q.path([[-0.5, 0, o.h - 0.12], [0, 0, o.h - 0.7], [0.5, 0, o.h - 0.12]], 0.018, M.zinc, 5);
    for (const d of [-0.68, 0, 0.68]) flood(q, d, g * 0.1, o.h - 0.34, 0, g); q.box(-0.13, 0.13, g * -0.26 - 0.07, g * -0.26 + 0.07, 1.1, 1.6, M.zinc); q.path([[0, g * -0.2, 1.1], [0.05, g * -0.2, 0.5], [0.3, g * -0.5, 0.03], [1.5, g * -0.9, 0.02]], 0.013, M.black, 4); if (o.no % 2) q.mark('plate2', 0, 1.75, 2.1, g * 0.115, g);
  },
  flag(q, o) {
    q.lathe(0, 0, [[0.16, 0], [0.16, 0.12], [0.055, 0.14], [0.03, o.h], [0.05, o.h + 0.02], [0.05, o.h + 0.07], [0, o.h + 0.1]], M.white, 10); q.path([[0.06, 0, 1.2], [0.06, 0, o.h - 0.05]], 0.005, M.black, 3);
    // the flag of Latvia; the signal flag L, quartered in yellow and black: a ship under quarantine
    const lv = o.look === 'lv', W = 1.9, H = 1.1, N = 12, y1 = o.h - 0.08, w = (s, f) => 0.16 * Math.sin(s * 4.0 + 1.3 * f + o.no) * s / W + 0.05 * Math.sin(s * 9.0 + 3 * f) * s / W, P = (s, f) => [-0.04 - s, w(s, f), y1 - H + H * f - 0.13 * s * (1 + 0.15 * Math.sin(s * 3))];
    for (let k = 0; k < N; k++) { const a = W * k / N, b = W * (k + 1) / N, half = k < N / 2; for (const [f0, f1, c] of lv ? [[0, 0.4, '#7d1b2a'], [0.4, 0.6, '#eceae4'], [0.6, 1, '#7d1b2a']] : [[0, 0.5, half ? '#16181a' : '#e2bd17'], [0.5, 1, half ? '#e2bd17' : '#16181a']]) for (const g of [-1, 1]) { const m = (w(b, f0) - w(a, f0)) / (b - a), l = Math.hypot(1, m); q.face([P(a, f0), P(b, f0), P(b, f1), P(a, f1)], [g * m / l, g / l, 0.05], K(c, BK.paint, 0), [[a, f0], [b, f0], [b, f1], [a, f1]]); } }
  },
  board(q, o) {
    const g = o.city, w = o.a, big = w > 1.4, y0 = o.look === 'shut' ? 1.05 : o.look === 'ahead' ? 1.5 : o.h > 4 ? 2.7 : 1.45;
    for (const s of w > 0.8 ? [-w + 0.18, w - 0.18] : [0]) { if (o.h < 4) { q.box(s - 0.045, s + 0.045, -g * 0.1 - 0.045, -g * 0.1 + 0.045, 0, o.h, M.zinc, 'fblrt'); q.crate(s - 0.24, s + 0.24, -g * 0.1 - 0.24, -g * 0.1 + 0.24, 0, 0.16, 0.03, M.pale); if (big) q.rod([s, -g * 0.1, o.h * 0.75], [s, -g * 1.25, 0.03], 0.03, M.zinc, 5); } }
    q.box(-w, w, -0.03, 0.03, y0, o.h, M.zinc, 'fblrtd'); for (const y of [y0 + 0.2, o.h - 0.2]) q.box(-w, w, -g * 0.06 - 0.025, -g * 0.06 + 0.025, y - 0.03, y + 0.03, M.zinc, 'fbtd'); q.mark(o.look === 'army' ? 'army' : o.look, 0, y0 + 0.02, o.h - 0.02, g * 0.032, g, { w: 2 * w - 0.05 });
    if (big && o.h < 4) for (const s of [-w * 0.5, w * 0.5]) { q.path([[s, 0, o.h - 0.05], [s, g * 0.35, o.h + 0.28], [s, g * 0.8, o.h + 0.3]], 0.02, M.zinc, 5); flood(q, s, g * 0.88, o.h + 0.22, 0, -g, 0.16); }
  },
  booth(q, o) {
    const a = o.a - 0.06, b = o.b - 0.06, k = K('#d6d3c8', BK.rib, 0.25), n = g => (g < 0 ? 'f' : 'b'); for (const v of [-b * 0.7, b * 0.7]) q.box(-a, a, v - 0.08, v + 0.08, 0, 0.16, M.dark, 'fblr'); q.box(-a, a, -b, b, 0.16, 0.24, M.zinc, 'fblr'); q.box(-a, a, -b, b, 0.24, 1.05, k, 'fblr'); q.box(-a, a, -b, b, 2.08, 2.36, k, 'fblr');
    q.box(-a + 0.05, a - 0.05, -b + 0.05, b - 0.05, 1.05, 2.08, M.glass, 'fblr'); for (const s of [-a + 0.04, -a / 3, a / 3, a - 0.04]) for (const v of [-b + 0.03, b - 0.03]) q.box(s - 0.035, s + 0.035, v - 0.035, v + 0.035, 1.05, 2.08, M.white, 'fblr'); for (const s of [-a + 0.03, a - 0.03]) q.box(s - 0.035, s + 0.035, -0.035, 0.035, 1.05, 2.08, M.white, 'fblr'); q.box(-a - 0.015, a + 0.015, -b - 0.015, b + 0.015, 1.02, 1.08, M.zinc, 'fblrt');
    q.crate(-a - 0.2, a + 0.2, -b - 0.2, b + 0.2, 2.36, 2.52, 0.05, M.zinc); q.box(-a - 0.2, a + 0.2, -b - 0.2, b + 0.2, 2.36, 2.361, M.shade, 'd'); for (const v of [-b, b]) q.box(-a, a, v - 0.006, v + 0.006, 0.42, 0.6, K('#c3c0b5', BK.stripe, 0.2 / 2.55, 0.02), n(v));
    q.box(a, a + 0.02, -0.42, 0.42, 0.24, 2.12, M.olive, 'fbr'); q.box(a + 0.02, a + 0.06, 0.28, 0.34, 1.1, 1.24, M.zinc); q.box(a, a + 0.55, -0.45, 0.45, 0, 0.17, M.pale, 'fbrt');   // the door and its step
    q.box(-a * 0.2, a * 0.35, b, b + 0.3, 2.5 - 0.9, 2.5 - 0.45, M.white, 'blrtd'); q.lathe(a * 0.1, b + 0.301, [[0.02, 1.8]], M.dark, 6); q.path([[-a + 0.2, b - 0.2, 2.5], [-a + 0.2, b - 0.2, 4.4]], 0.012, M.black, 4); for (const v of [-b - 0.12, b + 0.12]) q.box(-0.3, 0.3, v - 0.05, v + 0.05, 2.27, 2.35, M.lamp, 'fbd'); q.mark('paper', a * 0.62, 0.62, 0.98, -b - 0.012, -1); q.mark('paper', a * 0.62, 0.62, 0.98, b + 0.012, 1);
  },
  hut(q, o) {   // boards round a frame, a stove pipe, a bench
    const { a, b } = o, h = 2.05; q.box(-a, a, -b, b, 0, 0.12, M.post, 'fblr'); q.box(-a + 0.05, a - 0.05, -b + 0.05, b - 0.05, 0.12, h, M.wood, 'fblr'); for (const [s, v] of [[-a, -b], [a, -b], [a, b], [-a, b]]) q.box(s - 0.06, s + 0.06, v - 0.06, v + 0.06, 0, h + 0.1, M.post, 'fblr');
    q.face([[-a - 0.35, -b - 0.3, h], [a + 0.35, -b - 0.3, h], [a + 0.35, b + 0.3, o.h], [-a - 0.35, b + 0.3, o.h]], [0, -0.2, 0.98], K('#59503f', BK.rib, 0.9), [[0, 0], [0, 3], [3, 3], [3, 0]].map(([x, y]) => [y, x])); q.face([[-a - 0.35, -b - 0.3, h - 0.03], [a + 0.35, -b - 0.3, h - 0.03], [a + 0.35, b + 0.3, o.h - 0.03], [-a - 0.35, b + 0.3, o.h - 0.03]], [0, 0.2, -0.98], M.post, [[0, 0], [3, 0], [3, 3], [0, 3]]); q.box(-a + 0.05, a - 0.05, b - 0.06, b - 0.04, h, o.h - 0.08, M.wood, 'b'); for (const s of [-a + 0.05, a - 0.05]) q.face([[s, -b + 0.05, h], [s, b - 0.05, h], [s, b - 0.05, o.h - 0.06]], [Math.sign(s), 0, 0], M.wood, [[0, 0], [2, 0], [2, 0.4]]);
    for (const g of [-1, 1]) { const v = g * (b - 0.045); q.box(-0.5, 0.35, v - 0.01, v + 0.01, 1.15, 1.7, M.glass, g < 0 ? 'f' : 'b'); q.box(-0.56, 0.41, v - 0.03, v + 0.03, 1.09, 1.15, M.post); q.box(-0.56, 0.41, v - 0.03, v + 0.03, 1.7, 1.76, M.post); } q.box(-a + 0.01, -a + 0.045, -0.4, 0.4, 0.12, 1.95, M.hole, 'l'); q.rod([a * 0.5, b * 0.3, o.h - 0.2], [a * 0.5, b * 0.3, o.h + 0.75], 0.055, M.rust, 8); q.lathe(a * 0.5, b * 0.3, [[0.12, o.h + 0.8], [0, o.h + 0.92]], M.rust, 8);
  },
  wc(q, o) { const k = K(o.no % 2 ? '#2c5c8f' : '#3a6b52', BK.paint, 0.25); q.box(-0.55, 0.55, -0.55, 0.55, 0, 0.12, M.dark, 'fblr'); q.box(-0.52, 0.52, -0.52, 0.52, 0.12, 2.1, k, 'fblr'); for (const s of [-0.3, 0, 0.3]) for (const g of [-1, 1]) { q.box(s - 0.02, s + 0.02, g * 0.52 - 0.015, g * 0.52 + 0.015, 0.3, 1.8, k, 'fblr'); } q.crate(-0.56, 0.56, -0.56, 0.56, 2.1, 2.3, 0.14, M.white); q.box(-0.535, -0.52, -0.38, 0.38, 0.16, 2.04, M.white, 'lfb'); q.box(-0.56, -0.53, 0.24, 0.32, 1.05, 1.18, M.dark); q.rod([0.35, 0.35, 2.2], [0.35, 0.35, 2.55], 0.04, M.dark, 6, true); },
  gen(q, o) { const { a, b } = o; for (const v of [-b + 0.08, b - 0.08]) q.box(-a, a, v - 0.05, v + 0.05, 0, 0.12, M.dark); q.crate(-a + 0.02, a - 0.02, -b + 0.02, b - 0.02, 0.12, 1.22, 0.06, M.yellow); for (const g of [-1, 1]) { for (let k = 0; k < 7; k++) q.box(-a * 0.75, -a * 0.1, g * (b - 0.02) - 0.008, g * (b - 0.02) + 0.008, 0.4 + k * 0.09, 0.45 + k * 0.09, M.black, 'fbtd'); q.box(a * 0.15, a * 0.7, g * (b - 0.02) - 0.006, g * (b - 0.02) + 0.006, 0.6, 1.0, M.dark, 'fb'); } q.path([[a * 0.6, 0, 1.2], [a * 0.6, 0, 1.55], [a * 0.75, 0, 1.62]], 0.045, M.rust, 7); q.box(-0.1, 0.1, -b * 0.5, b * 0.5, 1.22, 1.3, M.dark); q.path([[-a, 0.1, 0.5], [-a - 0.4, 0.2, 0.05], [-a - 1.6, 0.8, 0.02], [-a - 3.0, 0.4, 0.02]], 0.016, M.black, 4); for (const s of [0.3, 0.75]) q.box(a + 0.1 + s * 0.1, a + 0.32 + s * 0.1, -0.35 + s * 0.8, -0.15 + s * 0.8, 0, 0.42, M.olive); },
  light(q, o) {   // a tower of lamps on a trailer, the lamps to −s
    q.crate(-0.75, 0.75, -0.5, 0.5, 0.42, 1.3, 0.08, M.yellow); for (let k = 0; k < 6; k++) q.box(-0.6, 0.0, -0.508, 0.508, 0.62 + k * 0.09, 0.67 + k * 0.09, M.black, 'fb'); for (const v of [-0.62, 0.62]) wheel(q, 0.05, v, 0.32, 0.1, { rim: M.white, n: 12 }); for (const v of [-0.62, 0.62]) q.box(-0.35, 0.45, v - 0.13, v + 0.13, 0.66, 0.7, M.black); q.path([[0.75, -0.3, 0.45], [1.6, 0, 0.45], [0.75, 0.3, 0.45]], 0.035, M.dark, 5); q.rod([1.55, 0, 0], [1.55, 0, 0.75], 0.03, M.zinc, 6);
    for (const [s, v] of [[-0.7, -1], [-0.7, 1], [0.7, -1], [0.7, 1]]) { q.rod([s, 0.4 * v, 0.44], [s, v, 0.4], 0.03, M.zinc, 5); q.rod([s, v, 0.5], [s, v, 0.02], 0.028, M.zinc, 5); q.box(s - 0.12, s + 0.12, v - 0.12, v + 0.12, 0, 0.03, M.zinc); }
    let y = 1.3; for (const [r, h] of [[0.075, 1.5], [0.058, 1.45], [0.042, o.h - 1.3 - 2.95]]) { q.rod([0.3, 0, y - 0.1], [0.3, 0, y + h], r, M.zinc, 4); y += h; } q.rod([0.3, -0.75, o.h - 0.3], [0.3, 0.75, o.h - 0.3], 0.03, M.zinc, 5); for (const [v, h] of [[-0.6, 0], [-0.2, 0], [0.2, 0], [0.6, 0]]) flood(q, 0.2, v, o.h - 0.18 + h, -1, 0, 0.17);
  },
  arrow(q, o) {   // a trailer with an arrow of lamps, towards who comes (−s)
    q.box(-0.3, 1.1, -0.5, 0.5, 0.4, 0.52, M.dark); q.crate(0.1, 0.8, -0.4, 0.4, 0.52, 0.95, 0.04, M.yellow); for (const v of [-0.68, 0.68]) wheel(q, 0.3, v, 0.3, 0.09, { rim: M.white, n: 12 }); q.rod([1.1, 0, 0.45], [1.75, 0, 0.45], 0.035, M.dark, 5); for (const v of [-0.7, 0.7]) q.rod([-0.12, v, 0.5], [-0.12, v, 1.5], 0.03, M.zinc, 5);
    q.box(-0.2, -0.12, -o.b, o.b, 1.4, o.h, M.black, 'fblrtd'); q.box(-0.205, -0.2, -o.b, o.b, 1.4, 1.62, K('#c3c0b5', BK.stripe, 0.24 / 2.55, 0.02), 'l'); const dot = (v, y) => q.face(Array.from({ length: 10 }, (_, i) => { const t = i * Math.PI / 5; return [-0.206, v + 0.075 * Math.cos(t), y + 0.075 * Math.sin(t)]; }), [-1, 0, 0], K('#ffb52e', BK.blue, o.no % 2), Array.from({ length: 10 }, () => [0, 0])), c = (1.62 + o.h) / 2; for (let i = -3; i <= 3; i++) dot(i * 0.27, c); for (const i of [1, 2]) for (const g of [-1, 1]) dot(-0.81 + i * 0.25, c + g * i * 0.24);
  },
  arch(q, o) {   // a frame over the road that sprays what drives through
    const w = o.b - 0.2, h = o.h; for (const g of [-1, 1]) { q.crate(-0.55, 0.55, g * w - 0.22, g * w + 0.22, 0, 0.32, 0.04, M.pale); for (const s of [-0.3, 0.3]) { q.rod([s, g * w, 0.3], [s, g * w, h - 0.1], 0.045, M.zinc, 7); q.path([[s + 0.06, g * (w - 0.1), 0.5], [s + 0.06, g * (w - 0.1), h - 0.5]], 0.018, M.blue, 5); } for (let y = 0.4; y < h - 0.8; y += 0.8) { q.rod([-0.3, g * w, y], [0.3, g * w, y + 0.8], 0.02, M.zinc, 4); q.rod([-0.3, g * w, y + 0.8], [0.3, g * w, y + 0.8], 0.02, M.zinc, 4); } for (let y = 0.7; y < h - 0.6; y += 0.45) q.rod([0.36, g * (w - 0.1), y], [0.3, g * (w - 0.22), y], 0.014, M.yellow, 5, true); }
    for (const [s, y] of [[-0.3, h - 0.1], [0.3, h - 0.1], [-0.3, h - 0.55], [0.3, h - 0.55]]) q.rod([s, -w, y], [s, w, y], 0.04, M.zinc, 7); for (let v = -w; v < w - 0.4; v += 0.7) { for (const s of [-0.3, 0.3]) q.rod([s, v, h - 0.55], [s, Math.min(w, v + 0.7), h - 0.1], 0.018, M.zinc, 4); q.rod([0.05, v + 0.35, h - 0.52], [0.05, v + 0.35, h - 0.66], 0.014, M.yellow, 5, true); } q.rod([0.05, -w, h - 0.52], [0.05, w, h - 0.52], 0.022, M.blue, 5);
    const l = q.at(0, 0, 1); l.box(-1.75, 1.75, 0.34, 0.37, h - 0.6, h - 0.05, M.zinc, 'fblrtd'); l.mark('spray', 0, h - 0.57, h - 0.08, 0.372, 1, { w: 3.4 }); for (const s of [-w + 0.5, w - 0.5]) { l.box(s - 0.09, s + 0.09, 0.34, 0.5, h - 0.35, h - 0.17, K('#ffb52e', BK.blue, 0.2 + 0.6 * (s > 0 ? 1 : 0))); }
    q.lathe(-0.1, w + 0.75, [[0.45, 0], [0.45, 1.0], [0.36, 1.12], [0.12, 1.15], [0.12, 1.22], [0, 1.22]], K('#d8d6cc', BK.paint, 0.2), 14); q.path([[-0.1, w + 0.3, 0.2], [0, w + 0.1, 0.25], [0.05, w, 0.5]], 0.03, M.black, 5);
  },
  tent(q, o) {
    const med = o.look === 'med', k = med ? M.white2 : M.canvas, { a, b, h } = o, e = 1.6, N = 12, sag = i => { const t = i % 3 / 3; return 0.07 * Math.sin(Math.PI * t) + (i % 3 ? 0.02 : 0); }, S = i => -a + 2 * a * i / N;
    for (let i = 0; i < N; i++) for (const g of [-1, 1]) {
      const p = (j, f) => { const y = f <= 1 ? e * f : e + (h - e) * (f - 1), v = f <= 1 ? b - 0.08 * f + (f > 0 && f < 1 ? -0.06 * (sag(j) > 0 ? 1 : 0) : 0) : (b - 0.08) * (2 - f), d = f >= 1 ? sag(j) * (f === 1 ? 0.5 : 1) : 0; return [S(j), g * v, y - d - (f > 1 && f < 2 ? 0.05 : 0)]; };
      for (const [f0, f1] of [[0, 0.5], [0.5, 1], [1, 1.5], [1.5, 2]]) { const P = [p(i, f0), p(i + 1, f0), p(i + 1, f1), p(i, f1)], n = f0 < 1 ? [0, g, 0.05] : [0, g * (h - e) / 2.6, 0.9], u = f0 * 1.4; q.face(P, n, k, [[P[0][0], u], [P[1][0], u], [P[1][0], u + 0.7], [P[0][0], u + 0.7]]); }
      q.face([[S(i), g * (b - 0.02), e + 0.03], [S(i + 1), g * (b - 0.02), e + 0.03], [S(i + 1), g * (b + 0.03), e - 0.17], [S(i), g * (b + 0.03), e - 0.17]], [0, g, 0.2], k, [[S(i), 0], [S(i + 1), 0], [S(i + 1), 0.2], [S(i), 0.2]]);   // the skirt of the roof over the wall
    }
    for (const g of [-1, 1]) { const w = b; q.face([[g * a, -w, 0], [g * a, w, 0], [g * a, w - 0.08, e], [g * a, 0, h], [g * a, -w + 0.08, e]], [g, 0, 0], k, [[-w, 0], [w, 0], [w, e], [0, h], [-w, e]]); }
    q.box(-a - 0.015, -a - 0.01, -0.75, 0.75, 0, 1.9, M.hole, 'l'); for (const v of [-0.88, 0.88]) q.rod([-a - 0.06, v, 0.05], [-a - 0.06, v * 0.95, 2.0], 0.1, k, 7); q.rod([-a - 0.06, -0.9, 2.0], [-a - 0.06, 0.9, 2.0], 0.09, k, 7, true);   // the doorway, its flaps rolled up
    for (const g of [-1, 1]) for (const s of [-a * 0.5, a * 0.5]) { q.box(s - 0.35, s + 0.35, g * (b - 0.02) - 0.02, g * (b - 0.02) + 0.02, 0.75, 1.2, M.hole, g < 0 ? 'f' : 'b'); for (const y of [0.72, 1.22]) q.box(s - 0.4, s + 0.4, g * (b - 0.01) - 0.03, g * (b - 0.01) + 0.03, y - 0.03, y + 0.03, k); }
    for (const g of [-1, 1]) for (let i = 0; i <= N; i += 3) { q.rod([S(i), g * (b - 0.02), e], [S(i), g * (b + 1.0), 0.02], 0.008, M.cream, 3); q.rod([S(i), g * (b + 1.0), 0], [S(i) , g * (b + 1.05), 0.2], 0.016, M.post, 4); } for (const g of [-1, 1]) q.rod([g * a, 0, h], [g * (a + 1.4), 0, 0.02], 0.008, M.cream, 3);
    if (med) { for (const g of [-1, 1]) q.mark('cross', 0, 0.35, 1.35, g * (b + 0.03), g, { tint: '#16733c' }); const f = (h - e) / b; q.face([[-0.7, -b * 0.72, h - f * b * 0.72 + 0.02], [0.7, -b * 0.72, h - f * b * 0.72 + 0.02], [0.7, -b * 0.18, h - f * b * 0.18 + 0.02], [-0.7, -b * 0.18, h - f * b * 0.18 + 0.02]], [0, -0.4, 0.9], K('#16733c', BK.cloth), [[0, 0], [1.4, 0], [1.4, 1.4], [0, 1.4]]); } else { q.rod([a * 0.5, b * 0.4, h - 0.6], [a * 0.5, b * 0.4, h + 0.7], 0.055, M.rust, 8); q.lathe(a * 0.5, b * 0.4, [[0.12, h + 0.75], [0, h + 0.85]], M.rust, 8); }
  },
  net(q, o) {   // a camouflage net on poles, its edges pegged down
    const { a, b, h } = o, n = 8, m = 6, H = (i, j) => { const s = i / n * 2 - 1, v = j / m * 2 - 1, e = Math.max(Math.abs(s), Math.abs(v)); return e > 0.99 ? 0.55 * h : h * (1 - 0.16 * e ** 3) - 0.18 * Math.sin(i * 1.57) ** 2 - 0.14 * Math.sin(j * 2.1) ** 2; }, P = (i, j) => [(i / n * 2 - 1) * a, (j / m * 2 - 1) * b, H(i, j)], k = K('#5d6640', BK.net);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const Q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], T = Q.map(c => [c[0], c[1]]); q.face(Q, [0, 0, 1], k, T); q.face(Q, [0, 0, -1], k, T); }
    for (const s of [-0.75, 0, 0.75]) for (const v of [-0.67, 0.67]) q.rod([s * a, v * b, 0], [s * a, v * b, h - 0.12], 0.03, M.post, 6); for (let i = 0; i <= n; i += 2) for (const g of [-1, 1]) q.rod([(i / n * 2 - 1) * a, g * b, 0.55 * h], [(i / n * 2 - 1) * a * 1.05, g * (b + 0.7), 0.02], 0.007, M.cream, 3);
  },
  mg(q, o) {   // a machine gun on its tripod behind the sacks, towards the city (−s)
    const y = o.h - 0.08; for (const [s, v] of [[-0.45, -0.25], [-0.45, 0.25], [0.5, 0]]) q.rod([0, 0, y - 0.18], [s, v, 0.02], 0.022, M.dark, 6); q.box(-0.05, 0.05, -0.05, 0.05, y - 0.2, y - 0.06, M.dark); q.box(-0.28, 0.32, -0.05, 0.05, y - 0.06, y + 0.07, M.black); q.box(0.32, 0.5, -0.02, 0.02, y - 0.04, y + 0.05, M.black); q.rod([-0.28, 0, y + 0.01], [-1.12, 0, y + 0.01], 0.022, M.black, 7); q.rod([-0.3, 0, y + 0.01], [-0.75, 0, y + 0.01], 0.034, M.black, 7); q.lathe(-1.12, 0, [[0.03, y - 0.01], [0.03, y + 0.03]], M.black, 7); q.box(-0.14, 0.1, 0.05, 0.2, y - 0.14, y + 0.03, M.olive); q.box(0.02, 0.05, -0.012, 0.012, y + 0.07, y + 0.13, M.black);
  },
  gate(q, o) {   // two leaves of mesh in a frame of tubes, chained up
    const w = o.a, h = o.h; for (const g of [-1, 1]) { q.rod([g * w, 0, 0], [g * w, 0, h + 0.25], 0.075, M.zinc, 9, true); const s0 = g * 0.05, s1 = g * (w - 0.12); for (const [a, b] of [[[s0, 0, 0.12], [s1, 0, 0.12]], [[s0, 0, h], [s1, 0, h]], [[s0, 0, 0.12], [s0, 0, h]], [[s1, 0, 0.12], [s1, 0, h]], [[s0, 0, h * 0.5], [s1, 0, h * 0.5]], [[s1, 0, 0.12], [s0, 0, h * 0.5]]]) q.rod(a, b, 0.028, M.zinc, 6); for (const e of [-1, 1]) q.face([[s0, 0, 0.12], [s1, 0, 0.12], [s1, 0, h], [s0, 0, h]], [0, e, 0], M.mesh, [[s0, 0.12], [s1, 0.12], [s1, h], [s0, h]]); coil(q, s0, 0, s1, 0, h + 0.2, 0.2, 0.45); }
    q.path([[-0.09, 0.04, 1.1], [0, 0.07, 1.02], [0.09, 0.04, 1.1], [0, -0.05, 1.0], [-0.09, 0.04, 1.1]], 0.014, M.rust, 5); q.box(-0.035, 0.035, 0.03, 0.08, 0.88, 0.98, M.yellow); q.box(-0.4, 0.4, o.city * 0.035 - 0.008, o.city * 0.035 + 0.008, 1.35, 1.95, M.zinc, 'fb'); q.mark('plate' + (1 + o.p.no % 3), 0, 1.35, 1.95, o.city * 0.045, o.city);
  },
  rgate(q, o) { const w = o.a; for (const g of [-1, 1]) { q.rod([g * w, 0.28, 0], [g * w, 0.28, o.h + 0.3], 0.08, M.zinc, 9, true); q.crate(g * w - 0.35, g * w + 0.35, -0.1, 0.65, 0, 0.35, 0.04, M.pale); } if (!o.look) { gateLeaf(q, -w, w, o.h); for (let s = -w + 2.6; s < w - 1; s += 4.6) { const c = q.at(s, o.city * 1.2); c.box(-1.1, 1.1, -0.12, 0.12, 0.62, 0.92, M.red); for (const e of [-0.75, 0.75]) { c.rod([e, 0, 0.62], [e, -o.city * -0.7, 0.05], 0.07, M.dark, 6); c.box(e - 0.12, e + 0.12, o.city * 0.12 - 0.04, o.city * 0.12 + 0.1, 0.6, 0.95, M.black); } } } },
};
// the leaf of a gate over tracks: a truss of tubes with mesh, from s0 to s1; the one of a live line slides (border.js)
function gateLeaf(q, s0, s1, h) {
  for (const y of [0.35, h]) q.box(s0, s1, -0.05, 0.05, y - 0.05, y + 0.05, M.arm, 'fblrtd'); const n = Math.max(2, Math.round((s1 - s0) / 1.6)); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; q.rod([s, 0, 0.35], [s, 0, h], 0.03, M.zinc, 5); if (i < n) q.rod([s, 0, i % 2 ? h : 0.35], [s0 + (s1 - s0) * (i + 1) / n, 0, i % 2 ? 0.35 : h], 0.022, M.zinc, 5); }
  for (const e of [-1, 1]) q.face([[s0, 0, 0.35], [s1, 0, 0.35], [s1, 0, h], [s0, 0, h]], [0, e, 0], M.mesh, [[s0, 0.35], [s1, 0.35], [s1, h], [s0, h]]);
}

export { BPen, DRAW, M, TOWER, bagWall, coil, flood, gateLeaf, paint, wheel };
