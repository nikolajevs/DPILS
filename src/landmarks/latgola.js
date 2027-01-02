import { lmSign } from './unity-house.js';
import { lmBar, lmBlock, lmBoxL, lmBoxW, lmLathe, lmOp, lmRow, lmWF, lmWall } from './helpers.js';
import { LMT } from './tiles.js';
import { LMF, LMWHITE, lmW } from './core.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { TERR, terrainH } from '../world/terrain.js';
import { addMirrorWall } from '../render/mirror.js';
import { ANNEX, FLOOR, FRAME, HEAD, LOW, LV, MALL, MOD, NW_ROOF, PIERS, PLANT, PLAZA, PODIUM, SHOP_DOORS, SHOP_HEAD, SHOP_SILL, SILL, TOP, TOWER as T, V0, WAVE_T, latgola, wave } from './latgola-plan.mjs';
import { standPost } from '../world/street-posts.js';

/* ---- Park Hotel Latgola (hotel "Latvija", 1975–85, reconstructed in the 2000s) and the Latgola shopping centre ----
   The outside of the hotel after its plan (latgola-plan.mjs): the outer walls with every window and door cut through them,
   heights over the floor of the ground floor (Y: absolute). Near the eye the glass is that of the plan and the rooms stand
   behind it (latgola-in.js); from farther than OPEN_R painted panes fill the openings (K.far). The facades follow the
   photographs of Mapillary: the cream panels between white frames, the blue-grey fields between the rooms, the framed
   window of two storeys, the glass volume with its fine horizontal lines, the wave, the ground floor behind slatted piers. */
const SAGE = hb('#8aa092'), CREAM = hb('#b7ba9b'), WHITE = hb('#e6e9e4'), FIELD = hb('#727e90'), ROOF = hb('#c3c8c8'), EDGE = hb('#d5d9d8'), CONC = hb('#bdb7a4'), CONC_D = hb('#a39d8b'), YELLOW = hb('#e0c579'), STEEL = hb('#a9afb1'), DARK = hb('#2b3134'), SLAT = hb('#6d4430'), SLAT_D = hb('#3c2a22'), OCHRE = hb('#d9b24c'), PAVE = hb('#aaa69c'), GREEN = hb('#90a39b'), LINE = hb('#2b4b4a');
const Y = y => y + FLOOR;
// as a share of the storeys, whether a window is lit from afar: the lamp of the room behind it (latgola-in.js) by the same number
const litOf = w => { let h = Math.imul(w.k * 73856093 ^ ((w.col ?? 9) + 1) * 19349663 ^ Math.round(w.nx * 7) * 83492791, 0x27d4eb2d); h ^= h >>> 15; return (h >>> 0) / 4294967296; };

function lmLatgola(K) {
  const was = STATE.GBC; STATE.GBC = TERR.on ? (x, y, z) => -terrainH(x, z) : null;   // the hotel stands level, all its heights are absolute
  try { hotel(K); } finally { STATE.GBC = was; }
  mall(K);
}

function hotel(K) {
  const f = LMF.lat, G = K.plain, P = latgola(), at = (u, v, y) => { const w = lmW(f, u, v); return [w[0], Y(y), w[1]]; }, U = [f[2], f[3]], V = [-f[3], f[2]];
  const bx = (u0, u1, v0, v1, y0, y1, c, bottom = true) => lmBoxL(G, f, u0, u1, v0, v1, Y(y0), Y(y1), c, bottom), bar = (a, b, w, c) => lmBar(G, at(...a), at(...b), w, c);
  const plaster = (col, tex = 1) => ({ tex, col });
  /* A face of the house: ax 'v' along v at u = at, 'u' along u at v = at, out: its side. Its frame F runs so that its
     normal points out; s(c): the place of the coordinate c along it */
  const face = (ax, pos, out, a, b) => {
    const d = ax === 'v' ? V : U, n = ax === 'v' ? U : V, up = out * (n[0] * d[1] - n[1] * d[0]) > 0, p = c => ax === 'v' ? lmW(f, pos, c) : lmW(f, c, pos);
    return { ax, pos, out, a, b, up, F: up ? lmWF(p(a), p(b)) : lmWF(p(b), p(a)), s: c => up ? c - a : b - c };
  };
  const span = (S, a, b) => { const p = S.s(a), q = S.s(b); return [Math.min(p, q), Math.max(p, q)]; };
  // the openings of the plan in a face
  const opsOf = S => P.plan.flatMap(w => w.out === S.out && w.ax === S.ax && Math.abs(w.at + w.out * w.t - S.pos) < 0.01 ? w.ops.filter(o => (o.win || o.out) && o.b > S.a && o.a < S.b).map(o => ({ ...o, k: w.k })) : []);
  const TILES = o => !o.win ? 'latDoor' : o.b - o.a > 1.62 || o.y1 - o.y0 > 2.7 ? 'latShop' : o.win.tint[0] < 100 ? 'latTeal' : o.win.panes === 2 ? 'latWin2' : o.win.sq ? 'latSq' : litOf(o.w) * 977 % 1 < 0.4 ? 'latWinC' : 'latWin';
  const deep = o => o.win ? 0.1 : 0.14;
  function outer(S, y0, y1, st, more = []) {
    const ops = opsOf(S).filter(o => o.y1 > y0 && o.y0 < y1);
    lmWall(K, [S.F.P[0], S.F.P[1]], [S.F.P[0] + S.F.tx * S.F.L, S.F.P[1] + S.F.tz * S.F.L], Y(y0), Y(y1), [...ops, ...more].map(o => { const [s0, s1] = span(S, o.a, o.b); return { s0: Math.max(0, s0), s1: Math.min(S.F.L, s1), y0: Y(o.y0), y1: Y(o.y1), d: deep(o), rcol: o.rcol || (o.win ? WHITE : undefined) }; }), st);
    for (const o of ops) {   // from afar: painted glass in the opening
      const t = LMT[TILES(o)], [s0, s1] = span(S, o.a, o.b), d = deep(o), F = S.F, lit = o.w?.col == null || litOf(o.w) > 0.55;
      K.far.q(F.at(s0, Y(o.y0), d), F.at(s1, Y(o.y0), d), F.at(s1, Y(o.y1), d), F.at(s0, Y(o.y1), d), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, lit ? 1 : 0);
    }
    return ops;
  }
  // a flat patch on a face, d in front of it; a picture of the atlas on it, repeated in cells of cw × ch metres
  const patch = (S, a, b, y0, y1, d, c) => { const [s0, s1] = span(S, a, b), F = S.F; polyA(G, [F.at(s0, Y(y0), -d), F.at(s1, Y(y0), -d), F.at(s1, Y(y1), -d), F.at(s0, Y(y1), -d)], c, F.nx, 0, F.nz); };
  const tiles = (S, a, b, y0, y1, d, name, cw, ch, lit = 0) => {   // (the green glass darker than its picture: it hangs before a dark wall)
    const c = name === 'latVeil' || name === 'latTealB' ? GREEN : LMWHITE;
    const t = LMT[name], F = S.F, [s0, s1] = span(S, a, b), nx = Math.max(1, Math.round((s1 - s0) / cw)), ny = Math.max(1, Math.round((y1 - y0) / ch));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const p = s0 + (s1 - s0) * i / nx, q = s0 + (s1 - s0) * (i + 1) / nx, lo = Y(y0 + (y1 - y0) * j / ny), hi = Y(y0 + (y1 - y0) * (j + 1) / ny); K.det.q(F.at(p, lo, -d), F.at(q, lo, -d), F.at(q, hi, -d), F.at(p, hi, -d), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], c, lit && (i * 7 + j * 5) % 3 === lit - 1 ? 1 : 0); }
  };
  const box = (S, a, b, y0, y1, d0, d1, c, bottom = true) => { const [s0, s1] = span(S, a, b); lmBoxW(G, S.F, s0, s1, Y(y0), Y(y1), -d1, -d0, c, bottom); };   // from d0 to d1 before the face

  // ---- the tower towards the square: the block of the stairs, the panels, the glass volume
  const nw = face('v', T.u0, -1, T.v0, V0), front = face('v', T.u0, -1, V0, T.mid), glass = face('v', T.u0, -1, T.mid, T.v1);
  outer(face('v', T.u0, -1, T.v0, -0.1), -2.2, PODIUM - 0.6, plaster(SAGE)); outer(nw, PODIUM - 0.6, NW_ROOF - 0.3, plaster(SAGE)); outer(front, PODIUM - 0.2, LV[TOP] - 0.25, plaster(CREAM)); outer(glass, 3.8, wave(T.mid) + 0.1, plaster(LINE));
  { const A = front.F.at(0, 0, 0), B = front.F.at(front.F.L, 0, 0); addMirrorWall(A[0], A[2], B[0], B[2], Y(PODIUM), Y(LV[TOP]), front.F.nx, front.F.nz); }
  for (let k = 1; k <= 11; k++) {   // panes held off the wall round the square windows of the stairs block
    const y = LV[k]; if (k < TOP) { const t = LMT.latVeil, F = nw.F, [s0, s1] = span(nw, -0.6, 1.55); for (const [p, q, lo, hi] of [[s0, s0 + 0.42, y + 0.5, y + 2.55], [s1 - 0.42, s1, y + 0.5, y + 2.55], [s0 + 0.42, s1 - 0.42, y + 0.5, y + 0.86], [s0 + 0.42, s1 - 0.42, y + 2.2, y + 2.55]]) K.det.q(F.at(p, Y(lo), -0.22), F.at(q, Y(lo), -0.22), F.at(q, Y(hi), -0.22), F.at(p, Y(hi), -0.22), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], GREEN, 0);
      for (const v of [-0.45, 1.4]) for (const h of [0.62, 2.43]) box(nw, v - 0.02, v + 0.02, y + h - 0.02, y + h + 0.02, 0, 0.24, STEEL); }
  }
  const framed = (k, g) => (k === FRAME[2] || k === FRAME[3]) && (g === 3 || g === 4);
  for (let k = 1; k < TOP; k++) {
    const y = LV[k], [lo, hi] = k === 1 ? LOW : [SILL, HEAD], y1 = LV[k + 1];
    for (let g = 0; g <= 6; g++) {   // the blue-grey field between the windows of two rooms; dark louvres in the uppermost row
      const a = Math.max(V0, V0 + g * MOD - 0.75), b = Math.min(T.mid, V0 + g * MOD + 0.75); if (framed(k, g) && framed(k, g - 1)) continue;
      patch(front, a, b, y + lo, y + hi, 0.015, k === TOP - 1 ? hb('#5b6166') : FIELD); if (k === TOP - 1) for (let h = lo + 0.08; h < hi - 0.05; h += 0.12) box(front, a + 0.06, b - 0.06, y + h, y + h + 0.05, 0.015, 0.05, hb('#747b80'), false);
    }
    const runs = framed(k, 3) ? [[V0, FRAME[0]], [FRAME[1], T.mid]] : k === 1 ? [[V0, 20.41], [21.79, T.mid]] : [[V0, T.mid]];   // (the door onto the roof of the podium)
    for (const [a, b] of runs) {
      box(front, a, b, y + lo - 0.07, y + lo + 0.02, 0, 0.05, WHITE); box(front, a, b, y + hi - 0.02, y + hi + 0.07, 0, 0.05, WHITE);
      for (let v = V0 + 0.75; v < b; v += 1.5) { if (v < a - 0.1) continue; box(front, v - 0.06, v + 0.06, y + lo, y + hi, 0, 0.04, WHITE, false); }
      for (let v = V0 + 0.75; v < b; v += 1.5) { if (v < a - 0.1) continue; patch(front, v - 0.018, v + 0.018, y + hi + 0.07, y1 + (k + 1 === TOP ? -0.25 : SILL - 0.07), 0.008, WHITE); }
    }
  }
  box(front, V0 - 0.09, V0 + 0.03, PODIUM, LV[TOP] - 0.25, 0, 0.07, WHITE, false); box(front, T.mid - 0.05, T.mid + 0.07, PODIUM, LV[TOP] - 0.25, 0, 0.09, WHITE, false);
  {   // the framed window of the storeys 8 and 9: a band of green glass before the wall
    const [v0, v1, k0, k1] = FRAME, y0 = LV[k0] - 0.15, y1 = LV[k1 + 1] + 0.1, i0 = LV[k0] + 0.5, i1 = LV[k1] + 2.1, d = 0.16;
    tiles(front, v0 - 0.1, v1 + 0.1, y0, i0, d, 'latVeil', 1.2, 1.2); tiles(front, v0 - 0.1, v1 + 0.1, i1, y1, d, 'latVeil', 1.2, 1.2); tiles(front, v0 - 0.1, v0 + 1.2, i0, i1, d, 'latVeil', 1.2, 1.2); tiles(front, v1 - 1.2, v1 + 0.1, i0, i1, d, 'latVeil', 1.2, 1.2);
    for (const [a, b, lo, hi] of [[v0 - 0.12, v1 + 0.12, y0 - 0.04, y0], [v0 - 0.12, v1 + 0.12, y1, y1 + 0.04], [v0 - 0.14, v0 - 0.1, y0, y1], [v1 + 0.1, v1 + 0.14, y0, y1], [v0 + 1.2, v1 - 1.2, i0 - 0.05, i0], [v0 + 1.2, v1 - 1.2, i1, i1 + 0.05], [v0 + 1.16, v0 + 1.2, i0, i1], [v1 - 1.2, v1 - 1.16, i0, i1]]) box(front, a, b, lo, hi, 0, d + 0.02, LINE);
    for (let y = i0 + 0.55; y < i1 - 0.2; y += 0.55) box(front, v0 + 1.2, v1 - 1.2, y - 0.02, y + 0.02, 0.02, 0.08, LINE);
  }
  for (let k = 1; k <= TOP; k++) tiles(glass, T.mid + 0.12, T.v1 - 0.12, LV[k] + 2.5, k === TOP ? wave(T.mid) : LV[k + 1] + 0.12, 0.01, 'latTealB', 1.18, k === TOP ? 0.8 : 0.5);
  tiles(glass, T.mid + 0.12, T.v1 - 0.12, 3.9, LV[1] + 0.12, 0.01, 'latTealB', 1.18, 0.4);
  for (let y = LV[1] + 0.1; y < wave(T.mid); y += 0.475) box(glass, T.mid, T.v1, y - 0.02, y + 0.025, 0.02, 0.1, LINE);
  for (const v of [T.mid + 0.03, T.v1 - 0.06]) box(glass, v - 0.06, v + 0.06, 3.9, wave(T.mid), 0, 0.11, v < 45 ? WHITE : LINE, false);

  // ---- the ends, the wall over the yard
  const north = face('u', T.v0, -1, T.u0, T.u1), south = face('u', T.v1, 1, T.u0, T.u1), rear = face('v', T.u1, 1, T.v0, 5.05), yard = face('v', T.u1, 1, 5.05, T.v1), step = face('u', 5.1, 1, T.u0, T.u1);
  outer(north, -2.2, NW_ROOF - 0.3, plaster(SAGE)); outer(south, 3, wave(T.v1) - 0.1, plaster(SAGE)); outer(rear, -2.2, NW_ROOF - 0.3, plaster(SAGE)); outer(yard, -2.2, LV[TOP], plaster(CREAM)); outer(step, wave(5) - 0.6, NW_ROOF - 0.3, plaster(SAGE));
  for (let k = 0; k <= TOP; k++) {   // the strips of the stairs: a dark one with veils of glass, one of windows and ochre fields
    const half = (LV[k] + LV[k + 1]) / 2; for (const u of [11.62, 13.18]) box(north, u - 0.05, u + 0.05, half + 0.45, half + 2.4, 0, 0.12, STEEL, false); box(north, 11.6, 13.2, half + 2.24, half + 2.3, 0, 0.3, STEEL);
    if (k >= 4) { patch(south, 11.75, 13.25, half + 2.1, Math.min((LV[k + 1] + (LV[k + 2] ?? 35)) / 2 + 0.6, wave(T.v1) - 0.5), 0.012, OCHRE); patch(south, 11.75, 11.9, half + 0.5, half + 2.2, 0.012, OCHRE); patch(south, 13.1, 13.25, half + 0.5, half + 2.2, 0.012, OCHRE); for (const h of [0.6, 2.1]) box(south, 11.75, 13.25, half + h - 0.04, half + h + 0.04, 0, 0.05, WHITE); }
  }
  for (let k = 5; k < TOP; k++) for (const h of [SILL - 0.05, HEAD + 0.05]) box(yard, 5.05, T.v1, LV[k] + h - 0.03, LV[k] + h + 0.03, 0, 0.05, WHITE);
  // the doors by the stairs: the leaf, the canopy over it
  box(north, 6.2, 7.8, 2.45, 2.55, 0, 1.2, STEEL); bx(5.5, 7.6, -4.8, T.v0, -2.2, 0, CONC_D, false);

  // ---- the glazed hall: its front behind the balcony, the back, the balcony with its rails
  const under = v => wave(v) - WAVE_T;
  for (const w of P.plan) if (w.k === TOP && w.ax === 'v' && w.a >= 5 && w.b <= T.v1 - 0.2 && w.out && Math.abs(w.at - 5.25) > 0.1) { const S = face('v', w.at + w.out * w.t, w.out, w.a, w.b); outer(S, LV[TOP] - 0.02, w.y1, plaster(DARK)); for (const v of [w.a, w.b]) box(S, v - 0.05, v + 0.05, LV[TOP], under(v), 0, 0.06, STEEL, false); }
  outer(face('u', T.mid - 0.08, -1, T.u0, 6.6), LV[TOP] - 0.02, under(T.mid) + 0.05, plaster(LINE));
  { const S = face('v', 4.05, -1, V0 + 0.3, T.mid); bx(4.05, 6.62, 5.05, T.mid, LV[TOP] - 0.25, LV[TOP], hb('#c3bfb4')); box(S, V0 + 0.2, T.mid, LV[TOP] - 0.3, LV[TOP] + 0.05, 0, 0.05, EDGE); }
  for (const { q, y, glass: g } of P.bars) if (g) {
    const [u, v, u2, v2] = q, L = Math.hypot(u2 - u, v2 - v), n = Math.max(1, Math.round(L / 1.5));
    for (let i = 0; i <= n; i++) bar([u + (u2 - u) * i / n, v + (v2 - v) * i / n, y], [u + (u2 - u) * i / n, v + (v2 - v) * i / n, y + 1.05], 0.045, STEEL);
    for (const h of [0.2, 0.38, 0.56, 0.74, 1.05]) bar([u, v, y + h], [u2, v2, y + h], h > 1 ? 0.07 : 0.035, STEEL);
  }

  // ---- the roofs: the wave from the glass volume to the stairs block, the flat one over that, the box of the lifts
  {
    const u0 = 3.75, u1 = 20.4, vs = []; for (let v = 5.1; v < 49.7; v += 1) vs.push(v); vs.push(49.75);
    for (let i = 0; i + 1 < vs.length; i++) {
      const a = vs[i], b = vs[i + 1], ya = wave(a), yb = wave(b), s = (yb - ya) / (b - a), q = 1 / Math.hypot(1, s), n = [-V[0] * s * q, q, -V[1] * s * q];
      polyA(G, [at(u0, a, ya), at(u1, a, ya), at(u1, b, yb), at(u0, b, yb)], ROOF, ...n);
      polyA(G, [at(u0, a, ya - 0.3), at(u1, a, ya - 0.3), at(u1, b, yb - 0.3), at(u0, b, yb - 0.3)], sh(EDGE, 0.94), -n[0], -n[1], -n[2]);
      polyA(G, [at(u0, a, ya - 0.3), at(u0, b, yb - 0.3), at(u0, b, yb + 0.06), at(u0, a, ya + 0.06)], EDGE, -U[0], 0, -U[1]); polyA(G, [at(u1, a, ya - 0.3), at(u1, b, yb - 0.3), at(u1, b, yb + 0.06), at(u1, a, ya + 0.06)], EDGE, U[0], 0, U[1]);
    }
    const y = wave(49.75); polyA(G, [at(u0, 49.75, y - 0.3), at(u1, 49.75, y - 0.3), at(u1, 49.75, y + 0.06), at(u0, 49.75, y + 0.06)], EDGE, V[0], 0, V[1]);
    for (let v = 6; v < 41; v += 2.09) { const t = LMT.latLight, h = wave(v) - 0.31; K.det.q(at(4.4, v - 0.15, h), at(4.7, v - 0.15, h), at(4.7, v + 0.15, h), at(4.4, v + 0.15, h), [0, -1, 0], [t.u0, t.v0, t.u1, t.v0, t.u1, t.v1, t.u0, t.v1], LMWHITE, 1); }
    bx(u0, u1, -4.3, 5.35, NW_ROOF - 0.4, NW_ROOF, EDGE);
    bx(T.u0, 11.4, 41, T.v1, 33, PLANT - 0.3, hb('#c9cdc9')); bx(4.25, 12, 40.4, 49.6, PLANT - 0.35, PLANT, EDGE); for (const v of [41.6, 47.6]) bx(T.u0 - 0.05, T.u0, v, v + 1.1, 34.4, 35.5, hb('#7d858a'));
    bx(T.u0 - 0.06, T.u0, 43.05, 47.25, 34.1, 35.9, hb('#2a2c2e')); lmSign(K, f, [T.u0 - 0.08, 43.15], [T.u0 - 0.08, 47.15], Y(34.2), Y(35.8), null, 0, K.clk, { u0: 0, u1: 1, v0: 0, v1: 1 });   // the clock of the city
    for (const v of [42.5, 47.5]) { bar([10, v, PLANT], [10, v, PLANT + 3.4], 0.07, STEEL); bar([9.4, v, PLANT + 2.6], [10.6, v, PLANT + 2.6], 0.04, STEEL); }
    bar([18.8, 46, wave(46)], [18.8, 46, wave(46) + 2.6], 0.16, hb('#d8dad8')); bar([18.8, 43.5, wave(43.5)], [18.8, 43.5, wave(43.5) + 2.6], 0.16, hb('#d8dad8'));
  }
  // the letters over the stairs block, on a frame of steel
  { const S = [[3.9, -3.7], [3.9, 4.7]], y0 = Y(NW_ROOF); for (const h of [0.3, 1.9]) bar([4, -3.7, NW_ROOF + h], [4, 4.7, NW_ROOF + h], 0.06, STEEL); for (let v = -3.5; v < 4.8; v += 2) { bar([4, v, NW_ROOF], [4, v, NW_ROOF + 2], 0.05, STEEL); bar([4, v, NW_ROOF + 1.8], [5.2, v, NW_ROOF], 0.04, STEEL); } lmSign(K, f, ...S, y0 + 0.1, y0 + 2.45, 'hotel', 1); lmSign(K, f, [T.u1 - 7.5, -4.32], [T.u1 - 15.9, -4.32], y0 + 0.1, y0 + 2.45, 'hotel', 1); }

  podium(K, { f, G, at, bx, bar, face, outer, box, patch, tiles, span, plaster, P, U, V });
}

/* The ground floor: the shop windows between piers of brown slats under a concrete edge, the terrace with its rail and
   steps before them, the yellow walls of PLAZA and its porch, the front of the shopping centre with its corner of glass */
function podium(K, { f, G, at, bx, bar, face, outer, box, patch, tiles, plaster, P, U, V }) {
  const S = face('v', 0, -1, -0.1, 51.4), N = face('u', -0.1, -1, 0, T.u0), PZ = face('v', -0.05, -1, 51.4, 59.6);
  outer(S, -0.05, 3.9, plaster(DARK)); outer(N, -2.2, PODIUM, plaster(SAGE)); outer(PZ, -0.4, PLAZA, plaster(YELLOW));
  for (const [i, [a, b]] of PIERS.entries()) {   // the piers; the outermost of yellow render
    if (!i || i === PIERS.length - 1) { box(S, a, b, -0.1, 3.7, 0, 0.09, i ? CONC : YELLOW, false); continue; }
    box(S, a, b, 0, 3.7, 0, 0.05, SLAT_D, false); for (let y = 0.1; y < 3.62; y += 0.165) box(S, a + 0.02, b - 0.02, y, y + 0.11, 0.05, 0.1, SLAT, false);
  }
  for (let i = 0; i + 1 < PIERS.length; i++) {   // the frames of the shop windows, the glass over the transom
    const a = PIERS[i][1], b = PIERS[i + 1][0]; tiles(S, a, b, SHOP_HEAD + 0.06, 3.7, 0.01, 'latCorner', 1.7, 0.5); for (const y of [SHOP_SILL, SHOP_HEAD, 2.46]) box(S, a, b, y - 0.03, y + 0.03, 0, 0.05, DARK);
  }
  for (const [a, b] of SHOP_DOORS) for (const v of [a - 0.04, b + 0.04]) box(S, v - 0.04, v + 0.04, 0, SHOP_HEAD, 0, 0.06, STEEL, false);
  // the edge of the roof over the shop windows, its gutter, the ladder at the corner
  bx(-0.85, 0, -0.7, 51.4, 3.62, 3.72, sh(CONC, 0.92)); box(face('v', -0.85, -1, -0.7, 51.4), -0.7, 51.4, 3.62, PODIUM + 0.02, -0.18, 0, CONC); box(face('v', -0.85, -1, -0.7, 51.4), -0.75, 51.4, PODIUM + 0.02, PODIUM + 0.1, -0.25, 0.06, ROOF);
  bx(-0.67, T.u0, -0.7, -0.52, 3.62, PODIUM + 0.02, CONC); bx(-0.67, T.u0, -0.75, -0.5, PODIUM + 0.02, PODIUM + 0.1, ROOF); bx(-0.67, T.u0, -0.52, 51.4, PODIUM - 0.1, PODIUM, hb('#8d8f8c'), false);
  for (const u of [3.2, 3.65]) bar([u, -0.85, -0.6], [u, -0.85, PODIUM + 1], 0.045, DARK); for (let y = 0.2; y < PODIUM + 0.9; y += 0.32) bar([3.2, -0.85, y], [3.65, -0.85, y], 0.03, DARK);
  { const E = face('v', -0.85, -1, 0, 51.4); lmSign(K, f, [-0.95, 38.4], [-0.95, 45.4], Y(PODIUM + 0.12), Y(PODIUM + 2.05), 'devona', 1); for (const v of [38.8, 42, 45]) bar([-0.88, v, PODIUM], [-0.88, v, PODIUM + 1.6], 0.05, STEEL); lmSign(K, f, [-0.87, 23], [-0.87, 28.4], Y(3.72), Y(4.3), 'latEntry', 1); void E; }
  // the terrace: its slab, the wall down to the pavement, the rail of steel tubes
  bx(-3.4, 0, -0.1, 60, -0.12, 0, PAVE, false); { const E = face('v', -3.4, -1, -0.1, 60); box(E, -0.1, 60, -2, -0.02, -0.25, 0, CONC, false); } bx(-3.4, -1.8, -0.12, 0.1, -2, -0.02, CONC, false);
  bx(-0.4, 5.3, 59.9, 69, -0.12, 0, PAVE, false); box(face('v', -0.4, -1, 60, 69), 60, 69, -1.6, -0.02, -0.2, 0, CONC, false); bx(-0.4, T.u1, 68.95, 69.1, -1.6, -0.02, CONC, false);
  for (const e of P.entries) {   // steps
    const [u0, u1, v0, v1] = e.q, n = Math.max(2, Math.round((e.y1 - e.y0) / 0.165)), along = e.d[0] ? u1 - u0 : v1 - v0, up = (e.d[0] || e.d[1]) > 0;
    for (let i = 0; i < n; i++) { const a = along * i / n, b = along, y = e.y0 + (e.y1 - e.y0) * (i + 1) / n, c = i % 2 ? CONC : sh(CONC, 1.05); if (e.d[0]) up ? bx(u0 + a, u0 + b, v0, v1, e.y0 - 0.6, y, c, false) : bx(u1 - b, u1 - a, v0, v1, e.y0 - 0.6, y, c, false); else up ? bx(u0, u1, v0 + a, v0 + b, e.y0 - 0.6, y, c, false) : bx(u0, u1, v1 - b, v1 - a, e.y0 - 0.6, y, c, false); }
  }
  bx(-1.95, -1.75, -2.5, -0.1, -2, 0.12, CONC, false);
  for (const { q, yard, ramp } of P.bars) if (yard) {
    const [u, v, u2, v2] = q, L = Math.hypot(u2 - u, v2 - v), n = Math.max(1, Math.round(L / 1.6)), low = t => ramp ? Math.min(0, -1.34 * Math.max(0, (u + (u2 - u) * t - ramp[0]) / (ramp[1] - ramp[0]))) : 0;
    for (let i = 0; i <= n; i++) { const t = i / n, a = u + (u2 - u) * t, b = v + (v2 - v) * t; bar([a, b, low(t) - 0.05], [a, b, low(t) + 1], 0.05, STEEL); }
    for (const h of [0.35, 0.65, 1]) if (ramp) { const m = (ramp[0] - u) / (u2 - u), a = u + (u2 - u) * m; bar([u, v, h], [a, v, h], 0.045, STEEL); bar([a, v, h], [u2, v2, h - 1.34], 0.045, STEEL); } else bar([u, v, h], [u2, v2, h], h === 1 ? 0.06 : 0.04, STEEL);
  }
  // ---- PLAZA: the sign, the canopy of glass on brackets, the yellow porch beside it
  box(PZ, 51.35, 59.65, PLAZA, PLAZA + 0.12, -0.3, 0.1, ROOF); lmSign(K, f, [-0.12, 52.6], [-0.12, 56.7], Y(3.35), Y(5.13), 'plaza', 1);
  { const y = 2.95; tiles(PZ, 51.9, 59, y - 0.1, y, 2.0, 'latVeil', 1.2, 0.1); bx(-2.1, -0.05, 51.9, 59, y, y + 0.04, hb('#9db8b2')); for (const v of [52, 54.3, 56.7, 58.9]) { bar([-0.05, v, y - 0.05], [-2.1, v, y - 0.05], 0.07, STEEL); bar([-0.05, v, y + 0.75], [-1.7, v, y + 0.02], 0.05, STEEL); } bar([-2.1, 51.9, y - 0.02], [-2.1, 59, y - 0.02], 0.09, STEEL); }
  { const A = face('v', -0.4, -1, 59.6, 63.8), B = face('u', 63.8, 1, -0.4, 5.25), C = face('u', 59.6, -1, -0.4, -0.05); outer(A, -0.3, ANNEX, plaster(YELLOW)); outer(B, -0.3, ANNEX, plaster(YELLOW)); outer(C, -0.3, ANNEX, plaster(YELLOW)); bx(-0.5, 5.25, 59.6, 63.9, ANNEX - 0.05, ANNEX + 0.08, ROOF); patch(A, 61.2, 62.2, 0, 2.15, 0.02, DARK); patch(B, 1.1, 2.1, 0, 2.15, 0.02, hb('#5a5f60')); bx(-0.05, 5.25, 51.4, 59.6, PLAZA - 0.1, PLAZA, hb('#8d8f8c'), false); }
  // ---- the front of the shopping centre, over it all: brown louvres, the leaves and the name, the corner of glass
  const M = face('v', 5.25, -1, T.v1, 69), E = face('u', 69, 1, 5.25, T.u1), B = face('v', T.u1, 1, T.v1, 69), Nn = face('u', T.v1, -1, T.u1, T.u1 + 0.01); void Nn;
  outer(M, -0.4, MALL, plaster(YELLOW)); outer(E, -1.2, MALL, plaster(YELLOW)); outer(B, MALL - 1, MALL + 0.02, plaster(YELLOW));
  box(M, T.v1, 53, PLAZA - 1, MALL, 0, 0.06, SLAT_D, false); for (let y = PLAZA - 0.6; y < MALL - 0.1; y += 0.24) box(M, T.v1 + 0.1, 53, y, y + 0.15, 0.06, 0.13, SLAT, false);
  box(M, 53, 53.9, PLAZA - 1, MALL, 0, 0.05, CONC, false); box(M, 53.9, 63.7, MALL - 0.8, MALL, 0, 0.05, CONC);
  lmSign(K, f, [5.1, 54.6], [5.1, 61.8], Y(6.1), Y(10.7), 'latgola', 1);
  tiles(M, 64, 69, 3.3, MALL - 0.3, 0.02, 'latCorner', 1.6, 1.9, 1); tiles(E, 5.25, 15.6, 3.3, MALL - 0.3, 0.02, 'latCorner', 1.6, 1.9, 1); for (const [A, a, b] of [[M, 64, 69], [E, 5.25, 15.6]]) { box(A, a, b, 3.2, 3.36, 0, 0.1, STEEL); for (let y = 5.2; y < MALL - 0.5; y += 2.05) box(A, a, b, y - 0.03, y + 0.03, 0, 0.07, STEEL); }
  box(M, 63.7, 64, 0, MALL, 0, 0.12, CONC, false); box(E, 15.6, 15.9, 0, MALL, 0, 0.12, CONC, false); tiles(E, 16.4, 19, 4.3, 10.6, 0.1, 'mallSigns', 2.6, 6.3, 1);
  for (const [A, a, b] of [[M, T.v1, 69.3], [E, 4.95, T.u1]]) { box(A, a, b, MALL - 0.1, MALL + 0.75, -0.3, 0.3, CONC); }
  bx(5.25, T.u1, T.v1, 69, MALL - 0.05, MALL, hb('#7b7d7c'), false); bx(8, 11, 52, 56, MALL, MALL + 1.3, hb('#9da1a3'), false); bx(13, 15.4, 58, 61.4, MALL, MALL + 1, hb('#9da1a3'), false);
  // the summer café under a yellow awning
  { const y0 = 2.35, y1 = 3.2, um = 2.5; for (const [a, b] of [[64.1, 66.5], [66.5, 68.9]]) { const m = (a + b) / 2, C = hb('#f2cf2e'); for (const [p, q] of [[[0, a], [5, a]], [[5, a], [5, b]], [[5, b], [0, b]], [[0, b], [0, a]]]) { const n = [(p[1] === q[1] ? 0 : p[0] ? 1 : -1), (p[0] === q[0] ? 0 : p[1] === a ? -1 : 1)], d = [U[0] * n[0] + V[0] * n[1], U[1] * n[0] + V[1] * n[1]]; polyA(G, [at(p[0], p[1], y0), at(q[0], q[1], y0), at(um, m, y1)], C, d[0], 1.6, d[1]); polyA(G, [at(p[0], p[1], y0), at(q[0], q[1], y0), at(um, m, y1)], sh(C, 0.8), -d[0], -1.6, -d[1]); polyA(G, [at(p[0], p[1], y0 - 0.22), at(q[0], q[1], y0 - 0.22), at(q[0], q[1], y0), at(p[0], p[1], y0)], sh(C, 0.95), d[0], 0, d[1]); polyA(G, [at(p[0], p[1], y0 - 0.22), at(q[0], q[1], y0 - 0.22), at(q[0], q[1], y0), at(p[0], p[1], y0)], sh(C, 0.75), -d[0], 0, -d[1]); } }
    for (const u of [0.05, 4.95]) for (const v of [64.1, 66.5, 68.85]) bar([u, v, 0], [u, v, y0], 0.06, hb('#e9e9e4'));
    for (const [u, v] of [[1.3, 65], [3.4, 65], [1.3, 67.8], [3.4, 67.8]]) { const [x, z] = lmW(f, u, v); lmLathe(G, x, z, Y(0), [[0.24, 0], [0.24, 0.03], [0.03, 0.05], [0.03, 0.7], [0.4, 0.71], [0.4, 0.74], [0, 0.74]], 12, hb('#d8d6cf')); for (const d of [-0.62, 0.62]) { bx(u + d - 0.2, u + d + 0.2, v - 0.2, v + 0.2, 0.4, 0.45, SLAT); bx(u + d * 1.3 - 0.02, u + d * 1.3 + 0.02, v - 0.2, v + 0.2, 0.45, 0.85, SLAT); } } }
  // ---- the flags before the hotel: the Union, Latvia, Lithuania, Estonia, the city
  const FLAGS = [['#1f3f94'], ['#8c2130', '#f2f0ea', '#8c2130'], ['#e8b52e', '#2f7a4d', '#b8303a'], ['#3b7fc4', '#22262a', '#f0f0ec'], ['#2a5aa8', '#f0f0ec']];
  FLAGS.forEach((cols, i) => {
    const v = 15.5 + i * 3.4, u = -5.2, [x, z] = lmW(f, u, v), g = TERR.on ? terrainH(x, z) : 0; standPost(x, z, { kind: 'flag', h: 9.3, r: 0.08, by: g }, ({ plain: G }) => { lmLathe(G, x, z, g, [[0.13, 0], [0.13, 0.25], [0.055, 0.26], [0.035, 9.2], [0, 9.3]], 8, hb('#eceeed'));
    for (let c = 0; c < cols.length; c++) for (let s = 0; s < 4; s++) for (const e of [1, -1]) { const q = k => { const a = 0.05 + k * 0.42, w = Math.sin(k * 1.5 + i) * 0.13 * (k / 4 + 0.2), dr = k * k * 0.035, y = h => g + 9 - dr - h * 1.05; return [h => { const p = lmW(f, u + w, v + a); return [p[0], y(h), p[1]]; }]; }, [A] = q(s), [B] = q(s + 1), lo = (c + 1) / cols.length, hi = c / cols.length; polyA(G, [A(lo), B(lo), B(hi), A(hi)], hb(cols[c]), U[0] * e, 0, U[1] * e); }
  }); });
}

/* ---- the shopping centre ---- its walls follow the ground, its openings are those of its plan (src/buildings/shops-plan.mjs) */
function mall(K) {
  const f = LMF.lat, ops = [], G = K.plain, yel = { tex: 1, col: YELLOW, plinth: 0.4, pcol: hb('#8d8f90') }, H = 13;
  const POLY = [[19.4, -3.5], [84.2, -3.2], [87.4, -3.2], [86.4, 61.6], [82.7, 65.7], [79.1, 69.6], [23.4, 68.8], [19.3, 68.8]];
  const seg = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], se = u => seg([23.4, 68.8], [79.1, 69.6], (u - 23.4) / 55.7);
  for (let c = 0; c < 10; c++) for (const [y0, y1] of [[0, 2.45], [2.45, 4.9], [4.9, 7.35], [7.35, 9.8], [9.8, 12.25]]) { const p = se(33 + (c + 0.5) * 1.4); lmOp(ops, p[0], p[1], 1.4, y0, y1, 'mallGlass', { d: 0.03, lit: true }); }
  { const p = se(52); lmOp(ops, p[0], p[1], 4.0, 0, 3.6, 'mallDoor', { d: 0.4, lit: true }); }
  for (const u of [63, 67, 71, 75]) { const p = se(u); lmOp(ops, p[0], p[1], 3.6, 0.3, 3.9, 'mallStore', { d: 0.25, lit: true }); }
  { const p = seg(POLY[3], POLY[4], 0.5); lmOp(ops, p[0], p[1], 3.6, 0.3, 3.9, 'mallStore', { d: 0.25, lit: true }); const q = seg(POLY[4], POLY[5], 0.5); lmOp(ops, q[0], q[1], 4.0, 0, 3.6, 'mallDoor', { d: 0.4, lit: true }); }
  { const a = seg(POLY[2], POLY[3], 0.08), b = seg(POLY[2], POLY[3], 0.92); lmRow(ops, a[0], a[1], b[0], b[1], 8, 3.6, 0.3, 3.9, 'mallStore', { d: 0.25, lit: true }); }
  { const a = seg(POLY[0], POLY[1], 0.1), b = seg(POLY[0], POLY[1], 0.75); lmRow(ops, a[0], a[1], b[0], b[1], 6, 3.6, 0.3, 3.9, 'mallStore', { d: 0.25, lit: true }); const c = seg(POLY[0], POLY[1], 0.88); lmOp(ops, c[0], c[1], 3.0, 0, 3.2, 'mallService', { d: 0.2 }); }
  // the upper floors: a ribbon of windows between white panels over the yard and over the side street
  for (const [i, j, a, b, n] of [[0, 1, 0.12, 0.93, 26], [2, 3, 0.1, 0.9, 24]]) { const p = seg(POLY[i], POLY[j], a), q = seg(POLY[i], POLY[j], b); lmRow(ops, p[0], p[1], q[0], q[1], n, 1.4, 8.6, 10.4, k => k % 4 === 3 ? 'mallService' : 'mallGlass', k => ({ d: 0.06, lit: k % 3 > 0 })); }
  for (let c = 0; c < 9; c++) { const p = se(61.8 + (c + 0.5) * 1.8); lmOp(ops, p[0], p[1], 1.4, 7.4, 9.85, 'mallGlass', { d: 0.06, lit: c % 3 > 0 }); }
  const roof = hb('#7b7d7c'), top = { tex: 1, col: YELLOW };
  for (const b of [
    { poly: POLY, top: H, st: yel, cornice: [[H - 0.1, H + 0.75, 0.3, CONC]], roof, roofY: H + 0.2 },
    { poly: [[44, 8], [64, 8], [64, 24], [44, 24]], y0: H, top: 17.4, st: top, cornice: [[17.4, 17.7, 0.2, CONC]], roof, roofY: 17.6 },
    { poly: [[52, -3.35], [60, -3.35], [60, 4], [52, 4]], y0: H, top: 16, st: top, cornice: [[16, 16.2, 0.2, CONC]], roof, roofY: 16.1 },
    { poly: [[72, 8], [87, 8], [87, 20], [72, 20]], y0: H, top: 14.8, st: { tex: 1, col: CONC }, roof, roofY: 14.8 }
  ]) lmBlock(K, f, b, ops);
  // the pylon with its strip of windows, the canopy over the loading dock
  const yard = lmWF(lmW(f, 19.4, -3.5), lmW(f, 84.2, -3.2)), Fy = yard.nx * -V2(f)[0] + yard.nz * -V2(f)[1] > 0 ? yard : lmWF(lmW(f, 84.2, -3.2), lmW(f, 19.4, -3.5)), sy = u => Fy === yard ? u - 19.4 : 84.2 - u;
  { const a = Math.min(sy(54), sy(57)), t = LMT.mallGlass; lmBoxW(G, Fy, a - 0.4, a + 3.4, 0, 16, -0.35, 0, hb('#d58b3c'), false); for (let y = 4.6; y < 15; y += 1.75) for (let i = 0; i < 2; i++) K.det.q(Fy.at(a + 0.2 + i * 1.3, y, -0.37), Fy.at(a + 1.4 + i * 1.3, y, -0.37), Fy.at(a + 1.4 + i * 1.3, y + 1.6, -0.37), Fy.at(a + 0.2 + i * 1.3, y + 1.6, -0.37), [Fy.nx, 0, Fy.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, i ? 1 : 0); }
  { const a = Math.min(sy(73), sy(80)); lmBoxW(G, Fy, a, a + 7, 4.4, 4.75, -3.2, 0, hb('#8d9396')); for (let u = 24; u < 82; u += 6.2) lmBoxW(G, Fy, sy(u) - 0.18, sy(u) + 0.18, 0, H, -0.16, 0, CONC, false); }
  // towards Rīgas iela: grey louvres with steel masts over the shops, the boards of the tenants
  const F = lmWF(lmW(f, 79.1, 69.6), lmW(f, 23.4, 68.8)), s = u => 79.1 - u, LOUV = hb('#a7adb0');
  lmBoxW(G, F, s(60.8), s(48.4), 4.4, H - 0.2, -0.12, 0, sh(LOUV, 0.8)); for (let y = 4.55; y < H - 0.4; y += 0.32) lmBoxW(G, F, s(60.8), s(48.4), y, y + 0.17, -0.22, -0.12, LOUV, false);
  for (const u of [49, 52.7, 56.5, 60.2]) { const [x, , z] = F.at(s(u), 0, -0.55); lmLathe(G, x, z, 0, [[0.09, 0], [0.09, H + 1.6], [0, H + 1.7]], 8, STEEL); for (const y of [5, 9, 12.4]) lmBoxW(G, F, s(u) - 0.03, s(u) + 0.03, y, y + 0.06, -0.55, -0.1, STEEL); }
  lmBoxW(G, F, s(54.4), s(49.6), 3.75, 3.95, -1.6, 0, hb('#5a5f63'));
  { const t = LMT.mallSigns; for (const u of [26, 29.4]) { lmBoxW(G, F, s(u + 1.2), s(u - 1.2), 3.6, 11.6, -0.12, 0, hb('#2e3134')); lmSignW(K, F, s(u + 1.1), s(u - 1.1), 3.7, 11.5, -0.13, t); } }
  for (const [u0, u1, v0, v1, h] of [[36, 40, 30, 33, 1.6], [60, 65, 35, 38, 1.3], [48, 51, 40, 42, 1.1], [70, 74, 50, 54, 1.5], [30, 33, 45, 49, 1.2]]) lmBoxL(G, f, u0, u1, v0, v1, H + 0.2, H + 0.2 + h, hb('#9da1a3'), false);
}
const V2 = f => [-f[3], f[2]];
// a lit picture of the atlas on the wall F
function lmSignW(K, F, s0, s1, y0, y1, d, t) { K.det.q(F.at(s0, y0, d), F.at(s1, y0, d), F.at(s1, y1, d), F.at(s0, y1, d), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, 1); }

export { litOf, lmLatgola };
