import * as THREE from 'three';
import { FTS } from './textures.js';
import { FS, OUTWORK, fortWallPieces } from './works.mjs';
import { KON } from './konstantin.mjs';
import { REACH, trailTex } from './ways.js';
import { lmL } from '../landmarks/core.js';
import { LMWS } from '../landmarks/tiles.js';
import { GB, SegGrid } from '../core/geometry.js';
import { AREAS } from '../world/data.js';
import { AREA_HEX } from '../world/palette.js';
import { SMALL_WATER, waterMat } from '../world/water.js';
import { layEdge } from '../world/ground-jobs.js';
import { groundMaterial } from '../render/materials.js';
import { groundTex } from '../render/textures.js';
import { TURF_TONE } from '../render/turf.js';
import { terrainH } from '../world/terrain.js';
import { scene } from '../render/renderer.js';
import { due, pause } from '../core/pause.js';
import { hash, hb, pip, rnd, sh, triangulate } from '../core/util.js';

/* ---- the ground of the works: the triangles of the relief (relief.mjs), their walls, the water in the moats ----
   The city draws its ground as sheets without depth that end at the edge of the works (ground-cut.mjs); from there on the
   ground is a solid of its own, with depth, shadows and vertical walls. Every vertex the page draws is lifted by terrainH
   in its shader: over() turns a height above sea level into the height over that. */
const AT_EDGE = hb('#5d7042');
const over = (x, h, z) => h - FS.zero - terrainH(x, z);
const CREASE = Math.cos(34 * Math.PI / 180), LAND = { x0: -3412, z0: -1020, w: 1280, h: 1152 };   // LAND: what textures/fort_land.webp covers

/* The normals: each corner of a triangle takes the mean of the triangles round it that turn less than CREASE from its own,
   weighted by their angle there. So a slope lights smooth and the edge of a crest, of a berm, of a ditch stays an edge. */
function cornersOf(L) {
  const { nv, nt, X, Z, H, T } = L, N = new Float32Array(3 * nt), W = new Float32Array(3 * nt), off = new Int32Array(nv + 1);
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [T[3 * t], T[3 * t + 1], T[3 * t + 2]], ux = X[b] - X[a], uy = H[b] - H[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vy = H[c] - H[a], vz = Z[c] - Z[a];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const s = (y < 0 ? -1 : 1) / (Math.hypot(x, y, z) || 1); N[3 * t] = x * s; N[3 * t + 1] = y * s; N[3 * t + 2] = z * s;
    for (let e = 0; e < 3; e++) { const p = T[3 * t + e], q = T[3 * t + (e + 1) % 3], r = T[3 * t + (e + 2) % 3], ax = X[q] - X[p], ay = H[q] - H[p], az = Z[q] - Z[p], bx = X[r] - X[p], by = H[r] - H[p], bz = Z[r] - Z[p]; W[3 * t + e] = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz) || 1)))); off[p + 1]++; }
  }
  for (let v = 0; v < nv; v++) off[v + 1] += off[v];
  const put = off.slice(0, nv), at = new Int32Array(3 * nt); for (let k = 0; k < 3 * nt; k++) at[put[T[k]]++] = k;
  const of = [], nrm = [], idx = new Uint32Array(3 * nt);   // of: the vertex of the relief behind each corner drawn
  for (let v = 0; v < nv; v++) {
    const made = [];   // [nx, ny, nz, index]: the corners that come out alike are one
    for (let i = off[v]; i < off[v + 1]; i++) {
      const t = Math.floor(at[i] / 3) * 3; let x = 0, y = 0, z = 0;
      for (let j = off[v]; j < off[v + 1]; j++) { const s = Math.floor(at[j] / 3) * 3; if (N[t] * N[s] + N[t + 1] * N[s + 1] + N[t + 2] * N[s + 2] < CREASE) continue; x += N[s] * W[at[j]]; y += N[s + 1] * W[at[j]]; z += N[s + 2] * W[at[j]]; }
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      let m = made.find(q => q[0] * x + q[1] * y + q[2] * z > 0.9998); if (!m) { made.push(m = [x, y, z, of.length]); of.push(v); nrm.push(x, y, z); }
      idx[at[i]] = m[3];
    }
  }
  return { of, nrm, idx };
}

/* The colour: where the works begin, that of the land beside them (the areas as src/world/ground.js draws them), some
   metres in their own — grass as the orthophoto of the state land survey has it there (textures/fort_land.webp,
   tools/fort-land.py). aOwn: how much of the latter. */
function rimColours(L) {
  const col = new Map(), own = AREAS.map((a, n) => ({ ...a, n })).filter(a => a.cls !== 0 && AREA_HEX[a.cls] && a.bb[2] > L.x0 && a.bb[0] < L.x1 && a.bb[3] > L.z0 && a.bb[1] < L.z1), base = hb('#637048');
  for (let k = 0; k < L.rim.length; k += 2) {
    const a = L.rim[k], b = L.rim[k + 1], l = Math.hypot(L.X[b] - L.X[a], L.Z[b] - L.Z[a]) || 1, x = L.X[a] - (L.Z[b] - L.Z[a]) / l * -0.4 + (L.X[b] - L.X[a]) * 0.1, z = L.Z[a] - (L.X[b] - L.X[a]) / l * 0.4 + (L.Z[b] - L.Z[a]) * 0.1;
    let c = base; for (const o of own) if (x > o.bb[0] && x < o.bb[2] && z > o.bb[1] && z < o.bb[3] && pip(x, z, o.rings[0]) && !o.rings.some((r, q) => q && pip(x, z, r))) c = sh(hb(AREA_HEX[o.cls]), 0.94 + rnd(o.n, 3) * 0.12);
    col.set(a, c);
  }
  return col;
}
/* The grass: that colour under the photograph of the lawns of the city, and the trails (ways.js) trodden through it: bare
   earth a step wide, frayed by the grain of the grass, and a yard of short dry grass on both sides. The blades that stand
   on it (src/world/grass.js) ask fortLawn too: they take its colour, and none grows where it is worn. */
const PARS = `${TURF_TONE}uniform sampler2D uFort; uniform vec4 uFortA; uniform sampler2D uTrail;
// the grass at p, its colour c at the edge of the works, own: how much of that of the orthophoto; rub: how worn the ground is, how dry
vec3 fortLawn(vec3 c, vec2 p, float own, vec3 blade, out vec2 rub) {
  vec2 q = (p - uFortA.xy) * uFortA.zw; float tussock = texture2D(uDetail, p * 0.023).g * 13.4 - 1.0, trod = (1.0 - texture2D(uTrail, vec2(q.x, -q.y)).r) * ${REACH.toFixed(1)};
  rub = 1.0 - smoothstep(vec2(0.2, 0.4), vec2(0.6, 1.7), trod + tussock * vec2(0.2, 0.5) + vec2((blade.g - 1.0) * 0.12, 0.0));
  c = turfTone(mix(c, texture2D(uFort, q).rgb, own), 0.0) * mix(vec3(1.0), vec3(1.42, 1.2, 1.02), rub.y * 0.75);
  return mix(c, vec3(0.157, 0.128, 0.077), rub.x * 0.9);
}
`, LAWN = `
      vec2 rub; float wide = smoothstep(0.003, 0.009, max(length(gdx), length(gdy)));
      vec3 blade = mix(textureGrad(uDetail, vWxz * 0.6, gdx * 0.6, gdy * 0.6).rgb, texture2D(uDetail, vWxz * 0.1667).rgb, wide) * vec3(14.4, 13.4, 29.0);   // the photograph over its own mean, #4a4d34
      diffuseColor.rgb = fortLawn(diffuseColor.rgb, vWxz, vOwn, blade, rub); diffuseColor.rgb *= mix(vec3(1.0), blade, 0.75 - 0.4 * rub.x);`;
// verge: the strip of it that lies on the ground of the city round the works (fortVerge)
function lawnMaterial(verge = false) {
  const photo = groundTex('textures/ground_grass.webp', '#4a4d34'), own = {
    uniforms: { uFort: { value: groundTex('textures/fort_land.webp', '#5d7042') }, uFortA: { value: new THREE.Vector4(LAND.x0, LAND.z0, 1 / LAND.w, -1 / LAND.h) }, uTrail: { value: trailTex(LAND) } },
    ...(verge ? { attrs: '', vars: '', pars: 'const float vOwn = 0.0;\n' + PARS, vert: '', sheet: true } : { attrs: 'attribute float aOwn;\n', vars: 'varying float vOwn;\n', pars: PARS, vert: '\nvOwn = aOwn;' }) };
  const m = groundMaterial(photo, 1 / 6, 0, verge ? 'fort-verge' : 'fort-lawn', LAWN, own);
  m.userData.grows = { ...own, inOrder: verge, turf: true, uniforms: { ...own.uniforms, uDetail: { value: photo } }, pars: 'uniform sampler2D uDetail;\n' + own.pars, look: [0.2, 1, 0.7, 0], bb: [LAND.x0, LAND.z0, LAND.x0 + LAND.w, LAND.z0 + LAND.h],
    colour: '\nvec2 rub; c = fortLawn(c, vP.xz, vOwn, vec3(1.0), rub) * turfBlade(0.0); green = (1.0 - rub.x) * (1.0 - 0.5 * rub.y);' };
  return m;
}
/* The triangles in the order they are drawn: halved by place until RUN are left, so that each run of them, which is drawn
   or left out as one (src/render/batch.js), lies together */
function byPlace(L, RUN = 256) {
  const mid = [L.X, L.Z].map(A => Float32Array.from({ length: L.nt }, (_, t) => A[L.T[3 * t]] + A[L.T[3 * t + 1]] + A[L.T[3 * t + 2]] + 2e4)), ids = Float64Array.from({ length: L.nt }, (_, t) => t), N = 2 ** 20;
  const split = (a, b) => {
    if (b - a <= RUN) return; const S = ids.subarray(a, b), [w, h] = mid.map(A => { let lo = Infinity, hi = -Infinity; for (const t of S) { if (A[t] < lo) lo = A[t]; if (A[t] > hi) hi = A[t]; } return hi - lo; }), A = mid[w > h ? 0 : 1];
    for (let i = 0; i < S.length; i++) S[i] += Math.round(A[S[i]] * 16) * N; S.sort(); for (let i = 0; i < S.length; i++) S[i] %= N;
    const m = a + Math.ceil((b - a) / RUN / 2) * RUN; split(a, m); split(m, b);
  };
  split(0, L.nt); return ids;
}
async function fortField() {
  const L = FS.land, { of, nrm, idx } = cornersOf(L), n = of.length; if (due()) await pause();
  const near = new SegGrid(12); for (let k = 0; k < L.rim.length; k += 2) { const a = L.rim[k], b = L.rim[k + 1]; near.add(L.X[a], L.Z[a], L.X[b], L.Z[b], a, b); }
  const edge = rimColours(L), grass = AT_EDGE, RC = new Map(); if (due()) await pause();
  // a hem of HEM metres over the sheets of the city, level with the edge: no light comes through the joint
  const HEM = 0.08, { out, pieces } = edgeOut(L), first = new Map(), hem = new Map(); for (let i = 0; i < n; i++) if (out.has(of[i]) && !first.has(of[i])) first.set(of[i], i);
  for (const v of out.keys()) hem.set(v, n + hem.size); const N = n + hem.size;
  const pos = new Float32Array(3 * N), col = new Uint8Array(3 * N), own = new Uint8Array(N);
  for (let i = 0; i < n; i++) {
    if ((i & 1023) === 0 && due()) await pause();
    const v = of[i], x = L.X[v], z = L.Z[v]; pos[3 * i] = x; pos[3 * i + 1] = over(x, L.H[v], z); pos[3 * i + 2] = z;
    let r = RC.get(v); if (!r) {   // the colour of the nearest rim and how far it is
      let d0 = 9, c = grass; near.near(x, z, 9, (id, d) => { if (d < d0) { d0 = d; c = edge.get(near.s[id * 6 + 4]) || grass; } });
      const w = Math.min(1, d0 / 7); RC.set(v, r = [c, Math.round(255 * w * w * (3 - 2 * w))]); }
    col.set(r[0], 3 * i); own[i] = r[1];
  }
  const nb = new Int8Array(3 * N); nb.set(Int8Array.from(nrm, q => Math.round(q * 127)));
  for (const [v, i] of hem) { const f = first.get(v), [mx, mz] = out.get(v), x = L.X[v] + mx * HEM, z = L.Z[v] + mz * HEM; pos.set([x, over(L.X[v], L.H[v], L.Z[v]) + 0.004, z], 3 * i); for (const [A, s] of [[nb, 3], [col, 3], [own, 1]]) A.copyWithin(s * i, s * f, s * f + s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nb, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setAttribute('aOwn', new THREE.BufferAttribute(own, 1, true));
  // the triangles of the relief run the other way round for the renderer, whose z points at the viewer
  const all = new Uint32Array(idx.length + 6 * pieces.length), order = byPlace(L);
  for (let i = 0; i < L.nt; i++) { const t = 3 * order[i]; all[3 * i] = idx[t]; all[3 * i + 1] = idx[t + 2]; all[3 * i + 2] = idx[t + 1]; } if (due()) await pause();
  pieces.forEach(([a, b], k) => all.set([first.get(a), first.get(b), hem.get(b), first.get(a), hem.get(b), hem.get(a)], idx.length + 6 * k));
  g.setIndex(new THREE.BufferAttribute(all, 1));
  const mat = lawnMaterial(); mat.side = THREE.DoubleSide; mat.shadowSide = THREE.BackSide;
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
  if (due()) await pause(); fortVerge(L, edge, pieces);
}
/* The grass of the works ended on that of the city along their edge, a line of straight steps between two greens. So it
   runs on over the sheets of the city in a soft rim (src/world/soft-edge.mjs) where the works are level with them
   (pieces), in the colour of the edge beside it, under the streets and the ways */
function fortVerge(L, edge, pieces) {
  const WIDE = 8, P = v => [L.X[v], L.Z[v]], key = v => Math.round(L.X[v] * 100) + ',' + Math.round(L.Z[v] * 100), next = new Map(), rings = [];
  for (let k = 0; k < L.rim.length; k += 2) next.set(key(L.rim[k]), [L.rim[k], L.rim[k + 1]]);
  while (next.size) { const start = next.keys().next().value, R = []; let k = start; for (let s; (s = next.get(k)); k = key(s[1])) { next.delete(k); R.push(P(s[0])); } if (k === start && R.length > 2) rings.push(R); }
  const flat = new Set(pieces.map(([a, b]) => a + ',' + b)), near = new SegGrid(12); for (let k = 0; k < L.rim.length; k += 2) { const a = L.rim[k], b = L.rim[k + 1]; near.add(...P(a), ...P(b), a, flat.has(a + ',' + b) ? 1 : 0); }
  const at = (x, z) => { let d0 = 1e9, i = -1; near.near(x, z, WIDE + 4, (id, d) => { if (d < d0) { d0 = d; i = id; } }); return i; }, b = new GB(false);
  layEdge(b, { rings }, WIDE, 0.25, (x, z) => edge.get(near.s[at(x, z) * 6 + 4]) || AT_EDGE, (x, z) => { const i = at(x, z); return i >= 0 && near.s[i * 6 + 5] === 1; });
  const m = b.mesh(lawnMaterial(true)); if (m) { m.renderOrder = -39.4; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}

/* The edge of the works where they run out level with the ground of the city: for each of its vertices the way out, mitred
   (1 m from both sides of the edge), and the pieces [vertex, vertex] between them */
function edgeOut(L) {
  const R = L.rim, next = new Map(), prev = new Map(), out = new Map(), pieces = [], flat = v => Math.abs(over(L.X[v], L.H[v], L.Z[v])) < 0.3, side = (a, b) => { const dx = L.X[b] - L.X[a], dz = L.Z[b] - L.Z[a], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; };
  for (let k = 0; k < R.length; k += 2) { next.set(R[k], R[k + 1]); prev.set(R[k + 1], R[k]); }
  const at = v => { if (out.has(v)) return; const p = prev.get(v), q = next.get(v), a = p === undefined ? side(v, q) : side(p, v), b = q === undefined ? a : side(v, q), mx = a[0] + b[0], mz = a[1] + b[1], k = 2 / Math.max(mx * mx + mz * mz, 1.2); out.set(v, [mx * k, mz * k]); };
  for (let k = 0; k < R.length; k += 2) if (flat(R[k]) && flat(R[k + 1])) { at(R[k]); at(R[k + 1]); pieces.push([R[k], R[k + 1]]); }
  return { out, pieces };
}
/* The depth of the ground beside the works lies 0.2 m and more under it (src/world/ground.js): from the side one looked in
   under the edge, at the far slope of a moat through the ground before it, and the shading of contacts drew the step as a
   dark seam. A strip along the edge, level with it for STEP metres and then down to under that depth, closes both; it is
   written after the ground and the streets are drawn. */
function fortEdge() {
  const L = FS.land, { out, pieces } = edgeOut(L), pos = [], idx = [], id = new Map(), STEP = 0.9, W = 4.5, LOW = -0.7;
  for (const [v, [mx, mz]] of out) {
    const x = L.X[v], z = L.Z[v], y = over(x, L.H[v], z); let s = W; while (s > 0.05 && L.find(x + mx * s, z + mz * s) >= 0) s /= 2;
    const t = STEP * s / W; id.set(v, pos.length / 3); pos.push(x, y, z, x + mx * t, y * 0.5 - 0.005, z + mz * t, x + mx * s, LOW, z + mz * s);
  }
  for (const [a, b] of pieces) { const i = id.get(a), j = id.get(b); for (const e of [0, 1]) idx.push(i + e, j + e, j + e + 1, i + e, j + e + 1, i + e + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); m.renderOrder = -30; m.frustumCulled = false; scene.add(m);
}

/* The retaining walls: fieldstone from the foot to the top, whose edge the turf of the rampart overhangs; dressed stones
   up the corners. The walls of the Konstantin cut and its wings are render over rubble with brick above. */
const STONE = [255, 255, 255], TURF = hb('#575a39'), QUOIN = [214, 206, 190];
function wallFace(B, w, S, y0a, y0b, y1a, y1b, d, col) {   // a strip of a piece of wall between two heights over the page's zero, d before its line
  const P = (x, z, h) => [x + w.nx * d, h - terrainH(x + w.nx * d, z + w.nz * d), z + w.nz * d], u0 = w.s / S, u1 = (w.s + w.len) / S;
  B.q(P(w.ax, w.az, y0a), P(w.bx, w.bz, y0b), P(w.bx, w.bz, y1b), P(w.ax, w.az, y1a), [w.nx, 0, w.nz], [u0, y0a / S, u1, y0b / S, u1, y1b / S, u0, y1a / S], col);
}
function wallTop(B, w, ya, yb, d0, d1, col) {   // a level strip on a piece of wall, from d0 to d1 before its line
  const P = (x, z, h, d) => [x + w.nx * d, h - terrainH(x + w.nx * d, z + w.nz * d), z + w.nz * d];
  B.q(P(w.ax, w.az, ya, d0), P(w.bx, w.bz, yb, d0), P(w.bx, w.bz, yb, d1), P(w.ax, w.az, ya, d1), [0, 1, 0], [w.s, 0, w.s + w.len, 0, w.s + w.len, 0.2, w.s, 0.2], col);
}
/* What a wall is of, by the gate it stands beside: the wings of the Nicholas gate are rendered, those of the Michael gate of
   pale squared blocks, beside the Alexander gate of grey ones, and so is the escarp south of it. → [builder, metres per
   tile, tint, the tint of the coping] */
function wallKind(w, K) {
  const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, on = L => L.some((a, i) => { const b = L[i + 1]; if (!b) return false; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), t = ((mx - a[0]) * dx + (mz - a[1]) * dz) / l; return t > -0.5 && t < l + 0.5 && Math.abs((mx - a[0]) * dz - (mz - a[1]) * dx) / l < 0.8; });
  if (on(OUTWORK.face)) return []; if (on(OUTWORK.wing) || on(OUTWORK.back)) return [K.brk, LMWS[3], [500, 392, 340], [176, 180, 184], K.ash];   // the outwork beyond the bridge has a model of its own
  for (const g of FS.gates) { const [u, v] = lmL(g.f, (w.ax + w.bx) / 2, (w.az + w.bz) / 2), s = Math.abs(v), town = u > g.a2 - 1;
    if (g.kind === 'nik' && u > 12 && u < 24 && s > 9 && s < 40) return [K.pla, FTS[6], [214, 208, 198], [196, 192, 184]];
    if (g.wings && town && u < 20 && s < 14) return g.kind === 'mih' ? [K.ash, 2.6, [370, 338, 288], [330, 306, 268]] : [K.ash, 2.6, [220, 214, 204], [200, 195, 186]];
    if (g.kind === 'ale' && u < -4 && u > -40 && v < 9 && v > -110) return [K.ash, 3.4, [200, 196, 188], [186, 182, 174]]; }
  return null;
}
function ashlarWall(w, [B, S, col, cope, C2 = B]) {   // squared blocks or render, its foot damp, under a coping that stands out a little
  const f = 0.9, h = 0.3, put = c => { const C = B.c, k = C.length - 12; for (let j = 0; j < 2; j++) for (let e = 0; e < 3; e++) C[k + 3 * j + e] *= c[e]; }, ha = Math.max(w.la + 0.1, w.ha - h), hb2 = Math.max(w.lb + 0.1, w.hb - h);
  wallFace(B, w, S, w.la - 0.3, w.lb - 0.3, Math.min(ha, w.la + f), Math.min(hb2, w.lb + f), 0, col); put(MOSS); if (Math.max(ha - w.la, hb2 - w.lb) > f) wallFace(B, w, S, Math.min(ha, w.la + f), Math.min(hb2, w.lb + f), ha, hb2, 0, col);
  wallFace(C2, w, S, ha, hb2, w.ha + 0.04, w.hb + 0.04, 0.07, cope); wallTop(C2, w, w.ha + 0.04, w.hb + 0.04, 0.07, -0.35, cope);
}
/* A piece of the fieldstone: the foot damp and mossy, dark under the lip of the turf where the rain runs down, now paler and
   now darker along the wall. */
const MOSS = [0.70, 0.73, 0.62], RAIN = [0.80, 0.79, 0.74];
function fieldstone(B, w, S) {
  const age = s => 0.95 + 0.09 * (Math.sin(s * 0.11 + w.la * 3) * 0.5 + Math.sin(s * 0.043 + 1.7) * 0.5), a = age(w.s), b = age(w.s + w.len), tall = Math.min(w.ha - w.la, w.hb - w.lb), f = Math.min(1.1, tall * 0.35), r = Math.min(0.8, tall * 0.3), put = (c0, c1) => { const c = B.c, k = c.length - 12; for (let j = 0; j < 4; j++) { const q = j < 2 ? c0 : c1, m = j === 0 || j === 3 ? a : b; for (let e = 0; e < 3; e++) c[k + 3 * j + e] = q[e] * m; } }, ONE = [1, 1, 1];
  wallFace(B, w, S, w.la - 0.3, w.lb - 0.3, w.la + f, w.lb + f, 0, STONE); put(MOSS, ONE);
  wallFace(B, w, S, w.la + f, w.lb + f, w.ha - r, w.hb - r, 0, STONE); put(ONE, ONE);
  wallFace(B, w, S, w.ha - r, w.hb - r, w.ha, w.hb, 0, STONE); put(ONE, RAIN);
}
function fortWalls(K) {
  const S = FTS[0], ends = new Map(), key = (x, z) => Math.round(x * 16) + ',' + Math.round(z * 16), W = fortWallPieces();
  for (const w of W) {
    if (w.portal && Math.hypot((w.ax + w.bx) / 2 - w.portal.f[0], (w.az + w.bz) / 2 - w.portal.f[1]) < Math.hypot(w.portal.a2, w.portal.W)) { const f = w.portal.f, v = Math.abs(((w.az + w.bz) / 2 - f[1]) * f[2] - ((w.ax + w.bx) / 2 - f[0]) * f[3]); if (v < w.portal.W) continue; }   // the façade of the gate stands before it
    if (w.kon !== null) {
      wallFace(K.pla, w, FTS[6], w.la - 0.3, w.lb - 0.3, w.ha - 0.6, w.hb - 0.6, 0, [206, 203, 197]); wallFace(K.brk, w, LMWS[3], w.ha - 0.6, w.hb - 0.6, w.ha, w.hb, 0.02, [222, 188, 176]);
      wallTop(K.brk, w, w.ha, w.hb, 0.06, -0.5, [204, 172, 162]); continue;
    }
    const other = wallKind(w, K); if (other) { if (other.length) ashlarWall(w, other); continue; }
    fieldstone(K.rub, w, S);
    if (Math.max(w.ha - w.la, w.hb - w.lb) < 0.5) continue;
    // the lip of the turf over the edge
    wallFace(K.lip, w, 1, w.ha - 0.16, w.hb - 0.16, w.ha + 0.02, w.hb + 0.02, 0.12, TURF); wallTop(K.lip, w, w.ha + 0.02, w.hb + 0.02, 0.12, -0.25, TURF);
    for (const [x, z, e] of [[w.ax, w.az, 0], [w.bx, w.bz, 1]]) { const k = key(x, z); if (!ends.has(k)) ends.set(k, []); ends.get(k).push([w, e]); }
  }
  /* the corners: where two walls meet at more than 40° and stand out (a salient or a shoulder, not an inner corner),
     dressed stones up the edge, long on one side and short on the other in turn */
  for (const list of ends.values()) {
    if (list.length !== 2) continue; const [p, q] = list[0][1] === 1 ? list : [list[1], list[0]]; if (p[1] !== 1 || q[1] !== 0) continue;
    const a = p[0], b = q[0], dot = a.nx * b.nx + a.nz * b.nz, turn = a.nx * b.nz - a.nz * b.nx; if (dot > 0.77 || turn < 0.2) continue;
    const x = b.ax, z = b.az, y0 = Math.min(a.lb, b.la) - 0.2, y1 = Math.min(a.hb, b.ha) - 0.18, n = Math.round((y1 - y0) / 0.38), ta = [(a.ax - a.bx) / a.len, (a.az - a.bz) / a.len], tb = [(b.bx - b.ax) / b.len, (b.bz - b.az) / b.len];
    for (let k = 0; k < n; k++) { const h0 = y0 + (y1 - y0) * k / n + 0.012, h1 = y0 + (y1 - y0) * (k + 1) / n - 0.012, la = k % 2 ? 0.85 : 0.5, lb = k % 2 ? 0.5 : 0.85, c = sh(QUOIN, 0.9 + 0.16 * hash(k * 31 + Math.round(x * 7)));
      const P = (t, l, w, h, d) => { const X = x + t[0] * l + w.nx * d, Z = z + t[1] * l + w.nz * d; return [X, h - terrainH(X, Z), Z]; };
      for (const [t, l, w] of [[ta, Math.min(la, a.len), a], [tb, Math.min(lb, b.len), b]]) K.gra.q(P(t, 0, w, h0, 0.03), P(t, l, w, h0, 0.03), P(t, l, w, h1, 0.03), P(t, 0, w, h1, 0.03), [w.nx, 0, w.nz], [0, h0 / 2, l / 2, h0 / 2, l / 2, h1 / 2, 0, h1 / 2], c); }
  }
  // the cut of the Konstantin gate: where the works end high over the street
  const L = FS.land; for (let k = 0; k < L.rim.length; k += 2) {
    const a = L.rim[k], b = L.rim[k + 1], [ax, az, bx, bz] = [L.X[a], L.Z[a], L.X[b], L.Z[b]], ha = L.H[a] - FS.zero, hb2 = L.H[b] - FS.zero, ga = terrainH(ax, az), gb = terrainH(bx, bz);
    if (Math.max(ha - ga, hb2 - gb) < 0.3 || Math.hypot(ax - KON.f[0], az - KON.f[1]) > 25) continue;
    const len = Math.hypot(bx - ax, bz - az), w = { ax, az, bx, bz, nx: (bz - az) / len, nz: -(bx - ax) / len, len, s: (ax - KON.f[0]) * KON.f[2] + (az - KON.f[1]) * KON.f[3] };
    const br = h => h - 1.6 - 0.5 * hash(Math.round(h * 40));
    wallFace(K.pla, w, FTS[6], ga - 0.4, gb - 0.4, Math.max(ga, br(ha)), Math.max(gb, br(hb2)), 0, [206, 203, 197]); wallFace(K.brk, w, LMWS[3], Math.max(ga, br(ha)), Math.max(gb, br(hb2)), ha + 0.1, hb2 + 0.1, 0, [222, 188, 176]);
    wallTop(K.brk, w, ha + 0.1, hb2 + 0.1, 0, -0.6, [204, 172, 162]);
  }
}

/* The water in the moats, each piece at its own level (FS.land.water: the lidar's, not the ponds of OpenStreetMap) */
function fortDitches() {
  const pos = [], uv = [], nrm = [], idx = [];
  for (const [lvl, ...ring] of window.FORT_LAND.water) {
    const h = lvl / 100 - FS.zero, { flat, tris } = triangulate([ring.map(q => q / 10)]), v = pos.length / 3;
    for (let i = 0; i < flat.length; i += 2) { pos.push(flat[i], h - terrainH(flat[i], flat[i + 1]), flat[i + 1]); uv.push(flat[i] / 24, flat[i + 1] / 24); nrm.push(0, 1, 0); }
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], s = (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]) - (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]); if (s >= 0) idx.push(v + a, v + b, v + c); else idx.push(v + a, v + c, v + b); }
  }
  if (!idx.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, waterMat(SMALL_WATER, true)); m.frustumCulled = false; m.userData.noProbe = true; scene.add(m);   // the water of the ponds of the city, dark with weed
}

export { fortDitches, fortEdge, fortField, fortWalls, over as fortOver };
