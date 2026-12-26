import { STATE } from '../core/state.js';
import { lmBar, lmBlock, lmBoxL, lmBoxW, lmLathe, lmLit, lmOp, lmOpsFor, lmRow, lmWF, lmWall } from './helpers.js';
import { unglaze } from './glazing.js';
import { LMS, LMT } from './tiles.js';
import { LMF, LMWHITE, lmW } from './core.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { levelled } from '../world/terrain.js';
import { COURT, DEEP, FL, FRONT, OUTER, doors, edges, indoors, pane, roofAt, treads, wins } from '../unity/plan.mjs';

/* ---- Vienības nams ----
   Its walls, cornices and signs. The windows and the doors are those of the plan its rooms are laid out by
   (src/unity/plan.mjs): each is a hole in the wall here, its glass a picture that is there only from afar (K.far); near the eye
   the glass, the bars and the rooms behind them stand there (src/unity/house.js). The house stands level: the heights are
   absolute. */
const WALL = hb('#a2a19d'), TRIM = hb('#93928d'), STONE = hb('#a09e98'), STEP = hb('#8f8b84'), ROOF = hb('#5d5e5f'), IRON = hb('#33373a'), STEEL = hb('#3e4246'), RED = hb('#866a63'), PALE = hb('#c9c7c0');
const FLAT = sh(WALL, 0.9);   // the same stone where it is drawn without the picture of its joints
const DIM = 8, FOOT = -0.7;   // the walls no floodlight reaches (LMWS); how deep their feet stand
const TILE = { lace: 'vnWinMid', bronze: 'vnShopWin', strip: 'vnStrip', tall: 'vnTall', port: 'vnPort' };
const tileOf = w => TILE[w.look] || (w.look === 'shop' ? w.w > 1.8 ? ['vnShopA', 'vnShopB', 'vnShopC'][Math.abs(Math.round(w.c)) % 3] : 'vnShopOne' : w.grid[0] < 3 ? 'vnWin' : w.grid[1] < 2 ? 'vnTrio' : w.grid[1] < 3 ? 'vnWinTop' : 'vnTri');
const LEAF = { bronze: 'vnDoor', street: 'vnSideDoor', glass: 'vnGlass' };

// the wall a window or a door is in, s = 0 in its middle: at(s, y, depth)
const wallOf = (x, z, nx, nz) => lmWF([x, z], [x - nz, z + nx]);
/* The walls of a ring from the ground, or from the roof of a lower part of the house beside it, up to top */
function shell(K, f, ring, hole, top, st, ops) {
  for (const [p, q, n] of edges(ring)) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), N = hole ? [-n[0], -n[1]] : n, back = (q[1] - p[1]) * N[0] - (q[0] - p[0]) * N[1] < 0, at = s => [p[0] + (q[0] - p[0]) * s / L, p[1] + (q[1] - p[1]) * s / L];
    const foot = s => { const [u, v] = at(s), a = u + N[0] * 0.05, b = v + N[1] * 0.05; return indoors(a, b) ? roofAt(a, b) : FOOT; }, m = Math.max(1, Math.round(L / 0.05)), cuts = [0];
    for (let i = 1; i < m; i++) if (foot(L * (i + 0.5) / m) !== foot(L * (i - 0.5) / m)) cuts.push(L * i / m);
    cuts.push(L); for (let i = 0; i + 1 < cuts.length; i++) { const y = foot((cuts[i] + cuts[i + 1]) / 2), a = at(cuts[i]), b = at(cuts[i + 1]); if (y > top - 0.01) continue; const [P, Q] = back ? [b, a] : [a, b]; lmWall(K, lmW(f, ...P), lmW(f, ...Q), y, top, lmOpsFor(f, ops, P, Q), st); }
  }
}
/* A ledge along the points of the outline (in its order: the street on the right-hand side): a canopy, a string course; it
   juts out d, from y0 to y1 */
function ledge(G, f, P, d, y0, y1, col) {
  const n = P.slice(1).map((q, i) => { const p = P[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]; });
  const Q = P.map((p, i) => { const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)], k = d / (1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; }), W = ([u, v], y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; };
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b, c, e] = [P[i], P[i + 1], Q[i + 1], Q[i]], x = n[i][0] * f[2] - n[i][1] * f[3], z = n[i][0] * f[3] + n[i][1] * f[2];
    polyA(G, [W(a, y1), W(b, y1), W(c, y1), W(e, y1)], sh(col, 1.06), 0, 1, 0); polyA(G, [W(a, y0), W(b, y0), W(c, y0), W(e, y0)], sh(col, 0.7), 0, -1, 0); polyA(G, [W(e, y0), W(c, y0), W(c, y1), W(e, y1)], col, x, 0, z);
  }
  for (const [a, b, s] of [[P[0], Q[0], -1], [P[P.length - 1], Q[P.length - 1], 1]]) { const m = n[s < 0 ? 0 : n.length - 1], t = [-m[1] * s, m[0] * s]; polyA(G, [W(a, y0), W(b, y0), W(b, y1), W(a, y1)], sh(col, 0.9), t[0] * f[2] - t[1] * f[3], 0, t[0] * f[3] + t[1] * f[2]); }
}
// a picture of the atlas t hung on the wall between two local points, the first at the viewer's left
function hang(B, f, pl, pr, y0, y1, t, lit) {
  const F = lmWF(lmW(f, pr[0], pr[1]), lmW(f, pl[0], pl[1]));   // runs right to left, so its normal points at the viewer
  B.q(F.at(0, y0, 0), F.at(F.L, y0, 0), F.at(F.L, y1, 0), F.at(0, y1, 0), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, lit);
}
const lmSign = (K, f, pl, pr, y0, y1, name, lit, B = K.txt, t = LMS[name]) => hang(B, f, pl, pr, y0, y1, t, lit);

function lmUnityHouse(K) {
  const was = STATE.GBC; STATE.GBC = levelled(0); try { house(K); } finally { STATE.GBC = was; }
  // the tiles in the openings of the plan are no glass to break: real panes stand there (src/unity/draw.js)
  unglaze([...wins.filter(w => w.room), ...doors.filter(d => d.out).map(d => { const at = d.out > 0 ? d.hi : d.lo, u = d.ax === 'u'; return { u: u ? at : d.c, v: u ? d.c : at, nu: u ? d.out : 0, nv: u ? 0 : d.out, w: d.w, y0: d.y0, y1: d.y1, grid: [1, 1] }; })].map(w => { const p = pane(w); return { ...p, x: p.x1, z: p.z1 }; }));
}
function house(K) {
  const f = LMF.vn, G = K.plain, GS = K.stone, ops = [], back = [], at = (u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; };
  const ash = { tex: 0, col: WALL }, dim = { tex: DIM, col: WALL };

  /* the windows and the doors of the plan */
  for (const w of wins) {
    const list = Math.abs(w.u - 3) < 0.01 && w.nu < 0 && w.v > 5 ? back : ops, sill = !w.round && w.look !== 'shop' && w.look !== 'bronze' ? TRIM : null;
    lmOp(list, w.u, w.v, w.w, w.y0, w.y1, tileOf(w), { d: DEEP, det: w.room ? K.far : K.det, lit: w.room ? 1 : lmLit(0.35), sill });
  }
  for (const d of doors) if (d.out || d.leaf === 'bronze') { const e = d.out > 0 ? d.hi : d.lo, [u, v] = d.ax === 'u' ? [e, d.c] : [d.c, e]; lmOp(u === 3 ? back : ops, u, v, d.w, d.y0, d.y1, d.w > 3 ? 'vnKonc' : LEAF[d.leaf] || 'vnSideDoor', { d: 0.3, det: K.far, lit: d.leaf !== 'street' }); }
  // the loggia, 3 m deep, between two pylons; the gateway to the courtyard
  lmOp(ops, 0, 14.7, 18.3, FL[0], 14.6, null, { d: 3.0, noFloor: true }); for (const v of [45.2, 30.4]) lmOp(ops, 64, v, 4, FOOT, 4.2, null, { d: 0 });
  // what has no room behind it: the vents over the columns, the cellar windows, the row of windows under the cornice of the stage tower
  for (const v of [2.8, 26.6]) lmOp(ops, 0, v, 0.6, 16.45, 17.05, 'vnVent', { d: 0.12 });
  for (const v of [33.2, 36.3, 39.4, 42.4]) lmOp(ops, 26.2, v, 0.95, 0.62, 1.05, 'vnBase', { d: 0.18 }); for (const u of [28.3, 31.3, 34.3, 37.3]) lmOp(ops, u, 44.5, 0.95, 0.62, 1.05, 'vnBase', { d: 0.18 });
  for (const u of [22.9, 25.7, 28.4]) lmOp(ops, u, -3, 1.1, 0.4, 0.85, 'vnBase', { d: 0.2 });
  for (const [a, b, c, d, n] of [[37.3, 2.3, 56, 2.3, 8], [56, 27.5, 37.3, 27.5, 8], [37.3, 27.5, 37.3, 2.3, 10], [56, 2.3, 56, 27.5, 10]]) lmRow(ops, a, b, c, d, n, 0.8, 22.0, 22.8, 'vnSmall', () => ({ d: 0.15, lit: lmLit(0.3) }));

  /* the parts of the house: [ring, its hole, the top of its walls, their look, the cornice, the roof] */
  const big = OUTER.slice(6, 17), parts = [
    [[[0, 0], [11.5, 0], [11.5, -3], [26.2, -3], [26.2, 31.2], [12.6, 31.2], [12.6, 29.4], [0, 29.4]], null, 17.3, ash, [[17.3, 17.55, 0.15, STONE], [17.55, 18.2, 0.75, STONE]], 18.2],
    [[[2.6, -3.6], [11.5, -3.6], [11.5, 0], [2.6, 0]], null, 15.75, ash, [[15.75, 15.95, 0.12, STONE], [15.95, 16.55, 0.6, STONE]], 16.55],
    [[[2.9, 29.4], [12.6, 29.4], [12.6, 32.5], [2.9, 32.5]], null, 15.75, ash, [[15.75, 15.95, 0.12, STONE], [15.95, 16.55, 0.6, STONE]], 16.55],
    [[[26.2, 2.3], [37.3, 2.3], [37.3, 27.5], [26.2, 27.5]], null, 15.4, dim, [[15.4, 16, 0.3, TRIM]], 16],
    [[[26.2, -3], [38, -3], [38, 2.3], [26.2, 2.3]], null, 12, dim, [[11.95, 12.1, 0.12, TRIM], [12.1, 12.6, 0.5, TRIM]], 12.6],
    [[[26.2, 27.5], [38, 27.5], [38, 31.2], [26.2, 31.2]], null, 12, dim, [[11.95, 12.1, 0.12, TRIM], [12.1, 12.6, 0.5, TRIM]], 12.6],
    [[[37.3, 2.3], [56, 2.3], [56, 27.5], [37.3, 27.5]], null, 23.3, dim, [[23.3, 24, 0.4, TRIM]], 24],
    [[...big, [39.5, 31.2], [38, 31.2], [38, 27.5], [56, 27.5], [56, 2.3], [38, 2.3], [38, -3], [30, -3]], COURT, 15.4, dim, [[15.3, 15.5, 0.14, TRIM], [15.5, 16.2, 0.62, TRIM]], 16.2],
    [[[26.2, 31.2], [39.5, 31.2], [39.5, 44.5], [26.2, 44.5]], null, 12, dim, [[11.75, 11.95, 0.14, TRIM], [11.95, 12.45, 0.55, TRIM]], null],
    [[[30.5, 33.5], [39.5, 33.5], [39.5, 42.5], [30.5, 42.5]], null, 15.2, dim, [], null]
  ];
  for (const [ring, hole, top, st, cornice, roof] of parts) {
    shell(K, f, ring, false, top, st, ops); if (hole) shell(K, f, hole, true, top, st, ops);
    lmBlock(K, f, { poly: ring, holes: hole ? [hole] : [], top, st, cornice, trim: st === ash ? GS : G, roof: roof == null ? null : ROOF, roofY: roof, wy0: () => 1e9 }, []);
  }
  // the terrace over the south-west wing: its floor, the parapet with an iron rail; the hipped roof of the top floor
  for (const [a, b, c, d] of [[26.2, 30.5, 31.2, 44.5], [30.5, 39.5, 31.2, 33.5], [30.5, 39.5, 42.5, 44.5]]) polyA(G, [at(a, c, FL[3]), at(b, c, FL[3]), at(b, d, FL[3]), at(a, d, FL[3])], hb('#77756f'), 0, 1, 0);
  for (const [a, b, c, d] of [[26.2, 26.45, 31.2, 44.5], [26.45, 39.5, 44.25, 44.5], [26.45, 39.5, 31.2, 31.45]]) lmBoxL(G, f, a, b, c, d, FL[3], 12.46, FLAT, false);
  for (const [p, q] of [[[26.32, 31.35], [26.32, 44.37]], [[26.32, 44.37], [39.4, 44.37]], [[26.32, 31.35], [39.4, 31.35]]]) rail(G, f, p, q, 12.45, 12.95);
  { const M = hb('#8f9497'), e = 15.2, a = at(30.1, 33.1, e), b = at(39.6, 33.1, e), c = at(39.6, 42.9, e), d = at(30.1, 42.9, e), top = at(35, 38, 16.9);
    polyA(G, [a, b, top], M, f[3], 1, -f[2]); polyA(G, [b, c, top], sh(M, 0.95), f[2], 1, f[3]); polyA(G, [c, d, top], M, -f[3], 1, f[2]); polyA(G, [d, a, top], sh(M, 0.9), -f[2], 1, -f[3]); polyA(G, [a, b, c, d], sh(WALL, 0.6), 0, -1, 0); }
  rail(G, f, [26.4, -2.8], [29.8, -2.8], 12.6, 13.4); rail(G, f, [26.4, 31], [38.6, 31], 12.6, 13.4);

  /* the loggia: its back wall, the stylobate, the entablature over the columns; granite steps before it */
  const bP = lmW(f, 3, 23.85), bQ = lmW(f, 3, 5.55), BF = lmWF(bP, bQ);
  lmWall(K, bP, bQ, FL[0], 14.6, lmOpsFor(f, back, [3, 23.85], [3, 5.55]), dim);   // left in shadow when the façade is floodlit
  lmBoxW(G, BF, 0, 18.3, 9.6, 9.72, -0.08, 0, TRIM); lmBoxW(G, BF, 0, 18.3, 11.3, 11.4, -0.06, 0, TRIM);
  for (let k = 0; k < FRONT.n; k++) lmBoxL(GS, f, FRONT.u0 + FRONT.run * k, 0.02, FRONT.v0, FRONT.v1, k ? FRONT.rise * k : -0.3, FRONT.rise * (k + 1), sh(STEP, 0.96 + (k % 2) * 0.05), false);
  lmBoxL(GS, f, 0, 3.0, 5.55, 23.85, 0, FL[0] + 0.001, STEP, false); lmBoxL(GS, f, -0.2, 0.5, 5.4, 24.0, 14.55, 14.98, STONE);
  for (let k = 0; k < 6; k++) column(GS, f, 1, 6.6 + k * 3.22);
  // the poster cases on the pylons and along the way to the concert hall, the names
  const poster = (F, w, y0, y1) => { const t = LMT.vnPoster; lmBoxW(G, F, -w / 2 - 0.08, w / 2 + 0.08, y0 - 0.08, y1 + 0.08, -0.12, 0, hb('#2b2d2f')); K.det.q(F.at(-w / 2, y0, -0.125), F.at(w / 2, y0, -0.125), F.at(w / 2, y1, -0.125), F.at(-w / 2, y1, -0.125), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, 1); };
  for (const v of [2.75, 26.65]) poster(wallOf(...lmW(f, 0, v), -f[2], -f[3]), 3.4, 1.35, 3.7);
  for (const u of [21.5, 24.3, 27.05]) poster(wallOf(...lmW(f, u, -3), f[3], -f[2]), u < 22 ? 1.1 : 2, 1.15, 2.7);
  lmSign(K, f, [-0.03, 9.7], [-0.03, 19.6], 15.98, 16.62, 'vnName', 0); hang(K.det, f, [13.1, 31.27], [15.3, 31.27], 3.85, 4.39, LMT.vnInfo, 1);

  /* the wing of the concert hall: steps of red granite, a white canopy round at its corner, the name under it */
  const cap = [[30, -3.02], [28.2, -3.02], [28.2, -7.7], ...[1, 2, 3, 4].map(i => { const a = i * Math.PI / 8; return [29.2 - Math.cos(a), -7.7 - Math.sin(a)]; }), [30, -8.7]], capW = (y, k = 0) => cap.map(([u, v]) => at(u + k, v, y));
  { const mid = lmW(f, 29.2, -6); for (let i = 0; i + 1 < cap.length; i++) { const a = at(...cap[i], 4.42), b = at(...cap[i + 1], 4.42); polyA(G, [a, b, [b[0], 4.78, b[2]], [a[0], 4.78, a[2]]], PALE, (a[0] + b[0]) / 2 - mid[0], 0, (a[2] + b[2]) / 2 - mid[1]); }
    polyA(G, capW(4.78), sh(PALE, 1.03), 0, 1, 0); polyA(G, capW(4.42), sh(PALE, 0.8), 0, -1, 0); }
  lmBoxL(G, f, 29.72, 30, -8.2, -4.2, 3.86, 4.42, hb('#3a3633')); lmSign(K, f, [29.69, -8.0], [29.69, -4.4], 3.95, 4.32, 'konc', 1);
  for (const { ring, y, d } of treads) lmBoxL(GS, f, Math.min(ring[0][0], ring[1][0]), Math.max(ring[0][0], ring[1][0]), Math.min(ring[0][1], ring[2][1]), Math.max(ring[0][1], ring[2][1]), -0.3, y, d.w > 3 || d.c < 0 && d.lo < 4 || Math.abs(d.c - 13.8) < 0.1 ? RED : STEP, false);
  // the round windows of the exhibition: the wall round the glass, a thick ring of stone
  for (const w of wins) if (w.round) porthole(K, wallOf(...lmW(f, w.u, w.v), w.nu * f[2] - w.nv * f[3], w.nu * f[3] + w.nv * f[2]), w);
  // the door of the museum at the corner, its oval sign; a board for a banner high on the blank end of the wall
  hang(K.txt, f, [47.6, -15.06], [45.2, -15.06], 3.6, 4.5, LMS.vnMoon, 1); { const F = wallOf(...lmW(f, 32.6, -15), f[3], -f[2]); lmBoxW(G, F, -1.9, 1.9, 6.1, 11.3, -0.1, 0, hb('#d9d7d0')); lmBoxW(G, F, -1.78, 1.78, 6.22, 11.18, -0.12, -0.1, hb('#eceae4')); }
  hang(K.det, f, [31.1, -15.03], [30.6, -15.03], 2, 2.9, LMT.vnPoster, 0);

  /* the string course over the ground floor, broken by the plain panels of the stairs; the pilasters between the windows over it */
  const course = P => { ledge(G, f, P, 0.1, 4.36, 4.5, TRIM); ledge(G, f, P, 0.22, 4.5, 4.66, TRIM); ledge(G, f, P, 0.12, 4.66, 4.8, TRIM); };
  course([OUTER[11], OUTER[12], OUTER[13], OUTER[14], OUTER[15], [74.3, 45.2]]); course([[66.6, 45.2], [47, 45.2]]); course([[39.5, 44.5], [26.2, 44.5], [26.2, 31.2]]); course([[48.5, -16.8], [86.7, -16.8], [86.7, -6]]);
  ledge(G, f, [[30, -3], [30, -15], [48.5, -15]], 0.05, 5.02, 5.12, TRIM);
  const pil = (F, w) => { lmBoxW(G, F, -w / 2, w / 2, 4.8, 15.3, -0.1, 0, FLAT, false); }, east = [f[2], f[3]], south = [-f[3], f[2]];
  for (let k = 0; k <= 13; k++) { const v = -2.7 + 3.423 * k; pil(wallOf(...lmW(f, 87.8, Math.min(41.4, Math.max(-2.3, v))), ...east), k % 13 ? 1.25 : 0.7); }
  for (const u of [66.55, 63.35, 60.05, 56.6, 53.15, 49.85, 46.7]) pil(wallOf(...lmW(f, u, 45.2), ...south), u > 66 || u < 47 ? 0.7 : 1.15);
  // the stairs of the wings rise in plain panels that stand out a little, with a frame round the strip of glass
  for (const [x, z, n, c] of [[86.7, -4.4, east, 1.6], [68.5, 45.2, south, 1.35], [41.6, 45.2, south, 1.5]]) { const F = wallOf(...lmW(f, x, z), ...n); for (const s of [-1, 1]) lmBoxW(G, F, s > 0 ? 0.72 : -c, s > 0 ? c : -0.72, 3.0, 15.3, -0.13, 0, FLAT); lmBoxW(G, F, -0.72, 0.72, 14.02, 15.3, -0.13, 0, FLAT); }
  // a raised frame round the windows of the wings and of the concert hall
  for (const w of wins) {
    if (w.ax === null ? w.look === 'shop' : !(w.look === 'tall' || w.look === 'steel' && w.y0 > 5 && (w.u > 39.6 && !(w.u > 57 && w.u < 75 && w.v < 31) || w.u === 30))) continue;
    const p = pane(w), F = lmWF([p.x1, p.z1], [p.x1 + p.tx, p.z1 + p.tz]), h = w.w / 2, c = sh(TRIM, 1.05);
    for (const s of [-1, 1]) lmBoxW(G, F, s < 0 ? -h - 0.11 : h, s < 0 ? -h : h + 0.11, w.y0 - 0.07, w.y1 + 0.11, -0.06, 0, c); lmBoxW(G, F, -h, h, w.y1, w.y1 + 0.11, -0.06, 0, c);
  }
  // the shop fronts: a sill of dark stone under the glass, the canopies over it, the signs
  for (const w of wins) if (w.look === 'shop') { const p = pane(w), F = lmWF([p.x1, p.z1], [p.x1 + p.tx, p.z1 + p.tz]), h = w.w / 2; lmBoxW(G, F, -h - 0.05, h + 0.05, FOOT, w.y0 - 0.06, -0.03, 0, hb('#5f5c58')); lmBoxW(G, F, -h - 0.08, h + 0.08, w.y0 - 0.06, w.y0, -0.08, DEEP, sh(TRIM, 0.8)); }
  ledge(G, f, [[49, -16.8], [86.2, -16.8]], 1.25, 4.04, 4.18, STEEL); ledge(G, f, [[87.8, -1.6], [87.8, 40.4]], 1.25, 4.04, 4.18, STEEL); ledge(G, f, [[87.8, 40.4], ...OUTER.slice(12, 16), [74.2, 45.2]], 0.9, 4.04, 4.2, STEEL);
  lmBoxL(G, f, 78.9, 83.7, -18.06, -17.98, 4.18, 4.72, hb('#2f3133')); lmSign(K, f, [83.6, -18.07], [79.0, -18.07], 4.2, 4.7, 'vnBank', 1); lmSign(K, f, [89.06, 2.9], [89.06, 1.96], 4.2, 4.7, 'vnInf', 1); lmSign(K, f, [89.06, 29.4], [89.06, 23.4], 4.2, 4.75, 'vnLib', 1); lmSign(K, f, [89.06, 13.4], [89.06, 12.0], 4.2, 4.85, 'vnVita', 1);
  // Saules iela: the portals in a lattice of steel and glass under a canopy, the walls of the gateway
  for (const [u, w, name] of [[71.9, 2.1, null], [44.8, 1.5, 'vnLib']]) {
    const F = wallOf(...lmW(f, u, 45.2), ...south), e = w / 2 + 0.12; for (const s of [-1, 1]) lattice(G, F, s < 0 ? -e - 1.05 : e, s < 0 ? -e : e + 1.05, 1.5, 4.12); lmBoxW(G, F, -e - 1.15, e + 1.15, 4.12, 4.3, -0.95, 0, STEEL);
    for (const s of [-1, 1]) lmBoxW(G, F, s * e - 0.1, s * e + 0.1, FOOT, 4.12, -0.1, 0, sh(STONE, 0.85)); lmBoxW(G, F, -e, e, 3.77, 4.12, -0.08, 0, sh(STONE, 0.85)); if (name) lmSign(K, f, [u - 1.9, 46.17], [u + 1.9, 46.17], 4.32, 4.82, name, 1);
  }
  const gate = doors.filter(d => d.gate); for (const [u, a, b] of [[62, 30.4, 45.2], [66, 45.2, 30.4]]) {
    const go = []; for (const d of gate) if (Math.abs((d.lo + d.hi) / 2 - u) < 1) lmOp(go, u, d.c, d.w, d.y0, d.y1, 'vnSideDoor', { d: 0.3, det: K.far }); lmWall(K, lmW(f, u, a), lmW(f, u, b), FOOT, 4.2, lmOpsFor(f, go, [u, a], [u, b]), dim);
  }
  polyA(G, [at(62, 30.4, 4.2), at(66, 30.4, 4.2), at(66, 45.2, 4.2), at(62, 45.2, 4.2)], sh(WALL, 0.8), 0, -1, 0);
  // a frame of stone round the doors from the street
  for (const d of doors) if (d.out && d.leaf === 'street' && ![71.9, 44.8].includes(d.c)) { const e = d.out > 0 ? d.hi : d.lo, n = d.ax === 'u' ? [d.out, 0] : [0, d.out], F = wallOf(...lmW(f, ...(d.ax === 'u' ? [e, d.c] : [d.c, e])), n[0] * f[2] - n[1] * f[3], n[0] * f[3] + n[1] * f[2]), h = d.w / 2; for (const s of [-1, 1]) lmBoxW(G, F, s < 0 ? -h - 0.24 : h, s < 0 ? -h : h + 0.24, FOOT, d.y1 + 0.24, -0.05, 0, STONE); lmBoxW(G, F, -h, h, d.y1, d.y1 + 0.24, -0.05, 0, STONE); }
  // little cartouches under the windows by the bank, the downpipes, the grilles before the cellar windows
  for (const v of [-14.2, -11, -7.9]) { const F = wallOf(...lmW(f, 86.7, v), ...east), [x, , z] = F.at(0, 0, 0.02); lmBoxW(G, F, -0.42, 0.42, 4.95, 5.3, -0.1, 0, sh(TRIM, 1.06)); lmLathe(G, x, z, 4.98, [[0, 0], [0.2, 0.04], [0.25, 0.15], [0.2, 0.26], [0, 0.3]], 8, sh(TRIM, 1.08)); }
  for (const [u, v] of [[39.62, 44.62], [26.1, 44.6], [86.82, -2.84], [48.38, -15.14], [29.88, -3.14]]) { const [x, z] = lmW(f, u, v); lmBar(G, [x, 0.3, z], [x, u < 40 && v > 0 ? 11.9 : u < 30 ? 12 : 15.4, z], 0.11, hb('#8b8d8c')); }
  for (const [u, v, n] of [...[33.2, 36.3, 39.4, 42.4].map(v => [26.2, v, [-1, 0]]), ...[28.3, 31.3, 34.3, 37.3].map(u => [u, 44.5, [0, 1]])]) { const F = wallOf(...lmW(f, u, v), n[0] * f[2] - n[1] * f[3], n[0] * f[3] + n[1] * f[2]); for (let i = 0; i < 6; i++) { const s = -0.4 + 0.16 * i; lmBar(G, F.at(s, 0.6, 0.03), F.at(s, 1.06, 0.03), 0.02, IRON); } }

  // the flag of Latvia on the stage tower, the boxes on the roofs
  { const [x, z] = lmW(f, 47, 4.0); lmBar(G, [x, 24, z], [x, 31.2, z], 0.09, hb('#d9d9d6')); lmLathe(G, x, z, 31.2, [[0, 0], [0.09, 0.05], [0.07, 0.15], [0, 0.2]], 8, hb('#c9a24a'));
    const CAR = hb('#9e3039'), WH = hb('#f3f1ec'), dir = [-f[3], f[2]], fl = (y0, y1, col) => {
      const A = [x, y0, z], B = [x + dir[0] * 2.1, y0 - 0.05, z + dir[1] * 2.1], Cc = [x + dir[0] * 2.1, y1 - 0.05, z + dir[1] * 2.1], D = [x, y1, z]; polyA(G, [A, B, Cc, D], col, f[2], 0, f[3]); polyA(G, [A, B, Cc, D], col, -f[2], 0, -f[3]); };
    fl(29.6, 30.02, CAR); fl(30.02, 30.23, WH); fl(30.23, 30.65, CAR); }
  for (const [a, b, c, d, y, h] of [[64, 68, -12, -8, 16.2, 1.1], [78, 81, 34, 38, 16.2, 0.9], [30, 33, 5, 9, 16, 1.2], [68, 70, 38, 41, 16.2, 1.6], [41, 42.5, 39, 41, 16.2, 1.4], [79, 80, -5.4, -3.8, 16.2, 1.2]]) lmBoxL(G, f, a, b, c, d, y, y + h, hb('#8d9091'));
}
// an iron rail between two local points, from the height y0 to y1
function rail(G, f, p, q, y0, y1) {
  const A = lmW(f, ...p), B = lmW(f, ...q), L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / 1.5)); for (const y of [y1, (y0 + y1) / 2]) lmBar(G, [A[0], y, A[1]], [B[0], y, B[1]], y === y1 ? 0.05 : 0.03, IRON);
  for (let i = 0; i <= n; i++) { const x = A[0] + (B[0] - A[0]) * i / n, z = A[1] + (B[1] - A[1]) * i / n; lmBar(G, [x, y0, z], [x, y1 + 0.02, z], 0.04, IRON); }
}
// a screen of steel with glass in it, against the wall
function lattice(G, F, s0, s1, y0, y1) {
  lmBoxW(G, F, s0, s1, y0, y1, -0.03, 0, hb('#4a545a')); const bar = (a, b, c, d) => lmBoxW(G, F, a, b, c, d, -0.09, 0, STEEL);
  for (let i = 0; i <= 2; i++) { const s = s0 + (s1 - s0) * i / 2; bar(s - 0.035, s + 0.035, y0, y1); } for (let i = 0; i <= 4; i++) { const y = y0 + (y1 - y0) * i / 4; bar(s0, s1, y - 0.03, y + 0.03); }
}
function porthole(K, F, w) {
  const W = K.walls[DIM], r = 0.47, h = w.w / 2, m = (w.y0 + w.y1) / 2, n = 24, N = [F.nx, 0, F.nz], P = (a, q, d) => F.at(Math.cos(a) * q, m + Math.sin(a) * q, d), uv = [0.1, 0.1, 0.2, 0.1, 0.2, 0.2, 0.1, 0.2];
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, c = (a + b) / 2, box = t => { const k = h / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))); return F.at(Math.cos(t) * k, m + Math.sin(t) * k, 0); }, co = Math.cos(c), si = Math.sin(c), T = [F.tx * co, si, F.tz * co];
    W.q(P(a, r, 0), P(b, r, 0), box(b), box(a), N, uv, WALL); W.q(P(a, r, 0), P(b, r, 0), P(b, r, DEEP), P(a, r, DEEP), [-T[0], -T[1], -T[2]], uv, sh(WALL, 0.8));
    const S = sh(STONE, 1.03), q0 = r - 0.01, q1 = r + 0.2, d = -0.09;
    polyA(K.plain, [P(a, q0, d), P(b, q0, d), P(b, q1, d), P(a, q1, d)], S, ...N); polyA(K.plain, [P(a, q1, d), P(b, q1, d), P(b, q1, 0), P(a, q1, 0)], sh(S, 0.92), ...T); polyA(K.plain, [P(a, q0, d), P(b, q0, d), P(b, q0, 0), P(a, q0, 0)], sh(S, 0.8), -T[0], -T[1], -T[2]);
  }
}
// a column of the portico with its Corinthian capital
function column(GS, f, u, v) {
  const [cx, cz] = lmW(f, u, v);
  lmBoxL(GS, f, u - 0.75, u + 0.75, v - 0.75, v + 0.75, 1.07, 1.35, STONE, false);
  lmLathe(GS, cx, cz, 1.35, [[0.75, 0], [0.78, 0.08], [0.74, 0.18], [0.66, 0.24], [0.68, 0.3], [0.62, 0.36]], 20, STONE);
  lmLathe(GS, cx, cz, 1.71, [[0.62, 0], [0.625, 1.5], [0.61, 5.0], [0.58, 8.5], [0.555, 11.34]], 20, STONE);
  lmLathe(GS, cx, cz, 13.05, [[0.555, 0], [0.6, 0.05], [0.6, 0.12], [0.56, 0.16], [0.6, 0.5], [0.7, 0.95], [0.84, 1.25], [0.86, 1.35]], 20, STONE);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) {   // acanthus leaves in two rows, tips curling out
    const a = (i + r * 0.5) / 8 * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), ta = -sa, tb = ca, y0 = 13.2 + r * 0.38, y1 = y0 + 0.62, r0 = 0.6, r1 = 0.82, w0 = 0.16, w1 = 0.2;
    const p = (rr, y, w) => [cx + ca * rr + ta * w, y, cz + sa * rr + tb * w];
    polyA(GS, [p(r0, y0, -w0), p(r0, y0, w0), p(r1, y1, w1), p(r1, y1, -w1)], sh(STONE, 1.03), ca, -0.3, sa);
    polyA(GS, [p(r1, y1, -w1), p(r1, y1, w1), p(r1 + 0.12, y1 - 0.14, w1 * 0.6), p(r1 + 0.12, y1 - 0.14, -w1 * 0.6)], sh(STONE, 0.95), ca, 0.6, sa);
  }
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2 + Math.atan2(f[3], f[2]), [x, z] = [cx + Math.cos(a) * 0.86, cz + Math.sin(a) * 0.86]; lmLathe(GS, x, z, 14.06, [[0, 0], [0.14, 0.02], [0.17, 0.17], [0.14, 0.32], [0, 0.34]], 8, sh(STONE, 1.02)); }
  lmBoxL(GS, f, u - 0.95, u + 0.95, v - 0.95, v + 0.95, 14.4, 14.6, STONE);
}

export { lmSign, lmUnityHouse };
