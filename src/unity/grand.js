import { S } from './surface.js';
import { LOOK } from './looks.js';
import { TAU } from './pen.js';
import { BRASS, GILT, HAND, LAMP, OPAL, PEARL, RAIL, STEEL, cutsOf, folds, guard } from './draw.js';
import { PIT, STAGE, TC, TH, ramps, slopeY, things } from './plan.mjs';

/* ---------- the great rooms of Vienības nams: the theatre, the concert hall, the media hall ----------
   What the plan notes of them (things.mjs note) drawn after the photographs of the halls (docs/city-places.md) */
const SAGE = S('#a9c3b2'), CREAM = S('#eeeadd', 'gloss', 0.6), TERRA = S('#b2532f'), VELVET = S('#6b1f24', 'cloth', 0.6), GREEN = S('#2f5a4c', 'cloth', 0.6), BLACK = S('#141416', 'cloth', 0.5), DECK = S('#a87642', 'boards', 0.1), DARK = S('#1c1c1f', 'metal', 0.5), WHITE = S('#ecebe5'), OCHRE = S('#a9772c', 'cloth', 0.7);
const T4 = [[0, 0], [1, 0], [1, 1], [0, 1]];

/* A profile [[out, up], …] drawn along the points [u, v] at the height y; it juts out to the side of the point o. k(i): the look
   of its i-th face */
function sweep(P, pts, y, o, prof, k) {
  const n = pts.slice(1).map((q, i) => { const p = pts[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L], s = Math.sign((o[0] - (p[0] + q[0]) / 2) * m[0] + (o[1] - (p[1] + q[1]) / 2) * m[1]) || 1; return [m[0] * s, m[1] * s]; });
  const M = pts.map((p, i) => { const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)], d = 1 + a[0] * b[0] + a[1] * b[1]; return d < 0.3 ? a : [(a[0] + b[0]) / d, (a[1] + b[1]) / d]; }), at = (i, [d, h]) => [pts[i][0] + M[i][0] * d, pts[i][1] + M[i][1] * d, y + h]; let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); for (let j = 0; j + 1 < prof.length; j++) { const [a, b] = [prof[j], prof[j + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, N = m => [m[0] * dy / l, m[1] * dy / l, -dx / l], q = k(j); P.face([at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)], n.length > 3 ? [N(M[i]), N(M[i + 1]), N(M[i + 1]), N(M[i])] : N(n[i]), [[s, a[1]], [s + L, a[1]], [s + L, b[1]], [s, b[1]]], q); } s += L; }
}

/* the lamps the halls have besides those of their look */
const RIM = [[17, 7.6], [17, 12], [17, 18], [17, 22.4], [20.4, 6], [20.4, 24]], ARCH = { u0: 31.4, u1: 37.2, y: 6.6, a: 10.95, b: 7.2 }, archAt = t => [15 - Math.cos(t) * ARCH.a, ARCH.y + Math.sin(t) * ARCH.b];
const EXTRA = {
  hall: [...[15.5, 20, 24.5, 28.6].flatMap(u => [6.6, 12.2, 17.8, 23.4].map(v => ({ p: [u, v, TC[2] + 0.38], top: 14.4, i: 10, kind: 'round' }))), ...[1, 2].flatMap(k => RIM.map(([u, v]) => ({ p: [u, v, TH[k] - 0.4], top: TH[k] - 0.32, i: 2.6, kind: 'round' }))), ...[33, 35.6].flatMap(u => [0.32, 0.78, 1.24, 1.9, 2.36, 2.82].map(t => { const [v, y] = archAt(t); return { p: [u, v, y - 0.2], i: 6, kind: 'arch', t }; }))],
  stage: [...[41, 45.2, 49.4].flatMap(u => [6, 10.5, 15, 19.5, 24].map(v => ({ p: [u, v, 11.6], top: 12.2, i: 17, kind: 'lantern' })))],
  concert: [...[52, 58, 64, 70].map(u => ({ p: [u, -3.6, 7.6], top: 7.72, i: 2.2, kind: 'round' })), ...[75, 80, 84].map(u => ({ p: [u, -11.2, 13.3], top: 13.4, i: 14, kind: 'lantern' }))]
};
LAMP.arch = (P, u, v, y, top, l) => { const [a, h] = archAt(l.t), n = [0, -(a - 15) / ARCH.a ** 2, -(h - ARCH.y) / ARCH.b ** 2], q = Math.hypot(...n), N = n.map(x => x / q), s = [0, N[2], -N[1]], at = (r, t, d) => [u + Math.cos(t) * r, a + s[1] * Math.sin(t) * r + N[1] * d, h + s[2] * Math.sin(t) * r + N[2] * d]; for (let i = 0; i < 14; i++) { const p = i * TAU / 14, c = (i + 1) * TAU / 14; P.face([at(0, p, 0.1), at(0.24, p, 0.07), at(0.24, c, 0.07)], N, T4, OPAL); P.face([at(0.24, p, 0.07), at(0.33, p, 0.01), at(0.33, c, 0.01), at(0.24, c, 0.07)], N, T4, CREAM); } };
LAMP.lantern = (P, u, v, y, top) => { P.box(u - 0.14, u + 0.14, v - 0.13, v + 0.13, y + 0.06, y + 0.42, DARK); P.bar([u, v, y + 0.42], [u, v, top + 0.05], 0.03, DARK); P.turn(u, v, y + 0.04, [[0, 0], [0.11, 0.015]], 10, S('#ffe2b0', 'lamp', 0.8)); };

/* ---- a flight of a few steps (the ramps of the plan that are no stairs of a well) ---- */
function flight(P, r) {
  const n = r.steps, u = r.ax === 'u', [a, b] = u ? [r.u0, r.u1] : [r.v0, r.v1], [c0, c1] = u ? [r.v0, r.v1] : [r.u0, r.u1], h = (r.y1 - r.y0) / n; for (let i = 0; i < n; i++) { const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n, y = r.y0 + h * (r.dir > 0 ? i + 1 : n - i); if (u) P.box(p, q, c0, c1, r.y0, y, DECK, 'y-'); else P.box(c0, c1, p, q, r.y0, y, DECK, 'y-'); }
}

/* ---- the theatre ---- */
function theatre(P, light) {
  const look = LOOK.theatre, vs = cutsOf(4, 26, 1.6), floor = (u0, u1, f, k = look.floor) => { const us = cutsOf(u0, u1, 1.6); for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) P.face([[us[i], vs[j], f(us[i])], [us[i + 1], vs[j], f(us[i + 1])], [us[i + 1], vs[j + 1], f(us[i + 1])], [us[i], vs[j + 1], f(us[i])]], [0, 0, 1], [[us[i], vs[j]], [us[i + 1], vs[j]], [us[i + 1], vs[j + 1]], [us[i], vs[j + 1]]], k); }, fall = ramps.find(r => r.made && r.u0 === 15);
  P.room(light, (u, v) => 1 - 0.35 * Math.exp(-Math.min(v - 4, 26 - v, u - 12.9) / 0.4)); floor(12.9, 15, () => TH[0]); floor(15, 33, u => slopeY(fall, u, 15)); floor(33, 35.6, () => PIT); P.room(light);
  // runners of carpet along the aisles
  const RED = S('#6d2622', 'velvet'); for (const [a, b] of [[4.1, 5.45], [14.35, 15.65], [24.55, 25.9]]) { const us = cutsOf(13, 33.4, 1.6); for (let i = 0; i + 1 < us.length; i++) { const f = u => (u < 15 ? TH[0] : slopeY(fall, u, 15)) + 0.008, [p, q] = [us[i], us[i + 1]]; P.face([[p, a, f(p)], [q, a, f(q)], [q, b, f(q)], [p, b, f(p)]], [0, 0, 1], [[p, a], [q, a], [q, b], [p, b]], RED); } }
  // the forestage and the threshold of the portal, the portal: a frame of gilded plaster in the wall of the stage
  P.box(35.6, 37.2, 4, 26, PIT, STAGE, S('#7a4a28', 'wood', 0.5), 'u+y-v-v+'); P.box(35.62, 38.02, 4.01, 25.99, STAGE - 0.02, STAGE + 0.002, DECK, 'y-u+v-v+'); P.box(35.52, 35.64, 4, 26, STAGE - 0.1, STAGE + 0.012, HAND, 'v-v+');
  for (const [v, s] of [[8, 1], [22, -1]]) P.face([[37.2, v, STAGE], [38, v, STAGE], [38, v, 9.6], [37.2, v, 9.6]], [0, s, 0], T4, CREAM); P.face([[37.2, 8, 9.6], [38, 8, 9.6], [38, 22, 9.6], [37.2, 22, 9.6]], [0, 0, -1], T4, CREAM);
  for (const [w, d, k] of [[0.55, 0.05, CREAM], [0.3, 0.1, GILT], [0.12, 0.14, CREAM]]) { P.box(37.2 - d, 37.2, 8 - w, 8, STAGE, 9.6 + w, k, 'u+y-'); P.box(37.2 - d, 37.2, 22, 22 + w, STAGE, 9.6 + w, k, 'u+y-'); P.box(37.2 - d, 37.2, 8, 22, 9.6, 9.6 + w, k, 'u+v-v+'); }
  // the great arch before the stage: an ellipse from wall to wall, its soffit in coffers
  const { u0, u1 } = ARCH, n = 40; for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n, b = (i + 1) * Math.PI / n, A = archAt(a), B = archAt(b), m = (a + b) / 2, N = t => { const [v, y] = archAt(t), x = [-(v - 15) / ARCH.a ** 2, -(y - ARCH.y) / ARCH.b ** 2], l = Math.hypot(...x); return [0, x[0] / l, x[1] / l]; }, top = 14.4;
    P.face([[u0, ...A], [u0, ...B], [u0, B[0], top], [u0, A[0], top]], [-1, 0, 0], T4, CREAM); const N0 = N(a), N1 = N(b), at = (u, t, d) => { const [v, y] = archAt(t), q = N(t); return [u, v + q[1] * d, y + q[2] * d]; };
    for (const [p, q, d, k] of [[u0, u0 + 0.5, 0, CREAM], [u0 + 0.5, u0 + 0.62, 0.03, GILT], [u0 + 0.62, 34.2, 0, SAGE], [34.2, 34.4, 0.05, CREAM], [34.4, u1 - 0.6, 0, SAGE], [u1 - 0.6, u1 - 0.48, 0.03, GILT], [u1 - 0.48, u1, 0, CREAM]]) P.face([at(p, a, d), at(q, a, d), at(q, b, d), at(p, b, d)], [N0, N0, N1, N1], [[p, a * 10], [q, a * 10], [q, b * 10], [p, b * 10]], k);
    void m;
  }
  for (const [v, s] of [[4.05, 1], [25.95, -1]]) P.box(u0, u1, Math.min(v, v - 0.05 * s), Math.max(v, v - 0.05 * s), ARCH.y - 0.25, ARCH.y, CREAM);
  // velvet over the doors under the balconies
  P.small(14, 15, 3, 60); for (const v of [9, 15, 21]) for (const s of [-1, 1]) curtain(P, 13.05, v + s * 0.75, v + s * 1.25, TH[0], TH[0] + 2.75, VELVET); P.free();
}
const curtain = (P, u, a, b, y0, y1, k) => folds(P, (s, d, y) => [u + d, s, y], a, b, 0, y0, y1, k);
function balcony(P, light, o) {
  const { P: E, y0, y1 } = o, arm = E[0][0], line = [[arm, 4], ...E, [arm, 26]].filter((p, i, l) => !i || Math.abs(p[1] - l[i - 1][1]) > 0.01), edge = v => { for (let i = 0; i + 1 < line.length; i++) if (v <= line[i + 1][1] + 1e-6) { const [p, q] = [line[i], line[i + 1]]; return p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1]); } return arm; };
  const vs = [...new Set([...cutsOf(4, 26, 1.6), ...line.map(p => p[1])])].sort((a, b) => a - b); P.room(light, (u, v, y) => 1 - 0.3 * Math.exp(-Math.min(v - 4, 26 - v, u - 12.9) / 0.4) - (y < y1 ? 0.12 : 0));
  for (let j = 0; j + 1 < vs.length; j++) { const [a, b] = [vs[j], vs[j + 1]], A = edge(a + 1e-5), B = edge(b - 1e-5), m = Math.max(1, Math.round((Math.max(A, B) - 12.9) / 1.8)), g = (i, e) => 12.9 + (e - 12.9) * i / m; for (let i = 0; i < m; i++) for (const [y, up, k] of [[y1, 1, S('#6a4a34', 'boards', 0.1)], [y0, -1, SAGE]]) { const R = [[g(i, A), a], [g(i + 1, A), a], [g(i + 1, B), b], [g(i, B), b]]; P.face(R.map(p => [...p, y]), [0, 0, up], R, k); } }
}
const IN = { theatre: [33, 15], concert: [60, -14] };
function parapet(P, light, o) {
  P.room(light); const h = o.y1 - o.y0, g = IN[o.look];
  if (o.look === 'theatre') { sweep(P, o.P, o.y0, g, [[-0.02, 0], [0.1, 0], [0.16, 0.05], [0.16, 0.16], [0.09, 0.2], [0.13, 0.34], [0.12, 0.62], [0.06, 0.84], [0.12, 0.88], [0.13, 0.94], [0.08, 1.02], [0.08, h - 0.05]], j => (j === 3 || j === 8 ? GILT : j === 5 || j === 6 ? SAGE : CREAM)); sweep(P, o.P, o.y0, g, [[0.12, h - 0.06], [0.12, h], [-0.1, h], [-0.1, h - 0.06]], () => S('#7c2b2b', 'velvet')); sweep(P, o.P, o.y0, [13.2, 15], [[0.07, 0.3], [0.07, h - 0.06]], () => CREAM); return; }
  sweep(P, o.P, o.y0, g, [[-0.05, 0], [0.09, 0], [0.12, 0.04], [0.09, 0.12], [0.09, 0.62], [0.13, 0.66], [0.13, 0.74], [-0.07, 0.74], [-0.07, 0.35]], () => WHITE); for (let i = 0; i + 1 < o.P.length; i++) { const [a, b] = [o.P[i], o.P[i + 1]], y = o.y0 + 0.74, H = o.y1 - y; guard(P, a, b, y, H); }
}

/* ---- the notes of the plan by their type ---- */
const NOTE = {
  forestage() {}, balcony, parapet,
  cloth(P, light, o) { P.room(light); P.seed(33); if (o.look === 'sky') { const n = 10, m = 5; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const v = q => o.a + (o.b - o.a) * q / n, y = q => o.y0 + (o.y1 - o.y0) * q / m; P.face([[o.at, v(i), y(j)], [o.at, v(i + 1), y(j)], [o.at, v(i + 1), y(j + 1)], [o.at, v(i), y(j + 1)]], [-1, 0, 0], [[i / n, j / m], [(i + 1) / n, j / m], [(i + 1) / n, (j + 1) / m], [i / n, (j + 1) / m]], S('#ffffff', 'sky')); } P.box(o.at + 0.01, o.at + 0.02, o.a, o.b, o.y0, o.y1, S('#a59a86', 'cloth', 0.1), 'u-'); return; } P.small(o.at - 0.4, (o.a + o.b) / 2, 4, 30); curtain(P, o.at, o.a, o.b, o.y0, o.y1, BLACK); P.free(); },
  curtain(P, light, o) { P.room(light); for (const [a, b] of o.spans) { P.small(o.u + 0.5, (a + b) / 2, 5, 12); curtain(P, o.u, a, b, o.y0, o.y1, VELVET); curtain(P, o.u + 0.12, a + 0.05, b - 0.05, o.y0, o.y1, VELVET); } P.small(o.u + 0.5, 15, 9, 12); curtain(P, o.u - 0.05, 7.9, 22.1, o.y1 - 1.5, o.y1 + 0.3, VELVET); P.free(); },
  fly(P, light, o) { P.room(light); for (let u = o.u0; u <= o.u1; u += 1.55) { P.bar([u, o.v0, o.y], [u, o.v1, o.y], 0.05, DARK, 6); for (let v = o.v0 + 1.5; v < o.v1; v += 5) P.bar([u, v, o.y], [u, v, 22], 0.015, DARK); } for (const u of [41, 45.2, 49.4]) { P.bar([u, 3.6, 12.25], [u, 26.3, 12.25], 0.06, DARK, 6); for (const v of [4.2, 11, 19, 25.7]) P.bar([u, v, 12.25], [u, v, 15.5], 0.015, DARK); } },
  podium(P, light, o) {
    P.room(light); const k = S('#8f5f32', 'wood', 0.6); P.prism(o.ring, o.y0, o.y1, k, { top: DECK }); if (o.ring.length < 6) return;
    // the curved steps before the stage of the concert hall
    const F = [[73.35, -15.6], [72.7, -14.2], [72.4, -11.2], [72.7, -8.2]]; for (const [d, h] of [[0.32, 0.66], [0.64, 0.36]]) { const Q = F.map(([u, v]) => [u - d, v]), R = [...Q, ...F.slice().reverse()]; P.prism(R, o.y0, o.y0 + h, k, { top: null }); for (let i = 0; i + 1 < F.length; i++) P.face([[...F[i], o.y0 + h], [...F[i + 1], o.y0 + h], [...Q[i + 1], o.y0 + h], [...Q[i], o.y0 + h]], [0, 0, 1], [F[i], F[i + 1], Q[i + 1], Q[i]], DECK); }
  },
  gallery(P, light, o) { P.room(light); const us = cutsOf(o.u0, o.u1, 1.8), vs = cutsOf(o.v0, o.v1, 1.6); for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) for (const [y, n, k] of [[o.y1, 1, LOOK.concert.floor], [o.y0, -1, WHITE]]) { const R = [[us[i], vs[j]], [us[i + 1], vs[j]], [us[i + 1], vs[j + 1]], [us[i], vs[j + 1]]]; P.face(R.map(p => [...p, y]), [0, 0, n], R, k); } P.box(o.u1 - 0.02, o.u1, o.v0, o.v1, o.y0, o.y1, WHITE, 'u-y-y+'); },
  // a square pillar, its capital of gilded leaves
  column(P, light, o) { const { u, v } = o, y = o.y1 - 0.62; P.small(u, v - 0.6, (o.y0 + o.y1) / 2, 7); P.box(u - 0.26, u + 0.26, v - 0.26, v + 0.26, o.y0, o.y0 + 0.16, WHITE); P.box(u - 0.2, u + 0.2, v - 0.2, v + 0.2, o.y0 + 0.16, y, WHITE, 'y-y+'); P.box(u - 0.25, u + 0.25, v - 0.25, v + 0.25, y, y + 0.05, CREAM); P.box(u - 0.235, u + 0.235, v - 0.235, v + 0.235, y + 0.05, y + 0.5, GILT, 'y-y+'); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const s = -0.15 + 0.15 * j, c = [[1, 0], [0, 1], [-1, 0], [0, -1]][i]; P.turn(u + c[0] * 0.235 - c[1] * s, v + c[1] * 0.235 + c[0] * s, y + 0.09, [[0.02, 0], [0.065, 0.1], [0.055, 0.26], [0.075, 0.34], [0, 0.38]], 5, S('#c49a48', 'metal', 0.4)); } P.box(u - 0.28, u + 0.28, v - 0.28, v + 0.28, y + 0.5, o.y1, CREAM); P.free(); },
  ochre(P, light, o) { P.room(light); const u = o.u + 0.4, a = -14.6, b = -7.8, y = 9.6; P.small(u - 0.6, -11.2, 7.5, 12); folds(P, (s, d, z) => [u - 0.12 - d, s, z], a, b, 0, o.y0, y, OCHRE); P.free(); for (const [c, d, e, f] of [[a - 0.4, a, o.y0, y + 0.4], [b, b + 0.4, o.y0, y + 0.4], [a, b, y, y + 0.4]]) P.box(u - 0.28, u + 0.1, c, d, e, f, WHITE, 'y-'); },
  // the banners with musicians on a frame of pipes, bulbs between them
  truss(P, light, o) {
    P.room(light); const y = o.y, U = [o.u + 0.4, 51.4, 53.6, 55.8], V = [o.v0 + 0.6, 37.2, 39.2, 41.2, o.v1 - 0.4]; for (const v of V) P.bar([U[0], v, y], [U[3], v, y], 0.035, STEEL, 6); for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) P.bar([U[i], V[(i + j) % 2 ? j : j + 1], y], [U[i + 1], V[(i + j) % 2 ? j + 1 : j], y], 0.025, STEEL);
    for (const u of U) for (const v of V) { P.bar([u, v, y], [u, v, 7.75], 0.02, STEEL); P.turn(u, v, y - 0.2, [[0, 0], [0.05, 0.02], [0.055, 0.1], [0.035, 0.2]], 8, OPAL); }
    let s = 0; for (const v of V) for (let u = U[0] + 0.55; u < U[3]; u += 1.05) { s += 23; P.seed(s); const w = 0.24, a = 0.35 * Math.sin(s), c = Math.cos(a), d = Math.sin(a), x = q => [u + d * q, v + c * q], z = [y - 1.05, y - 0.06]; for (const f of [1, -1]) P.face([[...x(-w * f), z[0]], [...x(w * f), z[0]], [...x(w * f), z[1]], [...x(-w * f), z[1]]], [c * f * -1, d * f, 0], T4, S('#ffffff', 'singer')); }
  },
  barre(P, light, o) { P.room(light); const v = o.v + 0.14; for (const [a, b] of [[o.u0 + 0.3, 55.2], [57.8, o.u1 - 0.3]]) { for (const h of [0.75, 1.05]) P.bar([a, v, o.y + h], [b, v, o.y + h], 0.045, HAND, 6); for (let u = a + 0.2; u < b; u += 1.5) P.bar([u, v, o.y], [u, v, o.y + 1.05], 0.035, STEEL); for (let u = a; u + 1.35 < b; u += 1.4) { P.box(u - 0.01, u + 1.39, 33.8, 33.83, o.y + 0.15, o.y + 2.25, STEEL, 'v-'); P.face([[u + 0.02, 33.835, o.y + 0.18], [u + 1.36, 33.835, o.y + 0.18], [u + 1.36, 33.835, o.y + 2.22], [u + 0.02, 33.835, o.y + 2.22]], [0, 1, 0], T4, S('#c8d2d2', 'mirror')); } } }
};
// the round columns of the foyers, the slim posts under the lower balcony, the landings and slopes of a few steps
function posts(P, light, list) {
  for (const t of list) {
    if (t.look === 'marble') { const [u, v, r] = t.round, h = t.y1 - t.y0; P.small(u + 0.7, v, t.y0 + 1.6, u * 13); P.turn(u, v, t.y0, [[r * 1.35, 0], [r * 1.35, 0.14], [r * 1.2, 0.2], [r * 1.02, 0.28]], 18, S('#a99c88', 'marble')); P.turn(u, v, t.y0 + 0.28, [[r, 0], [r * 0.94, h - 0.72]], 18, S('#a5907a', 'marble')); P.turn(u, v, t.y1 - 0.44, [[r * 0.95, 0], [r * 1.05, 0.04], [r * 0.98, 0.1], [r * 1.35, 0.3], [r * 1.35, 0.44]], 18, GILT); P.free(); }
    else if (t.look === 'theatre') { const [u, v, r] = t.round; P.small(u, v + 0.5, t.y0 + 2, 1); P.turn(u, v, t.y0, [[r * 1.4, 0], [r * 1.4, 0.1], [r, 0.18], [r, t.y1 - t.y0 - 0.2], [r * 1.7, t.y1 - t.y0]], 12, PEARL); P.free(); }
    else if (t.made && t.plate && (t.u0 === 48.9 || t.u0 === 45.1)) { P.room(light); P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, DECK, 'y-'); }
  }
}
// the walls of the great rooms are not of one colour: [the height, the look from there up]
const BANDS = { hall: [[0, TERRA], [TH[1] - 0.32, S('#b3c9ba')]], concert: [[12.95, S('#8a4334')], [13.42, S('#efece4')]], media: [[4, S('#efece6')]] };
const few = things.filter(t => t.round || t.made && t.plate);
export { BANDS, EXTRA, NOTE, few, flight, posts, sweep, theatre };
void BRASS; void RAIL; void GREEN;
