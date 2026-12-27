import { Pen, TAU } from '../unity/pen.js';
import { faces, voids } from './plan.mjs';

/* ---------- walls with round-headed openings ----------
   Drawn with a pen (src/unity/pen.js) in the frame of the church, for its facade (church.js) and its rooms (inside.js) alike. The
   plan answers where a wall is (faces: rectangles between its openings, each taken as high as the crown of its head);
   what of them the round heads leave is filled here. An opening o: { w, y0, y1, arch: how much its head rises }. */
const SLICES = 12;
// the head of an opening from its left spring to its right one: [[s from its middle, y], …]
const headPts = ({ w, y1, arch }, n = SLICES) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [Math.cos(a) * w / 2, y1 - arch + Math.sin(a) * arch]; });
/* The wall p → q between y0 and y1, the masonry lying towards out; k: its look, or a function of the height; cut: heights and
   step: how far apart along the wall it is cut (for the light worked out at its points) */
function wall(P, p, q, out, y0, y1, k, { cut = [], step = 0 } = {}) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-out[0], -out[1], 0], at = (s, y) => [p[0] + t[0] * s, p[1] + t[1] * s, y], look = typeof k === 'function' ? k : () => k;
  for (const c of faces(p, q, out, y0, y1)) {
    const Y = [c.y0, ...cut.filter(y => y > c.y0 + 0.01 && y < c.y1 - 0.01), c.y1].sort((a, b) => a - b), m = step ? Math.max(1, Math.ceil((c.s1 - c.s0) / step)) : 1; if (c.s1 - c.s0 < 0.004) continue;
    for (let j = 0; j + 1 < Y.length; j++) for (let i = 0; i < m; i++) { const a = c.s0 + (c.s1 - c.s0) * i / m, b = c.s0 + (c.s1 - c.s0) * (i + 1) / m; P.face([at(a, Y[j]), at(b, Y[j]), at(b, Y[j + 1]), at(a, Y[j + 1])], n, [[a, Y[j]], [b, Y[j]], [b, Y[j + 1]], [a, Y[j + 1]]], look((Y[j] + Y[j + 1]) / 2)); }
  }
  for (const a of voids) {
    const o = a.door || a.win; if (!o?.arch || o.ax === null || a.y1 > y1 + 0.01 || a.y0 < y0 - 1) continue;
    const on = a.ring.map(([u, v]) => [(u - p[0]) * t[0] + (v - p[1]) * t[1], Math.abs((u - p[0]) * t[1] - (v - p[1]) * t[0])]).filter(x => x[1] < 0.03).map(x => x[0]); if (on.length < 2) continue;
    const c = (Math.min(...on) + Math.max(...on)) / 2; if (c < 0 || c > L) continue; const H = headPts(o); spandrel(P, H, o.y1, (s, y) => at(c + s, y), n, look(o.y1 - 0.1));
  }
}
function spandrel(P, H, y1, at, n, k) { for (let i = 0; i + 1 < H.length; i++) { const [a, b] = [H[i], H[i + 1]]; P.face([at(...a), at(...b), at(b[0], y1), at(a[0], y1)].filter((_, j) => !(j === 3 && a[1] > y1 - 1e-4 || j === 2 && b[1] > y1 - 1e-4)), n, [a, b, [b[0], y1], [a[0], y1]].filter((_, j) => !(j === 3 && a[1] > y1 - 1e-4 || j === 2 && b[1] > y1 - 1e-4)), k); } }
// what an opening is seen by: at(s, d, y), s along the wall from its middle, d metres into it; side, inn: the ways along it and into it
const place = o => { const n = o.ax === null ? [o.nu, o.nv] : o.ax === 'u' ? [o.n ?? (o.out || 1), 0] : [0, o.n ?? (o.out || 1)], f = o.u != null ? [o.u, o.v] : o.ax === 'u' ? [n[0] > 0 ? o.hi : o.lo, o.c] : [o.c, n[1] > 0 ? o.hi : o.lo], side = [-n[1], n[0]]; return { n, side, at: (s, d, y) => [f[0] + side[0] * s - n[0] * d, f[1] + side[1] * s - n[1] * d, y] }; };
// the sides of an opening from the depth d0 to d1, its head, its sill (none: null)
function reveal(P, o, { at, side }, d0, d1, k, sill = k) {
  const h = o.w / 2, ys = o.y1 - (o.arch || 0), y0 = o.y0, T = [[d0, y0], [d1, y0], [d1, ys], [d0, ys]];
  for (const s of [-1, 1]) P.face([at(s * h, d0, y0), at(s * h, d1, y0), at(s * h, d1, ys), at(s * h, d0, ys)], [-s * side[0], -s * side[1], 0], T, k);
  if (sill) P.face([at(-h, d0, y0), at(h, d0, y0), at(h, d1, y0), at(-h, d1, y0)], [0, 0, 1], [[-h, d0], [h, d0], [h, d1], [-h, d1]], sill);
  if (!o.arch) { P.face([at(-h, d0, ys), at(h, d0, ys), at(h, d1, ys), at(-h, d1, ys)], [0, 0, -1], [[-h, d0], [h, d0], [h, d1], [-h, d1]], k); return; }
  const H = headPts(o), N = H.map(([s, y]) => { const a = s / (h * h), b = (y - ys) / (o.arch * o.arch), l = Math.hypot(a, b) || 1; return [-side[0] * a / l, -side[1] * a / l, -b / l]; });
  for (let i = 0; i + 1 < H.length; i++) { const [a, b] = [H[i], H[i + 1]]; P.face([at(a[0], d0, a[1]), at(b[0], d0, b[1]), at(b[0], d1, b[1]), at(a[0], d1, a[1])], [N[i], N[i + 1], N[i + 1], N[i]], [[i * 0.1, d0], [i * 0.1 + 0.1, d0], [i * 0.1 + 0.1, d1], [i * 0.1, d1]], k); }
}
// a moulding round an opening: w wide, standing d out of the wall at the depth d0; from the height foot up
function trim(P, o, { at, side, n }, w, d, k, { d0 = 0, foot = o.y0 } = {}) {
  const h = o.w / 2, ys = o.y1 - (o.arch || 0), In = o.arch ? headPts(o) : [[-h, ys], [h, ys]], Out = o.arch ? headPts({ w: o.w + 2 * w, y1: o.y1 + w, arch: o.arch + w }) : [[-h - w, ys + w], [h + w, ys + w]], N = [...n, 0];
  const A = [[-h, foot], ...In, [h, foot]], B = [[-h - w, foot], ...Out, [h + w, foot]];
  for (let i = 0; i + 1 < A.length; i++) {
    const [a, b, c, e] = [A[i], A[i + 1], B[i + 1], B[i]], T = [a, b, c, e]; P.face([a, b, c, e].map(([s, y]) => at(s, d0 - d, y)), N, T, k);
    const rim = (p, q, w1) => { const x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y) || 1; P.face([at(p[0], d0 - d, p[1]), at(q[0], d0 - d, q[1]), at(q[0], d0, q[1]), at(p[0], d0, p[1])], [side[0] * -y / l * w1, side[1] * -y / l * w1, x / l * w1], [[0, 0], [l, 0], [l, d], [0, d]], k); }; rim(e, c, 1); rim(a, b, -1);
  }
}
/* A round wall: r from (cu, cv), from the angle a0 to a1, y0 … y1, seen from outside (way 1) or from within (−1); ops: the
   openings in it, { a: the angle of the middle, w, y0, y1, arch } */
function roundWall(P, { cu, cv, r, a0, a1, y0, y1, way = 1, ops = [], step = 0.16, cut = [] }, k) {
  const A = new Set(); for (let i = 0, n = Math.max(1, Math.round((a1 - a0) / step)); i <= n; i++) A.add(a0 + (a1 - a0) * i / n);
  const list = ops.map(o => { const H = headPts(o).map(([s, y]) => [o.a + Math.asin(s / r), y]); return { o, H }; }); for (const { H } of list) { for (const x of [...A]) if (x > H[0][0] && x < H[SLICES][0]) A.delete(x); for (const [x] of H) A.add(x); }
  const X = [...A].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 1e-4), pt = (a, y) => [cu + r * Math.cos(a), cv + r * Math.sin(a), y], nr = a => [way * Math.cos(a), way * Math.sin(a), 0];
  const quad = (a, b, ya, yb, yc, yd) => { if (Math.max(yc - yb, yd - ya) < 1e-3) return; P.face([pt(a, ya), pt(b, yb), pt(b, yc), pt(a, yd)], [nr(a), nr(b), nr(b), nr(a)], [[a * r, ya], [b * r, yb], [b * r, yc], [a * r, yd]], k); };
  const Y = [y0, ...cut, y1], strip = (a, b, lo, hi) => { const Z = [lo, ...Y.filter(y => y > lo + 0.02 && y < hi - 0.02), hi]; for (let i = 0; i + 1 < Z.length; i++) quad(a, b, Z[i], Z[i], Z[i + 1], Z[i + 1]); };
  for (let i = 0; i + 1 < X.length; i++) {
    const a = X[i], b = X[i + 1], m = (a + b) / 2, e = list.find(({ H }) => m > H[0][0] && m < H[SLICES][0]); if (!e) { strip(a, b, y0, y1); continue; }
    const j = Math.max(0, e.H.findIndex(h => h[0] > m) - 1), top = Math.max(e.H[j][1], e.H[j + 1][1]); strip(a, b, y0, e.o.y0); quad(a, b, e.H[j][1], e.H[j + 1][1], top, top); strip(a, b, top, y1);
  }
}
// a surface over two parameters: at(i, j) → [[u, v, y], normal], n × m cells
function sheet(P, n, m, at, k) {
  const G = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => at(i / n, j / m)));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const Q = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]].filter((x, h, l) => { const y = l[(h + 1) % 4]; return Math.hypot(x[0][0] - y[0][0], x[0][1] - y[0][1], x[0][2] - y[0][2]) > 1e-4; }); if (Q.length > 2) P.face(Q.map(x => x[0]), Q.map(x => x[1]), Q.map(x => x[2] || [x[0][0], x[0][1]]), typeof k === 'function' ? k(i, j) : k); }
}
// a moulding drawn along a line of points [u, v] (closed: a ring): prof [[out, y], …] from its foot up, out to the right of the way it goes
function moulding(P, line, prof, k, closed = false) {
  const n = line.length, seg = closed ? n : n - 1, D = Array.from({ length: seg }, (_, i) => { const p = line[i], q = line[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const mitre = i => { const a = D[closed ? (i + seg - 1) % seg : Math.max(0, i - 1)], b = D[closed ? i % seg : Math.min(seg - 1, i)], c = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / c, (a[1] + b[1]) / c]; }, M = line.map((_, i) => mitre(i)), pt = (i, [o, y]) => [line[i][0] + M[i][0] * o, line[i][1] + M[i][1] * o, y]; let s = 0;
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % n, L = Math.hypot(line[j][0] - line[i][0], line[j][1] - line[i][1]);
    for (let h = 0; h + 1 < prof.length; h++) { const [a, b] = [prof[h], prof[h + 1]], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (l < 1e-4) continue; P.face([pt(i, a), pt(j, a), pt(j, b), pt(i, b)], [D[i][0] * y / l, D[i][1] * y / l, -x / l], [[s, a[1]], [s + L, a[1]], [s + L, b[1]], [s, b[1]]], k); }
    s += L;
  }
  if (!closed) for (const [i, w] of [[0, -1], [n - 1, 1]]) { const d = D[i ? seg - 1 : 0]; P.face([...prof.map(q => pt(i, q)), pt(i, [0, prof[prof.length - 1][1]]), pt(i, [0, prof[0][1]])], [-d[1] * w, d[0] * w, 0], [...prof.map(q => q), [0, 1], [0, 0]], k); }
}
/* A plain wall that is not in the plan, or a blind arch in one: from s0 to s1 along it, its openings ops { s: the middle, w, y0, y1, arch };
   at as that of place */
function panel(P, { at, n }, s0, s1, y0, y1, ops, k) {
  const N = [...n, 0], quad = (a, b, lo, hi) => { if (b - a > 1e-3 && hi - lo > 1e-3) P.face([at(a, 0, lo), at(b, 0, lo), at(b, 0, hi), at(a, 0, hi)], N, [[a, lo], [b, lo], [b, hi], [a, hi]], k); }; let s = s0;
  for (const o of [...ops].sort((a, b) => a.s - b.s)) { const a = o.s - o.w / 2, b = o.s + o.w / 2; quad(s, a, y0, y1); quad(a, b, y0, o.y0); quad(a, b, o.y1, y1); if (o.arch) spandrel(P, headPts(o), o.y1, (x, y) => at(o.s + x, 0, y), N, k); s = b; }
  quad(s, s1, y0, y1);
}
/* The pen of the outside: the same shapes in colours ([r, g, b]) on a builder of the landmarks (K.plain) */
class Ink extends Pen {
  vert(p, n, k) {
    const o = this.o, [u, v, y] = o ? [o.u + p[0] * o.c - p[1] * o.s, o.v + p[0] * o.s + p[1] * o.c, o.y + p[2]] : p, m = o ? [n[0] * o.c - n[1] * o.s, n[0] * o.s + n[1] * o.c, n[2]] : n, F = this.F;
    return this.B.vert(F[0] + u * F[2] - v * F[3], y, F[1] + u * F[3] + v * F[2], m[0] * F[2] - m[1] * F[3], m[2], m[0] * F[3] + m[1] * F[2], k);
  }
}

export { Ink, TAU, headPts, moulding, panel, place, reveal, roundWall, sheet, spandrel, trim, wall };
