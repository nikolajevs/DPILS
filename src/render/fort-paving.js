import * as THREE from 'three';
import { releaseData } from './release.js';

/* ---- What the ground of the fortress is paved with ----
   The streets inside the fortress have no asphalt: they are laid with granite setts and concrete pavers, its yards and
   walks with round fieldstones. The ground shaders of the city (groundMaterial in materials.js) take that from two arrays
   of textures, so all of it costs them two samplers:
   - uPavMap, a map of the town within the ramparts (src/fortress/paving.js builds it): eight signed distances to the edge
     of each kind of paving, 0.5 on the edge and REACH metres either way, in two layers for the ground, and a third layer
     for the carriageways, whose edges the city draws itself — there it only says which kind the street is of;
   - uPavTex, the paving itself (textures/fort_paving.webp and its normal map, tools/gen-fort-textures.py): a layer per
     kind, then their normals.
   Outside the circle of uPavBox a ground pays one comparison. */
const REACH = 4, KINDS = 4;   // KINDS: the pictures in fort_paving.webp — setts, fieldstones, grey pavers, mixed pavers
const PAVING = { uPavMap: { value: null }, uPavTex: { value: null }, uPavBox: { value: new THREE.Vector4(0, 0, 0, 0) } };
// the streets run along 29.4° and across it; the courses of the paving lie across the street
const TURN = 29.4 * Math.PI / 180, f = v => v.toFixed(5);
const PAVE_GLSL = `
uniform mediump sampler2DArray uPavMap, uPavTex; uniform vec4 uPavBox;
vec2 pvN = vec2(0.0); float pvM = 0.0;   // the tilt of the paving in the world plane, and how much of the ground is paving
vec3 pvLin(vec3 c) { return c * (c * (c * 0.305306 + 0.682171) + 0.012523); }
void pvOver(inout vec3 c, float m, vec3 t, vec2 n) { c = mix(c, t, m); pvN = mix(pvN, n, m); pvM = max(pvM, m); }
// a kind laid in courses: L its layer, S tiles per metre, R turns the world into its courses
void pvLay(inout vec3 c, float m, float L, float S, mat2 R, vec2 p, vec2 dx, vec2 dy, vec3 tint, float near) {
  if (m < 0.004) return;
  vec2 q = R * p * S, gx = R * dx * S, gy = R * dy * S, n = vec2(0.0);
  if (near > 0.0) { n = textureGrad(uPavTex, vec3(q, L + ${KINDS}.0), gx, gy).xy * 2.0 - 1.0; n = vec2(n.x, -n.y) * R * near; }
  pvOver(c, m, pvLin(textureGrad(uPavTex, vec3(q, L), gx, gy).rgb) * tint, n);
}
/* The fieldstones lie in no order: two pictures of them, shifted differently from one patch of ground to the next, hide
   that they repeat (Inigo Quilez, texture repetition, technique 3) */
void pvStones(inout vec3 c, float m, vec2 p, vec2 dx, vec2 dy, vec3 tint, float near, float patches) {
  if (m < 0.004) return;
  float S = ${f(1 / 2.4)}, l = patches * 9.0, k = floor(l), w = l - k; vec2 q = p * S, gx = dx * S, gy = dy * S;
  vec2 o0 = fract(sin(vec2(3.0, 7.0) * k) * 43.17), o1 = fract(sin(vec2(3.0, 7.0) * (k + 1.0)) * 43.17), n = vec2(0.0);
  vec3 a = textureGrad(uPavTex, vec3(q + o0, 1.0), gx, gy).rgb, b = textureGrad(uPavTex, vec3(q + o1, 1.0), gx, gy).rgb;
  w = smoothstep(0.3, 0.7, w - 0.4 * dot(a - b, vec3(0.333)));
  if (near > 0.0) { n = mix(textureGrad(uPavTex, vec3(q + o0, ${KINDS + 1}.0), gx, gy).xy, textureGrad(uPavTex, vec3(q + o1, ${KINDS + 1}.0), gx, gy).xy, w) * 2.0 - 1.0; n = vec2(n.x, -n.y) * near; }
  pvOver(c, m, pvLin(mix(a, b, w)) * tint, n);
}
// bare trodden ground: the fieldstones at a tenth of their size are its pebbles, twice and turned, and worn patches of some metres
void pvGravel(inout vec3 c, float m, vec2 p, vec2 dx, vec2 dy, vec3 tint, float near) {
  if (m < 0.004) return;
  const mat2 T = mat2(1.84, 1.38, -1.38, 1.84); vec2 q = p * 3.7, gx = dx * 3.7, gy = dy * 3.7, r = T * p + 0.37, hx = T * dx, hy = T * dy, n = vec2(0.0);
  float s = 0.5 * (textureGrad(uPavTex, vec3(q, 1.0), gx, gy).g + textureGrad(uPavTex, vec3(r, 1.0), hx, hy).g), w = textureGrad(uPavTex, vec3(p.yx * 0.19, 1.0), dx.yx * 0.19, dy.yx * 0.19).g;
  if (near > 0.0) { n = (textureGrad(uPavTex, vec3(q, ${KINDS + 1}.0), gx, gy).xy - 0.5) * 0.9 * near; n.y = -n.y; }
  pvOver(c, m, tint * (0.4 + 1.25 * s) * (0.72 + 0.58 * w), n);
}
/* mode 0: the ground, paved where the map says so, with a low kerb round it; 1: a carriageway; 2: a sidewalk, of grey pavers
   where the map says nothing else. d: how far the eye is */
vec3 fortPaving(vec3 c, vec2 p, float d, float mode) {
  vec2 b = (p - uPavBox.xy) * uPavBox.zw, dx = dFdx(p), dy = dFdy(p);
  if (uPavBox.z <= 0.0 || dot(b - 0.5, b - 0.5) > 0.25) return c;
  vec2 bx = dx * uPavBox.zw, by = dy * uPavBox.zw;
  float px = max(length(dx), length(dy)), w = 1.0 / (px + 0.05);
  vec4 g = (textureGrad(uPavMap, vec3(b, mode == 1.0 ? 2.0 : 0.0), bx, by) - 0.5) * ${f(2 * REACH)}, h = textureGrad(uPavMap, vec3(b, 1.0), bx, by);
  vec2 red = (h.rg - 0.5) * ${f(2 * REACH)};
  float side = mode == 1.0 ? 0.0 : max(max(max(g.r, g.g), max(g.b, g.a)), max(red.x, red.y));
  if (mode == 0.0 && side < -px) return c;
  vec4 m = clamp(g * w + 0.5, 0.0, 1.0); vec2 mr = mode == 1.0 ? vec2(0.0) : clamp(red * w + 0.5, 0.0, 1.0);
  if (mode == 2.0) m.b = 1.0;
  // the ground of a town is not of one tone: patches of some metres, now paler, now darker
  float big = textureLod(uPavTex, vec3(p * 0.0171, 0.0), 5.0).g, small = textureLod(uPavTex, vec3(p.yx * 0.093, 1.0), 4.0).g;
  float age = clamp(1.0 + (big - 0.53) * 1.5 + (small - 0.47) * 0.5, 0.78, 1.22);
  float near = 1.0 - smoothstep(20.0, 90.0, d);
  float ca = ${f(Math.cos(TURN))}, sa = ${f(Math.sin(TURN))}; mat2 R = h.a > 0.5 ? mat2(-sa, ca, ca, sa) : mat2(ca, -sa, sa, ca);
  // the numbers: the brightness of each kind under the tone curve of the page, by photographs in sunlight
  pvLay(c, m.b, 2.0, ${f(1 / 1.6)}, R, p, dx, dy, (mode == 1.0 ? PV_STREET : PV_WALK) * age, near);
  pvLay(c, m.a, 3.0, ${f(1 / 1.92)}, R, p, dx, dy, PV_MIXED * age, near);
  pvLay(c, m.r, 0.0, ${f(1 / 2.5)}, R, p, dx, dy, PV_SETTS * age, near);
  pvLay(c, mr.x, 2.0, ${f(1 / 1.6)}, R, p, dx, dy, PV_RED * age, near);
  pvStones(c, m.g, p, dx, dy, PV_STONES * age, near, clamp(small * 0.7 + big * 0.5, 0.0, 1.0));
  pvGravel(c, mr.y, p, dx, dy, PV_GRAVEL * age, near);
  if (mode == 0.0 && px < 0.2) {   // the kerb laid flush round the paving
    float k = clamp((side + 0.02) * w + 0.5, 0.0, 1.0) * clamp((0.10 - side) * w + 0.5, 0.0, 1.0) * (1.0 - mr.y) * (1.0 - smoothstep(0.05, 0.2, px));
    pvOver(c, k, PV_KERB * age * (0.86 + 0.28 * fract(sin(dot(floor(R * p), vec2(12.9898, 78.233))) * 43758.5453)), vec2(0.0));
  }
  return c;
}
`.replace(/PV_(\w+)/g, (_, k) => 'vec3(' + ({ STREET: [0.62, 0.6, 0.56], WALK: [0.74, 0.68, 0.58], MIXED: [0.62, 0.62, 0.62], SETTS: [0.66, 0.66, 0.66], RED: [0.72, 0.4, 0.33], STONES: [0.60, 0.61, 0.62], GRAVEL: [0.31, 0.255, 0.195], KERB: [0.27, 0.26, 0.24] })[k].map(v => v.toFixed(3)).join(', ') + ')');
// how much of the ground at p is paved, for what grows on it (src/world/grass.js): the kerb takes a hand's breadth more
const PAVED_GLSL = `
uniform mediump sampler2DArray uPavMap; uniform vec4 uPavBox;
float fortPaved(vec2 p) {
  vec2 b = (p - uPavBox.xy) * uPavBox.zw; if (uPavBox.z <= 0.0 || dot(b - 0.5, b - 0.5) > 0.25) return 0.0;
  vec4 g = texture(uPavMap, vec3(b, 0.0)); vec2 r = texture(uPavMap, vec3(b, 1.0)).rg;
  return smoothstep(-0.25, -0.05, (max(max(max(g.r, g.g), max(g.b, g.a)), max(r.x, r.y)) - 0.5) * ${f(2 * REACH)});
}
`;
// the ground materials that lie within the ramparts, and how they read the map
const pavingOf = key => ({ base: 0, land: 0, dirt: 0, 'fort-lawn': 0, asph: 1, pave: 2 })[key] ?? -1;

/* The pictures into an array: n tiles side by side in each file, colours first, then the normals */
function setPaving(colour, normal, size) {
  const c = document.createElement('canvas'); c.width = size * KINDS; c.height = size; const x = c.getContext('2d', { willReadFrequently: true }), D = new Uint8Array(size * size * 4 * 2 * KINDS);
  [colour, normal].forEach((img, k) => {
    x.drawImage(img, 0, 0, size * KINDS, size);
    for (let i = 0; i < KINDS; i++) D.set(x.getImageData(i * size, 0, size, size).data, (k * KINDS + i) * size * size * 4);
  });
  const t = new THREE.DataArrayTexture(D, size, size, 2 * KINDS); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  PAVING.uPavTex.value = releaseData(t);
}

export { PAVED_GLSL, PAVE_GLSL, PAVING, REACH, pavingOf, setPaving };
