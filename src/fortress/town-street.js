import * as THREE from 'three';
import { GB } from '../core/geometry.js';
import { hash } from '../core/hash.mjs';
import { area2, edgeN, hb, obb } from '../core/util.js';
import { flatRoof, roofFace } from '../buildings/walls.js';
import { shutters } from './town-cottage.js';
import { KIND, SHUT, townSign } from './town-material.js';

/* ---------- what a house in a street has besides a house of the fortress (src/fortress/town.js) ----------
   The houses of Rīgas iela are described in the same form (src/landmarks/rigas-data.mjs) and drawn by the same walls; here are their
   shop fronts, name boards, balconies, awnings, the richer trims of their windows, what stands over their cornices, and
   the roof of a house in a row, which ends at the party walls. W is the Wall of town.js: s runs along the wall, d out
   of it, y over its foot. */

const IRON = '#26282a', at = (W, s, d) => [W.e.x1 + W.e.tx * s + W.e.nx * d, W.e.z1 + W.e.tz * s + W.e.nz * d];
const plain = (W, c) => W.look(hb(c), KIND.plain);

/* ---- the trims of an opening; false: none of these ---- */
function streetTrim(W, h, t, d, k) {
  const { s, hw, y0, y1, ys } = h, arch = h.sh !== 'rect';
  if (t === 'brow') {   // a moulding over the head, round it where it is arched
    if (arch) { W.arc(h, 0.17, d, 0.1, k); for (const q of [-1, 1]) W.box(q < 0 ? s - hw - 0.24 : s + hw, q < 0 ? s - hw : s + hw + 0.24, d, d + 0.12, ys - 0.16, ys, k); }
    else { W.box(s - hw - 0.16, s + hw + 0.16, d, d + 0.13, y1 + 0.1, y1 + 0.22, k); for (const q of [-1, 1]) W.box(q < 0 ? s - hw - 0.16 : s + hw + 0.04, q < 0 ? s - hw - 0.04 : s + hw + 0.16, d, d + 0.09, y1 - 0.18, y1 + 0.1, k, 'flrb'); }
  } else if (t === 'apron') W.box(s - hw - 0.04, s + hw + 0.04, d, d + 0.045, y0 - 0.66, y0 - 0.2, k);
  else if (t === 'pils') {   // a narrow pilaster on each side, a beam over them, a sill under
    for (const q of [-1, 1]) { const a = s + q * (hw + 0.13); W.box(a - 0.09, a + 0.09, d, d + 0.08, y0 - 0.04, y1 - 0.02, k, 'flr'); W.box(a - 0.13, a + 0.13, d, d + 0.12, y1 - 0.02, y1 + 0.1, k, 'flrb'); }
    W.box(s - hw - 0.26, s + hw + 0.26, d, d + 0.1, y1 + 0.1, y1 + 0.2, k); W.box(s - hw - 0.26, s + hw + 0.26, d, d + 0.12, y0 - 0.16, y0 - 0.04, k);
  } else if (t === 'orn') {   // stucco over the head: a shelf on two consoles, a cartouche between them
    W.box(s - hw - 0.24, s + hw + 0.24, d, d + 0.2, y1 + 0.5, y1 + 0.6, k); W.box(s - hw - 0.08, s + hw + 0.08, d, d + 0.05, y1 + 0.16, y1 + 0.5, k, 'flrb');
    for (const q of [-1, 1]) W.wedge(s + q * (hw + 0.06), y1 + 0.12, 0.05, 0.09, 0.38, d, 0.15, k); W.wedge(s, y1 + 0.02, 0.12, 0.2, 0.5, d, 0.14, k);
  } else if (t === 'eye') {   // a blind lunette over a straight head
    const l = { s, hw: hw + 0.02, ys: y1 + 0.26, y1: y1 + 0.26 + hw * 0.8, sh: 'round' }, n = 8; W.box(s - hw - 0.2, s + hw + 0.2, d, d + 0.1, y1 + 0.14, y1 + 0.26, k); W.arc(l, 0.17, d, 0.1, k);
    for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, P = v => [s - Math.cos(v) * l.hw, d + 0.02, l.ys + Math.sin(v) * (l.y1 - l.ys)]; W.face([[s, d + 0.02, l.ys], P(a), P(b)], [0, 1, 0], k, 0.9); }
    W.wedge(s, l.y1 - 0.02, 0.09, 0.14, 0.3, d, 0.15, k);
  } else if (t === 'portico') {   // a pilaster on each side of a door, a beam and a shelf
    for (const q of [-1, 1]) { const a = s + q * (hw + 0.24); W.box(a - 0.17, a + 0.17, d, d + 0.16, Math.max(0, y0 - 0.1), y1 + 0.14, k, 'flr'); W.box(a - 0.22, a + 0.22, d, d + 0.21, y1, y1 + 0.14, k, 'flrb'); }
    W.box(s - hw - 0.44, s + hw + 0.44, d, d + 0.18, y1 + 0.14, y1 + 0.42, k, 'flrb'); W.box(s - hw - 0.54, s + hw + 0.54, d, d + 0.32, y1 + 0.42, y1 + 0.54, k);
  } else if (t === 'shut') shutters(W, h, d);
  else return false;
  return true;
}
// the frame of a shop front, standing out of the glass of the plane d: its rails and the posts between the n panes
function shopFrame(W, h, d, c, n) {
  const k = plain(W, c), { s, hw, y0, y1 } = h, f = 0.07, o = 0.05;
  W.box(s - hw, s + hw, d, d + o, y0, y0 + f * 1.5, k, 'ft'); W.box(s - hw, s + hw, d, d + o, y1 - f, y1, k, 'fb');
  for (let i = 0; i <= n; i++) { const x = s - hw + f / 2 + (2 * hw - f) * i / n; W.box(x - f / 2, x + f / 2, d, d + o, y0 + f, y1 - f, k, 'flr'); }
}

/* ---- what stands on a wall; false: none of these ---- */
// a pane of wrought iron from (s0, d0) to (s1, d1), seen from both sides: the railing of the glass material
function grille(W, s0, d0, s1, d1, y0, y1, iron = IRON) {
  const { e, G } = W, [x0, z0] = at(W, s0, d0), [x1, z1] = at(W, s1, d1), l = Math.hypot(x1 - x0, z1 - z0), hh = (y1 - y0) / 2, c = hb(iron);
  for (const q of [1, -1]) {
    const nx = (z1 - z0) / l * q, nz = -(x1 - x0) / l * q, v = [[x0, z0, -1, -1], [x1, z1, 1, -1], [x1, z1, 1, 1], [x0, z0, -1, 1]].map(([x, z, i, j]) => G.vert(x, y0 + hh + j * hh, z, nx, 0, nz, c, i * l / 2, j * hh, 5 + 16 * SHUT.bars, 0, 0));
    if (q > 0) { G.tri(v[0], v[2], v[1]); G.tri(v[0], v[3], v[2]); } else { G.tri(v[0], v[1], v[2]); G.tri(v[0], v[2], v[3]); }
  }
}
const console_ = (W, s, y, h, depth, w, k) => {   // a bracket under a slab
  for (const q of [-1, 1]) W.face([[s + q * w, 0, y], [s + q * w, depth, y], [s + q * w, depth, y - 0.08], [s + q * w, 0, y - h]], [q, 0, 0], k, 0.9);
  W.face([[s - w, 0, y - h], [s + w, 0, y - h], [s + w, depth, y - 0.08], [s - w, depth, y - 0.08]], [0, 0.6, -0.8], k, 0.8); W.rect(s - w, s + w, y - 0.08, y, depth, k);
};
function streetExtra(W, x, s, { T, wear, pal }) {
  const [what, , ...a] = x, trim = T.trimC;
  if (what === 'sign') {
    const [y0, y1, w, text, bg, fg, o = {}] = a, d = o.d ?? 0.05, D = d + (bg ? 0.07 : 0.03);
    if (bg) W.box(s - w / 2, s + w / 2, d, D, y0, y1, plain(W, bg)); if (text) board(W, s, w, y0, y1, D + 0.006, text, bg, fg, !!o.v);
  } else if (what === 'rail') {   // a balcony of iron
    const [y, top, w, depth] = a, k = plain(W, '#8d8983'), i = plain(W, IRON), l = s - w / 2, r = s + w / 2, b = 0.02;
    W.box(l, r, 0, depth, y - 0.13, y, k); const n = Math.max(2, Math.round(w / 1.6)); for (let j = 0; j < n; j++) console_(W, l + 0.12 + (w - 0.24) * j / (n - 1), y - 0.13, 0.5, depth * 0.85, 0.025, i);
    grille(W, r - 0.03, depth - 0.03, l + 0.03, depth - 0.03, y + 0.06, top); grille(W, l + 0.03, depth - 0.03, l + 0.03, 0, y + 0.06, top); grille(W, r - 0.03, 0, r - 0.03, depth - 0.03, y + 0.06, top);
    for (const h of [top, y + 0.07]) { W.box(l, r, depth - 0.05, depth, h - 0.02, h + 0.025, i); for (const p of [l, r - 0.05]) W.box(p, p + 0.05, 0, depth, h - 0.02, h + 0.025, i, 'lrtb'); }
    for (const p of [l + 0.03, r - 0.03]) W.box(p - b, p + b, depth - 0.05, depth - 0.01, y, top + 0.06, i);
  } else if (what === 'logg') {   // a loggia, a balcony between two piers: its slab and a front of upright bars
    const [y, top, w, depth, c] = a, k = plain(W, '#8d8983'), i = plain(W, c), l = s - w / 2, r = s + w / 2;
    W.box(l, r, 0, depth, y - 0.16, y, k); grille(W, r, depth - 0.03, l, depth - 0.03, y + 0.04, top, c); W.box(l, r, depth - 0.055, depth - 0.005, top - 0.02, top + 0.03, i); W.box(l, r, depth - 0.045, depth - 0.015, y + 0.04, y + 0.08, i, 'ftb');
  } else if (what === 'slat') {   // a balcony with a front of corrugated sheet or of boards under a thin rail
    const [y, top, w, depth, c] = a, k = plain(W, '#8d8983'), b = W.look(hb(c), KIND.boards, 0.2), i = plain(W, c), l = s - w / 2, r = s + w / 2;
    W.box(l, r, 0, depth, y - 0.14, y, k); W.box(l, r, depth - 0.03, depth, y - 0.05, top, b, 'fb'); W.rect(l, r, y, top, depth - 0.03, b, 0.7);
    for (const [p, q] of [[l, -1], [r, 1]]) { W.face([[p, 0, y - 0.05], [p, depth, y - 0.05], [p, depth, top], [p, 0, top]], [q, 0, 0], b, 0.9); W.face([[p, 0, y - 0.05], [p, depth, y - 0.05], [p, depth, top], [p, 0, top]], [-q, 0, 0], b, 0.7); W.box(p - 0.025, p + 0.025, 0, depth, top, top + 0.04, i, 'lrtb'); }
    W.box(l - 0.02, r + 0.02, depth - 0.05, depth + 0.015, top, top + 0.045, i);
  } else if (what === 'round') {   // a round column on a square foot, a slab for a capital
    const [rad, y0, y1, d, c] = a, k = W.look(hb(c || trim), KIND.render, wear * 0.4, pal & 127), n = 14, P = i => { const t = 2 * Math.PI * i / n; return [Math.sin(t) * rad, Math.cos(t) * rad]; };
    for (let i = 0; i < n; i++) { const p = P(i), q = P(i + 1), m = 2 * Math.PI * (i + 0.5) / n; W.face([[s + p[0], d + p[1], y0], [s + q[0], d + q[1], y0], [s + q[0], d + q[1], y1], [s + p[0], d + p[1], y1]], [Math.sin(m), Math.cos(m), 0], k); }
    for (const [lo, hi, o] of [[y0 - 1, y0 + 0.2, 0.08], [y1 - 0.18, y1, 0.09]]) W.box(s - rad - o, s + rad + o, 0, d + rad + o, lo, hi, k);
  } else if (what === 'balc') {   // a balcony of stone, balusters under its rail
    const [y, w, depth, c] = a, k = W.look(hb(c || trim), KIND.render, wear * 0.5, pal & 127), l = s - w / 2, r = s + w / 2, t = y + 0.98;
    W.box(l, r, 0, depth, y - 0.2, y, k); W.box(l - 0.05, r + 0.05, 0, depth + 0.05, y - 0.06, y, k); const n = Math.max(2, Math.round(w / 1.7)); for (let j = 0; j < n; j++) console_(W, l + 0.2 + (w - 0.4) * j / (n - 1), y - 0.2, 0.6, depth * 0.8, 0.11, k);
    for (const [y0, y1, o] of [[y, y + 0.14, 0], [t - 0.13, t, 0.04]]) { W.box(l - o, r + o, depth - 0.2 - o, depth + o, y0, y1, k); for (const p of [l, r - 0.2]) W.box(p - o, p + 0.2 + o, 0, depth - 0.2, y0, y1, k, 'lrtb'); }
    for (const p of [l, r - 0.24]) W.box(p, p + 0.24, depth - 0.24, depth, y + 0.14, t - 0.13, k, 'flr');
    const bal = (p, q) => { W.box(p - 0.055, p + 0.055, q - 0.055, q + 0.055, y + 0.14, t - 0.13, k, 'flr'); };
    for (let j = 1, m = Math.round((w - 0.3) / 0.21); j < m; j++) bal(l + 0.15 + (w - 0.3) * j / m, depth - 0.1); for (let j = 1, m = Math.round(depth / 0.21); j < m; j++) for (const p of [l + 0.1, r - 0.1]) bal(p, (depth - 0.1) * j / m);
  } else if (what === 'awning') {   // cloth stretched from the wall down to a bar, with its two sides
    const [y0, y1, w, depth, c, c2] = a, k = plain(W, c), l = s - w / 2, r = s + w / 2, v = 0.18, m = Math.hypot(depth, y1 - y0) || 1;
    W.face([[l, 0, y1], [r, 0, y1], [r, depth, y0], [l, depth, y0]], [0, (y1 - y0) / m, depth / m], k); W.face([[l, 0, y1], [r, 0, y1], [r, depth, y0], [l, depth, y0]], [0, -(y1 - y0) / m, -depth / m], k, 0.6);
    W.box(l, r, depth, depth + 0.015, y0 - v, y0, plain(W, c2 || c), 'flr'); for (const [p, q] of [[l, -1], [r, 1]]) for (const n of [q, -q]) W.face([[p, 0, y1], [p, depth, y0], [p, depth, y0 - v], [p, 0, y0 - v]], [n, 0, 0], k, n === q ? 0.9 : 0.55);
  } else if (what === 'fascia') { const [y, w, depth, c] = a; W.box(s - w / 2, s + w / 2, 0, depth, y, y + (depth > 1 ? 0.55 : 0.9), plain(W, c)); }   // a flat canopy, a band of sheet over the shops
  else if (what === 'pils') {   // a pilaster up the front, fluted
    const [y0, y1, w] = a, k = W.look(hb(trim), KIND.render, wear * 0.5, pal & 127), b = w / 2;
    W.box(s - b, s + b, 0, 0.09, y0, y1, k, 'flr'); for (let i = 0; i < 4; i++) { const p = s - b + w * (i + 0.5) / 4; W.box(p - w * 0.07, p + w * 0.07, 0.09, 0.12, y0 + 0.5, y1 - 0.55, k, 'flr'); }
    W.box(s - b - 0.06, s + b + 0.06, 0, 0.16, y0, y0 + 0.3, k); W.box(s - b - 0.05, s + b + 0.05, 0, 0.15, y1 - 0.4, y1 - 0.12, k); W.box(s - b - 0.1, s + b + 0.1, 0, 0.21, y1 - 0.12, y1, k);
  } else if (what === 'para') {   // a low wall over the cornice, on piers
    const [y0, y1, w] = a, k = W.look(hb(trim), KIND.render, wear * 0.5, pal & 127), l = s - w / 2, n = Math.max(1, Math.round(w / 2.6));
    W.box(l, l + w, -0.3, 0, y0 - 0.02, y1 - 0.12, k, 'flr'); W.rect(l, l + w, y0, y1, -0.3, k); W.box(l - 0.04, l + w + 0.04, -0.34, 0.06, y1 - 0.12, y1, k); for (let i = 0; i <= n; i++) { const p = l + 0.18 + (w - 0.36) * i / n; W.box(p - 0.2, p + 0.2, -0.36, 0.08, y0 - 0.02, y1 + 0.16, k); }
  } else if (what === 'pedi') {   // a triangle over the cornice
    const [y0, y1, w, c, kind, blank] = a, wall = W.look(hb(c || T.wall), KIND[kind] ?? KIND.render, wear * 0.5, pal), k = W.look(hb(T.cornice.c), KIND.render, wear * 0.5, pal & 127); prism(W, s, [[-w / 2, 0], [0, y1 - y0], [w / 2, 0]], y0, wall, k, 0.02, 2.4);
    if (!blank) W.shut({ s, hw: 0.32, y0: y0 + (y1 - y0) * 0.22, y1: y0 + (y1 - y0) * 0.22 + 0.55, ys: y0 + (y1 - y0) * 0.22 + 0.23, sh: 'round' }, 0.03, SHUT.window, hb(T.win.c), { n: 1 });
  } else if (what === 'gabl') {   // a shaped gable with three arched windows
    const [y0, y1, w] = a, h = y1 - y0, wall = W.look(hb(T.wall), KIND.render, wear * 0.5, pal), k = W.look(hb(trim), KIND.render, wear * 0.5, pal & 127);
    prism(W, s, [[-0.5, 0], [-0.5, 0.2], [-0.41, 0.26], [-0.34, 0.36], [-0.31, 0.6], [-0.21, 0.72], [-0.12, 0.92], [-0.08, 1], [0.08, 1], [0.12, 0.92], [0.21, 0.72], [0.31, 0.6], [0.34, 0.36], [0.41, 0.26], [0.5, 0.2], [0.5, 0]].map(([p, q]) => [p * w, q * h]), y0, wall, k, 0.02, 0.6);
    for (const [q, lo, hi] of [[-0.2, 0.14, 0.48], [0, 0.14, 0.66], [0.2, 0.14, 0.48]]) { const o = { s: s + q * w, hw: Math.min(0.42, w * 0.055), y0: y0 + lo * h, y1: y0 + hi * h, sh: 'round' }; o.ys = o.y1 - o.hw; W.shut(o, 0.03, SHUT.window, hb(T.win.c), { n: 1 }); W.arc(o, 0.12, 0.02, 0.08, k); W.box(o.s - o.hw - 0.1, o.s + o.hw + 0.1, 0.02, 0.12, o.y0 - 0.1, o.y0, k); }
  } else return false;
  return true;
}
// a piece of wall of the outline P [along, up] over the height y, from d back by deep, a coping k along its top
function prism(W, s, P, y, wall, k, d, deep) {
  const n = P.length, V = P.map(([p, q]) => [s + p, d, y + q]), low = [s, d, y];
  for (let i = 0; i + 1 < n; i++) {
    const a = V[i], b = V[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < 1e-3) continue; const nn = [-(b[2] - a[2]) / l, 0, (b[0] - a[0]) / l], t = 0.13, D = v => [v[0], v[1] - deep, v[2]], O = v => [v[0] + nn[0] * t, v[1] + 0.12, v[2] + nn[2] * t], F = v => [v[0], v[1] + 0.12, v[2]];
    W.face([low, a, b], [0, 1, 0], wall); W.face([D(low), D(a), D(b)], [0, -1, 0], wall);
    W.face([O(a), O(b), [O(b)[0], b[1] - deep, O(b)[2]], [O(a)[0], a[1] - deep, O(a)[2]]], nn, k); W.face([F(a), F(b), O(b), O(a)], [0, 1, 0], k); W.face([a, b, F(b), F(a)], [-nn[0], 0, -nn[2]], k, 0.75);
  }
}
// a row of gables over the cornice, h high, one for every bay of about w metres
function zigzag(W, L, h, w, T, wear, pal) { const n = Math.max(1, Math.round(L / w)), wall = W.look(hb(T.wall), KIND.render, wear * 0.6, pal), k = W.look(hb(T.cornice.c), KIND.plain); for (let i = 0; i < n; i++) prism(W, L * (i + 0.5) / n, [[-L / n / 2, 0], [0, h], [L / n / 2, 0]], T.H, wall, k, 0.02, 1.6); }

/* ---- the name boards: all their letters in one picture of coverage, the two colours in the vertices ---- */
const AW = 2048, AH = 3072, PXM = 58, CELLS = new Map(), ROWS = []; let signs = null, low = 2;   // ROWS: the rows of the picture, [y, height, where its free end begins]; low: where the next one would lie
function cell(text, w, h, v) {
  const key = [text, w.toFixed(1), h.toFixed(2), v].join('|'); let c = CELLS.get(key); if (c) return c;
  const pw = Math.max(12, Math.min(720, Math.round(w * PXM))), ph = Math.max(12, Math.min(260, Math.round(h * PXM)));
  // the row of the nearest height with room at its end; one much higher only when there is no place for a new row
  const fits = ROWS.filter(r => r[1] >= ph && r[2] + pw + 4 <= AW).sort((a, b) => a[1] - b[1])[0], fresh = low + ph + 2 <= AH;
  let row = fits && (fits[1] <= ph * 1.2 || !fresh) ? fits : null;
  if (!row && fresh) { ROWS.push(row = [low, ph, 2]); low += ph + 4; }
  if (!row) { console.warn('no room for the sign ' + text); return null; }
  c = { x: row[2], y: row[0], pw, ph, text, v, m: pw / w }; row[2] += pw + 4; CELLS.set(key, c); return c;
}
// seven in ten of the boards of shops shine at night; the numbers of the houses, small plates and dark letters on a wall do not
const lum = c => 0.2126 * (c[0] / 255) ** 2.2 + 0.7152 * (c[1] / 255) ** 2.2 + 0.0722 * (c[2] / 255) ** 2.2;
function shines(W, s, w, h, text, bg, fg) {
  if (w < 1 || h < 0.32 || /^\d+\s?[A-Za-z]?$/.test(text)) return false;
  if (Math.max(lum(hb(fg)), bg ? lum(hb(bg)) : 0) < 0.06 || (!bg && Math.max(...hb(fg)) < 110)) return false;
  const [x, z] = at(W, s, 0); return hash(Math.round(x * 2) * 7919 + Math.round(z * 2) * 104729) < 0.7;
}
function board(W, s, w, y0, y1, d, text, bg, fg, v) {
  const c = cell(text, w, y1 - y0, v); if (!c) return; signs ||= new GB(true);
  const { e } = W, tint = hb(bg || fg), ink = hb(fg), lone = (bg ? 0 : 2) + (shines(W, s, w, y1 - y0, text, bg, fg) ? 4 : 0), U = q => lone + (c.x + q * c.pw) / AW, V = q => (c.y + q * c.ph) / AH;   // s grows to the left as seen from the street
  const p = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([i, j]) => { const [x, z] = at(W, s + i * w / 2, d); return signs.vert(x, j ? y1 : y0, z, e.nx, 0, e.nz, tint, U((1 - i) / 2), V(1 - j), ...ink); });
  signs.tri(p[0], p[2], p[1]); signs.tri(p[0], p[3], p[2]);
}
// the mesh of the boards drawn so far, or null
function signMesh() {
  if (!signs) return null; const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, AW, AH); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of CELLS.values()) {
    const L = q.text.split('|'), W = q.v ? q.ph : q.pw, H = q.v ? q.pw : q.ph, lh = H / L.length; g.save(); g.beginPath(); g.rect(q.x, q.y, q.pw, q.ph); g.clip(); g.translate(q.x + q.pw / 2, q.y + q.ph / 2); if (q.v) g.rotate(-Math.PI / 2);
    let px = lh * 0.74; g.font = `bold ${px}px Arial, Helvetica, sans-serif`; const most = Math.max(...L.map(t => g.measureText(t).width)); if (most > W * 0.93) { px *= Math.max(0.55, W * 0.93 / most); g.font = `bold ${px}px Arial, Helvetica, sans-serif`; }
    L.forEach((t, i) => g.fillText(t, 0, (i + 0.5) * lh - H / 2 + px * 0.05, W * 0.95)); g.restore();
  }
  const D = g.getImageData(0, 0, AW, AH).data, R = new Uint8Array(AW * AH); for (let i = 0; i < R.length; i++) R[i] = D[4 * i];
  const t = new THREE.DataTexture(R, AW, AH, THREE.RedFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true;
  const m = signs.mesh(townSign(t)); signs = null; if (m) { m.name = 'town-sign'; m.receiveShadow = true; } return m;
}

/* ---- the roof of a house in a row ----
   For an outline the hipped wings of town.js do not cover: slopes from every wall but the party walls, up to a level top
   where they would meet. Returns its shape for the walk (roofSet) and ends: the gables over the party walls. */
function rowRoof(b, T, ring, E, mat, seed) {
  const n = ring.length >> 1, N = Array.from({ length: n }, (_, i) => edgeN(ring, i)), party = E.map(e => e.side?.party === 1), ov = T.cornice.p + 0.1, c = hb(T.roof.c), flat = mat === 5;
  const moved = d => { const q = []; for (let i = 0; i < n; i++) { const h = (i - 1 + n) % n, a = N[h], e = N[i], da = d(h), db = d(i), den = a[0] * e[1] - a[1] * e[0];
    if (Math.abs(den) < 0.15) q.push(ring[2 * i] - (a[0] * da + e[0] * db) / 2, ring[2 * i + 1] - (a[1] * da + e[1] * db) / 2); else q.push(ring[2 * i] + (db * a[1] - da * e[1]) / den, ring[2 * i + 1] + (da * e[0] - db * a[0]) / den); } return q; };
  if (flat) { flatRoof(b, [Float32Array.from(moved(() => -0.05))], T.H + 0.03, c, mat, seed); return { k: 0, y: T.H + 0.03, wt: T.H, ends: [] }; }
  const good = q => { if (area2(q) < 6) return false; for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = N[i][2]; if (L > 0.6 && (q[2 * j] - q[2 * i]) * (ring[2 * j] - ring[2 * i]) + (q[2 * j + 1] - q[2 * i + 1]) * (ring[2 * j + 1] - ring[2 * i + 1]) < -0.02 * L * L) return false; } return true; };
  let d = 8, top = null; for (; d > 0.8; d *= 0.94) { const q = moved(i => (party[i] ? 0 : d)); if (good(q)) { top = q; break; } }
  if (!top) { flatRoof(b, [Float32Array.from(ring)], T.H + 0.03, c, mat, seed); return { k: 0, y: T.H + 0.03, wt: T.H, ends: [] }; }
  const o = obb(ring), tan = Math.max(0.2, Math.min(0.75, (T.roof.top - T.H) / Math.max(3, o ? o.b : 6))), y = T.H + 0.02, e0 = moved(i => (party[i] ? 0 : -ov)), yT = y + (d + ov) * tan, P = (q, i, h) => [q[2 * i], h, q[2 * i + 1]], ends = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, [nx, nz, L] = N[i]; if (L < 0.05) continue; if (party[i]) ends.push([P(ring, i, T.H), P(ring, j, T.H), P(top, j, yT), P(top, i, yT), nx, nz]); else roofFace(b, [P(e0, i, y), P(e0, j, y), P(top, j, yT), P(top, i, yT)], -nz, nx, c, mat, seed); }
  flatRoof(b, [Float32Array.from(top)], yT, c, mat, seed); return { k: 3, tp: tan, e: T.H + ov * tan, y: yT, wt: T.H, ov, ends };
}
// the gables over the party walls (heights over the foot of the house)
function rowEnds(B, roof, T, pal) {
  const c = hb(T.wall), i0 = KIND.render * 32 + 8;
  for (const [a, b, q, r, nx, nz] of roof.ends || []) {
    const P = r ? [a, b, q, r] : [a, b, q], v = P.map(p => B.vert(p[0], p[1], p[2], nx, 0, nz, c, p[0] * -nz + p[2] * nx, p[1], i0, 255, pal));
    for (let i = 1; i + 1 < v.length; i++) for (const w of [[0, i, i + 1], [0, i + 1, i]]) B.tri(v[w[0]], v[w[1]], v[w[2]]);
  }
}

export { rowEnds, rowRoof, shopFrame, signMesh, streetExtra, streetTrim, zigzag };
