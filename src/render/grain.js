import * as THREE from 'three';
import { LITE } from './device.js';
import { drawArray } from './array-texture.js';
import { renderer } from './renderer.js';

/* ---------- the grain of the ground and the walls near the eye ----------
   What the city is made of at its true size: every stone of the asphalt, the washed sand of a paver, the pebbles of a
   path, the brushed render of a wall, the fibres of a board. The photographs they replaced covered 4 m with 512 or 1024
   texels: near the eye a texel was the width of a finger, and the street looked like smeared clay.

   One array of textures for all of them (uGrain), so a shader pays one sampler for any of its kinds, the land of the city
   included. A layer holds in x, y the slope of the scan (its normal map), in z how bright the point is against the mean,
   sqrt(ratio / 4), in w how warm (red against blue): one read brings it all. They come as two pictures
   (tools/gen-grain-textures.py), and the video card itself packs them into the array. Until they have come every layer is
   flat and of the mean brightness.
   The ground takes its grain in src/render/ground-grain.js, the walls theirs in src/render/wall-grain.js. */
const LAYER = { asphalt: 0, concrete: 1, earth: 2, wear: 3, plaster: 4, wood: 5 };   // wear: what is larger than the grain — z the stains of an old street, w its fine cracks
const LAYERS = 6, COLS = 3, TILE = 1024, SIZE = LITE ? 512 : TILE;   // the tiles of the pictures lie COLS in a row
const flat = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: LAYERS }, (_, l) => [128, 128, 128, l === LAYER.wear ? 255 : 128]).flat()), 1, 1, LAYERS);
flat.needsUpdate = true;
const GRAIN = { uGrain: { value: flat } };

let pics = null, rt = null;
function pack() {
  rt = drawArray(SIZE, SIZE, LAYERS, { tA: { value: pics[0] }, tB: { value: pics[1] } }, `uniform sampler2D tA; uniform sampler2D tB;
void main() {
  const int N = ${TILE / SIZE}; int L = int(uL + 0.5); ivec2 o = ivec2(gl_FragCoord.xy) * N + ivec2(L % ${COLS}, ${LAYERS / COLS - 1} - L / ${COLS}) * ${TILE}; vec4 g = vec4(0.0);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    vec3 a = texelFetch(tA, o + ivec2(i, j), 0).rgb, b = texelFetch(tB, o + ivec2(i, j), 0).rgb, r = a * a;
    g += L == ${LAYER.wear} ? vec4(0.5, 0.5, a.g, b.g) : vec4(b.xy, sqrt(dot(r, vec3(0.2126, 0.7152, 0.0722))), 0.5 + 0.5 * (r.r - r.b) / max(r.r + r.b, 1e-3));
  }
  gl_FragColor = g / float(N * N);
}`, THREE.RepeatWrapping, rt);
  for (const p of pics) p.dispose();   // the array has them now; the pictures stay with the browser, for a lost context
  GRAIN.uGrain.value = rt.texture;
}
let asked = false;
/* Asks for the pictures, once; a request that fails is tried again after 2, 6 and 18 s (as loadInto of textures.js) */
function loadGrain() {
  if (asked) return; asked = true;
  const load = (f, tries = 3, wait = 2000) => new Promise((ok, no) => new THREE.TextureLoader().load(f, t => {
    t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; const img = t.image; (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => ok(t));   // unpacked off the page's thread
  }, undefined, () => { if (tries > 0) setTimeout(() => load(f, tries - 1, wait * 3).then(ok, no), wait); else no(f); }));
  Promise.all([load('textures/grain.webp'), load('textures/grain_n.webp')]).then(p => { pics = p; pack(); }, f => console.warn(`${f} did not load: the ground and the walls stay without their grain`));
}
renderer.domElement.addEventListener('webglcontextrestored', () => { if (pics) setTimeout(pack, 0); });

// a number 0…1 for a point: the shaders of the city tell one window, one brick from the next by it
const HASH_GLSL = 'float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }';
const GRAIN_GLSL = `
uniform mediump sampler2DArray uGrain;
vec4 grainOf(vec4 g) { return vec4(g.xy * 2.0 - 1.0, g.z * g.z * 4.0, g.w * 2.0 - 1.0); }   // the slope, how bright against the mean, how warm
// the narrow side of the pixel on the surface, metres; dx, dy: how the point moves over it from pixel to pixel
float pixelOf(vec2 dx, vec2 dy) { return abs(dx.x * dy.y - dx.y * dy.x) / max(max(length(dx), length(dy)), 1e-6); }
// a joint of half width w at the distance d, in a pattern of the period per, drawn by a pixel fw wide: sharp near the eye, then its share of the colour
float seamOf(float d, float w, float per, float fw) { return mix(clamp((w - d) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / fw), 2.0 * w / per, smoothstep(0.3, 0.9, fw / per)); }
`;

export { GRAIN, GRAIN_GLSL, HASH_GLSL, LAYER, loadGrain };
