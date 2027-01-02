import * as THREE from 'three';
import { WATER, WMASK, waterMask } from './data.js';
import { rest } from '../core/pause.js';
import { pip } from '../core/util.js';
import { FIELD, shoreField } from './shore-field.mjs';
import { sky } from './terrain.js';
import { U, hook } from '../render/renderer.js';
import { PU } from '../render/cityprobe.js';
import { WAVES_GLSL, WAVE_TEX } from './waves.js';
import { CLOUD_GLSL, CLOUD_U } from '../render/clouds.js';
import { DOME, DOME_GLSL, DOME_U } from '../render/cloud-dome.js';
import { LITE } from '../render/device.js';
import { poolAt } from '../landmarks/dubrovin-plan.mjs';

/* ---------- water ----------
   The rivers, the lakes and the ponds. Ripples that live (src/world/waves.js), smooth lanes and ruffled ones as the
   wind falls; the sky mirrored by the angle of view (Fresnel) with the gradient, the glow round the sun and the clouds
   of the sky of the city; the path of the sun; the dark water of a river that comes through the peat, its bed seen in
   the shallows. No breakers, no swell and no blue-green of a southern sea: that is what it had from the game it came
   from (nikolajevs/game, public/js/gfx/water.js), and at noon the Daugava was a white and turquoise ripple all over.
   Depth here is the distance from the bank: a signed distance field on the 4 m grid of the water mask, exact by the
   outline (src/world/shore-field.mjs). The water lies at the height of the terrain plus its own small offset, like every other layer of ground. */
const VERT = `attribute float aBank; varying float vBank; varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0); wp.y += terrainH(wp.xz); vWorld = wp.xyz; vBank = aBank;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
/* The surface of the water, the same in its own shader and in the pass that finds what it mirrors (SSR_FRAG in
   src/render/post.js): the ray must leave the very ripple one sees. It needs uTime declared first.
   surface: the normal, how much is mirrored and how rough the water still is (the ripples too small to see at this
   distance, waves.js). calm: 0 the open river, 1 a moat with no wind down in it. */
const WATER_SURFACE = `${WAVES_GLSL}
float wh21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh21(i), wh21(i + vec2(1.0, 0.0)), f.x), mix(wh21(i + vec2(0.0, 1.0)), wh21(i + vec2(1.0, 1.0)), f.x), f.y); }
float wfbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * wnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
// metres from the outline of the water (less than 0: on the land), and from the waterline one sees. That one leaves the
// straight sides of the outline: coves and tongues of the bank, up to 4.3 m into the water, k times less in a small pond
float outline(sampler2D field, vec4 a, vec2 p) { return texture2D(field, (p - a.xy) * a.zw).r * ${FIELD.span.toFixed(1)} - ${FIELD.land.toFixed(1)}; }
float waterline(vec2 p, float d, float k) { return d / k - 0.3 - 1.9 * wnoise(p / (23.0 * k) + 3.7) - 1.5 * wnoise(p / (7.1 * k)) - 0.6 * wnoise(p / 2.2); }
vec3 surface(vec2 p, vec3 V, float shore, float calm, out vec3 n, out float F, out float rough) {
  // the wind lies down in lanes: ruffled water between smooth water that mirrors; it is calmer under the bank
  float gust = wnoise(p / 52.0 + uTime * vec2(0.020, 0.013)) * 0.6 + wnoise(p / 19.0 - uTime * vec2(0.016, -0.019)) * 0.4;
  float amp = mix(0.22, 1.1, smoothstep(0.30, 0.78, gust)) * mix(0.4, 1.0, smoothstep(0.0, 16.0, shore)) * (1.0 - 0.8 * calm);
  vec3 w = waves(p) * vec3(amp, amp, amp * amp);
  rough = sqrt(w.z);
  // from low over the water the sides of the waves turned to the eye hide the others: the mirror leans to the eye
  float low = 1.0 - clamp(V.y, 0.0, 1.0);
  vec2 s = w.xy - normalize(V.xz + 1e-5) * (rough * 0.3 * low * low);
  n = normalize(vec3(-s.x, 1.0, -s.y));
  // Fresnel over what the ripples hide from each other (Bruneton et al.): a rough sea never mirrors whole
  F = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0 * exp(-2.69 * rough)) / (1.0 + 22.7 * rough * sqrt(rough));
  return w;
}`;
// waterSky: the sky along R without the city — the gradient, the glow round the sun, the clouds (their uniforms: waterSkyU)
const WATER_SKY = `uniform vec3 uSunDir; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSkyGlow; uniform vec3 uCloudLit; uniform vec3 uCloudDark; uniform float uCover;
${LITE ? CLOUD_GLSL : ''}${DOME_GLSL}
vec3 waterSky(vec3 R, float rough) {
  float ry = max(R.y, 0.0), sd = max(dot(R, uSunDir), 0.0);
  vec3 skyc = mix(uSkyHor, uSkyTop, 1.0 - exp(-ry * 3.4)) + uSkyGlow * ((pow(sd, 6.0) * 0.5 + pow(sd, 48.0) * 0.6) * (0.3 + 0.7 * exp(-ry * 5.0)));
${DOME ? '  if (uDome.y > 0.5) return domeOver(skyc, normalize(vec3(R.x, ry, R.z)), sd, vec3(0.0));\n' : ''}  // the clouds of the sky, mirrored: as soft as the water is rough
  vec2 cp = R.xz / (ry + 0.12) * 1.5 + uTime * vec2(0.004, 0.0015);
  float cn = ${LITE && CLOUD_GLSL ? 'cloudSumAt(cp)' : 'wfbm(cp) + 0.3 * wfbm(cp * 0.31 + 5.3)'}, soft = 0.15 + 2.0 * rough;
  float dn = smoothstep(0.95 - uCover * 0.4 - soft, 0.95 - uCover * 0.4 + soft, cn) * smoothstep(0.0, 0.26, ry);
  return mix(skyc, mix(uCloudDark, uCloudLit, 0.55 + 0.45 * pow(sd, 4.0)), dn * 0.85);
}`;
const waterSkyU = () => { const su = sky.material.uniforms; return { uSunDir: U.sunDir, uSkyTop: su.uSkyTop, uSkyHor: su.uSkyHor, uSkyGlow: su.uSkyGlow, uCloudLit: su.uCloudLit, uCloudDark: su.uCloudDark, uCover: su.uCover, ...CLOUD_U, ...DOME_U }; };
/* What the rays of the mirror met in the frame before this one (src/render/post.js, SSR_FRAG), for the water to lay over
   its sky: tMet, seen through the camera uMetM; uMetPx: its texel, and 1 while it holds (only the eye's own frame:
   the cubes and the other mirrors look from elsewhere). The pass used to add «what it met less the sky the water shows
   there» to the finished picture. It reckoned that sky for itself, at half the size and with the ripple of another point,
   and where the water showed a dark house and the pass took a bright cloud away, less than nothing was left: black and
   brown spots, other ones in every frame of a moving eye. Laid here, nothing is taken away from anything. */
const MET = { tMet: { value: null }, uMetM: { value: new THREE.Matrix4() }, uMetPx: { value: new THREE.Vector3() } };
const SMALL_WATER = 6;   // metres from the bank, for a water without the field: the ditches of the fortress, the tiniest ponds
const FRAG = `uniform float uTime; uniform sampler2D uShore; uniform vec4 uShoreA;
uniform vec3 uSunCol; uniform float uNight; uniform float uShoreFix; uniform vec4 uMurk;
uniform samplerCube uProbeA; uniform samplerCube uProbeB; uniform float uProbeMix; uniform float uProbeOn;
varying vec3 vWorld; varying float vBank;
#include <common>
#include <fog_pars_fragment>
${WATER_SURFACE}
${WATER_SKY}
uniform sampler2D tMet; uniform mat4 uMetM; uniform vec3 uMetPx;
// rgb: the city there times a, a: how surely it was met. Smoothed over 3 × 3 texels (a quadratic B-spline), without those that are not water (their alpha is under 1)
vec4 met() {
  if (uMetPx.z <= 0.0) return vec4(0.0);
  vec4 c = uMetM * vec4(vWorld, 1.0); vec2 uv = c.xy / c.w;
  if (c.w <= 0.0 || any(greaterThan(abs(uv - 0.5), vec2(0.5)))) return vec4(0.0);
  vec2 g = uv / uMetPx.xy - 0.5, i = floor(g + 0.5), f = g - i; vec4 s = vec4(0.0); float w = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), k = mix(0.5 * (0.5 + o * f) * (0.5 + o * f), 0.75 - f * f, step(abs(o), vec2(0.5)));
    vec4 t = textureLod(tMet, (i + o + 0.5) * uMetPx.xy, 0.0);
    float a = t.a < 1.0 ? 0.0 : k.x * k.y; s += vec4(t.rgb, t.a - 1.0) * a; w += a;
  }
  return w > 0.01 ? s / w : vec4(0.0);
}
void main() {
  vec2 p = vWorld.xz;
  bool field = uShoreFix < 0.0 && vBank > 0.0;
  float d = field ? outline(uShore, uShoreA, p) : 0.0, shore = field ? waterline(p, d, vBank) : max(uShoreFix, ${SMALL_WATER.toFixed(1)});   // metres from the bank
  // the ground the water has left bare, wet and dark, up to the outline
  float mud = field ? 0.5 * smoothstep(-2.4, 0.4, shore) * smoothstep(0.0, 0.8, d) : 0.0;
  if (field && shore <= 0.0 && mud < 0.004) discard;
  vec3 V = normalize(cameraPosition - vWorld), n; float F, rough;
  vec3 w = surface(p, V, shore, uMurk.a, n, F, rough);
  vec3 R = reflect(-V, n); R.y = abs(R.y);   // the far side of a steep ripple mirrors what the next one throws back to it
  vec3 skyc = waterSky(R, rough);
  // the city itself in the mirror: the two nearest probes (bridge, square, Gubišče), shot once per time of day;
  // they carry the sky and the clouds too, so where they reach they replace the procedural gradient whole
  if (uProbeOn > 0.01) {
    vec3 Rp = normalize(vec3(R.x, max(R.y, 0.02), R.z));   // the mirror shows only what stands above the waterline: a steep ripple would otherwise dip into the ground under the probe
    float lod = min(3.0, log2(1.0 + 160.0 * rough));   // the smaller copies of the cube are its blur
    skyc = mix(skyc, mix(textureLod(uProbeA, Rp, lod).rgb, textureLod(uProbeB, Rp, lod).rgb, uProbeMix), uProbeOn);
  }
  vec4 m = met(); skyc = skyc * (1.0 - m.a) + m.rgb;   // and the city as it stands on the screen now, its trees and who walks by
  // the water itself: brown-green over the sand by the banks, nearly black out in the stream
  float dark = 1.0 - 0.6 * uNight - 0.3 * pow(uNight, 4.0);   // 1 by day, 0.4 in the evening (uNight 0.8), 0.1 at night
  vec3 body = mix(vec3(0.060, 0.078, 0.046), vec3(0.009, 0.025, 0.028), smoothstep(1.0, 26.0, shore));
  body = mix(body, uMurk.rgb, uMurk.a) * dark;   // standing water: a moat, dark with weed
  // how much of the bed it hides; what is mirrored lies on top and hides the bed by itself
  float thick = mix(0.6 + 0.37 * smoothstep(1.0, 14.0, shore), 0.97, uMurk.a);
  float alpha = F + (1.0 - F) * thick;
  vec3 col = (skyc * F + body * (1.0 - F) * thick) / alpha;
  /* the sun: the share of the facets of the ripples that throw it into the eye (Cox and Munk). Single sparks at one's
     feet, where the ripples are drawn, a path of light where they are too small to be. 0.0007: the disc itself */
  vec3 H = normalize(V + uSunDir); float var = 0.5 * rough * rough + 0.0007; vec2 off = -H.xz / max(H.y, 0.05) - w.xy;
  float glint = exp(-dot(off, off) / (2.0 * var)) / (6.2831853 * var * H.y * H.y * H.y * H.y);
  glint *= (0.02 + 0.98 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0)) * 0.785 / max(V.y, 0.08);
  col += uSunCol * min(glint, 9.0) * smoothstep(-0.02, 0.06, uSunDir.y) / alpha;
  // a faint wet line where the water begins, broken by the ripples
  float foam = smoothstep(0.6, 2.4, shore) * (1.0 - smoothstep(2.4, 5.0, shore)) * smoothstep(-0.02, 0.08, w.x + w.y) * 0.10 * (1.0 - uMurk.a);
  col = mix(col, vec3(0.62, 0.64, 0.60) * dark, foam);
  // fading in over the first metres from the waterline, over the wet ground
  alpha *= field ? smoothstep(0.0, 3.5, shore) : 1.0;
  float bare = (1.0 - alpha) * mud, cover = alpha + bare;
  gl_FragColor = vec4((col * alpha + vec3(0.036, 0.031, 0.021) * dark * bare) / max(cover, 1e-4), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// the metres from the banks (src/world/shore-field.mjs) as a texture
function shoreTexture() {
  if (!WMASK) waterMask();
  const { NX, NZ, S, X0, Z0 } = WMASK, data = shoreField(WATER, WMASK);
  const t = new THREE.DataTexture(data, NX, NZ, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  return { tex: t, a: new THREE.Vector4(X0, Z0, 1 / (NX * S), 1 / (NZ * S)), data, NX, NZ, S, X0, Z0 };
}
// the same on the page: metres from the outline of the nearest water at (x, z), less than 0 on the land, down to -6
function bankAt(x, z) {
  if (!SHORE) SHORE = shoreTexture();
  const s = SHORE, u = Math.min(s.NX - 1.001, Math.max(0, (x - s.X0) / s.S - 0.5)), v = Math.min(s.NZ - 1.001, Math.max(0, (z - s.Z0) / s.S - 0.5)), i = Math.floor(u), j = Math.floor(v), k = j * s.NX + i, a = u - i, b = v - j, D = s.data;
  return ((D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + s.NX] * (1 - a) + D[k + s.NX + 1] * a) * b) / 255 * FIELD.span - FIELD.land;
}
// the texture made ahead, the 4 m mask and the distances apart, with pauses between them (src/core/pause.js); the
// build calls it once all the water areas are known
async function prepShore() { await rest(); if (!WMASK) waterMask(); await rest(); if (!SHORE) SHORE = shoreTexture(); await rest(); }

/* how wide the soft bank of water area a is: 1 a river or a lake, less in a narrow pond, whose coves and shallows would
   leave little water in the middle (by the distance from the bank that 40% of its water lies beyond, in a sample of at
   most some 400 cells). 0: a hard edge, the water SMALL_WATER from the bank all over — what is built has one (a round
   tank of the water works, a rectangular basin), and the 4 m field does not reach the tiniest ponds and those beyond it */
function built(r) {
  const n = r.length >> 1; let A = 0, L = 0;
  for (let i = 0, k = n - 1; i < n; k = i++) { A += r[2 * k] * r[2 * i + 1] - r[2 * i] * r[2 * k + 1]; L += Math.hypot(r[2 * i] - r[2 * k], r[2 * i + 1] - r[2 * k + 1]); }
  return n < 5 || 2 * Math.PI * Math.abs(A) > 0.93 * L * L;
}
function bankOf(a) {
  const r0 = a.rings[0]; if (built(r0) || poolAt(r0[0], r0[1])) return 0;
  if (!SHORE) SHORE = shoreTexture();
  const s = SHORE, bb = a.bb, ds = [];
  const i0 = Math.max(0, Math.ceil((bb[0] - s.X0) / s.S - 0.5)), i1 = Math.min(s.NX - 1, Math.floor((bb[2] - s.X0) / s.S - 0.5));
  const j0 = Math.max(0, Math.ceil((bb[1] - s.Z0) / s.S - 0.5)), j1 = Math.min(s.NZ - 1, Math.floor((bb[3] - s.Z0) / s.S - 0.5));
  const step = Math.max(1, Math.ceil(Math.sqrt((i1 - i0 + 1) * (j1 - j0 + 1) / 400)));
  for (let j = j0; j <= j1; j += step) for (let i = i0; i <= i1; i += step) {
    const d = s.data[j * s.NX + i] / 255 * FIELD.span - FIELD.land, x = s.X0 + (i + 0.5) * s.S, z = s.Z0 + (j + 0.5) * s.S;
    if (d > 0 && pip(x, z, a.rings[0]) && !a.rings.some((h, k) => k && pip(x, z, h))) ds.push(d);
  }
  if (!ds.length) return 0;
  const d = ds.sort((p, q) => p - q)[Math.floor(ds.length * 0.6)];
  return d < 0.6 ? 0 : Math.min(1, Math.max(0.15, d / 6));
}

let SHORE = null; const MATS = new Map();
function waterMat(shoreFix = -1, murk = false) {
  const key = murk ? 'murk' : shoreFix; if (MATS.has(key)) return MATS.get(key);
  if (!SHORE) SHORE = shoreTexture();
  const m = hook(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false }), 'water');
  Object.assign(m.uniforms, PU, MET, waterSkyU(), { uTime: U.time, uWaves: WAVE_TEX, uShore: { value: SHORE.tex }, uShoreA: { value: SHORE.a }, uShoreFix: { value: shoreFix }, uMurk: { value: new THREE.Vector4(0.030, 0.042, 0.022, murk ? 1 : 0) }, uSunCol: U.sunCol, uNight: U.night });
  m.userData.stays = true; MATS.set(key, m);   // its shader only lifts it (src/render/culling.js)
  return m;
}

/* The depth of the water's surface. The water is see-through, so it writes no depth, and the depth grids of the ground
   leave the water out (src/world/ground.js): over the Daugava the depth buffer held nothing but the far plane, and the
   screen-space mirror (src/render/post.js) took the river for the sky and gave up there. A copy of the water's own
   triangles, lifted by the same shader, writes that depth and no colour, after everything opaque (renderOrder): what
   lies under the surface (piers, hulls, the bed) is already drawn and stays seen through the water. Pushed a hair back
   (polygonOffset), so the water drawn over it always passes the depth test, at any distance and angle. Not in the city
   cubes (userData.noProbe, as the water) and not in the shadows, and not at the levels that read no depth (waterDepthOn,
   each frame): all the water of the city twice, wherever the eye was, for nothing. */
const DEPTH_VERT = `#include <common>
void main() { vec4 wp = modelMatrix * vec4(position, 1.0); wp.y += terrainH(wp.xz); gl_Position = projectionMatrix * (viewMatrix * wp); }`;
let DEPTH_MAT = null, DEPTH = null;
function waterDepth(geometry) {
  if (!DEPTH_MAT) DEPTH_MAT = new THREE.ShaderMaterial({ vertexShader: DEPTH_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  DEPTH_MAT.userData.stays = true;
  const m = DEPTH = new THREE.Mesh(geometry, DEPTH_MAT); m.renderOrder = 50; m.frustumCulled = false; m.userData.noProbe = true;
  return m;
}
const waterDepthOn = on => { if (DEPTH) DEPTH.visible = on; };

// what the screen-space mirror of the water reads (src/render/post.js): the shore field that marks the water in the
// depth buffer; it appears while the city is built. wet: some water is there to be drawn
const waterSsr = () => ({ shoreTex: SHORE && SHORE.tex, shoreA: SHORE && SHORE.a });

export { MET, SMALL_WATER, WATER_SURFACE, bankAt, bankOf, prepShore, waterDepth, waterDepthOn, waterMat, waterSkyU, waterSsr };
