import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { glazing } from '../buildings/house-draw.js';
import { windowPane } from '../buildings/house-windows.js';
import { lmW } from '../landmarks/frame.mjs';
import { SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { boxRing, edges } from '../landmarks/void-kit.mjs';
import { place } from '../petera/shapes.js';
import { OPEN_R } from '../render/materials.js';
import { LAMP, plane } from '../unity/draw.js';
import { Light, Pen } from '../unity/pen.js';
import { S, roomMaterial } from '../unity/surface.js';
import { levelled } from '../world/terrain.js';
import { T4, SD, ord, word } from './brush.js';
import { HUT_PLANS, KASSA, OFFICE, TECH, WORK } from './hut-plan.mjs';
import { A, AU, CABINS, F, FL, PLAN_A, Y, stuffA } from './plan.mjs';
import { bike } from './yard.js';

/* ---------- the rooms of the stadium ----------
   Under the rows of stand A, in its cabins under the roof and in the four small houses: drawn near the eye only
   (src/landmarks/lazy-tiles.js), with the pen and the material of the rooms of Vienības nams (src/unity/), by the plans (plan.mjs,
   hut-plan.mjs). The club's plan names the parts (the café, the shop, the guests' room, the toilets, the press, the jury); how they
   look from within is by guess, in the colours of the club. */
const WHITE = S('#e4e5e2', 'paint'), CEIL = S('#dcdedd', 'paint'), PLINTH = S('#6b6862', 'gloss', 0.6), CONC = S('#8f8d87', 'paint'), LINO = S('#8b8980', 'lino'), TILE = S('#a7a196', 'tiles', 0.3), WTILE = S('#e9edee', 'tiles', 0.15), BRICK = S('#e3e1da', 'brick'), WOOD = S('#9a7146', 'wood', 0.4), DARKW = S('#5f4128', 'wood', 0.4), OAK = S('#a87c4c', 'parquet'), BLUE = S('#234d92', 'gloss', 0.45), PALE = S('#9db4cf', 'paint'), YELLOW = S('#e0aa25', 'gloss', 0.45), CREAM = S('#eadfbd', 'paint'), GREEN = S('#9dbfae', 'paint'), RED = S('#b5272b', 'gloss', 0.4), BLACK = S('#1f2225', 'gloss', 0.5), GREY = S('#9fa5a8', 'gloss', 0.5), STEEL = S('#b4b9bb', 'metal', 0.35), ZINC = S('#c3c7c9', 'metal', 0.5), GOLD = S('#d9a93a', 'metal', 0.2), SILVER = S('#dfe3e6', 'metal', 0.18), RUBBER = S('#26282a', 'gloss', 0.8), LEATHER = S('#27324a', 'gloss', 0.5), PORC = S('#f2f4f4', 'gloss', 0.15), GLASSY = S('#9db4bd', 'gloss', 0.1), SCREEN = S('#7fa9d8', 'lamp', 0.12), PAPER = S('#efece2', 'paint');
const along = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

/* ---- how the rooms look: [the walls, the band below to 1.2 m, the floor, the lamps] ---- */
const LOOK = {
  wc: [WTILE, WTILE, TILE, 'round'], store: [CONC, CONC, CONC, 'strip'], shop: [WHITE, BLUE, LINO, 'panel'], office: [WHITE, null, LINO, 'panel'], cups: [CREAM, WOOD, OAK, 'panel'], cafe: [CREAM, YELLOW, TILE, 'pendant'], kitchen: [WTILE, WTILE, TILE, 'strip'], guests: [CREAM, BLUE, OAK, 'panel'],
  power: [CONC, GREY, CONC, 'strip'], aid: [WHITE, GREEN, LINO, 'panel'], press: [WHITE, PALE, LINO, 'panel'], till: [CREAM, WOOD, LINO, 'strip'], dress: [WHITE, BLUE, TILE, 'strip'], back: [WHITE, PALE, TILE, 'panel'], media: [WHITE, null, LINO, 'panel'], jury: [WHITE, WOOD, LINO, 'panel'], race: [WHITE, PALE, LINO, 'panel'], hall: [CREAM, WOOD, TILE, 'panel'], corridor: [WHITE, PALE, LINO, 'panel'], bay: [BRICK, GREY, CONC, 'strip'], cabin: [WHITE, WHITE, LINO, 'strip']
};
const sun = w => ({ p: [w.u - w.nu * w.t, w.v - w.nv * w.t, (w.y0 + w.y1) / 2], n: [-w.nu, -w.nv], area: w.w * (w.y1 - w.y0) * 0.85 });
const LIGHTS = new Map();
function lightOf(r, wins) {
  let l = LIGHTS.get(r); if (l) return l; const a = r.parts[0], n = Math.max(1, Math.round((a.u1 - a.u0) / 3)), m = Math.max(1, Math.round((a.v1 - a.v0) / 3.2)), lamps = [], kind = (LOOK[r.look] || LOOK.office)[3], hang = { strip: 0.25, pendant: 0.75, round: 0.1, panel: 0.02 }[kind];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = a.u0 + (a.u1 - a.u0) * (i + 0.5) / n, v = a.v0 + (a.v1 - a.v0) * (j + 0.5) / m, top = a.top ? Math.min(r.y1, a.top(u, v)) : r.y1; lamps.push({ p: [u, v, top - hang], top, i: 3, kind }); }
  l = new Light(r, wins.map(sun), lamps, 0.15); LIGHTS.set(r, l); return l;
}
const nook = (y0, y1) => (u, v, y) => (1 - 0.3 * Math.exp((y0 - y) / 0.25)) * (1 - 0.25 * Math.exp((y - y1) / 0.35));

/* ---- a room by the plan K: its walls with what is open in them, the floor, the ceiling, the lamps; a second sheet behind the walls and the ceiling keeps the sun out of their joints ---- */
function wall(P, K, p, q, out, y0, y1, k, { cut = [], top = null } = {}) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-out[0], -out[1], 0], at = (s, o = 0) => [p[0] + t[0] * s + out[0] * o, p[1] + t[1] * s + out[1] * o], lid = A1 => (top ? top(...A1) : 99);
  for (const c of K.faces(p, q, out, y0, y1)) {
    if (c.s1 - c.s0 < 0.004) continue; const H = [c.y0, ...cut.filter(y => y > c.y0 + 0.01 && y < c.y1 - 0.01), c.y1].sort((a, b) => a - b), r = K.ridge != null && Math.abs(t[1]) > 0.5 ? (K.ridge - p[1]) / t[1] : -1, cuts = along(c.s0, c.s1, Math.max(1, Math.ceil((c.s1 - c.s0) / 1.8))); if (r > c.s0 + 0.01 && r < c.s1 - 0.01) { cuts.push(r); cuts.sort((a, b) => a - b); }   // cut where the slopes of the ceiling meet
    for (let i = 0; i + 1 < cuts.length; i++) { const a = cuts[i], b = cuts[i + 1], X = at(a), Z = at(b); for (let j = 0; j + 1 < H.length; j++) { const h0 = H[j], ha = Math.max(h0, Math.min(H[j + 1], lid(X))), hb = Math.max(h0, Math.min(H[j + 1], lid(Z))); if (ha + hb - 2 * h0 > 0.005) P.face([[...X, h0], [...Z, h0], [...Z, hb], [...X, ha]], n, [[a, h0], [b, h0], [b, hb], [a, ha]], k((h0 + H[j + 1]) / 2)); } }
  }
}
function screen(P, K, p, q, out, y0, y1) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = (s, y) => [p[0] + t[0] * s + out[0] * 0.15, p[1] + t[1] * s + out[1] * 0.15, y]; for (const c of K.faces(p, q, out, y0, y1)) { const a = c.s0 < 0.01 ? -0.14 : c.s0, b = c.s1 > L - 0.01 ? L + 0.14 : c.s1, lo = c.y0 - y0 < 0.01 ? y0 - 0.1 : c.y0; P.face([at(a, lo), at(b, lo), at(b, c.y1), at(a, c.y1)], [-out[0], -out[1], 0], T4, CEIL); } }
function* room(P, K, r, wins) {
  const l = lightOf(r, wins), [up, band, floor] = LOOK[r.look] || LOOK.office, look = h => (h < r.y0 + 0.1 ? PLINTH : band && h < r.y0 + 1.2 ? band : up); P.room(l, nook(r.y0, r.y1)); P.seed(r.y0 * 3 + r.parts[0].u0);
  for (const a of r.parts) {
    const top = a.top || null; for (const [p, q, n] of edges(a.ring)) wall(P, K, p, q, n, r.y0, r.y1, look, { cut: [r.y0 + 0.1, r.y0 + 1.2, r.y0 + 2], top }); if (!top) for (const [p, q, n] of edges(a.ring)) screen(P, K, p, q, n, r.y0, r.y1); P.room(l); plane(P, a, r.y0 + 0.003, true, floor); yield;
    if (!top) plane(P, a, r.y1, false, CEIL); else { const U = along(a.u0, a.u1, Math.max(1, Math.ceil((a.u1 - a.u0) / 1.5))), V = along(a.v0, a.v1, Math.max(1, Math.ceil((a.v1 - a.v0) / 1.3))); for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) { const Q = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]]; P.face(Q.map(p => [...p, Math.min(r.y1, top(...p))]), [0, 0, -1], Q, CEIL); } } yield;
  }
  for (const q of l.lamps) LAMP[q.kind](P, q.p[0], q.p[1], q.p[2], q.top); yield;
}
function window1(P, panes, plan, w, z, l, k = WHITE) {
  const { at, side } = place(w), h = w.w / 2, D = 0.06; P.room(l); P.seed(w.y0 * 9);
  for (const s of SD) P.face([at(s * h, D, w.y0), at(s * h, w.t, w.y0), at(s * h, w.t, w.y1), at(s * h, D, w.y1)], [-s * side[0], -s * side[1], 0], T4, k); for (const [y, f] of [[w.y0, 1], [w.y1, -1]]) P.face([at(-h, D, y), at(h, D, y), at(h, w.t, y), at(-h, w.t, y)], [0, 0, f], T4, k);
  if (w.look === 'blind') for (let i = 0; i < 9; i++) { const s = -h + w.w * (i + 0.5) / 9, e = w.w / 24; P.face([at(s - e, w.t - 0.02, w.y0 + 0.15), at(s + e, w.t - 0.02, w.y0 + 0.15), at(s + e, w.t - 0.02, w.y1), at(s - e, w.t - 0.02, w.y1)], [-place(w).n[0], -place(w).n[1], 0], T4, i % 3 ? S('#dd8b45', 'cloth', 0.3) : CREAM); }
  z.tint = [205, 210, 212]; windowPane(panes, plan, z, null);
}
// a door between two rooms: its frame, the leaf open against the wall
function door1(P, d, l) {
  const { at, side } = place({ ...d, out: 1 }), T = d.hi - d.lo, h = d.w / 2, y = d.y0, k = d.leaf ? WHITE : GREY; P.room(l); P.seed(d.c * 9);
  for (const s of SD) P.face([at(s * h, 0, y), at(s * h, T, y), at(s * h, T, d.y1), at(s * h, 0, d.y1)], [-s * side[0], -s * side[1], 0], T4, k); P.face([at(-h, 0, d.y1), at(h, 0, d.y1), at(h, T, d.y1), at(-h, T, d.y1)], [0, 0, -1], T4, k); P.face([at(-h, 0, y + 0.004), at(h, 0, y + 0.004), at(h, T, y + 0.004), at(-h, T, y + 0.004)], [0, 0, 1], T4, LINO);
  const bar = (a, b, q0, q1, y0, y1, c) => { const X = at(a, q0, 0), Z = at(b, q1, 0); P.box(...ord(X[0], Z[0]), ...ord(X[1], Z[1]), y0, y1, c); };
  for (const q of [[-0.03, 0], [T, T + 0.03]]) { for (const s of SD) bar(s * h, s * (h + 0.07), ...q, y, d.y1 + 0.07, k); bar(-h, h, ...q, d.y1, d.y1 + 0.07, k); } if (d.leaf) { const lw = d.w - 0.04; bar(-h, -h + 0.04, T + 0.03, T + 0.03 + lw, y + 0.01, d.y1 - 0.03, WOOD); bar(-h + 0.04, -h + 0.09, T + lw - 0.1, T + lw - 0.06, y + 1, y + 1.04, STEEL); }
}

/* ---- what stands in them, by the notes of the plans ----
   b(s0, s1, d0, d1, y0, y1, look): a box from s0 to s1 along the thing, d0 to d1 out of the wall behind it, over the floor; p(s, d, y): a point; L its length, D its depth, h its height */
const SHIRTS = [S('#2456a6', 'cloth', 0.2), S('#e1ae2c', 'cloth', 0.2), S('#eceae4', 'cloth', 0.2), S('#2f3338', 'cloth', 0.2)], BOXES = [S('#a98a5c'), S('#5c6f80', 'gloss'), S('#c0963d'), S('#8f9496')];
const cup = (P, [u, v, y], r, h, k) => P.turn(u, v, y, [[r * 0.6, 0], [r * 0.6, h * 0.12], [r * 0.16, h * 0.2], [r * 0.2, h * 0.42], [r, h * 0.66], [r * 0.9, h], [r * 0.75, h], [0, h * 0.7]], 8, k);
const DRAW = {
  partition({ b, L, D, h }) { b(0, L, 0, D, 0.12, h, PALE); }, divider({ b, L, D, h }) { b(0, L, 0, D, 0, h, WHITE); },
  toilet({ P, b, p, L, D }) { b(L / 2 - 0.18, L / 2 + 0.18, 0, 0.17, 0.38, 0.78, PORC); const [u, v, y] = p(L / 2, D * 0.62, 0); P.turn(u, v, y, [[0.12, 0], [0.11, 0.18], [0.19, 0.38], [0.19, 0.42], [0.13, 0.42], [0, 0.3]], 12, PORC); },
  basins({ P, b, p, L, D, h }) { b(0, L, 0, D, h - 0.06, h, PORC); b(0, L, 0, D * 0.5, h - 0.3, h - 0.06, GREY); b(0.05, L - 0.05, 0, 0.02, h + 0.3, h + 1.1, S('#c9d3d6', 'gloss', 0.1)); const n = Math.max(1, Math.round(L / 0.8)); for (let i = 0; i < n; i++) { const s = L * (i + 0.5) / n, [u, v, y] = p(s, D * 0.55, h); P.turn(u, v, y + 0.002, [[0.19, 0], [0.16, 0.001], [0, 0.002]], 12, GREY); P.bar(p(s, 0.06, h), p(s, 0.06, h + 0.2), 0.03, STEEL); P.bar(p(s, 0.06, h + 0.2), p(s, 0.2, h + 0.18), 0.025, STEEL); } },
  shelf({ b, L, D, h }) { b(0, L, 0, 0.02, 0, h, ZINC); for (let j = 0; j < 5; j++) b(0, L, 0, D, 0.03 + (h - 0.1) * j / 4, 0.06 + (h - 0.1) * j / 4, ZINC); const n = Math.max(1, Math.round(L / 1)); for (let i = 0; i <= n; i++) b(Math.max(0, L * i / n - 0.02), Math.min(L, L * i / n + 0.02), D - 0.03, D, 0, h, ZINC); const m = Math.floor(L / 0.45); for (let j = 0; j < 4; j++) for (let i = 0; i < m; i++) if ((i * 3 + j * 2) % 5) b(0.06 + i * 0.45, 0.06 + i * 0.45 + 0.28 + 0.03 * ((i + j) % 4), 0.04, D - 0.05, 0.06 + (h - 0.1) * j / 4, 0.06 + (h - 0.1) * j / 4 + 0.2 + 0.05 * ((i + 2 * j) % 3), BOXES[(i * 5 + j) % 4]); },
  bottles({ P, b, p, L, D, h }) { b(0, L, 0, 0.02, 0, h, DARKW); b(0, L, 0, D, 0, 0.9, DARKW); for (let j = 0; j < 3; j++) { const y = 0.9 + j * (h - 0.95) / 2.6; if (j) b(0, L, 0, D, y - 0.03, y, DARKW); for (let i = 0; i < Math.floor((L - 0.2) / 0.13); i++) { const q = (i * 5 + j * 7) % 11; if (q > 8) continue; const [u, v] = p(0.14 + i * 0.13, D * 0.55, 0); P.turn(u, v, FL + y, q < 5 ? [[0.035, 0], [0.035, 0.17], [0.014, 0.22], [0.014, 0.28], [0, 0.28]] : [[0.033, 0], [0.033, 0.13], [0, 0.13]], 6, [S('#2f6b3a', 'gloss', 0.2), S('#5b2f1c', 'gloss', 0.2), YELLOW, RED, GLASSY, BLUE, RED, SILVER, GREEN][q]); } } },
  cones({ P, p, L, D }) { for (const [s, d] of [[0.2, 0.25], [0.65, 0.3], [1, 0.25], [0.4, 0.75]]) { const [u, v, y] = p(Math.min(s, L - 0.18), Math.min(d, D - 0.18), 0); P.turn(u, v, y, [[0.18, 0], [0.18, 0.03], [0.12, 0.03], [0.07, 0.35]], 10, RED); P.turn(u, v, y + 0.35, [[0.07, 0], [0.05, 0.15]], 10, WHITE); P.turn(u, v, y + 0.5, [[0.05, 0], [0.02, 0.2], [0, 0.2]], 10, RED); } },
  rolls({ P, p, L, D }) { for (let i = 0; i < 3; i++) { const s = 0.26 + i * (L - 0.52) / 2, hi = i === 1; P.bar(p(s, 0.05, hi ? 0.62 : 0.25), p(s, D - 0.05, hi ? 0.62 : 0.25), 0.46, hi ? BLUE : YELLOW, 10); } },
  shirts({ b, L, h }) { b(0, L, 0, 0.03, 0.3, h, WOOD); const n = Math.floor(L / 0.62); for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const s = (i + 0.5) * L / n, y = 0.45 + j * 0.88, k = SHIRTS[(i + 2 * j) % 4]; b(s - 0.2, s + 0.2, 0.04, 0.08, y, y + 0.66, k); for (const e of SD) b(...ord(s + e * 0.2, s + e * 0.29), 0.04, 0.08, y + 0.42, y + 0.64, k); b(s - 0.06, s + 0.06, 0.08, 0.085, y + 0.4, y + 0.55, SHIRTS[(i + 2 * j + 1) % 4]); } },
  counter({ b, L, D, h }) { b(0, L, 0, D, 0, h - 0.05, BLUE); b(-0.03, L + 0.03, -0.03, D + 0.03, h - 0.05, h, WOOD); b(L * 0.3, L * 0.3 + 0.34, 0.1, 0.4, h, h + 0.26, BLACK); b(0, L, D, D + 0.01, h - 0.3, h - 0.15, YELLOW); },
  rack({ P, b, p, L, D, h }) { for (const s of [0.05, L - 0.05]) { P.bar(p(s, D / 2, 0), p(s, D / 2, h), 0.03, STEEL); P.bar(p(s, 0.02, 0.03), p(s, D - 0.02, 0.03), 0.03, STEEL); } P.bar(p(0.05, D / 2, h), p(L - 0.05, D / 2, h), 0.03, STEEL); const n = Math.floor((L - 0.3) / 0.13); for (let i = 0; i < n; i++) b(0.15 + i * 0.13, 0.15 + i * 0.13 + 0.05, 0.04, D - 0.04, h - 0.85, h - 0.06, SHIRTS[(i >> 1) % 4]); },
  desk({ b, L, D, h }) { b(0, L, 0, D, h - 0.04, h, WOOD); b(0.04, 0.44, 0.05, D - 0.05, 0.05, h - 0.04, WHITE); for (const d of [0.05, D - 0.09]) b(L - 0.09, L - 0.05, d, d + 0.04, 0, h - 0.04, STEEL); const m = L * 0.6; b(m - 0.25, m + 0.25, D * 0.25, D * 0.25 + 0.03, h + 0.1, h + 0.42, BLACK); b(m - 0.23, m + 0.23, D * 0.25 + 0.03, D * 0.25 + 0.034, h + 0.12, h + 0.4, SCREEN); b(m - 0.05, m + 0.05, D * 0.2, D * 0.25, h, h + 0.1, BLACK); b(0.15, 0.42, D * 0.4, D * 0.8, h, h + 0.03, PAPER); },
  files({ b, L, D, h }) { b(0, L, 0, 0.02, 0, h, WOOD); for (const s of [0, L - 0.03]) b(s, s + 0.03, 0, D, 0, h, WOOD); const n = 5; for (let j = 0; j <= n; j++) b(0, L, 0, D, (h - 0.03) * j / n, (h - 0.03) * j / n + 0.03, WOOD); for (let j = 1; j < n; j++) { const m = Math.floor((L - 0.1) / 0.09); for (let i = 0; i < m; i++) if ((i * 7 + j * 3) % 9) b(0.05 + i * 0.09, 0.05 + i * 0.09 + 0.075, 0.03, D - 0.08, (h - 0.03) * j / n + 0.03, (h - 0.03) * j / n + 0.33, [BLUE, BLACK, RED, GREY][(i >> 2) % 4]); } },
  case({ P, b, p, L, D, h }) { b(0, L, 0, D, 0, 0.5, DARKW); b(0, L, 0, 0.02, 0.5, h, S('#31456b', 'velvet')); b(0, L, 0, D, h - 0.08, h, DARKW); const n = Math.round(L / 1.2); for (let i = 0; i <= n; i++) b(Math.max(0, L * i / n - 0.02), Math.min(L, L * i / n + 0.02), D - 0.03, D, 0.5, h - 0.08, DARKW); for (const y of [0.98, 1.46]) b(0.02, L - 0.02, 0.02, D - 0.04, y, y + 0.015, GLASSY); const m = Math.floor(L / 0.34); for (const [j, y] of [0.5, 1, 1.48].entries()) for (let i = 0; i < m; i++) { const q = (i * 5 + j * 3) % 7; if (!q) continue; cup(P, p((i + 0.5) * L / m, D * 0.5, y), 0.07 + 0.015 * (q % 3), 0.22 + 0.035 * (q % 5), q % 3 ? GOLD : SILVER); } },
  cups(o) { DRAW.case(o); },
  bike({ P, u, v, y }) { bike(P, u, v, y, [RUBBER, STEEL, YELLOW]); },
  tall({ P, p, L, D, h }) { const [u, v, y] = p(L / 2, D / 2, 0); P.turn(u, v, y, [[0.22, 0], [0.22, 0.03], [0.035, 0.05], [0.035, h - 0.04]], 12, STEEL); P.turn(u, v, y + h - 0.04, [[0, 0], [0.33, 0], [0.33, 0.04], [0, 0.04]], 18, WOOD); },
  stove({ P, b, p, L, D, h }) { b(0, L, 0, D, 0.05, h, ZINC); for (const s of [0.3, 0.85, 1.4]) { const [u, v, y] = p(s, D / 2, h); P.turn(u, v, y, [[0.15, 0], [0.15, 0.015], [0, 0.015]], 12, BLACK); } const [u, v, y] = p(0.85, D / 2, h + 0.015); P.turn(u, v, y, [[0.13, 0], [0.14, 0.2], [0.12, 0.2], [0, 0.05]], 12, STEEL); b(0.1, L - 0.1, 0, 0.5, h + 0.95, h + 1.3, ZINC); },
  fridge({ b, L, D, h }) { b(0, L, 0, D, 0.05, h, WHITE); b(0.05, 0.08, D, D + 0.03, 0.8, 1.3, STEEL); b(0, L, D, D + 0.003, 1.35, 1.36, GREY); },
  sofa({ b, L, D, h }) { b(0, L, 0, D, 0.1, 0.42, LEATHER); b(0, L, 0, 0.2, 0.42, h, LEATHER); for (const s of [0, L - 0.16]) b(s, s + 0.16, 0.2, D, 0.42, 0.6, LEATHER); b(L / 2 - 0.005, L / 2 + 0.005, 0.2, D + 0.002, 0.2, 0.425, BLACK); },
  low({ b, L, D, h }) { b(0, L, 0, D, h - 0.04, h, WOOD); for (const s of [0.04, L - 0.08]) for (const d of [0.04, D - 0.08]) b(s, s + 0.04, d, d + 0.04, 0, h - 0.04, BLACK); b(L * 0.4, L * 0.6, D * 0.3, D * 0.7, h, h + 0.01, PAPER); },
  bar({ P, b, p, L, D, h }) { b(0, L, 0, D, 0, h - 0.05, WOOD); b(-0.03, L + 0.03, -0.04, D + 0.04, h - 0.05, h, BLACK); for (let i = 0; i < Math.floor(L / 0.18); i++) { const [u, v, y] = p(0.12 + i * 0.18, D * 0.3, h); if (i % 4 !== 2) P.turn(u, v, y, i % 2 ? [[0.035, 0], [0.035, 0.17], [0.014, 0.22], [0.014, 0.28], [0, 0.28]] : [[0.03, 0], [0.036, 0.12], [0.03, 0.12], [0, 0.02]], 6, i % 2 ? S('#2f6b3a', 'gloss', 0.2) : GLASSY); } },
  cabinet({ b, L, D, h }) { const n = Math.max(1, Math.round(L / 0.8)); for (let i = 0; i < n; i++) { const a = L * i / n, c = L * (i + 1) / n; b(a + 0.01, c - 0.01, 0, D, 0.08, h, GREY); b(a + 0.06, a + 0.09, D, D + 0.03, 0.95, 1.15, BLACK); b(a + 0.28, a + 0.46, D, D + 0.004, 1.4, 1.56, YELLOW); for (let k = 0; k < 3; k++) b(a + 0.2 + k * 0.12, a + 0.24 + k * 0.12, D, D + 0.012, 1.72, 1.76, [RED, GREEN, YELLOW][k]); } },
  couch({ b, L, D, h }) { b(0, L, 0, D, h - 0.12, h, S('#6fa08c', 'gloss', 0.5)); b(0, 0.35, 0.05, D - 0.05, h, h + 0.08, WHITE); for (const s of [0.1, L - 0.14]) for (const d of [0.05, D - 0.09]) b(s, s + 0.04, d, d + 0.04, 0, h - 0.12, STEEL); },
  glass({ b, L, D, h }) { b(0, L, 0, D, 0.05, 0.7, WHITE); b(0, L, 0, 0.02, 0.7, h, WHITE); b(0, L, 0, D, h - 0.04, h, WHITE); for (const s of [0, L / 2 - 0.02, L - 0.03]) b(s, s + 0.03, D - 0.03, D, 0.7, h - 0.04, STEEL); for (const y of [1.05, 1.42]) b(0.02, L - 0.02, 0.02, D - 0.04, y, y + 0.015, GLASSY); for (const y of [0.7, 1.065, 1.435]) for (let i = 0; i < Math.floor(L / 0.14); i++) b(0.05 + i * 0.14, 0.05 + i * 0.14 + 0.08, 0.06, 0.16, y, y + 0.12 + 0.05 * (i % 3), [WHITE, GREEN, PALE, RED][i % 4]); },
  table({ b, L, D, h }) { b(0, L, 0, D, h - 0.05, h, WOOD); for (const s of [0.06, L - 0.12]) for (const d of [0.06, D - 0.12]) b(s, s + 0.06, d, d + 0.06, 0, h - 0.05, STEEL); b(L * 0.2, L * 0.2 + 0.3, D * 0.3, D * 0.3 + 0.21, h, h + 0.02, PAPER); b(L * 0.6, L * 0.6 + 0.3, D * 0.5, D * 0.5 + 0.21, h, h + 0.02, PAPER); },
  wallad({ b, L, h }) { b(0, L, 0, 0.18, 0, h, WHITE); const K = [BLUE, YELLOW, RED, BLACK]; for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) b(0.15 + i * 0.6, 0.5 + i * 0.6, 0.18, 0.185, 0.3 + j * 0.5, 0.5 + j * 0.5, K[(i + j * 2) % 4]); },
  chair({ b, L, D, h }) { b(0.02, L - 0.02, 0, D, h - 0.04, h, BLUE); b(0.02, L - 0.02, 0, 0.03, h + 0.1, h + 0.42, BLUE); for (const s of [0.03, L - 0.06]) { b(s, s + 0.03, 0, 0.03, 0, h + 0.1, STEEL); b(s, s + 0.03, D - 0.04, D - 0.01, 0, h - 0.04, STEEL); } },
  deskline({ P, b, p, L, D, h }) { b(0, L, 0, D, h - 0.04, h, WOOD); const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) b(Math.max(0, L * i / n - 0.02), Math.min(L, L * i / n + 0.02), 0.03, D - 0.03, 0, h - 0.04, STEEL); for (let i = 0; i < n; i++) { const s = L * (i + 0.5) / n; b(s - 0.22, s + 0.22, 0.08, 0.11, h + 0.04, h + 0.32, BLACK); b(s - 0.2, s + 0.2, 0.11, 0.114, h + 0.06, h + 0.3, SCREEN); P.bar(p(s + 0.4, 0.15, h), p(s + 0.34, 0.25, h + 0.26), 0.012, BLACK); b(s + 0.31, s + 0.37, 0.23, 0.28, h + 0.24, h + 0.31, BLACK); } },
  safe({ b, L, D, h }) { b(0, L, 0, D, 0, h, GREY); b(0.06, L - 0.06, D, D + 0.015, 0.08, h - 0.08, S('#7c8488', 'gloss', 0.4)); b(L * 0.6, L * 0.7, D + 0.015, D + 0.05, h * 0.5, h * 0.56, STEEL); },
  locker({ b, L, D, h }) { const n = Math.round(L / 0.4); b(0, L, 0, D, 0, 0.1, BLACK); for (let i = 0; i < n; i++) { b(L * i / n + 0.006, L * (i + 1) / n - 0.006, 0, D, 0.1, h, i % 2 ? BLUE : YELLOW); b(L * i / n + 0.05, L * i / n + 0.08, D, D + 0.02, 1, 1.12, STEEL); } },
  bench({ b, L, D, h }) { b(0, L, 0, D, h - 0.05, h, WOOD); const n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i <= n; i++) { const s = 0.06 + (L - 0.12) * i / n; b(s - 0.03, s + 0.03, 0.04, D - 0.04, 0, h - 0.05, BLACK); } },
  hooks({ b, L, D, h }) { b(0, L, 0, 0.03, h - 0.15, h, WOOD); const n = Math.floor(L / 0.3); for (let i = 0; i < n; i++) { const s = 0.15 + i * 0.3; b(s - 0.01, s + 0.01, 0.03, 0.12, h - 0.1, h - 0.08, STEEL); if (i % 3 === 1) b(s - 0.16, s + 0.16, 0.05, D, h - 1, h - 0.1, SHIRTS[i % 4]); } },
  bench2({ P, b, p, L, D, h }) { b(0, L, 0, D, h - 0.07, h, DARKW); for (const s of [0.04, L / 2, L - 0.1]) b(s, s + 0.06, 0.04, D - 0.04, 0, h - 0.07, STEEL); b(0.1, L - 0.1, 0.04, D - 0.08, 0.25, 0.29, ZINC); b(0.1, L - 0.1, 0, 0.02, h + 0.35, h + 1.05, S('#3f5f86', 'gloss', 0.5)); for (let i = 0; i < Math.floor((L - 0.4) / 0.22); i++) b(0.25 + i * 0.22, 0.28 + i * 0.22, 0.02, 0.05, h + 0.95 - 0.12 * (2 + i % 4), h + 0.95, i % 3 ? STEEL : RED); b(0.5, 0.72, D - 0.3, D - 0.05, h, h + 0.18, BLUE); P.bar(p(0.61, D - 0.3, h + 0.13), p(0.61, D + 0.08, h + 0.13), 0.03, STEEL); b(L * 0.6, L * 0.6 + 0.45, 0.15, 0.4, h, h + 0.22, RED); },
  tyres({ P, p, L, D, h }) { const n = Math.floor(h / 0.14); for (const [s, d] of [[0.34, 0.34], [L - 0.34, D - 0.34]]) for (let j = 0; j < n; j++) { const [u, v, y] = p(s, d, j * 0.14); P.turn(u, v, y, [[0.22, 0.01], [0.33, 0.01], [0.35, 0.07], [0.33, 0.13], [0.22, 0.13]], 12, RUBBER); } },
  press({ P, b, p, L, D, h }) { for (const s of [0, L - 0.08]) b(s, s + 0.08, D / 2 - 0.06, D / 2 + 0.06, 0, h, YELLOW); b(0, L, D / 2 - 0.08, D / 2 + 0.08, h - 0.16, h, YELLOW); b(0, L, D / 2 - 0.1, D / 2 + 0.1, 0.7, 0.82, YELLOW); P.bar(p(L / 2, D / 2, 1.1), p(L / 2, D / 2, h - 0.16), 0.12, STEEL, 8); for (const s of [0, L - 0.08]) b(s, s + 0.08, 0.02, D - 0.02, 0, 0.08, YELLOW); },
  scales({ P, b, p, L, D, h }) { b(0, L, 0, D, 0.02, h, ZINC); P.bar(p(L - 0.1, 0.05, h), p(L - 0.1, 0.05, 1.3), 0.05, STEEL); b(L - 0.25, L, 0.02, 0.1, 1.2, 1.42, BLACK); b(L - 0.22, L - 0.04, 0.1, 0.105, 1.28, 1.38, S('#ff6a3a', 'lamp', 0.3)); },
  drums({ P, p, L, D, h }) { for (const [s, d, k] of [[0.32, 0.32, BLUE], [L - 0.32, 0.34, RED], [0.5, D - 0.32, BLUE]]) { const [u, v, y] = p(s, d, 0); P.turn(u, v, y, [[0.29, 0], [0.29, h / 3], [0.305, h / 3 + 0.02], [0.29, h / 3 + 0.04], [0.29, 2 * h / 3], [0.305, 2 * h / 3 + 0.02], [0.29, 2 * h / 3 + 0.04], [0.29, h], [0, h - 0.01]], 14, k); } }
};
// stands against the nearer wall of its room [u0, u1, v0, v1], or as the note says; chairs look to the table or the stage
function thing(P, t, box, i) {
  const { u0, u1, v0, v1, y, h } = t, a = t.type === 'partition' || t.type === 'divider' ? false : t.type === 'chair' ? false : u1 - u0 >= v1 - v0, near = a ? (v0 - box[2] <= box[3] - v1 ? 1 : -1) : t.type === 'chair' ? 1 : u0 - box[0] <= box[1] - u1 ? 1 : -1, L = a ? u1 - u0 : v1 - v0, D = a ? v1 - v0 : u1 - u0, back = a ? (near > 0 ? v0 : v1) : near > 0 ? u0 : u1, s0 = a ? u0 : v0;
  const p = (s, d, z) => (a ? [s0 + s, back + near * d, y + z] : [back + near * d, s0 + s, y + z]), b = (p0, p1, d0, d1, y0, y1, k) => { const A1 = p(p0, d0, 0), C = p(p1, d1, 0); P.box(...ord(A1[0], C[0]), ...ord(A1[1], C[1]), y + y0, y + y1, k); };
  P.small((u0 + u1) / 2 + (a ? 0 : near * (D / 2 + 0.15)), (v0 + v1) / 2 + (a ? near * (D / 2 + 0.15) : 0), y + Math.min(h, 1.3), i * 7); DRAW[t.type]({ P, b, p, L, D, h, y, u: (u0 + u1) / 2, v: (v0 + v1) / 2 }); P.free();
}

/* ---- the parts that are built one by one ---- */
const boxOf = r => { const a = r.parts[0]; return [a.u0, a.u1, a.v0, a.v1]; }, within = ([a, b, c, d], t) => { const u = (t.u0 + t.u1) / 2, v = (t.v0 + t.v1) / 2; return u > a && u < b && v > c && v < d; };
const FURN_A = stuffA.map(t => ({ ...t, v0: A.D(t.d0), v1: A.D(t.d1), y: t.H != null ? Y(t.H) : FL + (t.at || 0) }));
const roomsA = (u0, u1) => function* (P, panes) {
  for (const r of A.rooms.values()) {
    if (!LOOK[r.look] || r.parts[0].u0 < u0 || r.parts[0].u0 >= u1) continue; const wins = A.wins.filter(w => w.room === r.id), l = lightOf(r, wins), box = boxOf(r); yield* room(P, A, r, wins);
    for (const w of wins) window1(P, panes, PLAN_A, w, PLAN_A.wins[A.wins.indexOf(w)], l); yield; let i = 0; for (const t of FURN_A) if (t.H == null && within(box, t)) { P.room(l); thing(P, r.look === 'cafe' && t.type === 'shelf' ? { ...t, type: 'bottles' } : t, box, ++i); yield; }
  }
};
const LIT = new Map();
function* cabins(P, panes) {
  for (const c of CABINS) {
    const box = [c.u0 + 0.2, c.u1 - 0.2, A.D(c.d0) + 0.2, A.D(c.d1) - 0.2], r = LIT.get(c) || { id: c.key, look: 'cabin', y0: Y(c.h), y1: Y(c.top) - 0.2, parts: [{ u0: box[0], u1: box[1], v0: box[2], v1: box[3], ring: boxRing(...box), box: true }] }, glass = PLAN_A.glass.filter(z => z.w?.cabin === c.key); LIT.set(c, r);
    const l = lightOf(r, glass.map(z => z.w)); P.room(l); P.seed(c.u0); plane(P, r.parts[0], r.y0 + 0.004, true, c.key === 'vip' ? OAK : LINO); for (const q of l.lamps) LAMP.strip(P, q.p[0], q.p[1], q.p[2], q.top); yield;
    for (const z of glass) { z.tint = [215, 218, 220]; windowPane(panes, PLAN_A, z, null); } yield; let i = 0; for (const t of FURN_A) if (t.H != null && within(box, t)) { P.room(l); thing(P, t, box, ++i); yield; }
  }
}
const hutIn = (K, PL, pick = () => true) => function* (P, panes) {
  const rs = [...K.rooms.values()].filter(r => LOOK[r.look] && pick(r)), holds = (r, u, v) => { const [a, b, c, d] = boxOf(r); return u > a && u < b && v > c && v < d; };
  for (const r of rs) { const wins = K.wins.filter(w => w.room === r.id), l = lightOf(r, wins), box = boxOf(r); yield* room(P, K, r, wins); for (const w of wins) window1(P, panes, PL, w, PL.wins[K.wins.indexOf(w)], l); yield; let i = 0; for (const t of K.stuff) if (within(box, t)) { P.room(l); thing(P, { ...t, y: K.floorY }, box, ++i); yield; } }
  for (const d of K.doors) { if (d.out) continue; const at = (q => (d.ax === 'u' ? [q, d.c] : [d.c, q]))(d.hi + 0.3), r = rs.find(x => holds(x, ...at)); if (r) { door1(P, d, lightOf(r, K.wins.filter(w => w.room === r.id))); yield; } }
};
function* words(P) { const l = lightOf(A.rooms.get('press'), A.wins.filter(w => w.room === 'press')); P.room(l); P.small(52.5, A.D(6.6), FL + 1.5, 3); word(P, 'LOKOMOTIVE', (s, y) => [53.35, A.D(6.6) + s, FL + 2.38 + y], 0.22, BLUE, 0.04); P.free(); yield; }
const tile = (mat, [u0, u1, v0, v1], draw) => { const Q = boxRing(u0, u1, v0, v1).map(p => lmW(F, ...p)), x = Q.map(p => p[0]), z = Q.map(p => p[1]), x0 = Math.min(...x), z0 = Math.min(...z); return { x0, z0, s: Math.max(Math.max(...x) - x0, Math.max(...z) - z0), draw, mat, m: null }; };
const ROWS = [-60, -36, -5.5, 24.9, 60], TILES = [
  ...ROWS.slice(1).map((b, i) => tile(0, [Math.max(ROWS[i], AU[0]), Math.min(b, AU[1]), 51.5, 56.2], i === 3 ? function* (P, q) { yield* roomsA(ROWS[i], b)(P, q); yield* words(P); } : roomsA(ROWS[i], b))), tile(0, [-6, 52, A.D(6), A.D(16)], cabins),
  tile(1, KASSA.box, hutIn(KASSA, HUT_PLANS[0])), tile(1, [OFFICE.box[0], OFFICE.box[1], 28.5, 46], hutIn(OFFICE, HUT_PLANS[1], r => r.id !== 'corridor' && +r.id[1] < 3)), tile(1, [OFFICE.box[0], OFFICE.box[1], 46, 64.1], hutIn(OFFICE, HUT_PLANS[1], r => r.id === 'corridor' || +r.id[1] > 2)),
  tile(2, WORK.box, hutIn(WORK, HUT_PLANS[2])), tile(2, TECH.box, hutIn(TECH, HUT_PLANS[3]))];
const mid = ([a, b, c, d]) => [(a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2], SITES = [[mid([...AU, 51.5, 56.2]), mid([-6, 52, A.D(6), A.D(16)])], [mid(KASSA.box), mid(OFFICE.box)], [mid(WORK.box), mid(TECH.box)]]; let MATS = null;
const PIECE = 24000, LEVEL = levelled(0), meshOf = (B, mat) => { const m = B.take(MATS[mat]); if (m) { m.name = 'spw-room'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; } return m; };
function* build(t) {
  const B = new GB(true, true), panes = new GB(true, true), it = t.draw(new Pen(B, F), panes);
  for (;;) { const was = STATE.GBC; STATE.GBC = LEVEL; let d; try { d = it.next(); } finally { STATE.GBC = was; } if (d.done) break; if (B.v > PIECE) yield meshOf(B, t.mat); else yield; }
  yield meshOf(B, t.mat); yield glazing(panes);
}
let on = false; const spwOpen = () => { on = true; };
function spwLod(x, z, y) { if (on) lazyLod(TILES, x, z, y, Math.min(60, OPEN_R + 8), build, { soon: 30, margin: 45, keep: 80, reach: 0 }); }
// with the load: a speck of the material, so that its programs are there before the first room
function finishSpw() { if (!on) return; MATS = SITES.map(b => roomMaterial(F, b)); const B = new GB(true, true), was = STATE.GBC; STATE.GBC = null; const v = SPECK.map(p => B.vert(...p, 0, 1, 0, [128, 128, 128], 0, 0, 0, 0, 0)); B.tri(v[0], v[2], v[1]); B.tri(v[0], v[3], v[2]); speck(meshOf(B, 0)); STATE.GBC = was; }

export { finishSpw, spwLod, spwOpen };
