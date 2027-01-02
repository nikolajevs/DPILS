import { STATE } from '../core/state.js';
import { GB, box, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { area2, bbox, hash, hb, reversed, sh, triangulate } from '../core/util.js';
import { groundMaterial } from '../render/materials.js';
import { scene } from '../render/renderer.js';
import { M_DIRT, M_PAVE } from '../world/data.js';
import { groundSurf } from '../world/ground.js';
import { addLight } from '../world/lamp-light.js';
import { standPost } from '../world/street-posts.js';
import { TERR, lawnLift, subTris, terrainH } from '../world/terrain.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { bench } from './bench.js';
import { LM_TREES } from './core.js';
import { record } from './fuel.js';
import { lmBar, lmLathe } from './helpers.js';
import { plantFlowers } from './unity-square.js';
import { BACK, BASIN, BEDS, BENCHES, BINS, CHEEK, DISCS, DP_BLOCKS, DP_WALLS, FAN, FLAME, FORECOURT, HEDGE, ISLES, JETS, LAMPS, LOW, M, PAVER, PLANTER, PLAZA, RINGSIDE, SHRUBS, SLABS, SLOPE, STATUE, TAPS, TERRACE, TOP, TREAD, TREES, T_OPEN, T_STEP, T_Y, UP, WAYS, Y, oval, pip, rectM, rim, round, steles } from './dubrovin-plan.mjs';

/* ---------- the park of Dubrovin ----------
   What dubrovin-plan.mjs lays out, drawn: the oval fountain with its parapet of rubble granite, the sunken walk round it and
   the steps and the ramp down to it, the jets, the beds and the yellow benches on the wall; the terrace of grey slabs with
   Pāvels Dubrovins and his dog, and three discs of steel behind him; the square of the memorial with its long steps, the red
   bed with the names, the platform with the black box, six steles like the rays of a crown and the terrace they stand on; the
   lamps, bins and benches of the whole park. The turf is src/world/dubrovin-lawns.mjs, the paths are laid with the streets.
   Everything built has heights of its own (ABS): the terrain is dug away under it. */
const ABS = (x, y, z) => -terrainH(x, z), level = (x, z) => { const b = terrainH(x, z) + lawnLift(x, z); return (X, y, Z) => { const t = terrainH(X, Z); return y <= 0.05 ? Math.min(b, t) - 0.3 - t - y : b - t; }; };
const stand = (x, z, draw) => { const was = STATE.GBC; STATE.GBC = level(x, z); try { draw(); } finally { STATE.GBC = was; } };
let seed = 1882; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, TAU = 2 * Math.PI, DEG = Math.PI / 180;
const MORTAR = hb('#8c8371'), CONCRETE = hb('#aaa79f'), WHITE = hb('#cfcdc4'), OLIVE = hb('#5f5d45'), PAV = hb(PAVER.col), GREY = hb('#85827f'), DARK = hb('#3d3b3b'), BLACK = hb('#1d1d20'), BRONZE = hb('#352f29'), STEEL = hb('#c3c8cb'), POST = hb('#4b4f52'), LEAF = hb('#44602a');
const RUBBLE = ['#7c6a64', '#857c76', '#73716e', '#8f8a82', '#666362', '#7d6b65', '#96918a', '#79726e'].map(hb), COBBLE = ['#645c59', '#736e6b', '#565453', '#75645d', '#827d77', '#4b4949'].map(hb), TILE = ['#5f5956', '#6a625d', '#57514f', '#6f6863', '#625854'].map(hb);
const any = L => L[Math.floor(rnd() * L.length)];

/* A floor: paving with a depth of its own, for the walk below the lawns round it and the slabs above them. The grounds
   write none, one of them would paint over the wall before it */
const floorMat = (hard, key) => groundMaterial({ userData: { hard } }, 1 / 4, 0.5, key, '', { attrs: '', vars: '', pars: '', vert: '' });
// a flat outline at the height y; F: the frame its courses run along
function flat(b, ring, y, col, kind, F = null) {
  let r = Float32Array.from(ring.flat()); if (area2(r) < 0) r = reversed(r); const { flat: P, tris } = triangulate([r]), v = b.v; b.ensure(P.length / 2);
  for (let i = 0; i < P.length; i += 2) { const k = b.vert(P[i], y, P[i + 1], 0, 1, 0, col), q = F ? F.to(P[i], P[i + 1]) : [P[i], P[i + 1]]; b.laid(k, q[0], q[1], kind); }
  for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
}
const add = (b, mat, order, clear = true) => { const m = b.mesh(mat); if (!m) return; m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; m.userData.clear = clear; scene.add(m); };
// paving or earth that lies on the ground as it is drawn
function sheet(rings, mat, col, order, kind = LAY.OLD) {
  const was = STATE.GBC; STATE.GBC = null;
  const R = rings.map((q, i) => { const r = Float32Array.from(q.flat()); return area2(r) < 0 !== i > 0 ? reversed(r) : r; }), t = triangulate(R), { flat: P, tris } = TERR.on ? subTris(t.flat, t.tris, 0.05) : t, b = new GB(false); b.layKind = kind; b.ensure(P.length / 2); const v = b.v;
  for (let i = 0; i < P.length; i += 2) b.vert(P[i], TERR.on ? Math.max(0, groundSurf(P[i], P[i + 1]) - terrainH(P[i], P[i + 1])) : 0, P[i + 1], 0, 1, 0, col);
  for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
  STATE.GBC = was; add(b, mat, order);
}
// a strip round the parapet from e0 at the height y0 to e1 at y1, seen from above or, if it stands, from out (1) or in (−1)
function hoop(G, e0, y0, e1, y1, col, side = 0, f0 = 0, f1 = TAU, n = 120) {
  const N = Math.max(1, Math.round((f1 - f0) / TAU * n)), at = (f, e, y) => { const p = oval(f, e); return [p[0], y, p[1]]; };
  for (let i = 0; i < N; i++) { const a = f0 + (f1 - f0) * i / N, b = f0 + (f1 - f0) * (i + 1) / N, q = oval((a + b) / 2); polyA(G, [at(a, e0, y0), at(b, e0, y0), at(b, e1, y1), at(a, e1, y1)], col, q[2] * side, side ? 0 : 1, q[3] * side); }
}
/* Stones set in mortar on a surface P(s, t), s over its length L and t over its height T, both in metres, its normal n(s) */
function stones(G, P, n, L, T, w, h, cols, { gap = 0.012, out = 0.008, wild = 0.2 } = {}) {
  const rows = Math.max(1, Math.round(T / h)), dh = T / rows;
  for (let r = 0; r < rows; r++) for (let s = r % 2 ? -w * 0.4 : 0; s < L - 0.02;) {
    const e = Math.min(L, s + w * (1 + (rnd() - 0.5) * 2 * wild * 1.6)), a = Math.max(0, s) + gap, b = e - gap; s = e; if (b - a < 0.03) continue;
    const j = () => (rnd() - 0.5) * wild * dh * 0.5, t0 = r * dh + gap, t1 = (r + 1) * dh - gap, N = n((a + b) / 2);
    polyA(G, [[a, t0 + Math.abs(j())], [b, t0 + Math.abs(j())], [b, t1 - Math.abs(j())], [a, t1 - Math.abs(j())]].map(q => P(...q).map((v, k) => v + N[k] * out)), sh(any(cols), 0.9 + 0.2 * rnd()), ...N);
  }
}
// metres along the oval at e from the angle 0, and back
const rounds = new Map();
function lap(e) { let t = rounds.get(e); if (t) return t; const N = 720, S = [0]; for (let i = 0; i < N; i++) { const a = oval(i * TAU / N, e), b = oval((i + 1) * TAU / N, e); S.push(S[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } t = { S, len: S[N], s: f => { const q = f / TAU * N, i = Math.max(0, Math.min(N - 1, Math.floor(q))); return S[i] + (S[i + 1] - S[i]) * (q - i); }, f: s => { let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } return (lo + (s - S[lo]) / (S[lo + 1] - S[lo])) / N * TAU; } }; rounds.set(e, t); return t; }

/* ---- the fountain ---- */
function fountain(G, b) {
  const { walk, wall, cap } = BASIN, B = Y.walk;
  // the walk between the two walls, its courses round the water
  const N = 180, L = lap(walk / 2), v0 = b.v;
  for (let i = 0; i <= N; i++) for (const e of [-0.02, wall]) { const f = i * TAU / N, p = oval(f, e), k = b.vert(p[0], B, p[1], 0, 1, 0, PAV); b.laid(k, i === N ? L.len : L.s(f), e, LAY.OLD); }
  for (let i = 0; i < N; i++) { const k = v0 + 2 * i; b.triUp(k, k + 1, k + 2); b.triUp(k + 1, k + 3, k + 2); }
  // the parapet: rubble in yellow mortar on its cap, concrete without, white within
  hoop(G, 0, B - 0.05, 0, Y.cap, CONCRETE, 1); hoop(G, -cap, Y.cap - 0.008, 0, Y.cap - 0.008, MORTAR);
  const C = lap(-cap / 2), up = () => [0, 1, 0]; stones(G, (s, t) => { const p = oval(C.f(s), -t); return [p[0], Y.cap - 0.008, p[1]]; }, up, C.len, cap, 0.25, 0.17, RUBBLE, { wild: 0.45 });
  hoop(G, -cap, Y.cap - 0.008, -cap, SLOPE[0][1], WHITE, -1);
  for (let i = 1; i < SLOPE.length; i++) { const [e0, y0] = SLOPE[i - 1], [e1, y1] = SLOPE[i]; hoop(G, e0, y0, e1, y1, i > 1 ? OLIVE : WHITE); }
  // the wall round the walk: cobbles of granite, open at the ways
  for (const [f0, f1] of rim(0, TAU)) {
    hoop(G, walk, B - 0.05, walk, Y.wall, sh(MORTAR, 0.72), -1, f0, f1); hoop(G, walk, Y.wall, wall, Y.wall, sh(MORTAR, 0.8), 0, f0, f1); hoop(G, wall, Y.lawn - 0.5, wall, Y.wall, sh(MORTAR, 0.7), 1, f0, f1);
    const A = lap(walk), s0 = A.s(f0), len = (f1 >= TAU - 1e-6 ? A.len : A.s(f1)) - s0, at = (s, e, y) => { const p = oval(A.f(Math.min(A.len - 1e-3, s0 + s)), e); return [p[0], y, p[1]]; };
    stones(G, (s, t) => at(s, walk, B + t), s => { const p = oval(A.f(Math.min(A.len - 1e-3, s0 + s))); return [-p[2], 0, -p[3]]; }, len, Y.wall - B, 0.2, 0.14, COBBLE);
    stones(G, (s, t) => at(s, walk + t, Y.wall), up, len, wall - walk, 0.22, 0.2, COBBLE);
  }
  for (const w of WAYS) way(G, b, w);
}
// steps of granite, or the ramp, with a wall on each side
function way(G, b, w) {
  const { F, hw, n } = w, h = Y.lawn - Y.walk, p = (u, v, y) => { const q = F.at(u, v); return [q[0], y, q[1]]; }, N = [F.ux, 0, F.uz], V = [-F.uz, 0, F.ux];
  if (n) for (let k = 0; k < n; k++) {
    const u0 = k * TREAD, u1 = k + 1 < n ? u0 + TREAD : u0 + 0.36, y = Y.walk + h * (k + 1) / n, y0 = y - h / n - 0.02, m = Math.max(2, Math.round(2 * hw / 1.1));
    for (let i = 0; i < m; i++) { const a = -hw + 2 * hw * i / m + 0.003, c = -hw + 2 * hw * (i + 1) / m - 0.003, col = sh(GREY, 0.92 + 0.14 * rnd()); polyA(G, [p(u0, a, y0), p(u0, c, y0), p(u0, c, y), p(u0, a, y)], sh(col, 0.8), -N[0], 0, -N[2]); polyA(G, [p(u0, a, y), p(u0, c, y), p(u1, c, y), p(u1, a, y)], col, 0, 1, 0); }
  }
  // the pavers behind the steps, those of the ramp
  const strip = (u0, y0, u1, y1) => { const at = [[u0, -hw, y0], [u0, hw, y0], [u1, hw, y1], [u1, -hw, y1]], v = b.v, l = Math.hypot(u1 - u0, y1 - y0), nu = -(y1 - y0) / l, ny = (u1 - u0) / l; for (const [u, q, y] of at) { const c = F.at(u, q), k = b.vert(c[0], y, c[1], F.ux * nu, ny, F.uz * nu, PAV); b.laid(k, q, u, LAY.OLD); } b.triUp(v, v + 1, v + 2); b.triUp(v, v + 2, v + 3); };
  if (n) strip(w.top + 0.36, Y.lawn, w.end, Y.lawn); else { strip(-0.45, Y.walk + 0.004, 0, Y.walk + 0.004); strip(0, Y.walk + 0.004, w.run, Y.lawn); strip(w.run, Y.lawn, w.end, Y.lawn); }
  const end = n ? w.top + 0.3 : w.run - 0.6, s0 = -0.12, len = end - s0, H = Y.wall - Y.walk;
  for (const g of [-1, 1]) {
    const a = g * hw, c = g * (hw + CHEEK), put = (A, n2, col) => polyA(G, A.map(q => p(...q)), col, ...n2), side = [-g * V[0], 0, -g * V[2]];
    put([[s0, a, Y.walk], [end, a, Y.walk], [end, a, Y.wall], [s0, a, Y.wall]], side, sh(MORTAR, 0.72)); put([[s0, a, Y.wall], [end, a, Y.wall], [end, c, Y.wall], [s0, c, Y.wall]], [0, 1, 0], sh(MORTAR, 0.8));
    put([[s0, c, Y.lawn - 0.5], [end, c, Y.lawn - 0.5], [end, c, Y.wall], [s0, c, Y.wall]], side.map(q => -q), sh(MORTAR, 0.7)); put([[end, a, Y.lawn - 0.5], [end, c, Y.lawn - 0.5], [end, c, Y.wall], [end, a, Y.wall]], N, COBBLE[1]); put([[s0, a, Y.walk], [s0, c, Y.walk], [s0, c, Y.wall], [s0, a, Y.wall]], N.map(q => -q), COBBLE[1]);
    stones(G, (s, t) => p(s0 + s, a, Y.walk + t), () => side, len, H, 0.2, 0.14, COBBLE); stones(G, (s, t) => p(s0 + s, a + g * t, Y.wall), () => [0, 1, 0], len, CHEEK, 0.22, 0.15, COBBLE);
  }
}
/* The water in the air, into the builder of the jets of all the parks (parks.js): a plume over the middle, two dozen arcs thrown
   outwards round it and a ring of low ones, each a ribbon that widens and breaks up as it falls */
function dubrovinJets(J) {
  const was = STATE.GBC; STATE.GBC = ABS; const [x, z] = JETS, W = Y.water, C = hb('#eef6fb');
  const arc = (a, r0, r1, top, wide = 0.055) => {
    const N = 9, W0 = wide, c = Math.cos(a), s = Math.sin(a), at = t => { const r = r0 + (r1 - r0) * t; return [x + c * r, W + 4 * top * t * (1 - t) + 0.05 * (1 - t), z + s * r]; };
    for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, p = at(t0), q = at(t1), w0 = 0.014 + W0 * t0 * t0, w1 = 0.014 + W0 * t1 * t1; polyA(J, [[p[0] - s * w0, p[1], p[2] + c * w0], [q[0] - s * w1, q[1], q[2] + c * w1], [q[0] + s * w1, q[1], q[2] - c * w1], [p[0] + s * w0, p[1], p[2] - c * w0]], C, 0, 1, 0); polyA(J, [[p[0], p[1] - w0, p[2]], [q[0], q[1] - w1, q[2]], [q[0], q[1] + w1, q[2]], [p[0], p[1] + w0, p[2]]], C, -s, 0, c); }
    const e = at(1); if (top < 3) lmLathe(J, e[0], e[2], W, [[0.26, 0.01], [0.09, 0.07], [0.02, 0.2]], 7, C);
  };
  for (let k = 0; k < 46; k++) { const h = 8.6 * (1 - 0.62 * rnd() ** 1.6), a = rnd() * TAU; arc(a, 0.04 + 0.1 * rnd(), 0.35 + (0.5 + 0.9 * rnd()) * h / 8.6, h, 0.05); }   // the plume: thin threads that fall back round it
  lmLathe(J, x, z, W, [[1.6, 0], [1, 0.1], [0.4, 0.32]], 12, C);
  for (let k = 0; k < 24; k++) arc(k / 24 * TAU, 3.4, 10.6 + 0.5 * rnd(), 2.6); for (let k = 0; k < 10; k++) arc((k + 0.5) / 10 * TAU, 5.4, 2, 1.5);
  STATE.GBC = was;
}
// the head of a tall flower: a spindle, its widest part below the middle
function spike(G, [x, y, z], r, col) {
  const a = rnd() * TAU, P = [0, 1, 2, 3].map(k => [x + Math.cos(a + k * TAU / 4) * r, y - 0.05, z + Math.sin(a + k * TAU / 4) * r]);
  P.forEach((p, k) => { const q = P[(k + 1) % 4], n = [(p[0] + q[0]) / 2 - x, 0, (p[2] + q[2]) / 2 - z]; polyA(G, [p, q, [x, y + 0.1, z]], col, n[0], 0.01, n[2]); polyA(G, [p, q, [x, y - 0.13, z]], sh(col, 0.8), n[0], -0.01, n[2]); });
}
// earth with a brick edge, high blue and violet flowers behind, white ones along the walk
function beds(G, flowers) {
  const EDGE = hb('#8c5a45'), LILAC = hb('#6d5a8e'), BLUE = hb('#5a68a0');
  const earth = new GB(false);
  BEDS.forEach((r, i) => {
    flat(earth, r, Y.lawn + 0.02, hb('#40342b'), 0); const bb = bbox(Float32Array.from(r.flat())), y = Y.lawn;
    const n = r.length / 2; for (let k = n; k + 1 < 2 * n; k++) lmBar(G, [r[k][0], y + 0.03, r[k][1]], [r[k + 1][0], y + 0.03, r[k + 1][1]], 0.1, EDGE);
    for (let x = bb[0]; x < bb[2]; x += 0.36) for (let z = bb[1]; z < bb[3]; z += 0.36) {
      const px = x + rnd() * 0.3, pz = z + rnd() * 0.3; if (!pip(px, pz, r)) continue; const [e] = round(px, pz), out = e - BASIN.wall; if (out < 0.15 || e > 4.4) continue;
      if (out < 1.15) {   // a tuft: a few leaning stems with their heads
        const m = 3 + Math.floor(rnd() * 4), H = 0.55 + rnd() * 0.55, col = rnd() < 0.62 ? LILAC : rnd() < 0.7 ? BLUE : hb('#566b3c');
        for (let q = 0; q < m; q++) { const a = rnd() * TAU, d = 0.05 + rnd() * 0.16, h = H * (0.8 + rnd() * 0.3), g = [px + Math.cos(a) * d, y + h, pz + Math.sin(a) * d]; lmBar(G, [px, y - 0.1, pz], g, 0.014, LEAF); spike(G, g, 0.02 + 0.014 * rnd(), sh(col, 0.85 + 0.35 * rnd())); }
        if (rnd() < 0.6) flowers.push([6, px, y - terrainH(px, pz), pz, 1 + rnd() * 0.6]);
      } else flowers.push([rnd() < 0.8 ? 4 : i % 2 ? 6 : 5, px, y - terrainH(px, pz), pz, 0.95 + rnd() * 0.5]);
    }
  });
  add(earth, floorMat('earth', 'dp-dirt'), -36.45);
}

/* ---- Dubrovins ---- */
// a body of oval sections [y, half across, half deep, forward], its front along (ux, uz)
function body(G, x, z, ux, uz, S, col, n = 10) {
  const at = ([y, a, d, f = 0, s = 0], k) => { const t = k / n * TAU, p = Math.cos(t) * d + f, q = Math.sin(t) * a + s; return [x + ux * p - uz * q, y, z + uz * p + ux * q]; };
  // smooth all round: every ring of corners carries the slope of the bands beside it
  const ids = S.map((_, i) => Array.from({ length: n }, (_, k) => { const t = k / n * TAU, p = Math.cos(t), q = Math.sin(t), a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], up = (a[1] + a[2] - b[1] - b[2]) / 2 / Math.max(0.02, b[0] - a[0]), l = Math.hypot(1, up), c = at(S[i], k); return G.vert(c[0], c[1], c[2], (ux * p - uz * q) / l, up / l, (uz * p + ux * q) / l, col); }));
  for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < n; k++) { const m = (k + 1) % n, [a, b, c, d] = [ids[i][k], ids[i][m], ids[i + 1][m], ids[i + 1][k]]; G.tri(a, c, b); G.tri(a, d, c); }
}
// convex outline with its sides from the first to the n-th moved in by d
function inset(R, d, n) {
  let P = R; const cx = R.reduce((a, p) => a + p[0], 0) / R.length, cz = R.reduce((a, p) => a + p[1], 0) / R.length;
  for (let i = 0; i < n; i++) { const [a, b] = [R[i], R[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l; if (nx * (cx - a[0]) + nz * (cz - a[1]) < 0) { nx = -nx; nz = -nz; }
    const f = p => (p[0] - a[0]) * nx + (p[1] - a[1]) * nz - d, Q = []; P.forEach((p, k) => { const q = P[(k + 1) % P.length], s = f(p), t = f(q); if (s >= 0) Q.push(p); if (s * t < 0) { const m = s / (s - t); Q.push([p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]); } }); P = Q; }
  return P;
}
// the sides of a slab with the outline P between y0 and y1
function sides(G, P, y0, y1, col) {
  const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], nx = q[1] - p[1], nz = p[0] - q[0], g = Math.sign(nx * (p[0] - cx) + nz * (p[1] - cz)) || 1; polyA(G, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], sh(col, 0.94 + 0.08 * (i % 2)), nx * g, 0, nz * g); });
}
function terrace(G, b) {
  T_Y.forEach((y, k) => { const P = k ? inset(TERRACE, k * T_STEP, T_OPEN) : TERRACE; flat(b, P, y, GREY, LAY.PLATE); sides(G, P, k ? T_Y[k - 1] - 0.01 : y - 0.7, y, sh(GREY, 0.86)); });
  const { x, z, a } = STATUE, ux = Math.cos(a), uz = Math.sin(a), y = T_Y[1], at = (u, v, h) => [x + ux * u - uz * v, y + h, z + uz * u + ux * v], C = BRONZE, L = sh(BRONZE, 1.25);
  for (const g of [-1, 1]) { const f = g > 0 ? 0.1 : -0.05; body(G, x, z, ux, uz, [[y, 0.055, 0.15, f + 0.05, g * 0.11], [y + 0.07, 0.05, 0.11, f, g * 0.11], [y + 0.5, 0.07, 0.08, f * 0.6, g * 0.1], [y + 0.9, 0.1, 0.11, 0, g * 0.09]], C, 8); }
  body(G, x, z, ux, uz, [[y + 0.42, 0.29, 0.23, -0.02], [y + 0.75, 0.24, 0.19], [y + 1.08, 0.19, 0.145], [y + 1.3, 0.225, 0.15, 0.01], [y + 1.46, 0.23, 0.135], [y + 1.54, 0.15, 0.1], [y + 1.58, 0.06, 0.06]], C, 14);   // the long coat
  body(G, x, z, ux, uz, [[y + 1.52, 0.065, 0.07, 0.01], [y + 1.62, 0.07, 0.085, 0.03], [y + 1.72, 0.085, 0.1, 0.02], [y + 1.8, 0.078, 0.092, 0.01], [y + 1.86, 0.03, 0.04]], L, 12); lmBar(G, at(0.12, 0, 1.68), at(0.13, 0, 1.63), 0.03, L); lmBar(G, at(0.09, -0.04, 1.6), at(0.09, 0.04, 1.6), 0.045, C);   // the head, the nose, the beard
  for (const [g, E, H] of [[-1, [0.02, -0.33, 1.14], [0.2, -0.27, 0.98]], [1, [-0.04, 0.33, 1.14], [0.06, 0.34, 0.86]]]) { const S = [0, g * 0.23, 1.45]; lmBar(G, at(...S), at(...E), 0.105, C); lmBar(G, at(...E), at(...H), 0.085, C); for (const [q, w, col] of [[S, 0.072, C], [E, 0.06, C], [H, 0.05, L]]) { const [px, py, pz] = at(...q); lmLathe(G, px, pz, py - w, [[0, 0], [w * 0.8, w * 0.4], [w, w], [w * 0.8, w * 1.6], [0, w * 2]], 8, col); } }
  for (const g of [-1, 1]) { lmBar(G, at(0.11, g * 0.085, 1.53), at(0.17, g * 0.02, 1.2), 0.035, L); lmBar(G, at(0.155, 0, 1.2), at(0.215, 0, 0.44), 0.02, L); }   // the lapels and the edge of the coat
  lmBar(G, at(0.24, -0.27, 0.95), at(0.3, -0.29, 0), 0.025, C);   // his stick
  { const d = (u, v, h) => at(0.36 + u * 1.35, 0.6 + v * 1.35, h * 1.35); for (const [u, v] of [[-0.13, -0.05], [-0.13, 0.05], [0.13, -0.05], [0.13, 0.05]]) lmBar(G, d(u, v, 0), d(u, v, 0.24), 0.05, C); lmBar(G, d(-0.2, 0, 0.26), d(0.19, 0, 0.28), 0.19, C); lmBar(G, d(0.12, 0, 0.28), d(0.24, 0, 0.44), 0.13, C); lmBar(G, d(0.17, 0, 0.44), d(0.37, 0, 0.42), 0.11, L); for (const v of [-0.05, 0.05]) lmBar(G, d(0.2, v, 0.46), d(0.19, v, 0.54), 0.04, C); lmBar(G, d(-0.18, 0, 0.3), d(-0.3, 0, 0.44), 0.04, C); }   // the dog
  // three discs of rings on their posts, turned to the fountain
  DISCS.forEach(([dx, dz], i) => {
    const g = a + [-0.35, 0.05, 0.45][i], c = Math.cos(g), s = Math.sin(g), h = [3.1, 2.7, 3.3][i], Y0 = Math.max(terrainH(dx, dz), T_Y[0]), P = (r, t, o) => [dx - s * Math.cos(t) * r + c * o, Y0 + h + Math.sin(t) * r, dz + c * Math.cos(t) * r + s * o], n = 24;
    lmLathe(G, dx, dz, Y0 - 0.3, [[0.04, 0], [0.04, h + 0.3]], 8, STEEL);
    for (let k = 0; k < n; k++) for (const [r0, r1] of [[0, 0.13], [0.19, 0.32], [0.38, 0.5], [0.56, 0.68]]) for (const o of [1, -1]) polyA(G, [P(r0, k / n * TAU, o * 0.05), P(r1, k / n * TAU, o * 0.05), P(r1, (k + 1) / n * TAU, o * 0.05), P(r0, (k + 1) / n * TAU, o * 0.05)], sh(STEEL, 0.86 + 0.26 * ((k * 7 + i) % 5) / 4), c * o, 0, s * o);
    for (const t of [0, 1, 2].map(k => k * TAU / 6)) lmBar(G, P(0.68, t, 0), P(-0.68, t, 0), 0.03, sh(STEEL, 0.7));
  });
}

/* ---- the memorial ---- */
function memorial(G, b, flowers) {
  const F = M, p = (u, v, y) => { const q = M.at(u, v); return [q[0], y, q[1]]; }, U = [M.ux, 0, M.uz], V = [0.5288, 0, 0.8487], q4 = (A, n, col) => polyA(G, A.map(a => p(...a)), col, ...n), neg = n => n.map(v => -v);
  // a block [u0, u1, v0, v1] from y0 to y1 and what covers it: the floor, or the colour of its stone
  const block = ([u0, u1, v0, v1], y0, y1, col, top = null) => {
    q4([[u0, v0, y0], [u0, v1, y0], [u0, v1, y1], [u0, v0, y1]], neg(U), col); q4([[u1, v0, y0], [u1, v1, y0], [u1, v1, y1], [u1, v0, y1]], U, col); q4([[u0, v0, y0], [u1, v0, y0], [u1, v0, y1], [u0, v0, y1]], neg(V), sh(col, 0.92)); q4([[u0, v1, y0], [u1, v1, y0], [u1, v1, y1], [u0, v1, y1]], V, sh(col, 0.92));
    if (top) flat(b, rectM([u0, u1, v0, v1]), y1, ...top, F); else q4([[u0, v0, y1], [u1, v0, y1], [u1, v1, y1], [u0, v1, y1]], [0, 1, 0], sh(col, 1.12)); };
  sheet([rectM(PLAZA), ...ISLES], M_PAVE, PAV, -36.9); for (const r of SHRUBS) sheet([rectM(r)], M_DIRT, hb('#4a382b'), -36.6);
  const [low, high, ...rest] = SLABS, tread = [hb('#55524f'), LAY.PLATE], PLATE = [hb('#4a4746'), LAY.PLATE], MOSS = [hb('#5e5b4e'), LAY.OLD];
  block(low, LOW - 0.3, low[4], DARK, tread); block([high[0], high[0] + 0.4, high[2], high[3]], low[4] - 0.05, high[4], DARK, tread); flat(b, rectM([high[0] + 0.4, high[1], high[2], high[3]]), high[4], PAV, LAY.OLD, F);
  for (const s of rest) if (s[4] < TOP) block(s, s[4] - 0.17, s[4], DARK, s[3] - s[2] > 8 && s[0] < 50 ? PLATE : tread);
  // the terrace: a dark coping over light panels with black strips between them
  for (const s of rest) if (s[4] === TOP) flat(b, rectM(s), TOP, ...MOSS, F);
  const face = (A, B, n, y0 = UP - 0.3) => {   // from A to B [u, v], looking along n
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), at = (s, y, o = 0) => { const c = M.at(A[0] + (B[0] - A[0]) * s / L, A[1] + (B[1] - A[1]) * s / L); return [c[0] + n[0] * o, y, c[1] + n[2] * o]; }, put = (s0, s1, a, c, o, col) => polyA(G, [at(s0, a, o), at(s1, a, o), at(s1, c, o), at(s0, c, o)], col, ...n);
    put(0, L, y0, TOP, 0, BLACK); const m = Math.max(1, Math.round(L / 0.62)); for (let i = 0; i < m; i++) put(L * i / m + 0.05, L * (i + 1) / m - 0.05, y0, TOP - 0.15, 0.03, sh(hb('#a7a296'), 0.92 + 0.14 * rnd())); put(0, L, TOP - 0.13, TOP, 0.06, DARK); polyA(G, [at(0, TOP, 0.06), at(L, TOP, 0.06), at(L, TOP, -0.34), at(0, TOP, -0.34)].map(c => [c[0], c[1] + 0.006, c[2]]), sh(DARK, 1.15), 0, 1, 0);
  };
  for (const g of [-1, 1]) { const o = g > 0 ? V : neg(V); face([49.1, g * 11], [58, g * 11], o); face([49.1, g * 4.4], [50.65, g * 4.4], neg(o)); face([63.5, g * 7.5], [63.5, g * 7.6], U); q4([[49.1, g * 4.4, UP], [49.1, g * 11, UP], [49.1, g * 11, TOP], [49.1, g * 4.4, TOP]], neg(U), DARK); q4([[58, g * 11, UP], [63.5, g * 11, UP], [63.5, g * 11, TOP], [58, g * 11, TOP]], o, DARK); }
  q4([[50.65, -4.4, UP], [50.65, 4.4, UP], [50.65, 4.4, TOP], [50.65, -4.4, TOP]], neg(U), DARK); q4([[63.5, -11, UP], [63.5, 11, UP], [63.5, 11, TOP], [63.5, -11, TOP]], U, DARK);
  block(BACK.slice(0, 4), UP - 0.3, BACK[4], BLACK);
  { const [u0, u1, v0, v1, y] = PLANTER; block([u0, u1, v0, v1], UP - 0.4, y - 0.12, hb('#a09b90')); block([u0, u1 + 0.05, v0 - 0.05, v1 + 0.05], y - 0.12, y, DARK); q4([[u0 + 0.15, v0 + 0.2, y + 0.01], [u1 - 0.15, v0 + 0.2, y + 0.01], [u1 - 0.15, v1 - 0.2, y + 0.01], [u0 + 0.15, v1 - 0.2, y + 0.01]], [0, 1, 0], hb('#3a2f25')); for (let v = v0 + 0.3; v < v1; v += 0.62) q4([[u1 + 0.002, v, UP - 0.3], [u1 + 0.002, v + 0.09, UP - 0.3], [u1 + 0.002, v + 0.09, y - 0.13], [u1 + 0.002, v, y - 0.13]], U, BLACK); }
  // the steles
  steles().forEach((S, i) => {
    const { r0, r1, half, front, back, foot } = FAN, at = (r, v, y) => { const q = S.at(r, v); return [q[0], y, q[1]]; }, T = r => foot + front + (back - front) * (r - r0) / (r1 - r0), W = [-S.uz, 0, S.ux], g = i < 3 ? -1 : 1;   // g: its outer side
    for (const s of [-1, 1]) {
      const n = W.map(v => v * s), dark = s !== g; polyA(G, [at(r0, s * half, foot), at(r1, s * half, foot), at(r1, s * half, T(r1)), at(r0, s * half, T(r0))], dark ? sh(DARK, 0.9) : hb('#3b3634'), ...n);
      for (let y = foot, r = 0; y < foot + back; y += 0.5, r++) for (let a = r0; a < r1 - 0.01;) {   // the plates of granite, cut by the slope of the top
        const w = 0.5 + 0.45 * rnd(), c = r1 - a - w < 0.3 ? r1 : a + w, top = q => Math.min(y + 0.49, T(q) - 0.01), o = s * (half + 0.012), t0 = top(a), t1 = top(c); if (t1 > y + 0.02) { const col = dark ? sh(hb('#34322f'), 0.9 + 0.2 * rnd()) : sh(any(TILE), 0.92 + 0.16 * rnd()); polyA(G, t0 > y + 0.02 ? [at(a + 0.005, o, y), at(c - 0.005, o, y), at(c - 0.005, o, t1), at(a + 0.005, o, t0)] : [at(a + (c - a) * (y - t0) / (t1 - t0), o, y), at(c - 0.005, o, y), at(c - 0.005, o, t1)], col, ...n); } a = c;
      }
    }
    polyA(G, [at(r0, -half, foot), at(r0, half, foot), at(r0, half, T(r0)), at(r0, -half, T(r0))], BLACK, -S.ux, 0, -S.uz); polyA(G, [at(r1, -half, foot), at(r1, half, foot), at(r1, half, T(r1)), at(r1, -half, T(r1))], TILE[2], S.ux, 0, S.uz); polyA(G, [at(r0, -half, T(r0)), at(r0, half, T(r0)), at(r1, half, T(r1)), at(r1, -half, T(r1))], TILE[0], -S.ux, 1.6, -S.uz);
    polyA(G, [at(r0 - 0.02, -half, foot + 0.95), at(r0 - 0.02, half, foot + 0.95), at(r0 - 0.02, half, foot + 1.25), at(r0 - 0.02, -half, foot + 1.25)], hb('#8a6a3c'), -S.ux, 0, -S.uz);
  });
  // the black box, its wreaths
  block(FLAME.slice(0, 4), UP + 0.28, FLAME[4], BLACK); const c = M.at((FLAME[0] + FLAME[1]) / 2, 0);
  for (const [u, v, r] of [[-0.75, -0.8, 0.42], [-0.8, 0.75, 0.45], [0.45, 0.05, 0.5]]) { const q = M.at((FLAME[0] + FLAME[1]) / 2 + u, v); lmLathe(G, q[0], q[1], FLAME[4], [[r - 0.12, 0], [r - 0.08, 0.1], [r, 0.12], [r + 0.08, 0]], 14, hb('#2f4a2a')); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; lmBar(G, [q[0] + Math.cos(a) * r, FLAME[4] + 0.1, q[1] + Math.sin(a) * r], [q[0] + Math.cos(a) * r, FLAME[4] + 0.17, q[1] + Math.sin(a) * r], 0.1, hb(k % 3 ? '#b3202a' : '#e6dfd4')); } }
  lmLathe(G, c[0], c[1], FLAME[4], [[0.5, 0], [0.45, 0.03], [0.02, 0.03]], 5, hb('#6b5a3a'));   // the star
  // the bed with the names: red flowers round a black slab that leans to the reader
  const H = [[17.4, -2.3], [19.1, -4.2], [21.7, -4.2], [23.4, -2.3], [23.4, 2.3], [21.7, 4.2], [19.1, 4.2], [17.4, 2.3]], P = H.map(([u, v]) => M.at(u, v)), y0 = LOW + 0.3; sides(G, P, LOW - 0.3, y0, hb('#8e8a84')); for (let i = 1; i + 1 < P.length; i++) polyA(G, [P[0], P[i], P[i + 1]].map(q => [q[0], y0, q[1]]), hb('#51331f'), 0, 1, 0);
  const lean = u => LOW + 0.42 + (u - 18.3) * 0.085, s0 = 18.3, s1 = 22.8, sv = 3.3; q4([[s0, -sv, lean(s0)], [s0, sv, lean(s0)], [s1, sv, lean(s1)], [s1, -sv, lean(s1)]], [-U[0] * 0.09, 1, -U[2] * 0.09], BLACK); q4([[s0, -sv, y0], [s0, sv, y0], [s0, sv, lean(s0)], [s0, -sv, lean(s0)]], neg(U), DARK); q4([[s1, -sv, y0], [s1, sv, y0], [s1, sv, lean(s1)], [s1, -sv, lean(s1)]], U, DARK); for (const g of [-1, 1]) q4([[s0, g * sv, y0], [s1, g * sv, y0], [s1, g * sv, lean(s1)], [s0, g * sv, lean(s0)]], g > 0 ? V : neg(V), DARK);
  for (let u = s0 + 0.35; u < s1 - 0.2; u += 0.17) for (const v of [-2.45, -0.82, 0.82, 2.45]) { const l = 0.4 + 0.25 * hash(u * 31 + v * 7); q4([[u, v - 0.68, lean(u) + 0.004], [u, v - 0.68 + 2 * l, lean(u) + 0.004], [u + 0.07, v - 0.68 + 2 * l, lean(u + 0.07) + 0.004], [u + 0.07, v - 0.68, lean(u + 0.07) + 0.004]], [0, 1, 0], hb('#77736a')); }   // the names in four columns
  for (let u = 17.5; u < 23.4; u += 0.24) for (let v = -4.1; v < 4.15; v += 0.24) { const a = u + rnd() * 0.12, d = v + rnd() * 0.12, [x, z] = M.at(a, d); if (a > s0 - 0.1 && a < s1 + 0.1 && Math.abs(d) < sv + 0.1 || !pip(x, z, P)) continue; flowers.push([rnd() < 0.8 ? 0 : 5, x, y0 - terrainH(x, z), z, 0.75 + rnd() * 0.3]); }
  // the floodlights in the grass beside the square
  for (const g of [-1, 1]) { const [x, z] = M.at(15, g * 12.6); stand(x, z, () => { lmBar(G, [x, 0, z], [x, 0.3, z], 0.06, BLACK); box(G, x, z, M.ux, M.uz, 0.09, 0.17, 0.28, 0.54, BLACK); }); }
}

/* ---- the furniture of the park ---- */
// a slim post with a shade like a bell on a short arm; two by the fountain
function lamp(x, z, a, two) {
  const c = Math.cos(a), s = Math.sin(a), H = 4.7;
  stand(x, z, () => standPost(x, z, { kind: 'park', h: H, r: 0.08 }, ({ plain: G, globe }) => {
    lmLathe(G, x, z, 0, [[0.19, 0], [0.19, 0.07], [0.09, 0.1]], 12, hb('#c9c8c2')); lmLathe(G, x, z, 0.06, [[0.062, 0], [0.055, 1.2], [0.034, H]], 8, POST);
    for (const g of two ? [1, -1] : [1]) { const ex = x + c * g * 0.55, ez = z + s * g * 0.55; lmBar(G, [x, H - 0.35, z], [x + c * g * 0.3, H - 0.02, z + s * g * 0.3], 0.035, POST); lmBar(G, [x + c * g * 0.3, H - 0.02, z + s * g * 0.3], [ex, H, ez], 0.035, POST);
      lmLathe(G, ex, ez, H - 0.3, [[0.2, 0], [0.17, 0.1], [0.09, 0.22], [0.03, 0.32], [0, 0.34]], 12, POST); lmLathe(globe, ex, ez, H - 0.33, [[0, 0], [0.1, 0.02], [0.15, 0.08], [0.14, 0.1]], 10, hb('#f3ead8')); addLight(ex, H - 0.4, ez, 1); }
  }));
}
/* near(x, z, r): the nearest footway of the park { px, pz } or null (parks.js); The points of the map in
   this park that are drawn here: skips(kind, detail, x, z), the benches of the fountain among them */
const skips = (kind, detail, x, z) => kind === 'fountain' || kind === 'memorial' && detail !== 'plaque' || kind === 'lamp' || kind === 'waste_basket' || kind === 'drinking_water' || kind === 'bench' && round(x, z)[0] < 3;
function lmDubrovin(K, near) {
  const G = K.plain, b = new GB(false), was = STATE.GBC, flowers = []; STATE.GBC = ABS;
  fountain(G, b); terrace(G, b); beds(G, flowers); memorial(G, b, flowers);
  add(b, floorMat('pave', 'dp-pave'), -36.5); STATE.GBC = null; sheet([FORECOURT], M_PAVE, PAV, -36.9);
  const facing = (x, z, r) => { const p = near(x, z, r); return p ? Math.atan2(p.pz - z, p.px - x) : 0; };
  for (const [x, z] of LAMPS) { const by = Math.hypot(x - BASIN.x, z - BASIN.z) < 34; lamp(x, z, by ? Math.atan2(BASIN.z - z, BASIN.x - x) : facing(x, z, 20), by); }
  for (const [x, z] of BINS) stand(x, z, () => { lmLathe(G, x, z, 0, [[0.03, 0], [0.03, 0.35]], 6, POST); lmLathe(G, x, z, 0.3, [[0.15, 0], [0.2, 0.06], [0.22, 0.5], [0.2, 0.52], [0.19, 0.4], [0, 0.38]], 12, POST); });
  const seat = (x, z, a, o) => stand(x, z, () => bench(x, z, a + Math.PI / 2, o));
  for (let i = 0; i < RINGSIDE.length; i += 2) { const [x, z] = [RINGSIDE[i], RINGSIDE[i + 1]], q = oval(round(x, z)[1]); seat(x, z, Math.atan2(-q[3], -q[2]), { length: 2, wood: '#d9a83c' }); }
  for (const [x, z] of BENCHES) seat(x, z, facing(x, z, 12));
  for (const [x, z] of TAPS) stand(x, z, () => standPost(x, z, { kind: 'stub', h: 1.05, r: 0.14 }, ({ plain: G }) => lmLathe(G, x, z, 0, [[0.16, 0], [0.13, 0.15], [0.11, 0.95], [0.14, 1.0], [0.02, 1.05]], 10, hb('#5d6366'))));
  stand(-1746.9, 1370.5, () => box(G, -1746.9, 1370.5, Math.cos(STATUE.a), Math.sin(STATUE.a), 0.22, 0.4, 0, 1.15, hb('#d4d5d2')));   // the box of the pumps
  STATE.GBC = was; plantFlowers(flowers, rnd);
  // what a body meets, climbs over and stands on, what stops a shot (the server: the same lists, server/world.mjs)
  for (const [ax, az, bx, bz, half, top] of DP_WALLS) wallSegment(ax, az, bx, bz, half, top, -Infinity, WALL_TAG);
  for (const o of DP_BLOCKS) { const r = o.ring, n = r.length; record({ ring: r, bb: bbox(r), kind: 1, top: o.y - o.base, y: o.y, base: 0, prop: true, stuff: 'stone' }); topSet(r, o.y); for (let i = 0; i < n; i += 2) wallSegment(r[i], r[i + 1], r[(i + 2) % n], r[(i + 3) % n], 0.05, o.y, -Infinity, WALL_TAG); }
}
/* what grows there, for the trees of the city (src/world/trees.js), 4 a bush: the clipped arc behind Dubrovins, the dogwood along
   the square, the shrubs in the box behind the steles */
LM_TREES.push(...TREES); for (const [x, z] of HEDGE) LM_TREES.push([x, z, 4, 1.15, 0.62]);
for (const [u0, u1, v0, v1] of SHRUBS) for (let u = u0 + 0.6; u < u1 - 0.3; u += 1.15) if (v0 < 0 || Math.abs(u - 43.7) > 0.8) LM_TREES.push([...M.at(u, (v0 + v1) / 2 + (hash(u * 17 + v0) - 0.5) * 0.4), 4, 0.95 + 0.4 * hash(u * 5 + v1), 0.55]);
for (let v = -6.7; v < 7; v += 1.2) LM_TREES.push([...M.at(65.2, v), 4, 1.9, 0.75]);

export { dubrovinJets, lmDubrovin, skips };
