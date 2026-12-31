import * as THREE from 'three';
import { mkCanvas } from '../render/textures.js';
import { LITE } from '../render/device.js';
import { hash, hb } from '../core/util.js';

/* ---------- the models of the trees ----------
   Five kinds, after the street photographs of Daugavpils (Mapillary 2016–2024): 0 Scots pine, 1 broadleaf (the lindens,
   maples and chestnuts of the streets), 2 birch, 3 Norway spruce, 4 a wild shrub (willow, hazel, lilac). A crown is what one sees of a real one: a trunk that
   forks into rising limbs, and at the ends of the limbs separate clumps of leaves with the sky between them. The leaves are
   cards that always face the viewer (and the sun in the shadow pass), each a spray of twigs from the leaf atlas; the boughs
   of the spruce, which have a direction of their own, are pictures laid on the model (strip).
   No two trees of a kind look alike, yet a kind is one geometry (one draw call): the vertex shader bends each tree its own
   way (treeBend in src/world/tree-material.js) — the limbs and the clumps on them wander up to the metres of aBend.x, and a
   clump in nine is missing (aBend.y the number of the clump).
   Each kind in four levels of detail (LOD), one geometry each; src/world/trees.js says which trees wear which:
     near   what a full model wears over itself round the eye: a round trunk with its roots, the twigs inside the clumps,
            small sprays all over them (cells 4–7 of the atlas);
     full   the model;
     light  the same crown of fewer, larger cards on a plain trunk, for the distance;
     shade  the least that throws the same shadow, for the trees whose shadow alone is drawn.
   aCard of a leaf card: its corner (metres), its turn, its cell of the atlas + 1 (a strip: ±0.1 mm or 0, the sign is the
   corner of the picture); of wood: the bark's uv, the kind of bark (1 birch, 2 pine, 3 spruce, 4 broadleaf), 0.
   aBend: how far it may wander, the number of its clump, its level of detail / 3; of wood, how far from its axis it is, in
   THICK metres: a crown twice as wide as high does not have a trunk twice as thick (tree-material.js). */
const LOD = { near: 0, full: 1, light: 2, shade: 3 };
const BARK_TILE = 0.7, BARK = [2, 4, 1, 3, 4];   // metres of trunk one repeat of the bark photograph covers; the photograph of each kind
// how high and how wide each kind is at scale 1, its leaves with it: the city's trees are scaled to their measured size by these
const SIZE = [[14.2, 5.5], [9.3, 4.1], [10.95, 3.03], [10.95, 3.19], [3.2, 1.58]];
const TAU = Math.PI * 2, GOLD = 2.39996, FLAT = 1e-4, THICK = 0.5;
const mix = (a, b, t) => a + (b - a) * t, clamp01 = x => Math.max(0, Math.min(1, x)), smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

class TreeB {
  constructor(type, lod, kx, ky) { Object.assign(this, { type, lod, kx, ky, P: [], N: [], C: [], K: [], B: [], I: [], H: 0, R: 0, seq: 0, clump: 0, bend: () => 0 }); }
  of(...v) { return v[this.lod]; }   // the value for this level of detail
  h(k) { return hash(k * 13 + this.type * 977 + 5); }
  v(x, y, z, nx, ny, nz, c, k, w, r = 0) {
    const l = Math.hypot(nx, ny, nz) || 1;
    this.P.push(x, y, z); this.N.push(Math.round(nx / l * 127), Math.round(ny / l * 127), Math.round(nz / l * 127)); this.C.push(c[0], c[1], c[2]); this.K.push(k[0], k[1], k[2], k[3]);
    this.B.push(Math.round(clamp01(w) * 255), Math.round(this.clump * 255), this.lod * 85, Math.round(clamp01(r / THICK) * 255)); return this.P.length / 3 - 1;
  }
  reach(x, y, z, r = 0) { this.H = Math.max(this.H, y + r); this.R = Math.max(this.R, Math.hypot(x, z) + r); }
  /* wood along the points A = [[x, y, z, radius, flare = 0] …], seg sides, col(y) its colour; the bark runs up it in whole
     repeats round. flare: how much farther than the radius the roots stand out there (n of them, root) */
  limb(A, seg, col, bark = BARK[this.type], n = 0) {
    const { kx, ky } = this, Q = A.map(([x, y, z, r, e = 0]) => [x * kx, y * ky, z * kx, r, e]), rep = Math.max(1, Math.round(TAU * Q[0][3] / BARK_TILE)); let len = this.h(this.seq++) * 3, last = null;
    let s = null;   // a side vector carried along, so that the rings do not twist
    for (let i = 0; i < Q.length; i++) {
      const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], p = Q[i], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i) len += Math.hypot(p[0] - Q[i - 1][0], p[1] - Q[i - 1][1], p[2] - Q[i - 1][2]);
      s = (s || new THREE.Vector3(1, 0, Math.abs(d.x) > 0.9 ? 1 : 0)).clone(); s.addScaledVector(d, -s.dot(d)).normalize(); const t = new THREE.Vector3().crossVectors(d, s), f = 0.86 + 0.14 * this.h(Math.round(p[1] * 3) + 71), c = col(p[1] / ky).map(v => v * f), w = this.bend(p[1] / ky), ring = [];
      for (let j = 0; j <= seg; j++) {
        const u = j / seg * TAU, e = Math.cos(u), g = Math.sin(u), nx = s.x * e + t.x * g, ny = s.y * e + t.y * g, nz = s.z * e + t.z * g, r = p[3] + p[4] * (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(u * n + 1.3)));
        ring.push(this.v(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny + p[4] * 3, nz, c, [j / seg * rep, len / BARK_TILE, bark, 0], w, r));
      }
      if (last) for (let j = 0; j < seg; j++) this.I.push(last[j], ring[j + 1], ring[j], last[j], last[j + 1], ring[j + 1]);
      last = ring;
    }
  }
  // a card of leaves: its middle, half its side, the way it is lit from, its brightness 0…1, its cell, its turn
  card(x, y, z, size, nx, ny, nz, shade, cell, rot = null) {
    const { kx, ky } = this, w = this.bend(y), a = rot === null ? this.h(this.seq + 17) * TAU : rot, s = Math.round(255 * clamp01(shade)); this.seq++; x *= kx; y *= ky; z *= kx;
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([cx, cy]) => this.v(x, y, z, nx, ny, nz, [s, s, s], [cx * size, cy * size, a, cell + 1], w));
    this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); this.reach(x, y, z, size * 0.88 + w * 0.3);
  }
  /* a picture laid on the model: rows of two points from its left edge to its right one (two rows or three), the first on its
     upper edge, the second on its lower; n: the way it is lit from (its front side), shade(u, v): its brightness */
  strip(rows, cell, n, shade) {
    const { kx, ky } = this, m = rows.length - 1, S = rows.map(r => r.map(([x, y, z]) => [x * kx, y * ky, z * kx]));
    const A = S[0][1], B = S[1][1], C = S[1][0], e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const front = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0; let last = null;
    S.forEach((r, i) => {
      const u = i === 0 ? -FLAT : i === m ? FLAT : 0;
      const q = r.map((p, j) => { const s = Math.round(255 * clamp01(shade(i / m, j))); this.reach(...p); return this.v(p[0], p[1], p[2], n[0], n[1], n[2], [s, s, s], [u, j ? -FLAT : FLAT, 0, cell + 1], this.bend(p[1] / ky)); });
      if (last) { if (front) this.I.push(last[1], q[1], q[0], last[1], q[0], last[0]); else this.I.push(last[1], q[0], q[1], last[1], last[0], q[0]); }
      last = q;
    });
  }
  geometry() {
    const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
    at('position', new Float32Array(this.P), 3); at('normal', new Int8Array(this.N), 3, true); at('color', new Uint8Array(this.C.map(v => Math.max(0, Math.min(255, Math.round(v))))), 3, true); at('aCard', new Float32Array(this.K), 4); at('aBend', new Uint8Array(this.B), 4, true);
    g.setIndex(this.I); return g;
  }
}
const plain = hex => { const c = hb(hex); return () => c; };

/* The leaves of a clump: n cards over a ball (cx, cy, cz, r) squashed by ys, lit as something between the ball of the clump
   and that of the crown round (0, mid, 0); bright on top, dark underneath and inside. in0, out: how near its middle they
   begin and how far they go */
function clump(b, [cx, cy, cz, r], { n, size, cell, ys = 0.8, mid = 5.5, in0 = 0.45, out = 1.14, top = 1, low = 0.86, rot = null, round = 0.5 }) {
  const c = b.clump, k0 = b.seq;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, phi = Math.acos(1 - 2 * t), th = i * GOLD + c * 40, q = in0 + (out - in0) * Math.sqrt(b.h(k0 * 3 + i));
    const ux = Math.sin(phi) * Math.cos(th), uy = Math.cos(phi), uz = Math.sin(phi) * Math.sin(th), x = cx + ux * r * q, y = cy + uy * r * ys * q, z = cz + uz * r * q;
    const l = Math.hypot(x, (y - mid) * 0.9, z) || 1, shade = mix(low, top, clamp01(0.5 + 0.55 * uy * q)) * mix(0.9, 1, clamp01((q - in0) / (1 - in0))) * (0.9 + 0.1 * b.h(k0 * 7 + i + 5));
    b.card(x, y, z, size * (0.74 + 0.52 * b.h(k0 * 5 + i + 3)), mix(ux, x / l, round), mix(uy, (y - mid) * 0.9 / l, round) + 0.4, mix(uz, z / l, round), shade, cell, rot === null ? null : (b.h(k0 + i * 7) - 0.5) * 2 * rot);
  }
}
/* small twigs from the middle of a clump out to its leaves, and small sprays over it (the near models) */
function twigs(b, [cx, cy, cz, r], { n, m, size, cell, ys = 0.8, mid = 5.5, wood, r0 = 0.022, rot = null, top = 1, low = 0.84 }) {
  const c = b.clump, k0 = b.seq;
  for (let i = 0; i < m; i++) {
    const a = i * GOLD + c * 31, up = 0.75 - 1.1 * (i + 0.5) / m, l = r * (0.75 + 0.2 * b.h(k0 + i)), e = Math.sqrt(1 - up * up * 0.8), ex = cx + Math.cos(a) * e * l, ey = cy + up * l * ys, ez = cz + Math.sin(a) * e * l;
    b.limb([[cx, cy - 0.12 * r, cz, r0], [mix(cx, ex, 0.5), mix(cy, ey, 0.5) + 0.06 * r, mix(cz, ez, 0.5), r0 * 0.7], [ex, ey, ez, r0 * 0.3]], 3, wood);
  }
  clump(b, [cx, cy, cz, r * 1.04], { n, size, cell, ys, mid, in0: 0.72, rot, top, low, round: 0.4 });
}
/* the trunk of a level along T: of the light ones every other point of it; the near one a hair thicker than the full one it is
   worn over, its foot spread into n roots that reach R metres and run down into the ground */
const FLARE = [[-0.15, 1], [0.04, 0.72], [0.19, 0.36], [0.42, 0.12], [0.8, 0]];
function trunk(b, T, seg, wood, R, n) {
  if (b.lod !== LOD.near) { b.limb(b.lod === LOD.full ? T : T.filter((p, i) => i === 0 || i === T.length - 1 || i % 2 === (T.length - 1) % 2), seg, wood); return; }
  const at = y => { let i = 1; while (i < T.length - 1 && T[i][1] < y) i++; const p = T[i - 1], q = T[i], t = (y - p[1]) / (q[1] - p[1]); return p.map((v, k) => mix(v, q[k], t)); }, A = [];
  for (const [y, k] of FLARE) { const p = at(y); A.push([p[0], y, p[2], p[3] * 1.035 + 0.004, (R - p[3]) * k]); }
  for (const p of T.slice(1, -1)) if (p[1] > 1) A.push([p[0], p[1], p[2], p[3] * 1.035 + 0.004]);
  b.limb(A, seg, y => { const e = 0.72 + 0.28 * smooth(-0.1, 0.8, y); return wood(y).map(v => v * e); }, undefined, n);
}

/* ---------- broadleaf ---------- */
function broadleaf(b) {
  b.bend = y => 0.62 * smooth(1.6, 5.6, y);
  const { near, full, shade } = LOD, L = b.lod, wood = plain('#8a7d6f'), mid = 5.6, hub = y => [0.07 * Math.sin(y * 1.3), y, 0.06 * Math.cos(y * 1.1) - 0.06];
  const T = [[0, -0.3, 0, 0.235], [...hub(0.55), 0.212], [...hub(2.5), 0.178], [...hub(3.7), 0.135], [...hub(5.6), 0.085], [...hub(7.5), 0.035]], limbs = [], C = [];   // the trunk, the limbs, the clumps at their ends
  for (let i = 0; i < 6; i++) {   // the great limbs, from the fork out and up
    const a = i * GOLD + 0.5 * b.h(i + 3), y = 2.35 + 0.27 * i, out = 2.75 - 0.18 * i + 0.35 * (b.h(i + 9) - 0.5), ye = 4.05 + 0.42 * i + 0.5 * (b.h(i + 21) - 0.5), ca = Math.cos(a), sa = Math.sin(a), h0 = hub(y);
    const m = [h0[0] + ca * out * 0.42, mix(y, ye, 0.62), h0[2] + sa * out * 0.42], e = [ca * out, ye, sa * out];
    limbs.push([[...h0, 0.105 - 0.007 * i], [...m, 0.068], [...e, 0.024]]); C.push([...e, 1.3 + 0.18 * b.h(i + 33)]);
    // a second one off its elbow, higher and to one side
    const a2 = a + (i % 2 ? 0.62 : -0.62), o2 = out * 0.62, e2 = [Math.cos(a2) * o2, ye + 1.15 + 0.3 * b.h(i + 41), Math.sin(a2) * o2];
    if (i < 5) { limbs.push([[...m, 0.055], [...e2, 0.02]]); C.push([...e2, 1.15 + 0.2 * b.h(i + 47)]); }
  }
  C.push([...hub(7.5), 1.28], [0.55, 6.6, -0.75, 1.15]);
  trunk(b, T, b.of(16, 7, 5, 4), wood, 0.36, 5);
  if (L !== near && L !== shade) for (const l of limbs) if (L === full || l.length > 2) b.limb(l, L === full && l.length > 2 ? 5 : 3, wood);
  C.forEach((c, i) => {
    b.clump = (i + 0.5) / C.length;
    if (L === near) twigs(b, c, { n: 18, m: 5, size: 0.33, cell: 4, mid, wood });
    else clump(b, c, { n: Math.round(c[3] * c[3] * b.of(0, 7.2, 2.7, 1.1)), size: b.of(0, 0.62, 0.95, 1.4), out: b.of(0, 1.16, 1, 0.75), cell: 0, mid });
  });
  if (L !== near) { b.clump = 0; clump(b, [0, 5.4, 0, 1.7], { n: b.of(0, 9, 4, 2), size: b.of(0, 0.8, 1.15, 1.6), cell: 0, mid, top: 0.84, low: 0.76 }); }   // the dark of the middle: the crown is not hollow
}

/* ---------- birch: a white pole, black and cracked at its foot, that runs right up the crown, thin limbs rising steeply,
   their ends hanging in strands ---------- */
function birch(b) {
  b.bend = y => 0.42 * smooth(1.5, 9, y);
  const { near, full, light } = LOD, L = b.lod, brown = plain('#6d5a4c'), mid = 7, axis = y => [0.1 * Math.sin(y * 0.55), y, 0.09 * Math.sin(y * 0.7 + 1)];
  const white = y => { const e = smooth(0.15, 1.5, y); return [mix(92, 231, e), mix(86, 228, e), mix(80, 220, e)]; };
  trunk(b, [[0, -0.3, 0, 0.175], [...axis(0.5), 0.155], [...axis(1.6), 0.14], [...axis(3.6), 0.12], [...axis(6.4), 0.075], [...axis(10.3), 0.015]], b.of(14, 7, 5, 4), white, 0.235, 4);
  const S = [], N = 14;   // the sprays: where each hangs from, how far out and to which side, the number of its limb, its size: the crown runs up to a point
  for (let i = 0; i < N; i++) {   // the limbs: steeply up and out to the skin of an egg, widest at a third of the crown's height
    const f = i / (N - 1), a = i * GOLD + 0.9 * b.h(i + 2), y = 2.7 + 5.9 * f, rise = mix(1.7, 1.15, f) * (0.85 + 0.3 * b.h(i + 8)), out = mix(1.72, 0.36, smooth(0.28, 1.1, f)) * (0.78 + 0.36 * b.h(i + 5)), h0 = axis(y), ca = Math.cos(a), sa = Math.sin(a), k = mix(1, 0.74, smooth(0.45, 1, f));
    const e = [h0[0] + ca * out, y + rise, h0[2] + sa * out], m = [h0[0] + ca * out * 0.45, y + rise * 0.64, h0[2] + sa * out * 0.45], t = [e[0] + ca * 0.36, e[1] - 0.22, e[2] + sa * 0.36];
    b.clump = (i + 0.5) / (N + 1);
    if (L === full) b.limb([[...h0, 0.042], [...m, 0.028], [...e, 0.014], [...t, 0.006]], 3, brown); else if (L === light) b.limb([[...h0, 0.042], [...e, 0.014]], 3, brown);
    S.push([e, ca, sa, out, i, k], [[m[0] + 0.22 * sa, m[1] + 0.2, m[2] - 0.22 * ca], ca, sa, out * 0.55, i, k]);
  }
  S.push([[...axis(10.25)], 1, 0, 0.1, N, 0.56], [[0.14, 9.7, 0.18], 0.5, 0.8, 0.2, N, 0.68], [[-0.2, 9.15, -0.16], -0.8, -0.3, 0.3, N, 0.78]);
  for (const [[x, y, z], ca, sa, out, i, size] of S) {   // one under another, the lower ones farther out
    b.clump = (i + 0.5) / (N + 1); const n = b.of(4, out > 0.8 ? 4 : 3, 2, 1), len = 0.35 + 0.75 * Math.min(1, out), big = b.of(0, 1, 1.4, 1.9);
    for (let k = 0; k < n; k++) {
      const t = n > 1 ? k / (n - 1) : 0.4, s = b.seq, w = size * size * 0.7, jx = (b.h(s + 1) - 0.5) * w, jz = (b.h(s + 2) - 0.5) * w, X = x + ca * 0.25 * t + jx, Y = y + 0.3 * size - t * len + 0.3 * (b.h(s + 5) - 0.5), Z = z + sa * 0.25 * t + jz, r = Math.hypot(X, Z), R = Math.max(0.8, r);   // over the leader the light comes from above, not from a side
      const shade = mix(0.72, 1, smooth(0.1, 1.25, r + (Y - 5) * 0.12)) * (0.86 + 0.14 * b.h(s + 3)), up = mix(0.65, 0.15, t);
      if (L !== near) b.card(X, Y, Z, 0.6 * size * big * (0.8 + 0.4 * b.h(s + 4)), X / R, up, Z / R, shade, 1, (b.h(s + 6) - 0.5) * 0.6);
      else for (let q = 0; q < 4; q++) { const u = b.seq; b.card(X + (b.h(u + 1) - 0.5) * 0.85 * size, Y + (b.h(u + 2) - 0.5) * 0.6 * size, Z + (b.h(u + 3) - 0.5) * 0.85 * size, 0.3 * (0.85 + 0.3 * b.h(u + 4)), X / R, up, Z / R, shade, 5, (b.h(u + 6) - 0.5) * 0.6); }
    }
  }
}

/* ---------- Scots pine: a clean bole, grey-brown below and orange above, a few dead stubs, and an open crown of flat pads of
   needles on crooked limbs, one side heavier than the other ---------- */
function pine(b) {
  b.bend = y => 0.42 * smooth(3, 13, y);
  const { near, shade } = LOD, L = b.lod, mid = 10.6, bark = y => { const e = smooth(2.5, 8.5, y); return [mix(96, 178, e), mix(76, 112, e), mix(60, 68, e)]; };
  const axis = y => [0.16 * Math.sin(y * 0.33), y, 0.14 * Math.sin(y * 0.27 + 0.8) - 0.1], pads = [];
  trunk(b, [[0, -0.3, 0, 0.28], [...axis(0.6), 0.25], [...axis(4.4), 0.205], [...axis(8), 0.155], [...axis(10.6), 0.095], [...axis(13.1), 0.03]], b.of(16, 7, 5, 4), bark, 0.39, 5);
  if (L === near) { for (let i = 0; i < 7; i++) { const y = 4.2 + 0.62 * i, a = i * 2.1 + 1, h = axis(y), l = 0.35 + 0.5 * b.h(i + 60); b.limb([[...h, 0.03], [h[0] + Math.cos(a) * l, y - 0.06 + 0.1 * b.h(i), h[2] + Math.sin(a) * l, 0.008]], 4, bark); } }
  for (let i = 0; i < 10; i++) {
    const a = i * GOLD + 0.9 * b.h(i + 11), y = 7.5 + 0.56 * i, side = 1 + 0.35 * Math.cos(a - 0.7), out = (3.35 - 0.245 * i) * side * (0.72 + 0.34 * b.h(i + 14)), rise = 0.35 + 0.1 * i * b.h(i + 17) + 0.3, ca = Math.cos(a), sa = Math.sin(a), h0 = axis(y);
    const m = [h0[0] + ca * out * 0.5, y + rise * 0.25, h0[2] + sa * out * 0.5], e = [h0[0] + ca * out, y + rise, h0[2] + sa * out];
    if (L !== near && L !== shade) b.limb(L === LOD.full ? [[...h0, 0.07 - 0.003 * i], [...m, 0.045], [...e, 0.018]] : [[...h0, 0.065], [...e, 0.018]], b.of(0, 4, 3), bark);
    const c = (i + 0.5) / 11; pads.push([[...e, 1.22 - 0.05 * i], c]);
    if (out > 1.7) pads.push([[h0[0] + ca * out * 0.55 - sa * 0.7, y + rise * 0.6 + 0.25, h0[2] + sa * out * 0.55 + ca * 0.7, 0.95 - 0.03 * i], c]);
  }
  pads.push([[...axis(13.1), 0.95], 10.5 / 11], [[0.45, 12.5, -0.35, 0.85], 10.5 / 11]);
  for (const [p, c] of pads) {
    b.clump = c;
    if (L === near) twigs(b, p, { n: 14, m: 5, size: 0.36, cell: 6, ys: 0.42, mid, wood: bark, r0: 0.02, top: 1, low: 0.82 });
    else clump(b, p, { n: Math.max(b.of(0, 5, 2, 1), Math.round(p[3] * p[3] * b.of(0, 9, 3.4, 1.4))), size: b.of(0, 0.66, 0.98, 1.35), out: b.of(0, 1.14, 1, 0.8), cell: 2, ys: 0.4, mid, in0: 0.35, top: 1, low: 0.8, round: 0.15 });
  }
}

/* ---------- Norway spruce: whorls of boughs that sag and turn up again at their ends, none quite at the height of its
   neighbours. A bough is a tent whose two sides cross a little above its ridge: a side is a picture (cell 3, from the trunk to
   the tip), the branch near its upper edge, short twigs standing over it and long ones hanging under it; near the eye twigs
   stand along the ridges too (cell 7) ---------- */
function spruce(b) {
  b.bend = y => 0.16 * smooth(1, 8, y);
  const { near, full } = LOD, L = b.lod, N = b.of(16, 16, 15, 7), top = 10.05;
  trunk(b, [[0, -0.3, 0, 0.24], [0, 0.6, 0, 0.215], [0.03, 5, 0.02, 0.13], [0, 10.5, 0, 0.02]], b.of(14, 6, 4, 4), plain('#6a5c4c'), 0.33, 5);
  // a bough of the length l at the height y, f of the way up, turned to a; wide: its sides to its length
  const bough = (y, f, a, l, wide, lit, seg) => {
    const ca = Math.cos(a), sa = Math.sin(a), sag = mix(0.34, 0.02, f), at = t => [ca * l * t, y - sag * l * t * (1.45 - 0.8 * t * t) + mix(0, 0.24, f) * l * t, sa * l * t];
    const w = (0.2 + wide * l) * mix(1, 0.85, f), hang = mix(0.8, 0.6, f), out = Math.sqrt(1 - hang * hang);   // hang: the sine of how steeply its sides fall
    if (L !== near) for (const s of [-1, 1]) {
      const row = (t, q) => { const p = at(t); return [-0.15, 1].map(k => [p[0] - sa * s * out * w * q * k, p[1] - hang * w * q * k, p[2] + ca * s * out * w * q * k]); };
      b.strip(seg === 2 ? [row(0.03, 1), row(0.56, 1), row(1.06, 0.8)] : [row(0.03, 1), row(1.06, 0.85)], 3, [ca * 0.5 - sa * s * 0.45, 0.7, sa * 0.5 + ca * s * 0.45], (u, v) => lit * mix(0.8, 1, Math.min(1, u * 1.4)) * (v ? 0.95 : 1));
    } else for (let q = 0, n = Math.max(3, Math.round(l * 3)); q < n; q++) for (const s of [-1, 1]) {   // twigs on both sides of the ridge, forward and a little down
      const t = mix(0.22, 0.94, (q + 0.5 * b.h(b.seq++)) / n), p = at(t), len = (0.24 + 0.24 * l) * (1.12 - 0.62 * t), an = a + s * mix(0.95, 0.55, t), cx = Math.cos(an), sx = Math.sin(an), dy = -0.2 * len, hw = len * 0.23, e = [p[0] + cx * len, p[1] + dy + 0.03, p[2] + sx * len];
      b.strip([[[p[0] - sx * hw, p[1] + 0.03, p[2] + cx * hw], [p[0] + sx * hw, p[1] + 0.03, p[2] - cx * hw]], [[e[0] - sx * hw, e[1], e[2] + cx * hw], [e[0] + sx * hw, e[1], e[2] - cx * hw]]], 7, [cx * 0.35, 0.9, sx * 0.35], u => lit * mix(0.82, 1, u) * mix(0.88, 1, t));
    }
  };
  for (let k = 0; k < N; k++) {
    const f = k / (N - 0.4), y = mix(1.2, top, Math.pow(f, 0.94)), gap = (top - 1.2) / N, r = (2.75 * Math.pow(1 - f, 0.84) + 0.2) * (k ? 1 : 0.86), m = Math.max(4, Math.round(r * b.of(2.7, 2.7, 1.75, 1.6)));
    for (let j = 0; j < m; j++) {
      const a = (j + 0.5 * b.h(k * 31 + j)) / m * TAU + k * 0.83, lit = (0.92 + 0.08 * f) * (0.88 + 0.12 * b.h(k * 23 + j * 5)), dy = (b.h(k * 41 + j * 7) - 0.5) * gap * 0.9;
      b.clump = b.h(k * 19 + j) * 0.96 + 0.02; bough(y + dy, f, a, r * (0.7 + 0.42 * b.h(k * 17 + j * 3)), b.of(0, 0.36, 0.6, 0.7), lit, 2 - (L !== full));
      // a shorter one over it, between the whorls: in the shade, it closes the crown round the bole
      if (L === full && k < N - 2) { b.clump = b.h(k * 29 + j) * 0.96 + 0.02; bough(y + dy + gap * 0.55, f + 0.03, a + TAU / m * (0.5 + 0.3 * (b.h(k * 37 + j) - 0.5)), r * (0.42 + 0.3 * b.h(k * 43 + j)), 0.46, lit * 0.9, 1); }
    }
  }
  b.clump = 0;   // the leader, on two crossed pictures
  if (L !== near) for (let c = 0; c < (L === full ? 3 : 2); c++) { const a = c * 1.05, ca = Math.cos(a) * 0.2, sa = Math.sin(a) * 0.2; b.strip([[[-ca, top - 0.35, -sa], [ca, top - 0.35, sa]], [[-ca, 10.75, -sa], [ca, 10.75, sa]]], 7, [-sa, 0.4, ca], () => 1); }
}

/* ---------- wild shrub: a sheaf of thin stems out of one root, leaves from the grass to the top ---------- */
function shrub(b) {
  b.bend = y => 0.3 * smooth(0.1, 2.2, y);
  const { near, full, shade } = LOD, L = b.lod, wood = plain('#6f6353'), mid = 1.15, C = [];   // the clumps: three storeys, the lowest down in the grass
  for (const [n, y, out, r, a0] of [[6, 0.46, 0.82, 0.58, 0], [6, 1.25, 0.9, 0.62, 0.5], [4, 2.05, 0.52, 0.6, 0.2]]) for (let i = 0; i < n; i++) {
    const k = C.length, a = a0 + TAU * (i + 0.5 * (b.h(k + 3) - 0.5)) / n, o = out * (0.8 + 0.4 * b.h(k + 11)); C.push([Math.cos(a) * o, y * (0.86 + 0.3 * b.h(k + 23)), Math.sin(a) * o, r * (0.88 + 0.26 * b.h(k + 37))]);
  }
  if (L !== near && L !== shade) C.forEach(([x, y, z], i) => { if (i > 5 && (L === full || i % 2)) b.limb([[x * 0.08, -0.15, z * 0.08, 0.034], [x * 0.55, y * 0.6, z * 0.55, 0.022], [x, y, z, 0.01]], 3, wood); });
  C.forEach((c, i) => {
    b.clump = (i + 0.5) / C.length; const low = i < 6 ? 0.7 : 0.82, top = i < 6 ? 0.92 : 1;
    if (L === near) twigs(b, c, { n: 11, m: 3, size: 0.27, cell: 4, mid, wood, r0: 0.011, top, low });
    else clump(b, c, { n: b.of(0, 7, 3, 1), size: b.of(0, 0.44, 0.64, 0.95), out: b.of(0, 1.12, 0.95, 0.5), cell: 0, mid, top, low });
  });
  if (L !== near) { b.clump = 0; clump(b, [0, 1.05, 0, 0.72], { n: b.of(0, 7, 3, 2), size: b.of(0, 0.56, 0.8, 1.05), cell: 0, mid, top: 0.76, low: 0.66 }); }
}

const KINDS = [pine, broadleaf, birch, spruce, shrub], FIT = [];
/* the geometry of a kind at a level of detail, stretched to its SIZE: the wood keeps its thickness, the leaves their size.
   userData: H, R its height and radius */
function treeGeo(type, lod = LOD.full) {
  const [H, R] = SIZE[type];
  if (!FIT[type]) { let kx = 1, ky = 1; for (let i = 0; i < 4; i++) { const b = new TreeB(type, LOD.full, kx, ky); KINDS[type](b); kx *= R / b.R; ky *= H / b.H; } FIT[type] = [kx, ky]; }
  const b = new TreeB(type, lod, ...FIT[type]); KINDS[type](b); const g = b.geometry();
  g.userData = { H, R }; return g;
}

/* ---------- the leaves ----------
   The atlas, 4 × 2 cells: the sprays of the broadleaf, the birch and the pine (cards of about 1.3 m) and one side of a bough of
   the spruce; under them the small sprays of the first three (about 0.7 m) and a twig of the spruce for the trees round the
   eye. Leaves as large as real ones: a linden's is 7–9 cm, a birch's 5, the needles of a pine 5 cm, of a spruce 1.5. */
function leafAtlas() {
  const S = LITE ? 256 : 512, u = S / 512, cv = mkCanvas(S * 4, S * 2), g = cv.getContext('2d', { willReadFrequently: true });
  let seed = 90210; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
  const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(1)}%,${a})`;
  const cell = (c, fn) => { seed = 90210 + c * 7919; g.save(); g.beginPath(); g.rect((c % 4) * S, (c >> 2) * S, S, S); g.clip(); g.translate(((c % 4) + 0.5) * S, ((c >> 2) + 0.5) * S); g.scale(u, u); g.lineCap = 'round'; fn(); g.restore(); };
  const line = (x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  /* one leaf, its stalk at (x, y), pointing along a: two halves folded a little along the rib, one lighter, the shadow it
     throws on those under it */
  const leaf = (x, y, a, len, wid, h, s, l) => {
    const path = side => { g.beginPath(); g.moveTo(0, 0); if (side <= 0) g.bezierCurveTo(len * 0.12, -wid * 0.62, len * 0.62, -wid * 0.55, len, 0); else g.lineTo(len, 0); if (side >= 0) g.bezierCurveTo(len * 0.62, wid * 0.55, len * 0.12, wid * 0.62, 0, 0); else g.lineTo(0, 0); };
    g.save(); g.translate(x, y); g.rotate(a);
    g.save(); g.globalCompositeOperation = 'source-atop'; g.translate(1.5, 3.5); g.scale(1.08, 1.12); path(0); g.fillStyle = 'rgba(4,10,2,0.42)'; g.fill(); g.restore();
    path(0); g.fillStyle = hsl(h, s, l); g.fill(); path(1); g.fillStyle = hsl(h - 4, s + 3, l + rr(2, 5.5)); g.fill();
    g.strokeStyle = hsl(h - 12, s - 6, l + 11, 0.75); g.lineWidth = Math.max(0.8, len * 0.035); g.beginPath(); g.moveTo(-len * 0.12, 0); g.lineTo(len * 0.94, 0); g.stroke(); g.restore();
  };
  /* a leafy twig from (x, y) along a, r long: its leaves in two rows and at its end; t 0…1 how far on top it lies (lighter) */
  const twig = (x, y, a, r, n, len, wid, H, Sa, L, t, w = 4) => {
    const P = [[x, y]]; for (let j = 1; j <= 6; j++) { const q = j / 6, b = a + 0.32 * Math.sin(a * 5 + q * 2.6); P.push([x + Math.cos(b) * r * q, y + Math.sin(b) * r * q]); line(...P[j - 1], ...P[j], w * (1 - 0.7 * q), '#42372b'); }
    for (let k = 0; k <= n; k++) {
      const q = Math.min(0.999, 0.16 + 0.84 * (k + rnd() * 0.5) / n), j = Math.floor(q * 6), f = q * 6 - j, px = mix(P[j][0], P[j + 1][0], f), py = mix(P[j][1], P[j + 1][1], f), l = rr(len[0], len[1]) * (1 - 0.22 * q), sd = k % 2 ? 1 : -1;
      leaf(px, py, k >= n - 1 ? a + rr(-0.4, 0.4) : a + sd * rr(0.45, 1.25), l, l * rr(wid[0], wid[1]), rr(H[0], H[1]), rr(Sa[0], Sa[1]), mix(L[0], L[1], t) + rr(-3, 4));
    }
  };
  const LIND = [[80, 102], [28, 42], [16, 36]], BIR = [[78, 98], [28, 42], [17, 34]];
  /* a linden's: short twigs strewn over a disc with the light between them, thinner towards its rim — a rim as ragged as the
     leaves, not as the twigs, or a card reads as one large leaf from across the street */
  cell(0, () => {
    const n = 44; for (let i = 0; i < n; i++) { const k = (i * 19) % n, a = k * GOLD, o = 212 * Math.pow((k + 0.4) / n, 0.56), d = a + rr(-1.1, 1.1), r = rr(44, 82) * (o > 150 ? 0.8 : 1); twig(Math.cos(a) * o - Math.cos(d) * r * 0.55, Math.sin(a) * o - Math.sin(d) * r * 0.55, d, r, o > 150 ? 3 : 5, [28, 40], [0.74, 0.94], ...LIND, clamp01(i / n + rr(-0.25, 0.25)), 3); }
  });
  /* a birch: from the end of a limb m fine twigs rise and arch over, each to a height of its own, and off every one of them
     hang strands (n) of small leaves, of uneven length, with the light between them; strand: from (x0, y0) out to x1 and
     down to y1 */
  const strand = (x0, y0, x1, y1, step, len, t, w) => {
    const n = Math.max(4, Math.round((y1 - y0) / step)); let px = x0, py = y0;
    for (let k = 1; k <= n; k++) {
      const q = k / n, nx = mix(x0, x1, 1 - (1 - q) * (1 - q)) + 5 * Math.sin(q * 6 + x0), ny = mix(y0, y1, q); line(px, py, nx, ny, w * (1 - q * 0.6), '#4c3c30'); px = nx; py = ny;
      if (rnd() < 0.92) { const l = rr(len[0], len[1]); leaf(nx, ny, Math.PI / 2 + (k % 2 ? 1 : -1) * rr(0.25, 1.1), l, l * rr(0.68, 0.86), rr(...BIR[0]), rr(...BIR[1]), mix(BIR[2][0], BIR[2][1], t) + rr(-3, 4)); }
    }
  };
  const bough = (m, n, len, step, w) => {
    for (let i = 0; i < m; i++) {
      const j = (i * 3) % m, s = (j + rr(0.25, 0.75)) / m * 2 - 1, X = s * 212, Y = rr(-232, -150) + 95 * s * s, at = q => [mix(s * 30, X, q), mix(20, Y, Math.sin(q * Math.PI / 2))], t = clamp01(i / m + rr(-0.2, 0.2)); let p = at(0);
      for (let k = 1; k <= 7; k++) { const c = at(k / 7), l = rr(len[0], len[1]) * 0.9; line(...p, ...c, w * (1.7 - 0.7 * k / 7), '#4c3c30'); if (k > 2) leaf(...c, Math.atan2(c[1] - p[1], c[0] - p[0]) + (k % 2 ? 1 : -1) * rr(0.5, 1.2), l, l * 0.76, rr(...BIR[0]), rr(...BIR[1]), mix(BIR[2][0], BIR[2][1], t)); p = c; }
      for (let k = 0; k < n; k++) { const q = 1 - k / n * 0.72, [x, y] = at(q), l = rr(110, 400) * (1 - 0.25 * s * s); strand(x, y, x + (s + rr(-0.5, 0.5)) * rr(10, 40), Math.min(236, y + l), step, len, clamp01(t + rr(-0.25, 0.25)), w); }
    }
  };
  cell(1, () => bough(8, 3, [19, 28], 13, 2));
  /* a pine: many short shoots, each a brush of needles that stand off it to all sides and shut round its end, lighter there */
  const brush = (x, y, a, len, nl, l0, w) => {
    const ca = Math.cos(a), sa = Math.sin(a); line(x, y, x + ca * len, y + sa * len, w * 1.5, '#6a4a36');
    for (let k = 0; k < len; k += w * 1.7) for (const sd of [-1, 1]) { const q = k / len, na = a + sd * mix(1.05, 0.35, q) * rr(0.75, 1.2), n = rr(nl[0], nl[1]); line(x + ca * k, y + sa * k, x + ca * k + Math.cos(na) * n, y + sa * k + Math.sin(na) * n, w, hsl(rr(78, 108), rr(15, 27), l0 + 7 * q + rr(-3, 6))); }
    for (let k = 0; k < 9; k++) { const na = a + rr(-0.6, 0.6), n = rr(nl[0], nl[1]); line(x + ca * len, y + sa * len, x + ca * len + Math.cos(na) * n, y + sa * len + Math.sin(na) * n, w, hsl(rr(72, 98), rr(20, 33), l0 + rr(8, 17))); }
  };
  cell(2, () => { const n = 78; for (let i = 0; i < n; i++) { const k = (i * 29) % n, a = k * GOLD + rr(-0.25, 0.25), o = 205 * Math.sqrt((k + rr(-1, 2) + 1) / (n + 2)), d = a + rr(-1.1, 1.1) - 0.35 * Math.cos(a), l = rr(16, 50); brush(Math.cos(a) * o - Math.cos(d) * l * 0.5, Math.sin(a) * o * 0.88 - Math.sin(d) * l * 0.5, d, l, [15, 24], mix(17, 32, clamp01(i / n + rr(-0.25, 0.25))), 1.7); } });
  /* a spruce: a twig with its short dense needles, those to the left of it (the light) lighter, the new growth at its end the
     lightest, and the shadow it throws on those under it; k: how much longer than high the picture is on the model (drawn in
     the model's own proportions, squeezed into the cell) */
  const sprig = (x, y, a, len, l0, nl, w, shadow = 0.4) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    if (shadow) { g.save(); g.globalCompositeOperation = 'source-atop'; line(x + nl[1] * 0.5, y + nl[1] * 0.3, x + ca * len + nl[1] * 0.5, y + sa * len + nl[1] * 0.3, nl[1] * 1.7, `rgba(2,7,3,${shadow})`); g.restore(); }
    line(x, y, x + ca * len, y + sa * len, w * 1.6, '#33261a');
    for (let q = 0; q < len; q += w * 1.2) for (const sd of [-1, 1]) { const tip = q / len, na = a + sd * rr(0.42, 1), n = rr(nl[0], nl[1]) * (1 - 0.4 * tip), cx = Math.cos(na), sy = Math.sin(na); line(x + ca * q, y + sa * q, x + ca * q + cx * n, y + sa * q + sy * n, w, hsl(rr(84, 116), rr(17, 29), l0 - 5.5 * cx - 2 * sy + rr(-3, 4) + 30 * Math.max(0, tip - 0.68))); }
  };
  cell(3, () => {
    const k = 2.4, X = 590, n = 36, Y = -176; g.scale(1 / k, 1); line(-X, Y, X - 60, Y, 8, '#46362a');
    for (let i = 0; i < n; i++) {
      const j = (i * 17) % n, f = (j + rr(0.1, 0.9)) / n, x = mix(-X + 6, X - 34, f), l = 500 * Math.min(1, 0.55 + f * 2) * Math.pow(1 - f, 0.62) * (j % 3 ? rr(0.42, 0.78) : rr(0.8, 1)) + 26, a = mix(1.46, 0.7, f) + rr(-0.12, 0.12), l0 = mix(23, 39, clamp01(i / n + rr(-0.2, 0.2)));
      if (i % 2) sprig(x, Y, -mix(1.05, 0.5, f) + rr(-0.15, 0.15), rr(34, 74) * (1 - 0.4 * f), l0 + 4, [9, 14], 2.4, 0.25);
      sprig(x, Y - 2, a, l, l0, [10, 16], 2.4);
      for (let q = 34 + rr(0, 20); q < l - 36; q += 50) { const px = x + Math.cos(a) * q, py = Y + Math.sin(a) * q; for (const sd of [-1, 1]) sprig(px, py, a + sd * rr(0.42, 0.75), Math.min(96, (l - q) * 0.62) * rr(0.6, 1), l0 + rr(0, 6), [8, 13], 2.2, 0.22); }
    }
    sprig(X - 190, Y, 0.02, 186, 38, [9, 14], 2.4);
  });
  // the small sprays, at twice the size
  cell(4, () => { for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + rr(-0.3, 0.3); twig(0, 0, a, rr(110, 172), 6, [54, 78], [0.74, 0.94], ...LIND, 0.3 + 0.7 * k / 7, 5); } });
  cell(5, () => bough(5, 2, [38, 54], 31, 3.2));
  cell(6, () => { for (let i = 0; i < 17; i++) { const k = (i * 7) % 17, a = k * GOLD, o = 128 * Math.sqrt(k / 17), d = a + rr(-0.5, 0.5); brush(Math.cos(a) * o, Math.sin(a) * o, d, rr(56, 88), [30, 45], mix(18, 32, i / 17), 2.7); } });
  cell(7, () => { const k = 2.1; g.scale(1 / k, 1); const X = 525; for (let i = 0; i < 22; i++) { const f = (i + 0.5) / 22, l = 232 * Math.min(1, 0.55 + f * 2) * Math.pow(1 - f, 0.55) + 20; sprig(mix(-X, X - 90, f), 0, (i % 2 ? 1 : -1) * mix(0.95, 0.6, f), l, mix(28, 40, i / 22), [17, 27], 3.4, 0.25); } sprig(-X, 0, 0, 2 * X - 60, 39, [18, 28], 3.4, 0.25); });
  // give see-through texels the mean leaf colour of their cell, so mip levels do not grow dark fringes
  const id = g.getImageData(0, 0, S * 4, S * 2), d = id.data;
  for (let c = 0; c < 8; c++) {
    const x0 = (c % 4) * S, y0 = (c >> 2) * S; let r = 0, gg = 0, b = 0, n = 0;
    for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const k = (y * S * 4 + x) * 4; if (d[k + 3] > 200) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++; } }
    r /= n || 1; gg /= n || 1; b /= n || 1;
    for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const k = (y * S * 4 + x) * 4; if (d[k + 3] < 8) { d[k] = r; d[k + 1] = gg; d[k + 2] = b; } }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S * 4, S * 2, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = LITE ? 1 : 4; t.needsUpdate = true; return t;   // the boughs of the spruce are seen aslant
}

export { LOD, SIZE as TREE_SIZE, THICK, leafAtlas, treeGeo };
