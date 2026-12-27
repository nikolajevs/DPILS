import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { glazing } from '../buildings/house-draw.js';
import { windowPane } from '../buildings/house-windows.js';
import { lmW } from '../landmarks/frame.mjs';
import { SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { OPEN_R } from '../render/materials.js';
import { LAMP, OPAL, steps } from '../unity/draw.js';
import { Light, Pen } from '../unity/pen.js';
import { S, roomMaterial } from '../unity/surface.js';
import { levelled } from '../world/terrain.js';
import { AISLE, AP, AR, AX, BACK, CH, COLUMNS, CU, CW, DEEP, DRUM, EDGE, END, F, FL, LO, PITCH, RC, SAC, SIDE, SP, SQ, SU, W, barrel, boxRing, domeIn, doors, edges, faces, lerp, peteraPlan, ridge, rooms, stuff, things, voids, wins } from './plan.mjs';
import { TAU, headPts, moulding, place, reveal, roundWall, sheet, trim, wall } from './shapes.js';

/* ---------- the church of St Peter from within ----------
   Drawn near the eye only (lazy-tiles.js), with the pen and the material of the rooms of Vienības nams (src/unity/), by the
   photographs of 2017 (lsm.lv): cream walls with ochre panels, white arches, columns of pink marble with gilt capitals in pairs at
   the piers, round pictures of the evangelists in the pendentives, a wrought chandelier; a floor of red, black and grey tiles;
   varnished pews, a dark carved pulpit on the left, St Mary with a picture of the Pope over her on the right; the white high
   altar under a dark picture in a gilt frame; the choir loft with its cream parapet and the organ in the middle arch. What the
   photographs do not show (the side altars, the sacristies, the stairs, the dome from within) is by guess. */
const CREAM = S('#e7d7a4', 'paint'), WHITE = S('#ece8dc', 'paint'), PURE = S('#f3f1ea', 'gloss', 0.5), OCHRE = S('#dcae58', 'paint'), CEIL = S('#ddd9cd', 'paint'), SKY = S('#363c49', 'paint'), FLOOR = S('#ffffff', 'cement'), STONE = S('#a49d90', 'terrazzo'), PLINTH = S('#8c857a', 'gloss', 0.5), MARBLE = S('#d8b5a8', 'marble'), GOLD = S('#c39231', 'metal', 0.3), PEW = S('#d39a45', 'wood', 0.75), PEW2 = S('#bd8233', 'wood', 0.7), WALNUT = S('#3f2218', 'wood', 0.6), WALNUT2 = S('#54301f', 'wood', 0.6), STEEL = S('#3d3f3f', 'metal', 0.5), IRON = S('#33302c', 'metal', 0.45), GREEN = S('#1f5a3a', 'cloth', 0.4), LINEN = S('#eef0f4', 'cloth', 0.3), BLUE = S('#3a56a8', 'cloth', 0.4), WAX = S('#f2ead2', 'gloss', 0.5), FLAME = S('#ffd38a', 'lamp', 0.8), LEAF = S('#3c6a35', 'leaf'), TIN = S('#b9bcbf', 'metal', 0.22), CARPET = S('#8c2a26', 'velvet');
const SD = [-1, 1], T4 = [[0, 0], [1, 0], [1, 1], [0, 1]], PLAN = peteraPlan(), GLASS = new Map(PLAN.wins.map(p => [p.w, p]));
const along = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), ord = (a, b) => (a < b ? [a, b] : [b, a]);

/* ---- the light: of the hall (all that opens into it), of the smaller rooms ---- */
const sun = w => ({ p: [w.u - w.nu * w.t, w.v - w.nv * w.t, (w.y0 + w.y1) / 2], n: [-w.nu, -w.nv], area: w.w * (w.y1 - w.y0) * 0.85 });
const LIGHTS = new Map();
function lightOf(id) {
  let l = LIGHTS.get(id); if (l) return l; const hall = id === 'nave', r = rooms.get(id), parts = hall ? voids.filter(a => a.kind === 'room' && a.room === 'nave' || a.look === 'nave') : r.parts;
  const [y0, y1] = hall ? [FL, SP + RC] : [r.y0, r.y1], lamps = hall ? [{ p: [CU, 0, 10.4], i: 26 }, { p: [33, 0, 9.5], i: 9 }, ...[13.2, 25.7].flatMap(u => SD.map(s => ({ p: [u, 9.6 * s, 7.6], i: 5 }))), ...SD.map(s => ({ p: [CU, 10.6 * s, 7.6], i: 5 })), { p: [10.9, 0, LO - 0.7], i: 2.5 }]
    : r.stairs ? [[6.75, 8.6, LO - 0.6], [6.75, 8.6, AISLE - 0.5], [7.75, 12, 7.6]].map(([u, v, y]) => ({ p: [u, id === 'stW' ? -v : v, y], i: 3 })) : id === 'narthex' ? SD.map(s => ({ p: [7.75, 3.6 * s, 5.9], i: 4, kind: 'globe', top: r.y1 })) : id === 'loft' ? SD.map(s => ({ p: [7.2, 4.6 * s, 9.5], i: 3.5, kind: 'globe', top: r.y1 })) : r.parts.map(a => ({ p: [(a.u0 + a.u1) / 2, (a.v0 + a.v1) / 2, 5.7], i: 3.5, kind: 'globe', top: r.y1 }));
  l = new Light({ parts, y0, y1 }, wins.filter(w => w.room === (hall ? 'nave' : id) || hall && /^(aisle|chapel)/.test(w.room || '')).map(sun), lamps, 0.55); l.day = Math.max(l.day, 0.05); LIGHTS.set(id, l); return l;
}
const nook = (y0, y1) => (u, v, y) => (1 - 0.3 * Math.exp((y0 - y) / 0.25)) * (1 - 0.25 * Math.exp((y - y1) / 0.35));

/* A wall and a ceiling are single sheets, and the map of the sun's shadows is coarse: by their joints a line of sun shone
   through. A second sheet behind each, within the masonry and never seen, keeps it out. */
const DEEPER = 0.2;
function screen(P, p, q, out, y0, y1) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = (s, y) => [p[0] + t[0] * s + out[0] * DEEPER, p[1] + t[1] * s + out[1] * DEEPER, y];
  for (const c of faces(p, q, out, y0, y1)) { const a = c.s0 < 0.01 ? -DEEPER : c.s0, b = c.s1 > L - 0.01 ? L + DEEPER : c.s1, lo = c.y0 < y0 + 0.01 ? y0 - 0.15 : c.y0, hi = c.y1 > y1 - 0.01 ? y1 + DEEPER : c.y1; P.face([at(a, lo), at(b, lo), at(b, hi), at(a, hi)], [-out[0], -out[1], 0], T4, CEIL); }
}
function attic(P) {   // under the roofs of the nave, the aisles and the chancel
  const n = 24, cut = u => Math.sqrt(Math.max(0, 7 * 7 - (u - CU) ** 2)), U = i => 9 + (BACK - 9) * i / n, y = v => ridge(v) - 0.12;
  for (let i = 0; i < n; i++) for (const s of SD) { const a = U(i), b = U(i + 1), p = cut(a), q = cut(b); P.face([[a, p * s, y(p)], [b, q * s, y(q)], [b, W * s, y(W)], [a, W * s, y(W)]], [0, 0, -1], T4, CEIL); }
  for (const s of SD) sheet(P, 2, 8, (i, j) => { const v = 7.6 * j, u = BACK + 1.2 * i; return [[u, v * s, lerp(SIDE, v) - 0.1], [0, 0, -1]]; }, CEIL);
  sheet(P, 24, 8, (i, j) => { const a = (i - 0.5) * Math.PI, r = AR * j, k = Math.cos(a) ** 2; return [[AX + r * Math.cos(a), r * Math.sin(a), lerp(SIDE, r * CW / AR) * (1 - k) + lerp(END, r) * k - 0.1], [0, 0, -1]]; }, CEIL);
}

/* ---- a room of level floor and ceiling ---- */
function box(P, r, l, { look, floor = STONE, ceil = CEIL, step = 1.5 }) {
  P.room(l, nook(r.y0, r.y1)); P.seed(3); const cut = [r.y0 + 0.14, r.y0 + 1.2, r.y0 + 1.3, (r.y0 + r.y1) / 2 + 0.5, r.y1 - 0.5];
  for (const a of r.parts) {
    for (const [p, q, n] of edges(a.ring)) { wall(P, p, q, n, r.y0, r.y1, look, { cut, step }); screen(P, p, q, n, r.y0, r.y1); }
    { const [u0, u1, v0, v1, y] = [a.u0 - DEEPER, a.u1 + DEEPER, a.v0 - DEEPER, a.v1 + DEEPER, r.y1 + DEEPER]; P.face([[u0, v0, y], [u1, v0, y], [u1, v1, y], [u0, v1, y]], [0, 0, -1], T4, CEIL); }
    const U = along(a.u0, a.u1, Math.ceil((a.u1 - a.u0) / step)), V = along(a.v0, a.v1, Math.ceil((a.v1 - a.v0) / step)); P.room(l);
    for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) { const Q = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]]; if (floor) P.face(Q.map(p => [...p, r.y0]), [0, 0, 1], Q, floor); P.face(Q.map(p => [...p, r.y1]), [0, 0, -1], Q, ceil); }
  }
}
// cream over a grey foot; in the hall ochre panels stand on it
const plain = y0 => h => (h < y0 + 0.14 ? PLINTH : h > y0 + 1.2 && h < y0 + 1.3 ? WHITE : CREAM);

// the arches of the loft to the hall, the organ in the middle one: { s: the middle, w, y1, arch }
const ORGAN = [{ s: 0, w: 3.7, y1: LO + 3.35, arch: 1.35 }, ...SD.map(q => ({ s: 3.9 * q, w: 1.9, y1: LO + 2.75, arch: 0.95 }))], ROUND = 36;
/* A wall under a vault of radius RC, from the level y0 up into it, over the round heads of ops; at(s, y): its points, s from the middle.
   The vaults are of ROUND straight pieces and the wall is cut where they meet: no slit is left between the two */
function lunette(P, at, n, y0, ops, k) {
  const G = Array.from({ length: ROUND + 1 }, (_, i) => { const a = Math.PI * (1 - i / ROUND); return [RC * Math.cos(a), SP + RC * Math.sin(a)]; }), heads = ops.map(o => headPts(o).map(([s, y]) => [o.s + s, y]));
  const on = (L, s) => { const i = Math.max(1, L.findIndex(q => q[0] >= s - 1e-9)), [a, b] = [L[i - 1], L[i]]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); }, h = Math.sqrt(Math.max(0, RC * RC - (y0 - SP) ** 2)) - 1e-4;
  const X = [...new Set([-h, h, ...G.map(q => q[0]), ...heads.flat().map(q => q[0])])].filter(s => Math.abs(s) <= h).sort((a, b) => a - b);
  for (let i = 0; i + 1 < X.length; i++) { const a = X[i], b = X[i + 1], H = heads.find(L => (a + b) / 2 > L[0][0] && (a + b) / 2 < L[L.length - 1][0]), Q = [[a, H ? on(H, a) : y0], [b, H ? on(H, b) : y0], [b, on(G, b)], [a, on(G, a)]]; if (b - a > 1e-4) P.face(Q.map(q => at(...q)), n, Q, k); }
}

/* ---- the hall: walls, arches, vaults, pendentives, drum, dome ---- */
const naveWalls = s => { const look = h => (h < FL + 0.2 ? PLINTH : CREAM); return [[[9.8, RC * s], [28.95, RC * s], FL, look], [[28.95, RC * s], [AP, RC * s], CH, look], [[CU - RC, RC * s], [CU - RC, 6.65 * s], FL, look, [-1, 0]], [[CU + RC, RC * s], [CU + RC, 6.65 * s], FL, look, [1, 0]]]; };
function* hall(P, l) {
  P.room(l, nook(FL, 99)); P.seed(5);
  for (const s of SD) { for (const [p, q, y, look, out = [0, s]] of naveWalls(s)) wall(P, p, q, out, y, SP, look, { cut: [y + 0.2, 4.2, 5.8, 7.2], step: 1.2 }); yield; }
  wall(P, [9.8, -RC], [9.8, RC], [-1, 0], FL, SP, plain(FL), { cut: [FL + 0.14, FL + 1.2, FL + 1.3, 5.9, LO], step: 1.2 });
  // the wall over the loft, up into the vault
  lunette(P, (s, y) => [9.8, s, y], [1, 0, 0], SP, ORGAN, CREAM); for (const o of ORGAN) trim(P, { ...o, y0: LO }, { at: (z, d, y) => [9.8 - d, o.s + z, y], side: [0, 1], n: [1, 0] }, 0.16, 0.05, WHITE);
  yield; P.room(l);
  // the floor, the steps of the chancel, its floor
  const slab = (u0, u1, v0, v1, y, k = FLOOR, step = 1.4) => { const U = along(u0, u1, Math.ceil((u1 - u0) / step)), V = along(v0, v1, Math.ceil((v1 - v0) / step)); for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) { const Q = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]]; P.face(Q.map(p => [...p, y]), [0, 0, 1], Q, k); } };
  slab(9.8, 27.7, -RC, RC, FL); yield; for (const s of SD) { slab(CU - RC, CU + RC, ...ord(RC * s, 6.65 * s), FL); slab(9.8, 22.7, ...ord(6.6 * s, 12.65 * s), FL); yield; }
  for (const [u, y] of [[27.7, FL + 0.15], [28.05, FL + 0.3], [28.4, CH]]) { P.face([[u, -RC, y - 0.15], [u, RC, y - 0.15], [u, RC, y], [u, -RC, y]], [-1, 0, 0], T4, STONE); slab(u, u + 0.35, -RC, RC, y, STONE); } slab(28.75, AP, -RC, RC, CH);
  { const n = 12; for (let i = 0; i < n; i++) { const a = Math.PI * (i / n - 0.5), b = Math.PI * ((i + 1) / n - 0.5), p = [AP + RC * Math.cos(a), RC * Math.sin(a)], q = [AP + RC * Math.cos(b), RC * Math.sin(b)], h = x => [(x[0] + AP) / 2, x[1] / 2]; for (const Q of [[[AP, 0], h(p), h(q)], [h(p), p, q, h(q)]]) P.face(Q.map(x => [...x, CH]), [0, 0, 1], Q, FLOOR); } } yield;
  slab(26.1, 27.4, -1.3, 1.3, FL + 0.012, CARPET); slab(29.6, 31.6, -1.3, 1.3, CH + 0.012, CARPET); yield;
  // the vaults
  const vault = (u0, u1, n, k) => sheet(P, n, ROUND, (i, j) => { const a = Math.PI * j, u = u0 + (u1 - u0) * i; return [[u, RC * Math.cos(a), SP + RC * Math.sin(a)], [0, -Math.cos(a), -Math.sin(a)], [u, a * RC]]; }, k);
  vault(9.8, CU - SQ, 2, CEIL); vault(CU + SQ, AP, 6, CEIL); yield;
  for (const s of SD) sheet(P, ROUND, 1, (i, j) => { const a = Math.PI * i; return [[CU + RC * Math.cos(a), s * (SQ + (6.65 - SQ) * j), SP + RC * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], [a * RC, j]]; }, CEIL);
  sheet(P, ROUND, 9, (i, j) => { const a = Math.PI * (i - 0.5), f = j * Math.PI / 2, c = Math.cos(f); return [[AP + RC * c * Math.cos(a), RC * c * Math.sin(a), SP + RC * Math.sin(f)], [-c * Math.cos(a), -c * Math.sin(a), -Math.sin(f)], [a * RC, f * RC]]; }, SKY);
  roundWall(P, { cu: AP, cv: 0, r: RC, a0: -Math.PI / 2, a1: Math.PI / 2, y0: CH, y1: SP, way: -1, step: 0.2, cut: [CH + 0.2, 5, 6.8], ops: SD.map(s => ({ a: 1.101 * s, w: 1.44, y0: 4.3, y1: 8.1, arch: 0.7 })) }, WHITE); yield;
  // the end walls of the side arms over the aisles; over each a round picture between garlands
  for (const s of SD) { const v = 6.65 * s, h = u => barrel(u - CU); lunette(P, (q, y) => [CU + q, v, y], [0, -s, 0], AISLE, [], CREAM); for (const e of SD) for (const [f, y] of [[-s, v], [s, 6.6 * s]]) { const Q = [[CU + e * 5.4, SP], [CU + e * 5.35, h(CU + 5.35)], [CU + e * 5.24, h(CU + 5.24)], [CU + e * 5.09, AISLE], [CU + e * 5.4, AISLE]]; P.face(Q.map(([a, b]) => [a, y, b]), [0, f, 0], Q, CREAM); }
    disc(P, l, [CU, v - 0.02 * s, 12], [0, -s, 0], [-s, 0, 0], 0.85, S('#6a7a55', 'saint'), 40 + 50 * s); for (const e of SD) P.face([[CU + e * 1.4, v - 0.012 * s, 10.6], [CU + e * 3.7, v - 0.012 * s, 10.6], [CU + e * 3.2, v - 0.012 * s, 11.9], [CU + e * 1.4, v - 0.012 * s, 12.4]], [0, -s, 0], T4, OCHRE); P.room(l); } yield;
  attic(P); yield;
  // the white arches round the square under the dome, a string of beads along each
  for (const [c, x, y] of [[[CU - SQ, 0], [1, 0], [0, 1]], [[CU + SQ, 0], [-1, 0], [0, 1]], [[CU, -SQ], [0, 1], [1, 0]], [[CU, SQ], [0, -1], [1, 0]]]) {
    const pt = (a, r, d) => [c[0] + y[0] * r * Math.cos(a) + x[0] * d, c[1] + y[1] * r * Math.cos(a) + x[1] * d, SP + r * Math.sin(a)], n = ROUND, R = [[5.4, 0], [5.4, 0.1], [5.52, 0.13], [5.62, 0.1], [5.78, 0.1], [5.82, 0.02]];
    for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; for (let j = 0; j + 1 < R.length; j++) { const [r0, d0] = R[j], [r1, d1] = R[j + 1], e = Math.hypot(r1 - r0, d1 - d0), out = -(d1 - d0) / e, fr = (r1 - r0) / e, N = q => [x[0] * fr + y[0] * out * Math.cos(q), x[1] * fr + y[1] * out * Math.cos(q), out * Math.sin(q)]; P.face([pt(a, r0, d0), pt(b, r0, d0), pt(b, r1, d1), pt(a, r1, d1)], [N(a), N(b), N(b), N(a)], [[a * 5, r0], [b * 5, r0], [b * 5, r1], [a * 5, r1]], WHITE); } }
    for (let i = 1; i < 60; i++) { const a = Math.PI * i / 60, p = pt(a, 5.47, 0.14); P.box(p[0] - 0.035, p[0] + 0.035, p[1] - 0.035, p[1] + 0.035, p[2] - 0.035, p[2] + 0.035, PURE); } yield;
  }
  // the pendentives with the evangelists
  const RO = SQ * Math.SQRT2; for (let q = 0; q < 4; q++) {
    const a0 = q * Math.PI / 2, on = (a, r) => { const y = SP + Math.sqrt(Math.max(0, RO * RO - r * r)); return [[CU + r * Math.cos(a), r * Math.sin(a), y], [-r * Math.cos(a) / RO, -r * Math.sin(a) / RO, -(y - SP) / RO], [a * r, y]]; };
    sheet(P, 14, 6, (i, j) => { const a = a0 + i * Math.PI / 2, d = SQ / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return on(a, d + (SQ - d) * j); }, WHITE);
    const m = a0 + Math.PI / 4, [c, n] = on(m, 6.55), t = [-Math.sin(m), Math.cos(m), 0], o = c.map((x, i) => x + n[i] * 0.12); disc(P, l, o, n, t, 0.78, S(['#7a3a2c', '#3a5a86', '#6a5a2c', '#4a6a4a'][q], 'saint'), 11 + q * 23, OCHRE); P.room(l); yield;
  }
  // the cornice under the drum, the drum, the dome with its ribs
  const ring = (r, n = 40) => Array.from({ length: n }, (_, i) => [CU + r * Math.cos(-i * TAU / n), r * Math.sin(-i * TAU / n)]); moulding(P, ring(SQ), [[0, 13.92], [0.08, 13.96], [0.12, 14.1], [0.34, 14.22], [0.4, 14.24], [0.4, 14.4], [0.2, 14.46], [0, 14.48]], WHITE, true); yield;
  roundWall(P, { cu: CU, cv: 0, r: SQ, a0: -Math.PI / 10, a1: TAU - Math.PI / 10, y0: 14.4, y1: DRUM, way: -1, step: 0.16, cut: [16, 18.6], ops: wins.filter(w => w.look === 'drum').map((w, k) => ({ a: k * Math.PI / 5, w: w.w, y0: w.y0, y1: w.y1, arch: w.arch })) }, CREAM); yield;
  for (let k = 0; k < 10; k++) { const a = (k + 0.5) * Math.PI / 5, c = Math.cos(a), q = Math.sin(a), at = (z, r, y) => [CU + r * c - z * q, r * q + z * c, y]; P.face([at(-0.5, 5.5, 14.4), at(0.5, 5.5, 14.4), at(0.5, 5.5, 18.95), at(-0.5, 5.5, 18.95)], [-c, -q, 0], T4, WHITE); for (const s of SD) P.face([at(0.5 * s, 5.5, 14.4), at(0.5 * s, 5.66, 14.4), at(0.5 * s, 5.66, 18.95), at(0.5 * s, 5.5, 18.95)], [-s * q, s * c, 0], T4, WHITE); }
  moulding(P, ring(SQ), [[0, 18.9], [0.12, 18.95], [0.16, 19.2], [0.36, 19.32], [0.36, 19.5], [0, DRUM]], WHITE, true); yield;
  sheet(P, 30, 8, (i, j) => { const a = i * TAU, f = j * Math.PI / 2, r = SQ * Math.cos(f), y = domeIn(r), c = Math.cos(f); return [[CU + r * Math.cos(a), r * Math.sin(a), y], [-c * Math.cos(a), -c * Math.sin(a), -Math.sin(f)], [a * r, y]]; }, (i) => (i % 3 === 1 ? S('#f0ede2', 'paint') : S('#e6e4da', 'paint'))); yield;
  for (let k = 0; k < 10; k++) { const a = (k + 0.5) * TAU / 10, p = f => { const r = (SQ - 0.05) * Math.cos(f); return [CU + r * Math.cos(a), r * Math.sin(a), domeIn(Math.min(SQ, r + 0.05)) - 0.06]; }; for (let j = 0; j < 10; j++) P.bar(p(j * 0.14), p((j + 1) * 0.14), 0.26 - 0.014 * j, PURE); }
  P.turn(CU, 0, DRUM + 4.6 - 0.2, [[0, 0], [0.5, 0.02], [0.75, 0.1], [0.8, 0.2]], 20, GOLD); yield;
  // the impost under the vaults, round every pier; panels of ochre on the piers and between the columns of the chancel
  const IMP = [[0, 7.72], [0.05, 7.74], [0.05, 7.9], [0.1, 8], [0.22, 8.12], [0.3, 8.16], [0.3, 8.32], [0, 8.4]], A = Array.from({ length: 17 }, (_, i) => { const a = Math.PI * (0.5 - i / 16); return [AP + RC * Math.cos(a), RC * Math.sin(a)]; });
  for (const line of [[[9.8, RC], [CU - RC, RC], [CU - RC, 6.65]], [[CU - RC, -6.65], [CU - RC, -RC], [9.8, -RC]], [[CU + RC, 6.65], [CU + RC, RC], ...A, [CU + RC, -RC], [CU + RC, -6.65]]]) moulding(P, line, IMP, WHITE); yield;
  const panel1 = (u0, u1, v, s, y0, y1) => P.face([[u0, v - 0.012 * s, y0], [u1, v - 0.012 * s, y0], [u1, v - 0.012 * s, y1], [u0, v - 0.012 * s, y1]], [0, -s, 0], T4, OCHRE); for (const s of SD) { panel1(10.2, 11.5, RC * s, s, FL + 1.4, LO - 0.5); panel1(23.1, 24.3, RC * s, s, FL + 1.4, 7.4); panel1(27.1, 28.4, RC * s, s, FL + 1.4, 7.4); panel1(29.95, 30.2, RC * s, s, CH + 1.2, 7.4); panel1(31.6, 31.9, RC * s, s, CH + 1.2, 7.4); }
}
// a round picture of radius r at c, turned to n, t its way to the right; in a gilt hoop (rim: the field round it)
function disc(P, l, c, n, t, r, k, seed, rim = null) {
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], s = b[2] < 0 ? -1 : 1, at = (a, q, d = 0) => c.map((x, i) => x + (t[i] * Math.cos(a) + b[i] * s * Math.sin(a)) * q + n[i] * d), N = 20; P.small(c[0] + n[0] * 0.5, c[1] + n[1] * 0.5, c[2] + n[2] * 0.5, seed);
  P.face(Array.from({ length: N }, (_, i) => at(i * TAU / N, r)), n, Array.from({ length: N }, (_, i) => [0.5 + 0.46 * Math.cos(i * TAU / N), 0.5 + 0.46 * Math.sin(i * TAU / N)]), k); for (let i = 0; i < N; i++) P.bar(at(i * TAU / N, r + 0.03, 0.02), at((i + 1) * TAU / N, r + 0.03, 0.02), 0.09, GOLD); if (rim) for (let i = 0; i < N; i++) P.bar(at(i * TAU / N, r + 0.2), at((i + 1) * TAU / N, r + 0.2), 0.07, rim); P.free();
}

/* ---- windows and doors from within ---- */
function window1(P, panes, l, w, k) {
  const X = place(w), { at, n } = X, z = GLASS.get(w), t = w.look === 'apse' ? w.t + 0.12 : w.look === 'drum' ? w.t + 0.1 : w.t, h = w.w / 2, H = headPts(w), ys = w.y1 - (w.arch || 0), top = s => (Math.abs(s) >= h ? ys : ys + (w.arch || 0) * Math.sqrt(1 - (s / h) ** 2)); P.room(l); P.seed(Math.abs(w.c * 7 + w.y0));
  reveal(P, w, X, DEEP, t, k, WHITE); if (w.ax !== null) trim(P, w, { at, side: X.side, n: [-n[0], -n[1]] }, 0.14, -0.04, WHITE, { d0: t });
  P.small(...at(0, t + 0.3, (w.y0 + w.y1) / 2), 3); P.cube = P.cube.map(([d, q]) => [Math.max(d, 0.5), q]); const bar = (a, b, y0, y1, th = 0.045) => P.bar(at(a, DEEP - 0.005, y0), at(b, DEEP - 0.005, y1), th, STEEL);
  const [c, m] = w.grid, e = 0.05, cw = (w.w - 2 * e) / c, ch = (w.y1 - w.y0 - 2 * e) / m; for (const s of SD) bar(s * (h - 0.03), s * (h - 0.03), w.y0, ys, 0.07); bar(-h, h, w.y0 + 0.03, w.y0 + 0.03, 0.07); for (let i = 1; i < c; i++) { const s = -h + e + cw * i; bar(s, s, w.y0, top(s), 0.04); }
  for (let j = 1; j < m; j++) { const y = w.y0 + e + ch * j, x = y > ys ? h * Math.sqrt(Math.max(0, 1 - ((y - ys) / w.arch) ** 2)) : h; bar(-x, x, y, y, j === m - 2 ? 0.07 : 0.04); } for (let i = 0; i + 1 < H.length; i++) bar(H[i][0] * 0.97, H[i + 1][0] * 0.97, H[i][1] - 0.02, H[i + 1][1] - 0.02, 0.07);
  P.free(); if (z) { z.tint = STEEL.c; windowPane(panes, PLAN, z, null); }
}
const LEAF1 = { wood: ['#6f4a2c', '#83593a'], street: ['#54301f', '#64402a'], glazed: ['#3f2218', '#54301f'] };
function door1(P, d, l) {
  const X = place(d), { at, side } = X, T = d.hi - d.lo, look = LEAF1[d.leaf], h = d.w / 2, out = d.out; P.room(l); P.seed(d.c * 9);
  const jamb = look ? S(look[0], 'wood', 0.6) : CREAM; if (d.leaf === 'front') return; reveal(P, d, X, out ? 0.25 : 0, T, jamb, STONE);
  for (const s of out ? [1] : SD) { const face = s < 0 ? { at, side, n: X.n } : { at: (a, q, y) => at(a, T - q, y), side, n: [-X.n[0], -X.n[1]] }; trim(P, d, face, 0.14, 0.04, look ? jamb : WHITE); } if (!look) return;
  P.small(...at(0, T + 0.4, d.y0 + 1.3), 5); const bar = (a, b, q0, q1, y0, y1, k) => { const A = at(a, q0, 0), B = at(b, q1, 0), [u0, u1] = ord(A[0], B[0]), [v0, v1] = ord(A[1], B[1]); P.box(u0, u1, v0, v1, y0, y1, k); }, K1 = S(look[0], 'wood', 0.6), K2 = S(look[1], 'wood', 0.6), y = d.y0;
  if (d.leaf === 'glazed') {   // a screen of small panes: a fan over the transom, the leaves turned back into the hall
    const m = T / 2, Y = y + 2.25; bar(-h, h, m - 0.05, m + 0.05, Y - 0.05, Y + 0.05, K1); for (const s of SD) bar(s * h, s * (h - 0.07), m - 0.05, m + 0.05, y, d.y1, K1); bar(-h, h, m - 0.05, m + 0.05, d.y1 - 0.08, d.y1, K1);
    for (const r of [0.35, 0.7, 1]) for (let i = 0; i < 10; i++) { const p = i * Math.PI / 10, q = (i + 1) * Math.PI / 10; P.bar(at(Math.cos(p) * r * (h - 0.08), m, Y + Math.sin(p) * r * 0.82), at(Math.cos(q) * r * (h - 0.08), m, Y + Math.sin(q) * r * 0.82), 0.035, K1); } for (let i = 1; i < 6; i++) { const a = i * Math.PI / 6; P.bar(at(0, m, Y), at(Math.cos(a) * (h - 0.08), m, Y + Math.sin(a) * 0.82), 0.03, K1); }
    const lw = h - 0.06; for (const s of SD) { const a = s * (h - 0.06), b = s * (h - 0.01), D0 = -0.02 - lw, D1 = -0.02; bar(a, b, D0, D1, y + 0.01, y + 0.85, K1); for (const [q0, q1] of [[D0, D0 + 0.09], [D1 - 0.09, D1]]) bar(a, b, q0, q1, y + 0.85, Y - 0.06, K1); bar(a, b, D0, D1, Y - 0.15, Y - 0.06, K1); for (let i = 1; i < 4; i++) bar(a, b, D0 + lw * i / 4 - 0.012, D0 + lw * i / 4 + 0.012, y + 0.85, Y - 0.15, K2); for (let j = 1; j < 5; j++) bar(a, b, D0, D1, y + 0.85 + 0.25 * j - 0.012, y + 0.85 + 0.25 * j + 0.012, K2); }
  } else {   // one leaf, open into the room behind the wall
    const lw = d.w - 0.06, q0 = T + 0.02, H = d.y1 - y - 0.02; bar(-h, -h + 0.05, q0, q0 + lw, y + 0.01, y + H, K1); for (const [a, b] of [[0.12, 0.85], [1.02, H - 0.14]]) bar(-h - 0.012, -h + 0.062, q0 + 0.12, q0 + lw - 0.12, y + a, y + b, K2); bar(-h - 0.05, -h + 0.1, q0 + lw - 0.1, q0 + lw - 0.07, y + 0.98, y + 1.1, GOLD);
  }
  P.free();
}

/* ---- the columns: a plinth, a shaft of pink marble, a gilt capital with two rows of leaves ---- */
function column(P, l, [u, v, r, y]) {
  P.room(l); P.seed(u * 9 + v); const b = r + 0.12; P.box(u - b, u + b, v - b, v + b, y, y + 0.72, WHITE, 'y-'); P.box(u - b - 0.05, u + b + 0.05, v - b - 0.05, v + b + 0.05, y, y + 0.14, PLINTH, 'y-'); P.box(u - b - 0.03, u + b + 0.03, v - b - 0.03, v + b + 0.03, y + 0.66, y + 0.74, WHITE, 'y-');
  P.turn(u, v, y + 0.74, [[r + 0.08, 0], [r + 0.1, 0.05], [r + 0.03, 0.12], [r + 0.05, 0.18], [r, 0.24]], 18, GOLD); const y1 = 6.72, h = y1 - y - 0.98; P.turn(u, v, y + 0.98, [[r, 0], [r, h * 0.35], [r * 0.93, h * 0.75], [r * 0.87, h]], 20, MARBLE); P.turn(u, v, y1, [[r * 0.87, 0], [r * 0.95, 0.03], [r * 0.95, 0.09], [r * 0.86, 0.12], [r * 0.9, 0.6], [r * 1.2, 0.86]], 14, GOLD);
  for (let q = 0; q < 2; q++) for (let i = 0; i < 8; i++) { const a = (i + q * 0.5) * TAU / 8, c = Math.cos(a), z = Math.sin(a), at = (d, w, y2) => [u + c * d - z * w, v + z * d + c * w, y2], y0 = y1 + 0.13 + 0.3 * q, R0 = r * 0.88, R1 = r * 1.12, w = r * 0.3; for (const f of SD) { P.face([at(R0, -w * 0.7, y0), at(R0, w * 0.7, y0), at(R1, w, y0 + 0.36), at(R1, -w, y0 + 0.36)], [c * f, z * f, -0.2 * f], T4, GOLD); P.face([at(R1, -w, y0 + 0.36), at(R1, w, y0 + 0.36), at(R1 + 0.09, w * 0.5, y0 + 0.27), at(R1 + 0.09, -w * 0.5, y0 + 0.27)], [c * 0.5 * f, z * 0.5 * f, 0.8 * f], T4, GOLD); } }
  for (const a of [1, 3, 5, 7]) { const q = a * Math.PI / 4; P.turn(u + Math.cos(q) * r * 1.22, v + Math.sin(q) * r * 1.22, y1 + 0.72, [[0, 0], [0.09, 0.02], [0.12, 0.12], [0.08, 0.22], [0, 0.24]], 6, GOLD); } const c = r * 1.24; P.box(u - c, u + c, v - c, v + c, y1 + 0.92, y1 + 1.02, GOLD); P.box(u - c + 0.04, u + c - 0.04, v - c + 0.04, v + c - 0.04, y1 + 1.02, SP - 0.05, WHITE);
}
function chandelier(P, l, u, v, y, top, n = 8) {
  P.small(u, v, y - 0.3, 1); P.cube = P.cube.map(([a, b]) => [a, Math.min(b, 1.8) + 0.4]); P.bar([u, v, y], [u, v, top], 0.022, IRON); P.turn(u, v, y - 0.7, [[0, 0], [0.05, 0.1], [0.03, 0.3], [0.08, 0.5], [0.03, 0.75], [0.05, 0.95], [0, 1.05]], 8, WHITE);
  for (const [m, r, h, o] of [[n, 0.95, -0.25, 0], [n / 2, 0.5, 0.15, 0.5]]) for (let i = 0; i < m; i++) { const a = (i + o) * TAU / m, at = (q, z) => [u + Math.cos(a) * q, v + Math.sin(a) * q, y + z], C = [[0.04, h - 0.1], [0.3 * r, h - 0.34], [0.65 * r, h - 0.4], [0.95 * r, h - 0.22], [r, h]]; for (let j = 0; j + 1 < C.length; j++) P.bar(at(...C[j]), at(...C[j + 1]), 0.024, WHITE); P.turn(...at(r, h), [[0.02, 0], [0.07, 0.03], [0.02, 0.05], [0.022, 0.2]], 6, WAX); P.turn(...at(r, h + 0.2), [[0.01, 0], [0.025, 0.04], [0, 0.12]], 5, OPAL); }
  P.free();
}
// a picture in a frame on a wall: c the middle of its foot on the wall, n out of the wall
function picture(P, l, [u, v, y], n, w, h, k, frame, seed, arch = 0) {
  const t = [-n[1], n[0]], at = (s, d, z) => [u + t[0] * s + n[0] * d, v + t[1] * s + n[1] * d, y + z], o = { w, y0: 0, y1: h, arch }, H = arch ? headPts(o) : [[-w / 2, h], [w / 2, h]], Q = [[-w / 2, 0], [w / 2, 0], ...H.reverse()]; P.small(...at(0, 0.4, h / 2), seed);
  P.face(Q.map(([s, z]) => at(s, 0.05, z)), [...n, 0], Q.map(([s, z]) => [s / w + 0.5, z / h]), k); const R = [...Q, Q[0]]; for (let i = 0; i + 1 < R.length; i++) if (Math.hypot(R[i][0] - R[i + 1][0], R[i][1] - R[i + 1][1]) > 0.01) P.bar(at(R[i][0], 0.05, R[i][1]), at(R[i + 1][0], 0.05, R[i + 1][1]), 0.1, frame); P.free();
}
// a carved figure of a saint, its front to n
function saint(P, u, v, y, h, n, robe, cloak) {
  const sk = S('#c89b7a', 'gloss', 0.6), g = (a, b, z) => [u + n[0] * a - n[1] * b, v + n[1] * a + n[0] * b, y + z * h]; P.turn(u, v, y, [[0.2, 0], [0.21, 0.06], [0.15, 0.4], [0.17, 0.66], [0.16, 0.78], [0.06, 0.83]].map(([r, z]) => [r * h, z * h]), 10, robe); P.turn(u - n[0] * 0.035 * h, v - n[1] * 0.035 * h, y, [[0.21, 0.03], [0.17, 0.42], [0.19, 0.7], [0.17, 0.81], [0.08, 0.85]].map(([r, z]) => [r * h, z * h]), 10, cloak);
  P.turn(...g(0.01 * h, 0, 0.83), [[0, 0], [0.05, 0.02], [0.065, 0.07], [0.05, 0.13], [0, 0.155]].map(([r, z]) => [r * h, z * h]), 8, sk); for (const s of SD) { P.bar(g(0.02 * h, 0.16 * h * s, 0.74), g(0.16 * h, 0.12 * h * s, 0.58), 0.075 * h, cloak); P.bar(g(0.16 * h, 0.12 * h * s, 0.58), g(0.2 * h, 0.02 * h * s, 0.62), 0.045 * h, sk); }
}
const candle = (P, u, v, y, h = 0.4, r = 0.022) => { P.turn(u, v, y, [[0.06, 0], [0.02, 0.05], [0.02, 0.16], [0.045, 0.18]], 6, GOLD); P.turn(u, v, y + 0.18, [[r, 0], [r, h]], 6, WAX); P.turn(u, v, y + 0.18 + h, [[0.004, 0], [0.012, 0.02], [0, 0.06]], 4, FLAME); };
const palm = (P, u, v, y, h, seed) => { P.turn(u, v, y, [[0.13, 0], [0.17, 0.26], [0.15, 0.26]], 8, S('#8a4b32', 'gloss', 0.7)); for (let i = 0; i < 11; i++) { const a = i * 2.4 + seed, r = 0.32 + 0.16 * ((i * 7) % 5) / 5, z = h * (0.75 + 0.05 * (i % 5)), c = Math.cos(a), s = Math.sin(a), p = [u, v, y + 0.25], m = [u + c * r * 0.55, v + s * r * 0.55, y + z], e = [u + c * r * 1.25, v + s * r * 1.25, y + z * 0.82], w = 0.05; for (const f of SD) for (const [A, B, wa, wb] of [[p, m, 0.01, w], [m, e, w, 0.005]]) P.face([[A[0] - s * wa, A[1] + c * wa, A[2]], [A[0] + s * wa, A[1] - c * wa, A[2]], [B[0] + s * wb, B[1] - c * wb, B[2]], [B[0] - s * wb, B[1] + c * wb, B[2]]], [c * -0.4 * f, s * -0.4 * f, 0.9 * f], T4, LEAF); } };

/* ---- what stands in the church ---- */
const DRAW = {
  *pews(P, l, { u0, n, v0, v1, y }) {
    const end = [[-0.09, 0], [-0.09, 0.16], [-0.05, 0.3], [-0.08, 0.62], [-0.07, 0.95], [0.02, 1.04], [0.1, 0.95], [0.09, 0.74], [0.3, 0.62], [0.42, 0.52], [0.4, 0.4], [0.3, 0.3], [0.42, 0.14], [0.42, 0]];
    for (let i = 0; i < n; i++) {
      const u = u0 + PITCH * i; P.small(u + 0.2, (v0 + v1) / 2, y + 0.9, i * 17 + v0); P.box(u - 0.02, u + 0.025, v0 + 0.05, v1 - 0.05, y + 0.36, y + 0.93, PEW); P.box(u - 0.035, u + 0.04, v0 + 0.05, v1 - 0.05, y + 0.93, y + 0.98, PEW2); P.box(u + 0.02, u + 0.38, v0 + 0.05, v1 - 0.05, y + 0.42, y + 0.46, PEW); P.box(u - 0.2, u - 0.035, v0 + 0.05, v1 - 0.05, y + 0.76, y + 0.79, PEW2); P.box(u - 0.34, u - 0.2, v0 + 0.05, v1 - 0.05, y + 0.12, y + 0.16, PEW2);
      for (const [v, s] of [[v0, -1], [v1, 1]]) { const c = v - s * 0.06; for (const [f, w] of [[s, v], [-s, c]]) for (let j = 1; j + 1 < end.length; j++) { const Q = [end[0], end[j], end[j + 1]]; P.face(Q.map(([a, z]) => [u + a, w, y + z]), [0, f, 0], Q, PEW); } for (let j = 0; j + 1 < end.length; j++) { const [a, z] = end[j], [b, x] = end[j + 1], L = Math.hypot(b - a, x - z); P.face([[u + a, v, y + z], [u + b, v, y + x], [u + b, c, y + x], [u + a, c, y + z]], [-(x - z) / L, 0, (b - a) / L], T4, PEW2); } }
      P.free(); yield;
    }
  },
  *rail(P, l, { u, v0, v1, y }) { P.small(u - 0.4, (v0 + v1) / 2, y + 0.6, 2); P.box(u - 0.1, u + 0.1, v0, v1, y, y + 0.1, WHITE); P.box(u - 0.12, u + 0.12, v0, v1, y + 0.76, y + 0.86, PURE); for (let v = v0 + 0.1; v < v1 - 0.05; v += 0.24) P.turn(u, v, y + 0.1, [[0.07, 0], [0.04, 0.08], [0.085, 0.26], [0.045, 0.46], [0.045, 0.56], [0.07, 0.66]], 8, WHITE); yield; for (let v = v0 + 0.25; v < v1; v += 0.5) { P.turn(u - 0.02, v, y + 0.86, [[0.1, 0], [0.16, 0.1], [0.08, 0.22], [0, 0.26]], 6, LEAF); } P.free(); },
  *pulpit(P, l, { u, v, y }) {
    P.small(u, v + 0.9, y + 2.2, 4); P.turn(u + 0.1, v, y, [[0.3, 0], [0.3, 0.12], [0.16, 0.24], [0.13, 1.1], [0.2, 1.4], [0.5, 1.7]], 8, WALNUT); P.turn(u, v, y + 1.7, [[0.5, 0], [0.76, 0.08], [0.8, 0.16], [0.72, 0.2], [0.72, 1.06], [0.8, 1.12], [0.82, 1.22], [0.62, 1.22]], 8, WALNUT); P.turn(u, v, y + 1.76, [[0.6, 0], [0, 0.02]], 8, WALNUT2); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8, c = Math.cos(a), s = Math.sin(a), at = (q, z) => [u + c * 0.675 - s * q, v + s * 0.675 + c * q, y + z]; P.face([at(-0.18, 1.98), at(0.18, 1.98), at(0.18, 2.66), at(-0.18, 2.66)], [c, s, 0], T4, WALNUT2); }
    P.turn(u, v, y + 2.74, [[0.84, 0], [0.85, 0.2], [0.6, 0.21]], 8, GREEN); P.turn(u, v, y + 2.73, [[0.86, 0], [0.86, 0.035]], 8, GOLD); P.box(u - 0.1, u + 0.35, v + 0.55, v + 0.84, y + 2.95, y + 3, GREEN); yield; P.box(u - 0.6, u + 0.6, v - 0.95, v - 0.82, y + 1.8, y + 4.4, WALNUT2); P.turn(u, v, y + 4.5, [[0.95, 0], [1, 0.12], [0.8, 0.22], [0.3, 0.5], [0.05, 0.85]], 8, WALNUT); P.free();
  },
  *altar(P, l, { u, y }) {
    P.room(l); P.box(34.1, 36.8, -2.3, 2.3, CH, y, STONE, 'y-'); P.small(u - 0.8, 0, y + 1.6, 6); P.box(u, u + 0.9, -1.5, 1.5, y, y + 0.98, PURE); P.box(u - 0.05, u + 0.92, -1.58, 1.58, y + 0.98, y + 1.05, PURE); P.box(u - 0.065, u - 0.02, -1.6, 1.6, y + 0.66, y + 1.07, LINEN); P.box(u - 0.075, u - 0.03, -1.6, 1.6, y + 0.6, y + 0.66, BLUE); for (const v of [-1, 0, 1]) { P.box(u - 0.015, u, v - 0.34, v + 0.34, y + 0.1, y + 0.56, WHITE); P.bar([u - 0.03, v, y + 0.16], [u - 0.03, v, y + 0.5], 0.03, GOLD); P.bar([u - 0.03, v - 0.1, y + 0.38], [u - 0.03, v + 0.1, y + 0.38], 0.03, GOLD); } yield;
    // the steps for the candles, the tabernacle under its gable, two angels
    P.box(u + 0.5, u + 1.55, -1.45, 1.45, y + 1.05, y + 1.35, PURE); P.box(u + 0.75, u + 1.55, -1.3, 1.3, y + 1.35, y + 1.62, PURE); P.box(u + 0.45, u + 1.1, -0.42, 0.42, y + 1.05, y + 2.05, PURE); P.box(u + 0.42, u + 0.46, -0.22, 0.22, y + 1.2, y + 1.85, GOLD); P.bar([u + 0.4, 0, y + 1.3], [u + 0.4, 0, y + 1.75], 0.03, PURE); P.bar([u + 0.4, -0.12, y + 1.58], [u + 0.4, 0.12, y + 1.58], 0.03, PURE);
    P.face([[u + 0.42, -0.5, y + 2.05], [u + 0.42, 0.5, y + 2.05], [u + 0.42, 0, y + 2.75]], [-1, 0, 0], T4.slice(0, 3), PURE); for (const s of SD) { P.face([[u + 0.42, 0.5 * s, y + 2.05], [u + 1.1, 0.5 * s, y + 2.05], [u + 1.1, 0, y + 2.75], [u + 0.42, 0, y + 2.75]], [0, 0.8 * s, 0.6], T4, PURE); P.turn(u + 0.55, 0.42 * s, y + 2.05, [[0.07, 0], [0.05, 0.2], [0.07, 0.24], [0, 0.6]], 6, PURE); } P.bar([u + 0.5, 0, y + 2.7], [u + 0.5, 0, y + 3.15], 0.045, GOLD); P.bar([u + 0.5, -0.13, y + 2.98], [u + 0.5, 0.13, y + 2.98], 0.045, GOLD); yield;
    for (const s of SD) { for (let i = 0; i < 3; i++) candle(P, u + 0.95, s * (0.62 + 0.27 * i), y + 1.62, 0.55 - 0.06 * i, 0.026); saint(P, u + 0.6, 1.72 * s, y + 1.05, 0.95, [-1, 0], S('#8ab4c4', 'gloss', 0.5), S('#6b9cb8', 'gloss', 0.5)); } yield;
    // the picture in its gilt frame over it
    picture(P, l, [37.28, 0, y + 2.75], [-1, 0], 1.75, 2.5, S('#5a4636', 'saint'), GOLD, 203); P.small(36.9, 0, 6, 0); P.box(37.2, 37.3, -1.12, 1.12, y + 5.32, y + 5.46, GOLD); P.box(37.2, 37.3, -1.05, 1.05, y + 2.55, y + 2.66, GOLD); P.free(); yield;
    for (const s of SD) { P.small(33.6, 3.6 * s, 5, 3); palm(P, 34.9, 2.55 * s, CH, 1.7, s); palm(P, 33.5, 4.2 * s, CH, 1.9, 2 + s); P.free(); }
    // the apostles on the piers of the chancel
    for (const s of SD) { P.small(31, 4.4 * s, 6, 3); P.box(30.75, 31.1, ...ord(5.02 * s, 5.4 * s), 4.65, 4.85, GOLD); saint(P, 30.92, 5.16 * s, 4.85, 1.45, [-0.6, -0.8 * s], S(s < 0 ? '#9a2b26' : '#e6e0d0', 'gloss', 0.5), S(s < 0 ? '#e2dccb' : '#8c2a26', 'gloss', 0.5)); P.free(); }
  },
  *table(P, l, { u, v, y }) { P.small(u - 0.6, v, y + 1.2, 3); P.box(u - 0.3, u + 0.3, v - 1.05, v + 1.05, y, y + 0.92, WHITE); P.box(u - 0.36, u + 0.36, v - 1.14, v + 1.14, y + 0.92, y + 0.98, LINEN); P.box(u - 0.37, u - 0.355, v - 1.14, v + 1.14, y + 0.45, y + 0.94, LINEN); P.box(u - 0.38, u - 0.37, v - 1.14, v + 1.14, y + 0.45, y + 0.53, BLUE); for (const s of SD) candle(P, u, v + 0.85 * s, y + 0.98, 0.25); P.box(u - 0.15, u + 0.12, v - 0.2, v + 0.2, y + 0.98, y + 1.06, S('#7c1f1f', 'cloth', 0)); P.free(); },
  *ambo(P, l, { u, v, y }) { P.small(u - 0.5, v, y + 1, 9); P.box(u - 0.13, u + 0.13, v - 0.18, v + 0.18, y, y + 1.05, WALNUT); P.box(u - 0.2, u + 0.2, v - 0.25, v + 0.25, y, y + 0.08, WALNUT2); P.box(u - 0.2, u + 0.2, v - 0.28, v + 0.28, y + 1.05, y + 1.12, WALNUT2); P.box(u - 0.16, u + 0.16, v - 0.2, v + 0.2, y + 1.12, y + 1.17, S('#e8e2d2', 'gloss', 0.6)); P.free(); },
  *side(P, l, { u, v, y, saint: who }) {
    const [robe, cloak] = { mary: ['#e8e6df', '#31508f'], heart: ['#b0322c', '#e6e0cf'], anthony: ['#5a4030', '#4a3426'] }[who]; P.small(u - 0.9, v, y + 1.7, 8); P.box(u - 0.6, u, v - 0.65, v + 0.65, y, y + 1.02, PURE); P.box(u - 0.66, u, v - 0.72, v + 0.72, y + 1.02, y + 1.1, PURE); P.bar([u - 0.62, v, y + 0.35], [u - 0.62, v, y + 0.75], 0.035, GOLD); P.bar([u - 0.62, v - 0.13, y + 0.6], [u - 0.62, v + 0.13, y + 0.6], 0.035, GOLD);
    // the niche of an arch over it
    const H = headPts({ w: 0.86, y1: y + 2.95, arch: 0.43 }), Q = [[-0.43, y + 1.35], [0.43, y + 1.35], ...H.reverse()]; P.face(Q.map(([s, z]) => [u - 0.02, v + s, z]), [-1, 0, 0], Q, S('#8a7a62', 'paint')); trim(P, { w: 0.86, y0: y + 1.35, y1: y + 2.95, arch: 0.43 }, { at: (s, d, z) => [u - 0.02 + d, v + s, z], side: [0, 1], n: [-1, 0] }, 0.1, 0.07, PURE); P.box(u - 0.3, u, v - 0.3, v + 0.3, y + 1.25, y + 1.36, PURE); saint(P, u - 0.17, v, y + 1.36, 1.3, [-1, 0], S(robe, 'gloss', 0.5), S(cloak, 'gloss', 0.5)); yield;
    for (const s of SD) { candle(P, u - 0.4, v + 0.55 * s, y + 1.1, 0.22); P.turn(u - 0.35, v + 0.32 * s, y + 1.1, [[0.05, 0], [0.07, 0.12], [0.05, 0.16]], 7, S('#b9c4c8', 'gloss', 0.2)); P.turn(u - 0.35, v + 0.32 * s, y + 1.24, [[0.05, 0], [0.15, 0.1], [0.1, 0.24], [0, 0.28]], 7, S(who === 'heart' ? '#a83a3a' : '#e6e2d6', 'leaf')); } P.free();
    if (who === 'mary') picture(P, l, [u, v, y + 3.45], [-1, 0], 0.85, 1.05, S('#e4e2dc', 'saint'), GOLD, 77);
  },
  *confess(P, l, { u, v, s, y }) { P.small(u, v - 0.9 * s, y + 1.2, 6); const [a, b] = ord(v - 0.48 * s, v + 0.5 * s); P.box(u - 0.8, u + 0.8, a, b, y, y + 2.12, WALNUT); P.box(u - 0.86, u + 0.86, ...ord(v - 0.54 * s, v + 0.5 * s), y + 2.12, y + 2.25, WALNUT2); const f = v - 0.485 * s; for (const [c, w, k] of [[0, 0.24, S('#5c1f1f', 'velvet')], [-0.53, 0.2, S('#241510', 'wood', 0.4)], [0.53, 0.2, S('#241510', 'wood', 0.4)]]) P.box(u + c - w, u + c + w, ...ord(f, f - 0.01 * s), y + 0.2, y + 1.95, k); P.bar([u, f - 0.03 * s, y + 2.25], [u, f - 0.03 * s, y + 2.62], 0.04, WALNUT2); P.bar([u - 0.1, f - 0.03 * s, y + 2.5], [u + 0.1, f - 0.03 * s, y + 2.5], 0.04, WALNUT2); P.free(); },
  *font(P, l, { u, v, y }) { P.small(u, v - 0.8 * Math.sign(v), y + 1, 2); P.turn(u, v, y, [[0.36, 0], [0.36, 0.1], [0.17, 0.2], [0.14, 0.55], [0.42, 0.8], [0.45, 0.95], [0.4, 0.97]], 8, S('#b9b2a4', 'marble')); P.turn(u, v, y + 0.96, [[0.42, 0], [0.38, 0.08], [0.12, 0.3], [0.04, 0.42], [0, 0.5]], 12, S('#b58a4a', 'metal', 0.35)); P.free(); },
  *stoup(P, l, { u, v, y }) { P.small(u + 0.5, v, y + 1, 1); P.turn(u, v, y, [[0.18, 0], [0.18, 0.06], [0.08, 0.14], [0.08, 0.72], [0.22, 0.9], [0.23, 1], [0.18, 1], [0, 0.94]], 12, S('#cfc8ba', 'marble')); P.free(); },
  *press(P, l, { u0, u1, v0, v1, y }) { P.small(u0 - 0.6, (v0 + v1) / 2, y + 1, 1); P.box(u0, u1, v0, v1, y, y + 1.05, WALNUT); for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const a = v0 + (v1 - v0) * (i + 0.5) / 2, h = (v1 - v0) / 4 - 0.04; P.box(u0 - 0.015, u0, a - h, a + h, y + 0.06 + 0.24 * j, y + 0.27 + 0.24 * j, WALNUT2); P.box(u0 - 0.035, u0 - 0.015, a - 0.06, a + 0.06, y + 0.155 + 0.24 * j, y + 0.175 + 0.24 * j, GOLD); } P.box(u0 + 0.05, u1, v0 + 0.3, v0 + 1.2, y + 1.05, y + 1.08, LINEN); candle(P, u0 + 0.25, v1 - 0.3, y + 1.05, 0.2); P.free(); },
  *cupboard(P, l, { u0, u1, v0, v1, y }) { P.small(u1 + 0.5, (v0 + v1) / 2, y + 1, 1); P.box(u0, u1, v0, v1, y, y + 2.1, WALNUT); const m = (v0 + v1) / 2; for (const [a, b] of [[v0 + 0.05, m - 0.02], [m + 0.02, v1 - 0.05]]) P.box(u1, u1 + 0.015, a, b, y + 0.1, y + 2, WALNUT2); P.free(); },
  *organ(P, l, { u1, y }) {
    P.small(10.3, 0, y + 1.6, 3); P.box(8, u1, -1.75, 1.75, y, y + 1.1, WALNUT); P.box(8, u1 - 0.1, -1.7, 1.7, y + 1.1, y + 1.2, WALNUT2); for (const s of SD) P.box(u1 - 0.02, u1, ...ord(0.75 * s, 1.65 * s), y + 0.15, y + 0.95, WALNUT2);
    const pipe = (u, v, h, r) => { P.turn(u, v, y + 1.18, [[0.012, 0], [r, 0.2], [r, h]], 8, TIN); P.box(u + r * 0.75, u + r * 1.02, v - r * 0.5, v + r * 0.5, y + 1.4, y + 1.47, S('#4a4c4e', 'metal', 0.4)); };
    for (let i = 0; i < 13; i++) { const v = (i - 6) * 0.105; pipe(9.3 - 0.02 * Math.abs(i - 6), v, 1.65 - 0.075 * Math.abs(i - 6) + (i % 2 ? 0.12 : 0), 0.042); } yield; for (const s of SD) for (let i = 0; i < 9; i++) pipe(9.2, s * (0.82 + 0.1 * i), 1.35 - 0.09 * i, 0.036); for (let i = 0; i < 17; i++) pipe(8.8, (i - 8) * 0.19, 1.6 - 0.05 * Math.abs(i - 8), 0.065); P.free();
  }
};
// the loft: its floor, the parapet of cream panels with gilt crosses, the brackets under it, the desk of the organist
function* loft(P, l) {
  P.room(l); const y0 = LO - 0.3; for (const [u0, u1, h] of [[9.8, 11.75, RC], [11.75, 12.6, 2.35]]) { P.face([[u0, -h, LO], [u1, -h, LO], [u1, h, LO], [u0, h, LO]], [0, 0, 1], [[u0, -h], [u1, -h], [u1, h], [u0, h]], S('#8d6a45', 'boards', 0.5)); P.face([[u0, -h, y0], [u1, -h, y0], [u1, h, y0], [u0, h, y0]], [0, 0, -1], T4, CEIL); }
  const line = EDGE; moulding(P, line, [[0.07, y0], [0.12, y0 + 0.05], [0.12, y0 + 0.16], [0.07, y0 + 0.2], [0.07, LO + 0.86], [0.13, LO + 0.92], [0.13, LO + 1.02], [-0.1, LO + 1.02], [-0.07, LO + 0.95], [-0.07, LO]], WHITE); yield;
  for (let i = 0; i + 1 < line.length; i++) { const [p, q] = [line[i], line[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [t[1], -t[0]], at = (s, d, y) => [p[0] + t[0] * s + n[0] * d, p[1] + t[1] * s + n[1] * d, y], m = L / 2, F1 = (s0, s1, y1, y2, k, d) => P.face([at(s0, d, y1), at(s1, d, y1), at(s1, d, y2), at(s0, d, y2)], [...n, 0], T4, k); if (L < 1) { F1(0.12, L - 0.12, LO + 0.12, LO + 0.72, OCHRE, 0.075); continue; }
    for (const s of SD) { const [a, b] = ord(m + s * 0.42, m + s * (L / 2 - 0.12)); F1(a, b, LO + 0.12, LO + 0.72, CREAM, 0.076); F1(a + 0.07, b - 0.07, LO + 0.19, LO + 0.65, OCHRE, 0.08); F1(a + 0.1, b - 0.1, LO + 0.22, LO + 0.62, CREAM, 0.084); } F1(m - 0.3, m + 0.3, LO + 0.27, LO + 0.57, OCHRE, 0.078); F1(m - 0.15, m + 0.15, LO + 0.12, LO + 0.72, OCHRE, 0.08); F1(m - 0.2, m + 0.2, LO + 0.35, LO + 0.49, GOLD, 0.088); F1(m - 0.07, m + 0.07, LO + 0.22, LO + 0.62, GOLD, 0.09); }
  for (const s of SD) { const v = 1.75 * s, C = [[9.8, 5.05], [10.3, 5.2], [10.9, 5.7], [11.5, y0]]; for (let i = 0; i + 1 < C.length; i++) { const [a, b] = [C[i], C[i + 1]], Lh = Math.hypot(b[0] - a[0], b[1] - a[1]); P.face([[a[0], v - 0.2, a[1]], [b[0], v - 0.2, b[1]], [b[0], v + 0.2, b[1]], [a[0], v + 0.2, a[1]]], [(b[1] - a[1]) / Lh, 0, -(b[0] - a[0]) / Lh], T4, OCHRE); for (const e of SD) P.face([[a[0], v + 0.2 * e, a[1]], [b[0], v + 0.2 * e, b[1]], [b[0], v + 0.2 * e, y0], [a[0], v + 0.2 * e, y0]], [0, e, 0], T4, CREAM); } }
  P.small(10.8, -3.2, LO + 1, 3); P.box(10.2, 10.75, -4.1, -2.9, LO, LO + 0.78, WALNUT); P.box(10.2, 10.4, -4.1, -2.9, LO + 0.78, LO + 1.25, WALNUT); P.box(10.4, 10.62, -4, -3, LO + 0.78, LO + 0.81, S('#efeee9', 'gloss', 0.3)); P.box(11, 11.3, -3.9, -3.1, LO + 0.42, LO + 0.48, WALNUT2); for (const v of [-3.85, -3.15]) P.box(11.05, 11.25, v - 0.03, v + 0.03, LO, LO + 0.42, WALNUT2); P.free();
}
// the way of the cross on the outer walls of the aisles, a cross over each station
function* stations(P, l) { let n = 0; for (const s of SD) for (const [u, v, nn] of [[9.8, 11.4, [1, 0]], [9.8, 8.4, [1, 0]], [10.9, 12.65, 0], [18.7, 12.65, 0], [20.4, 12.65, 0], [24.4, 12.65, 0], [23.2, 7.6, [1, 0]]]) { const N = nn || [0, -s]; picture(P, l, [u, v * s, FL + 1.75], N, 0.62, 1, S(['#8a3a2c', '#4a5f86', '#7a6a3c'][n % 3], 'saint'), WALNUT2, 31 + 17 * n++, 0.31); P.small(u + N[0] * 0.4, v * s + N[1] * 0.4, FL + 3, 1); const c = [u + N[0] * 0.05, v * s + N[1] * 0.05]; P.bar([...c, FL + 2.78], [...c, FL + 3.1], 0.035, GOLD); P.bar([c[0] - N[1] * 0.09, c[1] + N[0] * 0.09, FL + 3], [c[0] + N[1] * 0.09, c[1] - N[0] * 0.09, FL + 3], 0.035, GOLD); P.free(); yield; } }

/* ---- the tiles: the hall, what stands before it, what lies behind it ---- */
const roomOfDoor = d => { const m = (d.lo + d.hi) / 2; return d.y0 >= LO ? 'loft' : m < 9 ? 'narthex' : 'nave'; };
const inHall = r => r === 'nave' || /^(aisle|chapel)/.test(r || '');
function* walls(P, panes) {
  const l = lightOf('nave'); yield* hall(P, l);
  for (const id of ['aisleW', 'aisleE', 'chapelW', 'chapelE']) { const r = rooms.get(id); box(P, r, l, { look: plain(FL), floor: id[0] === 'c' ? FLOOR : null }); yield; }
  for (const w of wins) if (inHall(w.room)) { window1(P, panes, l, w, w.look === 'apse' ? WHITE : CREAM); yield; }
  for (const d of doors) if (roomOfDoor(d) === 'nave' && !d.out) { door1(P, d, l); yield; }
  for (const c of COLUMNS) { column(P, l, c); yield; } yield* loft(P, l); chandelier(P, l, CU, 0, 10.4, DRUM + 4.45, 10); for (const u of [13.2, 25.7]) for (const s of SD) chandelier(P, l, u, 9.6 * s, 7.8, AISLE, 6);
}
function* front(P, panes) {
  for (const id of ['narthex', 'loft', 'stW', 'stE']) {
    const r = rooms.get(id), l = lightOf(id); box(P, r, l, { look: plain(r.y0), floor: STONE }); yield; for (const w of wins) if (w.room === id) window1(P, panes, l, w, CREAM);
    if (r.stairs) { steps(P, r, l, { set: things, tread: STONE, side: CREAM }); yield; } else for (const q of l.lamps) { P.small(q.p[0], q.p[1], q.p[2] - 0.6, 1); P.cube = P.cube.map(([a, b]) => [a, Math.min(b, 1.6) + 0.5]); LAMP.globe(P, ...q.p, q.top); P.free(); }
  }
  for (const d of doors) if (roomOfDoor(d) !== 'nave') door1(P, d, lightOf(roomOfDoor(d))); yield;
  for (const s of SD) { P.small(6.8, 4.9 * s, FL + 1.5, 1); picture(P, lightOf('narthex'), [6.2, 2.55 * s, FL + 1.3], [1, 0], 0.9, 1.1, S('#d9d4c4', 'canvas'), WALNUT2, 60 + s); }
}
function* back(P, panes) { for (const id of ['sacW', 'sacE']) { const r = rooms.get(id), l = lightOf(id); box(P, r, l, { look: plain(FL), floor: S('#8a5f3a', 'boards', 0.5) }); for (const w of wins) if (w.room === id) window1(P, panes, l, w, CREAM); const s = id === 'sacW' ? -1 : 1; for (const y of [FL]) P.box(30.2, 31.6, ...ord(8.2 * s, 8.75 * s), y, y + 0.24, STONE, 'y-'); for (const d of doors) if (d.out && d.leaf === 'street' && d.c === 31 && (d.lo + d.hi) * s > 0) door1(P, d, l); const q = l.lamps[0]; P.small(q.p[0], q.p[1], q.p[2] - 0.6, 1); LAMP.globe(P, ...q.p, q.top); P.free(); picture(P, l, [29.5, 9.1 * s, FL + 1.35], [1, 0], 0.7, 0.9, S('#7a5a3c', 'saint'), GOLD, 90 + 40 * s); yield; } }
function* content(P) { const l = lightOf('nave'); for (const o of stuff) { const at = o.type === 'press' || o.type === 'cupboard' ? lightOf((o.v0 ?? 0) < 0 ? 'sacW' : 'sacE') : o.type === 'stoup' ? lightOf('narthex') : l; P.room(at); P.free(); yield* DRAW[o.type](P, at, o); yield; } P.room(l); yield* stations(P, l); }

const TILES = [{ draw: walls, box: [9.8, 38.4, -W, W] }, { draw: front, box: [6, 9.8, -W, W] }, { draw: back, box: [BACK, SU, -SAC, SAC] }].map(tile), THINGS = [tile({ draw: content, box: [6, 38, -W, W] })]; let MAT = null;
function tile(t) { const [a, b, c, d] = t.box, P = boxRing(a, b, c, d).map(p => lmW(F, ...p)), x = P.map(p => p[0]), z = P.map(p => p[1]), x0 = Math.min(...x), z0 = Math.min(...z); return { x0, z0, s: Math.max(Math.max(...x) - x0, Math.max(...z) - z0), draw: t.draw, m: null }; }
const PIECE = 24000, LEVEL = levelled(0), meshOf = B => { const m = B.take(MAT); if (m) { m.name = 'petera-room'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; } return m; };
function* build(t) {
  const B = new GB(true, true), panes = new GB(true, true), it = t.draw(new Pen(B, F), panes);
  for (;;) { const was = STATE.GBC; STATE.GBC = LEVEL; let d; try { d = it.next(); } finally { STATE.GBC = was; } if (d.done) break; if (B.v > PIECE) yield meshOf(B); else yield; }
  yield meshOf(B); yield glazing(panes);
}
let on = false; const peteraOpen = () => { on = true; };
function peteraLod(x, z, y) { if (!on) return; lazyLod(TILES, x, z, y, OPEN_R + 8, build, { soon: OPEN_R * 0.5, margin: 50, keep: 80, reach: 0 }); lazyLod(THINGS, x, z, y, 75, build, { soon: 40, margin: 40, keep: 80, reach: 0 }); }
// with the load: a speck of the material, so that its programs are there before the first room
function finishPetera() { if (!on) return; MAT = roomMaterial(F, [[16.2, 0, 22.2, W]]); const B = new GB(true, true), was = STATE.GBC; STATE.GBC = null; const v = SPECK.map(p => B.vert(...p, 0, 1, 0, [128, 128, 128], 0, 0, 0, 0, 0)); B.tri(v[0], v[2], v[1]); B.tri(v[0], v[3], v[2]); speck(meshOf(B)); STATE.GBC = was; }

export { finishPetera, peteraLod, peteraOpen };
