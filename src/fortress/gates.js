import { FTT, PHOTO_M } from './textures.js';
import { BRIDGE, FS, fortStops, gateLevel, landY, quayAt } from './works.mjs';
import { fortArchRing, fortCourse, fortCurve, fortFan, fortMould, fortP, fortReveal, fortStone, fortTBox, fortTile, fortVoussoirs, fortWallPlane, stoneUV } from './parts.js';
import { standing } from './stand.js';
import { lmBar, lmLathe } from '../landmarks/helpers.js';
import { lmW } from '../landmarks/core.js';
import { wallSegment } from '../buildings/roofs.js';
import { polyA } from '../core/geometry.js';
import { hash, hb, sh } from '../core/util.js';

/* ---- the gates ----
   Each stands where the lidar has it, on the level of its passage and to the heights the lidar measured (GATES of
   works.mjs); what it looks like is taken from street photographs (Mapillary, 2020–2025): the Nicholas gate of 1833 with its
   pointed arch, granite piers and eagle, the Egyptian portal of the Michael gate, the worn brick of the Alexander gate, the
   posterns. In the frame of a gate u runs from the field into the town, v across, y over the floor of the passage. */
const SB = PHOTO_M.fort_brick, SR = PHOTO_M.fort_stone, SC = PHOTO_M.fort_cobble, SP = PHOTO_M.fort_planks;
const IRON = hb('#26282b'), DARK = hb('#17181a'), ZINC = hb('#8f9aa3'), WHITE = [232, 227, 216];
const yOf = g => { const y0 = gateLevel(g, 0); return u => gateLevel(g, u) - y0; };

/* A passage from u0 to u1: its walls and its vault in brick, following the slope of its floor. ribs: [u] of the arches that
   stand out of it, their feet in granite. */
function passage(K, g, u0, u1, [pw, ys, rise], wall, vault, ribs = []) {
  const f = g.f, dy = yOf(g), h = { vc: 0, w: pw, ys, ya: ys + rise, sh: 'round' }, C = fortCurve(h), n = Math.max(1, Math.ceil((u1 - u0) / 3)), m = 14, V = (nv, ny) => [-f[3] * nv, ny, f[2] * nv];
  for (let i = 0; i < n; i++) {
    const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n, ya = dy(a), yb = dy(b);
    for (const s of [-1, 1]) K.brk.q(fortP(f, a, s * pw, ya - 0.3), fortP(f, b, s * pw, yb - 0.3), fortP(f, b, s * pw, yb + ys), fortP(f, a, s * pw, ya + ys), V(-s, 0), [a / SB, -0.3 / SB, b / SB, -0.3 / SB, b / SB, ys / SB, a / SB, ys / SB], wall);
    for (let k = 0; k < m; k++) { const p = C.at(k / m), q = C.at((k + 1) / m), l0 = (ys + k * C.len / m) / SB, l1 = (ys + (k + 1) * C.len / m) / SB; K.brk.q(fortP(f, a, p[0], ya + p[1]), fortP(f, b, p[0], yb + p[1]), fortP(f, b, q[0], yb + q[1]), fortP(f, a, q[0], ya + q[1]), V(-(p[2] + q[2]) / 2, -(p[3] + q[3]) / 2), [a / SB, l0, b / SB, l0, b / SB, l1, a / SB, l1], sh(vault, 0.92 - 0.12 * Math.sin(Math.PI * (k + 0.5) / m))); }
  }
  for (const u of ribs) {
    const w = 0.36, d = 0.2, y = dy(u);
    for (const s of [-1, 1]) { const a = s > 0 ? pw - d : -pw, b = s > 0 ? pw : -pw + d; for (let k = 0; k < 4; k++) fortStone(K.ash, f, u - w, u + w, a, b, y + k * 0.48, y + k * 0.48 + 0.472, [168, 170, 172], s > 0 ? 'wen' : 'wes'); fortTBox(K.brk, f, u - w, u + w, a, b, y + 1.92, y + ys, SB, wall, s > 0 ? 'wen' : 'wes'); }
    for (const o of [-1, 1]) fortArchRing(K.brk, f, u + o * w, u, o, { vc: 0, w: pw - d, ys: y + ys, ya: y + ys + rise - d, sh: 'round' }, { vc: 0, w: pw, ys: y + ys, ya: y + ys + rise, sh: 'round' }, SB, sh(vault, 0.95), 14);
  }
}
// the floor from u0 to u1 between v0 and v1, up over the ground, in steps that follow its slope
function floor(B, g, u0, u1, v0, v1, up, S, col) {
  const f = g.f, dy = yOf(g), n = Math.max(1, Math.ceil((u1 - u0) / 2));
  for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n, P = (u, v) => fortP(f, u, v, dy(u) + up), t = (u, v) => { const w = lmW(f, u, v); return [w[0] / S, w[1] / S]; }; B.q(P(a, v0), P(b, v0), P(b, v1), P(a, v1), [0, 1, 0], [...t(a, v0), ...t(b, v0), ...t(b, v1), ...t(a, v1)], col); }
}
// dressed stones up a corner of the façade, long and short in turn: from the corner v (s: which side the wall lies on, ±1)
function quoins(B, f, up, out, v, s, y0, y1, col, long = 1.15, short = 0.7, H = 0.42) {
  const n = Math.round((y1 - y0) / H), d = 0.07;
  for (let k = 0; k < n; k++) { const l = k % 2 ? long : short, a = Math.min(v - s * 0.06, v + s * l), b = Math.max(v - s * 0.06, v + s * l), p = y0 + (y1 - y0) * k / n, q = y0 + (y1 - y0) * (k + 1) / n; fortStone(B, f, Math.min(up + out * d, up - out * 0.5), Math.max(up + out * d, up - out * 0.5), a, b, p + 0.005, q - 0.005, sh(col, 0.92 + 0.16 * hash(k * 7 + v)), (out < 0 ? 'w' : 'e') + (s > 0 ? 'ns' : 'ns') + 'tb', k * 3.7 + Math.abs(v)); }
}
const bricks = (w, h, s) => [s * 0.13, s * 0.29, s * 0.13 + w / SB, s * 0.29, s * 0.13 + w / SB, s * 0.29 + h / SB, s * 0.13, s * 0.29 + h / SB];

/* ---- the Nicholas gate, 1833: the main one, from the Daugava ---- */
const GRAN = [166, 169, 174], ROUGH = [150, 153, 158], ROSE = [250, 242, 238];
function nicholasField(K, g) {
  const f = g.f, up = -g.a, O = -1, G = K.cap, R = 0.42, CP = 0.2, mid = up - CP;   // R: how deep the brick field with the door lies behind the façade, CP: how far its middle stands out
  // the foot in the moat: fieldstone between the corner stones
  fortWallPlane(K.rub, f, up + 0.02, O, -10, 10, -4.6, 0.05, [], SR, [255, 255, 255]);
  // the brick: beside the piers, over them, above the string course
  const arch = { vc: 0, w: 2.55, ys: 3.05, ya: 5.45, sh: 'pointed', yb: 3.05 }, VW = 6.9, win = s => ({ vc: s * VW, w: 0.7, ys: 3.25, ya: 4.36, sh: 'pointed', yb: 3.12 }), port = s => ({ vc: s * VW, w: 0.62, ys: 2.3, ya: 2.3, sh: 'rect', yb: 1.62 }), slit = (s, d) => ({ vc: s * VW + d, w: 0.13, ys: 2.12, ya: 2.12, sh: 'rect', yb: 1.42 }), SLIT = 1.52;
  for (const s of [-1, 1]) { const a = s > 0 ? 4.85 : -10, b = s > 0 ? 10 : -4.85; fortWallPlane(K.brk, f, up, O, a, b, 0, 3.05, [port(s), slit(s, -SLIT), slit(s, SLIT)], SB, ROSE); fortWallPlane(K.brk, f, up, O, a, b, 3.05, 6.2, [win(s)], SB, ROSE); fortTBox(K.brk, f, mid, up, s * 4.85, s * 4.85, 3.05, 6.2, SB, ROSE, s > 0 ? 's' : 'n'); }
  fortWallPlane(K.brk, f, mid, O, -4.85, 4.85, 3.05, 6.2, [arch], SB, ROSE);
  // the field with the door in a round arch, a niche over it, its foot of granite
  const door = { vc: 0, w: g.pw, ys: g.ys, ya: g.ys + g.rise, sh: 'round', yb: 0 }, niche = { vc: 0, w: 0.3, ys: 5.12, ya: 5.12, sh: 'rect', yb: 4.62 }, FIELD = [255, 214, 190];
  fortWallPlane(K.brk, f, up + R, O, -2.62, 2.62, 0, 4.4, [door], SB, FIELD); fortWallPlane(K.brk, f, up + R, O, -2.62, 2.62, 4.4, 5.45, [niche], SB, FIELD);
  fortReveal(K.brk, f, up + R, O, niche, 0.14, SB, FIELD, u => fortTBox(K.brk, f, u, u, -0.3, 0.3, 4.62, 5.12, SB, sh(FIELD, 0.8), 'w')); fortTBox(K.brk, f, up + R - 0.06, up + R, -0.4, 0.4, 4.54, 4.62, SB, FIELD, 'wnstb');
  fortVoussoirs(K.brk, f, up + R, O, door, 40, [0.3], [0.015], 0.02, [250, 204, 178], bricks, 0.01);
  for (const s of [-1, 1]) fortTBox(K.ash, f, up + R - 0.06, up + R + 0.3, s > 0 ? g.pw : -2.6, s > 0 ? 2.6 : -g.pw, -0.1, 0.52, 2, GRAN, 'wt' + (s > 0 ? 'n' : 's'));
  // the great arch: wedges of rough and smooth granite in turn, long and short, on piers of rough blocks
  fortVoussoirs(K.ash, f, mid, O, arch, 19, [0.8, 0.62], [0.15, 0.09], R + CP, GRAN);
  for (const s of [-1, 1]) {
    const a = s > 0 ? 2.55 : -4.85, b = s > 0 ? 4.85 : -2.55, side = s > 0 ? 'n' : 's';
    fortTBox(K.ash, f, up - 0.29, up, a + 0.01, b - 0.01, 0.3, 2.72, 3, [70, 72, 76], 'wns'); fortTBox(K.ash, f, up - 0.32, up + R, s * 2.55, s * 2.55, 0.42, 2.72, 2, GRAN, side);
    for (let r = 0; r < 7; r++) { const y = 0.42 + r * 2.3 / 7, J = r % 2 ? [0, 0.24, 0.72, 1] : [0, 0.48, 1]; for (let k = 0; k + 1 < J.length; k++) { const v = [a + (b - a) * J[k], a + (b - a) * J[k + 1]]; fortStone(K.ash, f, up - 0.34 - 0.03 * hash(r * 5 + k * 3 + s), up - 0.2, v[0] + 0.012, v[1] - 0.012, y + 0.012, y + 2.3 / 7 - 0.012, sh(ROUGH, 0.9 + 0.2 * hash(r * 3 + k * 7 + s)), 'wnstb'); } }
    fortCourse(K.ash, f, up, O, a - 0.05, b + 0.05, -0.2, 0.42, 0.42, 1.2, [188, 190, 192]);
    // the string course breaks forward over the piers
    const prof = (d, k = 1) => [[d, 2.72], [d + 0.05 * k, 2.8], [d + 0.16 * k, 2.86], [d + 0.2 * k, 3.0], [d + 0.2 * k, 3.05], [d, 3.1]];
    fortMould(K.ash, f, up, O, a - 0.12, b + 0.12, prof(0.32), [176, 180, 186]); fortMould(K.ash, f, up, O, s > 0 ? 4.97 : -10.12, s > 0 ? 10.12 : -4.97, prof(0.05), [176, 180, 186]);
    quoins(K.ash, f, up, O, s * 10, -s, -4.6, 2.72, GRAN); quoins(K.ash, f, up, O, s * 10, -s, 3.1, 5.55, GRAN);
    // the window over it: a pointed ring of smooth stones, a grille
    const W = win(s), IR = u => { polyA(G, [[-W.w, W.yb], [W.w, W.yb], [W.w, W.ya], [-W.w, W.ya]].map(([v, y]) => fortP(f, u + 0.5, W.vc + v, y)), DARK, -f[2], 0, -f[3]); for (let k = -3; k < 4; k++) lmBar(G, fortP(f, u, W.vc + k * 0.18, W.yb), fortP(f, u, W.vc + k * 0.18, W.ya), 0.028, IRON); for (const y of [3.4, 3.8]) lmBar(G, fortP(f, u, W.vc - W.w, y), fortP(f, u, W.vc + W.w, y), 0.03, IRON); };
    fortVoussoirs(K.ash, f, up, O, W, 11, [0.62], [0.08, 0.075], 0.05, GRAN); fortReveal(K.brk, f, up, O, W, 0.3, SB, ROSE, IR);
    // the gun port: a stone frame under a lintel of wedges, its cheeks closing in; a loophole in a frame of its own on either side
    const E = port(s), P = (d, v, y) => fortP(f, up + d, E.vc + v, y), FR = [182, 186, 190];
    for (const [v0, v1, y0, y1] of [[-0.86, 0.86, 1.32, 1.62], [-0.86, -0.62, 1.62, 2.3], [0.62, 0.86, 1.62, 2.3]]) fortStone(K.ash, f, up - 0.05, up, E.vc + v0, E.vc + v1, y0, y1, FR, 'wnstb');
    [-0.86, -0.42, -0.16, 0.16, 0.42, 0.86].forEach((v, k, V) => { if (k === 5) return; const m = k === 2, p = up - (m ? 0.12 : 0.07), v1 = V[k + 1], e = m ? 0.05 : 0, A = [[v + (v < 0 ? 0.06 : 0) * (k > 0), 2.3 - (m ? 0.06 : 0)], [v1 - (v1 > 0 ? 0.06 : 0) * (k < 4), 2.3 - (m ? 0.06 : 0)], [v1 + e, m ? 2.86 : 2.72], [v - e, m ? 2.86 : 2.72]].map(([q, y]) => fortP(f, p, E.vc + q, y)); K.ash.q(...A, [-f[2], 0, -f[3]], stoneUV(v1 - v, 0.45, k * 3.3 + s), sh(FR, 0.94 + 0.05 * k)); });
    const c = [138, 140, 142], q = (A, B, C, D, n) => K.ash.q(A, B, C, D, [f[2] * n[0] - f[3] * n[1], n[2], f[3] * n[0] + f[2] * n[1]], stoneUV(0.7, 0.6, 3.3 + s), c);
    q(P(0, -0.62, 1.62), P(0, 0.62, 1.62), P(0.7, 0.24, 1.76), P(0.7, -0.24, 1.76), [-0.3, 0, 0.95]); q(P(0, -0.62, 2.3), P(0, 0.62, 2.3), P(0.7, 0.24, 2.08), P(0.7, -0.24, 2.08), [-0.3, 0, -0.95]);
    q(P(0, -0.62, 1.62), P(0, -0.62, 2.3), P(0.7, -0.24, 2.08), P(0.7, -0.24, 1.76), [-0.5, 0.86, 0]); q(P(0, 0.62, 1.62), P(0, 0.62, 2.3), P(0.7, 0.24, 2.08), P(0.7, 0.24, 1.76), [-0.5, -0.86, 0]);
    polyA(G, [P(0.7, -0.24, 1.76), P(0.7, 0.24, 1.76), P(0.7, 0.24, 2.08), P(0.7, -0.24, 2.08)], DARK, -f[2], 0, -f[3]);
    for (const d of [-SLIT, SLIT]) { const H = slit(s, d); for (const [v0, v1, y0, y1] of [[-0.27, 0.27, 1.22, 1.42], [-0.27, 0.27, 2.12, 2.32], [-0.27, -0.13, 1.42, 2.12], [0.13, 0.27, 1.42, 2.12]]) fortStone(K.ash, f, up - 0.035, up, H.vc + v0, H.vc + v1, y0, y1, FR, 'wnstb');
      fortReveal(K.ash, f, up, O, H, 0.3, 2, c, u => polyA(G, [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a2, b2]) => fortP(f, u, H.vc + a2 * H.w, b2 ? H.ys : H.yb)), DARK, -f[2], 0, -f[3])); }
    // the parapet beside the attic: a cornice, panels of stone, sheet metal on top
    const p0 = s > 0 ? 4.9 : -10.1, p1 = s > 0 ? 10.1 : -4.9;
    fortMould(K.ash, f, up, O, p0, p1, [[0.02, 5.55], [0.08, 5.62], [0.22, 5.72], [0.26, 5.86], [0.26, 5.92], [0.04, 5.97]], [172, 176, 182]);
    fortCourse(K.ash, f, up, O, p0, p1, 5.97, 6.55, 0.05, 1.3, GRAN); fortTBox(K.ash, f, up - 0.05, up + 1.05, s * 10.1, s * 10.1, 4.2, 6.55, 1.5, GRAN, s > 0 ? 's' : 'n');
    fortTBox(K.roof, f, up - 0.2, up + 1.15, p0 - (s < 0 ? 0.1 : 0), p1 + (s > 0 ? 0.1 : 0), 6.55, 6.68, 2.2, [176, 188, 200]);
    fortTBox(K.brk, f, up + 1.05, up + 1.05, p0, p1, 5, 6.55, SB, [222, 206, 200], 'e');
    fortTile(K.cut, f, mid - 0.1, O, s * 3.3, s * 4.2, 3.95, 5.85, FTT.halberd);
  }
  // the attic: a frieze with the name, small arches on brackets under a cornice, two blocks one over the other with the eagle
  fortMould(K.ash, f, mid, O, -4.95, 4.95, [[0.02, 6.08], [0.1, 6.16], [0.12, 6.28], [0.04, 6.32]], [172, 176, 182]);
  fortTBox(K.ash, f, mid - 0.04, up + 1.2, -4.9, 4.9, 6.3, 7.2, 2, [138, 142, 148], 'wns'); fortTile(K.cut, f, mid - 0.055, O, -1.5, 1.5, 6.36, 6.62, FTT.nikname);
  for (let k = 0; k <= 18; k++) { const v = -4.5 + k * 0.5; fortStone(K.ash, f, mid - 0.24, mid - 0.04, v - 0.07, v + 0.07, 6.7, 6.95, [178, 182, 188], 'wnsb');
    if (k < 18) { const N = [-f[2], 0, -f[3]], at = t => { const a = Math.PI * t; return [v + 0.25 - 0.18 * Math.cos(a), 6.93 + 0.16 * Math.sin(a)]; }; for (let i = 0; i < 4; i++) { const p = at(i / 4), r = at((i + 1) / 4), F = u => ([x, y]) => fortP(f, u, x, y), w = F(mid - 0.24), n = F(mid - 0.04); K.ash.q(w(p), w(r), w([r[0], 7.12]), w([p[0], 7.12]), N, [0.1, 0.1, 0.13, 0.1, 0.13, 0.18, 0.1, 0.18], [168, 172, 178]); K.ash.q(w(p), w(r), n(r), n(p), [0, -1, 0], [0.1, 0.1, 0.13, 0.1, 0.13, 0.18, 0.1, 0.18], [104, 107, 112]); }
      for (const [a, b] of [[v, v + 0.07], [v + 0.43, v + 0.5]]) K.ash.q(fortP(f, mid - 0.24, a, 6.93), fortP(f, mid - 0.24, b, 6.93), fortP(f, mid - 0.24, b, 7.12), fortP(f, mid - 0.24, a, 7.12), N, [0.1, 0.1, 0.13, 0.1, 0.13, 0.18, 0.1, 0.18], [168, 172, 178]); } }
  fortMould(K.ash, f, mid, O, -5.05, 5.05, [[0.24, 7.1], [0.34, 7.14], [0.42, 7.24], [0.42, 7.34], [0.05, 7.4]], [168, 172, 178]);
  fortCourse(K.ash, f, mid, O, -4.3, 4.3, 7.36, 7.86, 0.02, 1.5, [176, 180, 186]); fortTBox(K.ash, f, mid, up + 1, -4.3, 4.3, 7.2, 7.86, 2, [160, 164, 170], 'nse'); fortTBox(K.roof, f, mid - 0.14, up + 1.12, -4.45, 4.45, 7.86, 7.94, 2.2, [170, 182, 194]);
  fortCourse(K.ash, f, mid, O, -1.95, 1.95, 7.94, 8.5, 0.0, 1.3, [176, 180, 186]); fortTBox(K.ash, f, mid, up + 0.8, -1.95, 1.95, 7.94, 8.5, 2, [160, 164, 170], 'nse'); fortTBox(K.roof, f, mid - 0.1, up + 0.9, -2.05, 2.05, 8.5, 8.57, 2.2, [170, 182, 194]);
  fortTBox(K.brk, f, up + 1.2, up + 1.2, -4.9, 4.9, 5, 7.2, SB, [222, 206, 200], 'e');
  for (const d of [0.12, 0.16, 0.2]) fortTile(K.cut, f, mid - d, O, -1.6, 1.6, 7.42, 8.62, FTT.eagle);
  // the railing on the roof behind
  const rail = (u0, v0, u1, v1) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 1.6)), y = 6.55, at = (t, h) => fortP(f, u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y + h); for (let k = 0; k <= n; k++) lmBar(G, at(k / n, -0.3), at(k / n, 1.05), 0.05, IRON); for (const h of [0.18, 0.86, 1.05]) lmBar(G, at(0, h), at(1, h), 0.045, IRON); const m = Math.round(L / 0.2); for (let k = 1; k < m; k++) lmBar(G, at(k / m, 0.18), at(k / m, 0.86), 0.016, IRON); };
  for (const s of [-1, 1]) { rail(up + 1.6, s * 10, up + 1.6, s * 5.2); rail(up + 1.6, s * 5.2, up + 2.6, s * 5.2); }
}
function nicholasTown(K, g) {
  const f = g.f, up = g.a2, O = 1, G = K.cap, [, hw, ys, rise] = g.hall, RED = [246, 236, 232], arch = { vc: 0, w: hw, ys, ya: ys + rise, sh: 'round', yb: 0 }, BAND = [3.26, 3.44], N = [f[2], 0, f[3]];
  /* in each bay beside the passage a door between two windows, over the string course a pointed light over each of them
     (half width, foot of the opening below, foot and top of the light) */
  const BAY = [[-1.2, 0.36, 1.05], [0, 0.56, 0.42], [1.2, 0.36, 1.05]], low = (s, [d, w, y]) => ({ vc: s * 6.5 + d, w, ys: 3.2, ya: 3.2, sh: 'rect', yb: y }), light = (s, [d, w]) => ({ vc: s * 6.5 + d, w: w * 0.95, ys: 3.46 + (d ? 0.12 : 0.22), ya: d ? 4.12 : 4.62, sh: 'pointed', yb: 3.46 });
  const H0 = [{ ...arch, ys: 3.26, ya: 3.26, sh: 'rect' }], H1 = [arch]; for (const s of [-1, 1]) for (const b of BAY) { H0.push(low(s, b)); H1.push(light(s, b)); }
  fortWallPlane(K.brk, f, up, O, -9.8, 9.8, 0, 3.26, ys < 3.26 ? H0.map(h => (h.vc ? h : { ...arch })) : H0, SB, RED); fortWallPlane(K.brk, f, up, O, -9.8, 9.8, 3.26, 6.15, H1, SB, RED);
  fortCourse(K.ash, f, up, O, -9.86, -hw, -0.4, 0.45, 0.07, 1.4, [176, 176, 174]); fortCourse(K.ash, f, up, O, hw, 9.86, -0.4, 0.45, 0.07, 1.4, [176, 176, 174]);
  // white stone: the ring of the passage and of the blind arches beside it, their keystones, the string course from one to the other
  const ring = (h, w, d) => { const o = { ...h, w: h.w + w, ya: h.ya + w }; fortArchRing(K.ren, f, up + d, up - 0.3, O, h, o, 2, WHITE, 18);
    const y = h.ya - 0.06, e = 5.72, k = (a, b, y0, y1, d1) => { const P = u => [[-a, y0], [a, y0], [b, y1], [-b, y1]].map(([v, q]) => fortP(f, u, h.vc + v, q)), A = P(up + d1), B = P(up); K.ren.q(...A, N, [0, 0, 0.2, 0, 0.2, 0.3, 0, 0.3], WHITE); for (const [i, j, n] of [[1, 2, 1], [3, 0, -1]]) K.ren.q(A[i], A[j], B[j], B[i], [-f[3] * n, 0, f[2] * n], [0, 0, 0.3, 0, 0.3, 0.1, 0, 0.1], sh(WHITE, 0.9)); }; k(0.17, 0.32, y, e, d + 0.1); };
  ring(arch, 0.36, 0.1);
  const band = (s, a, b) => { const v0 = Math.min(s * a, s * b), v1 = Math.max(s * a, s * b); fortTBox(K.ren, f, up, up + 0.09, v0, v1, BAND[0], BAND[1] - 0.05, 2, WHITE, 'ensb'); fortTBox(K.ren, f, up, up + 0.14, v0, v1, BAND[1] - 0.05, BAND[1] + 0.02, 2, WHITE, 'ensbt'); };
  for (const s of [-1, 1]) {
    ring({ vc: s * 6.5, w: 2.15, ys: 3.46, ya: 5.35, sh: 'round' }, 0.3, 0.08); band(s, hw + 0.02, 9.86);
    for (const b of BAY) {
      const d = b[0], h = low(s, b), a = light(s, b), glass = hb('#39434b'), leaf = hb('#4c565c'), C2 = d ? hb('#8d8a80') : hb('#5d676c'), bar = (u, v0, y0, v1, y1, w, c) => lmBar(G, fortP(f, u, h.vc + v0, y0), fortP(f, u, h.vc + v1, y1), w, c);
      fortReveal(K.brk, f, up, O, h, 0.26, SB, RED, u => { polyA(G, [[-h.w, h.yb], [h.w, h.yb], [h.w, h.ys], [-h.w, h.ys]].map(([v, y]) => fortP(f, u, h.vc + v, y)), d ? glass : leaf, ...N);
        if (d) { for (const v of [-h.w + 0.03, 0, h.w - 0.03]) bar(u + 0.02, v, h.yb, v, h.ys, 0.06, C2); for (const y of [h.yb + 0.03, 1.72, 2.46]) bar(u + 0.02, -h.w, y, h.w, y, 0.05, C2); }
        else { for (const v of [-h.w + 0.05, 0, h.w - 0.05]) bar(u + 0.02, v, h.yb, v, h.ys, 0.09, C2); for (const y of [0.55, 1.7, 3.0]) bar(u + 0.02, -h.w, y, h.w, y, 0.09, C2); for (const q of [-1, 1]) for (const y of [1.12, 2.35]) for (const [i, j] of [[-0.14, 0], [0, 0.24], [0.14, 0], [0, -0.24]].map((p, k, L) => [p, L[(k + 1) % 4]])) bar(u + 0.02, q * h.w / 2 + i[0], y + i[1], q * h.w / 2 + j[0], y + j[1], 0.03, C2); } });
      const C = fortCurve(a), T = [[a.vc - a.w, a.yb], [a.vc + a.w, a.yb]]; for (let k = 8; k >= 0; k--) { const p = C.at(k / 8); T.push([p[0], p[1]]); }
      fortReveal(K.brk, f, up, O, a, 0.24, SB, RED, u => { fortFan(G, T.map(([v, y]) => fortP(f, u, v, y)), glass, N); bar(u + 0.02, 0, a.yb, 0, a.ya, 0.05, C2); if (!d) for (const q of [-1, 1]) bar(u + 0.02, q * 0.27, a.yb, q * 0.27, a.ys + 0.55, 0.04, C2); });
      fortArchRing(K.ren, f, up + 0.07, up - 0.05, O, a, { ...a, w: a.w + 0.15, ya: a.ya + 0.24 }, 2, WHITE, 12);
      if (d) fortTBox(K.ren, f, up, up + 0.12, h.vc - h.w - 0.12, h.vc + h.w + 0.12, h.yb - 0.1, h.yb, 2, WHITE, 'ensbt'); else fortTBox(K.ash, f, up, up + 1.05, h.vc - 1.7, h.vc + 1.7, -0.3, 0.4, 2, [150, 148, 142], 'enst');
    }
    fortTile(K.cut, f, up + 0.14, O, s * 3.55, s * 4.55, 3.85, 5.65, FTT.halberd);
    // the leaf of the gate, folded back against the wall of the hall
    const v = s * (hw - 0.09), t = FTT.door, D = [fortP(f, g.hall[0] + 0.25, v, 0.05), fortP(f, g.hall[0] + 2, v, 0.05), fortP(f, g.hall[0] + 2, v, 3.6), fortP(f, g.hall[0] + 0.25, v, 3.6)]; K.det.q(...D, [f[3] * s, 0, -f[2] * s], [t.u0, t.v0, t.u1, t.v0, t.u1, t.v1, t.u0, t.v1], [255, 255, 255]);
    lmLathe(K.cap, ...lmW(f, up + 0.7, s * (hw - 0.55)), 0, [[0.17, 0], [0.17, 0.62], [0.12, 0.72], [0.02, 0.76]], 10, hb('#8f8a80'));
  }
  // brackets under the cornice, the white parapet with its raised middle, the eagle
  for (let v = -9.55; v < 9.7; v += 0.53) { fortTBox(K.ren, f, up, up + 0.24, v - 0.09, v + 0.09, 5.86, 6.05, 2, WHITE, 'ensb'); fortTBox(K.ren, f, up, up + 0.13, v - 0.09, v + 0.09, 5.68, 5.86, 2, WHITE, 'ensb'); }
  const cor = (a, b, y) => { for (const [d, y0, y1] of [[0.12, y, y + 0.08], [0.32, y + 0.08, y + 0.2]]) fortTBox(K.ren, f, up - 0.5, up + d, a, b, y0, y1, 2, WHITE, 'ensbtw'); };
  cor(-9.95, 9.95, 6.05); fortTBox(K.ren, f, up - 0.5, up + 0.06, -9.8, 9.8, 6.25, 6.62, 2, sh(WHITE, 0.95), 'ewns'); fortTBox(K.roof, f, up - 0.56, up + 0.14, -9.9, 9.9, 6.62, 6.69, 2.2, [176, 188, 200]);
  fortTBox(K.ren, f, up - 0.5, up + 0.06, -4.7, 4.7, 6.69, 7.2, 2, sh(WHITE, 0.95), 'ewns'); fortTBox(K.roof, f, up - 0.56, up + 0.14, -4.8, 4.8, 7.2, 7.28, 2.2, [176, 188, 200]);
  for (const d of [0.12, 0.17, 0.22]) fortTile(K.cut, f, up + d, O, -1.85, 1.85, 6.26, 7.64, FTT.eagle);
  // the roof of the house behind the façade: sheet metal falling to both sides, chimneys
  const [h0, h1, w] = g.house, z0 = gateLevel(g, 0), yr = g.roof[0] - z0, ye = g.roof[1] - z0, l = Math.hypot(w, yr - ye);
  for (const s of [-1, 1]) { K.roof.q(fortP(f, h0 - 0.2, 0, yr), fortP(f, h1 - 0.5, 0, yr), fortP(f, h1 - 0.5, s * (w + 0.3), ye - 0.1), fortP(f, h0 - 0.2, s * (w + 0.3), ye - 0.1), [-f[3] * s * (yr - ye) / l, w / l, f[2] * s * (yr - ye) / l], [h0 / 2.2, 0, h1 / 2.2, 0, h1 / 2.2, l / 2.2, h0 / 2.2, l / 2.2], [176, 188, 200]);
    fortTBox(K.pla, f, h0, h1, s * w, s * w, -0.4, ye, 4, [222, 214, 200], s > 0 ? 's' : 'n');
    for (const u of [7.2, 11.6]) { fortTBox(K.brk, f, u - 0.32, u + 0.32, s * 5.6 - 0.32, s * 5.6 + 0.32, ye, yr + 0.35, SB, [250, 236, 230]); fortTBox(K.roof, f, u - 0.4, u + 0.4, s * 5.6 - 0.4, s * 5.6 + 0.4, yr + 0.35, yr + 0.42, 2.2, [150, 160, 170]); } }
}
function nicholas(K, g) {
  const f = g.f, [hu, hw, ys, rise] = g.hall, WALL = [226, 170, 158], VAULT = [222, 164, 150];
  passage(K, g, -g.a + 0.42, hu, [g.pw, g.ys, g.rise], WALL, VAULT); passage(K, g, hu, g.a2, [hw, ys, rise], WALL, VAULT, [-1.9, 1.4, 4.7, 8, 11.3]);
  fortWallPlane(K.brk, f, hu, 1, -hw, hw, 0, ys + rise, [{ vc: 0, w: g.pw, ys: g.ys, ya: g.ys + g.rise, sh: 'round', yb: 0 }], SB, WALL);
  // fieldstone with two tracks of granite for the wheels, brick along the walls
  floor(K.cob, g, -g.a - 1.7, g.a2 + 1.8, -g.pw, g.pw, 0.02, SC, [225, 222, 218]); for (const v of [-0.78, 0.78]) floor(K.ash, g, -g.a, g.a2 + 1.8, v - 0.21, v + 0.21, 0.035, 1.6, [150, 154, 160]);
  for (const s of [-1, 1]) { floor(K.cob, g, hu, g.a2 + 1.8, s > 0 ? g.pw : -hw, s > 0 ? hw : -g.pw, 0.02, SC, [225, 222, 218]); fortTBox(K.brk, f, hu, g.a2, s > 0 ? 1.85 : -hw, s > 0 ? hw : -1.85, -0.1, 0.09, SB, [214, 176, 160], s > 0 ? 'tn' : 'ts'); }
  nicholasField(K, g); nicholasTown(K, g); bridge(K, g);
}
/* The bridge of the Nicholas gate, as rebuilt: dark planks along it, a raised walk on either side, a railing with three
   rails whose posts are propped from outside, trestles on blocks of concrete in the moat. At its far end the planks run up
   to the edge of the yard, which lies aslant, the left walk turns out to the corner of the yard, and flagstones lie along
   the edge (BRIDGE and what follows it in works.mjs, on which a body walks). Here u runs from the gate along the bridge
   (L − s there), v to the left of one who walks to the gate (−d). */
function bridge(K, g) {
  const [[u0, v0], [u1, v1]] = g.deck, A = lmW(g.f, u1, v1), B = lmW(g.f, u0, v0), L = Math.hypot(B[0] - A[0], B[1] - A[1]), f = [A[0], A[1], (B[0] - A[0]) / L, (B[1] - A[1]) / L], G = K.cap, hw = g.rail, W = [255, 250, 246], POST = hb('#4a3a30'), BEAM = hb('#5d4b3f'), y0 = gateLevel(g, 0) - FS.zero;
  const { LIP, STEP, SPREAD, SILL, TURN, WALK } = BRIDGE, Y = 0.02, TOP = Y + STEP, LOW = -0.34, inn = hw - WALK, U = L - TURN, uq = v => L - quayAt(g, -v), c = Math.hypot(1, SPREAD), FACE = [220, 214, 208];
  const out = u => hw + (u - U) * SPREAD, U2 = U + (WALK * c - WALK) / SPREAD;   // the outer edge of the walk that turns; where its inner edge leaves that of the straight one
  const meet = off => { let u = L; for (let k = 0; k < 20; k++) u = uq(out(u) - off); return u; }, P1 = meet(0), I1 = meet(WALK * c);   // both edges at the yard
  const quad = (P, y) => K.plk.q(...P.map(([u, v]) => fortP(f, u, v, y)), [0, 1, 0], P.flatMap(([u, v]) => [u / SP, v / SP]), W);
  const wall = (P, Q, ya, yb, col) => { const l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), n = lmW([0, 0, f[2], f[3]], -(Q[1] - P[1]) / l, (Q[0] - P[0]) / l); K.plk.q(fortP(f, ...P, ya), fortP(f, ...Q, ya), fortP(f, ...Q, yb), fortP(f, ...P, yb), [n[0], 0, n[1]], [0, ya / SP, l / SP, ya / SP, l / SP, yb / SP, 0, yb / SP], col); };   // it looks to the left of P → Q (+v)
  const run = (a, b, end, y) => { for (let u = 0; u < end; u += 6) { const e = Math.min(end, u + 6); quad([[u, a], [e, a], [e, b], [u, b]], y); } };
  // the planks of the middle: straight as far as the turn, then board by board to the yard
  run(-inn, inn, U2, Y); const bend = g.quay.map(q => -q[1]), cuts = [-inn, ...bend.filter(v => v > -inn && v < inn), inn].sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) { const [a, b] = [cuts[i], cuts[i + 1]]; quad([[U2, a], [uq(a), a], [uq(b), b], [U2, b]], Y); } quad([[U2, inn], [uq(inn), inn], [I1, out(I1) - WALK * c]], Y);
  // the walks: the right one to the yard, the left one to its turn and then along its own boards
  run(-hw, -inn, U, TOP); quad([[U, -hw], [uq(-hw), -hw], [uq(-inn), -inn], [U, -inn]], TOP);
  run(inn, hw, U, TOP); quad([[U, inn], [U2, inn], [U, hw]], TOP);
  { const t = [1 / c, SPREAD / c], uv = ([u, v]) => [((u - U) * t[0] + (v - hw) * t[1]) / SP, ((v - hw) * t[0] - (u - U) * t[1]) / SP], P = [[U, hw], [U2, inn], [I1, out(I1) - WALK * c], [P1, out(P1)]]; K.plk.q(...P.map(([u, v]) => fortP(f, u, v, TOP)), [0, 1, 0], P.flatMap(uv), W); }
  wall([0, -inn], [uq(-inn), -inn], Y, TOP, FACE); wall([uq(-hw), -hw], [0, -hw], LOW, TOP, FACE); wall([U2, inn], [0, inn], Y, TOP, FACE); wall([I1, out(I1) - WALK * c], [U2, inn], Y, TOP, FACE); wall([0, hw], [U, hw], LOW, TOP, FACE); wall([U, hw], [P1, out(P1)], LOW, TOP, FACE);
  const under = P => polyA(G, P.map(([u, v]) => fortP(f, u, v, LOW)), hb('#3d3129'), 0, -1, 0); under([[0, -hw], [U, -hw], [U, hw], [0, hw]]); under([[U, -hw], [uq(-hw), -hw], [uq(-bend[1]), -bend[1]], [U, hw]]); under([[U, hw], [uq(-bend[1]), -bend[1]], [P1, out(P1)]]);
  // the railings, each leg in a frame of its own along its outer edge, s: the side it looks out to
  const rails = (F, a, b, s) => {
    const v = -s * 0.08, l = b - a, n = Math.max(1, Math.round(l / 2.45));
    for (let k = 0; k <= n; k++) { const u = a + 0.1 + (l - 0.2) * k / n; fortTBox(G2(G), F, u - 0.07, u + 0.07, v - 0.07, v + 0.07, 0.1, 1.22, 1, POST); lmBar(G, fortP(F, u, v + s * 0.52, -0.25), fortP(F, u, v + s * 0.03, 0.78), 0.1, POST); if (k % 2 === 0) lmBar(G, fortP(F, u, v - s * 1.07, -0.22), fortP(F, u, v + s * 0.58, -0.22), 0.14, BEAM); }
    fortTBox(G2(G), F, a, b, v - 0.09, v + 0.09, 1.2, 1.27, 1, POST); for (const y of [0.5, 0.86]) fortTBox(G2(G), F, a, b, v - s * 0.1 - 0.03, v - s * 0.1 + 0.03, y - 0.06, y + 0.06, 1, POST);
  };
  const edge = v => [...lmW(f, 0, v), f[2], f[3]], turn = [...lmW(f, U, hw), ...lmW([0, 0, f[2], f[3]], 1 / c, SPREAD / c)];
  rails(edge(-hw), 0, uq(-hw) + 0.4, -1); rails(edge(hw), 0, U, 1); rails(turn, 0, (P1 - U) * c, 1);
  for (const [v, a] of [[-2.9, 0], [-1, 0], [1, 0], [2.9, 0], [4.6, U + (4.8 - hw) / SPREAD], [6, U + (6.2 - hw) / SPREAD]]) fortTBox(G2(G), f, a, uq(v), v - 0.14, v + 0.14, -0.72, -0.3, 1, BEAM, 'nsb');
  for (let u = 3; u < L - 1.5; u += 5.4) {
    const h = v => landY(...lmW(f, u, v)) - y0; if (!(h(0) < -1.3)) continue;
    fortTBox(G2(G), f, u - 0.16, u + 0.16, -3.6, 3.6, -1.04, -0.7, 1, BEAM);
    for (const v of [-2.9, -1, 1, 2.9]) { const y = h(v); fortTBox(K.gra, f, u - 0.42, u + 0.42, v - 0.42, v + 0.42, y - 0.5, y + 0.45, 2, [222, 220, 214]); fortTBox(G2(G), f, u - 0.13, u + 0.13, v - 0.13, v + 0.13, y + 0.4, -1, 1, BEAM); }
    for (const s of [-1, 1]) { lmBar(G, fortP(f, u, s * 2.9, h(s * 2.9) + 0.7), fortP(f, u, s * 1, -1.05), 0.14, BEAM); lmBar(G, fortP(f, u, s * 1, h(s) + 0.7), fortP(f, u, s * 2.9, -1.05), 0.14, BEAM); lmBar(G, fortP(f, u + 0.2, s * 2.9, -2), fortP(f, u + 1.5, s * 2.9, -0.72), 0.13, BEAM); lmBar(G, fortP(f, u - 0.2, s * 2.9, -2), fortP(f, u - 1.5, s * 2.9, -0.72), 0.13, BEAM); }
  }
  /* the edge of the yard: flagstones a stride long, a finger over the planks and never under the ground beside them; and
     under the last planks a bed of cobbles, seen by nobody, in which no grass grows (src/world/grass.js) */
  const va = -hw - 0.05, vb = out(P1) + 0.05, n = Math.round((vb - va) / 1.05), at = k => va + (vb - va) * k / n, SLAB = [236, 232, 224];
  for (let k = 0; k < n; k++) {
    const a = at(k) + 0.006, b = at(k + 1) - 0.006, P = [[uq(a), a], [uq(a) + SILL, a], [uq(b) + SILL, b], [uq(b), b]], top = Math.max(LIP, ...P.map(p => { const h = landY(...lmW(f, ...p)) - y0; return h === h && h < 0.2 ? h + 0.015 : 0; }));
    const col = sh(SLAB, 0.93 + 0.12 * hash(k * 17 + 5)), o = hash(k * 7) * 3; K.ash.q(...P.map(([u, v]) => fortP(f, u, v, top)), [0, 1, 0], P.flatMap(([u, v]) => [(v + o) / 2, u / 2]), col);
    for (const [p, q, m] of [[P[0], P[3], -1], [P[1], P[2], 1]]) { const N = lmW([0, 0, f[2], f[3]], m, 0); K.ash.q(fortP(f, ...p, -0.12), fortP(f, ...q, -0.12), fortP(f, ...q, top), fortP(f, ...p, top), [N[0], 0, N[1]], [0, 0, 0.5, 0, 0.5, 0.08, 0, 0.08], sh(col, 0.85)); }
    const from = v => Math.max(uq(v) - 3.4, U + (v - hw + 0.2) / SPREAD), ia = Math.max(a, 0.1 - hw), ib = b; K.cob.q(...[[from(ia), ia], [uq(ia) + SILL, ia], [uq(ib) + SILL, ib], [from(ib), ib]].map(([u, v]) => fortP(f, u, v, -0.1)), [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], SLAB);
  }
}
// a plain builder (GB) that takes the boxes of fortTBox: no picture, the face shaded by where it looks
const G2 = G => ({ q: (a, b, c, d, n, uv, col) => polyA(G, [a, b, c, d], col, n[0], n[1], n[2]) });

/* ---- the Michael gate: a portal after the Egyptian fashion, of grey granite, on both sides ---- */
function egypt(K, g, up, out) {
  const f = g.f, pw = g.pw, W = 3.05, y0 = yOf(g)(up), Y = y => y0 + y, C = [262, 256, 244], G = K.cap, D = 1.15, u0 = Math.min(up, up - out * D), u1 = Math.max(up, up - out * D), H = 4.02;
  fortWallPlane(K.ash, f, up, out, -W, W, Y(0), Y(5.05), [{ vc: 0, w: pw, ys: Y(H), ya: Y(H), sh: 'rect', yb: Y(0) }], 2.3, C);
  for (const s of [-1, 1]) { fortTBox(K.ash, f, u0, u1, s * pw, s * pw, Y(-0.2), Y(H), 2.3, sh(C, 0.92), s > 0 ? 'n' : 's'); fortTBox(K.ash, f, u0, u1, s * W, s * W, Y(-0.3), Y(6.3), 2.3, sh(C, 0.95), s > 0 ? 's' : 'n'); fortCourse(K.ash, f, up, out, s > 0 ? pw : -W - 0.06, s > 0 ? W + 0.06 : -pw, Y(-0.3), Y(0.4), 0.07, 0.8, sh(C, 0.9)); }
  fortTBox(K.ash, f, u0, u1, -pw, pw, Y(H), Y(H), 2.3, sh(C, 0.75), 'b');
  // the frame of the opening and its lintel stand a little out
  for (const s of [-1, 1]) fortCourse(K.ash, f, up, out, s > 0 ? pw : -pw - 0.4, s > 0 ? pw + 0.4 : -pw, Y(0.4), Y(H), 0.05, 1, sh(C, 1.03)); fortCourse(K.ash, f, up, out, -pw - 0.55, pw + 0.55, Y(H), Y(4.6), 0.06, 1.4, sh(C, 1.04));
  // a roll, the hollow of the cornice, two slabs
  const roll = [[0, 5.05], [0.1, 5.08], [0.15, 5.14], [0.15, 5.2], [0.1, 5.27], [0.03, 5.3]], hollow = [[0.03, 5.3], [0.04, 5.5], [0.09, 5.72], [0.2, 5.92], [0.36, 6.07], [0.52, 6.15], [0.52, 6.24]], T = p => p.map(([d, y]) => [d, Y(y)]);
  fortMould(K.ash, f, up, out, -W - 0.06, W + 0.06, T(roll), sh(C, 1.02)); fortMould(K.ash, f, up, out, -W - 0.3, W + 0.3, T(hollow), sh(C, 0.96)); fortCourse(K.ash, f, up, out, -W - 0.5, W + 0.5, Y(6.24), Y(6.55), 0.62, 1.7, sh(C, 0.9)); fortCourse(K.ash, f, up, out, -W - 0.42, W + 0.42, Y(6.55), Y(6.85), 0.52, 1.7, sh(C, 0.84));
  fortTBox(K.ash, f, Math.min(up, up - out * 1.3), Math.max(up, up - out * 1.3), -W - 0.42, W + 0.42, Y(5.05), Y(6.85), 2.3, sh(C, 0.85), (out < 0 ? 'e' : 'w') + 'nst');
  fortTile(K.det, f, up + out * 0.045, out, -1.5, 1.5, Y(5.32), Y(5.75), FTT.winged);
  // the axes of the lictors
  for (const s of [-1, 1]) { const v = s * (pw + 0.72), P = (dv, y) => fortP(f, up + out * 0.14, v + dv, Y(y)), S = hb('#8d9296'); lmBar(G, P(0, 1.7), P(0, 3.15), 0.06, S); lmBar(G, P(0, 3.15), P(0, 3.4), 0.03, S); for (const q of [-1, 1]) { lmBar(G, P(q * 0.03, 2.85), P(q * 0.26, 2.85), 0.11, S); lmBar(G, P(q * 0.27, 2.66), P(q * 0.27, 3.04), 0.05, S); } }
}
function michael(K, g) {
  const WALL = [214, 198, 184]; passage(K, g, -g.a + 1.1, g.a2 - 1.1, [g.pw, g.ys, g.rise], WALL, WALL, [-5.5, 0, 5.5].map(u => u)); egypt(K, g, -g.a, -1); egypt(K, g, g.a2, 1);
  floor(K.cob, g, -g.a - 1.7, g.a2 + 1.7, -g.pw, g.pw, 0.02, SC, [225, 222, 218]);
}

/* ---- the Alexander gate: the brick shows, worn, over courses of granite; a ring of concrete in its mouth ---- */
const ROADSIGN = { r: hb('#c22a2a'), w: hb('#eeeeea'), k: hb('#1c1c1e') };
function alexander(K, g) {
  const f = g.f, G = K.cap, WALL = [236, 214, 204]; passage(K, g, -g.a, g.a2, [g.pw, g.ys, g.rise], WALL, sh(WALL, 0.92), [-4.5, 1.5, 6.5]);
  floor(K.gra, g, -g.a - 1.7, g.a2 + 1.7, -g.pw, g.pw, 0.02, 6, [104, 104, 106]);
  for (const [up, out, W, top] of [[-g.a, -1, 3.75, 6.25], [g.a2, 1, 3.55, 5.85]]) {
    const y0 = yOf(g)(up), Y = y => y0 + y, h = { vc: 0, w: g.pw, ys: Y(g.ys), ya: Y(g.ys + g.rise), sh: 'round', yb: Y(0) }, YEL = [268, 246, 200], RED = [262, 240, 226], back = (out < 0 ? 'e' : 'w');
    fortWallPlane(K.brk, f, up, out, -W, W, Y(0), Y(4.75), [h], SB, RED); fortWallPlane(K.brk, f, up, out, -W, W, Y(4.75), Y(top), [], SB, YEL);
    fortVoussoirs(K.brk, f, up, out, { ...h, w: g.pw + 0.26, ya: h.ya + 0.26 }, 44, [0.62, 0.55, 0.62, 0.5], [0.04, 0.02, 0.05], 0.02, [240, 190, 172], bricks, 0.012);
    fortArchRing(K.gra, f, up + out * 0.16, up - out * 0.8, out, { ...h, w: g.pw - 0.02, ya: h.ya - 0.02 }, { ...h, w: g.pw + 0.26, ya: h.ya + 0.26 }, 4, [186, 183, 176], 18);
    for (const s of [-1, 1]) {
      const a = s > 0 ? W - 1 : -W, b = s > 0 ? W : -W + 1;
      fortTBox(K.gra, f, Math.min(up + out * 0.16, up - out * 0.8), Math.max(up + out * 0.16, up - out * 0.8), Math.min(s * g.pw, s * (g.pw + 0.26)), Math.max(s * g.pw, s * (g.pw + 0.26)), Y(0), Y(g.ys), 4, [186, 183, 176], (out < 0 ? 'w' : 'e') + 'ns');
      // the pilaster: granite and brick in turn, then brick, its edge crumbled
      fortCourse(K.ash, f, up, out, a - 0.08, b + 0.08, Y(-0.3), Y(0.5), 0.26, 0.6, [200, 196, 188]);
      for (let k = 0, y = 0.5; k < 4; k++, y += 0.66) { if (out < 0) fortCourse(K.ash, f, up, out, a, b, Y(y), Y(y + 0.42), 0.17, 0.55, [190, 184, 176]); fortTBox(K.brk, f, Math.min(up, up + out * 0.13), Math.max(up, up + out * 0.13), a + 0.02, b - 0.02, Y(out < 0 ? y + 0.42 : y), Y(y + 0.66), SB, RED, (out < 0 ? 'w' : 'e') + 'nst'); }
      for (let k = 0, y = 3.14; y < top - 0.05; k++, y += 0.3) { const e = 0.3 * hash(k * 3.1 + s * 5 + up) ** 2, d = 0.13 - 0.07 * hash(k * 5.7 + s); fortTBox(K.brk, f, Math.min(up - out * 0.7, up + out * d), Math.max(up - out * 0.7, up + out * d), s > 0 ? a : a + e, s > 0 ? b - e : b, Y(y), Y(Math.min(top, y + 0.3)), SB, sh(YEL, 0.92 + 0.12 * hash(k + s)), (out < 0 ? 'w' : 'e') + 'nst'); }
      fortTBox(K.brk, f, Math.min(up, up - out * 0.7), Math.max(up, up - out * 0.7), s * W, s * W, Y(-0.3), Y(top), SB, RED, s > 0 ? 's' : 'n');
      // the red and white boards that mark the narrow way
      const v = s * (g.pw + 0.16), u = up + out * 0.24; for (let k = 0; k < 9; k++) { const t = y => Y(0.15 + y * 0.27), q = 0.14; polyA(G, [fortP(f, u, v - q, t(k)), fortP(f, u, v + q, t(k + 0.7)), fortP(f, u, v + q, t(k + 1.7)), fortP(f, u, v - q, t(k + 1))], k % 2 ? ROADSIGN.w : ROADSIGN.r, f[2] * out, 0, f[3] * out); }
    }
    fortTBox(K.brk, f, Math.min(up, up + out * 0.1), Math.max(up, up + out * 0.1), -W + 1, W - 1, Y(top - 0.42), Y(top - 0.2), SB, YEL, (out < 0 ? 'w' : 'e') + 'tb'); fortTBox(K.brk, f, Math.min(up - out * 0.9, up + out * 0.2), Math.max(up - out * 0.9, up + out * 0.2), -W - 0.1, W + 0.1, Y(top - 0.2), Y(top), SB, sh(RED, 0.95), 'nsewtb');
    if (out > 0) fortTBox(K.roof, f, up - 0.95, up + 0.3, -W - 0.2, W + 0.2, Y(top), Y(top + 0.07), 2.2, [168, 172, 176]); else fortTBox(G2(K.lip), f, up - 0.1, up + 1.5, -W + 0.2, W - 0.2, Y(top), Y(top + 0.32), 1, hb('#6d6a42'), 'wnst');
    // the sign: 2.9 m
    const P = (v, y) => fortP(f, up + out * 0.25, v, Y(4.55) + y), disc = (r, d, c) => { const o = []; for (let k = 0; k < 20; k++) { const t = k * Math.PI / 10, p = P(r * Math.cos(t), r * Math.sin(t)); o.push([p[0] + f[2] * out * d, p[1], p[2] + f[3] * out * d]); } fortFan(G, o, c, [f[2] * out, 0, f[3] * out]); }; disc(0.33, 0, ROADSIGN.r); disc(0.25, 0.01, ROADSIGN.w);
    const seg = (x0, y1, x1, y2) => { const q = x => -out * x, A = P(q(x0), y1), B = P(q(x1), y2); for (const p of [A, B]) { p[0] += f[2] * out * 0.03; p[2] += f[3] * out * 0.03; } lmBar(G, A, B, 0.028, ROADSIGN.k); };
    for (const [x, D] of [[0.1, 'abged'], [-0.1, 'abfgcd']]) { const w = 0.055, t = 0.11, S = { a: [-w, t, w, t], b: [w, 0, w, t], c: [w, -t, w, 0], d: [-w, -t, w, -t], e: [-w, -t, -w, 0], f: [-w, 0, -w, t], g: [-w, 0, w, 0] }; for (const c of D) { const [p, q, r, z] = S[c]; seg(p - x, q, r - x, z); } } seg(-0.01, -0.12, 0.01, -0.09);
  }
  // the gas main beside its field side
  const Y = hb('#d9b32a'), u = -g.a - 0.55, y = yOf(g)(-g.a), pipe = (...p) => { for (let i = 0; i + 1 < p.length; i++) lmBar(G, fortP(f, ...p[i]), fortP(f, ...p[i + 1]), 0.13, Y); }; pipe([u - 0.4, 9.2, y + 0.75], [u, 4.7, y + 0.75], [u, 4.7, y + 4.75], [u, 3.6, y + 4.75], [u + 0.5, 3.4, y + 4.2]);
}

/* ---- the posterns: a round arch of stones in the wall ---- */
function postern(K, g) {
  const f = g.f, WALL = [210, 178, 166]; passage(K, g, -g.a, g.a2, [g.pw, g.ys, g.rise], WALL, sh(WALL, 0.9));
  floor(K.cob, g, -g.a - 1.5, g.cut + 1.5, -g.pw - 0.45, g.pw + 0.45, 0.02, SC, [214, 206, 196]);
  for (const [up, out] of [[-g.a, -1], [g.a2, 1]]) {
    const y0 = yOf(g)(up), Y = y => y0 + y, h = { vc: 0, w: g.pw, ys: Y(g.ys), ya: Y(g.ys + g.rise), sh: 'round', yb: Y(0) }, W = out < 0 ? g.W : g.pw + 0.55, H = out < 0 ? g.h : 4.3;
    fortWallPlane(K.brk, f, up, out, -W, W, Y(-0.3), Y(H), [{ ...h, yb: Y(-0.3) }], SB, [226, 196, 186]);
    fortVoussoirs(K.ash, f, up, out, h, 13, [0.5, 0.38], [0.06, 0.04], 0.3, [196, 192, 184]);
    for (const s of [-1, 1]) if (out < 0) { quoins(K.ash, f, up, out, s * W, -s, Y(-0.3), Y(H - 0.25), [190, 186, 178], 0.75, 0.45); fortTBox(K.brk, f, up, up + 0.9, s * W, s * W, Y(-0.3), Y(H), SB, [210, 180, 170], s > 0 ? 's' : 'n'); }
    fortCourse(K.ash, f, up, out, -W - 0.12, W + 0.12, Y(H - 0.25), Y(H), 0.16, 0.9, [184, 180, 172]);
  }
}

function fortGateModels(K) {
  for (const g of FS.gates) standing(gateLevel(g, 0) - FS.zero, () => ({ nik: nicholas, mih: michael, ale: alexander, pst: postern })[g.kind](K, g), false);
  for (const [x1, z1, x2, z2, r, top, foot] of fortStops()) wallSegment(x1, z1, x2, z2, r, top, foot);
}

export { fortGateModels };
