import * as THREE from 'three';
import { LITE } from './device.js';
import { ANISO, renderer } from './renderer.js';

/* ---------- the grain of the ground near the eye ----------
   The asphalt, the pavers and the trodden earth of the city at their true size: every stone of the wearing course, the
   washed sand of a paver, the pebbles of a path. The photographs they replaced covered 4 m with 512 or 1024 texels:
   under one's feet a texel was the width of a finger, and the street looked like smeared clay.

   One array of textures for all of them (uGrain), so a ground shader pays one sampler for any of its kinds, the land of
   the city included (src/render/materials.js, groundMaterial). A layer holds in x, y the slope of the scan (its normal
   map), in z how bright the point is against the mean, sqrt(ratio / 4), in w how warm (red against blue): one read brings
   it all. Layers: 0 asphalt, 1 the concrete of the pavers, 2 earth, 3 what is larger than they: z the stains of an old
   street, w its fine cracks. They come as two pictures (tools/gen-ground-textures.py), and the video card itself packs
   them into the array, drawing a layer at a time: no pixel passes through the page's own memory. Until they have come
   every layer is flat and of the mean brightness.

   The asphalt and the earth are laid in hexagons, each with the picture shifted and turned at random (HEX_GLSL): no
   repeat shows, near or from the air. The pavers need no picture of their joints: the shader draws each stone
   (PAVERS_GLSL), sharp at any distance, no two the same. */
const LAYERS = 4, TILE = 1024, SIZE = LITE ? 512 : TILE;
const flat = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 255]), 1, 1, LAYERS);
flat.needsUpdate = true;
const GRAIN = { uGrain: { value: flat } };

let pics = null, rt = null;
function pack() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: pics[0] }, tB: { value: pics[1] }, uL: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tA; uniform sampler2D tB; uniform float uL;
void main() {
  const int N = ${TILE / SIZE}; ivec2 o = ivec2(gl_FragCoord.xy) * N + ivec2(int(uL) * ${TILE}, 0); vec4 g = vec4(0.0);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    vec3 a = texelFetch(tA, o + ivec2(i, j), 0).rgb, b = texelFetch(tB, o + ivec2(i, j), 0).rgb, r = a * a;
    g += uL > 2.5 ? vec4(0.5, 0.5, a.g, b.g) : vec4(b.xy, sqrt(dot(r, vec3(0.2126, 0.7152, 0.0722))), 0.5 + 0.5 * (r.r - r.b) / max(r.r + r.b, 1e-3));
  }
  gl_FragColor = g / float(N * N);
}` });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
  if (!rt) rt = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: ANISO });
  const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
  for (let l = 0; l < LAYERS; l++) { mat.uniforms.uL.value = l; renderer.setRenderTarget(rt, l); renderer.render(scene, cam); }
  renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = nu;
  for (const p of pics) p.dispose();   // the array has them now; the pictures stay with the browser, for a lost context
  mat.dispose(); quad.geometry.dispose(); GRAIN.uGrain.value = rt.texture;
}
let asked = false;
/* Asks for the pictures, once; a request that fails is tried again after 2, 6 and 18 s (as loadInto of textures.js) */
function loadGrain() {
  if (asked) return; asked = true;
  const load = (f, tries = 3, wait = 2000) => new Promise((ok, no) => new THREE.TextureLoader().load(f, t => {
    t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; const img = t.image; (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => ok(t));   // unpacked off the page's thread
  }, undefined, () => { if (tries > 0) setTimeout(() => load(f, tries - 1, wait * 3).then(ok, no), wait); else no(f); }));
  Promise.all([load('textures/ground_grain.webp'), load('textures/ground_grain_n.webp')]).then(p => { pics = p; pack(); }, f => console.warn(`${f} did not load: the ground stays without its grain`));
}
renderer.domElement.addEventListener('webglcontextrestored', () => { if (pics) setTimeout(pack, 0); });

/* Hex tiling without repeats (Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 2022): the plane is cut into hexagons,
   each takes the picture at a random shift and turn, and the three round a point blend by how near their centres are
   (falloff power 7, so the seams are narrow; the brighter sample wins a little there and the stones stay whole). One
   arithmetic hash gives a hexagon its shift and turn. */
const HEX_GLSL = `
struct HexT { vec2 uv1, uv2, uv3; mat2 r1, r2, r3; vec3 w; };
vec3 hexRnd(vec2 v) { vec3 p = fract(vec3(v.xyx) * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yzz) * p.zyx); }
void hexCell(vec2 st, vec2 v, out vec2 uv, out mat2 r) {
  vec3 h = hexRnd(v); float a = h.z * 6.2831853, c = cos(a), s = sin(a); r = mat2(c, -s, s, c);
  vec2 cen = vec2(v.x + 0.5 * v.y, 0.8660254 * v.y) / 3.4641016;
  uv = r * (st - cen) + cen + h.xy;
}
HexT hexTiles(vec2 st) {
  vec2 sk = st * 3.4641016; sk = vec2(sk.x - 0.57735027 * sk.y, 1.15470054 * sk.y);
  vec2 b = floor(sk); vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
  float s = step(0.0, -t.z), s2 = 2.0 * s - 1.0;
  HexT h; h.w = vec3(-t.z * s2, s - t.y * s2, s - t.x * s2);
  hexCell(st, b + vec2(s), h.uv1, h.r1); hexCell(st, b + vec2(s, 1.0 - s), h.uv2, h.r2); hexCell(st, b + vec2(1.0 - s, s), h.uv3, h.r3);
  return h;
}
vec3 hexSharp(HexT h, vec3 v) { vec3 w2 = h.w * h.w, W = mix(vec3(1.0), v, 0.4) * w2 * w2 * w2 * h.w; return W / (W.x + W.y + W.z); }
`;

/* What every ground takes from the array. p: metres of the world, dx, dy: how it changes from pixel to pixel (taken
   before any branch). The stones show where the narrow side of a pixel is under two centimetres: by the size of the
   pixel, not by the distance, so a scope brings them back. */
const GRAIN_GLSL = HEX_GLSL + `
uniform mediump sampler2DArray uGrain;
float gCrack = 1.0;   // the cracks of the asphalt at this point, for the old stretches (groundMaterial)
vec4 grainOf(vec4 g) { return vec4(g.xy * 2.0 - 1.0, g.z * g.z * 4.0, g.w * 2.0 - 1.0); }   // the slope, how bright against the mean, how warm
// the narrow side of the pixel on the ground, metres
float pixelOf(vec2 dx, vec2 dy) { return abs(dx.x * dy.y - dx.y * dy.x) / max(max(length(dx), length(dy)), 1e-6); }
vec4 hexGrain(vec2 st, float L, vec2 gx, vec2 gy) {
#if ${LITE ? 1 : 0}
  return grainOf(textureGrad(uGrain, vec3(st, L), gx, gy));
#else
  HexT h = hexTiles(st);
  vec4 a = grainOf(textureGrad(uGrain, vec3(h.uv1, L), h.r1 * gx, h.r1 * gy)), b = grainOf(textureGrad(uGrain, vec3(h.uv2, L), h.r2 * gx, h.r2 * gy)), c = grainOf(textureGrad(uGrain, vec3(h.uv3, L), h.r3 * gx, h.r3 * gy));
  vec3 w = hexSharp(h, vec3(a.z, b.z, c.z));
  return vec4(w.x * (transpose(h.r1) * a.xy) + w.y * (transpose(h.r2) * b.xy) + w.z * (transpose(h.r3) * c.xy), dot(w, vec3(a.z, b.z, c.z)), dot(w, vec3(a.w, b.w, c.w)));
#endif
}
// the stains (x, against the mean) and the cracks (y, 1: none) of an old street
vec2 streetWear(vec2 p, vec2 dx, vec2 dy) {
  vec2 st = p / 4.6, gx = dx / 4.6, gy = dy / 4.6;
#if ${LITE ? 1 : 0}
  vec2 m = textureGrad(uGrain, vec3(st, 3.0), gx, gy).zw;
#else
  HexT h = hexTiles(st); vec3 w = hexSharp(h, vec3(1.0));
  vec2 m = w.x * textureGrad(uGrain, vec3(h.uv1, 3.0), h.r1 * gx, h.r1 * gy).zw + w.y * textureGrad(uGrain, vec3(h.uv2, 3.0), h.r2 * gx, h.r2 * gy).zw + w.z * textureGrad(uGrain, vec3(h.uv3, 3.0), h.r3 * gx, h.r3 * gy).zw;
#endif
  return vec2(m.x * m.x * 4.0, m.y);
}
vec4 asphaltGrain(vec2 p, vec2 dx, vec2 dy) {
  vec2 m = streetWear(p, dx, dy); gCrack = m.y;
  float near = 1.0 - smoothstep(0.012, 0.03, pixelOf(dx, dy)); vec4 g = vec4(0.0, 0.0, m.x, 0.0);
  if (near > 0.0) { vec4 s = hexGrain(p * 0.8, 0.0, dx * 0.8, dy * 0.8); g = vec4(s.xy * near, m.x * mix(1.0, s.z, near), s.w * near); }
  return g;
}
vec4 earthGrain(vec2 p, vec2 dx, vec2 dy) {
  float near = 1.0 - smoothstep(0.025, 0.07, pixelOf(dx, dy)); vec4 g = vec4(0.0, 0.0, 1.0, 0.0);
  if (near > 0.0) { vec4 s = hexGrain(p * 0.625, 2.0, dx * 0.625, dy * 0.625); g = vec4(s.xy * near, mix(1.0, s.z, near), s.w * near); }
  return g;
}
`;

/* The pavers, as the sidewalks of the city are laid (Mapillary 2020–2024). q: metres of the pattern, x along the course
   and y across it; dx, dy: how it changes from pixel to pixel. Kinds:
     0  the rounded stones of the old town (Rīgas iela by the park): courses 16 cm wide along the walk, 14–22 cm long
     1  the 20 × 10 cm brick in courses along the walk (Saules iela, Vienības laukums)
     2  the same brick in herringbone (Saules iela)
     3  slabs of 35 cm in courses (the walks of the pedestrian Rīgas iela)
   A stone has a tone, a tint and a lean of its own, now and then it is a darker one; its face is the washed concrete
   of the array, shifted from stone to stone, its arris is worn off, sand lies in the joint and moss grows in it (moss).
   The joints are filtered by the pixel: sharp near the eye, a quieter net farther on, and in the end their share of the
   colour; nothing shimmers. c comes in as the colour of the paving and goes out as its surface; the result: the slope in
   the axes of q, the grey of the grain. */
const PAVERS_GLSL = `
float pvSeam(float d, float w, float per, float fw) { return mix(clamp((w - d) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / fw), 2.0 * w / per, smoothstep(0.3, 0.9, fw / per)); }
vec3 pavers(inout vec3 c, vec2 q, float kind, vec2 dx, vec2 dy, float moss) {
  vec2 fw = abs(dx) + abs(dy) + 1e-5, id, r, hs; float R = 0.003, jw = 0.0021;
  if (kind < 0.5) {
    float row = floor(q.y / 0.16), x = q.x / 0.18 + 7.0 * h12(vec2(row, 3.0)), i = floor(x), a = i + 0.5 * h12(vec2(i, row)) - 0.25, b = i + 0.75 + 0.5 * h12(vec2(i + 1.0, row));
    if (x < a) { i -= 1.0; b = a; a = i + 0.5 * h12(vec2(i, row)) - 0.25; } else if (x > b) { i += 1.0; a = b; b = i + 0.75 + 0.5 * h12(vec2(i + 1.0, row)); }
    id = vec2(i, row); r = vec2((x - 0.5 * (a + b)) * 0.18, (fract(q.y / 0.16) - 0.5) * 0.16); hs = vec2((b - a) * 0.09, 0.08); R = 0.02; jw = 0.0036;
  } else if (kind > 1.5 && kind < 2.5) {
    vec2 u = q * 10.0, k = floor(u); float t = mod(k.x - k.y, 4.0); bool lies = t < 1.5;
    vec2 s = lies ? vec2(2.0, 1.0) : vec2(1.0, 2.0); id = k - (lies ? vec2(step(0.5, t), 0.0) : vec2(0.0, step(t, 2.5))); r = (u - id - 0.5 * s) * 0.1; hs = s * 0.05;
  } else {
    vec2 s = kind < 1.5 ? vec2(0.2, 0.1) : vec2(0.35); vec2 u = q / s; u.x += 0.5 * mod(floor(u.y), 2.0); id = floor(u); r = (u - id - 0.5) * s; hs = 0.5 * s;
  }
  vec2 g = hs - abs(r), z = fw / (2.0 * hs); float wide = max(fw.x, fw.y), h1 = h12(id + 3.1), h2 = h12(id * 1.7 + 11.0), h3 = h12(id * 2.3 + 5.7);
  float each = 1.0 / (1.0 + dot(z, z)), arris = 1.0 - smoothstep(0.004, 0.022, wide), near = 1.0 - smoothstep(0.004, 0.016, pixelOf(dx, dy));
  vec3 s = c * mix(1.0, 0.86 + 0.28 * h1, each) * (1.0 + vec3(0.09, 0.0, -0.1) * (h2 - 0.5) * each) * (1.0 - 0.2 * step(0.92, h3) * each);
  vec2 n = (vec2(h2, h3) - 0.5) * 0.07 * each; float grey = 1.0;
  if (near > 0.0) {
    vec4 t = grainOf(textureGrad(uGrain, vec3((q + vec2(h1, h2) * 1.1) / 1.1, 1.0), dx / 1.1, dy / 1.1));
    grey = mix(1.0, t.z, near); s *= mix(1.0, grey, 0.62) * (1.0 + t.w * near * vec3(0.25, 0.0, -0.25)); n += t.xy * near * 0.8;
  }
  float jx = pvSeam(g.x, jw, 2.0 * hs.x, fw.x), jy = pvSeam(g.y, jw, 2.0 * hs.y, fw.y), j = jx + jy - jx * jy;
  j = max(j, clamp((length(max(R - g, 0.0)) - R) / wide + 0.5, 0.0, 1.0) * arris);   // the corners rounded off
  float e = min(g.x, g.y); s *= 1.0 - 0.2 * (1.0 - smoothstep(jw, jw + 0.012, e)) * arris;
  n += sign(r) * (1.0 - smoothstep(vec2(jw), vec2(jw + 0.009), g)) * 0.75 * arris * (1.0 - j);
  c = mix(s, mix(vec3(0.078, 0.068, 0.054), vec3(0.045, 0.062, 0.02), moss) * (0.7 + 0.6 * h1), j * 0.86);
  return vec3(n, mix(1.0, grey, 0.5) * (1.0 - 0.3 * j));
}
// a slope in the axes of the pattern q turned into those of the world p, from how both change over the pixel
vec2 pvTurn(vec2 n, vec2 qx, vec2 qy, vec2 px, vec2 py) {
  float d = px.x * py.y - py.x * px.y; if (abs(d) < 1e-12) return vec2(0.0);
  vec2 a = (qx * py.y - qy * px.y) / d, b = (qy * px.x - qx * py.x) / d;   // dq/dx, dq/dz
  return vec2(dot(n, a), dot(n, b));
}
`;

export { GRAIN, GRAIN_GLSL, HEX_GLSL, PAVERS_GLSL, loadGrain };
