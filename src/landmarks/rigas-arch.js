import { lmBar, lmBoxL } from './helpers.js';
import { GB, polyA } from '../core/geometry.js';
import { hash, hb, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { terrainH } from '../world/terrain.js';
import { COL, M_ASPH, matPlain } from '../world/data.js';
import { scene } from '../render/renderer.js';
import { ARCH_RIVER_JOIN } from '../world/rigas-arch.js';
import { RA, ARCH_RAIL, ARCH_RISE, ARCH_WALL, archDeck, archEase, archFaceT, archSpring, rigasArchPoint } from '../world/rigas-arch-profile.mjs';

const { front, back, open, half, tx, tz } = RA;
const segments = 48;
const concrete = hb('#9a968b'), mortar = hb('#77746d'), trim = hb('#b0aca0'), metal = hb('#454b46');
const stone = ['#9b8b83', '#a69a90', '#888c88', '#a4978f', '#928f85', '#8e9190'].map(hb);
const soffit = hb('#827c70'), asphalt = hb('#58595a');
const at = (t, v, y) => { const [x, z] = rigasArchPoint(t, v); return [x, y, z]; };
const wallPoint = (t, v, y) => at(archFaceT(t, v), v, y);
const cap = v => archDeck(v) + 0.145;
const ground = (t, v) => terrainH(...rigasArchPoint(t, v));
const portalNormal = side => [side * tx, 0, side * tz];
const az = i => Math.PI * i / segments;

function archPoint(t, angle) {
  const v = -open * Math.cos(angle), y = archSpring(t) + ARCH_RISE * Math.sin(angle);
  return wallPoint(t, v, y);
}

function quad(builder, points, color, normal) { polyA(builder, points, color, ...normal); }
function barrier(a, b, tag) { COL.add(a[0], a[2], b[0], b[2], 0.09, tag); }

// Use the landmark's plain render tile for the mottled mineral grain. The quads share world-scale UVs.
function portal(K, t, side) {
  const n = portalNormal(side), W = K.walls[1], P = (v, y) => wallPoint(t, v, y);
  const textured = (A, B, C, D, c, v0, v1) => {
    const uv = [v0, A[1], v1, B[1], v1, C[1], v0, D[1]].map(a => a / 4.5);
    W.q(A, B, C, D, n, uv, c);
  };
  const spring = archSpring(t), toe = Math.min(ground(t, 0), ground(t, 3), ground(t, -3)) - 0.42;
  for (let i = 0; i < segments; i++) {
    const a = az(i), b = az(i + 1), A = archPoint(t, a), B = archPoint(t, b);
    const v0 = -open * Math.cos(a), v1 = -open * Math.cos(b);
    textured(A, B, P(v1, cap(v1)), P(v0, cap(v0)), concrete, v0, v1);
  }
  for (const sign of [-1, 1]) {
    const join = open + 0.64, a = sign * open, b = sign * join, edge = sign * half;
    barrier(P(a, toe), P(edge, toe), ARCH_WALL);
    textured(P(a, toe), P(b, toe), P(b, cap(b)), P(a, cap(a)), concrete, a, b);
    const masonryTop = v => cap(v) - 0.63;
    textured(P(b, masonryTop(b)), P(edge, masonryTop(edge)), P(edge, cap(edge)), P(b, cap(b)), concrete, b, edge);
    const lo = Math.min(b, edge), hi = Math.max(b, edge);
    const U = (v, y) => wallPoint(t - side * 0.008, v, y);
    quad(K.plain, [U(lo, toe), U(hi, toe), U(hi, masonryTop(hi)), U(lo, masonryTop(lo))], mortar, n);
    for (let row = 0, y = toe; y < Math.max(masonryTop(lo), masonryTop(hi)); row++, y += 0.43) {
      for (let k = -1; k < 8; k++) {
        const id = (side + 2) * 157 + (sign + 2) * 83 + row * 17 + k;
        const edgeAt = j => lo + (j + (row % 2) * 0.52) * 0.96 + (hash(id - k + j) - 0.5) * 0.15;
        const v0 = Math.max(lo, edgeAt(k) + 0.008), v1 = Math.min(hi, edgeAt(k + 1) - 0.008);
        const y0 = y + 0.008, y1 = Math.min(y + 0.414, masonryTop(v0)), y2 = Math.min(y + 0.414, masonryTop(v1));
        if (v1 - v0 < 0.02 || Math.min(y1, y2) <= y0) continue;
        textured(P(v0, y0), P(v1, y0), P(v1, y2), P(v0, y1), stone[Math.floor(hash(id * 19) * stone.length)], v0, v1);
      }
    }
    // Turn the ends into the embankment, away from the raised sidewalk.
    const bankT = t + side * 0.34, bankV = edge + sign * 0.48;
    const endY = Math.min(cap(edge) - 0.04, ground(archFaceT(t, edge), edge) - 0.025);
    const bankY = Math.min(cap(edge) - 0.04, ground(archFaceT(bankT, bankV), bankV));
    quad(K.plain, [P(edge, endY), wallPoint(bankT, bankV, bankY),
      wallPoint(bankT, bankV, bankY + 0.03), P(edge, cap(edge))], concrete, n);
  }
  for (const [v, y, paths] of [
    [3.58, spring - 0.38, [
      [0.054, '#41413c', [[0, 0], [0.19, 0.44], [0.24, 0.08], [0.44, 0.23], [0.58, 0.5], [0.64, 0.16], [0.86, 0.36]]],
      [0.022, '#698576', [[0.08, -0.13], [0.27, -0.2], [0.48, -0.11], [0.64, -0.21]]],
      [0.027, '#91726a', [[0.49, -0.36], [0.66, -0.26], [0.84, -0.36], [0.73, -0.52]]],
    ]],
    [-4.02, spring - 0.24, [
      [0.03, '#698476', [[-0.44, 0.46], [-0.19, 0.34], [-0.38, 0.23], [-0.12, 0.21], [-0.01, 0.32]]],
      [0.028, '#906f66', [[-0.48, 0.08], [-0.21, 0.14], [-0.05, 0.01], [-0.35, -0.05]]],
    ]],
  ]) {
    for (const [width, color, path] of paths) {
      const points = path.map(([u, h]) => [v + u, y + h]);
      flatStroke(K.plain, points, width, hb(color), (u, h) => wallPoint(t + side * 0.012, u, h), n);
    }
  }
}

function flatStroke(mesh, points, width, color, project, normal) {
  for (let i = 1; i < points.length; i++) {
    const [u0, y0] = points[i - 1], [u1, y1] = points[i];
    const s = width / (2 * Math.hypot(u1 - u0, y1 - y0));
    const du = (y1 - y0) * s, dy = (u0 - u1) * s;
    quad(mesh, [project(u0 - du, y0 - dy), project(u1 - du, y1 - dy),
      project(u1 + du, y1 + dy), project(u0 + du, y0 + dy)], color, normal);
  }
}

function barrel(K) {
  const W = K.walls[1], length = back - front;
  // The actual elliptical soffit joins both portals. Normals follow the curve, with no contrasting arch ring.
  for (let i = 0; i < segments; i++) {
    const a = az(i), b = az(i + 1), mid = (a + b) / 2;
    const nv = Math.cos(mid) / open, ny = -Math.sin(mid) / ARCH_RISE, m = Math.hypot(nv, ny);
    const n = [-tz * nv / m, ny / m, tx * nv / m];
    W.q(archPoint(front, a), archPoint(back, a), archPoint(back, b), archPoint(front, b), n,
      [0, a, length / 4, a, length / 4, b, 0, b], soffit);
  }
  for (const side of [-1, 1]) {
    const v = side * open, P = (t, y) => wallPoint(t, v, y);
    barrier(P(front, 0), P(back, 0), ARCH_WALL);
    const n = [side * tz, 0, -side * tx];
    const base = Math.min(ground(front, 0), ground(back, 0)) - 0.38;
    const Q = (t, y) => wallPoint(t, v + side * 0.007, y);
    quad(K.plain, [Q(front, base), Q(back, base), Q(back, archSpring(back)), Q(front, archSpring(front))], mortar, n);
    for (let row = 0, y = base; y < archSpring(front); row++, y += 0.42) for (let k = -1; k < 18; k++) {
      const a = Math.max(front, front + k + (row % 2) * 0.5 + 0.008);
      const b = Math.min(back, front + k + (row % 2) * 0.5 + 0.99);
      const h0 = Math.min(y + 0.401, archSpring(a)), h1 = Math.min(y + 0.401, archSpring(b));
      if (b - a < 0.02 || Math.min(h0, h1) <= y) continue;
      const uv = [a, y, b, y, b, h1, a, h0].map(q => q / 4.5);
      W.q(P(a, y), P(b, y), P(b, h1), P(a, h0), n, uv, stone[(row + k + 6) % stone.length]);
    }
    if (side > 0) flatStroke(K.plain, [[front + 0.38, -0.58], [front + 0.5, 0.03], [front + 1.16, -0.15],
      [front + 0.64, -0.35], [front + 1.2, -0.57], [front + 1.7, -0.31]], 0.095, hb('#7e756e'),
    (t, y) => wallPoint(t, v - 0.012, y), n);
  }
}

function guardrail(G, t, side) {
  const P = (v, dy, inset = 0) => wallPoint(t - inset * side, v, cap(v) + dy);
  barrier(P(-half, 0), P(half, 0), ARCH_RAIL);
  // Rails behind the square concrete posts, with a deeper road-side steel guard beam.
  for (const [y, w] of [[0.38, 0.052], [0.8, 0.07]]) lmBar(G, P(-half, y, 0.04), P(half, y, 0.04), w, metal);
  const beamN = portalNormal(side);
  for (const [y0, y1, inset0, inset1, shade] of [[0.49, 0.55, 0.28, 0.21, 0.9], [0.55, 0.66, 0.21, 0.25, 1.12], [0.66, 0.71, 0.25, 0.21, 0.87]]) {
    quad(G, [P(-half, y0, inset0), P(half, y0, inset0), P(half, y1, inset1), P(-half, y1, inset1)], sh(metal, shade), beamN);
    quad(G, [P(-half, y0, inset0), P(half, y0, inset0), P(half, y1, inset1), P(-half, y1, inset1)], metal, beamN.map(a => -a));
  }
  for (let i = 0; i <= 16; i++) {
    const v = (i / 8 - 1) * (half - 0.21), center = archFaceT(t - side * 0.03, v);
    const y = cap(v), F = [RA.x, RA.z, tx, tz];
    lmBoxL(G, F, center - 0.11, center + 0.11, v - 0.105, v + 0.105, y - 0.03, y + 0.91, trim);
    lmBoxL(G, F, center - 0.095, center + 0.095, v - 0.091, v + 0.091, y + 0.91, y + 0.945, sh(trim, 1.04));
  }
  for (const [h, d, color] of [[-0.156, 0, sh(concrete, 0.75)], [0.012, 0.055, trim]]) {
    quad(G, [P(-half, h - 0.033, -d), P(half, h - 0.033, -d), P(half, h + 0.046, -d), P(-half, h + 0.046, -d)], color, beamN);
    quad(G, [P(-half, h + 0.046, -d), P(half, h + 0.046, -d), P(half, h + 0.046, 0.22), P(-half, h + 0.046, 0.22)], sh(color, 1.05), [0, 1, 0]);
  }
}

function ramp() {
  const G = new GB(false), from = -18.5, end = ARCH_RIVER_JOIN, step = 0.5;
  function edge(t, sign) {
    const city = archEase((t - from) / 3.1), river = archEase((t - back) / (end - back));
    const center = 0.3 - city * 0.43 - river * 1.194;
    const wear = 0.055 * (1 - river) * Math.sin(t * 3.1 + sign);
    const width = (3.225 - river * 1.425 + wear) * city;
    return center + sign * Math.max(0.03, width);
  }
  const atFloor = (t, v) => at(t, v, ground(t, v) + 0.024 * (1 - archEase((t - end + 1) / 1)));
  for (let t = from; t < end; t += step) for (let k = 0; k < 12; k++) {
    const b = t + step, v = (a, q) => edge(a, -1) + (edge(a, 1) - edge(a, -1)) * q / 12;
    const color = sh(asphalt, 1 + (0.07 + 0.05 * hash(Math.round(t * 2) * 17 + k)) * archEase((end - t) / 4));
    quad(G, [atFloor(t, v(t, k)), atFloor(b, v(b, k)), atFloor(b, v(b, k + 1)), atFloor(t, v(t, k + 1))], color, [0, 1, 0]);
  }
  for (const [t, v, length] of [[-17.5, 0.12, 4], [-15.5, -1.6, 2.8], [-9, 0.45, 2.7], [-2, -0.6, 2]]) {
    const points = Array.from({ length: 16 }, (_, i) => [t + length * i / 15, v + i * 0.065 + 0.19 * Math.sin(i * 0.44) + 0.11 * hash(i * 7 + t)]);
    flatStroke(G, points, 0.023, hb('#4d4944'), (a, b) => at(a, b, ground(a, b) + 0.035), [0, 1, 0]);
  }
  const m = G.mesh(M_ASPH);
  m.name = 'Rīgas iela lower ramp';
  m.renderOrder = -34.8;
  m.receiveShadow = true;
  scene.add(m);
}

function lmRigasArch(K) {
  const save = STATE.GBC;
  STATE.GBC = (x, y, z) => -terrainH(x, z);
  try {
    for (const [t, side] of [[front, -1], [back, 1]]) {
      portal(K, t, side);
      guardrail(K.plain, t, side);
    }
    barrel(K);
    const G = new GB(false), P = (t, v) => wallPoint(t, v, archDeck(v) - 0.021);
    quad(G, [P(front, -half), P(front, half), P(back, half), P(back, -half)], hb('#444745'), [0, 1, 0]);
    const deck = G.mesh(matPlain);
    deck.name = 'Daugavas iela culvert deck';
    deck.renderOrder = -38.8;
    deck.receiveShadow = true;
    scene.add(deck);
    ramp();
    const sign = (t, r, color) => {
      const v = -0.37, y = cap(v) - 0.14;
      quad(K.plain, [wallPoint(t, v, y + r), wallPoint(t, v + r, y),
        wallPoint(t, v, y - r), wallPoint(t, v - r, y)], hb(color), portalNormal(-1));
    };
    sign(front - 0.066, 0.152, '#47372b');
    sign(front - 0.068, 0.121, '#d4a842');
    flatStroke(K.plain, [[-0.416, cap(-0.37) - 0.14], [-0.324, cap(-0.37) - 0.14]], 0.024,
      hb('#46372a'), (v, y) => wallPoint(front - 0.071, v, y), portalNormal(-1));
  } finally { STATE.GBC = save; }
}

export { lmRigasArch };
