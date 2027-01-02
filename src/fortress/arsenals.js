import { fortArchRing, fortP, fortTBox, fortTile, fortWallPlane } from './parts.js';
import { FTS, FTT } from './textures.js';
import { FORT_BLD, FORT_CLASSIC } from './houses.mjs';
import { lmFlag } from '../landmarks/university.js';
import { lmBar, lmBoxL } from '../landmarks/helpers.js';
import { LMWS } from '../landmarks/tiles.js';
import { lmW } from '../landmarks/core.js';
import { COL } from '../world/data.js';
import { wallSegment } from '../buildings/roofs.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { terrainH } from '../world/terrain.js';
import { floorOf, standing } from './stand.js';
import { arsenalWalls } from './arsenal-walls.js';
import { rothko } from './rothko.js';
import { addStaticCar } from '../world/cars.js';
import { polyA } from '../core/geometry.js';
import { hash, hb, sh } from '../core/util.js';
import { standPost } from '../world/street-posts.js';

// a frame for one side of a building: u out of the wall, v along it from 0 to L
function fortSideFrame(f, A, B, inside) {
  let P = lmW(f, A[0], A[1]), Q = lmW(f, B[0], B[1]); const C = lmW(f, inside[0], inside[1]);
  let L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), tx = (Q[0] - P[0]) / L, tz = (Q[1] - P[1]) / L, nx = tz, nz = -tx;
  if (nx * (C[0] - P[0]) + nz * (C[1] - P[1]) > 0) { const T = P; P = Q; Q = T; tx = -tx; tz = -tz; nx = -nx; nz = -nz; }
  return { g: [P[0], P[1], nx, nz], L };
}
// a hipped roof over a rectangle of the local frame, eaves at y, ridge along the longer side
function fortHipRoof(K, f, u0, u1, v0, v1, y, pitch, ov = 0.5, RF = [208, 210, 212]) {
  u0 -= ov; u1 += ov; v0 -= ov; v1 += ov;
  const du = u1 - u0, dv = v1 - v0, along = du >= dv, half = (along ? dv : du) / 2, rise = half * pitch, P = (u, v, yy) => { const w = lmW(f, u, v); return [w[0], yy, w[1]]; };
  const S = FTS[4];
  const q = (A, B2, C2, D, n) => K.roof.q(A, B2, C2, D, n, [0, 0, 1, 0, 1, 1, 0, 1].map((t, i) => i % 2 ? t * Math.hypot(C2[0] - B2[0], C2[1] - B2[1], C2[2] - B2[2]) / S : t * Math.hypot(B2[0] - A[0], B2[2] - A[2]) / S), RF);
  const tri = (A, B2, C2, n) => q(A, B2, C2, C2, n);
  const nrm = (a, b) => { const l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; }, ex = f[2], ez = f[3], vx = -ez, vz = ex;
  if (along) {
    const r0 = u0 + half, r1 = u1 - half, vm = (v0 + v1) / 2;
    q(P(u0, v0, y), P(u1, v0, y), P(r1, vm, y + rise), P(r0, vm, y + rise), nrm(-vx * pitch, -vz * pitch));
    q(P(u1, v1, y), P(u0, v1, y), P(r0, vm, y + rise), P(r1, vm, y + rise), nrm(vx * pitch, vz * pitch));
    tri(P(u0, v1, y), P(u0, v0, y), P(r0, vm, y + rise), nrm(-ex * pitch, -ez * pitch)); tri(P(u1, v0, y), P(u1, v1, y), P(r1, vm, y + rise), nrm(ex * pitch, ez * pitch));
  } else {
    const r0 = v0 + half, r1 = v1 - half, um = (u0 + u1) / 2;
    q(P(u0, v1, y), P(u0, v0, y), P(um, r0, y + rise), P(um, r1, y + rise), nrm(-ex * pitch, -ez * pitch));
    q(P(u1, v0, y), P(u1, v1, y), P(um, r1, y + rise), P(um, r0, y + rise), nrm(ex * pitch, ez * pitch));
    tri(P(u0, v0, y), P(u1, v0, y), P(um, r0, y + rise), nrm(-vx * pitch, -vz * pitch)); tri(P(u1, v1, y), P(u0, v1, y), P(um, r1, y + rise), nrm(vx * pitch, vz * pitch));
  }
  polyA(K.cap, [P(u0, v0, y - 0.02), P(u1, v0, y - 0.02), P(u1, v1, y - 0.02), P(u0, v1, y - 0.02)], hb('#d6d2c8'), 0, -1, 0);   // soffit
  return rise;
}
/* What stands on a roof of pitch p over (u, v), dir: the way it falls (±1 along v, or along u with across): a half-round
   dormer with grey louvres, r its radius; a chimney of old brick under a slab, its top over the floor */
function dormer(K, f, u, v, dir, across, y, p, r = 0.6) {
  const W = (a, o, h) => { const w = across ? lmW(f, u + dir * o, v + a) : lmW(f, u + a, v + dir * o); return [w[0], y + h, w[1]]; }, nr = (a, o) => (across ? [f[2] * dir * o - f[3] * a, f[3] * dir * o + f[2] * a] : [f[2] * a - f[3] * dir * o, f[3] * a + f[2] * dir * o]);
  const TIN = hb('#8f9aa2'), N = 10, at = i => [Math.cos(Math.PI * i / N) * r, Math.sin(Math.PI * i / N) * r], [ox, oz] = nr(0, 1);
  for (let i = 0; i < N; i++) {   // the barrel runs back into the slope
    const [a, h] = at(i), [b, k] = at(i + 1), [nx, nz] = nr((a + b) / 2 / r, 0); polyA(K.cap, [W(a, 0.05, h), W(b, 0.05, k), W(b, -k / p, k), W(a, -h / p, h)], sh(TIN, 0.94 + 0.02 * i), nx, (h + k) / 2 / r, nz);
    polyA(K.cap, [W(0, 0, 0), W(a * 0.98, 0, h * 0.98), W(b * 0.98, 0, k * 0.98)], hb('#a9adaa'), ox, 0, oz);
  }
  for (let h = 0.09; h < r - 0.06; h += 0.11) { const w = Math.sqrt(r * r - h * h) - 0.06; polyA(K.cap, [W(-w, 0.012, h), W(w, 0.012, h), W(w, 0.03, h + 0.045), W(-w, 0.03, h + 0.045)], hb('#c3c7c4'), ox, 0.3, oz); }
}
function chimney(K, f, u, v, y0, top, w = 0.9, d = 0.62) {
  const c = sh(hb('#96604f'), 0.9 + 0.2 * hash(u * 3.1 + v)), S = LMWS[3]; fortTBox(K.brk, f, u - w / 2, u + w / 2, v - d / 2, v + d / 2, y0, top - 0.2, S, c, 'ensw'); fortTBox(K.brk, f, u - w / 2 - 0.07, u + w / 2 + 0.07, v - d / 2 - 0.07, v + d / 2 + 0.07, top - 0.42, top - 0.26, S, sh(c, 0.94), 'enswtb');
  lmBoxL(K.cap, f, u - w / 2 - 0.09, u + w / 2 + 0.09, v - d / 2 - 0.09, v + d / 2 + 0.09, top - 0.2, top - 0.08, hb('#8a8681'));
}
// on the roof of the artillery arsenal: [u, v, dir, across]; of the smithy, with its chimneys [u, v, top]; by the lidar and the aerial photograph
const ART_VENTS = [...[13.5, 29.3, 45.3, 59.4, 74, 89.8, 105.8].map(u => [u, -3.6, 1]), ...[21.3, 37, 52.8, 66.1, 81.8, 97.5].map(u => [u, -17.7, -1]),
  ...[-13.4, -29.2].flatMap(v => [[3.6, v, -1, 1], [115.4, v, 1, 1]]), [15.2, -29.2, 1, 1], [103.9, -29.2, -1, 1], [10, -38.8, -1], [109.6, -38.9, -1]];
const SMITHY_VENTS = [[10.9, -3.4, 1], [24.2, -3.4, 1], [48.7, -3.4, 1], [23.8, -9.7, -1], [38.8, -9.7, -1], [51.4, -9.7, -1]];
const SMITHY_FLUES = [[7.5, -12.2, 11.2], [7.5, -0.9, 11.3], ...[14.7, 22.2, 29.4].flatMap(u => [[u, -12.2, 11.6], [u, -0.9, 11.6]]), [36, -6.5, 12.9], [43, -6.5, 12.9], [58.3, -12.4, 10.8], [58.3, -0.8, 11.2], [62, -9, 11], [62, -6, 11.5]];

function fortArsenal(K, B) {
  const f = B.f, H = B.H + 0.05; arsenalWalls(B, B.y);
  if (B.key === 'eng') {
    fortTile(K.det, [f[0], f[1], -f[3], f[2]], 0.03, 1, -66, -63.1, 4.75, 5.09, FTT.engsign);   // the name on the ribbon over the door
    for (const [rf, u0, u1, v0, v1, chim] of B.roofs) {
      const F = rf || f; fortHipRoof(K, F, u0, u1, v0, v1, B.H, 0.42);
      if (chim) { const vv = Math.abs(v0) < Math.abs(v1) ? v0 + 5.5 : v1 - 5.5, y = B.H + 6 * 0.42;   // brick chimneys along the street side of the roof
        for (let u = u0 + 7; u < u1 - 6; u += 9.5) { lmBoxL(K.cap, F, u - 0.45, u + 0.45, vv - 0.3, vv + 0.3, y - 1.2, y + 1.6, hb('#a4553f')); lmBoxL(K.cap, F, u - 0.55, u + 0.55, vv - 0.4, vv + 0.4, y + 1.6, y + 1.75, hb('#8a8681')); } }
    }
  } else if (B.key === 'art') {   // the long wing has the lower pitch: its ridge meets those of the two others
    const ZINC = [152, 172, 194], [long, ...cross] = B.wings, ov = 0.55, p = 0.314, q = 0.354; fortHipRoof(K, f, ...long, H, p, ov, ZINC); for (const w of cross) fortHipRoof(K, f, ...w, H, q, ov, ZINC);
    fortTBox(K.cap, f, 49.05 - ov, 69.95 + ov, 0.4, 0.2 + ov, H - 0.04, H + 0.02, 1, sh(ZINC, 0.8), 'enswt');   // over the middle of the front, which stands forward
    for (const [u, v, dir, across] of ART_VENTS) { const e = across ? (u < 60 ? Math.min(u, 18.8 - u) : Math.min(u - 100.3, 118.9 - u)) : v < -30 ? v + 42.4 : Math.min(-v, v + 21.3); dormer(K, f, u, v, dir, across, H + (e + ov) * (across || v < -30 ? q : p), across || v < -30 ? q : p); }
  } else {
    const RUST = [150, 112, 98], ov = 0.6, p = 0.413, [w] = B.wings, at = (u, v) => H + p * (Math.min(-v, v + 13.1, u - w[0], w[1] - u) + ov); fortHipRoof(K, f, ...w, H, p, ov, RUST);
    for (const [u, v, dir] of SMITHY_VENTS) dormer(K, f, u, v, dir, 0, at(u, v), p, 0.42); for (const [u, v, top] of SMITHY_FLUES) chimney(K, f, u, v, at(u, v) - 0.5, top);
    const [u0, u1, v0, v1, h] = B.porch, P = (u, v, y) => fortP(f, u, v, y), n = [-f[2] * 0.3, 0.95, -f[3] * 0.3];   // the lean-to: brick, one slope of slate up to the house
    fortTBox(K.brk, f, u0, u1, v0, v1, -0.6, h, LMWS[3], [196, 160, 140], 'nsw'); fortTBox(K.brk, f, u0, u0, v0, v1, -0.6, h, LMWS[3], [196, 160, 140], 'w');
    for (const v of [v0, v1]) polyA(K.cap, [P(u0, v, h), P(u1, v, h), P(u1, v, h + 0.8)], hb('#84604f'), ...(v === v0 ? [f[3], 0, -f[2]] : [-f[3], 0, f[2]]));
    polyA(K.cap, [P(u0 - 0.3, v0 - 0.25, h - 0.02), P(u1, v0 - 0.25, h + 0.88), P(u1, v1 + 0.25, h + 0.88), P(u0 - 0.3, v1 + 0.25, h - 0.02)], hb('#8c8f8f'), ...n); polyA(K.cap, [P(u0 - 0.3, v0 - 0.25, h - 0.1), P(u1, v0 - 0.25, h + 0.8), P(u1, v1 + 0.25, h + 0.8), P(u0 - 0.3, v1 + 0.25, h - 0.1)], hb('#5d5a56'), ...n.map(t => -t));
    const c = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => lmW(f, u, v)); for (const [i, j] of [[0, 1], [0, 3], [3, 2]]) COL.add(...c[i], ...c[j], 0.15, 0);
  }
}
function fortClassicSide(K, B, side, inside) {
  const [ua, va, ub, vb, n, opt = {}] = side, { g, L } = fortSideFrame(B.f, [ua, va], [ub, vb], inside), H = opt.H || B.H, y0 = opt.y0 || 0, fl = opt.floors || B.floors || 2;
  // the ground floor GZ high, the upper ones FH; the windows scaled down with lower storeys
  const Y = B.col, WH = [242, 238, 228], GZ = B.gz || 4.4, FH = B.fh || 4.0, ks = Math.min(1, FH / 4.0), P = (u, v, y) => fortP(g, u, v, y), bay = L / Math.max(1, n), hG = [], hU = [], wins = [];
  const floorY = f => f === 0 ? 0 : GZ + 0.25 + (f - 1) * FH;
  for (let k = 0; k < n; k++) {
    const c = (k + 0.5) * bay;
    if (y0 < GZ) {
      if (opt.arcade != null) { const door = k === opt.arcade; hG.push({ vc: c, w: 1.3, ys: 2.7, ya: 4.0, sh: 'round', yb: door ? 0.35 : 0.9, door, arch: 1 }); }
      else if (k === opt.door) hG.push({ vc: c, w: 0.75, ys: GZ * 0.72, ya: GZ * 0.72, sh: 'rect', yb: 0.3, door: 1 });
      else hG.push({ vc: c, w: 0.62, ys: GZ * 0.693, ya: GZ * 0.693, sh: 'rect', yb: GZ * 0.227 });
    }
    for (let f = 1; f < fl; f++) { const yb = floorY(f) + 0.95 * ks, wh = (f === 2 ? 1.9 : 2.2) * ks; if (yb > y0) hU.push({ vc: c, w: 0.6, ys: yb + wh, ya: yb + wh, sh: 'rect', yb, f }); }
  }
  if (y0 < GZ) fortWallPlane(B.plain ? K.ren : K.rus, g, 0, 1, -0.02, L + 0.02, -0.3, GZ, hG, B.plain ? LMWS[1] : FTS[5], Y);
  // a plain front has rusticated quoins at its ends instead (1. Oficieru iela 8)
  if (B.plain && y0 === 0) for (const v of [0.6, L - 0.6]) fortTBox(K.rus, g, 0, 0.08, v - 0.6, v + 0.6, -0.3, H - 0.6, FTS[5], sh(Y, 1.04), 'ensw');
  // one band of wall per storey: fortWallPlane cuts one row of openings at a time
  const cuts = [Math.max(GZ, y0)]; for (let f = 2; f < fl; f++) if (floorY(f) > cuts[cuts.length - 1]) cuts.push(floorY(f)); cuts.push(H);
  for (let i = 0; i < cuts.length - 1; i++) fortWallPlane(K.ren, g, 0, 1, -0.02, L + 0.02, cuts[i], cuts[i + 1], hU.filter(o => o.yb >= cuts[i] && o.ys <= cuts[i + 1]), LMWS[1], Y);
  for (const o of [...hG, ...hU]) {
    const a = o.vc - o.w, b = o.vc + o.w, top = o.ys;
    if (o.arch) {
      // arcade: reveals, the arch soffit, a white archivolt and impost blocks; glazing or the door set back
      fortArchRing(K.ren, g, 0, -0.45, 1, o, o, LMWS[1], sh(Y, 0.85), 14);
      for (const s of [-1, 1]) fortTBox(K.ren, g, -0.45, 0, o.vc + s * o.w, o.vc + s * o.w, o.yb, o.ys, LMWS[1], sh(Y, 0.85), s < 0 ? 's' : 'n');
      fortTBox(K.ren, g, -0.45, 0, a, b, o.yb, o.yb, LMWS[1], sh(Y, 0.95), 't'); fortTBox(K.ren, g, -0.46, -0.45, a, b, o.yb, o.ya, LMWS[1], sh(Y, 0.92), 'e');   // sill, back of the recess
      fortArchRing(K.ren, g, 0.1, 0, 1, o, { vc: o.vc, w: o.w + 0.3, ys: o.ys, ya: o.ya + 0.3, sh: 'round' }, LMWS[1], WH, 14);
      for (const s of [-1, 1]) fortTBox(K.ren, g, 0, 0.14, o.vc + s * (o.w + 0.15) - 0.25, o.vc + s * (o.w + 0.15) + 0.25, o.ys - 0.25, o.ys, LMWS[1], WH, 'enst');
      fortTile(K.det, g, -0.44, 1, a + 0.15, b - 0.15, o.yb, o.ys, o.door ? FTT.door : FTT.cwin);
      continue;
    }
    fortTile(K.det, g, -0.2, 1, a, b, o.yb, top, o.door ? FTT.door : FTT.cwin);
    for (const s of [-1, 1]) fortTBox(K.ren, g, -0.2, 0, o.vc + s * o.w, o.vc + s * o.w, o.yb, top, LMWS[1], sh(Y, 0.85), s < 0 ? 's' : 'n');
    fortTBox(K.ren, g, -0.2, 0, a, b, top, top, LMWS[1], sh(Y, 0.8), 'b');
    if (o.door) {   // a white hood with a small pediment over the door, and a step
      fortTBox(K.ren, g, 0, 0.35, a - 0.3, b + 0.3, top + 0.12, top + 0.3, LMWS[1], WH, 'enstb');
      const A = P(0.3, a - 0.3, top + 0.3), B2 = P(0.3, b + 0.3, top + 0.3), T = P(0.3, o.vc, top + 0.95);
      K.ren.q(A, B2, T, T, [g[2], 0, g[3]], [0, 0, 1, 0, 0.5, 0.4, 0.5, 0.4], WH);
      for (const s of [-1, 1]) { const E = P(0.3, o.vc + s * (o.w + 0.3), top + 0.3), E0 = P(0, o.vc + s * (o.w + 0.3), top + 0.3), T0 = P(0, o.vc, top + 0.95);
        K.ren.q(E, T, T0, E0, [s * -g[3] * 0.6, 0.8, s * g[2] * 0.6], [0, 0, 1, 0, 1, 0.3, 0, 0.3], sh(WH, 0.9)); }
      fortTBox(K.gra, g, 0, 0.6, a - 0.25, b + 0.25, -0.3, 0.3, FTS[1], [168, 164, 158], 'enstw');
      continue;
    }
    fortTBox(K.ren, g, 0, 0.12, a - 0.08, b + 0.08, o.yb - 0.1, o.yb, LMWS[1], WH, 'etb');                     // sill
    if (!o.f && !B.plain) fortTBox(K.ren, g, 0, 0.12, o.vc - 0.2, o.vc + 0.2, top, top + 0.55, LMWS[1], WH, 'enst');   // keystone in the rustication
    else {                                                                                                   // white surround and a small cornice
      for (const s of [-1, 1]) fortTBox(K.ren, g, 0, 0.08, o.vc + s * (o.w + 0.09) - 0.09, o.vc + s * (o.w + 0.09) + 0.09, o.yb, top + 0.15, LMWS[1], WH, 'ens');
      fortTBox(K.ren, g, 0, 0.08, a - 0.18, b + 0.18, top, top + 0.15, LMWS[1], WH, 'ens');
      if (o.f === 1) fortTBox(K.ren, g, 0, 0.2, a - 0.3, b + 0.3, top + 0.32, top + 0.48, LMWS[1], WH, 'enstb');
    }
  }
  if (y0 < GZ) fortTBox(K.ren, g, 0, 0.12, -0.05, L + 0.05, GZ, GZ + 0.25, LMWS[1], WH, 'enstb');
  if (fl === 3) fortTBox(K.ren, g, 0, 0.08, -0.05, L + 0.05, floorY(2) - 0.05, floorY(2) + 0.15, LMWS[1], WH, 'enstb');
  fortTBox(K.ren, g, 0, 0.08, -0.05, L + 0.05, H - 0.75, H - 0.6, LMWS[1], WH, 'ensb');
  fortTBox(K.ren, g, 0, 0.42, -0.4, L + 0.4, H - 0.6, H, LMWS[1], WH, 'enswb');
  if (y0 === 0) { fortTBox(K.gra, g, 0, 0.1, -0.05, L + 0.05, -0.3, 0.35, FTS[1], [150, 146, 140], 'et'); COL.add(...lmW(g, 0.15, 0), ...lmW(g, 0.15, L), 0.2, 0); }
}
function fortClassic(K, B) {
  const f = B.f, cu = B.wings[0];
  for (const side of B.sides) {
    const w = B.wings.slice().reverse().find(w => Math.min(side[0], side[2]) >= w[0] - 0.01 && Math.max(side[0], side[2]) <= w[1] + 0.01 && Math.min(side[1], side[3]) >= w[2] - 0.01 && Math.max(side[1], side[3]) <= w[3] + 0.01) || cu;
    // the inside of the short return faces of the risalit is behind them, towards the main block
    const ins = side[0] === side[2] && Math.abs(side[1] - side[3]) < 2 ? [side[0] + (side[0] < (w[0] + w[1]) / 2 ? 1 : -1), -2] : [(w[0] + w[1]) / 2, (w[2] + w[3]) / 2];
    fortClassicSide(K, B, side, ins);
  }
  for (const [u0, u1, v0, v1, y] of B.roofs) {
    const rise = fortHipRoof(K, f, u0, u1, v0, v1, y, 0.45, 0.45);
    // white chimneys on the ridge
    const vm = (v0 + v1) / 2, long = u1 - u0 > v1 - v0;
    if (long) for (let u = u0 + 9; u < u1 - 8; u += 12.5) { lmBoxL(K.cap, f, u - 0.45, u + 0.45, vm - 0.4, vm + 0.4, y + rise - 0.6, y + rise + 1.1, hb('#ece8de')); lmBoxL(K.cap, f, u - 0.6, u + 0.6, vm - 0.55, vm + 0.55, y + rise + 1.1, y + rise + 1.25, hb('#cfcac0')); }
  }
  if (B.steps) { const [u0, u1, v0, v1] = B.steps; for (let k = 0; k < 3; k++) fortTBox(K.gra, f, u0 - k * 0.3, u1 + k * 0.3, v0, v1 - k * 0.6, 0, 0.45 - k * 0.15, FTS[1], [160, 156, 150]); }
}
/* Since its restoration the Commandant's house is the Latgale regional administration of the State Police (OSM:
   amenity=police at Komandanta iela 7): metal letters VALSTS POLICIJA over the arcade, a plate by the door, flags on
   the lawn, the railing along the front with its gap at the path to the door, and the police car park behind the
   house (OSM amenity=parking, 110 × 34 m) with service and private cars. Frame as FORT_CLASSIC 'kom'. */
function fortCar(G, x, z, dx, dz, col, police, seed) {
  // a static car (src/world/cars.js, none drawn now): nose along (dx, dz), the paint tinted per instance; the
  // police car takes the liveried model. G is kept in the signature for the callers (the squares draw through here too)
  const kind = police ? 0 : Math.floor(hash(x * 3.17 + z * 7.31 + (seed || 0)) * 3);
  addStaticCar(x, z, Math.atan2(-dz, dx), kind, col, police);
}
function fortPolice(K) {
  const B = FORT_CLASSIC.find(b => b.key === 'kom'); if (!B) return; const f = B.f, P = (u, v, y) => fortP(f, u, v, y);
  // letters and the plate on the front of the centre (the front of the risalit is the plane v = 0.9, facing +v)
  const g = [...lmW(f, 0, 0.9), -f[3], f[2]];   // u' = v - 0.9 out of the wall, v' = -u along it
  standing(floorOf(B), () => { fortTile(K.cut, g, 0.06, 1, -61.6, -50.7, 4.74, 5.32, FTT.policija); fortTile(K.det, g, 0.03, 1, -54.2, -53.6, 1.3, 2.1, FTT.polplate); });   // the plate on the pier left of the door
  for (const u of [47.5, 64.8]) { const w = lmW(f, u, 10.5); standPost(w[0], w[1], { kind: 'flag', h: 8.7, r: 0.08 }, ({ plain: G }) => lmFlag(G, w[0], w[1], 0, 8.5, [f[2], f[3]], 1.9)); }
  // railing along the front, open opposite the door
  const BLK = hb('#24272a');
  for (const [u0, u1] of [[3.4, 51.7], [58.5, 108.6]]) {
    const v = 18; lmBar(K.cap, P(u0, v, 1.15), P(u1, v, 1.15), 0.05, BLK); lmBar(K.cap, P(u0, v, 0.15), P(u1, v, 0.15), 0.05, BLK);
    for (let u = u0; u <= u1 + 0.01; u += 0.18) { const post = Math.abs((u - u0) % 2.52) < 0.09; lmBar(K.cap, P(u, v, 0), P(u, v, post ? 1.3 : 1.15), post ? 0.09 : 0.025, BLK); }
    for (let a = u0, n = Math.ceil((u1 - u0) / 3); a < u1 - 1e-6; a += (u1 - u0) / n) {   // a fence the body climbs over (src/world/climb-tags.mjs), its top over the ground
      const A = lmW(f, a, v), Bq = lmW(f, Math.min(u1, a + (u1 - u0) / n), v);
      wallSegment(A[0], A[1], Bq[0], Bq[1], 0.1, Math.max(terrainH(A[0], A[1]), terrainH(Bq[0], Bq[1])) + 1.3, -Infinity, WALL_TAG);
    }
  }
}
function fortBuildings(K) { rothko(K); for (const B of FORT_BLD) standing(floorOf(B), () => fortArsenal(K, B)); for (const B of FORT_CLASSIC) standing(floorOf(B), () => fortClassic(K, B)); fortPolice(K); }

export { fortBuildings, fortCar };
