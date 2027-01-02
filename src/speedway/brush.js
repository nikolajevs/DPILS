import { STUFF } from '../core/stuff.mjs';
import { sh } from '../core/util.js';
import { LMWHITE, lmW } from '../landmarks/core.js';
import { LMT } from '../landmarks/tiles.js';
import { ABC } from '../petera/letters.js';
import { F } from './plan.mjs';

/* ---------- what the stadium is drawn with ----------
   Strokes for the pen of src/petera/shapes.js (Ink) in the frame of the track, heights absolute: the faces of the masonry by the
   plan, the openings in it with their frames and leaves, railings, ribbed sheet, flights of steps, words. */
const T4 = [[0, 0], [1, 0], [1, 1], [0, 1]], SD = [-1, 1], ord = (a, b) => (a < b ? [a, b] : [b, a]);
// what the next strokes are made of: 'paint', 'zinc', 'gloss', … (src/core/stuff.mjs)
const of = (P, kind, draw) => { const was = P.B.stuff; P.B.stuff = STUFF[kind]; draw(); P.B.stuff = was; };
const level = (P, u0, u1, v0, v1, y, k, up = true) => P.face([[u0, v0, y], [u1, v0, y], [u1, v1, y], [u0, v1, y]], [0, 0, up ? 1 : -1], T4, k);
// an upright face across v (ax 'v') or across u, looking towards n
const upright = (P, ax, at, a, b, y0, y1, n, k) => P.face(ax === 'v' ? [[a, at, y0], [b, at, y0], [b, at, y1], [a, at, y1]] : [[at, a, y0], [at, b, y0], [at, b, y1], [at, a, y1]], ax === 'v' ? [0, n, 0] : [n, 0, 0], T4, k);
// the wall p → q, its outer face towards n: what of it the openings of the plan K leave between y0 and y1, d out of it
function clad(P, K, p, q, n, y0, y1, k, d = 0) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = (s, y) => [p[0] + t[0] * s + n[0] * d, p[1] + t[1] * s + n[1] * d, y];
  for (const c of K.faces(p, q, [-n[0], -n[1]], y0, y1)) if (c.s1 - c.s0 > 0.004) P.face([at(c.s0, c.y0), at(c.s1, c.y0), at(c.s1, c.y1), at(c.s0, c.y1)], [...n, 0], T4, k);
}
// sheet with upright ribs, pitch apart, over a flat face from a to b
function ribs(P, ax, at, a, b, y0, y1, n, k, pitch = 0.5, w = 0.05) { upright(P, ax, at, a, b, y0, y1, n, k); const m = Math.max(1, Math.round((b - a) / pitch)), e = sh(k, 0.78); for (let i = 1; i < m; i++) { const c = a + (b - a) * i / m; upright(P, ax, at + n * 0.006, c - w / 2, c + w / 2, y0, y1, n, e); } }
// an opening of the plan as it is seen from outside: at(s, d, y), s along the wall, d into it
/* the picture of the glass or of a door in an opening from afar: a tile of the atlas laid over it, nx × ny times */
function far(det, o, { at, n }, d, name, nx = 1, ny = 1, lit = 1) {
  const t = LMT[name], N = [n[0] * F[2] - n[1] * F[3], 0, n[0] * F[3] + n[1] * F[2]], X = (s, y) => { const [u, v, z] = at(s, d, y), [x, w] = lmW(F, u, v); return [x, z, w]; }, w = o.w / nx, h = (o.y1 - o.y0) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = -o.w / 2 + w * i, b = a + w, y = o.y0 + h * j; det.q(X(a, y), X(b, y), X(b, y + h), X(a, y + h), N, [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, lit); }
}
// the sides, the head and the sill of an opening from the depth d0 to d1
function jambs(P, o, { at, side }, d0, d1, k) { const h = o.w / 2; for (const s of SD) P.face([at(s * h, d0, o.y0), at(s * h, d1, o.y0), at(s * h, d1, o.y1), at(s * h, d0, o.y1)], [-s * side[0], -s * side[1], 0], T4, k); for (const [y, f] of [[o.y0, 1], [o.y1, -1]]) P.face([at(-h, d0, y), at(h, d0, y), at(h, d1, y), at(-h, d1, y)], [0, 0, f], T4, k); }
// a bar or a board of a frame: from s0 to s1, y0 to y1, from the depth d0 to d1
function slat(P, { at, n, side }, s0, s1, y0, y1, k, d0 = -0.03, d1 = 0.09) {
  const q = (a, b, c, e, m) => P.face([a, b, c, e], m, T4, k), N = [...n, 0], M = [-n[0], -n[1], 0], S = [...side, 0], R = [-side[0], -side[1], 0];
  q(at(s0, d0, y0), at(s1, d0, y0), at(s1, d0, y1), at(s0, d0, y1), N); q(at(s0, d1, y0), at(s1, d1, y0), at(s1, d1, y1), at(s0, d1, y1), M);
  q(at(s1, d0, y0), at(s1, d1, y0), at(s1, d1, y1), at(s1, d0, y1), S); q(at(s0, d0, y0), at(s0, d1, y0), at(s0, d1, y1), at(s0, d0, y1), R); q(at(s0, d0, y1), at(s1, d0, y1), at(s1, d1, y1), at(s0, d1, y1), [0, 0, 1]); q(at(s0, d0, y0), at(s1, d0, y0), at(s1, d1, y0), at(s0, d1, y0), [0, 0, -1]);
}
/* a railing between two points [u, v, y] of the floor: posts, a hand rail, gap: the heights of the bars under it */
function railing(P, a, b, k, { up = 1.05, pitch = 1.5, gap = [0.35, 0.7], w = 0.05 } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / pitch)), at = (t, h) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + h]; if (L < 0.02) return;
  for (let i = 0; i <= n; i++) P.bar(at(i / n, -0.05), at(i / n, up), w * 0.9, k); P.bar(at(0, up), at(1, up), w, k); for (const h of gap) P.bar(at(0, h), at(1, h), w * 0.55, k);
}
/* a flight along v or u: n treads from the height y1 at the coordinate c1 down to y0 at c0, across [a, b] */
function flight(P, ax, a, b, c1, c0, y1, y0, n, k, { open = false } = {}) {
  const d = (c0 - c1) / n, h = (y1 - y0) / n, s = Math.sign(c0 - c1);
  for (let i = 0; i < n; i++) { const y = y1 - h * i, p = c1 + d * i, q = ord(p, p + d); if (ax === 'v') { level(P, a, b, ...q, y - h, k); upright(P, 'v', p, a, b, y - h, y, s, sh(k, 0.9)); if (open) level(P, a, b, ...q, y - h - 0.05, sh(k, 0.7), false); } else { level(P, ...q, a, b, y - h, k); upright(P, 'u', p, a, b, y - h, y, s, sh(k, 0.9)); if (open) level(P, ...q, a, b, y - h - 0.05, sh(k, 0.7), false); } }
}
// a word in strokes: at(s, y) a point s metres along the line from its middle, y up
const WIDE = { I: 0.02, Ī: 0.02, L: 0.5, E: 0.54, Ē: 0.54, M: 0.72, W: 0.8, ' ': 0.4 };
const longOf = (text, H, gap = 0.2) => [...text].reduce((s, c) => s + (WIDE[c] ?? 0.62) * H + gap * H, -gap * H);
function word(P, text, at, H, k, th = 0.13 * H) { const gap = 0.2; let s = -longOf(text, H) / 2; for (const c of text) { for (const L of ABC[c] || []) for (let i = 0; i + 1 < L.length; i++) P.bar(at(s + L[i][0] * H, L[i][1] * H), at(s + L[i + 1][0] * H, L[i + 1][1] * H), th, k); s += (WIDE[c] ?? 0.62) * H + gap * H; } }

export { SD, T4, clad, far, flight, jambs, level, longOf, of, ord, railing, ribs, slat, upright, word };
