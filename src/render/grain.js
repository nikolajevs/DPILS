import * as THREE from 'three';
import { LITE } from './device.js';
import { drawArray } from './array-texture.js';
import { picture } from './picture.js';
import { GRAIN_FILES, SMALL_GRAIN } from './small-files.mjs';
import { takesSmall } from './small.js';

/* ---------- the grain of the ground and the walls near the eye ----------
   What the city is made of at its true size: every stone of the asphalt, the washed sand of a paver, the pebbles of a
   path, the brushed render of a wall, the fibres of a board. The photographs they replaced covered 4 m with 512 or 1024
   texels: near the eye a texel was the width of a finger, and the street looked like smeared clay.

   One array of textures for all of them (uGrain), so a shader pays one sampler for any of its kinds, the land of the city
   included. A layer holds in x, y the slope of the scan (its normal map), in z how bright the point is against the mean,
   sqrt(ratio / 4), in w how warm (red against blue): one read brings it all. They come as two pictures
   (tools/gen-grain-textures.py), and the video card itself packs them into the array. A phone takes one picture made so
   beforehand (small-files.mjs): the four channels at its 512 points a tile, as grey sheets — x and y above, z and w below.
   Its file is made by grain() of tools/small-files.mjs, which repeats the shader of pack: change them together.
   Until they have come every layer is flat and of the mean brightness.
   The ground takes its grain in src/render/ground-grain.js, the walls theirs in src/render/wall-grain.js. */
const LAYER = { asphalt: 0, concrete: 1, earth: 2, wear: 3, plaster: 4, wood: 5 };   // wear: what is larger than the grain — z the stains of an old street, w its fine cracks
const LAYERS = 6, COLS = 3, TILE = 1024, SIZE = LITE ? 512 : TILE;   // the tiles of the pictures lie COLS in a row
const flat = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: LAYERS }, (_, l) => [128, 128, 128, l === LAYER.wear ? 255 : 128]).flat()), 1, 1, LAYERS);
flat.needsUpdate = true;
const GRAIN = { uGrain: { value: flat } };

// where the tile of the layer uL begins in a sheet of tiles of n points, from below
const tileAt = n => `ivec2(int(uL + 0.5) % ${COLS}, ${LAYERS / COLS - 1} - int(uL + 0.5) / ${COLS}) * ${n}`;
function pack(pics) {
  GRAIN.uGrain.value = drawArray(SIZE, SIZE, LAYERS, { tA: { value: pics[0] }, tB: { value: pics[1] } }, `uniform sampler2D tA; uniform sampler2D tB;
void main() {
  const int N = ${TILE / SIZE}; int L = int(uL + 0.5); ivec2 o = ivec2(gl_FragCoord.xy) * N + ${tileAt(TILE)}; vec4 g = vec4(0.0);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    vec3 a = texelFetch(tA, o + ivec2(i, j), 0).rgb, b = texelFetch(tB, o + ivec2(i, j), 0).rgb, r = a * a;
    g += L == ${LAYER.wear} ? vec4(0.5, 0.5, a.g, b.g) : vec4(b.xy, sqrt(dot(r, vec3(0.2126, 0.7152, 0.0722))), 0.5 + 0.5 * (r.r - r.b) / max(r.r + r.b, 1e-3));
  }
  gl_FragColor = g / float(N * N);
}`, THREE.RepeatWrapping);
}
function packSmall([pic]) {
  const w = SIZE * COLS, h = SIZE * LAYERS / COLS;   // of a sheet
  GRAIN.uGrain.value = drawArray(SIZE, SIZE, LAYERS, { tA: { value: pic } }, `uniform sampler2D tA;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) + ${tileAt(SIZE)}; const int W = ${w}, H = ${h};
  gl_FragColor = vec4(texelFetch(tA, p + ivec2(0, H), 0).r, texelFetch(tA, p + ivec2(W, H), 0).r, texelFetch(tA, p, 0).r, texelFetch(tA, p + ivec2(W, 0), 0).r);
}`, THREE.RepeatWrapping);
}
let asked = false;
/* Asks for the pictures, once; a request that fails is tried again after 2, 6 and 18 s (as loadInto of textures.js) */
function loadGrain() {
  if (asked) return; asked = true;
  const load = (f, tries = 3, wait = 2000) => picture(f).catch(() => { if (tries <= 0) throw f; return new Promise(r => setTimeout(r, wait)).then(() => load(f, tries - 1, wait * 3)); });
  takesSmall().then(small => Promise.all((small ? [SMALL_GRAIN] : GRAIN_FILES).map(f => load(f))).then(ims => {
    const pics = ims.map(im => { const t = new THREE.Texture(im); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; });
    (small ? packSmall : pack)(pics);
    for (const p of pics) p.dispose(); for (const im of ims) if (im.close) im.close();   // the array has them now
  }, f => console.warn(`${f} did not load: the ground and the walls stay without their grain`)));
}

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
