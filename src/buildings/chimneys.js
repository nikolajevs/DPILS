import { KIT } from './kit.js';
import { PB, edgeN, hb, pick, rnd, sh } from '../core/util.js';

/* ---------- chimneys ----------
   After the street photographs (Mapillary 2016–2024): the brick chimney of a private house, red or cream, about half a
   metre across, a course or two set out under its top, the older ones rendered with the brick showing through; a sheet
   hood on four legs over some, a few cased in sheet steel or replaced by a steel flue. The houses of three to five
   storeys carry long stacks of many flues along the ridge.
   A pen of kit.js stands on the axis of the ridge: s along it, d across it (down the slope the chimney stands on), y
   up. K draws what the roofs show from afar, N the mouths of the flues, the legs of the hood, the flashing, an aerial. */
const RED = PB(['#a8513c', '#b05a42', '#96473a', '#a55f49']), CREAM = PB(['#dccfae', '#d3c5a4', '#e0d6bd']);
const WASH = PB(['#dcd8ce', '#cfc9bc', '#d9cfb8', '#bfbab0']), TIN = PB(['#9aa0a3', '#8b8f91', '#5a3a30', '#44494c', '#6f3b30']);
const SOOT = hb('#191715'), MORTAR = hb('#8f8b84'), STEEL = hb('#a9aeb1'), RUST = hb('#6d5a4e');
const COURSE = 1 / 14, BRICK = [2, 1];   // the courses of the atlas: 14 to a metre
const course = y => Math.round(y / COURSE) * COURSE;

/* One chimney, its middle at (s, d) of the pen; a, b half its size along and across the ridge; roof(d) the height of the
   roof under a point d across it; top: where it ends; flues how many mouths side by side */
function chimney(K, N, o) {
  const { id, s, d, a, b, roof, top, flues = 1 } = o, r = k => rnd(id, 400 + k), big = flues > 2;
  const k = r(0), y0 = Math.min(roof(d - b), roof(d + b)) - 0.25;
  if (!big && k > 0.955) return flue(K, N, s, d, y0, top + 0.25, r(1));
  const cased = !big && k > 0.88, washed = !cased && k > (big ? 0.45 : 0.68);
  const piece = washed ? KIT.render : KIT.brick, c = washed ? pick(WASH, id, 401) : r(2) < (big ? 0.72 : 0.6) ? pick(RED, id, 401) : pick(CREAM, id, 401), u = r(3), v = -y0 % 1;
  const box = (p, e, h0, h1, f) => p.box(s - a - e, s + a + e, d - b - e, d + b + e, h0, h1, f, BRICK, u, v + h0 - y0);
  if (cased) {   // in sheet steel, its joints upright
    const t = pick(TIN, id, 402);
    K.use(KIT.sheet, t); K.box(s - a, s + a, d - b, d + b, y0, top - 0.06, 'FBLR', [2, top - y0 + 0.3], u, 0.02);
    K.plain(sh(t, 0.9), 0.5, 0.3).box(s - a - 0.05, s + a + 0.05, d - b - 0.05, d + b + 0.05, top - 0.07, top, 'FBLRTD');
  } else {
    // the shaft, the courses set out, the last of them drawn in again
    const two = big || r(4) < 0.6, n1 = 2 * COURSE, y2 = top - (r(5) < 0.7 ? 2 : 3) * COURSE, y1 = y2 - n1, e = big ? 0.065 : 0.045;
    K.use(piece, c); box(K, 0, y0, two ? y1 - COURSE : y1, 'FBLR');
    if (two) box(K, e * 0.5, y1 - COURSE, y1, 'FBLRD');
    box(K, e, y1, y2, 'FBLRTD'); box(K, two ? e * 0.2 : 0, y2, top, 'FBLR');
    K.plain(MORTAR, 0.9).top(s - a, s + a, d - b, d + b, top);
  }
  // a hood: a sheet bent over the mouths, or a little roof of four slopes
  const hood = r(6) < (big ? 0.12 : 0.34), lift = 0.2, ho = 0.07, hy = top + lift, hc = pick(TIN, id, 403);
  if (hood) {
    const A = a + ho, B = b + ho, py = hy + Math.min(A, B) * 0.62, rr = Math.max(0, A - B), E = [[s - A, d - B, hy], [s + A, d - B, hy], [s + A, d + B, hy], [s - A, d + B, hy]], R0 = [s - rr, d, py], R1 = [s + rr, d, py], q = 0.62 / Math.hypot(0.62, 1), w = 1 / Math.hypot(0.62, 1);
    K.plain(hc, 0.45, 0.35);
    K.quad(E[3], E[2], R1, R0, [0, q, w]); K.quad(E[1], E[0], R0, R1, [0, -q, w]);
    K.tri(E[2], E[1], R1, [q, 0, w]); K.tri(E[0], E[3], R0, [-q, 0, w]);
    K.plain(sh(hc, 0.45), 0.8).under(s - A, s + A, d - B, d + B, hy);
  }
  if (N.off) return;
  if (hood) { N.plain(sh(hc, 0.7), 0.5, 0.3); for (const i of [-1, 1]) for (const j of [-1, 1]) N.box(s + i * (a - 0.03) - 0.012, s + i * (a - 0.03) + 0.012, d + j * (b - 0.03) - 0.012, d + j * (b - 0.03) + 0.012, top, hy + 0.01, 'FBLR'); }
  // the mouths of the flues in the mortar of the top
  const fw = Math.min(0.075, a / flues - 0.045), fb = Math.min(0.085, b - 0.09);
  N.plain(SOOT, 0.95);
  for (let i = 0; i < flues; i++) { const c0 = s - a + (i + 0.5) * 2 * a / flues; N.top(c0 - fw, c0 + fw, d - fb, d + fb, top + 0.006); }
  if (big && !hood) for (let i = 0; i < flues; i++) if (rnd(id * 7 + i, 420) < 0.35) {   // a clay or a steel pot on some
    const c0 = s - a + (i + 0.5) * 2 * a / flues, h = 0.22 + 0.25 * rnd(id * 7 + i, 421), steel = rnd(id * 7 + i, 422) < 0.5;
    N.plain(steel ? STEEL : RED[1], steel ? 0.4 : 0.85, steel ? 0.6 : 0).pipe(c0, d, top, top + h, 0.085, 0.075, 8); N.plain(SOOT, 0.95).pipe(c0, d, top + h - 0.01, top + h, 0.07, 0.002, 8);
  }
  // the flashing round its foot: a strip of sheet up the brick, stepping down the slope with the roof
  const fl = sh(hc, 0.9), e = 0.012, up = 0.13, side = (x, sg) => {
    const P = [[x, d - b - e, roof(d - b) - 0.03], [x, d + b + e, roof(d + b) - 0.03]], lo = Math.abs(d) < b;   // astride the ridge: up to its line and down again
    const cut = lo ? [P[0], [x, 0, roof(0) - 0.03], P[1]] : P;
    for (let i = 0; i + 1 < cut.length; i++) { const p = cut[i], q = cut[i + 1], A = [p, q, [q[0], q[1], q[2] + up], [p[0], p[1], p[2] + up]]; if (sg < 0) N.quad(A[0], A[1], A[2], A[3], [-1, 0, 0]); else N.quad(A[1], A[0], A[3], A[2], [1, 0, 0]); }
  };
  N.plain(fl, 0.5, 0.3); side(s - a - e, -1); side(s + a + e, 1);
  N.front(s - a - e, s + a + e, roof(d + b) - 0.03, roof(d + b) + up, d + b + e); N.back(s - a - e, s + a + e, roof(d - b) - 0.03, roof(d - b) + up, d - b - e);
  if (!big && r(8) < 0.16) aerial(N, s + a + 0.03, d, top - 0.75, 1.9 + 1.3 * r(9), r(10));
}

// a steel flue in place of the brick, with its rain cap
function flue(K, N, s, d, y0, top, k) {
  const R = 0.1 + 0.03 * k;
  K.plain(STEEL, 0.32, 0.85).pipe(s, d, y0, top, R, R, 8, true);
  if (N.off) return;
  N.plain(sh(STEEL, 0.8), 0.4, 0.7).pipe(s, d, top + 0.13, top + 0.22, R + 0.06, 0.01, 8); N.pipe(s, d, top - 0.06, top - 0.02, R + 0.012, R + 0.012, 8);
  for (const i of [-1, 1]) N.box(s + i * R * 0.7 - 0.006, s + i * R * 0.7 + 0.006, d - 0.01, d + 0.01, top, top + 0.15, 'FBLR');
  N.plain(TIN[1], 0.6, 0.3).pipe(s, d, y0 + 0.2, y0 + 0.42, R + 0.16, R + 0.01, 8);
}

/* A television aerial: a mast tied to the chimney, one or two booms with their rods (after the photographs: turned to
   the mast at Višķi in the north) */
function aerial(N, s, d, y, h, k) {
  const top = y + h, t = k * 6.283, c = Math.cos(t), e = Math.sin(t), P = (l, m, up) => [s + c * l - e * m, d + e * l + c * m, up];
  N.plain(RUST, 0.6, 0.3).bar([s, d, y], [s, d, top], 0.034);
  N.plain(STEEL, 0.45, 0.5);
  const boom = (yb, l, n, w0) => { N.bar(P(-l * 0.35, 0, yb), P(l * 0.65, 0, yb), 0.018); for (let i = 0; i < n; i++) { const x = l * (-0.33 + 0.96 * i / (n - 1)), w = w0 * (1 - 0.35 * i / n); N.bar(P(x, -w, yb), P(x, w, yb), 0.011); } };
  boom(top - 0.08, 1.25, 8, 0.2); if (k > 0.45) boom(top - 0.62, 0.95, 4, 0.62);
}

/* The chimneys of a private house of one or two storeys: o the box of its roof (cx, cz, ux, uz along the ridge), len the
   half length of the ridge, yR its height, tp the pitch */
function houseChimneys(K, N, { id, o, yR, tp, len }) {
  const n = len > 2.2 && rnd(id, 12) >= 0.5 ? 2 : 1, roof = d => yR - Math.abs(d) * tp;
  K.on(o.cx, o.cz, -o.uz, o.ux); N.on(o.cx, o.cz, -o.uz, o.ux);
  let s0 = 1e9;
  for (let c = 0; c < n; c++) {
    let s = (rnd(id, 13 + c) - 0.5) * 1.2 * len; if (Math.abs(s - s0) < 1.2) s = s0 + (s0 > 0 ? -1.4 : 1.4); s0 = s;
    const wide = rnd(id, 410 + c) < 0.35;
    chimney(K, N, { id: id * 3 + c, s, d: 0.3, a: wide ? 0.38 : 0.26, b: 0.26, roof, top: course(yR + 0.75 + 0.35 * rnd(id, 412 + c)), flues: wide ? 2 : 1 });
  }
}

/* The stacks of a town house of three storeys and more: long ones astride the ridge, one for every twelve metres or so */
function houseStacks(K, N, { id, o, yR, tp, len }) {
  const n = Math.max(1, Math.min(6, Math.round(2 * len / 12))), roof = d => yR - Math.abs(d) * tp;
  K.on(o.cx, o.cz, -o.uz, o.ux); N.on(o.cx, o.cz, -o.uz, o.ux);
  for (let c = 0; c < n; c++) stack(K, N, id * 5 + c, ((c + 0.5) / n * 2 - 1) * len + (n > 1 ? (rnd(id * 5 + c, 431) - 0.5) * 2 : 0), (rnd(id * 5 + c, 432) - 0.5) * 1.6, roof, yR, id);
}
function stack(K, N, key, s, d, roof, yR, id) {
  const flues = 3 + Math.floor(rnd(key, 430) * 4);
  chimney(K, N, { id: id * 5 + 2, s, d, a: flues * 0.15 + 0.06, b: 0.29, roof, top: course(yR + 0.8 + 0.3 * rnd(id, 433)), flues });
}

/* On a roof whose outline is no rectangle: its slopes rise to a level top (ring, y), and the chimneys stand on it by its
   longest sides */
function insetChimneys(K, N, { id, ring, y, big }) {
  const n = ring.length >> 1, E = []; for (let i = 0; i < n; i++) E.push([i, edgeN(ring, i)]);
  E.sort((p, q) => q[1][2] - p[1][2]);
  const many = Math.min(E.length, big ? 3 : rnd(id, 12) < 0.6 ? 1 : 2), roof = () => y;
  for (let c = 0; c < many; c++) {
    const [i, [nx, nz, L]] = E[c]; if (c && L < (big ? 7 : 4) || L < 1.2) break;
    const t = 0.3 + 0.4 * rnd(id, 440 + c), j = (i + 1) % n, x = ring[2 * i] * (1 - t) + ring[2 * j] * t, z = ring[2 * i + 1] * (1 - t) + ring[2 * j + 1] * t;
    K.on(x, z, nx, nz); N.on(x, z, nx, nz);
    if (big) stack(K, N, id * 5 + c, 0, -0.5, roof, y, id);
    else chimney(K, N, { id: id * 3 + c, s: 0, d: -0.35, a: 0.26, b: 0.26, roof, top: course(y + 0.9 + 0.35 * rnd(id, 412 + c)) });
  }
}

export { houseChimneys, houseStacks, insetChimneys };
