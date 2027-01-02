import * as THREE from 'three';
import { polyA } from '../core/geometry.js';
import { STUFF } from '../core/stuff.mjs';
import { hb, sh } from '../core/util.js';
import { std } from '../render/materials.js';
import { scene } from '../render/renderer.js';
import { toTex } from '../render/textures.js';
import { walkH } from '../world/walkgrid.js';
import { bench } from './bench.js';
import { lmBar, lmLathe } from './helpers.js';
import { BENCHES, BINS, BOARDS, CABINETS, CONTAINERS, CYCLONES, FLAGS, GATES, J, MURAL, PIPES, SHELTERS, SIGNS, STRIPED, jeSolids } from './jelgavas-street.mjs';
import { BLACK, WHITE, solidThings, streetThings } from './street-things.js';
import { standPost } from '../world/street-posts.js';

/* ---------- Jelgavas iela ----------
   Its houses are described in src/landmarks/jelgavas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/jelgavas-street.mjs. Here is what stands on its walks: the signs, the
   cabinets, the bins, the benches, the flags, three shelters of their own make, the arms and the lamps of the level crossing, the heating
   pipes over the street, the cyclones of the joinery, the glass tent at the corner of the shop Fix Price, the painted wall of the sports ground. */
const RED = hb('#b9232b'), STEEL = hb('#9ba0a1'), CONCRETE = hb('#a8a49a'), ZINC = hb('#a7acac');
// a flat side seen from both sides
const plate = (G, P, col, n) => { for (const g of [1, -1]) polyA(G, P, g > 0 ? col : sh(col, 0.82), n[0] * g, n[1] * g, n[2] * g); };
// places of a thing at (s, d): (a along the street, b off the axis, y up)
const place = (s, d) => { const o = J.at(s, d), [, , ux, uz] = J.mid(s); return { P: (a, b, y) => [o[0] + ux * a - uz * b, y, o[1] + uz * a + ux * b], u: [ux, 0, uz], v: [-uz, 0, ux] }; };
function tube(G, A, B, r, col) {
  const L = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, nx = -(B[2] - A[2]) / L, nz = (B[0] - A[0]) / L, N = 8, was = G.stuff; G.stuff = STUFF.zinc;
  const at = (Q, k) => { const a = k * 2 * Math.PI / N; return [Q[0] + nx * r * Math.cos(a), Q[1] + r * Math.sin(a), Q[2] + nz * r * Math.cos(a)]; };
  for (let k = 0; k < N; k++) { const a = (k + 0.5) * 2 * Math.PI / N; polyA(G, [at(A, k), at(B, k), at(B, k + 1), at(A, k + 1)], col, nx * Math.cos(a), Math.sin(a), nz * Math.cos(a)); }
  G.stuff = was;
}
/* ---- the shelters of the stops past Rasas iela ---- */
function shelter(G, [kind, s, d, a, b]) {
  const { P, u, v } = place(s, d), { box } = streetThings(G, J);
  if (kind === 'frame') {   // four posts of tube, a roof of corrugated sheet that falls to the back, a bench
    G.stuff = STUFF.paint; for (const x of [-a, a]) for (const y of [-b, b]) lmBar(G, P(x * 0.94, y * 0.85, 0), P(x * 0.94, y * 0.85, y > 0 ? 2.5 : 2.25), 0.09, STEEL);
    for (const y of [-b, b]) lmBar(G, P(-a, y * 0.85, y > 0 ? 2.5 : 2.25), P(a, y * 0.85, y > 0 ? 2.5 : 2.25), 0.08, STEEL);
    G.stuff = STUFF.zinc; for (let i = 0; i < 18; i++) { const x0 = -a - 0.1 + i * (2 * a + 0.2) / 18, x1 = x0 + (2 * a + 0.2) / 18; plate(G, [P(x0, -b, 2.28), P(x1, -b, 2.28), P(x1, b, 2.58), P(x0, b, 2.58)], i % 2 ? sh(ZINC, 0.86) : ZINC, [0, 1, 0]); }
    G.stuff = STUFF.stone; plate(G, [P(-a * 0.94, -b * 0.85, 0.35), P(a * 0.94, -b * 0.85, 0.35), P(a * 0.94, -b * 0.85, 1.9), P(-a * 0.94, -b * 0.85, 1.9)], hb('#8d9697'), v); box(s, d - b * 0.5, a * 0.8, 0.2, 0.38, 0.46, hb('#6f5a45'));
  } else if (kind === 'house') {   // a wall of plaster behind and at either end, a pitched roof of boards
    const W = hb('#e0d3b4'), R = hb('#5f4033'), y1 = 2.45, top = 3.3; G.stuff = STUFF.stone;
    box(s, d - b + 0.1, a, 0.1, 0, y1, W); for (const x of [-a + 0.1, a - 0.1]) box(s + x, d, 0.1, b, 0, y1, sh(W, 0.95)); box(s, d + b - 0.12, a, 0.09, y1 - 0.25, y1, R);
    for (const g of [-1, 1]) { G.stuff = STUFF.wood; plate(G, [P(-a - 0.3, g * (b + 0.35), y1 - 0.12), P(a + 0.3, g * (b + 0.35), y1 - 0.12), P(a + 0.3, 0, top), P(-a - 0.3, 0, top)], g > 0 ? R : sh(R, 0.9), [v[0] * g * 0.45, 0.9, v[2] * g * 0.45]); G.stuff = STUFF.stone;
      plate(G, [P(g * a, -b, y1), P(g * a, b, y1), P(g * a, 0, top - 0.12)], sh(W, 0.93), u.map(q => q * g)); }
    G.stuff = STUFF.stone; box(s, d - b + 0.5, a * 0.85, 0.22, 0.38, 0.47, hb('#6b4a38'));
  } else {   // round: a drum of white posts and panes, open to the road, under a flat white roof
    const [x, z] = J.at(s, d), N = 14, W = hb('#e9e9e5'), PANE = hb('#9fb0b2'), at = (k, y, r = a) => P(r * Math.cos(k * 2 * Math.PI / N), r * Math.sin(k * 2 * Math.PI / N), y); G.stuff = STUFF.paint;
    for (let k = 0; k <= N; k++) { if (k > 1 && k < 6) continue; lmBar(G, at(k, 0), at(k, 2.45), 0.07, W); if (k === 1 || k === N) continue; const m = (k + 0.5) * 2 * Math.PI / N, n = [u[0] * Math.cos(m) + v[0] * Math.sin(m), 0, u[2] * Math.cos(m) + v[2] * Math.sin(m)]; G.stuff = STUFF.gloss; plate(G, [at(k, 0.75), at(k + 1, 0.75), at(k + 1, 2.1), at(k, 2.1)], PANE, n); G.stuff = STUFF.paint; plate(G, [at(k, 0.08), at(k + 1, 0.08), at(k + 1, 0.75), at(k, 0.75)], W, n); plate(G, [at(k, 2.1), at(k + 1, 2.1), at(k + 1, 2.45), at(k, 2.45)], W, n); }
    lmLathe(G, x, z, 0, [[0, 2.42], [a + 0.35, 2.42], [a + 0.35, 2.66], [a * 0.5, 2.86], [0, 2.9]], 20, W); G.stuff = STUFF.stone; box(s, d - a * 0.55, a * 0.6, 0.18, 0.38, 0.46, hb('#6f5a45'));
  }
}
/* ---- the level crossing ---- face −1: the lamps look to those who come from Jātnieku iela */
function gate([s, d, look]) {
  const { P, u } = place(s, d), side = Math.sign(d), n = u.map(q => q * look), LAMP = hb('#8e1f22');
  // the box of the drive, yellow, and the arm with its weight, raised; its stripes white and red
  standPost(...J.at(s, d), { kind: 'signal', h: 6.7, r: 0.3 }, ({ plain: G }) => { const { box } = streetThings(G, J); G.stuff = STUFF.paint; box(s, d, 0.28, 0.24, 0, 1.05, hb('#d9a02c')); const foot = P(0, -side * 0.32, 1.1), tip = P(0, -side * 1.1, 6.7), on = t => foot.map((q, k) => q + (tip[k] - q) * t);
  lmBar(G, on(-0.16), on(0), 0.2, BLACK); for (let i = 0; i < 9; i++) lmBar(G, on(i / 9), on((i + 1) / 9), 0.1 - 0.004 * i, i % 2 ? RED : WHITE); G.stuff = 0; });
  // the mast: the cross of St Andrew, under it the board with the two lamps
  const m = 1.3 * side, Q = (a, y, o = 0) => { const q = P(0, m + a, y); return [q[0] + n[0] * o, y, q[2] + n[2] * o]; }, [x, , z] = Q(0, 0);
  standPost(x, z, { kind: 'sign', h: 4, r: 0.06 }, ({ plain: G }) => { G.stuff = STUFF.paint; lmBar(G, Q(0, 0), Q(0, 4), 0.09, WHITE);
  for (const g of [-1, 1]) { lmBar(G, Q(-0.55 * g, 3.35, 0.08), Q(0.55 * g, 3.95, 0.08), 0.13, WHITE); for (const e of [-1, 1]) lmBar(G, Q(e * 0.55 * g, 3.65 + e * 0.3, 0.085), Q(e * 0.4 * g, 3.65 + e * 0.22, 0.085), 0.135, RED); }
  lmBar(G, Q(-0.42, 2.62, 0.06), Q(0.42, 2.62, 0.06), 0.09, BLACK); const disc = (e, r, o, col) => { const R = Array.from({ length: 16 }, (_, i) => Q(e + r * Math.cos(i * Math.PI / 8), 2.62 + r * Math.sin(i * Math.PI / 8), o)), c = Q(e, 2.62, o); R.forEach((p, i) => plate(G, [p, R[(i + 1) % 16], c], col, n)); };
  for (const e of [-0.4, 0.4]) { disc(e, 0.27, 0.12, BLACK); G.stuff = STUFF.gloss; disc(e, 0.11, 0.15, LAMP); G.stuff = STUFF.paint; lmLathe(G, ...[Q(e, 0, 0.2)].flatMap(q => [q[0], q[2]]), 2.72, [[0.13, 0], [0.13, 0.04]], 8, BLACK); } G.stuff = 0; });
}
function striped(G, A, B) {
  const a = J.at(...A), b = J.at(...B), L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.9), at = (t, y) => [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t]; G.stuff = STUFF.paint;
  for (let i = 0; i < n; i++) lmBar(G, at(i / n, 0.92), at((i + 1) / n, 0.92), 0.09, i % 2 ? RED : WHITE); for (let i = 0, k = Math.round(L / 2.4); i <= k; i++) lmBar(G, at(i / k, 0), at(i / k, 0.9), 0.08, i % 2 ? RED : WHITE); G.stuff = STUFF.stone;
}
/* ---- the heating pipes over the street, side by side on beams of concrete pylons ---- */
function pipes(G) {
  const { y, r, gap, legs } = PIPES, Q = legs.map(q => J.at(...q)), N = Q.map((_, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
  for (let i = 1; i < Q.length; i++) for (const g of [-1, 1]) tube(G, [Q[i - 1][0] + N[i - 1][0] * g * gap / 2, y + r, Q[i - 1][1] + N[i - 1][1] * g * gap / 2], [Q[i][0] + N[i][0] * g * gap / 2, y + r, Q[i][1] + N[i][1] * g * gap / 2], r, g > 0 ? ZINC : sh(ZINC, 0.93));
  G.stuff = STUFF.stone; Q.forEach(([x, z], i) => { const n = N[i]; lmBar(G, [x, -0.3, z], [x, y - 0.3, z], 0.5, CONCRETE); lmBar(G, [x - n[0] * 1.15, y - 0.18, z - n[1] * 1.15], [x + n[0] * 1.15, y - 0.18, z + n[1] * 1.15], 0.36, sh(CONCRETE, 0.95)); });
  // at either end they go down into the ground
  for (const i of [0, Q.length - 1]) for (const g of [-1, 1]) lmLathe(G, Q[i][0] + N[i][0] * g * gap / 2, Q[i][1] + N[i][1] * g * gap / 2, 0, [[r, 0], [r, y + r], [r * 0.7, y + 2 * r], [0, y + 2 * r]], 8, ZINC);
}
// the cyclones of the joinery: a drum over its cone on three legs, a duct between their tops
function cyclones(G) {
  G.stuff = STUFF.zinc; CYCLONES.forEach(([s, d, r, y0, y1], i) => {
    const [x, z] = J.at(s, d), m = y0 + (y1 - y0) * 0.45; lmLathe(G, x, z, 0, [[0.12, y0 - 2.6], [r, y0], [r, y1 - 0.5], [r * 0.45, y1 - 0.2], [r * 0.45, y1 + 0.5], [0, y1 + 0.55]], 16, ZINC);
    for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3 + 0.4; lmBar(G, [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], [x + Math.cos(a) * r, m, z + Math.sin(a) * r], 0.12, STEEL); } if (i) { const [px, pz] = J.at(CYCLONES[i - 1][0], CYCLONES[i - 1][1]); tube(G, [px, CYCLONES[i - 1][4] + 0.2, pz], [x, y1 + 0.2, z], 0.2, STEEL); }
  }); G.stuff = STUFF.stone;
}
/* ---- the shop Fix Price at 18. novembra iela ---- a tent of glass in red frames over its doors at the corner: u metres along the front from the
   corner, o out of it; the slope comes down to the side of 18. novembra iela */
const FRONT = [[617.8, 686.2], [631.6, 700.5]];
const fixAt = (u, o, y) => { const [[ax, az], [bx, bz]] = FRONT, L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L; return [ax + tx * u - tz * o, y, az + tz * u + tx * o]; };
function tent(G) {
  const A = fixAt(0, 0, 0), B = fixAt(1, 0, 0), t = [B[0] - A[0], 0, B[2] - A[2]], n = [-t[2], 0, t[0]], GLASS = hb('#5f7178'), FRAME = hb('#8a2c34'), o = 0.45, back = -6.5, W = (u, y, e = o) => fixAt(u, e, y), eave = [-2.6, 4], tip = [2.4, 9.9], right = [6.8, 6.4];
  const on = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], bar = (p, q, w = 0.1) => lmBar(G, p, q, w, FRAME); G.stuff = STUFF.gloss;
  plate(G, [W(...eave), W(...tip), W(4.6, 4)], GLASS, n); plate(G, [W(...tip), W(...right), W(6.8, 5.5), W(4.6, 4)], sh(GLASS, 1.06), n); const slope = [-(tip[1] - eave[1]), tip[0] - eave[0]], sl = Math.hypot(...slope); plate(G, [W(...eave), W(...eave, back), W(0.1, 7.1, back), W(0.1, 7.1)], sh(GLASS, 1.15), [t[0] * slope[0] / sl, slope[1] / sl, t[2] * slope[0] / sl]);
  plate(G, [W(0, 7.1), W(...tip), W(...tip, 0), W(0, 7.1, 0)], sh(GLASS, 1.1), [0, 1, 0]); plate(G, [W(...tip), W(...right), W(...right, 0), W(...tip, 0)], sh(GLASS, 1.1), [0, 1, 0]); plate(G, [W(-2.6, 4), W(4.6, 4), W(4.6, 4, back), W(-2.6, 4, back)], hb('#c9cbc9'), [0, -1, 0]); plate(G, [W(...eave, back), W(0.1, 7.1, back), W(0.1, 4, back)], GLASS, n.map(q => -q));
  G.stuff = STUFF.paint; const e = o + 0.03; for (const [p, q] of [[eave, tip], [tip, right], [right, [6.8, 5.5]], [[6.8, 5.5], [4.6, 4]], [[4.6, 4], eave]]) bar(W(...p, e), W(...q, e), 0.16);
  const topAt = u => u < tip[0] ? on(eave, tip, (u - eave[0]) / (tip[0] - eave[0]))[1] : on(tip, right, (u - tip[0]) / (right[0] - tip[0]))[1], lowAt = u => u < 4.6 ? 4 : 4 + 1.5 * (u - 4.6) / 2.2; for (let u = -1.6; u < 6.7; u += 1) bar(W(u, lowAt(u), e), W(u, topAt(u), e), 0.08);
  for (const y of [5.3, 6.6, 7.9]) { const l = eave[0] + (y - eave[1]) * (tip[0] - eave[0]) / (tip[1] - eave[1]), r = y < 6.4 ? 6.8 : tip[0] + (tip[1] - y) * (right[0] - tip[0]) / (tip[1] - right[1]); bar(W(l, y, e), W(r, y, e), 0.08); }
  for (let k = 0; k <= 6; k++) { const q = o + (back - o) * k / 6; bar(W(eave[0] - 0.03, eave[1] + 0.03, q), W(0.05, 7.16, q), 0.1); } for (const k of [0, 0.5]) { const p = on(eave, [0.1, 7.1], k); bar(W(p[0] - 0.03, p[1] + 0.03, o), W(p[0] - 0.03, p[1] + 0.03, back), 0.1); }
  lmBar(G, W(-2.45, 0, o - 0.1), W(-2.45, 4, o - 0.1), 0.16, WHITE); G.stuff = STUFF.stone;
}
/* ---- what is painted ---- the wall of the sports ground, five pictures in the manner of those on it, drawn here: the sport in letters of graffiti over its
   field; and the name on the wall of the shop. One texture: two rows of the wall, the sign under them */
const PX = 34, ROW = 76, HALF = (MURAL.to - MURAL.from) / 2, SIGN = { w: 5.6, h: 1.3 };
function paint() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'), X = s => (MURAL.to - s) * PX;   // from the street one reads it against s
  const PICS = [[1004.8, 1018, '#1f4f8f', '#7fb4dd', 'HOCKEY', '#c9302c', '#f2f2ee'], [1018, 1030.5, '#2f7a3a', '#8fc65a', 'VOLLEY', '#f0a62a', '#ffffff'], [1030.5, 1041, '#3f8a45', '#c9d94a', 'SPORTS', '#e8d23a', '#6b2a1e'], [1041, 1051, '#1d5fae', '#3f9a4a', 'FOOTBALL', '#f4f2ea', '#20242a'], [1051, 1063.8, '#2f7fc4', '#56c0cf', 'SAILING', '#b9303a', '#f6efe0']];
  const ball = (x, y, r) => { g.fillStyle = '#f2f0ea'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#2a2c30'; g.lineWidth = 1.5; g.stroke(); for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y, r, r * 0.35, k * Math.PI / 3, 0, Math.PI); g.stroke(); } };
  const draw = (r, off) => { g.save(); g.beginPath(); g.rect(0, r * ROW, 1024, ROW); g.clip(); g.translate(-off, r * ROW);
    PICS.forEach(([a, b, c0, c1, word, ink, edge], i) => {
      const x = X(b), w = X(a) - x, q = g.createLinearGradient(0, 0, 0, ROW); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(x, 0, w, ROW);
      for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? c1 : c0; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(x + w * (k + 0.5) / 9, ROW * (0.25 + 0.5 * (k * 7 % 5) / 5), w * 0.09, ROW * 0.16, k, 0, 7); g.fill(); } g.globalAlpha = 1;
      if (i === 4) { g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(x + 40, 8); g.quadraticCurveTo(x + 84, 30, x + 78, 62); g.lineTo(x + 36, 60); g.fill(); g.fillStyle = '#b9303a'; g.beginPath(); g.moveTo(x + 40, 8); g.quadraticCurveTo(x + 62, 30, x + 52, 61); g.lineTo(x + 36, 60); g.fill(); g.fillStyle = '#f2f0ea'; g.fillRect(x + 20, 62, 78, 5); }
      else if (i === 2) { g.fillStyle = '#d9c93a'; g.fillRect(x + 8, 10, 78, 56); g.fillStyle = '#2f6a3a'; g.font = '700 9px sans-serif'; ['LATVIJA', 'LIETUVA', 'IGAUNIJA', 'POLIJA'].forEach((t, k) => g.fillText(t, x + 16, 24 + 12 * k)); }
      else if (i === 0) { g.strokeStyle = '#2a2c30'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 24, 10); g.lineTo(x + 62, 62); g.lineTo(x + 84, 62); g.stroke(); } else ball(x + 52, 40, 24);
      g.font = 'italic 900 50px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const mx = x + w / 2 + 48, max = w - 130; g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = edge; g.strokeText(word, mx, ROW / 2 + 1, max); g.lineWidth = 4; g.strokeStyle = '#1b1d22'; g.strokeText(word, mx, ROW / 2 + 1, max); g.fillStyle = ink; g.fillText(word, mx, ROW / 2 + 1, max);
    }); g.restore(); };
  draw(0, 0); draw(1, HALF * PX);
  g.fillStyle = '#a9aeba'; g.fillRect(0, 2 * ROW, 1024, 256 - 2 * ROW); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#1f9a55'; g.beginPath(); g.arc(46, 204, 34, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.font = '900 46px Arial, sans-serif'; g.fillText('F', 32, 207); g.font = '900 84px Arial, sans-serif'; g.fillText('fix', 92, 200, 120); g.fillStyle = '#1f9a55'; g.fillText('price', 222, 200, 200);
  return toTex(c, true, false);
}
function painted() {
  const pos = [], uv = [], nrm = [], idx = [], quad = (P, U, n) => { const k = pos.length / 3; P.forEach((p, i) => { pos.push(...p); uv.push(U[i][0] / 1024, 1 - U[i][1] / 256); nrm.push(...n); }); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }, { from, to, d, y0, y1 } = MURAL, N = 24;
  for (let i = 0; i < N; i++) {   // seen from the street s grows to the left
    const a = from + (to - from) * i / N, b = from + (to - from) * (i + 1) / N, r = i < N / 2 ? 1 : 0, U = s => (to - s - r * HALF) * PX, A = J.at(a, d), B = J.at(b, d), [, , ux, uz] = J.mid((a + b) / 2), top = r * ROW + 1, low = (r + 1) * ROW - 1;
    quad([[B[0], y0, B[1]], [A[0], y0, A[1]], [A[0], y1, A[1]], [B[0], y1, B[1]]], [[U(b), low], [U(a), low], [U(a), top], [U(b), top]], [uz, 0, -ux]);
  }
  // the name of the shop on the slope over its tent, to those who come down 18. novembra iela: on the front beside the apex
  const t = [fixAt(8, 0.06, 0), fixAt(8 + SIGN.w, 0.06, 0)], L = SIGN.w, n = [(t[0][2] - t[1][2]) / L, 0, (t[1][0] - t[0][0]) / L]; quad([[t[0][0], 6.9, t[0][2]], [t[1][0], 6.9, t[1][2]], [t[1][0], 6.9 + SIGN.h, t[1][2]], [t[0][0], 6.9 + SIGN.h, t[0][2]]], [[0, 252], [440, 252], [440, 156], [0, 156]], n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, std({ map: paint(), roughness: 0.88, metalness: 0, side: THREE.DoubleSide }, 'lm-jel-mural')); m.receiveShadow = true; scene.add(m);
}
function lmJelgavasIela(K) {
  const G = K.plain, { box, sign, cabinet, bin, flag } = streetThings(G, J);
  for (const q of SIGNS) sign(...q); for (const q of CABINETS) cabinet(...q); for (const q of BINS) bin(...q); for (const q of FLAGS) flag(...q);
  for (const [s, d, side] of BENCHES) { const [x, z] = J.at(s, d), [, , ux, uz] = J.mid(s); bench(x, z, Math.atan2(-uz * side, -ux * side), { length: 1.9, floor: walkH(x, z), wood: '#6b4a33' }); }
  for (const [s, d, c] of CONTAINERS) { const col = hb(c); box(s, d, 0.64, 0.5, 0.14, 1.12, col); box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); box(s, d, 0.5, 0.4, 0, 0.14, BLACK); }
  for (const [s, d, w, y, c, look] of BOARDS) { const h = w / 2 * (w > 4 ? 0.5 : 0.62); standPost(...J.at(s, d), { kind: w > 4 ? 'signal' : 'plate', h: y + h, r: 0.07, legs: [-0.36, 0.36].map(e => J.at(s, d + e * w)) }, ({ plain: G }) => { const { box } = streetThings(G, J); G.stuff = STUFF.paint; for (const e of [-0.36, 0.36]) box(s, d + e * w, 0.05, 0.05, 0, y, STEEL); box(s, d, 0.06, w / 2, y - h, y + h, hb('#8b9091')); box(s - 0.07 * look, d, 0.01, w / 2 - 0.08, y - h + 0.08, y + h - 0.08, hb(c)); G.stuff = 0; }); }
  for (const q of SHELTERS) shelter(G, q); for (const q of GATES) gate(q); for (const [a, b] of STRIPED) striped(G, a, b);
  pipes(G); cyclones(G); tent(G); painted(); solidThings(jeSolids());
}

export { lmJelgavasIela };
