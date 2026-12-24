import { FTT, PHOTO_M } from './textures.js';
import { FS, OUTWORK, landY } from './works.mjs';
import { fortCourse, fortFan, fortMould, fortP, fortReveal, fortStone, fortTBox, fortTile, fortWallPlane } from './parts.js';
import { fortLift } from './ground-height.js';
import { standing } from './stand.js';
import { lmBar, lmLathe } from '../landmarks/helpers.js';
import { lmW } from '../landmarks/core.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';

/* ---- the outwork at the far end of the bridge of the Nicholas gate ----
   A casemate under turf that looks onto a cobbled yard: rendered brick, a door in a granite portal, loopholes in two rows
   of four (from the street photographs of 2020–2021); a wing wall that falls with the slope; the gate of the yard, two
   brick piers with burning grenades and iron leaves. Its lines are OUTWORK of works.mjs, on the lidar. */
const SB = PHOTO_M.fort_brick, PINK = [440, 500, 490], GRAN = [300, 305, 310], IRON = hb('#1d1f21'), DARK = hb('#17181a'), ZINC = [170, 180, 190];
// the frame of a face from a to b, seen from outside from left to right: v along it, u into the building
const faceFrame = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / L, z = (b[1] - a[1]) / L; return [[a[0], a[1], z, -x], L]; };

function eastFace(K) {
  const [f, L] = faceFrame(OUTWORK.face[0], OUTWORK.face[1]), G = K.cap, O = -1, H = OUTWORK.h, d = 5.3, W0 = 3.2, cut = 1.6;
  const door = { vc: d, w: 0.62, ys: 2.2, ya: 2.42, sh: 'round', yb: 0 }, win = v => ({ vc: v, w: 0.31, ys: 2.55, ya: 2.55, sh: 'rect', yb: 0.95 }), nic = v => ({ vc: v, w: 0.33, ys: 2.85, ya: 2.85, sh: 'rect', yb: 0.95 }), wins = [win(d - 2.6), win(d + 2.6)], nics = [nic(d - 4.3), nic(d + 4.3)];
  fortWallPlane(K.brk, f, 0, O, 0, L, -0.4, W0, [door, ...wins, ...nics], SB, PINK); fortWallPlane(K.brk, f, 0, O, cut, L, W0, H, [], SB, PINK);
  K.brk.q(fortP(f, 0, 0, W0), fortP(f, 0, cut, W0), fortP(f, 0, cut, H), fortP(f, 0, cut, H), [-f[2], 0, -f[3]], [0, W0 / SB, cut / SB, W0 / SB, cut / SB, H / SB, cut / SB, H / SB], PINK);
  for (const h of nics) fortReveal(K.brk, f, 0, O, h, 0.12, SB, PINK, u => fortTBox(K.brk, f, u, u, h.vc - h.w, h.vc + h.w, h.yb, h.ys, SB, sh(PINK, 0.92), 'w'));
  for (const h of wins) { fortReveal(K.ash, f, 0, O, h, 0.16, 2, GRAN, u => { polyA(G, [[-h.w, h.yb], [h.w, h.yb], [h.w, h.ys], [-h.w, h.ys]].map(([v, y]) => fortP(f, u, h.vc + v, y)), hb('#39434b'), -f[2], 0, -f[3]); const c = hb('#8b8f92'); for (const v of [-0.28, 0, 0.28]) lmBar(G, fortP(f, u - 0.02, h.vc + v, h.yb), fortP(f, u - 0.02, h.vc + v, h.ys), 0.05, c); for (const y of [1, 1.5, 2.05, 2.52]) lmBar(G, fortP(f, u - 0.02, h.vc - h.w, y), fortP(f, u - 0.02, h.vc + h.w, y), 0.045, c); });
    for (const [a, b, y0, y1] of [[-0.45, 0.45, 2.55, 2.7], [-0.45, 0.45, 0.8, 0.95], [-0.45, -0.31, 0.95, 2.55], [0.31, 0.45, 0.95, 2.55]]) fortStone(K.ash, f, -0.03, 0, h.vc + a, h.vc + b, y0, y1, GRAN, 'wnstb'); }
  fortReveal(K.brk, f, 0, O, door, 0.45, SB, PINK, u => { const T = [[-door.w, 0], [door.w, 0], [door.w, 2.3], [0, 2.44], [-door.w, 2.3]].map(([v, y]) => fortP(f, u, d + v, y)), c = hb('#6d7478'); fortFan(G, T, hb('#7f878b'), [-f[2], 0, -f[3]]); for (const v of [-0.55, 0, 0.55]) lmBar(G, fortP(f, u - 0.02, d + v, 0), fortP(f, u - 0.02, d + v, 2.3), 0.07, c); for (const y of [0.15, 1.1, 2.1]) lmBar(G, fortP(f, u - 0.02, d - 0.6, y), fortP(f, u - 0.02, d + 0.6, y), 0.07, c); });
  // the portal: granite piers, consoles, a heavy slab hollowed below
  for (const s of [-1, 1]) { const a = d + s * 1.2 - 0.27, b = d + s * 1.2 + 0.27; for (let k = 0; k < 5; k++) fortStone(K.ash, f, -0.34, 0, a, b, k * 0.6 - (k ? 0 : 0.3), (k + 1) * 0.6 - 0.01, GRAN, 'wns'); fortTBox(K.ash, f, -0.42, 0, a - 0.06, b + 0.06, 3, 3.16, 2, GRAN, 'wnstb'); fortTBox(K.ash, f, -0.6, 0, a + 0.05, b - 0.05, 3.16, 3.5, 2, sh(GRAN, 0.94), 'wns'); }
  fortMould(K.ash, f, 0, O, d - 1.75, d + 1.75, [[0.05, 3.45], [0.3, 3.5], [0.5, 3.62], [0.62, 3.8], [0.66, 4.02]], GRAN, 1.2); fortTBox(K.ash, f, -0.72, 0, d - 1.84, d + 1.84, 4.02, 4.2, 2, GRAN, 'wnstb');
  // the string course to the corner, the cornice; the coping falls to the wing at the other end
  for (const [a, b] of [[d + 1.85, L], [cut + 0.1, d - 1.85]]) fortCourse(K.ash, f, 0, O, a, b, 3.27, 3.42, 0.07, 1.2, GRAN);
  fortCourse(K.ash, f, 0, O, cut - 0.1, L + 0.16, H, H + 0.16, 0.16, 1.4, GRAN); fortTBox(K.roof, f, -0.22, 0.6, cut - 0.2, L + 0.2, H + 0.16, H + 0.22, 2.2, ZINC, 'wnst');
  const A = [0, W0], B = [cut, H + 0.1], P = ([v, y], u, up) => fortP(f, u, v, y + up); K.ash.q(P(A, -0.14, 0), P(B, -0.14, 0), P(B, -0.14, 0.2), P(A, -0.14, 0.2), [-f[2], 0, -f[3]], [0, 0.1, 0.9, 0.1, 0.9, 0.2, 0, 0.2], GRAN); K.roof.q(P(A, -0.18, 0.2), P(B, -0.18, 0.2), P(B, 0.5, 0.2), P(A, 0.5, 0.2), [-f[3] * -0.6, 0.8, f[2] * -0.6], [0, 0, 1, 0, 1, 0.3, 0, 0.3], ZINC);
  return [f, L];
}
function northFace(K) {
  const [f, L] = faceFrame(OUTWORK.face[1], OUTWORK.face[2]), G = K.cap, O = -1, H = OUTWORK.h, low = [], up = [];
  for (const v of [1.28, 2.28, 3.28, 4.25]) low.push({ vc: v, w: 0.33, ys: 1.92, ya: 1.92, sh: 'rect', yb: 1.06 }); for (const v of [6.08, 7.03, 8.03, 8.95]) up.push({ vc: v, w: 0.33, ys: 2.6, ya: 2.6, sh: 'rect', yb: 1.74 });
  fortWallPlane(K.brk, f, 0, O, 0, L, -0.4, H, [...low, ...up], SB, PINK);
  for (const h of [...low, ...up]) {   // the loophole narrows towards the inside between cheeks of concrete
    const P = (u, v, y) => fortP(f, u, h.vc + v, y), D = 0.5, w = h.w, a = 0.17, y0 = h.yb, y1 = h.ys, b0 = y0 + 0.2, b1 = y1 - 0.18, c = [206, 206, 202], q = (A, B, C, E, n) => K.ash.q(A, B, C, E, [f[2] * n[0] - f[3] * n[1], n[2], f[3] * n[0] + f[2] * n[1]], [0.05, 0.05, 0.2, 0.05, 0.2, 0.15, 0.05, 0.15], c);
    q(P(0, -w, y0), P(0, w, y0), P(D, a, b0), P(D, -a, b0), [-0.3, 0, 0.95]); q(P(0, -w, y1), P(0, w, y1), P(D, a, b1), P(D, -a, b1), [-0.3, 0, -0.95]); q(P(0, -w, y0), P(0, -w, y1), P(D, -a, b1), P(D, -a, b0), [-0.3, 0.95, 0]); q(P(0, w, y0), P(0, w, y1), P(D, a, b1), P(D, a, b0), [-0.3, -0.95, 0]);
    polyA(G, [P(D, -a, b0), P(D, a, b0), P(D, a, b1), P(D, -a, b1)], DARK, -f[2], 0, -f[3]);
  }
  fortCourse(K.ash, f, 0, O, -0.16, L, H, H + 0.16, 0.16, 1.4, GRAN); fortTBox(K.roof, f, -0.22, 0.6, -0.2, L, H + 0.16, H + 0.22, 2.2, ZINC, 'wnst');
  fortCourse(K.ash, f, 0, O, 0, 0.42, 3.27, 3.42, 0.07, 1.2, GRAN); fortStone(K.ash, f, -0.34, 0, 5.0, 5.3, 3.55, 3.8, GRAN, 'wnstb'); fortStone(K.ash, f, -0.2, 0, 4.94, 5.36, 3.4, 3.55, GRAN, 'wnstb');
  return [f, L];
}
// an iron railing over the edge of a wall: P: points [x, z], y: the height of its foot over the zero of the page at each
function ironRail(G, P, Y, h = 1.05) {
  for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t, up) => [a[0] + (b[0] - a[0]) * t, Y[i] + (Y[i + 1] - Y[i]) * t + up, a[1] + (b[1] - a[1]) * t], n = Math.max(1, Math.round(L / 1.9)), m = Math.max(1, Math.round(L / 0.16));
    for (const y of [0.12, h - 0.14, h]) lmBar(G, at(0, y), at(1, y), 0.035, IRON); for (let k = 0; k <= n; k++) lmBar(G, at(k / n, -0.1), at(k / n, h + 0.06), 0.06, IRON); for (let k = 1; k < m; k++) lmBar(G, at(k / m, 0.12), at(k / m, h - 0.14), 0.016, IRON); }
}
// the pier of the gate at v across the way f: brick with grooves, a slab, a grenade with its flame
function pier(K, f, v, y0) {
  const G = K.cap, r = 0.74, R2 = 0.7;
  fortTBox(K.ash, f, -r - 0.05, r + 0.05, v - r - 0.05, v + r + 0.05, y0 - 0.5, y0 + 0.22, 2, GRAN, 'wensT'.toLowerCase());
  for (let k = 0; k < 7; k++) { const a = y0 + 0.22 + k * 0.43; fortTBox(K.brk, f, -r, r, v - r, v + r, a, a + 0.4, SB, PINK, 'wenstb'); fortTBox(K.brk, f, -R2, R2, v - R2, v + R2, a + 0.4, a + 0.43, SB, sh(PINK, 0.7), 'wens'); }
  const t = y0 + 3.23; fortTBox(K.ash, f, -r - 0.08, r + 0.08, v - r - 0.08, v + r + 0.08, t, t + 0.14, 2, GRAN, 'wenstb'); fortTBox(K.brk, f, -r, r, v - r, v + r, t + 0.14, t + 0.8, SB, PINK, 'wens'); fortTBox(K.ash, f, -r - 0.16, r + 0.16, v - r - 0.16, v + r + 0.16, t + 0.8, t + 0.98, 2, GRAN, 'wenstb');
  { const e = r + 0.2, y = t + 0.98, top = fortP(f, 0, v, y + 0.24); for (const [a, b, n] of [[[-e, -e], [e, -e], [0, -1]], [[e, -e], [e, e], [1, 0]], [[e, e], [-e, e], [0, 1]], [[-e, e], [-e, -e], [-1, 0]]]) polyA(G, [fortP(f, a[0], v + a[1], y), fortP(f, b[0], v + b[1], y), top], hb('#8d979e'), f[2] * n[0] * 0.3 - f[3] * n[1] * 0.3, 0.95, f[3] * n[0] * 0.3 + f[2] * n[1] * 0.3); }
  const [x, z] = lmW(f, 0, v), y = t + 1.16; lmLathe(G, x, z, y, [[0.17, 0], [0.14, 0.1], [0.2, 0.16], [0.3, 0.3], [0.33, 0.46], [0.28, 0.62], [0.16, 0.74], [0.12, 0.8]], 12, IRON);
  for (const [a, b, h] of [[-0.12, -0.1, 0.42], [0.14, -0.06, 0.36], [0.02, 0.13, 0.5], [0, 0, 0.56]]) lmLathe(G, x + a, z + b, y + 0.72, [[0.07, 0], [0.085, 0.12], [0.05, h * 0.7], [0.005, h]], 6, IRON);
  fortTile(K.cut, f, -r - 0.05, -1, v - 0.36, v + 0.36, y0 + 1.1, y0 + 2.95, FTT.halberd);
}
/* The gate of the yard: its frame runs along the way out of it. The leaves stand open against the way: bars with spear
   heads, the eagle in a ring. */
function yardGate(K) {
  const { at, dir, half, lvl } = OUTWORK.gate, f = [at[0], at[1], dir[0], dir[1]], y0 = lvl - OUTWORK.lvl, G = K.cap;
  for (const s of [-1, 1]) {
    pier(K, f, s * half, y0); const v = s * (half - 0.74 - 0.12), u0 = 0.5, w = 1.16, P = (u, y) => fortP(f, u, v, y0 + y);
    for (const y of [0.12, 0.42, 1.95, 2.25]) lmBar(G, P(u0, y), P(u0 + w, y), 0.045, IRON); for (const u of [0, w]) lmBar(G, P(u0 + u, 0.05), P(u0 + u, 2.35), 0.06, IRON); for (let k = 1; k < 9; k++) lmBar(G, P(u0 + w * k / 9, 0.12), P(u0 + w * k / 9, 2.5 + 0.12 * Math.sin(Math.PI * k / 9)), 0.024, IRON);
    const g = [f[0], f[1], -f[3], f[2]]; for (const [d, o] of [[0.03, 1], [-0.03, -1]]) fortTile(K.cut, g, v + d, o, -(u0 + 0.08), -(u0 + w - 0.08), y0 + 0.95, y0 + 1.36, FTT.eagle);
  }
}
/* The rail of the bridge goes on along the edge of the yard to the gate: P: points [x, z], level with the yard, or on the
   ground where that is higher (the edge itself falls away to the moat) */
function woodRail(K, P) {
  const G = K.cap, POST = hb('#4a3a30'), Y = (x, z) => Math.max(OUTWORK.lvl - FS.zero - terrainH(x, z), fortLift(x, z));
  for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.4)), at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = (t, y) => { const [x, z] = at(t); return [x, Y(x, z) + y, z]; };
    for (let k = 0; k <= n; k++) lmBar(G, p(k / n, -0.3), p(k / n, 1.15), 0.14, POST); for (let k = 0; k < n; k++) for (const [y, w] of [[1.2, 0.13], [0.84, 0.1], [0.46, 0.1]]) lmBar(G, p(k / n, y), p((k + 1) / n, y), w, POST); }
}
function outwork(K) {
  const base = OUTWORK.lvl - FS.zero, [C, A] = OUTWORK.face, H = OUTWORK.h + 0.2, W = OUTWORK.wing;
  standing(base, () => {
    eastFace(K); const [n] = northFace(K); yardGate(K);
    const [e, L] = faceFrame(C, A), top = (f, v, u) => lmW(f, u, v), Y = (p, up = 0) => Math.max(landY(...p), 0) - base + up;
    const R = [top(n, 4.9, 0.45), lmW(e, 0.45, L - 0.45), top(e, 1.7, 0.45)], R2 = [top(e, 0.7, 0.6), ...W.slice(1, 2).map(p => [p[0] - (W[1][1] - W[0][1]) * 0.07, p[1] + (W[1][0] - W[0][0]) * 0.07])];
    ironRail(K.cap, R, R.map(() => H)); ironRail(K.cap, [R[2], ...R2], [H, Math.max(Y(R2[0]), 3.2), Math.max(Y(R2[1]), 3.2)]);
  }, false);
  for (const P of OUTWORK.rails) woodRail(K, P);
}

export { outwork };
