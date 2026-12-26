import { vband } from '../buildings/walls.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { COL } from '../world/data.js';
import { LMF, LMWHITE, lmW } from './core.js';
import { sphereProf } from './culture-palace.js';
import { BODY, DU_CEIL, DU_FLOOR as FLOOR, FRONT, bay, mainBuilding } from './du-main-plan.mjs';
import { DEEP, level, outerSteps, planWalls, ringOf } from './du-parades.js';
import { lmBoxL, lmBoxW, lmLathe, lmWF, lmWall } from './helpers.js';
import { LMT, lr } from './tiles.js';
import { lmSign } from './unity-house.js';
import { lmDisc, lmFlag } from './university.js';

/* ---- The main building of the university, Vienības iela 13 ----
   Built 1952–56 to a design by Aleksejs Bogačenkovs for the regional party committee and finished for the Pedagogical
   Institute; the university's main building since. The outside after its plan (du-main-plan.mjs): blank corner pavilions 8.4 m
   wide, eleven bays of 5.45 m between ten giant pilasters, a pair of windows in each on four storeys over a basement, three
   oak doors at the top of six granite steps, a frieze with the name, a deep cornice; three wings at the back. Heights are
   absolute: measured on Mapillary's and Commons' photographs of the front against the lidar of 2021, which also gives the
   roofs: they fall from the outer cornice to the low eaves of the two yards, the middle wing has a hip of its own. Every
   window and door is cut through the walls; behind the glass stand the rooms (du-in.js). */
const WALL = hb('#a58e70'), PIL = sh(WALL, 0.88), PLINTH = hb('#6b5f54'), TRIM = sh(WALL, 0.92), ROOF = hb('#6d6f70'), GRAN = hb('#77706a'), STEP = hb('#9a7f76'), FRAME = hb('#4a3a2c'), CORN = hb('#9c876c');
const EAVE = 18.1, FRIEZE = 17.55, CORNICE = 19.95, TOP = 21.1, RIM = 21.5, SLOPE = 0.21;   // the eaves of the yards, the architrave, the cornice from and to, the edge of the roof behind it and how it falls
const LOW = new Set([4, 5, 9, 10]);   // the sides of BODY that look on the yards

function lmDUMain(K) { level(() => house(K)); garden(K); }

function house(K) {
  const f = LMF.du, G = K.plain, S = K.stone, P = mainBuilding(), st = { tex: 2, col: WALL, plinth: FLOOR - 0.12, pcol: PLINTH, sill: TRIM, rcol: TRIM }, L = (u0, u1, v0, v1, y0, y1, c, top) => lmBoxL(S, f, u0, u1, v0, v1, y0, y1, c, top), n = BODY.length;
  let q = 0; planWalls(K, P, FLOOR, () => st, (w, o) => (o.win ? ['duWin', 'duWinC', 'duWin', 'duWinB', 'duWinC', 'duWin', 'duWin'][q++ * 5 % 7] : o.leaf === 'oak' ? 'duDoor' : 'latDoor'),
    (F, o) => { if (o.win) lmBoxW(G, F, o.a, o.b, FLOOR + o.y0 + 1.17, FLOOR + o.y0 + 1.24, DEEP - 0.03, DEEP + 0.03, FRAME); });   // the transom

  // ---- over the ceilings: the walls up to the eaves of the yards; to the cornice on every other side, with the frieze and the cornice along them
  for (let i = 0; i < n; i++) {
    let A = lmW(f, ...BODY[i]), B = lmW(f, ...BODY[(i + 1) % n]); const mid = lmW(f, 12, 38), wing = lmW(f, 25, i < 4 ? 8 : i > 10 ? 69 : 38), C = i === 15 ? mid : wing;
    if ((B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0) [A, B] = [B, A];   // seen from outside: its normal away from the house
    const F = lmWF(A, B), len = Math.hypot(B[0] - A[0], B[1] - A[1]), box = (y0, y1, d, c, e = d) => lmBoxW(S, F, -e, len + e, y0, y1, -d, 0, c), y0 = FLOOR + DU_CEIL;
    if (LOW.has(i)) { lmWall(K, A, B, y0, EAVE, [], st); lmBoxW(G, F, 0, len, EAVE - 0.12, EAVE + 0.02, -0.4, 0, sh(ROOF, 0.9)); continue; }
    lmWall(K, A, B, y0, CORNICE, [], st); lmWall(K, A, B, TOP, RIM, [], st);
    for (const [a, b, d, c] of [[y0, FRIEZE + 0.3, 0.1, TRIM], [FRIEZE + 0.3, FRIEZE + 0.6, 0.16, TRIM], [CORNICE, CORNICE + 0.2, 0.22, CORN], [CORNICE + 0.2, CORNICE + 0.45, 0.45, CORN], [CORNICE + 0.45, CORNICE + 0.8, 1.05, CORN], [CORNICE + 0.8, TOP, 1.3, sh(CORN, 1.04)]]) box(a, b, d, c);
    if ([0, 14, 15].includes(i)) for (let s = 0.55; s < len - 0.3; s += 0.75) lmBoxW(S, F, s - 0.11, s + 0.11, CORNICE + 0.24, CORNICE + 0.45, -1, -0.45, CORN);
    // the small windows of the basement in the plinth, where the ground lies low enough
    if ([0, 14].includes(i)) for (const c of [4.6, 11.8, 22.6, 29.8]) for (const e of [-0.88, 0.88]) { const s = i ? len - c - e : c + e, t = LMT.duWinB; K.det.q(F.at(s - 0.5, 0.62, -0.012), F.at(s + 0.5, 0.62, -0.012), F.at(s + 0.5, 1.3, -0.012), F.at(s - 0.5, 1.3, -0.012), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v0 + (t.v1 - t.v0) * 0.5, t.u1, t.v0 + (t.v1 - t.v0) * 0.5], LMWHITE, 0); }
  }

  // ---- the roofs: h(u, v) over each piece of the plan; the upright faces where one ends over another
  const roof = (pts, h, c = ROOF) => polyA(G, pts.map(([u, v]) => { const w = lmW(f, u, v); return [w[0], h(u, v), w[1]]; }), c, 0, 1, 0), face = (a, b, ya0, ya1, yb0, yb1, [du, dv], c = WALL) => { const p = lmW(f, ...a), r = lmW(f, ...b), o = lmW(f, 0, 0), e = lmW(f, du, dv); polyA(G, [[p[0], ya0, p[1]], [r[0], yb0, r[1]], [r[0], yb1, r[1]], [p[0], ya1, p[1]]], c, e[0] - o[0], 0, e[1] - o[1]); };
  const fallU = u => RIM - SLOPE * u, left = (u, v) => RIM - SLOPE * v, right = (u, v) => RIM - SLOPE * (76.7 - v), X = 30;
  roof([[0, 0], [14.6, 14.6], [16.4, 14.6], [16.4, 30], [17.5, 46], [17.5, 60.6], [16.1, 60.6], [0, 76.7]], fallU); roof([[0, 0], [X, 0], [X, 14.6], [14.6, 14.6]], left); roof([[0, 76.7], [16.1, 60.6], [X, 60.6], [X, 76.7]], right);
  for (const [U, v0, e, v1, b, h] of [[34.5, 0, 1, 17.2, 28.7, left], [35, 76.7, -1, 57.9, 28.8, right]]) {   // the ends of the wings fall away from the back
    const back = u => RIM - SLOPE * (U - u), k = v0 + e * (U - X), yard = v0 ? 60.6 : 14.6; roof([[U, v0], [U, v1], [X, v1], [X, k]], back); roof([[X, v0], [U, v0], [X, k]], h); roof([[b, yard], [X, yard], [X, v1], [b, v1]], back);
    face([X, k], [X, yard], h(X, k), back(X), h(X, yard) - 0.1, back(X), [-1, 0]); face([b, yard], [X, yard], EAVE, back(b), EAVE, back(X), [0, -e]); face([b, yard], [b, v1], EAVE, back(b), EAVE, back(b), [-1, 0]);
  }
  { // the middle wing over the front block: its roof rises to a low upper part with a hip
    const [a0, a1, b0, b1] = [7, 34, 29.8, 46.2], [c0, c1, d0, d1] = [10.2, 31, 33.4, 42.2], E = TOP + 0.05, H = 22, M = (d0 + d1) / 2;
    roof([[a0, b0], [a1, b0], [c1, d0], [c0, d0]], (u, v) => (v < b0 + 1 ? E : H)); roof([[a0, b1], [a1, b1], [c1, d1], [c0, d1]], (u, v) => (v > b1 - 1 ? E : H)); roof([[a1, b0], [a1, b1], [c1, d1], [c1, d0]], u => (u > a1 - 1 ? E : H)); roof([[a0, b0], [a0, b1], [c0, d1], [c0, d0]], u => (u < a0 + 1 ? E : H));
    face([a0, b0], [a0, b1], fallU(a0) - 0.1, E, fallU(a0) - 0.1, E, [-1, 0]); face([a0, b0], [16.4, b0], fallU(a0) - 0.1, E, fallU(16.4) - 0.1, E, [0, -1]); face([a0, b1], [17.5, b1], fallU(a0) - 0.1, E, fallU(17.5) - 0.1, E, [0, 1]);
    const up = ringOf(f, [[c0, d0], [c1, d0], [c1, d1], [c0, d1]]); vband(G, up, H - 0.05, 22.45, sh(WALL, 0.9)); const R = (u, v) => (Math.abs(v - M) < 0.1 ? 23.4 : 22.45);
    roof([[c0, d0], [c1, d0], [c1 - 4, M], [c0 + 4, M]], R); roof([[c0, d1], [c1, d1], [c1 - 4, M], [c0 + 4, M]], R); roof([[c0, d0], [c0, d1], [c0 + 4, M]], R); roof([[c1, d0], [c1, d1], [c1 - 4, M]], R);
  }
  L(24.1, 28.9, 64.6, 69.4, 18.6, 24.8, sh(WALL, 0.95)); L(23.9, 29.1, 64.4, 69.6, 24.8, 25, sh(ROOF, 0.85));   // the house of the lift over the roof
  for (const [u, v, w, h] of [[5.6, 24.5, 0.7, 1.2], [5.6, 50, 0.7, 1.2], [13.4, 21.6, 0.9, 1.4], [13.6, 54.4, 0.9, 1.4], [22.6, 10.2, 0.8, 1.5], [22.8, 63.4, 0.8, 1.5]]) { const y = v < 14 ? left(u, v) : v > 60 ? right(u, v) : fallU(u); lmBoxL(G, f, u - w, u + w, v - w / 2, v + w / 2, y - 0.3, y + h, hb('#8f8375')); }

  // ---- the front: giant pilasters with stylised Corinthian capitals, the beam on them over the bays that stand back
  const at = (u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; }, CAPITAL = 15.75, HEAD = 17.15; L(0, 0.42, FRONT.v0, 68.3, HEAD, FLOOR + DU_CEIL + 0.02, TRIM);
  for (let k = 1; k <= 10; k++) {
    const v = FRONT.v0 + k * FRONT.bay; L(-0.2, 0.42, v - 0.94, v + 0.94, -0.4, FLOOR + 0.1, sh(PIL, 0.8)); L(-0.12, 0.42, v - 0.86, v + 0.86, FLOOR + 0.1, FLOOR + 0.75, sh(PIL, 0.95)); L(-0.06, 0.42, v - 0.79, v + 0.79, FLOOR + 0.75, FLOOR + 1, TRIM);
    L(0, 0.42, v - 0.72, v + 0.72, FLOOR + 1, CAPITAL, PIL, false); L(-0.05, 0.42, v - 0.77, v + 0.77, CAPITAL, CAPITAL + 0.15, TRIM, false); L(-0.01, 0.42, v - 0.72, v + 0.72, CAPITAL + 0.15, HEAD - 0.25, PIL, false);
    for (const [y0, vs, len] of [[CAPITAL + 0.17, [-0.46, 0, 0.46], 0.5], [CAPITAL + 0.48, [-0.24, 0.24], 0.55]]) for (const dv of vs) {   // acanthus leaves curling out
      const w0 = 0.17, w1 = 0.21, y1 = y0 + len;
      polyA(S, [at(-0.02, v + dv - w0, y0), at(-0.02, v + dv + w0, y0), at(-0.2, v + dv + w1, y1), at(-0.2, v + dv - w1, y1)], sh(TRIM, 1.04), -f[2], -0.4, -f[3]);
      polyA(S, [at(-0.2, v + dv - w1, y1), at(-0.2, v + dv + w1, y1), at(-0.32, v + dv + w1 * 0.6, y1 - 0.16), at(-0.32, v + dv - w1 * 0.6, y1 - 0.16)], sh(TRIM, 0.93), -f[2], 0.6, -f[3]);
    }
    for (const s of [-1, 1]) L(-0.22, 0.2, v + s * 0.62 - 0.17, v + s * 0.62 + 0.17, HEAD - 0.6, HEAD - 0.25, sh(TRIM, 1.02)); L(-0.24, 0.42, v - 0.98, v + 0.98, HEAD - 0.25, HEAD, TRIM);
  }
  // string courses under and over the windows, the cases of the doors, the plaques beside them
  for (let k = 0; k < FRONT.n; k++) {
    const v = bay(k), a = v - FRONT.bay / 2 + 0.72, b = v + FRONT.bay / 2 - 0.72, doors = k > 3 && k < 7;
    for (const l of P.lv) { const y = FLOOR + l; if (l) { L(0.28, 0.42, a, b, y + 0.72, y + 0.86, TRIM, false); L(0.3, 0.42, a, b, y - 0.42, y - 0.3, TRIM, false); } } if (!doors) { L(0.28, 0.42, a, b, FLOOR + 0.72, FLOOR + 0.86, TRIM, false); continue; }
    for (const s of [-1, 1]) L(-0.02, 0.42, v + s * 1.13 - 0.23, v + s * 1.13 + 0.23, FLOOR, FLOOR + 3.4, TRIM, false); L(-0.08, 0.42, v - 1.46, v + 1.46, FLOOR + 3.3, FLOOR + 3.62, sh(TRIM, 1.03)); L(-0.16, 0.42, v - 1.56, v + 1.56, FLOOR + 3.62, FLOOR + 3.76, sh(TRIM, 1.06));
    if (k < 6) { const c = v + FRONT.bay / 2, F = lmWF(lmW(f, -0.03, c + 0.32), lmW(f, -0.03, c - 0.32)), t = LMT.duPlaque; K.det.q(F.at(0, FLOOR + 1.5, 0), F.at(0.64, FLOOR + 1.5, 0), F.at(0.64, FLOOR + 1.95, 0), F.at(0, FLOOR + 1.95, 0), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, 1); }
  }
  lmSign(K, f, [-0.03, FRONT.mid - 9.35], [-0.03, FRONT.mid + 9.35], 18.72, 19.44, 'duName', 1);
  // the raised middle of the attic: a pedestal, scrolls, a medallion, the flag
  const m = FRONT.mid, TR = sh(TRIM, 1.02); L(0.02, 1.2, m - 9.6, m + 9.6, RIM - 0.3, RIM + 0.42, TRIM);
  L(0.1, 2.2, m - 2.9, m + 2.9, RIM, RIM + 0.62, TR); L(0.3, 1.8, m - 1.1, m + 1.1, RIM + 0.62, RIM + 1.25, TR); L(0.18, 1.92, m - 1.22, m + 1.22, RIM + 1.25, RIM + 1.42, TR);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = (i + 1) / 5 * Math.PI / 2, c = m + s * (1.2 + 1.1 * (1 - Math.sin(a))); L(0.4, 1.7, c - 0.12, c + 0.12, RIM + 0.62, RIM + 0.62 + 0.62 * (1 - Math.cos(a)) + 0.1, TR); }
  lmDisc(S, at(0.27, m, RIM + 0.93), 0.28, [-f[3], 0, f[2]], [0, 1, 0], sh(TRIM, 1.08), [-f[2], 0, -f[3]]);
  { const [x, z] = lmW(f, 1.1, m); lmFlag(G, x, z, RIM + 1.42, RIM + 7, [-f[3], f[2]]); }

  // ---- the granite landing before the doors with its steps between two low walls; the steps at the back doors
  outerSteps(S, P, FLOOR, STEP); for (const v of [28.95, 47.75]) L(-4.8, 0.2, v - 0.25, v + 0.25, -0.3, FLOOR + 0.28, GRAN);
}

// what stands on the ground before the front: columnar thujas in a row, the bust of Rainis (1967) on a red granite pedestal
function garden(K) {
  const f = LMF.du, G = K.plain, S = K.stone, m = FRONT.mid;
  for (let v = 1.6; v < 75.5; v += 2.72) { if (v > 27 && v < 49.7) continue; const [x, z] = lmW(f, -1.7, v), s = 0.95 + lr() * 0.45, c = sh(hb('#36572f'), 0.85 + lr() * 0.3); lmLathe(G, x, z, 0, [[0.06, 0], [0.4 * s, 0.25], [0.52 * s, 1.0 * s], [0.46 * s, 2.0 * s], [0.3 * s, 2.9 * s], [0.12 * s, 3.5 * s], [0, 3.85 * s]], 8, c); }
  const [x, z] = lmW(f, -12, m), BRONZE = hb('#3c352b'); lmBoxL(S, f, -12.55, -11.45, m - 0.55, m + 0.55, 0, 0.3, GRAN); lmBoxL(S, f, -12.4, -11.6, m - 0.4, m + 0.4, 0.3, 2.35, hb('#6a514a'));
  lmLathe(G, x, z, 2.35, [[0, 0], [0.36, 0.02], [0.42, 0.22], [0.32, 0.42], [0.13, 0.52], [0.1, 0.62]], 10, BRONZE); lmLathe(G, x, z, 2.86, sphereProf(0.17), 10, BRONZE);
  const c = [[-12.6, m - 0.6], [-11.4, m - 0.6], [-11.4, m + 0.6], [-12.6, m + 0.6]].map(p => lmW(f, ...p)); c.forEach((p, i) => COL.add(...p, ...c[(i + 1) % 4], 0, 0));
}

export { lmDUMain };
