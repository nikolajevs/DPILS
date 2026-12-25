import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { GB, polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { matPlain } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { terrainH } from '../world/terrain.js';
import { CROWN, FOOT, LENGTH, MOUTHS, NORTH, SHEET, SIDE, SOUTH, TX, TZ, WALL, cutU, cutY, floorY, halfAt, point, section, vault, wingTop } from '../world/vidzemes-tunnel.mjs';
import { scene } from '../render/renderer.js';

/* The walk and cycle tunnel under the railway by Vidzemes iela: the pipe of corrugated steel painted white, its bolts,
   the asphalt with a strip of concrete along each side, the collars and the wing walls of concrete round the cut ends, the
   striped boards beside them and the lamps on the crown (Mapillary, May 2020). Its shape, its floor and the openings in the
   slopes: src/world/vidzemes-tunnel.mjs. */
const RIB = 0.24, DEEP = 0.026;   // the pitch of the corrugation and half its depth
const STEEL = [226, 226, 219], GRIME = [150, 143, 128], BOLT = hb('#5d5c58'), CONCRETE = hb('#a5a29a'), EDGE = hb('#a3a099'), DIRT = hb('#8b7f6d'), ASPHALT = hb('#776e68');
const RED = hb('#c93227'), WHITE = hb('#efeee8'), POST = hb('#8d9296'), LAMP = hb('#c9c8c0');
const at = (u, v, y) => { const [x, z] = point(u, v); return [x, y, z]; };
const dir = (a, b, c) => [TX * a - TZ * b, c, TZ * a + TX * b];   // along the axis, across it, up
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const inward = M => Math.sign(M.K);   // the way along u from a mouth into the pipe
// how much of the daylight is left u metres along: it comes in at the two ends
const day = u => { const s = cutU(SOUTH, 0, 1.5), n = cutU(NORTH, 0, 1.5), k = d => Math.exp(-Math.max(0, d) / 5); return 0.42 + 0.58 * Math.max(k(u - s), k(n - u)); };

// the lining: a lattice of stations along the axis, four to a rib, and points round the section, cut off at the slopes
function lining() {
  const G = new GB(false), S = section(30), m = S.length, ends = S.map(([v, h]) => [cutU(SOUTH, v, h), cutU(NORTH, v, h)]);
  const st = RIB / 4, i0 = Math.floor(Math.min(...ends.map(e => e[0])) / st), i1 = Math.ceil(Math.max(...ends.map(e => e[1])) / st), prev = new Int32Array(m), cur = new Int32Array(m);
  G.ensure((i1 - i0 + 1) * m);
  for (let i = i0; i <= i1; i++) {
    const a = i * Math.PI / 2, bulge = Math.cos(a) * DEEP, tilt = Math.sin(a) * DEEP * 2 * Math.PI / RIB, l = Math.hypot(1, tilt);
    for (let j = 0; j < m; j++) {
      const [v, h, nv, nh] = S[j], u = Math.max(ends[j][0], Math.min(ends[j][1], i * st));
      const p = at(u, v + nv * bulge, floorY(u) + h + nh * bulge), n = dir(-tilt / l, -nv / l, -nh / l);
      const low = Math.max(0, 1 - h / 0.55), c = mix(STEEL, GRIME, low * low * 0.8).map(x => x * day(u) * (0.965 - 0.035 * Math.cos(a)));
      cur[j] = G.vert(p[0], p[1], p[2], n[0], n[1], n[2], c);
    }
    if (i > i0) for (let j = 0; j + 1 < m; j++) {
      const a0 = (i - 1) * st, a1 = i * st; if ((a1 <= ends[j][0] && a1 <= ends[j + 1][0]) || (a0 >= ends[j][1] && a0 >= ends[j + 1][1])) continue;
      G.tri(prev[j], cur[j], cur[j + 1]); G.tri(prev[j], cur[j + 1], prev[j + 1]);
    }
    prev.set(cur);
  }
  return G;
}
// the bolts: two rows along the seam low on each side, one in every rib, and the rings where the sheets overlap
function bolts(G) {
  const A = 0.021, B = A * 0.55;   // a hexagon, in two halves
  const bolt = (u, v, h, nv, nh) => {
    if (u < cutU(SOUTH, v, h) + 0.06 || u > cutU(NORTH, v, h) - 0.06) return;
    const y = floorY(u) + h, o = -DEEP - 0.006, V = v + nv * o, H = y + nh * o, c = BOLT.map(x => x * day(u));
    for (const q of [-1, 1]) polyA(G, [[-A, 0], [A, 0], [B, q * A * 0.9], [-B, q * A * 0.9]].map(([a, b]) => at(u + a, V - nh * b, H + nv * b)), c, ...dir(0, -nv, -nh));
  };
  const S = section(30), pick = h => { const v = halfAt(h), a = S.reduce((b, s) => Math.abs(s[1] - h) < Math.abs(b[1] - h) && s[0] > 0 ? s : b, S[S.length - 1]); return [v, a[2], a[3]]; };
  for (let i = 0; i * RIB < 34; i++) {
    const u = (i + 0.5) * RIB - 0.6;
    for (const h of [0.74, 0.86]) { const [v, nv, nh] = pick(h); for (const k of [-1, 1]) bolt(u + (h > 0.8 ? RIB / 2 : 0), k * v, h, k * nv, nh); }
    if (i % 5 === 2) for (let j = 3; j < S.length - 3; j += 2) { const [v, h, nv, nh] = S[j]; bolt(u, v, h, nv, nh); }
  }
}
// a quad with a colour of its own at each corner, in the textured builder of the concrete
function quad(W, P, n, uv, c) {
  const k = W.p.length / 3; W.q(...P, n, uv, c[0]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) W.c[3 * (k + i) + j] = c[i][j] / 255;
}
function floor(W) {
  const N = 26, lanes = [[-FOOT - 0.03, -1.69, DIRT, 0.012], [-1.72, -1.47, EDGE, 0.03], [-1.5, 1.5, ASPHALT, 0.02], [1.47, 1.72, EDGE, 0.03], [1.69, FOOT + 0.03, DIRT, 0.012]];   // each a little under the next, higher one
  for (const [v0, v1, col, up] of lanes) for (let i = 0; i < N; i++) {
    // from the path to the path: the ends askew, along the foot of the slope
    const U = (k, v) => { const a = cutU(SOUTH, v, 0) - 0.7, b = cutU(NORTH, v, 0) + 0.7; return a + (b - a) * k / N; };
    const P = [[i, v0], [i + 1, v0], [i + 1, v1], [i, v1]].map(([k, v]) => { const u = U(k, v); return [...at(u, v, floorY(u) + up), u, v]; });
    quad(W, P.map(p => p.slice(0, 3)), [0, 1, 0], P.flatMap(p => [p[3] / 1.7, p[4] / 1.7]), P.map(p => col.map(c => c * day(p[3]))));
  }
}
// the ring of concrete round the cut end, lying on the slope, and the low walls at its foot
function collar(W, G, M) {
  const k = inward(M), S = [[-FOOT, -0.12, -1, 0], ...section(30), [FOOT, -0.12, 1, 0]].map(([v, h, a, b]) => [v - a * 0.045, h - b * 0.045, a, b]), wide = 0.37, proud = 0.07;
  const L = Math.hypot(1, M.K), n = dir(-k * Math.abs(M.K) / L, 0, 1 / L);   // out of the slope
  const on = (v, h, up) => { const u = cutU(M, v, h), p = at(u, v, floorY(u) + h); return p.map((c, i) => c + n[i] * up); };
  const col = v => sh(CONCRETE, 0.94 + 0.06 * Math.sin(v * 9));
  for (let i = 0; i + 1 < S.length; i++) {
    const [a, b] = [S[i], S[i + 1]], A = on(a[0], a[1], proud), B = on(b[0], b[1], proud), C = on(b[0] + b[2] * wide, b[1] + b[3] * wide, proud), D = on(a[0] + a[2] * wide, a[1] + a[3] * wide, proud);
    const uv = [A, B, C, D].flatMap(p => [(p[0] * TZ - p[2] * TX) / 4.5, p[1] / 4.5]), nv = -(a[2] + b[2]) / 2, nh = -(a[3] + b[3]) / 2;
    W.q(A, B, C, D, n, uv, col(a[0]));
    const deep = p => [p[0] + TX * k * 0.16, p[1] - 0.02, p[2] + TZ * k * 0.16];   // its inner edge, back to the steel
    W.q(A, B, deep(B), deep(A), dir(0, nv, nh), uv, sh(CONCRETE, 0.8));
    const back = (p, s) => { const q = deep(p), a = at(0, s[2] * 0.07, s[3] * 0.07), o = at(0, 0, 0); return q.map((c, j) => c + a[j] - o[j]); };   // closed against the steel
    W.q(deep(A), deep(B), back(B, b), back(A, a), dir(k, 0, 0), uv, sh(CONCRETE, 0.7));
    const C0 = on(b[0] + b[2] * wide, b[1] + b[3] * wide, -0.04), D0 = on(a[0] + a[2] * wide, a[1] + a[3] * wide, -0.04);
    W.q(D, C, C0, D0, dir(0, -nv, -nh), uv, sh(CONCRETE, 0.9));
  }
  for (const end of M.wings) {
    const q = Math.sign(end), P = (v, s, h) => { const u = cutU(M, v, 0) + k * s; return at(u, v, floorY(u) + h); }, N = 6, V = i => q * (WALL.a + 0.12) + (end - q * (WALL.a + 0.12)) * i / N;
    for (let i = 0; i < N; i++) {
      const a = V(i), b = V(i + 1), ha = wingTop(M, a - q * 1e-3), hb1 = Math.max(0.4, wingTop(M, b - q * 1e-3)), uv = (y0a, y0b, y1a, y1b) => [a, y0a, b, y0b, b, y1b, a, y1a].map(x => x / 4.5);
      const F = [P(a, WALL.front, -0.06), P(b, WALL.front, -0.06), P(b, WALL.front, hb1), P(a, WALL.front, ha)];
      W.q(...F, dir(-k, 0, 0), uv(0, 0, ha, hb1), sh(CONCRETE, 0.96));
      W.q(F[3], F[2], P(b, WALL.back, hb1), P(a, WALL.back, ha), [0, 1, 0], uv(0, 0, 0.4, 0.4), sh(CONCRETE, 1.05));
      W.q(P(a, WALL.back, ha - 0.1), P(b, WALL.back, hb1 - 0.1), P(b, WALL.back, hb1), P(a, WALL.back, ha), dir(k, 0, 0), uv(ha - 0.1, hb1 - 0.1, ha, hb1), sh(CONCRETE, 0.9));
      if (i === N - 1) W.q(F[1], P(b, WALL.back, -0.06), P(b, WALL.back, hb1), F[2], dir(0, q, 0), [0, 0, 0.07, 0, 0.07, 0.2, 0, 0.2], sh(CONCRETE, 0.92));
    }
  }
  // the boards that mark the narrow place, the stripes falling towards the path
  for (const q of [-1, 1]) {
    const w = 0.13, y0 = 0.32, y1 = 2.15, step = 0.42, v = q * 2.5, u = cutU(M, v, 0) - k * 0.3, f = floorY(u), g = Math.min(terrainH(...point(u, v)), f + 0.2);
    const P = (a, y, d = 0) => at(u - k * (0.02 + d), v + a, f + y), n2 = dir(-k, 0, 0), clip = y => Math.max(y0, Math.min(y1, y));
    polyA(G, [P(-w, y0), P(w, y0), P(w, y1), P(-w, y1)], WHITE, ...n2);
    polyA(G, [P(-w, y0, -0.02), P(w, y0, -0.02), P(w, y1, -0.02), P(-w, y1, -0.02)], POST, ...dir(k, 0, 0));
    for (let y = y0 - 0.5; y < y1; y += step) {   // down to the inner edge
      const e = a => a * -q * -1, lo = a => clip(y + 0.26 * (e(a) + w) / (2 * w)), hi = a => clip(y + step / 2 + 0.26 * (e(a) + w) / (2 * w));
      if (hi(-w) - lo(-w) + hi(w) - lo(w) < 0.01) continue;
      polyA(G, [P(-w, lo(-w), 0.004), P(w, lo(w), 0.004), P(w, hi(w), 0.004), P(-w, hi(-w), 0.004)], RED, ...n2);
    }
    for (const [a, b, d, m] of [[-0.03, 0.03, 0.03, [-k, 0]], [0.03, 0.03, -0.03, [0, 1]], [-0.03, -0.03, -0.03, [0, -1]]]) {
      const A = a === b ? [P(a, g - f - 0.1, 0.03), P(a, g - f - 0.1, -0.03), P(a, y0, -0.03), P(a, y0, 0.03)] : [P(a, g - f - 0.1, d), P(b, g - f - 0.1, d), P(b, y0, d), P(a, y0, d)];
      polyA(G, A, POST, ...dir(m[0], m[1], 0));
    }
  }
}
function lamps(K, G) {
  for (let i = 0; i < 5; i++) {
    const u = 5.2 + i * 5.5, y = floorY(u) + CROWN - DEEP, P = (a, b, h) => at(u + a, b, y - h), a = 0.17, b = 0.08, h = 0.1;
    const side = [[-a, -b, a, -b, 0, -1], [a, -b, a, b, 1, 0], [a, b, -a, b, 0, 1], [-a, b, -a, -b, -1, 0]];
    for (const [a0, b0, a1, b1, n0, n1] of side) polyA(G, [P(a0, b0, 0), P(a1, b1, 0), P(a1, b1, h * 0.45), P(a0, b0, h * 0.45)], sh(LAMP, 0.5), ...dir(n0, n1, 0));
    for (const [a0, b0, a1, b1, n0, n1] of side) polyA(K.globe, [P(a0 * 0.92, b0 * 0.88, h * 0.45), P(a1 * 0.92, b1 * 0.88, h * 0.45), P(a1 * 0.86, b1 * 0.8, h), P(a0 * 0.86, b0 * 0.8, h)], LAMP, ...dir(n0, n1, 0));
    polyA(K.globe, [P(-a * 0.86, -b * 0.8, h), P(a * 0.86, -b * 0.8, h), P(a * 0.86, b * 0.8, h), P(-a * 0.86, b * 0.8, h)], LAMP, 0, -1, 0);
    const [x, z] = point(u, 0); addLight(x, y - h - 0.05, z, 2, 0, 3);
  }
}
/* The depth of the slope round a mouth: the coarse grid under the ground is left open there (mouthSkip). Two sheets, rings
   round the opening from gap metres off its edge. The wide one stands in for the grid, before the ground is drawn: 0.42 m
   under the slope, as the triangles of the ground lie up to 0.35 m lower than it, clear of the vault, and sinking to the
   grid at its rim (an edge between the two draws a dark line on the grass, src/render/post.js). The narrow one closes the
   slope up to the collar once the ground is painted, for what stands behind it.
   (v; s, metres up the slope from its foot) */
function sheet(M, gap, wide) {
  const G = new GB(false), k = inward(M), C = [0, 0, 0], rows = wide ? 18 : 4, s1 = 1.3;
  const spot = (v, s) => point(cutU(M, v, 0) + k * s, v), grid = (x, z) => { let m = 1e9; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) m = Math.min(m, terrainH(x + i, z + j)); return terrainH(x, z) - m + 0.3; };
  const foot = -gap * 0.8, edge = r => section(40).map(([v, h, nv, nh]) => { const V = v + nv * r, H = h + nh * r; return [V, H <= 0 ? foot : (cutU(M, V, H) - cutU(M, V, 0)) * k]; }), hole = edge(gap), rim = wide ? null : edge(gap + 0.65);
  if (wide) for (let i = 1, w = hole[0][0]; i < 12; i++) hole.push([-w + 2 * w * i / 12, foot]);
  const ids = hole.map(([v, s], i) => {
    const ds = s - s1, t = Math.min(v ? SHEET.v / Math.abs(v) : 1e9, ds > 0 ? (SHEET.s1 - s1) / ds : ds < 0 ? (SHEET.s0 - s1) / ds : 1e9), to = rim ? rim[i] : [v * t, s1 + ds * t];
    const rimDown = wide ? grid(...spot(...to)) : 0, down = t => wide ? 0.42 + (rimDown - 0.42) * Math.max(0, (t - 0.35) / 0.65) : 0.03 + 0.4 * t * t;
    return Array.from({ length: rows + 1 }, (_, r) => { const t = r / rows, [x, z] = spot(v + (to[0] - v) * t, s + (to[1] - s) * t); return G.vert(x, -down(t), z, 0, 1, 0, C); });
  });
  for (let i = 0; i < ids.length - (wide ? 0 : 1); i++) { const a = ids[i], b = ids[(i + 1) % ids.length]; for (let r = 0; r < rows; r++) { G.triUp(a[r], a[r + 1], b[r]); G.triUp(b[r], a[r + 1], b[r + 1]); } }
  return G;
}
// the sides of the pipe for the bodies and the cars, no higher than the slope over them; the vault over the heads
function solids() {
  for (const k of [-1, 1]) {
    const v = k * SIDE, a = cutU(SOUTH, v, 0.4), b = cutU(NORTH, v, 0.4), n = Math.ceil(b - a);
    for (let i = 0; i < n; i++) {
      const u0 = a + (b - a) * i / n, u1 = a + (b - a) * (i + 1) / n;
      wallSegment(...point(u0, v), ...point(u1, v), 0.08, floorY(u0) + Math.min(CROWN + 0.2, Math.max(0.35, Math.min(cutY(u0, v), cutY(u1, v)) - 0.06)));
    }
  }
  for (const [v0, v1] of [[-1.6, -0.9], [-0.9, 0.9], [0.9, 1.6]]) {
    const h = vault(Math.max(Math.abs(v0), Math.abs(v1))), U = (M, f) => f(cutU(M, v0, h), cutU(M, v1, h)), u0 = U(SOUTH, Math.max), u1 = U(NORTH, Math.min);
    topSet([u0, v0, u1, v0, u1, v1, u0, v1].reduce((r, c, i, A) => i % 2 ? r : [...r, ...point(c, A[i + 1])], []), 1e9, floorY(u1) + h - 0.04);
  }
}

function lmVidzemesTunnel(K) {
  // what is lifted by the terrain stands elsewhere than its numbers say: a sphere of its own for the culling
  const [cx, cz] = point(LENGTH / 2, 0), add = (m, shade) => { m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 7, cz), 28); m.castShadow = true; m.receiveShadow = shade; scene.add(m); };
  const saved = STATE.GBC;
  STATE.GBC = (x, y, z) => -terrainH(x, z);   // absolute heights
  try {
    const G = lining(); bolts(G);
    add(G.mesh(matPlain), true);
    floor(K.walls[1]); for (const M of MOUTHS) collar(K.walls[1], K.plain, M);
    lamps(K, K.plain);
  } finally { STATE.GBC = saved; }
  solids();
  const deep = new THREE.MeshBasicMaterial({ colorWrite: false });
  for (const M of MOUTHS) for (const [gap, order] of [[0.55, -60], [0.04, -32]]) { const m = sheet(M, gap, order === -60).mesh(deep); m.renderOrder = order; add(m, false); }   // -60: with the grid under the ground (src/world/ground.js); -32: after its last layer
}

export { lmVidzemesTunnel };
