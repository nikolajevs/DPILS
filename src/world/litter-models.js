import * as THREE from 'three';
import { GRASS_U, std } from '../render/materials.js';
import { macroTex } from '../render/textures.js';
import { U } from '../render/renderer.js';

/* ---------- what lies on the ground: the shapes and how they are drawn ----------
   Five shapes, each a mesh of some tens of triangles drawn thousands of times (src/world/litter.js says where): a fallen
   leaf (a lime, a birch, a maple: one mesh, three outlines), a twig, a pebble, a weed of the cracks (blades of grass, broad
   leaves, or both), a cone. No two look alike: the vertex shader gives each its own curl, dents, turn and colour, by its seed.
     iA  the place, from the origin of the set (metres), and the size; of a falling leaf the height it falls from
     iB  the turn, the seed (0 … 1, and whole centimetres over the drawn ground: put, litter.js), the curl of a leaf (−1 a dome … 1 a cup), the sort
     aT  how light the place is (dark at the root of a weed), the part: 0 leaf, 1 its stalk, 2 twig, 3 stone, 4 blade, 5 broad leaf, 6 cone, 7 dust
     aAlt  the outline of the birch (x, z) and of the maple (z, w); position has that of the lime
   All of it goes through one program, and its shadow through a second: the same mesh laid flat on the ground along the light
   of the sun, which darkens what is painted there. The maps of the sun have texels of centimetres, a leaf would be lost in them;
   they are asked once for each thing, whether the sun reaches it at all. The second one also lays the sand that the rain leaves
   along the kerbs and the walls: it only tints what is painted there, so the light on it is that of the ground. */
const PART = { leaf: 0, stalk: 1, twig: 2, stone: 3, blade: 4, broad: 5, cone: 6, dust: 7 };
const LAWN_ONLY = 5, FALLING = 10;   // the sort of a broad leaf that grows only in a lawn; added to the sort of a leaf in the air

class Shape {
  constructor() { this.P = []; this.N = []; this.T = []; this.A = []; this.I = []; }
  v(x, y, z, nx, ny, nz, light, part, alt = [0, 0, 0, 0]) {
    const l = Math.hypot(nx, ny, nz) || 1; this.P.push(x, y, z); this.N.push(nx / l, ny / l, nz / l); this.T.push(light, part); this.A.push(...alt); return this.P.length / 3 - 1;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  // a rod of three sides along [x, y, z, radius] …
  rod(line, part) {
    let last = null;
    line.forEach(([x, y, z, r], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sx = dz / l, sz = -dx / l, ring = [];
      for (let k = 0; k < 3; k++) { const u = k / 3 * Math.PI * 2 + 0.5, c = Math.cos(u), s = Math.sin(u); ring.push(this.v(x + sx * c * r, y + s * r, z + sz * c * r, sx * c, s, sz * c, 0.75 + 0.25 * s, part)); }
      if (last) for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; this.tri(last[k], ring[n], ring[k]); this.tri(last[k], last[n], ring[n]); }
      last = ring;
    });
  }
  geo() {
    const g = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('aT', f(this.T, 2)); g.setAttribute('aAlt', f(this.A, 4)); g.setIndex(this.I); return g;
  }
}
const dice = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// the outlines, from the tip (along z) round to the stalk, eight steps of 22.5° a side: how far from the middle
const LIME = [0.58, 0.43, 0.42, 0.44, 0.45, 0.45, 0.46, 0.45, 0.33], BIRCH = [0.6, 0.38, 0.32, 0.31, 0.34, 0.38, 0.4, 0.36, 0.33], MAPLE = [0.6, 0.27, 0.44, 0.53, 0.25, 0.46, 0.25, 0.26, 0.15];
function leaf() {
  const g = new Shape(), rim = [], mid = g.v(0, 0, 0, 0, 1, 0, 1, PART.leaf);
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, h = k > 8 ? 16 - k : k, at = R => [Math.sin(a) * R[h] * (h === 0 || h === 8 ? 0 : 1), Math.cos(a) * R[h]], l = at(LIME), b = at(BIRCH), m = at(MAPLE);
    rim.push(g.v(l[0], 0, l[1], 0, 1, 0, 1, PART.leaf, [...b, ...m]));
  }
  for (let k = 0; k < 16; k++) g.tri(mid, rim[k], rim[(k + 1) % 16]);
  const s = [[-1, 0], [1, 0], [0.7, 0.42], [-0.7, 0.42]].map(([x, z]) => g.v(x * 0.014, 0, -LIME[8] - z, 0, 1, 0, 0.8, PART.stalk, [x * 0.012, -BIRCH[8] - z * 0.8, x * 0.012, -MAPLE[8] - z * 1.5]));
  g.tri(s[0], s[1], s[2]); g.tri(s[0], s[2], s[3]);
  return g.geo();
}
function twig() {
  const g = new Shape(), r = dice(31), at = [];
  for (let k = 0; k <= 4; k++) at.push([(r() - 0.5) * 0.07, 0.014 + 0.025 * r() * (k & 1), k / 4 - 0.5, 0.014 - 0.0024 * k]);
  g.rod(at, PART.twig);
  for (const [k, side, len] of [[1, 1, 0.3], [2, -1, 0.24], [3, 1, 0.13]]) { const [x, y, z] = at[k]; g.rod([[x, y, z, 0.007], [x + side * len * 0.35, y + 0.02, z + len * 0.5, 0.005], [x + side * len * 0.55, y + 0.035, z + len, 0.003]], PART.twig); }
  return g.geo();
}
// a ball of 32 triangles; the shader dents it
function stone() {
  const g = new Shape(), at = new Map(), O = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const put = p => { const l = Math.hypot(...p), q = p.map(v => v / l), k = q.map(v => v.toFixed(3)).join(); if (!at.has(k)) at.set(k, g.v(...q, ...q, 0.62 + 0.38 * Math.max(-0.6, q[1]), PART.stone)); return at.get(k); };
  for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) {
    let [a, b, c] = [O[x], O[y], O[z]]; if ((x + y + z) & 1) [b, c] = [c, b];   // seen from outside, anticlockwise
    const m = (p, q) => p.map((v, i) => v + q[i]), ab = m(a, b), bc = m(b, c), ca = m(c, a);
    for (const t of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) g.tri(...t.map(put));
  }
  return g.geo();
}
function weed() {
  const g = new Shape(), r = dice(77);
  for (let k = 0; k < 11; k++) {   // blades, 1 high at the most
    const a = k * 2.4 + r(), c = Math.cos(a), s = Math.sin(a), H = 0.5 + 0.5 * r(), lean = 0.2 + 0.55 * r(), w = 0.02 + 0.014 * r(), o = 0.03 + 0.05 * r(), t0 = [];
    for (const [t, q] of [[0, -1], [0, 1], [0.5, -0.8], [0.5, 0.8], [1, 0]]) { const e = o + lean * t * t; t0.push(g.v(c * e - s * w * q, H * (t - 0.25 * lean * t * t), s * e + c * w * q, c * 0.35, 1, s * 0.35, 0.36 + 0.7 * t, PART.blade)); }
    g.tri(t0[0], t0[1], t0[3]); g.tri(t0[0], t0[3], t0[2]); g.tri(t0[2], t0[3], t0[4]);
  }
  for (let k = 0; k < 8; k++) {   // broad leaves in a rosette, 1 across
    const a = k * 2.4 + 0.4 * r(), c = Math.cos(a), s = Math.sin(a), l = 0.34 + 0.2 * r(), up = 0.16 + 0.24 * r(), row = [];
    for (const [t, w] of [[0.06, 0.012], [0.38, 0.05], [0.7, 0.085], [1, 0]]) {
      const y = up * (t * 1.5 - t * t * 0.95) + 0.01, n = [-c * (0.5 - t), 1, -s * (0.5 - t)];
      row.push(w ? [-1, 0, 1].map(q => g.v(c * l * t - s * w * q, y + (q ? 0.02 * t : 0), s * l * t + c * w * q, n[0] + s * q * 0.35, 1, n[2] - c * q * 0.35, 0.5 + 0.5 * t, PART.broad)) : [g.v(c * l, y, s * l, ...n, 1, PART.broad)]);
    }
    for (let i = 0; i < 2; i++) for (let q = 0; q < 2; q++) { const A = row[i], B = row[i + 1]; g.tri(A[q], A[q + 1], B[q + 1]); g.tri(A[q], B[q + 1], B[q]); }
    g.tri(row[2][0], row[2][1], row[3][0]); g.tri(row[2][1], row[2][2], row[3][0]);
  }
  return g.geo();
}
function cone() {   // lying on its side; its scales stand out of it by turns
  const g = new Shape(), R = [0.1, 0.32, 0.42, 0.4, 0.27, 0.05], N = 7, rows = [];
  R.forEach((r, i) => { const row = []; for (let k = 0; k < N; k++) { const u = (k + (i & 1) * 0.5) / N * Math.PI * 2, e = r * ((i + k) & 1 ? 1.1 : 0.88), c = Math.cos(u), s = Math.sin(u); row.push(g.v(c * e, s * e + 0.4, i / 5 - 0.5, c, s, (i - 2) * 0.12, (i + k) & 1 ? 1.25 : 0.55, PART.cone)); } rows.push(row); });
  for (let i = 0; i < 5; i++) for (let k = 0; k < N; k++) { const n = (k + 1) % N, A = rows[i], B = rows[i + 1]; g.tri(A[k], A[n], B[k]); g.tri(A[n], B[n], B[k]); }
  return g.geo();
}

function dust() {   // a patch of sand, 1 long (x, along the kerb) and half as wide, its foot at z = 0
  const g = new Shape(), q = [[-0.5, 0], [0.5, 0], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => g.v(x, 0, z, 0, 1, 0, 1, PART.dust)); g.tri(q[0], q[2], q[1]); g.tri(q[0], q[3], q[2]); return g.geo();
}

/* ---------- where a vertex goes ----------
   at: the thing on its ground, p: the vertex from there, nn: its normal, all from the eye, in metres; far: how far the thing is.
   In a lawn (the map of src/world/grass.js) a leaf lies on the blades, and what belongs on stone is not there.
   What is under a pixel and a half shrinks to nothing: it would only flicker. So does what is beyond the ground laid out so far
   (uLitFar, by the part), and from a fast car what is smaller than the way it goes across the view while a shutter would be
   open (uLitRun): a row of leaves along a kerb is a smear to the eye, and here it would be other leaves in every frame.
     uLit  the eye from the origin of the set; uLitPx  how much a pixel takes, a metre from the eye */
const LIT_U = { uLit: { value: new THREE.Vector3() }, uLitPx: { value: 0.0013 }, uLitFar: { value: new Array(8).fill(0) }, uLitRun: { value: new THREE.Vector2() } };
const PLACE = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 aAlt; attribute vec2 aT;
uniform vec3 uLit; uniform float uLitPx; uniform float uLitFar[8]; uniform vec2 uLitRun; uniform float uTime; uniform sampler2D tGrassC; uniform sampler2D tGrassP; uniform vec4 uGrassM;
float lh(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
void litter(out vec3 at, out vec3 p, out vec3 nn, out float far, out float lawn, out float seed, out float sort) {
  at = iA.xyz - uLit; p = position; nn = normal; lawn = 0.0; float up = floor(iB.y); seed = iB.y - up; sort = iB.w;
  float size = iA.w, yaw = iB.x, curl = iB.z, part = floor(aT.y + 0.5), tilt = 0.0; vec2 way = vec2(1.0, 0.0); bool air = sort > ${(FALLING - 0.5).toFixed(1)};
  if (air) {   // out of the crown over there one leaf after another, each from its own place, swinging from side to side; it lies a while and is gone
    sort -= ${FALLING.toFixed(1)}; float v = 0.7 + 0.5 * seed, T = size / v + 6.0 + 20.0 * lh(seed * 7.3), c = uTime / T + iB.x, n = floor(c), t = (c - n) * T, a = lh(n * 0.37 + seed * 91.0), b = 6.2832 * lh(n * 0.71 + seed * 37.0);
    float top = size * (0.45 + 0.5 * lh(n * 0.53 + seed)), s = min(t, top / v), w = (1.9 + 1.4 * seed) * s + 6.2832 * a; way = vec2(cos(3.0 * b), sin(3.0 * b));
    at += vec3(cos(b), 0.0, sin(b)) * curl * sqrt(a) + vec3(way.x, 0.0, way.y) * sin(w) * 0.3 + vec3(0.2, 0.0, 0.11) * s; at.y += top - v * s + abs(cos(w)) * 0.05;
    tilt = t < top / v ? 0.9 * cos(w) : 0.0; yaw = b + 1.3 * s; curl = 0.35; size = (sort < 0.5 ? 0.075 : sort < 1.5 ? 0.05 : 0.11) * smoothstep(0.0, 0.7, t) * (1.0 - smoothstep(top / v + 4.0, top / v + 5.0, t));
  }
  vec2 uv = 0.5 + (at.xz + uGrassM.xy) * vec2(uGrassM.z, -uGrassM.z);
  if (!air && uGrassM.z > 0.0 && max(abs(uv.x - 0.5), abs(uv.y - 0.5)) < 0.495) {
    if (up > 0.5) at.y = textureLod(tGrassP, uv, 0.0).x + uGrassM.w + up * 0.01;   // on the strip of concrete round a house
    else lawn = textureLod(tGrassC, uv, 0.0).a * 0.6;
    if (lawn > 0.015) {
      at.y = textureLod(tGrassP, uv, 0.0).x + uGrassM.w;
      if (part < 2.5) at.y += 0.55 * lawn; else if (part < 3.5 || part > 6.5) size = 0.0; else if (part < 5.5) { size = sort > ${(LAWN_ONLY - 0.5).toFixed(1)} ? max(size, 1.5 * lawn) : 0.0; at.y += 0.25 * lawn; }
    } else lawn = 0.0;
  }
  if (sort > ${(LAWN_ONLY - 0.5).toFixed(1)} && lawn == 0.0) size = 0.0;
  far = length(at); { float wide = size * (part == 2.0 ? 0.045 : part > 3.5 && part < 5.5 ? 0.5 : 1.0), r = max(min(uLitFar[int(part)], wide / (1.5 * uLitPx)), 1e-3); size *= 1.0 - smoothstep(0.65 * r, r, far);
    if (part < 3.5 || part == 6.0) size *= wide / (wide + length(cross(vec3(uLitRun.x, 0.0, uLitRun.y), at)) / max(far, 0.1) + 1e-6); }
  if (size < 1e-4) { p = vec3(0.0); at = vec3(0.0, -50.0, 0.0); return; }
  if (part < 1.5) {
    vec2 q = sort < 0.5 ? position.xz : sort < 1.5 ? aAlt.xy : aAlt.zw; float side = abs(q.x) < 0.02 ? 0.0 : sign(q.x);
    p = vec3(q.x * (1.0 - 0.18 * abs(curl)), curl * (0.9 * dot(q, q) + 0.35 * abs(q.x)) + max(-curl, 0.0) * 0.45 + 0.03, q.y); nn = normalize(vec3(-curl * (1.8 * q.x + 0.35 * side), 1.0, -curl * 1.8 * q.y));
    vec2 lean = (vec2(lh(seed * 3.3), lh(seed * 5.7)) - 0.5) * 0.36; p.y += dot(lean, q) + 0.45 * (abs(lean.x) + abs(lean.y)); nn = normalize(nn - vec3(lean.x, 0.0, lean.y));
  } else if (part == 3.0) {
    vec3 k = vec3(1.0, 0.5 + 0.35 * lh(seed * 5.1), 0.7 + 0.3 * lh(seed * 9.7));
    p = position * k * (0.5 + 0.13 * sin(dot(position, vec3(3.1, 2.3, 1.7)) + seed * 40.0) + 0.06 * sin(dot(position, vec3(-5.1, 4.3, 6.7)) + seed * 90.0)); p.y += 0.34 * k.y; nn = normalize(position / k);
  } else if (part == 4.0 || part == 5.0) {
    if (part == 5.0 ? sort < 0.5 : abs(sort - 1.0) < 0.5 || sort > 2.5) p = vec3(0.0);
    p.xz += vec2(0.8, 0.45) * p.y * p.y * (0.05 + 0.07 * sin(uTime * 1.9 + iA.x * 1.3 + iA.z + seed * 6.0));
  } else if (part == 6.0) { p.z *= 1.0 + 1.3 * sort; nn = normalize(nn * vec3(1.0, 1.0, 0.5)); }
  float cs = cos(yaw), sn = sin(yaw); p.xz = vec2(cs * p.x - sn * p.z, sn * p.x + cs * p.z); nn.xz = vec2(cs * nn.x - sn * nn.z, sn * nn.x + cs * nn.z);
  if (tilt != 0.0) {   // in the air: over the way it swings
    float ct = cos(tilt), st = sin(tilt), a = dot(p.xz, way), b = dot(nn.xz, way);
    p = vec3(p.x + way.x * (a * ct - p.y * st - a), a * st + p.y * ct, p.z + way.y * (a * ct - p.y * st - a)); nn = vec3(nn.x + way.x * (b * ct - nn.y * st - b), b * st + nn.y * ct, nn.z + way.y * (b * ct - nn.y * st - b));
  }
  p *= size;
}`;

const LOOK = '\nvarying vec3 vLit; varying vec3 vLeaf;\n';
const COLOUR = `
  { float part = floor(aT.y + 0.5), a = lh(seed * 91.7), b = lh(seed * 17.3), c = lh(seed * 53.9); vec3 k;
    if (part < 1.5) {   // the first of the autumn: most of them dry and brown, many yellow, a few fell green
      float dry = sort > 0.5 && sort < 1.5 ? 0.4 : 0.52;
      k = a < dry ? mix(vec3(0.150, 0.105, 0.065), vec3(0.290, 0.205, 0.125), b) : a < 0.82 ? mix(vec3(0.36, 0.26, 0.085), vec3(0.50, 0.41, 0.17), b) : a < 0.89 ? mix(vec3(0.24, 0.11, 0.055), vec3(0.34, 0.185, 0.085), b) : mix(vec3(0.14, 0.18, 0.06), vec3(0.27, 0.29, 0.105), b);
      if (part > 0.5) k = mix(k, vec3(0.3, 0.2, 0.1), 0.6);
    } else if (part < 2.5) k = mix(vec3(0.10, 0.075, 0.055), vec3(0.24, 0.19, 0.145), b);
    else if (part < 3.5) k = (a < 0.7 ? vec3(0.33, 0.325, 0.31) : a < 0.88 ? vec3(0.36, 0.27, 0.22) : vec3(0.17, 0.165, 0.16)) * (0.65 + 0.7 * b);
    else if (part < 5.5) { k = mix(vec3(0.075, 0.135, 0.030), vec3(0.155, 0.215, 0.055), b); if (part < 4.5) k = mix(k, vec3(0.36, 0.30, 0.13), smoothstep(0.55, 1.05, aT.x) * step(0.55, c) * 0.75); }
    else k = mix(vec3(0.15, 0.09, 0.05), vec3(0.24, 0.155, 0.09), b);
    vLit = k * aT.x * (0.85 + 0.3 * c);
    vLeaf = vec3(sort < 0.5 ? position.xz : sort < 1.5 ? aAlt.xy : aAlt.zw, part < 0.5 ? 1.0 : part == 5.0 ? 2.0 : 0.0); }`;

let mat = null, shade = null;
function litterMaterials() {
  if (mat) return [mat, shade];
  mat = std({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide }, 'litter', s => {
    Object.assign(s.uniforms, LIT_U, GRASS_U); s.uniforms.uTime = U.time;
    s.vertexShader = PLACE + LOOK + s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 lAt, lP, objectNormal; float lFar, lLawn, seed, sort; litter(lAt, lP, objectNormal, lFar, lLawn, seed, sort);${COLOUR}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = lAt + lP;')
      .replace('#include <project_vertex>', `vec4 terrWorld = vec4(cameraPosition + transformed, 1.0);
#define TERR_WORLD
vec4 mvPosition = vec4(mat3(viewMatrix) * transformed, 1.0); gl_Position = projectionMatrix * mvPosition;`);
    // the ribs of a leaf: the middle one light, the side ones fine, blotches where it dries. The normal is the shape's own from both sides: a leaf in the air is lit through
    s.fragmentShader = LOOK + s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb = vLit;
  if (vLeaf.z > 0.5 && vLeaf.z < 1.5) {
    vec2 q = vLeaf.xy; float w = length(vec2(dFdx(q.x), dFdy(q.x))) + 1e-4, fine = clamp(1.0 - w * 14.0, 0.0, 1.0);
    float rib = 1.0 - smoothstep(0.008, 0.02 + 1.5 * w, abs(q.x)), side = abs(fract((q.y - abs(q.x) * 0.8) * 7.0) - 0.5);
    diffuseColor.rgb *= 1.0 + fine * (0.45 * rib - 0.22 * (1.0 - smoothstep(0.04, 0.12, side)) + 0.22 * sin(q.x * 13.0 + vLit.r * 60.0) * sin(q.y * 11.0 + vLit.g * 90.0));
  }`);
  });
  mat.userData.sways = true;
  shade = new THREE.ShaderMaterial({
    uniforms: { ...LIT_U, tGrassC: GRASS_U.tGrassC, tGrassP: GRASS_U.tGrassP, uGrassM: GRASS_U.uGrassM, uTime: U.time, tSun: { value: null }, uSunAt: { value: new THREE.Matrix4() }, uTo: { value: new THREE.Vector3(0, 1, 0) }, uDark: { value: 0 }, uMacro: { value: macroTex() } },
    vertexShader: `uniform highp sampler2DShadow tSun; uniform mat4 uSunAt; uniform vec3 uTo; uniform float uDark; varying float vDark; varying vec4 vDust;${PLACE}
void main() {
  vec3 at, p, nn; float far, lawn, seed, sort; litter(at, p, nn, far, lawn, seed, sort); vDust = vec4(0.0);
  if (aT.y > 6.5) { vDust = vec4(position.xz, seed, sort); vDark = 0.0; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (at + p), 1.0); return; }
  vDark = uDark * (1.0 - smoothstep(8.0, 14.0, far));
  if (lawn > 0.0 || vDark < 0.01) { gl_Position = vec4(0.0, 0.0, -9.0, 1.0); return; }
  vDark *= texture(tSun, (uSunAt * vec4(cameraPosition + at + uTo * 0.12, 1.0)).xyz);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (at + p - uTo * (max(p.y, 0.0) / uTo.y) + vec3(0.0, 0.002, 0.0)), 1.0);
}`,
    // sand: thick at the foot of the stone, thin and torn away from it (vDust: the place in the patch, its seed, how much of it)
    fragmentShader: `varying float vDark; varying vec4 vDust; uniform sampler2D uMacro;
void main() {
  vec3 c = mix(vec3(1.0), vec3(0.36, 0.41, 0.5), vDark);
  if (vDust.w > 0.0) {
    vec2 q = vDust.xy, g = q * vec2(0.21, 0.21) + vDust.z * vec2(17.3, 7.7); float n = texture2D(uMacro, g).r * 0.6 + texture2D(uMacro, g * 4.3).g * 0.4;
    float edge = (1.0 - smoothstep(0.05, 0.48, q.y)) * (1.0 - smoothstep(0.26, 0.5, abs(q.x)));
    c = mix(vec3(1.0), vec3(1.62, 1.42, 1.10), vDust.w * edge * smoothstep(0.62, 0.30, n + 0.25 * (1.0 - edge)));
  }
  gl_FragColor = vec4(c, 1.0);
}`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  shade.userData.noTerr = shade.userData.sways = true;
  return [mat, shade];
}

export { FALLING, LAWN_ONLY, LIT_U, cone, dust, leaf, litterMaterials, stone, twig, weed };
