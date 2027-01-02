import * as THREE from 'three';
import { polyA } from '../core/geometry.js';
import { STUFF } from '../core/stuff.mjs';
import { hb, sh } from '../core/util.js';
import { std } from '../render/materials.js';
import { scene } from '../render/renderer.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { addPole } from '../world/poles.js';
import { standPost } from '../world/street-posts.js';
import { walkH } from '../world/walkgrid.js';
import { bench } from './bench.js';
import { lmBar, lmLathe } from './helpers.js';
import { BLACK, CONCRETE, solidThings, streetThings } from './street-things.js';
import { BENCHES, BINS, CABINETS, CONTAINERS, MASTS, POSTER, PUMPS, PX, SHED, SIGNS, WASH, pkSolids, shedPosts, washPosts, washWalls } from './piekrastes-street.mjs';

/* ---------- Piekrastes iela ----------
   Its blocks are built by src/buildings/kimija.mjs, its other houses are described in src/landmarks/piekrastes-data.mjs (src/fortress/town.js).
   The street is laid by src/world/streets.js after the plan of src/landmarks/piekrastes-street.mjs. Here is what stands beside it: the signs, the
   cabinets, the bins, the benches, the containers, the advertisement in its frame, the roofed car park "pik" opposite Raipoles iela, the car wash
   at Zeltkalna iela with its flagpoles, the mast and the wreath of the office No. 23. The pictures on the boards are our own. */
const GREEN = hb('#3f7a5f'), DARK_GREEN = hb('#1d5240'), SLATS = hb('#a9aaa6'), UNDER = hb('#55534e'), ORANGE = hb('#d0532b'), STEEL = hb('#8d9294'), PINE = hb('#1f3b3a'), FRAME = hb('#5c1c25');

/* ---- the boards ---- one picture for all: name → [x, y, width, height] in it */
const W = 1024, H = 512, AT = { wash: [0, 0, 620, 72], washSide: [0, 72, 940, 72], pik: [640, 150, 200, 180], park: [0, 150, 620, 64], wall: [0, 220, 620, 230], ad: [850, 150, 174, 300] };
function paint() {
  const cv = mkCanvas(W, H), g = cv.getContext('2d'), SANS = 'Arial, "Helvetica Neue", Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const text = (t, x, y, px, c, w, st = '900') => { g.font = `${st} 100px ${SANS}`; const k = Math.min(px, 100 * w / g.measureText(t).width); g.font = `${st} ${k}px ${SANS}`; g.fillStyle = c; g.fillText(t, x, y); };
  const car = (x, y, k, body) => { g.save(); g.translate(x, y); g.scale(k, k); poly(body, -40, 4, -36, -12, -26, -30, 26, -30, 36, -12, 40, 4, 40, 26, -40, 26); poly('#e8e8e6', -29, -12, -21, -25, 21, -25, 29, -12); for (const q of [-28, 28]) { box('#f4f4f2', q - 7, -3, 14, 10); box(body, q - 9, 24, 18, 10); } box('#9a9c9c', -14, 0, 28, 9); g.restore(); };
  const suds = (x, y) => { g.strokeStyle = '#f6d9cd'; g.lineWidth = 2.5; for (const [a, b, r] of [[0, 0, 9], [20, 7, 6], [38, -3, 11], [60, 6, 7], [78, -2, 9]]) { g.beginPath(); g.arc(x + a, y + b, r, 0, 7); g.stroke(); } };
  for (const [name, t] of [['wash', 1], ['washSide', 2]]) { const [x, y, w, h] = AT[name]; box('#d0532b', x, y, w, h); for (let i = 0; i < t; i++) text('CarWash', x + w * (i + 0.5) / t, y + h / 2, 52, '#f5efe8', 170); suds(x + 44, y + 36); suds(x + w - 130, y + 36); }
  { const [x, y, w, h] = AT.pik; poly('#f0eee8', x + w / 2, y, x + w, y + h, x, y + h); poly('#b8322c', x + w / 2, y + 16, x + w - 15, y + h - 9, x + 15, y + h - 9); g.save(); g.translate(x + w / 2, y + 126); g.transform(1, 0, -0.18, 1, 0, 0); text('pik', 0, 0, 76, '#f3efe6', 104); g.restore(); }
  { const [x, y, w, h] = AT.park; text('AUTOSTĀVVIETA', x + w / 2, y + h / 2 + 2, 62, '#b53a30', w - 10); }
  { // the end wall of the car wash: a white board, on it twice the same picture of a car under the jet
    const [x, y, w, h] = AT.wall; box('#dedfdd', x, y, w, h);
    for (const [e, c] of [[0, '#a9282b'], [310, '#2a2b2d']]) { text('CarWash', x + e + 58, y + 26, 24, '#6a6c6c', 90, '700'); box('#c62f33', x + e + 150, y + 62, 96, 124); poly('#dedfdd', x + e + 150, y + 62, x + e + 196, y + 62, x + e + 150, y + 120); car(x + e + 148, y + 140, 1.25, c); g.strokeStyle = '#2a2b2d'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + e + 198, y + 116); g.lineTo(x + e + 252, y + 96); g.stroke(); box('#c62f33', x + e + 12, y + 204, 286, 5); }
    box('#9fa2a2', x + 308, y, 4, h);
  }
  { // the advertisement: a cup of coffee, ours
    const [x, y, w, h] = AT.ad; box('#efe9dc', x, y, w, h); box('#b5322f', x, y, w, 66); text('KAFIJA', x + w / 2, y + 35, 40, '#fbf7ee', w - 24); g.fillStyle = '#fdfbf6'; g.beginPath(); g.ellipse(x + 82, y + 176, 54, 15, 0, 0, 7); g.fill(); poly('#fdfbf6', x + 28, y + 178, x + 136, y + 178, x + 116, y + 240, x + 48, y + 240); g.fillStyle = '#4b2c1d'; g.beginPath(); g.ellipse(x + 82, y + 177, 46, 11, 0, 0, 7); g.fill();
    g.strokeStyle = '#fdfbf6'; g.lineWidth = 9; g.beginPath(); g.arc(x + 136, y + 200, 17, -1.4, 1.5); g.stroke(); g.strokeStyle = '#c9b9a2'; g.lineWidth = 5; for (const q of [62, 84, 106]) { g.beginPath(); g.moveTo(x + q, y + 154); g.quadraticCurveTo(x + q - 12, y + 130, x + q, y + 112); g.quadraticCurveTo(x + q + 12, y + 98, x + q, y + 84); g.stroke(); } text('1,20 €', x + w / 2, y + 270, 38, '#b5322f', w - 40); }
  const t = toTex(cv, true, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const boards = { pos: [], nrm: [], uv: [], idx: [] };
// the board name from a to b (x, z), a on the left as one looks at it, between the heights y0 and y1, e metres before the wall
function board(name, a, b, y0, y1, e = 0.03) {
  const [x, y, w, h] = AT[name], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx, { pos, nrm, uv, idx } = boards, k = pos.length / 3;
  for (const [p, q, u, v] of [[a, y0, 0, 1], [b, y0, 1, 1], [b, y1, 1, 0], [a, y1, 0, 0]]) { pos.push(p[0] + nx * e, q, p[1] + nz * e); nrm.push(nx, 0, nz); uv.push((x + 1 + (w - 2) * u) / W, 1 - (y + 1 + (h - 2) * v) / H); }
  idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
}
function hangBoards() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(boards.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(boards.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(boards.uv, 2)); g.setIndex(boards.idx);
  const m = new THREE.Mesh(g, std({ map: paint(), roughness: 0.7, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide }, 'lm-pie-boards')); m.receiveShadow = true; m.userData.moves = true; boards.mesh = m; scene.add(m);   // moves: the pictures of the poster fall with it
}

// a place u metres along the line from (s, d) a to b and v metres to its right, as (x, y, z)
function frame(a, b) {
  const A = PX.at(...a), B = PX.at(...b), L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
  return { L, t: [tx, tz], n: [-tz, tx], at: (u, v, y) => [A[0] + tx * u - tz * v, y, A[1] + tz * u + tx * v], xz: (u, v) => [A[0] + tx * u - tz * v, A[1] + tz * u + tx * v] };
}
/* The roof of the car park: three rows of concrete columns, over them a low roof of green ribbed sheets, dark from below, its edges clad with grey
   slats, the gables green, on both the name */
function carPark(G) {
  const { front, deep, eaves, ridge } = SHED, F = frame(...front), [tx, tz] = F.t, [nx, nz] = F.n, over = 0.55, y0 = eaves - 0.55, mid = deep / 2, rise = (ridge - eaves) / (mid + over);
  const edge = -over, top = v => ridge - Math.abs(v - mid) * rise;
  for (const [s, d] of shedPosts()) { const [x, z] = PX.at(s, d), v = (x - F.at(0, 0, 0)[0]) * nx + (z - F.at(0, 0, 0)[2]) * nz, h = Math.abs(v - mid) < 1 ? ridge - 0.35 : eaves - 0.1; G.stuff = STUFF.stone; lmBar(G, [x, -0.3, z], [x, h, z], 0.36, CONCRETE); }
  G.stuff = STUFF.paint;
  // the beams along the rows, and across from row to row
  for (const v of [0.5, mid, deep - 0.5]) lmBar(G, F.at(0.2, v, v === mid ? ridge - 0.45 : eaves - 0.2), F.at(F.L - 0.2, v, v === mid ? ridge - 0.45 : eaves - 0.2), 0.28, sh(CONCRETE, 0.85));
  const n = Math.round((F.L - 1.2) / SHED.step);
  for (let i = 0; i <= n; i++) { const u = 0.6 + (F.L - 1.2) * i / n; lmBar(G, F.at(u, 0.5, eaves - 0.35), F.at(u, deep - 0.5, eaves - 0.35), 0.2, sh(CONCRETE, 0.8)); for (const g of [0.5, deep - 0.5]) lmBar(G, F.at(u, g, eaves - 0.15), F.at(u, mid, ridge - 0.3), 0.16, UNDER); }
  // the sheets, every metre another shade, so that the ribs are seen; the dark side of them
  const N = Math.round(F.L + 2 * over);
  for (const g of [-1, 1]) {
    const e = mid + g * (mid + over);
    for (let i = 0; i < N; i++) {
      const a = -over + i * (F.L + 2 * over) / N, b = -over + (i + 1) * (F.L + 2 * over) / N, k = a + (b - a) * 0.86;
      for (const [p, q, c] of [[a, k, 1], [k, b, 0.84]]) polyA(G, [F.at(p, e, eaves), F.at(q, e, eaves), F.at(q, mid, ridge), F.at(p, mid, ridge)], sh(GREEN, c * (i * 7 % 5 ? 1 : 0.97)), nx * g * 0.25, 1, nz * g * 0.25);
    }
    polyA(G, [F.at(-over, e, eaves - 0.06), F.at(F.L + over, e, eaves - 0.06), F.at(F.L + over, mid, ridge - 0.06), F.at(-over, mid, ridge - 0.06)], UNDER, 0, -1, 0);
    // the slats along the eaves
    for (let k = 0; k < 4; k++) { const y = y0 + k * 0.14; for (const o of [0, 0.05]) polyA(G, [F.at(-over, e + g * (0.02 - o), y), F.at(F.L + over, e + g * (0.02 - o), y), F.at(F.L + over, e + g * (0.02 - o), y + 0.12), F.at(-over, e + g * (0.02 - o), y + 0.12)], sh(SLATS, (o ? 0.6 : 1) - 0.05 * (k % 2)), nx * (o ? -g : g), 0, nz * (o ? -g : g)); }
  }
  lmBar(G, F.at(-over, mid, ridge + 0.03), F.at(F.L + over, mid, ridge + 0.03), 0.2, sh(GREEN, 0.8));
  for (const [u, g] of [[-over, -1], [F.L + over, 1]]) {
    const wall = (v0, v1, a0, a1, b0, b1, c, o) => polyA(G, [F.at(u + g * o, v0, a0), F.at(u + g * o, v1, b0), F.at(u + g * o, v1, b1), F.at(u + g * o, v0, a1)], c, tx * g, 0, tz * g);
    for (let i = 0; i < 40; i++) { const a = edge + i * (deep + 2 * over) / 40, b = edge + (i + 1) * (deep + 2 * over) / 40; wall(a, b, eaves - 0.02, top(a), eaves - 0.02, top(b), sh(DARK_GREEN, i % 2 ? 1 : 0.9), 0); }
    for (const q of [-1, 1]) polyA(G, [F.at(u - g * 0.06, mid + q * (mid + over), eaves - 0.02), F.at(u - g * 0.06, mid, eaves - 0.02), F.at(u - g * 0.06, mid, ridge - 0.05)], UNDER, -tx * g, 0, -tz * g);
    for (let k = 0; k < 4; k++) { const y = y0 + k * 0.14; for (const o of [0.03, -0.04]) { const s = Math.sign(o); polyA(G, [F.at(u + g * o, edge, y), F.at(u + g * o, deep + over, y), F.at(u + g * o, deep + over, y + 0.12), F.at(u + g * o, edge, y + 0.12)], sh(SLATS, (s > 0 ? 1 : 0.6) - 0.05 * (k % 2)), tx * g * s, 0, tz * g * s); } }
    for (const q of [-1, 1]) { const e = mid + q * (mid + over); for (const k of [0, 1]) wall(e, mid, eaves - 0.02 - 0.16 * k + 0.02, eaves + 0.12 - 0.16 * k + 0.02, ridge - 0.14 - 0.16 * k, ridge - 0.16 * k, sh(SLATS, k ? 0.92 : 1.02), 0.05); }
    const at = (v, w) => g < 0 ? [F.xz(u, v - w), F.xz(u, v + w)] : [F.xz(u, v + w), F.xz(u, v - w)];   // from left to right as one looks at the gable
    if (g < 0) board('pik', ...at(mid, 1.05), eaves + 0.25, eaves + 2.15, 0.08);
    board('park', ...at(mid, 2.6), y0 + 0.02, y0 + 0.54, 0.07);
  }
  G.stuff = STUFF.stone;
}
/* The car wash: a light roof on thin posts behind a broad fascia of orange with dark corners, walls of plastic between its bays, the one to the
   street painted */
function carWash(G, box) {
  const { roof, under, top } = WASH, Q = roof.map(q => PX.at(...q)), m = [0, 1].map(k => Q.reduce((v, q) => v + q[k], 0) / 4), P = (q, e, y) => { const L = Math.hypot(q[0] - m[0], q[1] - m[1]); return [q[0] + (q[0] - m[0]) / L * e, y, q[1] + (q[1] - m[1]) / L * e]; };
  G.stuff = STUFF.paint;
  for (const [s, d] of washPosts()) { const [x, z] = PX.at(s, d); lmBar(G, [x, -0.2, z], [x, under + 0.1, z], 0.13, STEEL); addPole(x, z, 0.07); }
  polyA(G, Q.map(q => P(q, 0, under + 0.02)), hb('#b9bbb8'), 0, -1, 0); polyA(G, Q.map(q => P(q, 0.1, top - 0.14)), hb('#d3d7d2'), 0, 1, 0);
  Q.forEach((a, i) => {
    const b = Q[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, g = nx * (a[0] + b[0] - 2 * m[0]) + nz * (a[1] + b[1] - 2 * m[1]) > 0 ? 1 : -1, A = P(a, 0.18, 0), B = P(b, 0.18, 0), on = (t, y, o = 0) => [A[0] + (B[0] - A[0]) * t + nx * g * o, y, A[2] + (B[2] - A[2]) * t + nz * g * o], c = 0.75 / L;
    const side = (t0, t1, y0, y1, col, o) => { for (const s of [1, -1]) polyA(G, [on(t0, y0, o * s), on(t1, y0, o * s), on(t1, y1, o * s), on(t0, y1, o * s)], s > 0 ? col : sh(col, 0.7), nx * g * s, 0, nz * g * s); };
    side(0, 1, under, top, ORANGE, 0.02); side(0, 1, top - 0.06, top + 0.02, sh(STEEL, 1.15), 0.05);
    for (const [t, e] of [[0, 1], [1, -1]]) polyA(G, [on(t, under - 0.12, 0.05), on(t + e * c * 0.7, under - 0.12, 0.05), on(t + e * c * 1.5, top, 0.05), on(t, top, 0.05)], PINE, nx * g, 0, nz * g);
    const left = g > 0 ? [0, 1] : [1, 0], E = e => { const q = on(left[0] + (left[1] - left[0]) * e, 0, 0.03); return [q[0], q[2]]; };   // as one looks at it from outside
    board(i % 2 ? 'washSide' : 'wash', E(c * 1.6), E(1 - c * 1.6), under + 0.08, top - 0.1, 0.02);
  });
  const W4 = washWalls(), PALE = hb('#cfd3d2');
  W4.forEach(([a, b], i) => {
    const A = PX.at(...a), B = PX.at(...b), L = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = -(B[1] - A[1]) / L, nz = (B[0] - A[0]) / L;
    for (const s of [1, -1]) polyA(G, [[A, 0.28], [B, 0.28], [B, 2.3], [A, 2.3]].map(([p, y]) => [p[0] + nx * 0.03 * s, y, p[1] + nz * 0.03 * s]), s > 0 ? PALE : sh(PALE, 0.94), nx * s, 0, nz * s);
    for (const y of [0.28, 2.3]) lmBar(G, [A[0], y, A[1]], [B[0], y, B[1]], 0.07, STEEL);
    if (!i) { const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; lmBar(G, [M[0], -0.2, M[1]], [M[0], under, M[1]], 0.12, STEEL); board('wall', A, B, 0.32, 2.26, 0.05); }
    else lmLathe(G, A[0], A[1], 1.1, [[0.12, 0], [0.12, 0.7], [0, 0.75]], 8, hb('#c8281f'));
  });
  for (const [s, d, a, b, h, c] of PUMPS) { box(s, d, a, b, 0, h, hb(c)); box(s, d, a + 0.04, b + 0.04, h, h + 0.06, sh(hb(c), 0.75)); }
  { const [s, d, , , h] = PUMPS[0]; for (const e of [-0.28, 0.28]) { const q = (u, y) => { const p = PX.at(s + e, d + u); return [p[0], y, p[1]]; }, R = [[0, h], [0.05, h + 0.75], [0.3, h + 1.15], [0.65, h + 1.05], [0.85, h + 0.5], [0.9, 0.9]]; for (let i = 1; i < R.length; i++) lmBar(G, q(...R[i - 1]), q(...R[i]), 0.07, hb('#c8281f')); } }
  for (const [s, d] of MASTS) { const [x, z] = PX.at(s, d); standPost(x, z, { kind: 'flag', h: 9.12, r: 0.1 }, ({ plain: G }) => lmLathe(G, x, z, 0, [[0.16, 0], [0.16, 0.06], [0.075, 0.08], [0.05, 9], [0.08, 9.03], [0, 9.12]], 8, hb('#3a3d40'))); }
  G.stuff = STUFF.stone;
}
// the advertisement between two posts under a small arched hat, the same on both its sides
function poster() {
  const v0 = boards.pos.length / 3;   // the two pictures, in the mesh of the boards
  const [s, d] = POSTER, A = PX.at(s, d - 0.66), B = PX.at(s, d + 0.66), [, , ux, uz] = PX.mid(s);
  standPost(...PX.at(s, d), { kind: 'plate', h: 2.82, r: 0.08, legs: [A, B], also: () => [{ geo: boards.mesh.geometry, v0, v1: v0 + 8, nrm: true }] }, ({ plain: G }) => { G.stuff = STUFF.paint;
  for (const q of [A, B]) { lmBar(G, [q[0], -0.2, q[1]], [q[0], 2.6, q[1]], 0.13, FRAME); }
  for (const y of [0.45, 2.38]) lmBar(G, [A[0], y, A[1]], [B[0], y, B[1]], 0.14, FRAME);
  const m = PX.at(s, d); for (let i = 0; i < 6; i++) { const at = k => { const t = k / 6, y = 2.6 + 0.22 * Math.sin(Math.PI * t), e = -0.1 + 1.2 * t; return [A[0] + (B[0] - A[0]) * e, y, A[1] + (B[1] - A[1]) * e]; }; lmBar(G, at(i), at(i + 1), 0.2, sh(FRAME, 1.1)); }
  const P = (q, o) => [q[0] + ux * o, q[1] + uz * o]; for (const g of [1, -1]) polyA(G, [A, B, B, A].map((q, i) => { const p = P(q, 0.03 * g); return [p[0], i < 2 ? 0.45 : 2.38, p[1]]; }), sh(FRAME, 0.9), ux * g, 0, uz * g); G.stuff = 0; });
  const m = PX.at(s, d), e = 0.08, L = [m[0] + (A[0] - m[0]) * (1 - e), m[1] + (A[1] - m[1]) * (1 - e)], R = [m[0] + (B[0] - m[0]) * (1 - e), m[1] + (B[1] - m[1]) * (1 - e)];
  board('ad', L, R, 0.55, 2.3, 0.05); board('ad', R, L, 0.55, 2.3, 0.05);
}
// on the office No. 23: the mast on its roof with two horns and its stays, the wreath with a star on the bevelled wall
function office(G) {
  const [x, z] = PX.at(805.4, -42.5), Y = 11.6; G.stuff = STUFF.paint; lmBar(G, [x, Y, z], [x, Y + 9, z], 0.13, STEEL);
  for (const y of [5, 8.6]) for (let i = 0; i < 3; i++) lmBar(G, [x, Y + y, z], [x + 4.2 * Math.cos(i * 2.09 + 0.4), Y + 0.4, z + 4.2 * Math.sin(i * 2.09 + 0.4)], 0.02, sh(STEEL, 0.7));
  for (const a of [0.6, 3.7]) { const c = Math.cos(a), s = Math.sin(a); lmBar(G, [x, Y + 9, z], [x + 0.35 * c, Y + 9, z + 0.35 * s], 0.3, hb('#d5d7d6')); lmBar(G, [x + 0.35 * c, Y + 9, z + 0.35 * s], [x + 0.6 * c, Y + 9, z + 0.6 * s], 0.46, hb('#c6c9c8')); }
  const A = PX.at(807.6, -33.5), B = PX.at(812.6, -35.2), L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, D = PX.at(810, 0), g = -tz * (D[0] - A[0]) + tx * (D[1] - A[1]) > 0 ? 1 : -1, BRONZE = hb('#3b332b');
  const on = (u, y) => [A[0] + tx * (3.1 + u) - tz * g * 0.1, 7.7 + y, A[1] + tz * (3.1 + u) + tx * g * 0.1], ray = (a, r) => on(r * Math.sin(a), r * Math.cos(a));
  for (let i = 0; i < 20; i++) { lmBar(G, ray(i * Math.PI / 10, 0.85), ray((i + 1) * Math.PI / 10, 0.85), 0.13, BRONZE); if (i % 2) lmBar(G, ray(i * Math.PI / 10, 0.85), ray(i * Math.PI / 10 + 0.1, 1.08), 0.07, BRONZE); }
  for (let i = 0; i < 5; i++) lmBar(G, ray(i * 1.2566, 0.66), ray((i + 2) * 1.2566, 0.66), 0.09, sh(BRONZE, 1.3)); G.stuff = STUFF.stone;
}
function lmPiekrastesIela(K) {
  const G = K.plain, { box, sign, cabinet, bin } = streetThings(G, PX);
  for (const q of SIGNS) sign(...q); for (const q of CABINETS) cabinet(...q); for (const q of BINS) bin(...q);
  for (const [s, d, side] of BENCHES) { const [x, z] = PX.at(s, d), [, , ux, uz] = PX.mid(s); bench(x, z, Math.atan2(-uz * side, -ux * side), { length: 1.9, floor: walkH(x, z), wood: '#4a3a30' }); }
  for (const [s, d, c, bell] of CONTAINERS) {
    const col = hb(c), [x, z] = PX.at(s, d);
    if (bell) { lmLathe(G, x, z, 0, [[0.72, 0], [0.74, 0.12], [0.68, 0.18], [0.66, 0.9], [0.52, 1.3], [0.28, 1.52], [0, 1.58]], 16, col); continue; }
    box(s, d, 0.64, 0.5, 0.14, 1.12, col); box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); box(s, d, 0.5, 0.4, 0, 0.14, BLACK);
  }
  carPark(G); carWash(G, box); poster(); office(G); hangBoards();
  solidThings(pkSolids());
}

export { lmPiekrastesIela };
