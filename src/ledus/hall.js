import { STATE } from '../core/state.js';
import { STUFF } from '../core/stuff.mjs';
import { hb, sh } from '../core/util.js';
import { LMWHITE, lmW } from '../landmarks/core.js';
import { LMT } from '../landmarks/tiles.js';
import { ABC } from '../petera/letters.js';
import { Ink, place, sheet } from '../petera/shapes.js';
import { addLight } from '../world/lamp-light.js';
import { levelled } from '../world/terrain.js';
import { ledusBeside } from './house.js';
import { AU, AV, BAY, BAYS, BAY_ROOF, BF, BU, BV, BW, CA, CR, CURVE, CV, DEEP, F, FL, GLASS, HU, HV, IN, LOW, LOW_ROOF, PYRAMID, SD, STAIR, UP, doors, faces, gable, lerp, onCurve, rails, wins } from './plan.mjs';

/* ---------- the ice hall from outside ----------
   Drawn with the pen of its rooms (src/petera/shapes.js Ink) in the frame of its plan (plan.mjs), heights absolute, by photographs (Mapillary
   2020–2021, visitdaugavpils.lv, the press): the curved glass front in silver bars under a dark red ribbed fascia, its glass
   canopies on red brackets, the crimson letters on posts over it; the two wings of grey corrugated sheet with strips of glass
   round their corners; behind them the red arch of the gable with its blue window and the pyramid of glass before it; glass
   bays in red bars at the sides; the long walls in four bands, grey, brick red, dark grey and white, with red posts; the red
   steel stairs under curved canopies. The glass is that of the plan: near the eye it stands in inside.js, here is its picture
   from afar (K.far). */
const SILVER = hb('#d3d7d8'), GREY = hb('#66696d'), DARK = hb('#4d5055'), LIGHT = hb('#cfd2d4'), RED = hb('#77302b'), ROD = hb('#6a2325'), WINE = hb('#561a24'), PINK = hb('#8a2344'), PLINTH = hb('#8d8f8f'), ROOF = hb('#8b8f92'), TAR = hb('#56585a'), STEEL = hb('#a9adaf'), GLASS_D = hb('#25403f'), PANEL = hb('#dfe1e1'), SHEET = hb('#b5b1a4');
const T4 = [[0, 0], [1, 0], [1, 1], [0, 1]], BASE = 0.55, ord = (a, b) => (a < b ? [a, b] : [b, a]);
const POSTS = [0.15, 6.3, 12.6, 18.9, 25.2, 31.5, 37.8, 44.1, 50.4, 56.7, 63, 70.45];   // the red posts of the long walls
const BANDS = [[BASE, 1.75, PLINTH], [1.75, 3.2, RED], [3.2, 6.2, DARK], [6.2, 9.3, LIGHT]];

const of = (P, kind, draw) => { const was = P.B.stuff; P.B.stuff = STUFF[kind]; draw(); P.B.stuff = was; };
/* the picture of the glass or of a door in an opening from afar: a tile of the atlas laid over it, nx × ny times */
function far(K, o, { at, n }, d, name, nx = 1, ny = 1, lit = 1, det = K.far) {
  const t = LMT[name], N = [n[0] * F[2] - n[1] * F[3], 0, n[0] * F[3] + n[1] * F[2]], X = (s, y) => { const [u, v, z] = at(s, d, y), [x, w] = lmW(F, u, v); return [x, z, w]; }, w = o.w / nx, h = (o.y1 - o.y0) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = -o.w / 2 + w * i, b = a + w, y = o.y0 + h * j; det.q(X(a, y), X(b, y), X(b, y + h), X(a, y + h), N, [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, lit); }
}
// the wall p → q, its outer face towards n: what of it the openings leave between y0 and y1
function clad(P, p, q, n, y0, y1, k, d = 0) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = (s, y) => [p[0] + t[0] * s + n[0] * d, p[1] + t[1] * s + n[1] * d, y];
  for (const c of faces(p, q, [-n[0], -n[1]], y0, y1)) if (c.s1 - c.s0 > 0.004) P.face([at(c.s0, c.y0), at(c.s1, c.y0), at(c.s1, c.y1), at(c.s0, c.y1)], [...n, 0], [[c.s0, c.y0], [c.s1, c.y0], [c.s1, c.y1], [c.s0, c.y1]], k);
}
// corrugated sheet: the wall with the shade under each of its level ribs
function ribbed(P, p, q, n, y0, y1, k) { clad(P, p, q, n, y0, y1, k); for (let y = Math.ceil(y0 / 0.22) * 0.22 + 0.05; y < y1 - 0.06; y += 0.22) clad(P, p, q, n, y, y + 0.055, sh(k, 0.74), 0.006); }
// the sides of an opening down to its glass or through the wall
function jambs(P, o, { at, side }, d0, d1, k) { const h = o.w / 2; for (const s of SD) P.face([at(s * h, d0, o.y0), at(s * h, d1, o.y0), at(s * h, d1, o.y1), at(s * h, d0, o.y1)], [-s * side[0], -s * side[1], 0], T4, k); for (const [y, f] of [[o.y0, 1], [o.y1, -1]]) P.face([at(-h, d0, y), at(h, d0, y), at(h, d1, y), at(-h, d1, y)], [0, 0, f], T4, k); }
// a level or an upright bar of a frame: from s0 to s1, y0 to y1, standing out of the glass by e on either side
function slat(P, { at, n, side }, s0, s1, y0, y1, k, d0 = -0.03, d1 = DEEP + 0.07) {
  const q = (a, b, c, e, m) => P.face([a, b, c, e], m, T4, k), N = [...n, 0], M = [-n[0], -n[1], 0], S = [...side, 0], R = [-side[0], -side[1], 0];
  q(at(s0, d0, y0), at(s1, d0, y0), at(s1, d0, y1), at(s0, d0, y1), N); q(at(s0, d1, y0), at(s1, d1, y0), at(s1, d1, y1), at(s0, d1, y1), M);
  q(at(s1, d0, y0), at(s1, d1, y0), at(s1, d1, y1), at(s1, d0, y1), S); q(at(s0, d0, y0), at(s0, d1, y0), at(s0, d1, y1), at(s0, d0, y1), R); q(at(s0, d0, y1), at(s1, d0, y1), at(s1, d1, y1), at(s0, d1, y1), [0, 0, 1]); q(at(s0, d0, y0), at(s1, d0, y0), at(s1, d1, y0), at(s0, d1, y0), [0, 0, -1]);
}
const LOOK = { front: [SILVER, 0.045, 'lhPane'], corner: [SILVER, 0.06, 'lhPane'], bay: [ROD, 0.05, 'lhRed'], gable: [hb('#c9dbe2'), 0.04, 'lhBlue'] };
function windows(P, K) {
  for (const w of wins) {
    const X = place(w), [k, e, tile] = LOOK[w.look], [nx, ny] = w.grid, h = w.w / 2; if (w.look !== 'front') jambs(P, w, X, 0, DEEP, k);
    of(P, 'paint', () => {
      for (const s of SD) slat(P, X, ...ord(s * h, s * (h - e)), w.y0, w.y1, k); for (let i = 1; i < nx; i++) { const s = -h + w.w * i / nx; slat(P, X, s - e / 2, s + e / 2, w.y0, w.y1, k); }
      for (let j = 0; j <= ny; j++) { const y = w.y0 + (w.y1 - w.y0) * j / ny; slat(P, X, -h + e, h - e, Math.max(w.y0, y - e / 2), Math.min(w.y1, y + e / 2), k); }
    });
    far(K, w, X, DEEP - 0.01, tile, nx, ny);
  }
}

/* ---- the doors: their leaves stand open ---- */
function openings(P, K) {
  for (const d of doors) {
    if (!d.out) continue; const X = place(d), { at } = X, h = d.w / 2, y = d.y0, T = d.hi - d.lo;
    if (d.leaf === 'front') {
      of(P, 'paint', () => {
        for (const s of SD) { slat(P, X, ...ord(s * (h + 0.06), s * h), y - 0.1, d.y1 + 0.06, ROD, -0.05, T); } slat(P, X, -h - 0.06, h + 0.06, d.y1, d.y1 + 0.07, ROD, -0.05, T);
        for (const s of SD) { const D = h - 0.02, L = (q0, q1, y0, y1, k = ROD, e = 0.045) => { const a = s * (h - 0.01), b = s * (h - 0.01 - e), A = [at(a, -q0, y0), at(a, -q1, y0), at(a, -q1, y1), at(a, -q0, y1)], B = [at(b, -q0, y0), at(b, -q1, y0), at(b, -q1, y1), at(b, -q0, y1)], m = X.side.map(x => x * s); P.face(A, [...m, 0], T4, k); P.face(B, [-m[0], -m[1], 0], T4, k); for (const [i, j, n] of [[0, 1, [0, 0, -1]], [1, 2, [...X.n, 0]], [2, 3, [0, 0, 1]], [3, 0, [-X.n[0], -X.n[1], 0]]]) P.face([A[i], A[j], B[j], B[i]], n, T4, k); };
          L(0.05, 0.16, y + 0.03, d.y1 - 0.03); L(D - 0.11, D, y + 0.03, d.y1 - 0.03); L(0.16, D - 0.11, y + 0.03, y + 0.2); L(0.16, D - 0.11, d.y1 - 0.15, d.y1 - 0.03); L(0.2, D - 0.15, y + 1.42, y + 1.72, PANEL, 0.03); P.bar(at(s * (h - 0.1), -D + 0.16, y + 0.9), at(s * (h - 0.1), -D + 0.16, y + 1.3), 0.035, STEEL, 6); }
      });
      far(K, d, X, 0.02, 'lhDoor', 2, 1); const [x, z] = lmW(F, ...at(0, -1.2, 0).slice(0, 2)); addLight(x, 4.4, z, 2);
    } else if (d.leaf === 'street' || d.leaf === 'red' || d.leaf === 'steel') {
      const two = d.w > 1.4, k = d.leaf === 'steel' ? GREY : d.leaf === 'red' ? ROD : PANEL, lw = (two ? h : d.w) - 0.02; jambs(P, d, X, 0, T, LIGHT);
      of(P, 'paint', () => {
        const f = d.leaf === 'street' ? PANEL : ROD; for (const s of SD) slat(P, X, ...ord(s * h, s * (h + 0.12)), y, d.y1 + 0.12, f, -0.05, 0); slat(P, X, -h, h, d.y1, d.y1 + 0.12, f, -0.05, 0);
        for (const s of two ? SD : [1]) { const a = s * (h + 0.14), b = s * (h + 0.14 + lw); slat(P, X, ...ord(a, b), y + 0.02, d.y1 - 0.02, k, -0.1, -0.055); if (d.leaf === 'street') for (const [y0, y1] of [[0.04, 0.14], [0.86, 1.0], [1.98, 2.1]]) slat(P, X, ...ord(a, b), y + y0, y + y1, WINE, -0.108, -0.1); if (d.leaf === 'street') for (const q of [a, b - s * 0.1]) slat(P, X, ...ord(q, q + s * 0.1), y + 0.04, y + 2.1, WINE, -0.109, -0.1); P.bar(at(b - s * 0.14, -0.16, y + 0.95), at(b - s * 0.14, -0.16, y + 1.2), 0.03, STEEL, 6); }
      });
      if (d.leaf === 'street') far(K, d, X, 0.1, 'lhLeaf', 2, 1, 0); const [u, v] = at(-h - 0.5, -0.12, 0); if (d.leaf === 'street') { P.turn(u, v, d.y1 + 0.1, [[0, 0], [0.11, 0.05], [0.14, 0.14], [0.1, 0.24], [0, 0.28]], 8, PANEL); const [x, z] = lmW(F, ...at(-h - 0.5, -0.3, 0).slice(0, 2)); addLight(x, d.y1 + 0.2, z, 2); }
    } else { jambs(P, d, X, 0, T, GREY); of(P, 'zinc', () => slat(P, X, -h - 0.1, h + 0.1, d.y1, d.y1 + 0.42, sh(GREY, 1.1), -0.22, 0)); far(K, d, X, 0.14, 'lhRoll', 1, 1, 0); }
  }
}

/* ---- the curved front: its foot, the fascia, the canopies, the letters ---- */
function front(P, K) {
  const ang = s => -CA + 2 * CA * s / BAYS;
  for (const b of BAY) {   // the bay is a flat pane between two corners
    const X = { n: [b.nu, b.nv], side: [-b.nv, b.nu], at: (s, d, y) => [...b.at(s, d), y] }, h = b.w / 2; slat(P, X, -h, h, BASE, GLASS[0], hb('#77797a'), 0, 0.3); slat(P, X, -h, h, GLASS[1], CURVE - 0.02, WINE, 0, 0.3);
    const e = h + 0.016; P.face([X.at(-e, -0.22, GLASS[1] + 0.02), X.at(e, -0.22, GLASS[1] + 0.02), X.at(e, -0.22, CURVE + 0.08), X.at(-e, -0.22, CURVE + 0.08)], [...X.n, 0], T4, WINE); P.face([X.at(-e, -0.22, GLASS[1] + 0.02), X.at(e, -0.22, GLASS[1] + 0.02), X.at(h, 0, GLASS[1] + 0.02), X.at(-h, 0, GLASS[1] + 0.02)], [0, 0, -1], T4, sh(WINE, 0.7)); P.face([X.at(-e, -0.22, CURVE + 0.08), X.at(e, -0.22, CURVE + 0.08), X.at(h, 0.3, CURVE + 0.08), X.at(-h, 0.3, CURVE + 0.08)], [0, 0, 1], T4, sh(WINE, 1.15));
    for (let s = -h + 0.1; s < h; s += 0.2) P.face([X.at(s, -0.225, GLASS[1] + 0.02), X.at(s + 0.07, -0.225, GLASS[1] + 0.02), X.at(s + 0.07, -0.225, CURVE + 0.08), X.at(s, -0.225, CURVE + 0.08)], [...X.n, 0], T4, sh(WINE, 1.3));
  }
  for (const s of SD) { const [u0] = onCurve(CA), v = CV * s, X = { n: [0, s], side: [-s, 0], at: (q, d, y) => [(u0 + BF) / 2 - s * q, v - s * d, y] }, h = (BF - u0) / 2; slat(P, X, -h, h, BASE, GLASS[0], hb('#77797a'), 0, 0.3); slat(P, X, -h - (s > 0 ? 0 : 0.2), h + (s > 0 ? 0.2 : 0), GLASS[1], CURVE + 0.08, WINE, -0.22, 0.3); }
  of(P, 'paint', () => { for (let i = 0; i <= BAYS; i++) { const a = ang(i), [u, v] = onCurve(a, CR + 0.01); P.bar([u, v, GLASS[0]], [u, v, GLASS[1]], i % 5 ? 0.09 : 0.16, SILVER, 6); } });
  // the roof behind the fascia
  { const R = Array.from({ length: BAYS + 1 }, (_, i) => onCurve(ang(i), CR - 0.28)), y = CURVE - 0.06; for (let i = 0; i < BAYS; i++) P.face([[...R[i], y], [...R[i + 1], y], [BF, R[i + 1][1], y], [BF, R[i][1], y]], [0, 0, 1], T4, TAR); }
  // the canopies: plates of glass on red brackets under the second row of panes from the top
  for (let i = 1; i < BAYS; i++) { const a = ang(i), W = (r, y) => [...onCurve(a, CR + r), y]; of(P, 'paint', () => { P.bar(W(0, 5.52), W(1.45, 5.24), 0.05, ROD); P.bar(W(0, 4.55), W(1.3, 5.2), 0.045, ROD); P.bar(W(0, 5.52), W(0.75, 4.9), 0.035, ROD); }); }
  of(P, 'gloss', () => { for (let i = 1; i < BAYS - 1; i++) { const [a, b] = [ang(i + 0.04), ang(i + 0.96)], W = (q, r, y) => [...onCurve(q, CR + r), y], k = hb('#9db4b6'); for (const f of SD) P.face([W(a, 0.12, 5.55), W(b, 0.12, 5.55), W(b, 1.5, 5.28), W(a, 1.5, 5.28)], [0, 0, f], T4, f > 0 ? k : sh(k, 0.72)); } });
  letters(P);
}
const WIDE = { I: 0.02, L: 0.5, E: 0.54, H: 0.6 };
function letters(P) {
  const H = 0.82, gap = 0.12, space = 0.6, R = CR - 0.05, y0 = CURVE + 0.3, text = 'DAUGAVPILS LEDUS HALLE', w = c => (c === ' ' ? space : (WIDE[c] ?? 0.64) * H + gap), long = [...text].reduce((s, c) => s + w(c), -gap); let s = -long / 2;
  of(P, 'paint', () => {
    for (const c of text) {   // each a flat plate turned to its place on the arc; v runs to the south: seen from the square the line reads from the north to the south
      if (c !== ' ') { const m = s + (WIDE[c] ?? 0.64) * H / 2, a = m / R, [u, v] = onCurve(a, R), at = (x, y, d = 0) => [u - (x - m) * -Math.sin(a) + d * Math.cos(a), v + (x - m) * Math.cos(a) + d * -Math.sin(a), y0 + y];
        for (const L of ABC[c]) for (let i = 0; i + 1 < L.length; i++) P.bar(at(s + L[i][0] * H, L[i][1] * H), at(s + L[i + 1][0] * H, L[i + 1][1] * H), 0.14, PINK); for (const x of [0.12, 0.45]) if (c !== 'I' || x < 0.2) { P.bar(at(s + x * H, -0.34, 0.06), at(s + x * H, 0.05, 0.06), 0.04, STEEL); P.bar(at(s + x * H, 0.3, 0.06), at(s + x * H, -0.3, 0.6), 0.03, STEEL); } }
      s += w(c);
    }
  });
}

/* ---- the wings, the low middle with its pyramid, the glass bays ---- */
function block(P, K) {
  for (const s of SD) {
    const [a, b] = ord(CV * s, BV * s); ribbed(P, [BF, a], [BF, b], [-1, 0], BASE, 9.2, GREY); { const [c, d] = ord(IN * s, CV * s); ribbed(P, [BF, c], [BF, d], [-1, 0], CURVE, 9.2, GREY); }
    ribbed(P, [BF, BV * s], [BU, BV * s], [0, s], BASE, 9.2, GREY); { const up = [[BU, 5.5], [-3.6, 7.7], [0, 7.7]], n = [0, s, 0], v = BV * s; P.face([[BU, v, 5.4], [0, v, 5.4], [0, v, 9.2], [BU, v, 9.2]], n, T4, GREY); for (let y = 5.55; y < 9.1; y += 0.22) { const u = y < 7.7 ? BU + (y - 5.5) * 2.4 / 2.2 : 0; if (y >= 7.7 || u > BU) P.face([[BU, v + 0.006 * s, y], [y < 7.7 ? u : 0, v + 0.006 * s, y], [y < 7.7 ? u : 0, v + 0.006 * s, y + 0.055], [BU, v + 0.006 * s, y + 0.055]], n, T4, sh(GREY, 0.74)); } void up; }
    { const v = IN * s, n = [0, -s, 0]; P.face([[BF, v, 6.9], [0, v, 7.9], [0, v, 9.2], [BF, v, 9.2]], n, T4, GREY); for (let y = 7.1; y < 9.1; y += 0.22) P.face([[BF, v - 0.006 * s, y], [y < 8 ? BF + (y - 6.95) / 1.05 * 12.3 : 0, v - 0.006 * s, y], [y < 8 ? BF + (y - 6.95) / 1.05 * 12.3 : 0, v - 0.006 * s, y + 0.055], [BF, v - 0.006 * s, y + 0.055]], n, T4, sh(GREY, 0.74)); }
    const [p, q] = ord(IN * s, BV * s); P.face([[BF + 0.3, p, 8.5], [0, p, 8.5], [0, q, 8.5], [BF + 0.3, q, 8.5]], [0, 0, 1], T4, TAR);
    // the red cap of the parapet, the red edges round the glass of the corner and at the foot
    of(P, 'paint', () => {
      P.box(BF - 0.05, BF + 0.34, p - (s < 0 ? 0.05 : 0), q + (s > 0 ? 0.05 : 0), 9.2, 9.32, ROD); P.box(BF + 0.34, 0, ...ord((BV - 0.3) * s, (BV + 0.05) * s), 9.2, 9.32, ROD); P.box(BF + 0.34, 0, ...ord((IN + 0.04) * s, (IN - 0.05) * s), 9.2, 9.32, ROD); P.box(BF + 0.3, BF + 0.34, p, q, 8.5, 9.2, sh(GREY, 0.9)); P.box(BF + 0.34, 0, ...ord((BV - 0.34) * s, (BV - 0.3) * s), 8.5, 9.2, sh(GREY, 0.9));
      P.box(BF - 0.05, BF, ...ord((BV - 1.6) * s, (BV - 1.48) * s), BASE, 9.2, ROD); P.box(BF + 1.48, BF + 1.6, ...ord(BV * s, (BV + 0.05) * s), BASE, 9.2, ROD); P.box(BF - 0.04, BF, ...ord(CV * s, (BV - 1.6) * s), 1.05, 1.2, ROD); P.box(BF + 1.6, BU, ...ord(BV * s, (BV + 0.04) * s), 1.05, 1.2, ROD); P.box(BF - 0.06, BF, ...ord((CV + 0.02) * s, (CV + 0.16) * s), BASE, 9.2, sh(GREY, 0.8));
    });
    // the glass goes on round the corner and up to the cap, in silver bars: where the wall stands behind it, a dark plate
    const F2 = (e, f, y0, y1, d, k) => { const v = BV * s, [a0, a1] = ord((BV - e) * s, (BV - f) * s); P.face([[BF - d, a0, y0], [BF - d, a1, y0], [BF - d, a1, y1], [BF - d, a0, y1]], [-1, 0, 0], T4, k); P.face([[BF + e, v + d * s, y0], [BF + f, v + d * s, y0], [BF + f, v + d * s, y1], [BF + e, v + d * s, y1]], [0, s, 0], T4, k); };
    of(P, 'gloss', () => { F2(0, 0.375, 1.1, 9.2, 0.012, GLASS_D); F2(0.375, 1.48, 8, 9.2, 0.012, GLASS_D); F2(0.375, 1.48, 4.12, UP + 0.1, 0.012, GLASS_D); });
    of(P, 'paint', () => { const bar = (e, f, y0, y1) => { P.box(BF - 0.04, BF, ...ord((BV - e) * s, (BV - f) * s), y0, y1, SILVER); P.box(BF + e, BF + f, ...ord(BV * s, (BV + 0.04) * s), y0, y1, SILVER); }; P.bar([BF, BV * s, 1.1], [BF, BV * s, 9.2], 0.12, SILVER, 6); bar(1.4, 1.5, 1.1, 9.2); bar(0.33, 0.39, 1.1, 9.2); for (const y of [1.1, 2.24, 3.17, 4.1, 4.47, 5.39, 6.25, 7.12, 7.96, 9.1]) bar(0, 1.5, y, y + 0.07); });
    bay(P, K, s);
  }
  // the low roof of the middle, the pyramid of glass
  P.face([[BF + 0.02, -IN, lerp(LOW_ROOF, BF)], [0, -IN, lerp(LOW_ROOF, 0)], [0, IN, lerp(LOW_ROOF, 0)], [BF + 0.02, IN, lerp(LOW_ROOF, BF)]], [-0.09, 0, 1], T4, ROOF);
  const { u, v, h, y0, top } = PYRAMID, C = [[u - h, v - h], [u + h, v - h], [u + h, v + h], [u - h, v + h]], yb = y0 + 0.35; P.box(u - h, u + h, v - h, v + h, 6.9, yb, ROD, 'y-');
  for (let i = 0; i < 4; i++) {
    const [p, q] = [C[i], C[(i + 1) % 4]], m = [(p[0] + q[0]) / 2 - u, (p[1] + q[1]) / 2 - v], l = Math.hypot(h, top - yb), n = [m[0] / h * (top - yb) / l, m[1] / h * (top - yb) / l, h / l], on = (a, t) => [p[0] + (q[0] - p[0]) * a + (u - p[0] - (q[0] - p[0]) * a) * t, p[1] + (q[1] - p[1]) * a + (v - p[1] - (q[1] - p[1]) * a) * t, yb + (top - yb) * t];
    of(P, 'gloss', () => P.face([[...p, yb], [...q, yb], [u, v, top]], n, T4.slice(0, 3), hb('#2b444c'))); of(P, 'paint', () => { P.bar([...p, yb], [u, v, top], 0.11, ROD); P.bar([...p, yb], [...q, yb], 0.11, ROD); for (const a of [0.25, 0.5, 0.75]) { const t = 1 - Math.abs(a - 0.5) * 2 || 1, e = a === 0.5 ? 1 : 0.5; void t; P.bar(on(a, 0), [u + (p[0] + (q[0] - p[0]) * a - u) * (1 - e) + (a === 0.5 ? 0 : 0), v + (p[1] + (q[1] - p[1]) * a - v) * (1 - e), yb + (top - yb) * e], 0.05, ROD); } for (const t of [0.34, 0.67]) P.bar(on(0, t), on(1, t), 0.05, ROD); });
  }
}
// a glass bay with the stairs in it: red bars, its roof of glass where it slopes
function bay(P, K, s) {
  const v = BW * s, [a, b] = ord(BV * s, BW * s), N = [0, s, 0]; clad(P, [BU, v], [0, v], [0, s], BASE, 5.5, ROD); clad(P, [BU, a], [BU, b], [-1, 0], BASE, 5.5, ROD);
  for (const c of faces([BU, v], [0, v], [0, -s], 5.5, 7.7)) { const [u0, u1] = [BU + c.s0, BU + c.s1], top = u => Math.min(c.y1, lerp(BAY_ROOF, u)), q = [u0, ...(u0 < -3.6 && u1 > -3.6 ? [-3.6] : []), u1]; for (let i = 0; i + 1 < q.length; i++) { const [e, f] = [q[i], q[i + 1]]; if (top(f) > c.y0 + 0.01) P.face([[e, v, c.y0], [f, v, c.y0], [f, v, top(f)], [e, v, Math.max(c.y0, top(e))]], N, T4, ROD); } }
  of(P, 'gloss', () => { const w = v + 0.012 * s; P.face([[-5.3, w, 5.68], [-2.05, w, 5.68], [-2.05, w, 7.5], [-3.55, w, 7.5]], N, T4, GLASS_D); P.face([[BU + 0.1, a + 0.15, 5.63], [BU + 0.1, b - 0.1, 5.63], [-3.66, b - 0.1, 7.74], [-3.66, a + 0.15, 7.74]].map(([x, z, y]) => [x - 0.03, z, y + 0.02]), [-0.67, 0, 0.74], T4, hb('#37555c')); });
  P.face([[BU, a, 5.5], [BU, b, 5.5], [-3.6, b, 7.7], [-3.6, a, 7.7]], [-0.67, 0, 0.74], T4, ROD); P.face([[-3.6, a, 7.7], [-3.6, b, 7.7], [0, b, 7.7], [0, a, 7.7]], [0, 0, 1], T4, ROOF);
  of(P, 'paint', () => {
    for (const q of [0, 0.34, 0.67, 1]) { const w = a + 0.06 + (b - a - 0.12) * q; P.bar([BU, w, 5.58], [-3.6, w, 7.78], 0.07, ROD); } for (const t of [0, 0.5, 1]) P.bar([BU + 2.4 * t, a, 5.58 + 2.2 * t], [BU + 2.4 * t, b, 5.58 + 2.2 * t], 0.07, ROD);
    for (const u of [-4.2, -3.1]) P.bar([u, v + 0.03 * s, 5.6], [u, v + 0.03 * s, Math.min(7.6, lerp(BAY_ROOF, u))], 0.05, ROD); P.bar([-4.1, v + 0.03 * s, 6.6], [-2, v + 0.03 * s, 6.6], 0.05, ROD); P.box(-3.6, 0, ...ord(v, v + 0.1 * s), 7.6, 7.78, ROD); P.bar([BU, v + 0.02 * s, 5.5], [-3.6, v + 0.02 * s, 7.7], 0.12, ROD);
  });
}

/* ---- the hall: its walls, the two gables, the roof; the annex behind it ---- */
function hall(P, K) {
  for (const s of SD) {
    const v = HV * s, n = [0, s]; for (const [y0, y1, k] of BANDS) clad(P, [0, v], [HU, v], n, y0, y1, k); for (const y of [4.2, 5.2, 7.25, 8.3]) clad(P, [0, v], [HU, v], n, y, y + 0.025, y < 6 ? sh(DARK, 0.72) : sh(LIGHT, 0.8), 0.005);
    of(P, 'paint', () => { P.box(-0.05, HU + 0.05, ...ord(v, v + 0.07 * s), 6.14, 6.3, RED); for (const u of POSTS) P.box(u - 0.14, u + 0.14, ...ord(v, v + 0.09 * s), 1.75, 9.25, RED); P.box(-0.3, HU + 0.3, ...ord(v, v + 0.32 * s), 9.18, 9.36, sh(GREY, 0.8)); });
    of(P, 'zinc', () => { for (const u of [6.6, 24.9, 44.5, 63.3]) { P.bar([u, v + 0.16 * s, 0.9], [u, v + 0.16 * s, 9.2], 0.13, STEEL, 6); } for (const [u, y] of [[3.4, 7.3], [21.8, 7.3], [39.4, 7.3], [57.5, 7.3]]) { P.box(u - 0.5, u + 0.5, ...ord(v, v + 0.06 * s), y, y + 0.9, sh(GREY, 0.72)); for (let j = 0; j < 6; j++) P.box(u - 0.46, u + 0.46, ...ord(v + 0.06 * s, v + 0.08 * s), y + 0.07 + 0.14 * j, y + 0.13 + 0.14 * j, sh(GREY, 1.05)); } });
    if (s < 0) for (const u of [4.6, 67.6]) P.box(u - 1.2, u + 1.2, v - 1.1, v, 0.6, FL - 0.02, hb('#9a9892')); else P.box(66.4, 68.8, v, v + 1.1, 0.6, FL - 0.02, hb('#9a9892'));
  }
  gables(P, K); const A = [[AU, AV[0]], [AU, AV[1]]], Y = u => 6 - (u - HU) * 0.09;
  for (const [p, q, n] of [[[HU, AV[0]], [AU, AV[0]], [0, -1]], [A[0], A[1], [1, 0]], [[HU, AV[1]], [AU, AV[1]], [0, 1]]]) { clad(P, p, q, n, BASE, 1.8, PLINTH); clad(P, p, q, n, 1.8, Y(AU), DARK); }
  for (const s of SD) { const v = s < 0 ? AV[0] : AV[1]; P.face([[HU, v, Y(AU)], [AU, v, Y(AU)], [HU, v, 6]], [0, s, 0], T4.slice(0, 3), DARK); } for (const [a, b, k] of [[AV[0] - 0.2, 8.4, ROOF], [8.4, AV[1] + 0.2, TAR]]) P.face([[HU, a, 6.03], [AU + 0.25, a, Y(AU + 0.25) + 0.03], [AU + 0.25, b, Y(AU + 0.25) + 0.03], [HU, b, 6.03]], [0.09, 0, 1], T4, k);
  of(P, 'paint', () => { P.box(AU, AU + 0.25, AV[0] - 0.2, AV[1] + 0.2, Y(AU) - 0.14, Y(AU) + 0.03, RED); for (const v of [AV[0] + 0.1, 1.2, 7.8, AV[1] - 0.1]) P.box(AU, AU + 0.06, v - 0.09, v + 0.09, 1.8, 5.4, RED); });
}
function gables(P, K) {
  const Q = [-HV, -BW, -BV, -16, -12, -3.72, 0, 3.72, 12, 16, BV, BW, HV], BAND = 1.35, under = v => gable(v) - BAND;
  // the front: white panels under the red arch, red at its ends and where the wall comes down to the ground
  for (let i = 0; i + 1 < Q.length; i++) {
    const [a, b] = [Q[i], Q[i + 1]], m = Math.abs((a + b) / 2), red = m > 16, y0 = m > BW ? BASE : m > BV ? 7.6 : m > IN ? 8.4 : 7.9; if (m < 3.72) continue;
    P.face([[0, a, y0], [0, b, y0], [0, b, under(b)], [0, a, under(a)]], [-1, 0, 0], [[a, y0], [b, y0], [b, under(b)], [a, under(a)]], red ? RED : PANEL);
  }
  P.face([[0, -3.72, 7.9], [0, 3.72, 7.9], [0, 3.72, 10.4], [0, -3.72, 10.4]], [-1, 0, 0], T4, PANEL); for (const s of SD) P.face([[0, 3.6 * s, 10.4], [0, 3.72 * s, 10.4], [0, 3.72 * s, under(3.72)], [0, 3.6 * s, under(3.6)]], [-1, 0, 0], T4, RED); P.face([[0, -3.6, 13.1], [0, 3.6, 13.1], [0, 3.6, under(3.6) + 0.3], [0, 0, 13.4], [0, -3.6, under(3.6) + 0.3]], [-1, 0, 0], [...T4, [0, 0]], RED);
  of(P, 'paint', () => { for (const s of SD) for (const v of [3.72, 12]) P.box(-0.07, 0, s * v - 0.1, s * v + 0.1, v < 5 ? 8 : 8.4, under(v) + 0.05, RED); });
  // the back: white over dark grey
  const E = [-HV, -15, -10, -5, 0, 5, 10, 15, HV]; for (const [a, b] of [[-HV, AV[0]], [AV[1], HV]]) { clad(P, [HU, a], [HU, b], [1, 0], BASE, 1.75, PLINTH); clad(P, [HU, a], [HU, b], [1, 0], 1.75, 5.9, DARK); } clad(P, [HU, -HV], [HU, HV], [1, 0], 5.9, 6.2, DARK); for (let i = 0; i + 1 < E.length; i++) { const [a, b] = [E[i], E[i + 1]], mid = a < 12 && b > 12 ? [12] : a < -12 && b > -12 ? [-12] : [], L = [a, ...mid, b]; for (let j = 0; j + 1 < L.length; j++) P.face([[HU, L[j], 6.2], [HU, L[j + 1], 6.2], [HU, L[j + 1], gable(L[j + 1])], [HU, L[j], gable(L[j])]], [1, 0, 0], T4, LIGHT); }
  of(P, 'paint', () => { for (const v of E) { const w = Math.min(HV - 0.14, Math.abs(v)) * Math.sign(v); P.box(HU, HU + 0.08, w - 0.12, w + 0.12, Math.abs(v) < 14 ? 6 : 1.75, gable(w) - 0.3, RED); } P.box(HU, HU + 0.07, -HV, HV, 6.14, 6.3, RED); });
  // the red arches along both edges of the roof, ribbed
  const V = [-HV - 0.3, -12, 0, 12, HV + 0.3], g = v => gable(Math.min(HV, Math.abs(v))) - Math.max(0, Math.abs(v) - HV) * 0.457 + 0.12;
  for (const [u, o, h] of [[-0.3, -1, BAND + 0.15], [HU + 0.3, 1, 0.95]]) for (let i = 0; i < 4; i++) {
    const [a, b] = [V[i], V[i + 1]], q = (d, y0, y1, k) => P.face([[u + d * o, a, g(a) - y1], [u + d * o, b, g(b) - y1], [u + d * o, b, g(b) - y0], [u + d * o, a, g(a) - y0]], [o, 0, 0], T4, k); q(0, 0, h, RED); for (let y = 0.16; y < h - 0.05; y += 0.24) q(0.006, y, y + 0.06, sh(RED, 0.78)); P.face([[u, a, g(a) - h], [u, b, g(b) - h], [u - 0.3 * o, b, g(b) - h], [u - 0.3 * o, a, g(a) - h]], [0, 0, -1], T4, sh(RED, 0.75));
  }
  // the roof: sheets of grey metal
  const n = 59, W = HU + 0.6, sl = (a, b) => { const l = Math.hypot(b - a, g(b) - g(a)); return [-(g(b) - g(a)) / l, (b - a) / l]; }; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const [a, b] = [V[j], V[j + 1]], [x, y] = sl(a, b), u0 = -0.3 + W * i / n, u1 = -0.3 + W * (i + 1) / n; P.face([[u0, a, g(a) + 0.02], [u1, a, g(a) + 0.02], [u1, b, g(b) + 0.02], [u0, b, g(b) + 0.02]], [0, x, y], T4, sh(ROOF, i % 2 ? 0.965 : 1.03)); }
  P.bar([10, 0, 14.6], [10, 0, 18.4], 0.06, STEEL); for (const u of [18, 35, 52]) { P.box(u - 0.45, u + 0.45, 3.2, 4.1, 13.9, 15.1, STEEL, 'y-'); P.box(u - 0.55, u + 0.55, 3.1, 4.2, 15.1, 15.2, sh(STEEL, 0.8)); }
}

/* ---- the outside stairs ---- */
function stairsOut(P) {
  for (const s of SD) for (const u of STAIR.us) {
    const m = u + STAIR.land, e = m + STAIR.run, g = 1.17 + 0.0035 * (e - 10), vi = (HV + 0.12) * s, vo = (STAIR.v - 0.05) * s, n = STAIR.n, rise = (UP - g) / n, d = STAIR.run / n;
    of(P, 'zinc', () => { P.box(u, m, ...ord(HV * s, STAIR.v * s), UP - 0.05, UP, STEEL); for (let i = 1; i < n; i++) { const y = UP - rise * i, a = m + d * (i - 1); P.box(a, a + d + 0.02, ...ord(vi + 0.05 * s, vo - 0.05 * s), y - 0.045, y, STEEL); } });
    of(P, 'paint', () => {
      P.box(u, m, ...ord(vo - 0.03 * s, vo + 0.05 * s), UP - 0.24, UP - 0.01, ROD); P.box(u, u + 0.08, ...ord(HV * s, vo), UP - 0.24, UP - 0.05, ROD); P.box(m - 0.08, m, ...ord(HV * s, vo), UP - 0.24, UP - 0.05, ROD);
      for (const v of [vi, vo]) { const w = 0.04; for (const f of SD) P.face([[m, v + f * w, UP - 0.28], [e, v + f * w, g - 0.28], [e, v + f * w, g + 0.06], [m, v + f * w, UP + 0.06]], [0, f, 0], T4, ROD); for (const [o, h] of [[1, 0.06], [-1, -0.28]]) P.face([[m, v - w, UP + h], [e, v - w, g + h], [e, v + w, g + h], [m, v + w, UP + h]], [0, 0, o], T4, ROD); P.face([[e, v - w, g - 0.5], [e, v + w, g - 0.5], [e, v + w, g + 0.06], [e, v - w, g + 0.06]], [1, 0, 0], T4, ROD); }
      // the posts, the curved canopy on them
      for (const p of [u + 0.08, m - 0.04]) { P.bar([p, vo, 0.7], [p, vo, 6.72], 0.1, ROD); P.bar([p, vi + 0.25 * s, 0.7], [p, vi + 0.25 * s, 6.72], 0.08, ROD); } const arc = t => [HV * s + (STAIR.v - HV + 0.35) * s * t, 6.68 + 1.55 * t * (1 - t) + 0.12 * (1 - t)], N = 8;
      for (const p of [u - 0.15, m + 0.15]) for (let i = 0; i < N; i++) { const [a, b] = [arc(i / N), arc((i + 1) / N)]; P.bar([p, a[0], a[1]], [p, b[0], b[1]], 0.07, ROD); } P.bar([u - 0.15, ...arc(1)], [m + 0.15, ...arc(1)], 0.07, ROD);
      for (let i = 0; i < N; i++) { const [a, b] = [arc(i / N), arc((i + 1) / N)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = -(b[1] - a[1]) / l * Math.sign(b[0] - a[0]), y = Math.abs(b[0] - a[0]) / l; for (const f of SD) for (let j = 0; j < 12; j++) { const p = u - 0.2 + (STAIR.land + 0.4) * j / 12, q = p + (STAIR.land + 0.4) / 12; P.face([[p, a[0], a[1] + 0.04], [q, a[0], a[1] + 0.04], [q, b[0], b[1] + 0.04], [p, b[0], b[1] + 0.04]], [0, x * f, y * f], T4, sh(SHEET, (j % 2 ? 0.88 : 1.05) * (f > 0 ? 1 : 0.7))); } }
    });
  }
  for (const [u0, v0, y0, u1, v1, y1] of rails) {
    if (Math.max(Math.abs(v0), Math.abs(v1)) < HV + 0.05) continue; const L = Math.hypot(u1 - u0, v1 - v0), k = Math.max(1, Math.round(L / 1.25)), at = (t, h) => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y0 + (y1 - y0) * t + h];
    of(P, 'paint', () => { for (let i = 0; i <= k; i++) P.bar(at(i / k, -0.05), at(i / k, 1.02), 0.045, ROD); for (const h of [0.3, 0.66]) P.bar(at(0, h), at(1, h), 0.025, ROD); }); of(P, 'zinc', () => P.bar(at(0, 1.05), at(1, 1.05), 0.055, hb('#cfd3d5'), 6));
  }
}

/* ---- small things: the metal plates in memory on the north wing, the dish, the mast, posters on the glass of the south corner ---- */
function small(P, K) {
  const q = (L, k, d) => P.face(L.map(([v, y]) => [BF - d, v, y]), [-1, 0, 0], L, k), PL = hb('#c4c8ca');
  of(P, 'zinc', () => { q([[-14.5, 2.72], [-13.9, 2.5], [-13.25, 2.62], [-13.55, 2.98], [-14.2, 3.05]], PL, 0.05); q([[-13.2, 2.45], [-12.3, 2.5], [-12.15, 2.72], [-12.9, 2.95]], PL, 0.06); q([[-13.9, 3.05], [-12.9, 2.98], [-12.2, 3.3], [-12.7, 3.75], [-13.6, 3.62]], PL, 0.07); });
  const INK = hb('#4b4e50'), c = [-13.1, 3.34]; q(Array.from({ length: 12 }, (_, i) => [c[0] + 0.13 * Math.cos(i * Math.PI / 6), c[1] + 0.16 * Math.sin(i * Math.PI / 6)]), hb('#a3a6a7'), 0.078); q([[c[0] - 0.14, c[1] + 0.03], [c[0] + 0.14, c[1] + 0.05], [c[0] + 0.1, c[1] + 0.18], [c[0] - 0.1, c[1] + 0.19]], INK, 0.082); q([[c[0] - 0.3, c[1] - 0.3], [c[0] + 0.3, c[1] - 0.3], [c[0] + 0.14, c[1] - 0.13], [c[0] - 0.14, c[1] - 0.13]], INK, 0.082);
  for (const y of [2.58, 2.66]) q([[-12.85, y], [-12.35, y], [-12.35, y + 0.025], [-12.85, y + 0.025]], INK, 0.066);
  P.bar([BF + 0.15, -12.2, 7.3], [BF + 0.15, -12.2, 10.6], 0.06, STEEL); P.bar([BF + 0.15, -12.2, 10.6], [BF - 0.35, -12.2, 10.7], 0.05, STEEL); for (const y of [7.7, 8.8]) P.bar([BF, -12.2, y], [BF + 0.15, -12.2, y], 0.05, STEEL);
  { const R = 0.62, o = [BF - 0.25, -12.9, 8.45], n = [-0.8, 0.25, 0.55], l = Math.hypot(...n), N = n.map(x => x / l), A = [0.3, 0.95, 0], m = Math.hypot(...A), S = A.map(x => x / m), B = [N[1] * S[2] - N[2] * S[1], N[2] * S[0] - N[0] * S[2], N[0] * S[1] - N[1] * S[0]], C = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return o.map((x, j) => x + R * (S[j] * Math.cos(a) + B[j] * Math.sin(a))); }); P.face(C, N, C.map(p => [p[1], p[2]]), LIGHT); P.face(C, N.map(x => -x), C.map(p => [p[1], p[2]]), sh(LIGHT, 0.7)); P.bar(o, o.map((x, j) => x + N[j] * 0.55), 0.03, STEEL); P.bar(o, [BF, -12.9, 8.2], 0.06, STEEL); }
  for (const [y0, tile] of [[2.25, 'lhSharp'], [3.25, 'lhSharp']]) { const o = { w: 0.92, y0, y1: y0 + (y0 > 3 ? 0.84 : 0.9) }, X = { n: [-1, 0], side: [0, -1], at: (s, d, y) => [BF + d, BV - 0.9 - s, y] }; if (y0 > 3) far(K, o, X, 0.04, tile, 1, 1, 0, K.det); }
}

function lmLedus(K) {
  ledusBeside();
  const was = STATE.GBC; STATE.GBC = levelled(0);
  try { const P = new Ink(K.plain, F); hall(P, K); block(P, K); front(P, K); windows(P, K); openings(P, K); stairsOut(P); small(P, K); } finally { STATE.GBC = was; }
}

export { lmLedus };
