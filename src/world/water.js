import * as THREE from 'three';
import { WATER, WMASK, waterMask } from './data.js';
import { rest } from '../core/pause.js';
import { pip } from '../core/util.js';
import { sky } from './terrain.js';
import { U, hook } from '../render/renderer.js';
import { PU } from '../render/cityprobe.js';
import { WAVES_GLSL, WAVE_TEX } from './waves.js';

/* ---------- water ----------
   The rivers, the lakes and the ponds. Ripples that live (src/world/waves.js), smooth lanes and ruffled ones as the
   wind falls; the sky mirrored by the angle of view (Fresnel) with the gradient, the glow round the sun and the clouds
   of the sky of the city; the path of the sun; the dark water of a river that comes through the peat, its bed seen in
   the shallows. No breakers, no swell and no blue-green of a southern sea: that is what it had from the game it came
   from (nikolajevs/game, public/js/gfx/water.js), and at noon the Daugava was a white and turquoise ripple all over.
   Depth here is the distance from the bank: a distance field on an 8 m grid over the water mask, up to 64 m. The water
   lies at the height of the terrain plus its own small offset, like every other layer of ground. */
const VERT = `varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0); wp.y += terrainH(wp.xz); vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
/* The mirror of the water, the same in the shader of the water and in the screen-space mirror (src/render/post.js),
   which takes away the sky or the city cubes where it finds the city itself. It needs uTime declared first.
   surface: the normal, how much is mirrored and how rough the water still is (the ripples too small to see at this
   distance, waves.js). calm: 0 the open river, 1 a moat with no wind down in it. waterSky: the sky along R without the
   city — the gradient, the glow round the sun, the clouds (their uniforms: waterSkyU). */
const WATER_SKY = `uniform vec3 uSunDir; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSkyGlow; uniform vec3 uCloudLit; uniform vec3 uCloudDark; uniform float uCover;
${WAVES_GLSL}
float wh21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh21(i), wh21(i + vec2(1.0, 0.0)), f.x), mix(wh21(i + vec2(0.0, 1.0)), wh21(i + vec2(1.0, 1.0)), f.x), f.y); }
float wfbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * wnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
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
  F = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0 * exp(-2.69 * rough)) / (1.0 + 22.7 * rough * sqrt(rough));
  return w;
}
vec3 waterSky(vec3 R, float rough) {
  float ry = max(R.y, 0.0), sd = max(dot(R, uSunDir), 0.0);
  vec3 skyc = mix(uSkyHor, uSkyTop, 1.0 - exp(-ry * 3.4)) + uSkyGlow * ((pow(sd, 6.0) * 0.5 + pow(sd, 48.0) * 0.6) * (0.3 + 0.7 * exp(-ry * 5.0)));
  // the clouds of the sky, mirrored: as soft as the water is rough
  vec2 cp = R.xz / (ry + 0.12) * 1.5 + uTime * vec2(0.004, 0.0015);
  float cn = wfbm(cp) + 0.3 * wfbm(cp * 0.31 + 5.3), soft = 0.15 + 2.0 * rough;
  float dn = smoothstep(0.95 - uCover * 0.4 - soft, 0.95 - uCover * 0.4 + soft, cn) * smoothstep(0.0, 0.26, ry);
  return mix(skyc, mix(uCloudDark, uCloudLit, 0.55 + 0.45 * pow(sd, 4.0)), dn * 0.85);
}`;
const waterSkyU = () => { const su = sky.material.uniforms; return { uSunDir: U.sunDir, uSkyTop: su.uSkyTop, uSkyHor: su.uSkyHor, uSkyGlow: su.uSkyGlow, uCloudLit: su.uCloudLit, uCloudDark: su.uCloudDark, uCover: su.uCover }; };
const FRAG = `uniform float uTime; uniform sampler2D uShore; uniform vec4 uShoreA;
uniform vec3 uSunCol; uniform float uNight; uniform float uShoreFix; uniform vec4 uMurk;
uniform samplerCube uProbeA; uniform samplerCube uProbeB; uniform float uProbeMix; uniform float uProbeOn;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
${WATER_SKY}
void main() {
  vec2 p = vWorld.xz;
  float shore = uShoreFix >= 0.0 ? uShoreFix : texture2D(uShore, (p - uShoreA.xy) * uShoreA.zw).r * 64.0;   // metres from the bank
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
  glint *= (0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * 0.785 / max(V.y, 0.08);
  col += uSunCol * min(glint, 9.0) * smoothstep(-0.02, 0.06, uSunDir.y) / alpha;
  // a faint wet line where the water begins, broken by the ripples
  float foam = smoothstep(0.6, 2.4, shore) * (1.0 - smoothstep(2.4, 5.0, shore)) * smoothstep(-0.02, 0.08, w.x + w.y) * 0.10 * (1.0 - uMurk.a);
  col = mix(col, vec3(0.62, 0.64, 0.60) * dark, foam);
  // fading in over the first metres from the bank: the edge one sees is the smooth line of the distance field, not the
  // straight sides and corners of the OSM outline
  gl_FragColor = vec4(col, alpha * (uShoreFix >= 0.0 ? 1.0 : smoothstep(0.0, 3.5, shore)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/* metres from the nearest bank on an 8 m grid (two-pass chamfer distance), as a texture. A cell is water when its centre
   lies in a water polygon: the 4 m mask also marks the cells on both sides of every shore as "by a shore", and counting
   only its open water had moved the edge 4-6 m out into the water and left the ponds under about 40 m across without
   any water at all */
function shoreTexture() {
  if (!WMASK) waterMask();
  const W = WMASK, NX = W.NX >> 1, NZ = W.NZ >> 1, S = W.S * 2, n = NX * NZ, d = new Float32Array(n), INF = 1e6;
  for (const a of WATER) {
    const bb = a.bb, j0 = Math.max(0, Math.ceil((bb[1] - W.Z0) / S - 0.5)), j1 = Math.min(NZ - 1, Math.floor((bb[3] - W.Z0) / S - 0.5));
    for (let j = j0; j <= j1; j++) {
      const z = W.Z0 + (j + 0.5) * S, xs = [];
      for (const r of a.rings) { const m = r.length >> 1; for (let i = 0, k = m - 1; i < m; k = i++) { const zi = r[2 * i + 1], zk = r[2 * k + 1]; if ((zi > z) !== (zk > z)) xs.push(r[2 * i] + (r[2 * k] - r[2 * i]) * (z - zi) / (zk - zi)); } }
      xs.sort((p, q) => p - q);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - W.X0) / S - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[q + 1] - W.X0) / S - 0.5)); i <= i1; i++) d[j * NX + i] = INF;
    }
  }
  const D1 = S, D2 = S * Math.SQRT2;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (!d[k]) continue; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + D1); if (j > 0) { v = Math.min(v, d[k - NX] + D1); if (i > 0) v = Math.min(v, d[k - NX - 1] + D2); if (i < NX - 1) v = Math.min(v, d[k - NX + 1] + D2); } d[k] = v; }
  for (let j = NZ - 1; j >= 0; j--) for (let i = NX - 1; i >= 0; i--) { const k = j * NX + i; if (!d[k]) continue; let v = d[k];
    if (i < NX - 1) v = Math.min(v, d[k + 1] + D1); if (j < NZ - 1) { v = Math.min(v, d[k + NX] + D1); if (i < NX - 1) v = Math.min(v, d[k + NX + 1] + D2); if (i > 0) v = Math.min(v, d[k + NX - 1] + D2); } d[k] = v; }
  // smoothed twice over 3 × 3 cells, so the line the water fades in along has no steps of the grid
  for (let pass = 0; pass < 2; pass++) { const e = Float32Array.from(d);
    for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = j * NX + i; if (e[k] >= INF / 2) continue; let s = 0, c = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = e[k + b * NX + a]; if (v < INF / 2) { s += v; c++; } } d[k] = s / c; } }
  const data = new Uint8Array(n); for (let k = 0; k < n; k++) data[k] = Math.round(Math.max(0, Math.min(64, d[k] - S / 2)) / 64 * 255);
  const t = new THREE.DataTexture(data, NX, NZ, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return { tex: t, a: new THREE.Vector4(W.X0, W.Z0, 1 / (NX * S), 1 / (NZ * S)), data, NX, NZ, S, X0: W.X0, Z0: W.Z0 };
}
// the texture made ahead, the 4 m mask and the distances apart, with pauses between them (src/core/pause.js); the
// build calls it once all the water areas are known
async function prepShore() { await rest(); if (!WMASK) waterMask(); await rest(); if (!SHORE) SHORE = shoreTexture(); await rest(); }

/* is water area a wide enough for the field? Its water has to fade in fully (3.5 m from the bank) over at least half of
   it, in a sample of at most about 400 cells of the grid. A pond too small or too narrow for the 8 m grid would show
   little or no water: it is drawn as the ditches of the fortress are, 6 m from the bank everywhere */
const SMALL_WATER = 6;
function waterDeep(a) {
  if (!SHORE) SHORE = shoreTexture();
  const s = SHORE, bb = a.bb, lim = 3.5 / 64 * 255;
  const i0 = Math.max(0, Math.ceil((bb[0] - s.X0) / s.S - 0.5)), i1 = Math.min(s.NX - 1, Math.floor((bb[2] - s.X0) / s.S - 0.5));
  const j0 = Math.max(0, Math.ceil((bb[1] - s.Z0) / s.S - 0.5)), j1 = Math.min(s.NZ - 1, Math.floor((bb[3] - s.Z0) / s.S - 0.5));
  const step = Math.max(1, Math.ceil(Math.sqrt((i1 - i0 + 1) * (j1 - j0 + 1) / 400))); let n = 0, full = 0;
  for (let j = j0; j <= j1; j += step) for (let i = i0; i <= i1; i += step) {
    const x = s.X0 + (i + 0.5) * s.S, z = s.Z0 + (j + 0.5) * s.S;
    if (!pip(x, z, a.rings[0]) || a.rings.some((h, k) => k && pip(x, z, h))) continue;
    n++; if (s.data[j * s.NX + i] >= lim) full++;
  }
  return n > 0 && full * 2 >= n;
}

let SHORE = null; const MATS = new Map();
function waterMat(shoreFix = -1, murk = false) {
  const key = murk ? 'murk' : shoreFix; if (MATS.has(key)) return MATS.get(key);
  if (!SHORE) SHORE = shoreTexture();
  const m = hook(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false }), 'water');
  Object.assign(m.uniforms, PU, waterSkyU(), { uTime: U.time, uWaves: WAVE_TEX, uShore: { value: SHORE.tex }, uShoreA: { value: SHORE.a }, uShoreFix: { value: shoreFix }, uMurk: { value: new THREE.Vector4(0.030, 0.042, 0.022, murk ? 1 : 0) }, uSunCol: U.sunCol, uNight: U.night });
  MATS.set(key, m);
  return m;
}

/* The depth of the water's surface. The water is see-through, so it writes no depth, and the depth grids of the ground
   leave the water out (src/world/ground.js): over the Daugava the depth buffer held nothing but the far plane, and the
   screen-space mirror (src/render/post.js) took the river for the sky and gave up there. A copy of the water's own
   triangles, lifted by the same shader, writes that depth and no colour, after everything opaque (renderOrder): what
   lies under the surface (piers, hulls, the bed) is already drawn and stays seen through the water. Pushed a hair back
   (polygonOffset), so the water drawn over it always passes the depth test, at any distance and angle. Not in the city
   cubes (userData.noProbe, as the water) and not in the shadows. */
const DEPTH_VERT = `#include <common>
void main() { vec4 wp = modelMatrix * vec4(position, 1.0); wp.y += terrainH(wp.xz); gl_Position = projectionMatrix * (viewMatrix * wp); }`;
let DEPTH_MAT = null;
function waterDepth(geometry) {
  if (!DEPTH_MAT) DEPTH_MAT = new THREE.ShaderMaterial({ vertexShader: DEPTH_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const m = new THREE.Mesh(geometry, DEPTH_MAT); m.renderOrder = 50; m.frustumCulled = false; m.userData.noProbe = true;
  return m;
}

// what the screen-space mirror of the water reads (src/render/post.js): the shore field that marks the water in the
// depth buffer; it appears while the city is built. wet: some water is there to be drawn
const waterSsr = () => ({ shoreTex: SHORE && SHORE.tex, shoreA: SHORE && SHORE.a });

export { SMALL_WATER, WATER_SKY, prepShore, waterDeep, waterDepth, waterMat, waterSkyU, waterSsr };
