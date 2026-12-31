import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { STUFF } from '../core/stuff.mjs';
import { LAY } from '../core/paving.js';
import { area2, hb, reversed, sh, triangulate } from '../core/util.js';
import { LM_TREES } from '../landmarks/core.js';
import { lmBar, lmBoxL, lmLathe } from '../landmarks/helpers.js';
import { bench } from '../landmarks/bench.js';
import { plantFlowers } from '../landmarks/unity-square.js';
import { scene } from '../render/renderer.js';
import { M_DIRT, M_PAVE } from '../world/data.js';
import { groundSurf } from '../world/ground.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { ABC } from './letters.js';
import { BEDS, BENCHES, BOWLS, BUSHES, HEART, KIOSK, PAVES, RIM, SCULPTURE, SPRUCES, STALL, TREE } from './square-plan.mjs';

/* ---------- the square by the church of St Peter ----------
   What square-plan.mjs lays out, drawn: the paving over the paths of the map, the winding beds with their flowers, the kerb
   and the benches round the rim, the heart, the kiosk, the stall, the stone bowls on the forecourt, a sculpture. The walks,
   lamps and benches of the sculpture park are those of the parks (src/landmarks/parks.js). */
let seed = 1848; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const level = (x, z) => { const b = terrainH(x, z); return (X, y, Z) => b - terrainH(X, Z); };
const stand = (x, z, draw) => { const was = STATE.GBC; STATE.GBC = TERR.on ? level(x, z) : null; try { draw(); } finally { STATE.GBC = was; } };
// a closed or an open line drawn through its points smoothly, n pieces between two of them
function smooth(P, closed, n = 4) {
  const N = P.length, at = i => (closed ? P[(i + N) % N] : P[Math.max(0, Math.min(N - 1, i))]), out = [];
  for (let i = 0; i < (closed ? N : N - 1); i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  if (!closed) out.push(P[N - 1]); return out;
}
// the points of a line moved sideways by d
const beside = (L, d) => L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });
// a sheet on the ground as it is drawn (groundSurf: in a hollow its triangles bridge the terrain and would hide the sheet): an outline filled with a colour, over the layers of a lower order
function sheet(ring, mat, col, order, kind) {
  let r = Float32Array.from(ring.flat()); if (area2(r) < 0) r = reversed(r);
  const t = triangulate([r]), { flat, tris } = TERR.on ? subTris(t.flat, t.tris, 0.05) : t, b = new GB(false); if (kind !== undefined) b.layKind = kind; b.ensure(flat.length / 2); const v = b.v;
  for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], TERR.on ? Math.max(0, groundSurf(flat[i], flat[i + 1]) - terrainH(flat[i], flat[i + 1])) : 0, flat[i + 1], 0, 1, 0, col); for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
  const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}
// a row of kerb stones along a line, w wide and h high
function kerb(G, L, w, h, col) {
  const A = beside(L, -w / 2), B = beside(L, w / 2), T = (a, b, c, d, n, k) => { const i = [a, b, c, d].map(p => G.vert(p[0], p[1], p[2], ...n, k)); G.tri(i[0], i[1], i[2]); G.tri(i[0], i[2], i[3]); };
  for (let i = 0; i + 1 < L.length; i++) { const l = Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]), n = [-(L[i + 1][1] - L[i][1]) / l, (L[i + 1][0] - L[i][0]) / l], k = sh(col, 0.94 + 0.12 * rnd()), P = (Q, j, y) => [Q[j][0], y, Q[j][1]];
    T(P(A, i, h), P(B, i, h), P(B, i + 1, h), P(A, i + 1, h), [0, 1, 0], k); T(P(A, i, -0.1), P(A, i, h), P(A, i + 1, h), P(A, i + 1, -0.1), [-n[0], 0, -n[1]], k); T(P(B, i + 1, -0.1), P(B, i + 1, h), P(B, i, h), P(B, i, -0.1), [n[0], 0, n[1]], k); }
}

/* ---- the heart «Es mīlu Daugavpili» ----
   A hollow heart leaning on its right side, its faces of pale plates with one of red, its edges red, the words down its left leg */
function heart(G) {
  const { x, z, a, w, h } = HEART, c = Math.cos(a), s = Math.sin(a), LEAN = -0.36, D = 0.22, N = 64, RED = hb('#b3262b'), PALE = hb('#d5d2cf'), SEAM = hb('#8a8683');
  const curve = k => { const t = k / N * 2 * Math.PI, X = 16 * Math.sin(t) ** 3 / 16, Y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 15; return [X * Math.cos(LEAN) - Y * Math.sin(LEAN), X * Math.sin(LEAN) + Y * Math.cos(LEAN)]; };
  const O = Array.from({ length: N }, (_, k) => curve(k)), lo = Math.min(...O.map(p => p[1])), hi = Math.max(...O.map(p => p[1])), l = Math.min(...O.map(p => p[0])), r = Math.max(...O.map(p => p[0]));
  const put = f => ([u, v]) => { const y = ((v * f + (1 - f) * 0.06) - lo) / (hi - lo) * (h + 0.35) - 0.35; return [(((u * f) - l) / (r - l) - 0.5) * w, y]; }, out = O.map(put(1)), inn = O.map(put(0.66)), P = ([u, y], d) => [x + u * c - d * s, y, z + u * s + d * c];
  const quad = (A, n, k) => { const g = Math.hypot(...n), i = A.map(p => G.vert(p[0], p[1], p[2], n[0] / g, n[1] / g, n[2] / g, k)); const e = [0, 1, 2].map(j => A[1][j] - A[0][j]), f = [0, 1, 2].map(j => A[2][j] - A[0][j]), up = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0; if (up) { G.tri(i[0], i[1], i[2]); G.tri(i[0], i[2], i[3]); } else { G.tri(i[0], i[2], i[1]); G.tri(i[0], i[3], i[2]); } };
  for (let k = 0; k < N; k++) {
    const j = (k + 1) % N, plate = Math.floor(k / 4), col = plate === 13 ? RED : sh(PALE, 0.94 + 0.08 * ((plate * 5) % 4) / 3);
    for (const q of [-1, 1]) { quad([P(out[k], q * D), P(out[j], q * D), P(inn[j], q * D), P(inn[k], q * D)], [-s * q, 0, c * q], col); if (k % 4 === 0) { const m = 0.03, e = [out[j][0] - out[k][0], out[j][1] - out[k][1]], f = m / Math.hypot(...e), t = [e[0] * f, e[1] * f]; quad([P(out[k], q * (D + 0.004)), P([out[k][0] + t[0], out[k][1] + t[1]], q * (D + 0.004)), P([inn[k][0] + t[0], inn[k][1] + t[1]], q * (D + 0.004)), P(inn[k], q * (D + 0.004))], [-s * q, 0, c * q], SEAM); } }
    for (const [L, q] of [[out, 1], [inn, -1]]) { const e = [L[j][0] - L[k][0], L[j][1] - L[k][1]], nu = -e[1] * q, ny = e[0] * q, m = [nu * c, ny, nu * s]; quad([P(L[k], -D), P(L[j], -D), P(L[j], D), P(L[k], D)], m, RED); }
  }
  // the words, up the left leg on both faces
  const name = 'ES MĪLU DAUGAVPILI', on = k => { const i = Math.floor(k), t = k - i, g = L => [L[i % N][0] + (L[(i + 1) % N][0] - L[i % N][0]) * t, L[i % N][1] + (L[(i + 1) % N][1] - L[i % N][1]) * t], [A, B] = [g(out), g(inn)]; return [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; }, H = 0.14;
  const way = Array.from({ length: 49 }, (_, i) => on(34 + i * 13 / 48)), far = [0]; for (let i = 1; i < 49; i++) far.push(far[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const mid = f => { const d = f * far[48], i = Math.max(1, far.findIndex(v => v >= d)), t = (d - far[i - 1]) / (far[i] - far[i - 1]); return [0, 1].map(j => way[i - 1][j] + (way[i][j] - way[i - 1][j]) * t); };   // along the leg by its length
  for (const q of [1, -1]) for (let i = 0; i < name.length; i++) { const f = q > 0 ? 1 - i / (name.length - 1) : i / (name.length - 1), p = mid(f), n = mid(Math.min(1, f + 0.03)), m = mid(Math.max(0, f - 0.03)), e = Math.hypot(n[0] - m[0], n[1] - m[1]), d = [(n[0] - m[0]) / e, (n[1] - m[1]) / e].map(v => (q > 0 ? -v : v)), up = [-d[1] * q, d[0] * q];
    const o = 'IĪ'.includes(name[i]) ? 0 : 0.3, at = ([X, Y]) => P([p[0] + d[0] * (X - o) * H + up[0] * (Y - 0.5) * H, p[1] + d[1] * (X - o) * H + up[1] * (Y - 0.5) * H], q * (D + 0.008)); for (const L of ABC[name[i]] || []) for (let k = 0; k + 1 < L.length; k++) lmBar(G, at(L[k]), at(L[k + 1]), 0.024, RED); }
}
function kiosk(G) {
  const { x, z, a, hu, hv } = KIOSK, f = [x, z, Math.cos(a), Math.sin(a)], WALL = hb('#a4483c'), ROOF = hb('#9c2f2b'), DARK = hb('#2b3338'), WHITE = hb('#e6e2da');
  G.stuff = STUFF.paint; lmBoxL(G, f, -hu, hu, -hv, hv, 0, 2.42, WALL); lmBoxL(G, f, -hu - 0.25, hu + 0.25, -hv - 0.25, hv + 0.25, 2.42, 2.68, ROOF); lmBoxL(G, f, -hu - 0.02, hu + 0.02, -hv - 0.02, hv + 0.02, 0, 0.18, DARK);
  G.stuff = STUFF.gloss; lmBoxL(G, f, -hu + 0.2, hu - 0.2, hv, hv + 0.03, 0.95, 2.1, DARK); G.stuff = STUFF.paint; lmBoxL(G, f, -hu + 0.12, hu - 0.12, hv, hv + 0.32, 0.9, 0.95, WHITE); for (const u of [-0.45, 0.45]) lmBoxL(G, f, u - 0.03, u + 0.03, hv, hv + 0.05, 0.95, 2.1, WHITE); lmBoxL(G, f, -hu + 0.2, hu - 0.2, hv, hv + 0.05, 2.14, 2.36, WHITE);
  lmBoxL(G, f, -hu - 0.03, -hu, -0.5, 0.4, 0.18, 2.15, sh(WALL, 0.7)); let k = 0; for (let u = -hu + 0.3; u < hu - 0.3; u += 0.32) for (const y of [1.02, 1.36]) { G.stuff = STUFF.gloss; lmBoxL(G, f, u, u + 0.24, hv + 0.03, hv + 0.045, y, y + 0.28, hb(['#d8c37a', '#7a9cc4', '#c96f5a', '#e4e0d4', '#6f9a6a'][k++ % 5])); }   // the papers in its window
  G.stuff = STUFF.stone;
}
function stall(G) {
  const { x, z, a, h } = STALL, f = [x, z, Math.cos(a), Math.sin(a)], RED = hb('#c62c28'), P = (u, v, y) => [x + u * f[2] - v * f[3], y, z + u * f[3] + v * f[2]], WOOD = hb('#a57c4f');
  for (const u of [-h, h]) for (const v of [-h, h]) lmBar(G, P(u, v, 0), P(u, v, 2.1), 0.045, hb('#d9d9d6'));
  const top = P(0, 0, 2.95), C = [[-h, -h], [h, -h], [h, h], [-h, h]]; for (let i = 0; i < 4; i++) { const [p, q] = [C[i], C[(i + 1) % 4]], m = [(p[0] + q[0]) / 2 / h, (p[1] + q[1]) / 2 / h], n = [m[0] * f[2] - m[1] * f[3], 1.5, m[0] * f[3] + m[1] * f[2]].map(v => v / 1.8), A = [P(...p, 2.1), P(...q, 2.1), top], k = A.map(v => G.vert(...v, ...n, sh(RED, 0.94 + 0.04 * i))), d = A.map(v => G.vert(...v, ...n.map(e => -e), sh(RED, 0.6))); G.tri(k[0], k[2], k[1]); G.tri(d[0], d[1], d[2]);
    lmBar(G, P(p[0], p[1], 2), P(q[0], q[1], 2), 0.2, sh(RED, 0.9)); }
  lmBoxL(G, f, -0.95, 0.95, -0.4, 0.4, 0.72, 0.78, WOOD); for (const u of [-0.85, 0.85]) lmBoxL(G, f, u - 0.04, u + 0.04, -0.35, 0.35, 0, 0.72, WOOD); let k = 0; for (const u of [-0.7, -0.24, 0.22, 0.68]) for (const v of [-0.2, 0.18]) { lmBoxL(G, f, u - 0.2, u + 0.2, v - 0.15, v + 0.15, 0.78, 0.86, sh(WOOD, 0.8)); lmBoxL(G, f, u - 0.17, u + 0.17, v - 0.12, v + 0.12, 0.86, 0.9, hb(['#b3202e', '#e08a2a', '#3f6f2c', '#7d1f3c'][k++ % 4])); }   // trays of berries and greens
}
// the abstract figure of white stone: two rounded masses, one leaning on the other, on a cube
function sculpture(G) {
  const [x, z] = SCULPTURE, f = [x, z, Math.cos(0.6), Math.sin(0.6)], W = hb('#c9c4b8'); lmBoxL(G, f, -0.34, 0.34, -0.34, 0.34, 0, 0.48, sh(W, 0.86));
  const blob = (u, v, y, r, h) => lmLathe(G, x + u * f[2] - v * f[3], z + u * f[3] + v * f[2], y, [[0, 0], [0.7, 0.12], [1, 0.42], [0.92, 0.7], [0.55, 0.93], [0, 1]].map(([a, b]) => [a * r, b * h]), 12, W); blob(-0.2, 0, 0.46, 0.27, 0.62); blob(0.2, 0.03, 0.46, 0.3, 0.44); blob(0.46, 0, 0.6, 0.18, 0.3); blob(-0.3, 0, 0.94, 0.15, 0.27);
}

function lmPeteraSquare(K) {
  const G = K.plain, STONE = hb('#a29e96'), was = STATE.GBC; STATE.GBC = null; let order = -36.9; for (const p of PAVES) sheet(p.curved ? smooth(p.ring, true, 3) : p.ring, M_PAVE, hb(p.col), order += 0.02, LAY[p.kind]);
  const flowers = [];
  for (const b of BEDS) {   // the earth, and the flowers in rows on it
    const L = smooth(b.line, false, 4), A = beside(L, b.hw), B = beside(L, -b.hw).reverse(); sheet([...A, ...B], M_DIRT, hb('#5b4634'), order + 0.02);
    for (let i = 0; i + 1 < L.length; i++) { const [p, q] = [L[i], L[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], m = Math.max(1, Math.round(l / 0.26)); for (let k = 0; k < m; k++) for (let d = -b.hw + 0.14; d <= b.hw - 0.1; d += 0.25) { const t = (k + rnd() * 0.8) / m, o = d + (rnd() - 0.5) * 0.14; flowers.push([b.kinds[Math.floor(rnd() * b.kinds.length)], p[0] + (q[0] - p[0]) * t + n[0] * o, 0, p[1] + (q[1] - p[1]) * t + n[1] * o, 1 + rnd() * 0.4]); } }
  }
  kerb(G, smooth(RIM, false, 4), 0.14, 0.12, STONE);
  for (const [x, z, a] of BENCHES) stand(x, z, () => bench(x, z, a - Math.PI / 2, { wood: '#873e33' }));
  stand(HEART.x, HEART.z, () => { G.stuff = STUFF.paint; heart(G); G.stuff = STUFF.stone; }); stand(KIOSK.x, KIOSK.z, () => kiosk(G)); stand(STALL.x, STALL.z, () => stall(G)); stand(...SCULPTURE, () => sculpture(G));
  for (const [x, z, r] of BOWLS) { stand(x, z, () => { lmLathe(G, x, z, 0, [[r * 0.62, 0], [r * 0.62, 0.1], [r * 0.34, 0.18], [r * 0.34, 0.3], [r * 0.9, 0.52], [r, 0.66], [r - 0.07, 0.66], [r - 0.09, 0.56], [0, 0.58]], 16, hb('#b7b1a5')); }); for (let k = 0; k < 14; k++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * (r - 0.14); flowers.push([k % 3 ? 5 : 4, x + Math.cos(a) * d, 0.56, z + Math.sin(a) * d, 0.9]); } }
  plantFlowers(flowers, rnd); STATE.GBC = was;
}
// what grows there, for the trees of the city (src/world/trees.js); the kind 3 is a spruce, 4 a bush
LM_TREES.push([TREE[0], TREE[1], 1, TREE[2], TREE[3]], ...SPRUCES.map(([x, z, h, r]) => [x, z, 3, h, r]), ...BUSHES.map(([x, z, h, r]) => [x, z, 4, h, r]));

export { lmPeteraSquare };
