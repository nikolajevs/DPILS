import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { glazing } from '../buildings/house-draw.js';
import { windowPane } from '../buildings/house-windows.js';
import { lmW } from '../landmarks/frame.mjs';
import { SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { ABC } from '../petera/letters.js';
import { place } from '../petera/shapes.js';
import { OPEN_R } from '../render/materials.js';
import { LAMP, plane, steps } from '../unity/draw.js';
import { Light, Pen, TAU } from '../unity/pen.js';
import { S, roomMaterial } from '../unity/surface.js';
import { levelled } from '../world/terrain.js';
import { BF, BV, CEIL1, DEEP, F, FL, FRAMES, GABLE, GATES, HALL, HU, HV, IN, LOW, MID, PANES, PLAN, PYRAMID, RINK, SD, SEATS, SHED, STAND, THICK_B, UP, WALKV, WALL, WALLS, boxRing, ceil, doors, edges, faces, inner, rails, rooms, rowY, stuff, things, wins } from './plan.mjs';

/* ---------- the ice hall from within ----------
   Drawn near the eye only (lazy-tiles.js), with the pen and the material of the rooms of Vienības nams (src/unity/), by photographs
   of matches (chayka.lv, grani.lv, gorod.lv): the ice with its lines, white boards with a yellow foot and a blue rail, glass on
   steel posts over them; yellow seats in six rows on grey block stands along both sides, black railings; frames of brown glued
   timber under a light ceiling, silver ducts; red goals; the panel of the town's ice school behind the players' benches, the retired
   number 23 of Pelšs on the wall. What the photographs do not show (the front block, the annex, the score board) is by guess. */
const WHITE = S('#e6e7e5', 'paint'), PANEL = S('#c3c7c9', 'paint'), CEIL = S('#dcdedd', 'paint'), BLOCK = S('#9b9d9c', 'paint'), CONC = S('#8d8e8c', 'paint'), RUBBER = S('#3d4043', 'lino'), TILE = S('#a19c92', 'tiles', 0.3), LINO = S('#8b8980', 'lino'), TIMBER = S('#94683f', 'wood', 0.35), ICE = S('#eef4f8', 'ice'), BOARD = S('#f1f2f0', 'gloss', 0.35), YELLOW = S('#e3a918', 'gloss', 0.4), BLUE = S('#1f4f9c', 'gloss', 0.4), SEAT = S('#dcb11c', 'gloss', 0.45), RED = S('#b3232a', 'gloss', 0.4), BLACK = S('#202224', 'metal', 0.5), STEEL = S('#a5abae', 'metal', 0.35), ZINC = S('#c6cacc', 'metal', 0.3), ALU = S('#dfe2e3', 'gloss', 0.4), GLOW = S('#f3f7ff', 'lamp', 0.55), PLINTH = S('#6c6e70', 'gloss', 0.5), WOOD = S('#b98a55', 'wood', 0.5), DARKW = S('#5b3c26', 'wood', 0.5), NET = S('#eef0f0', 'cloth', 0), WINE = S('#7d1d2a', 'gloss', 0.5), NAVY = S('#1d2f57', 'gloss', 0.5), GRID = S('#dfe0dc', 'ceil'), SKY = S('#b9d3df', 'gloss', 0.15);
const T4 = [[0, 0], [1, 0], [1, 1], [0, 1]], GLASS = new Map([...PLAN.wins, ...PANES].map(p => [p.w, p]));
const along = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), ord = (a, b) => (a < b ? [a, b] : [b, a]);

/* ---- the light of each room ---- */
const sun = w => ({ p: [w.u - w.nu * w.t, w.v - w.nv * w.t, (w.y0 + w.y1) / 2], n: [-w.nu, -w.nv], area: w.w * (w.y1 - w.y0) * 0.85 });
const LIGHTS = new Map(), BEAMS = FRAMES.slice(0, -1).map((u, i) => (u + FRAMES[i + 1]) / 2), ROWS = [-16.5, -9.5, -3.2, 3.2, 9.5, 16.5], LAMP_Y = v => ceil(v) - 1.15;
function lampsOf(r) {
  if (r.id === 'hall') return BEAMS.flatMap(u => ROWS.map(v => ({ p: [u, v, LAMP_Y(v)], i: 8 })));
  if (r.id === 'foyer') return [[-14.6, -8], [-14.6, -2.7], [-14.6, 2.7], [-14.6, 8], [-10.6, -4.6], [-10.6, 4.6], [-3.4, -4.6], [-3.4, 4.6], [-1.7, -2.2], [-1.7, 2.2]].map(([u, v]) => ({ p: [u, v, (u < BF ? 6.6 : inner(u)) - 0.05], top: u < BF ? 6.6 : inner(u), i: 6.5, kind: 'panel' }));
  if (r.stairs) return [LOW + 2.6, UP + 2.4].map(y => ({ p: [-0.9, (r.stairs.c0 + r.stairs.c1) / 2, y], top: y + 0.4, i: 3.2, kind: null }));
  const a = r.parts[0], n = Math.max(1, Math.round((a.u1 - a.u0) / 3)), m = Math.max(1, Math.round((a.v1 - a.v0) / 3.2)), out = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) out.push({ p: [a.u0 + (a.u1 - a.u0) * (i + 0.5) / n, a.v0 + (a.v1 - a.v0) * (j + 0.5) / m, r.y1 - 0.02], top: r.y1, i: r.look === 'shed' ? 3.2 : 3, kind: 'panel' }); return out;
}
function lightOf(id) {
  let l = LIGHTS.get(id); if (l) return l; const r = rooms.get(id); l = new Light(r, wins.filter(w => w.room === id).map(sun), lampsOf(r), id === 'foyer' ? 0.25 : 0.06); if (id === 'hall') l.day = 0.12; LIGHTS.set(id, l); return l;
}
const nook = (y0, y1) => (u, v, y) => (1 - 0.3 * Math.exp((y0 - y) / 0.25)) * (1 - 0.25 * Math.exp((y - y1) / 0.35));

/* ---- walls, floors, ceilings ----
   The wall p → q with the masonry towards out; look: its surface by the height, or one for all; cut: the heights it is cut at; top(u, v): where
   a sloping ceiling ends it */
function wall(P, p, q, out, y0, y1, k, { cut = [], step = 1.8, top = null } = {}) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-out[0], -out[1], 0], look = typeof k === 'function' ? k : () => k, at = s => [p[0] + t[0] * s, p[1] + t[1] * s];
  for (const c of faces(p, q, out, y0, y1)) {
    if (c.s1 - c.s0 < 0.004) continue; const Y = [c.y0, ...cut.filter(y => y > c.y0 + 0.01 && y < c.y1 - 0.01), c.y1].sort((a, b) => a - b), m = Math.max(1, Math.ceil((c.s1 - c.s0) / step));
    for (let i = 0; i < m; i++) { const a = c.s0 + (c.s1 - c.s0) * i / m, b = c.s0 + (c.s1 - c.s0) * (i + 1) / m, A = at(a), B = at(b), ta = top ? top(...A) : 99, tb = top ? top(...B) : 99; for (let j = 0; j + 1 < Y.length; j++) { const h0 = Y[j], ha = Math.max(h0, Math.min(Y[j + 1], ta)), hb = Math.max(h0, Math.min(Y[j + 1], tb)); if (ha + hb - 2 * h0 > 0.005) P.face([[...A, h0], [...B, h0], [...B, hb], [...A, ha]], n, [[a, h0], [b, h0], [b, hb], [a, ha]], look((h0 + Y[j + 1]) / 2)); } }
  }
}
/* A wall and a ceiling are single sheets, and the map of the sun's shadows is coarse: a second sheet behind each keeps the sun out of their joints */
const DEEPER = 0.16;
function screen(P, p, q, out, y0, y1, top = null) { const o = out.map(x => x * DEEPER); for (const c of faces(p, q, out, y0, y1)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = (s, y) => { const u = p[0] + t[0] * s, v = p[1] + t[1] * s; return [u + o[0], v + o[1], top ? Math.min(y, Math.max(c.y0, top(u, v) + 0.1)) : y]; }; P.face([at(c.s0, c.y0), at(c.s1, c.y0), at(c.s1, c.y1), at(c.s0, c.y1)], [-out[0], -out[1], 0], T4, CEIL); } }
const slab = (P, u0, u1, v0, v1, y, k, up = true, step = 2) => { const U = along(u0, u1, Math.max(1, Math.ceil((u1 - u0) / step))), V = along(v0, v1, Math.max(1, Math.ceil((v1 - v0) / step))), h = typeof y === 'function' ? y : () => y; for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) { const Q = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]]; P.face(Q.map(p => [...p, h(...p)]), [0, 0, up ? 1 : -1], Q, k); } };
function room(P, id, { look, floor, ceiling = GRID }) {
  const r = rooms.get(id), l = lightOf(id); P.room(l, nook(r.y0, r.y1)); P.seed(r.y0 * 3);
  for (const a of r.parts) { const top = r.stairs ? a.top : null; for (const [p, q, n] of edges(a.ring)) { wall(P, p, q, n, r.y0, r.y1, look(r.y0), { cut: [r.y0 + 0.1, r.y0 + 1.1, r.y0 + 2], top }); screen(P, p, q, n, r.y0, r.y1, top); } P.room(l); if (floor) plane(P, a, r.y0, true, floor); if (!r.stairs) plane(P, a, r.y1, false, ceiling); else slab(P, a.u0, a.u1, a.v0, a.v1, a.top, CEIL, false, 0.6); }
  for (const q of l.lamps) { if (q.kind) LAMP[q.kind](P, q.p[0], q.p[1], q.p[2], q.top); else { P.small(...q.p, 1); P.turn(q.p[0], q.p[1], q.p[2] - 0.1, [[0, 0], [0.12, 0.04], [0.15, 0.14], [0.08, 0.24]], 8, GLOW); P.free(); } }
}
const plain = (k, dado = null) => y0 => h => (h < y0 + 0.1 ? PLINTH : dado && h < y0 + 1.1 ? dado : k);

/* ---- windows and doors from within ---- */
function window1(P, panes, w, k) {
  const X = place(w), { at, side } = X, h = w.w / 2, l = lightOf(w.room), z = GLASS.get(w); P.room(l); P.seed(w.y0 * 9);
  for (const s of SD) P.face([at(s * h, DEEP, w.y0), at(s * h, w.t, w.y0), at(s * h, w.t, w.y1), at(s * h, DEEP, w.y1)], [-s * side[0], -s * side[1], 0], T4, k); for (const [y, f] of [[w.y0, 1], [w.y1, -1]]) P.face([at(-h, DEEP, y), at(h, DEEP, y), at(h, w.t, y), at(-h, w.t, y)], [0, 0, f], T4, k);
  if (z) { z.tint = w.look === 'bay' ? [110, 42, 40] : [205, 210, 212]; windowPane(panes, PLAN, z, null); }
}
const roomAt = d => { const m = (d.lo + d.hi) / 2, [u, v] = d.ax === null ? [d.u, d.v] : d.ax === 'u' ? [m, d.c] : [d.c, m]; return d.y0 > 4 ? (u > -0.3 || Math.abs(v) > HV - 1 ? 'hall' : Math.abs(v) > IN ? (u < MID ? 'upper' : 'over') + (v < 0 ? 'N' : 'S') : 'foyer') : u > HU - 1 ? (v > 7.9 && v < 13 ? 'store' : v > 0.2 && v < 7.9 ? 'garage' : v < 0.2 && v > -8 ? 'plant' : 'hall') : u > -0.3 ? 'hall' : Math.abs(v) < IN + 0.1 || d.ax === null ? 'foyer' : 'lobby' + (v < 0 ? 'N' : 'S'); };
function door1(P, d) {
  if (d.out) return; const X = place(d), { at, side, n } = X, T = d.hi - d.lo, h = d.w / 2, y = d.y0; P.room(lightOf(roomAt(d))); P.seed(d.c * 9);
  const jamb = d.leaf === 'glazed' ? ALU : d.leaf === 'roll' || d.leaf === 'steel' ? ZINC : WHITE; for (const s of SD) P.face([at(s * h, 0, y), at(s * h, T, y), at(s * h, T, d.y1), at(s * h, 0, d.y1)], [-s * side[0], -s * side[1], 0], T4, jamb); P.face([at(-h, 0, d.y1), at(h, 0, d.y1), at(h, T, d.y1), at(-h, T, d.y1)], [0, 0, -1], T4, jamb); P.face([at(-h, 0, y + 0.004), at(h, 0, y + 0.004), at(h, T, y + 0.004), at(-h, T, y + 0.004)], [0, 0, 1], T4, CONC);
  const bar = (a, b, q0, q1, y0, y1, k) => { const A = at(a, q0, 0), B = at(b, q1, 0), [u0, u1] = ord(A[0], B[0]), [v0, v1] = ord(A[1], B[1]); P.box(u0, u1, v0, v1, y0, y1, k); };
  for (const q of [[-0.04, 0], [T, T + 0.04]]) { for (const s of SD) bar(s * h, s * (h + 0.08), ...q, y, d.y1 + 0.08, jamb); bar(-h, h, ...q, d.y1, d.y1 + 0.08, jamb); } if (!d.leaf) return; void n;
  { const [u, v] = at(0, T + 0.5, y); for (const [id, r] of rooms) if (Math.abs(r.y0 - y) < 0.7 && r.parts.some(a => u > a.u0 && u < a.u1 && v > a.v0 && v < a.v1)) P.room(lightOf(id)); }
  P.small(...at(0, T + 0.4, y + 1.3), 5); const H = d.y1 - y - 0.03;
  if (d.leaf === 'roll') bar(-h - 0.05, h + 0.05, T + 0.02, T + 0.4, d.y1 + 0.02, d.y1 + 0.42, ZINC);
  else if (d.leaf === 'glazed') for (const s of SD) { const a = s * (h - 0.05), b = s * h, D0 = -0.02 - h, D1 = -0.02; for (const [q0, q1] of [[D0, D0 + 0.09], [D1 - 0.09, D1]]) bar(a, b, q0, q1, y + 0.01, y + H, ALU); for (const [y0, y1] of [[0.01, 0.22], [1, 1.07], [H - 0.1, H]]) bar(a, b, D0, D1, y + y0, y + y1, ALU); bar(s * (h - 0.09), s * (h - 0.05), D0 + 0.12, D0 + 0.15, y + 0.9, y + 1.25, STEEL); }
  else { const lw = d.w - 0.04, q0 = T + 0.03, k = d.leaf === 'steel' ? S('#7d8285', 'gloss', 0.5) : S('#dcdfe0', 'gloss', 0.45); bar(-h, -h + 0.045, q0, q0 + lw, y + 0.01, y + H, k); bar(-h - 0.05, -h + 0.095, q0 + lw - 0.12, q0 + lw - 0.09, y + 1, y + 1.05, STEEL); }
  P.free();
}
// a word in strokes: at(s, y) a point s metres along the line from its middle, y up
const WIDE = { I: 0.02, L: 0.5, E: 0.54, H: 0.6, ' ': 0.45 };
function word(P, text, at, H, k, th = 0.13 * H) { const gap = 0.2, w = c => (WIDE[c] ?? 0.64) * H, long = [...text].reduce((s, c) => s + w(c) + gap * H, -gap * H); let s = -long / 2; for (const c of text) { for (const L of ABC[c] || []) for (let i = 0; i + 1 < L.length; i++) P.bar(at(s + L[i][0] * H, L[i][1] * H), at(s + L[i + 1][0] * H, L[i + 1][1] * H), th, k); s += w(c) + gap * H; } }
const rail1 = (P, [u0, v0, y0, u1, v1, y1], h = 1.05) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 1.4)), at = (t, z) => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y0 + (y1 - y0) * t + z]; for (let i = 0; i < Math.ceil(L / 6); i++) { const m = Math.ceil(L / 6), a = i / m, b = (i + 1) / m; P.small(...at((a + b) / 2, 0.8), 3); P.bar(at(a, h), at(b, h), 0.05, BLACK, 6); for (const z of [0.3, 0.55, 0.8]) P.bar(at(a, z), at(b, z), 0.022, BLACK); } for (let i = 0; i <= n; i++) { P.small(...at(i / n, 0.8), 3); P.bar(at(i / n, 0), at(i / n, h), 0.045, BLACK); } P.free(); };

/* ---- the hall: its walls, the frames, the ceiling, the floor with the ice ---- */
function* hall(P) {
  const l = lightOf('hall'), [u0, u1, v0, v1] = HALL, look = h => (h < FL + 0.12 ? PLINTH : h < 3.2 ? BLOCK : h < 3.35 ? BLUE : PANEL), cut = [FL + 0.12, 3.2, 3.35, UP, 6.2, 8.2, 10.2, 12.2]; P.room(l, nook(FL, 99)); P.seed(5); const top = (u, v) => ceil(v);
  for (const [p, q, n] of edges(boxRing(...HALL))) { const end = Math.abs(n[0]) > 0.5; wall(P, p, q, n, FL, end ? 9 : 14.15, look, { cut, step: 2, top }); screen(P, p, q, n, FL, end ? 9 : 14.15, top); yield; }
  // the gables over that, the window in the front one
  for (const [u, o] of [[u0, 1], [u1, -1]]) for (const d of [0, DEEPER]) { const V = [-HV + WALL, ...along(-20, -12, 4), -9.5, -7, -5, -3.6, -1.8, 0, 1.8, 3.6, 5, 7, 9.5, ...along(12, 20, 4), HV - WALL]; for (let i = 0; i + 1 < V.length; i++) { const [a, b] = [V[i], V[i + 1]], x = u - d * o, lift = d ? 0.1 : 0, face = (y0, y1) => { const ta = Math.min(y1, ceil(a) + lift), tb = Math.min(y1, ceil(b) + lift); if (ta > y0 || tb > y0) P.face([[x, a, y0], [x, b, y0], [x, b, Math.max(y0, tb)], [x, a, Math.max(y0, ta)]], [o, 0, 0], [[a, y0], [b, y0], [b, tb], [a, ta]], d ? CEIL : PANEL); }; if (o > 0 && Math.abs(a + b) < 7.2) { face(9, 10.4); face(13.1, 20); } else face(9, 20); } } yield;
  P.room(l); const V = [-HV + WALL, -16.5, -12, -8, -4, 0, 4, 8, 12, 16.5, HV - WALL], U = along(u0, u1, 24); for (let j = 0; j + 1 < V.length; j++) { const [a, b] = [V[j], V[j + 1]], m = Math.hypot(b - a, ceil(b) - ceil(a)), n = [0, (ceil(b) - ceil(a)) / m, -(b - a) / m]; for (let i = 0; i + 1 < U.length; i++) { const Q = [[U[i], a], [U[i + 1], a], [U[i + 1], b], [U[i], b]]; P.face(Q.map(([u, v]) => [u, v, ceil(v)]), n, Q, i % 2 ? CEIL : S('#d5d8d7')); } P.face([[u0 - 0.2, a, ceil(a) + 0.15], [u1 + 0.2, a, ceil(a) + 0.15], [u1 + 0.2, b, ceil(b) + 0.15], [u0 - 0.2, b, ceil(b) + 0.15]], n, T4, CEIL); yield; }
  // the floor round the rink, the ice
  const { u: cu, a, b: rb, r } = RINK; slab(P, u0, cu - a, v0, v1, FL, RUBBER); slab(P, cu + a, u1, v0, v1, FL, RUBBER); for (const s of SD) slab(P, cu - a, cu + a, ...ord(rb * s, (HV - WALL) * s), FL, RUBBER); yield;
  const half = u => { const d = Math.max(0, Math.abs(u - cu) - (a - r)); return rb - r + Math.sqrt(Math.max(0, r * r - d * d)); }, X = [...along(cu - a, cu - a + r, 10), ...along(cu - a + r, cu + a - r, 22).slice(1), ...along(cu + a - r, cu + a, 10).slice(1)];
  for (let i = 0; i + 1 < X.length; i++) { const [p, q] = [X[i], X[i + 1]], A = half(p), B = half(q), N = 14; for (let j = 0; j < N; j++) { const t = j / N * 2 - 1, w = (j + 1) / N * 2 - 1, Q = [[p, A * t], [q, B * t], [q, B * w], [p, A * w]]; P.face(Q.map(x => [...x, FL + 0.006]), [0, 0, 1], Q.map(([u, v]) => [u - cu, v]), ICE); } for (const s of SD) if (A < rb - 0.01 || B < rb - 0.01) P.face([[p, A * s, FL], [q, B * s, FL], [q, rb * s, FL], [p, rb * s, FL]], [0, 0, 1], T4, RUBBER); } yield;
  // the frames: two columns, a beam under each slope of the roof; the purlins; red ties at both ends
  for (const u of FRAMES) {
    P.room(l); P.seed(u); for (const s of SD) { const y = u > STAND.u0 && u < STAND.u1 + 4.6 ? UP : FL; P.box(u - 0.13, u + 0.13, ...ord(20.55 * s, 21 * s), y, 8.9, TIMBER, 'y-y+'); P.box(u - 0.2, u + 0.2, ...ord(20.5 * s, 21 * s), y, y + 0.25, BLACK, 'y-');
      const G = [[HV - WALL, 0.55], [12, 1.05], [6, 0.95], [0, 1.0]]; for (let i = 0; i + 1 < G.length; i++) { const [[p, dp], [q, dq]] = [G[i], G[i + 1]], yp = ceil(p), yq = ceil(q); for (const o of SD) P.face([[u + 0.13 * o, p * s, yp - dp], [u + 0.13 * o, q * s, yq - dq], [u + 0.13 * o, q * s, yq], [u + 0.13 * o, p * s, yp]], [o, 0, 0], [[p, 0], [q, 0], [q, 1], [p, 1]], TIMBER); P.face([[u - 0.13, p * s, yp - dp], [u + 0.13, p * s, yp - dp], [u + 0.13, q * s, yq - dq], [u - 0.13, q * s, yq - dq]], [0, 0, -1], [[0, p], [1, p], [1, q], [0, q]], TIMBER); } } yield;
  }
  void GABLE; for (const v of [3, 7.2, 11.4, 15.2, 18.6]) for (const s of SD) for (let i = 0; i < 6; i++) { const a = u0 + (u1 - u0) * i / 6, b = u0 + (u1 - u0) * (i + 1) / 6; P.box(a, b, v * s - 0.05, v * s + 0.05, ceil(v) - 0.17, ceil(v) + 0.02, STEEL, 'y+'); } yield;
  for (const s of SD) for (const i of [0, 5, 10]) { const [a, b] = [FRAMES[i], FRAMES[i + 1]], v = 20.9 * s; P.bar([a, v, UP + 0.3], [b, v, 8.5], 0.07, RED); P.bar([b, v, UP + 0.3], [a, v, 8.5], 0.07, RED); } yield;
  // the lamps
  for (const q of l.lamps) { const [u, v, y] = q.p; P.small(u, v, y - 0.5, 1); P.box(u - 0.9, u + 0.9, v - 0.2, v + 0.2, y, y + 0.08, ZINC, 'y-'); P.face([[u - 0.88, v - 0.18, y], [u + 0.88, v - 0.18, y], [u + 0.88, v + 0.18, y], [u - 0.88, v + 0.18, y]], [0, 0, -1], T4, GLOW); for (const s of SD) P.bar([u + 0.7 * s, v, y + 0.08], [u + 0.7 * s, v, ceil(v)], 0.012, BLACK); } P.free(); yield;
  // two long ducts of the air under the eaves
  for (const s of SD) { P.room(l); const v = 18.2 * s, y = 8.15, m = 16; for (let i = 0; i < m; i++) { const a = 5 + 61 * i / m, b = 5 + 61 * (i + 1) / m; P.bar([a, v, y], [b, v, y], 0.66, ZINC, 12); P.bar([b - 0.03, v, y], [b + 0.03, v, y], 0.72, STEEL, 12); } for (let u = 8; u < 64; u += 5.8) P.bar([u, v, y + 0.3], [u, v, ceil(18.2)], 0.03, BLACK); yield; }
}
/* the boards with the glass on them; the gates in them */
function* boards(P, panes) {
  const l = lightOf('hall'), y1 = FL + RINK.h; P.room(l); P.seed(7);
  for (const [u0, v0, u1, v1] of WALLS) {
    const L = Math.hypot(u1 - u0, v1 - v0), t = [(u1 - u0) / L, (v1 - v0) / L]; let n = [t[1], -t[0]]; if ((u0 + u1 - 2 * RINK.u) * n[0] + (v0 + v1) * n[1] < 0) n = [-n[0], -n[1]]; const m = Math.max(1, Math.ceil(L / 2)), at = (s, d, y) => [u0 + t[0] * s + n[0] * d, v0 + t[1] * s + n[1] * d, y];
    for (let i = 0; i < m; i++) { const a = L * i / m, b = L * (i + 1) / m, q = (d, lo, hi, N, k) => P.face([at(a, d, lo), at(b, d, lo), at(b, d, hi), at(a, d, hi)], N, [[a, lo], [b, lo], [b, hi], [a, hi]], k), I = [-n[0], -n[1], 0], O = [...n, 0]; q(0, FL, FL + 0.24, I, YELLOW); q(0, FL + 0.24, y1 - 0.08, I, BOARD); q(-0.012, y1 - 0.08, y1 + 0.02, I, BLUE); q(THICK_B, FL, y1 - 0.06, O, WHITE); q(THICK_B + 0.01, y1 - 0.06, y1 + 0.02, O, BLUE); P.face([at(a, -0.012, y1 + 0.02), at(b, -0.012, y1 + 0.02), at(b, THICK_B + 0.01, y1 + 0.02), at(a, THICK_B + 0.01, y1 + 0.02)], [0, 0, 1], T4, BLUE); }
    for (const [s, w] of [[0, -1], [L, 1]]) P.face([at(s, 0, FL), at(s, THICK_B, FL), at(s, THICK_B, y1), at(s, 0, y1)], [t[0] * w, t[1] * w, 0], T4, WHITE);
  } yield;
  // names on the boards, as on those of the hall: of the town and its rink
  for (const [u, s, text, k] of [[16.5, -1, 'DAUGAVPILS', NAVY], [54, -1, 'LEDUS HALLE', RED], [24.5, 1, 'DAUGAVPILS', RED], [47, 1, 'LEDUS HALLE', NAVY]]) { P.small(u, 13 * s, FL + 0.7, 2); word(P, text, (x, y) => [u - x * s, 13.985 * s, FL + 0.42 + y], 0.42, k, 0.07); } P.free(); yield;
  for (const z of PANES) {
    const w = z.w, X = place(w), h = w.w / 2; z.tint = [200, 208, 212]; windowPane(panes, PLAN, z, null); P.small(w.u, w.v, w.y0 + 0.8, 1);
    for (const s of SD) P.bar(X.at(s * h, 0.02, w.y0), X.at(s * h, 0.02, w.y1 + 0.03), 0.045, STEEL); P.bar(X.at(-h, 0.02, w.y1 + 0.02), X.at(h, 0.02, w.y1 + 0.02), 0.035, STEEL); P.bar(X.at(-h, 0.02, w.y0 + 0.03), X.at(h, 0.02, w.y0 + 0.03), 0.04, STEEL);
  } P.free(); yield;
  // the leaves of the gates, open away from the ice
  for (const g of GATES) { const out = g.side[1] === '+' ? 1 : -1, v = g.side[0] === 'v', b = (v ? RINK.b : RINK.a) + THICK_B, lw = Math.min(1.02, 2 * g.w), leaf = s => { const p = v ? [[g.c + s * g.w - 0.03, g.c + s * g.w + 0.03], ord(b * out, (b + lw) * out)] : [ord(RINK.u + b * out, RINK.u + (b + lw) * out), [g.c + s * g.w - 0.03, g.c + s * g.w + 0.03]]; P.small(p[0][0], p[1][0], FL + 0.7, 2); P.box(...p[0], ...p[1], FL + 0.04, FL + RINK.h, BOARD); P.box(...p[0], ...p[1], FL + RINK.h, FL + RINK.h + 0.05, BLUE); }; leaf(1); if (g.w > 1) leaf(-1); } P.free(); yield;
}
/* the stands, the walks over them, the gallery, the flights at their ends */
function* stands(P) {
  const l = lightOf('hall'), { u0, u1, v, n, d } = STAND; P.seed(3);
  for (const s of SD) {
    P.room(l); const U = along(u0, u1, 27), strip = (a, b, N, k) => { for (let i = 0; i < 27; i++) P.face([[U[i], a[0], a[1]], [U[i + 1], a[0], a[1]], [U[i + 1], b[0], b[1]], [U[i], b[0], b[1]]], N, [[U[i], a[1]], [U[i + 1], a[1]], [U[i + 1], b[1] + 0.3], [U[i], b[1] + 0.3]], k); };
    for (let i = 0; i <= n; i++) { const a = (v + d * i) * s, lo = i ? rowY(i - 1) : FL, hi = rowY(i); strip([a, lo], [a, hi], [0, -s, 0], BLOCK); strip([a, hi], [i < n ? (v + d * (i + 1)) * s : (HV - WALL) * s, hi], [0, 0, 1], i < n ? CONC : LINO); yield; }
    for (const [u, o] of [[u0, -1], [u1, 1]]) for (let i = 0; i <= n; i++) { const a = (v + d * i) * s, b = i < n ? (v + d * (i + 1)) * s : (HV - WALL) * s, y = rowY(i); if (o > 0 && i === n) continue; P.face([[u, a, FL], [u, b, FL], [u, b, y], [u, a, y]], [o, 0, 0], [[a, FL], [b, FL], [b, y], [a, y]], BLOCK); }
    // yellow noses on the steps of the aisles
    for (const c of [11, 28, 46]) for (let i = 1; i <= n; i++) { const a = (v + d * i) * s; P.box(c - 0.58, c + 0.58, ...ord(a - 0.012 * s, a + 0.05 * s), rowY(i) - 0.05, rowY(i) + 0.006, YELLOW); }
    for (const t of things) if (t.step && t.v0 * s > 0 && t.u0 > 0) P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, CONC, 'y-');
    // the walk on to the gallery, the flight down at the far end
    const [a, b] = ord(WALKV * s, (HV - WALL) * s); slab(P, WALL, u0, a, b, UP, LINO); slab(P, WALL, u0, a, b, UP - 0.25, CEIL, false); P.face([[2.6, WALKV * s, UP - 0.25], [u0, WALKV * s, UP - 0.25], [u0, WALKV * s, UP], [2.6, WALKV * s, UP]], [0, -s, 0], T4, BLUE);
    { const N = 17, run = 4.6 / N, h = (UP - FL) / N; for (let i = 0; i < N; i++) { const y = UP - h * (i + 1), p = u1 + run * i; P.face([[p, a, y], [p + run, a, y], [p + run, b, y], [p, b, y]], [0, 0, 1], T4, CONC); P.face([[p + run, a, y - h], [p + run, b, y - h], [p + run, b, y], [p + run, a, y]], [1, 0, 0], T4, BLOCK); P.face([[p, WALKV * s, FL], [p + run, WALKV * s, FL], [p + run, WALKV * s, y], [p, WALKV * s, y]], [0, -s, 0], [[p, FL], [p + run, FL], [p + run, y], [p, y]], BLOCK); } P.face([[u1, a, UP - h], [u1, b, UP - h], [u1, b, UP], [u1, a, UP]], [1, 0, 0], T4, BLOCK); } yield;
  }
  P.room(l); slab(P, WALL, 2.6, -WALKV, WALKV, UP, LINO); slab(P, WALL, 2.6, -WALKV, WALKV, UP - 0.25, CEIL, false); { const V = along(-WALKV, WALKV, 20); for (let i = 0; i < 20; i++) P.face([[2.6, V[i], UP - 0.25], [2.6, V[i + 1], UP - 0.25], [2.6, V[i + 1], UP], [2.6, V[i], UP]], [1, 0, 0], T4, BLUE); } yield;
  for (const t of things) if (t.round && t.u0 > 0 && t.u1 < 8) { const u = (t.u0 + t.u1) / 2, w = (t.v0 + t.v1) / 2; P.small(u, w, FL + 1.6, 2); P.turn(u, w, t.y0, [[0.1, 0], [0.1, t.y1 - t.y0]], 10, STEEL); } P.free(); yield;
  for (const r of rails) if (Math.max(Math.abs(r[1]), Math.abs(r[4])) < HV && r[0] > 0) { rail1(P, r, r[2] < 3 ? 0.95 : 1.05); yield; }
}
// what hangs on the walls: the score board, the flag, the number of Pelšs; the red post of the name by the doors
function* signs(P) {
  const u = HU - WALL - 0.02, at = v0 => (s, y) => [u - 0.16, v0 + s, y]; P.small(60, 0, 8, 1); P.box(u - 0.14, u, -2.6, 2.6, 7.2, 9.1, BLACK); const LED = S('#ff5a2a', 'lamp', 0.6), L2 = S('#ffd04a', 'lamp', 0.5); for (const [v0, t, k] of [[-1.7, '2', LED], [1.7, '3', LED]]) word(P, t, (s, y) => at(v0)(s, 7.65 + y), 0.95, k, 0.12); for (const y of [7.95, 8.3]) P.box(u - 0.2, u - 0.14, -0.05, 0.05, y, y + 0.1, L2);
  for (const [v0, t] of [[-1.7, 'DSS'], [1.7, 'VIESI']]) word(P, t, (s, y) => at(v0)(s, 8.78 + y), 0.2, S('#eef0f0', 'lamp', 0.3), 0.03); yield;
  P.small(66, -9, 7, 1); P.box(u - 0.04, u, -10.1, -8.3, 5.9, 8.7, BOARD); P.box(u - 0.05, u, -10.1, -8.3, 8.45, 8.7, WINE); P.box(u - 0.05, u, -10.1, -8.3, 5.9, 6.1, WINE); word(P, 'PELŠS', (s, y) => [u - 0.06, -9.2 + s, 7.85 + y], 0.32, WINE, 0.05); word(P, '23', (s, y) => [u - 0.06, -9.2 + s, 6.4 + y], 1.05, WINE, 0.16); yield;
  P.small(66, 9, 7, 1); for (const [y0, y1, k] of [[6.2, 6.84, WINE], [6.84, 7.16, BOARD], [7.16, 7.8, WINE]]) P.box(u - 0.03, u, 7.6, 10.8, y0, y1, k); P.free(); yield;
  const f = 15.74; P.small(35, -15, 2.2, 1); P.box(23, 47.4, -f, -f + 0.03, FL + 0.9, FL + 1.7, BOARD); P.box(23, 47.4, -f, -f + 0.035, FL + 1.64, FL + 1.72, BLUE); word(P, 'DAUGAVPILS LEDUS SPORTA SKOLA', (s, y) => [35.2 + s, -f + 0.04, FL + 1.06 + y], 0.42, NAVY, 0.07); P.free(); yield;
}

/* ---- the front block ---- */
function* frontBlock(P, panes) {
  const r = rooms.get('foyer'), l = lightOf('foyer'), [arch, mid] = r.parts, top = (u) => inner(u); P.room(l, nook(LOW, 9)); P.seed(4); const look = h => (h < LOW + 0.1 ? PLINTH : WHITE);
  for (const [p, q, n] of edges(arch.ring)) { wall(P, p, q, n, LOW, 6.6, look, { cut: [LOW + 0.1, 3] }); screen(P, p, q, n, LOW, 6.6); } yield; for (const [p, q, n] of edges(mid.ring)) { wall(P, p, q, n, LOW, 7.65, look, { cut: [LOW + 0.1, 3, UP], top }); screen(P, p, q, n, LOW, 7.65, top); } yield;
  P.room(l); plane(P, arch, LOW, true, TILE); plane(P, arch, 6.6, false, GRID); slab(P, mid.u0, -3.25, mid.v0, mid.v1, LOW, TILE); yield;
  { const { u, v, h, y0, top: yt } = PYRAMID, a = h - 0.15, [x0, x1, z0, z1] = [u - a, u + a, v - a, v + a]; for (const [p, q, s, t] of [[mid.u0, x0, mid.v0, mid.v1], [x1, mid.u1, mid.v0, mid.v1], [x0, x1, mid.v0, z0], [x0, x1, z1, mid.v1]]) { slab(P, p, q, s, t, inner, CEIL, false, 1.6); slab(P, p - 0.12 * (p === mid.u0), q + 0.3 * (q === mid.u1), s - 0.15 * (s === mid.v0), t + 0.15 * (t === mid.v1), u => inner(u) + 0.1, CEIL, false, 9); }
    // the shaft up into the pyramid, its glass with the sky behind it
    const C = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], yb = Math.max(y0 + 0.2, inner(x1) + 0.25); for (let i = 0; i < 4; i++) { const [p, q] = [C[i], C[(i + 1) % 4]], n = [u - (p[0] + q[0]) / 2, v - (p[1] + q[1]) / 2], m = Math.hypot(...n), N = [n[0] / m, n[1] / m]; P.room(l); P.face([[...p, inner(p[0])], [...q, inner(q[0])], [...q, yb], [...p, yb]], [...N, 0], T4, WHITE); P.small(u, v, yb, 1); P.cube = P.cube.map(() => [1.5, 0.03]); P.face([[...p, yb], [...q, yb], [u, v, yt - 0.2]], [N[0] * 0.7, N[1] * 0.7, -0.7], T4.slice(0, 3), SKY); P.small(u, v, yb, 1); for (const t of [0, 0.25, 0.5, 0.75]) P.bar([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, yb], [u, v, yt - 0.22], 0.06, S('#8d2f2b', 'metal', 0.5)); for (const t of [0.35, 0.68]) { const e = ([a, b]) => [a + (u - a) * t, b + (v - b) * t, yb + (yt - 0.2 - yb) * t - 0.02]; P.bar(e(p), e(q), 0.05, S('#8d2f2b', 'metal', 0.5)); } P.free(); } } yield;
  // the podium, the gallery over it, the columns, the lamps
  P.room(l); for (const t of things) if (t.podium) { P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, TILE, 'y-'); P.box(t.u0 - 0.01, t.u0 + 0.05, t.v0, t.v1, t.y1 - 0.04, t.y1 + 0.005, YELLOW); } slab(P, -2.9, -0.4, mid.v0, mid.v1, UP, LINO); slab(P, -2.9, -0.4, mid.v0, mid.v1, UP - 0.25, CEIL, false); P.face([[-2.9, mid.v0, UP - 0.25], [-2.9, mid.v1, UP - 0.25], [-2.9, mid.v1, UP], [-2.9, mid.v0, UP]], [-1, 0, 0], T4, BLUE);
  for (const t of things) if (t.round && t.u1 < 0 && t.u0 > BF && t.y1 - t.y0 > 2) { const u = (t.u0 + t.u1) / 2, v = (t.v0 + t.v1) / 2, h = t.y1 - t.y0; P.small(u - 0.4, v, LOW + 2, 1); P.turn(u, v, t.y0, [[(t.u1 - t.u0) / 2, 0], [(t.u1 - t.u0) / 2, h]], 12, ALU); } P.free(); for (const q of l.lamps) LAMP.panel(P, q.p[0], q.p[1], q.p[2], q.top); for (const q of rails) if (q[0] < 0 && Math.abs(q[1]) < IN) rail1(P, q); yield;
  // over the doors to the ice, the name
  P.small(-2, 0, 5.8, 1); word(P, 'LEDUS HALLE', (s, y) => [-0.44, s, 6.55 + y], 0.34, RED, 0.06); P.free(); yield;
  const KIND = { cafe: { look: plain(WHITE, S('#8a6a45', 'wood', 0.4)), floor: S('#9c8f7c', 'tiles', 0.3) }, skates: { look: plain(WHITE, S('#4b6d8e', 'gloss', 0.5)), floor: RUBBER }, lobby: { look: plain(WHITE, S('#9aa6ad', 'gloss', 0.5)), floor: RUBBER }, office: { look: plain(WHITE), floor: LINO }, gym: { look: plain(WHITE, S('#b3232a', 'gloss', 0.5)), floor: RUBBER }, bay: { look: plain(WHITE), floor: RUBBER } };
  for (const [id, q] of rooms) { const k = KIND[q.look]; if (!k) continue; room(P, id, k); yield; if (q.stairs) { steps(P, q, lightOf(id), { set: things, tread: CONC, side: WHITE }); yield; } }
  for (const w of wins) if (w.room && w.room !== 'hall') { window1(P, panes, w, ALU); yield; }
  for (const d of doors) if (!/^(hall|garage|plant|store)$/.test(roomAt(d))) { door1(P, d); yield; }
}
function* annex(P) { for (const id of ['garage', 'plant', 'store']) { room(P, id, { look: plain(S('#c9ccca')), floor: CONC, ceiling: CEIL }); yield; } for (const d of doors) if (/^(garage|plant|store)$/.test(roomAt(d))) { door1(P, d); yield; } void SHED; }

/* ---- what stands in the rooms, by the notes of the plan ---- */
const DRAW = {
  *bench(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y + 0.4, y + 0.46, WOOD); const a = u1 - u0 > v1 - v0, n = Math.max(1, Math.round((a ? u1 - u0 : v1 - v0) / 1.6)); for (let i = 0; i <= n; i++) { const t = 0.12 + ((a ? u1 - u0 : v1 - v0) - 0.24) * i / n; if (a) P.box(u0 + t - 0.03, u0 + t + 0.03, v0 + 0.04, v1 - 0.04, y, y + 0.4, BLACK); else P.box(u0 + 0.04, u1 - 0.04, v0 + t - 0.03, v0 + t + 0.03, y, y + 0.4, BLACK); } },
  *table(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y + 0.7, y + 0.76, WHITE); for (const u of [u0 + 0.1, u1 - 0.1]) P.box(u - 0.03, u + 0.03, v0 + 0.06, v1 - 0.06, y, y + 0.7, BLACK); P.box(u0 + 0.9, u0 + 1.3, v0 + 0.1, v0 + 0.35, y + 0.76, y + 1.02, BLACK); },
  *ads() {},
  *goal(P, { u, s, y }) {
    const C = v => [[u, v, y], [u, v, y + 1.22]]; for (const v of [-0.94, 0.94]) { P.bar(...C(v), 0.06, RED, 8); P.bar([u, v, y + 0.03], [u + 1.05 * s, v * 0.9, y + 0.03], 0.05, RED, 6); P.bar([u, v, y + 1.22], [u + 0.55 * s, v * 0.95, y + 1.2], 0.04, RED, 6); P.bar([u + 0.55 * s, v * 0.95, y + 1.2], [u + 1.05 * s, v * 0.9, y + 0.03], 0.04, RED, 6); } P.bar([u, -0.94, y + 1.22], [u, 0.94, y + 1.22], 0.06, RED, 8); P.bar([u + 1.05 * s, -0.85, y + 0.03], [u + 1.05 * s, 0.85, y + 0.03], 0.05, RED, 6); P.bar([u + 0.55 * s, -0.89, y + 1.2], [u + 0.55 * s, 0.89, y + 1.2], 0.04, RED, 6);
    for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; P.bar([u + 1.05 * s, 0.85 * t, y + 0.03], [u + 0.55 * s, 0.89 * t, y + 1.2], 0.008, NET, 3); P.bar([u, 0.94 * t, y + 1.22], [u + 0.55 * s, 0.89 * t, y + 1.2], 0.008, NET, 3); } for (let i = 1; i < 10; i++) { const t = i / 10, a = u + (1.05 - 0.5 * t) * s, h = y + 0.03 + 1.17 * t; P.bar([a, -0.87, h], [a, 0.87, h], 0.008, NET, 3); for (const v of [-0.9, 0.9]) P.bar([u, v * 1.04, h], [a, v * 0.97, h], 0.008, NET, 3); }
  },
  *duct(P, { u, v, y }) { const m = 8, h = 7; for (let i = 0; i < m; i++) { P.turn(u, v, y + h * i / m, [[0.42, 0], [0.42, h / m]], 14, ZINC); P.turn(u, v, y + h * (i + 1) / m - 0.03, [[0.45, 0], [0.45, 0.06]], 14, STEEL); } P.turn(u, v, y + h, [[0.42, 0], [0.38, 0.3], [0.2, 0.42], [0, 0.45]], 14, ZINC); P.turn(u, v, y, [[0.5, 0], [0.5, 0.08], [0.42, 0.1]], 14, BLACK); },
  // the machine for the ice: a blue body with a white tank, its driver's seat behind, four wheels
  *machine(P, { u0, u1, v0, v1, y }) { P.box(u0 + 0.1, u1 - 0.1, v0 + 0.08, v1 - 0.08, y + 0.35, y + 1.1, BLUE); P.box(u0 + 0.15, u1 - 1.5, v0 + 0.12, v1 - 0.12, y + 1.1, y + 1.95, BOARD); P.box(u1 - 1.4, u1 - 0.95, v0 + 0.3, v1 - 0.3, y + 1.1, y + 1.25, BLACK); P.box(u1 - 1.0, u1 - 0.9, v0 + 0.3, v1 - 0.3, y + 1.25, y + 1.75, BLACK); P.bar([u1 - 0.45, (v0 + v1) / 2, y + 1.1], [u1 - 0.65, (v0 + v1) / 2, y + 1.55], 0.05, BLACK); P.box(u1 - 0.35, u1, v0, v1, y + 0.08, y + 0.5, ZINC); for (const u of [u0 + 0.75, u1 - 1]) for (const v of [v0 + 0.05, v1 - 0.05]) { const o = v < (v0 + v1) / 2 ? -1 : 1; P.bar([u, v, y + 0.4], [u, v + 0.12 * o, y + 0.4], 0.78, BLACK, 14); P.face(Array.from({ length: 14 }, (_, i) => [u + 0.385 * Math.cos(i * TAU / 14), v + 0.12 * o, y + 0.4 + 0.385 * Math.sin(i * TAU / 14)]), [0, o, 0], Array.from({ length: 14 }, () => [0, 0]), BLACK); P.face(Array.from({ length: 12 }, (_, i) => [u + 0.2 * Math.cos(i * TAU / 12), v + 0.125 * o, y + 0.4 + 0.2 * Math.sin(i * TAU / 12)]), [0, o, 0], Array.from({ length: 12 }, () => [0, 0]), ZINC); } },
  *cooler(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y, y + 0.14, BLACK); P.box(u0 + 0.05, u1 - 0.05, v0 + 0.05, v1 - 0.05, y + 0.14, y + 1.05, S('#4c7a62', 'gloss', 0.5)); P.bar([u0 + 0.1, (v0 + v1) / 2, y + 1.4], [u1 - 0.1, (v0 + v1) / 2, y + 1.4], 0.66, ZINC, 12); for (const v of [v0 + 0.3, v1 - 0.3]) { P.bar([u1 - 0.1, v, y + 0.6], [u1 + 0.05, v, y + 0.6], 0.09, STEEL, 8); P.bar([u1 + 0.05, v, y + 0.6], [u1 + 0.05, v, y + 3.1], 0.09, STEEL, 8); } },
  *shelf(P, { u0, u1, v0, v1, y }) { P.box(u0, u0 + 0.03, v0, v1, y, y + 2.1, ZINC); for (let j = 0; j < 5; j++) P.box(u0, u1, v0, v1, y + 0.02 + 0.5 * j, y + 0.05 + 0.5 * j, ZINC); for (let v = v0; v <= v1 + 0.01; v += (v1 - v0) / 4) P.box(u1 - 0.04, u1, v - 0.02, v + 0.02, y, y + 2.1, ZINC); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const v = v0 + 0.12 + (v1 - v0 - 0.3) * i / 6, w = 0.28 + 0.06 * ((i * 3 + j) % 4); if ((i + 2 * j) % 5) P.box(u0 + 0.06, u1 - 0.06, v, v + w, y + 0.05 + 0.5 * j, y + 0.28 + 0.5 * j + 0.03 * (i % 3), [S('#a98a5c'), S('#5c6f80', 'gloss'), S('#b3452f', 'gloss')][(i + j) % 3]); } },
  *counter(P, { u0, u1, v0, v1, y, s }) { P.box(u0, u1, v0, v1, y, y + 1.05, s < 0 ? S('#8a6a45', 'wood', 0.5) : S('#4b6d8e', 'gloss', 0.5)); P.box(u0 - 0.04, u1 + 0.04, v0 - 0.05, v1 + 0.05, y + 1.05, y + 1.1, BOARD); const a = s < 0 ? 'BIĻETES' : 'SLIDAS'; void a; P.box(u0 + 0.4, u0 + 0.75, v0 + 0.15, v0 + 0.4, y + 1.1, y + 1.35, BLACK); P.box(u0 - 0.1, u1 + 0.3, v0 + 0.25, v0 + 0.3, y + 2.25, y + 2.55, s < 0 ? RED : BLUE); },
  *bar(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y, y + 0.95, DARKW); for (const h of [1.35, 1.8, 2.16]) P.box(u0 + 0.1, u1, v0, v1, y + h, y + h + 0.03, DARKW); P.box(u1 - 0.03, u1, v0, v1, y + 0.95, y + 2.2, S('#e0d6c0')); const K = ['#5b2f1c', '#2f6b3a', '#c9a23a', '#8c2b2b', '#dfe3e4']; for (const h of [1.38, 1.83]) for (let i = 0; i < 26; i++) { const v = v0 + 0.1 + (v1 - v0 - 0.2) * i / 26; if (i % 7 !== 3) P.turn(u0 + 0.3, v + 0.05, y + h, [[0.035, 0], [0.035, 0.17], [0.014, 0.22], [0.014, 0.28]], 6, S(K[(i * 3 + Math.round(h)) % 5], 'gloss', 0.2)); } P.box(u0 + 0.1, u0 + 0.5, v0 + 0.5, v0 + 1.1, y + 0.95, y + 1.3, STEEL); },
  *cafe(P, { u, v, y }) { P.turn(u, v, y, [[0.24, 0], [0.24, 0.03], [0.04, 0.05], [0.04, 0.72]], 10, BLACK); P.turn(u, v, y + 0.72, [[0.4, 0], [0.4, 0.035], [0, 0.036]], 18, WOOD); for (const a of [0.4, 2.5, 4.6]) { const c = [u + 0.66 * Math.cos(a), v + 0.66 * Math.sin(a)]; P.turn(...c, y, [[0.17, 0], [0.17, 0.02], [0.025, 0.04], [0.025, 0.43]], 8, STEEL); P.turn(...c, y + 0.43, [[0.18, 0], [0.19, 0.04], [0, 0.05]], 12, RED); } },
  *racks(P, { u0, u1, v0, v1, y }) { for (let j = 0; j < 5; j++) P.box(u0, u1, v0, v1, y + 0.08 + 0.45 * j, y + 0.11 + 0.45 * j, ZINC); for (const u of [u0, (u0 + u1) / 2, u1]) for (const v of [v0, v1]) P.box(u - 0.02, u + 0.02, v - 0.02, v + 0.02, y, y + 2, BLACK); for (let j = 0; j < 4; j++) { for (let i = 0; i < 11; i++) for (const s of SD) { if ((i * 7 + j * 3 + (s > 0 ? 2 : 0)) % 9 === 4) continue; const u = u0 + 0.16 + (u1 - u0 - 0.3) * i / 10.5, v = (v0 + v1) / 2 + 0.14 * s, h = y + 0.11 + 0.45 * j, k = (i + j) % 4 ? BLACK : S('#e6e8ea', 'gloss', 0.4); P.box(u - 0.04, u + 0.04, v - 0.11, v + 0.11, h + 0.07, h + 0.16, k, 'y-'); P.box(u - 0.04, u + 0.04, ...ord(v - 0.11 * s, v + 0.01 * s), h + 0.16, h + 0.29, k, 'y-'); P.box(u - 0.006, u + 0.006, v - 0.12, v + 0.12, h, h + 0.05, STEEL); } yield; } },
  *grinder(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y, y + 0.9, S('#5f6a72', 'gloss', 0.5)); P.box(u0 - 0.03, u1 + 0.03, v0 - 0.03, v1 + 0.03, y + 0.9, y + 0.95, ZINC); P.box(u0 + 0.15, u1 - 0.25, v0 + 0.3, v0 + 0.8, y + 0.95, y + 1.2, BLUE); P.bar([u1 - 0.2, v0 + 0.5, y + 1.05], [u1 - 0.14, v0 + 0.5, y + 1.05], 0.2, CONC, 12); },
  *hooks(P, { u, v0, v1, y }) { P.box(u, u + 0.03, v0, v1, y + 1.6, y + 1.74, WOOD); for (let v = v0 + 0.12; v < v1; v += 0.24) P.bar([u + 0.03, v, y + 1.68], [u + 0.1, v, y + 1.72], 0.018, STEEL); },
  *desk(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y + 0.71, y + 0.75, WOOD); for (const u of [u0 + 0.03, u1 - 0.03]) P.box(u - 0.02, u + 0.02, v0 + 0.05, v1 - 0.05, y, y + 0.71, WOOD); P.box(u0 + 0.5, u0 + 1.05, v0 + 0.1, v0 + 0.13, y + 0.85, y + 1.2, BLACK); P.box(u0 + 0.74, u0 + 0.8, v0 + 0.08, v0 + 0.16, y + 0.75, y + 0.9, BLACK); P.turn((u0 + u1) / 2, v1 + 0.45, y, [[0.26, 0], [0.26, 0.04], [0.03, 0.06], [0.03, 0.44], [0.22, 0.45], [0.23, 0.52], [0, 0.53]], 10, NAVY); P.box((u0 + u1) / 2 - 0.2, (u0 + u1) / 2 + 0.2, v1 + 0.62, v1 + 0.67, y + 0.6, y + 1.05, NAVY); },
  *bookcase(P, { u0, u1, v0, v1, y }) { P.box(u0, u1, v0, v1, y, y + 1.9, WOOD); P.face([[u0 - 0.004, v0 + 0.04, y + 0.06], [u0 - 0.004, v1 - 0.04, y + 0.06], [u0 - 0.004, v1 - 0.04, y + 1.76], [u0 - 0.004, v0 + 0.04, y + 1.76]], [-1, 0, 0], [[0, 0], [v1 - v0 - 0.08, 0], [v1 - v0 - 0.08, 1.7], [0, 1.7]], S('#6b5238', 'books')); },
  *press(P, { u0, u1, v0, v1, y }) { const m = (v0 + v1) / 2; P.box(u0 + 0.3, u1, m - 0.15, m + 0.15, y + 0.38, y + 0.47, BLACK); for (const u of [u0 + 0.5, u1 - 0.2]) P.box(u - 0.03, u + 0.03, m - 0.15, m + 0.15, y, y + 0.38, STEEL); for (const s of SD) P.bar([u0 + 0.35, m + 0.35 * s, y], [u0 + 0.35, m + 0.35 * s, y + 1.05], 0.05, STEEL); P.bar([u0 + 0.35, m - 0.85, y + 1.05], [u0 + 0.35, m + 0.85, y + 1.05], 0.03, ZINC, 6); for (const s of SD) for (const [e, r] of [[0.66, 0.4], [0.72, 0.34]]) P.bar([u0 + 0.35, m + e * s, y + 1.05], [u0 + 0.35, m + (e + 0.04) * s, y + 1.05], r, BLACK, 14); },
  *mats(P, { u0, u1, v0, v1, y }) { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const a = u0 + (u1 - u0) / 2 * i, b = v0 + (v1 - v0) / 2 * j; P.box(a + 0.02, a + (u1 - u0) / 2 - 0.02, b + 0.02, b + (v1 - v0) / 2 - 0.02, y, y + 0.04, (i + j) % 2 ? RED : BLUE, 'y-'); } for (let i = 0; i < 6; i++) { const u = u1 + 0.25, v = v0 + 0.25 + 0.4 * i; P.bar([u - 0.13, v, y + 0.09], [u + 0.13, v, y + 0.09], 0.035, ZINC, 6); for (const s of SD) P.bar([u + 0.08 * s, v, y + 0.09], [u + 0.15 * s, v, y + 0.09], 0.15, BLACK, 8); } }
};
const roomOf = o => { const u = o.u ?? (o.u0 + o.u1) / 2, v = o.v ?? (o.v0 + o.v1) / 2; for (const [id, r] of rooms) if (Math.abs(r.y0 - o.y) < 0.5 && r.parts.some(a => u > a.u0 - 0.2 && u < a.u1 + 0.2 && v > a.v0 && v < a.v1)) return id; return 'hall'; };
const content = front => function* (P) { for (const o of stuff) { const id = roomOf(o), u = o.u ?? (o.u0 + o.u1) / 2, v = o.v ?? (o.v0 + o.v1) / 2; if ((u < 0) !== front) continue; P.room(lightOf(id)); P.small(u, v, o.y + 1.2, Math.abs(u * 7 + v)); yield* DRAW[o.type](P, o); P.free(); yield; } };
/* the seats: a shell of yellow plastic, its back to the next row; the light is worked out for three at a time */
const seats = side => function* (P) {
  const l = lightOf('hall'); P.room(l);
  for (const [a, n, p, i, s] of SEATS) {
    if (s !== side) continue; const y = rowY(i), v = (STAND.v + STAND.d * i) * s, w = Math.min(0.215, p / 2 - 0.015), f = STAND.d;
    for (let k = 0; k < n; k++) { const u = a + p * k; if (k % 3 === 0) P.small(u + p, v + 0.35 * s, y + 0.75, i * 9 + k); const A = v + 0.2 * s, B = v + (f - 0.1) * s, C = v + (f - 0.04) * s, h = y + 0.38;
      P.face([[u - w, A, h], [u + w, A, h], [u + w, B, h - 0.03], [u - w, B, h - 0.03]], [0, 0, 1], T4, SEAT); P.face([[u - w, A, h - 0.06], [u + w, A, h - 0.06], [u + w, A, h], [u - w, A, h]], [0, -s, 0], T4, SEAT); P.face([[u - w, B, h - 0.03], [u + w, B, h - 0.03], [u + w, C, h + 0.34], [u - w, C, h + 0.34]], [0, -s, 0.15], T4, SEAT); P.face([[u - w, B + 0.03 * s, h - 0.1], [u + w, B + 0.03 * s, h - 0.1], [u + w, C + 0.015 * s, h + 0.34], [u - w, C + 0.015 * s, h + 0.34]], [0, s, 0], T4, SEAT); P.face([[u - w, C, h + 0.34], [u + w, C, h + 0.34], [u + w, C + 0.015 * s, h + 0.34], [u - w, C + 0.015 * s, h + 0.34]], [0, 0, 1], T4, SEAT); for (const e of SD) P.face([[u + e * w, A, h - 0.06], [u + e * w, B, h - 0.1], [u + e * w, B, h - 0.03], [u + e * w, A, h]], [e, 0, 0], T4, SEAT);
      P.face([[u - 0.03, v + 0.38 * s, y], [u + 0.03, v + 0.38 * s, y], [u + 0.03, v + 0.38 * s, h - 0.04], [u - 0.03, v + 0.38 * s, h - 0.04]], [0, -s, 0], T4, BLACK); if (k % 12 === 11) yield; }
    yield;
  }
  P.free();
};

/* ---- the tiles ---- */
function* ice(P, panes) { yield* hall(P); yield* boards(P, panes); yield* stands(P); yield* signs(P); for (const w of wins) if (w.room === 'hall') window1(P, panes, w, ALU); for (const d of doors) if (roomAt(d) === 'hall') { door1(P, d); yield; } }
const tile = ([draw, ...box]) => { const Q = boxRing(...box).map(p => lmW(F, ...p)), x = Q.map(p => p[0]), z = Q.map(p => p[1]), x0 = Math.min(...x), z0 = Math.min(...z); return { x0, z0, s: Math.max(Math.max(...x) - x0, Math.max(...z) - z0), draw, m: null }; };
const TILES = [[ice, 0, HU, -HV, HV], [frontBlock, -17, 0, -20, 20], [annex, HU, 76, -7, 13]].map(tile), THINGS = [[content(false), 4, 76, -16, 16], [content(true), -15, 0, -17, 17], [seats(-1), 7, 61, -HV, -15], [seats(1), 7, 61, 15, HV]].map(tile); let MAT = null;
const PIECE = 24000, LEVEL = levelled(0), meshOf = B => { const m = B.take(MAT); if (m) { m.name = 'ledus-room'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; } return m; };
function* build(t) {
  const B = new GB(true, true), panes = new GB(true, true), it = t.draw(new Pen(B, F), panes);
  for (;;) { const was = STATE.GBC; STATE.GBC = LEVEL; let d; try { d = it.next(); } finally { STATE.GBC = was; } if (d.done) break; if (B.v > PIECE) yield meshOf(B); else yield; }
  yield meshOf(B); yield glazing(panes);
}
let on = false; const ledusOpen = () => { on = true; };
function ledusLod(x, z, y) { if (!on) return; lazyLod(TILES, x, z, y, OPEN_R + 8, build, { soon: OPEN_R * 0.5, margin: 50, keep: 80, reach: 0 }); lazyLod(THINGS, x, z, y, 60, build, { soon: 30, margin: 40, keep: 80, reach: 0 }); }
// with the load: a speck of the material, so that its programs are there before the first room
function finishLedus() { if (!on) return; MAT = roomMaterial(F, [[35.3, 0, 35.3, HV], [-8.5, 0, 8.5, BV + 3]]); const B = new GB(true, true), was = STATE.GBC; STATE.GBC = null; const v = SPECK.map(p => B.vert(...p, 0, 1, 0, [128, 128, 128], 0, 0, 0, 0, 0)); B.tri(v[0], v[2], v[1]); B.tri(v[0], v[3], v[2]); speck(meshOf(B)); STATE.GBC = was; }

export { finishLedus, ledusLod, ledusOpen };
