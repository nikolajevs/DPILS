import * as THREE from 'three';
import { DOME, domeNoise } from './cloud-dome.js';
import { AIR_ON, airSmooth } from './air.js';
import { U, camera, renderer, sun, terrUniforms } from './renderer.js';
import { HX, HY } from '../core/env.js';
import { FIELD } from '../world/shore-field.mjs';

/* ---------- the mist of the morning ----------
   Before dawn a mist gathers over the Daugava, the lakes and the low meadows, the first sun shines through it, and by eight
   it is gone; of the night there is a thin one over the water. A body of air again, as the clouds (cloud-dome.js): each ray of
   the picture is marched through it, at a quarter of the width and height, in steps that grow with the distance.
   - Where it lies is worked out once, on the video card, as a map of the city: the level it lies on (the lowest ground
     and the water round a point) and how thick it gets (by the share of water within some 170 m and by how far the
     ground lies under its surroundings);
   - it thins out with the height, HIGH metres, and hangs in shreds that drift with the wind: the noise of the clouds;
   - every step asks the shadow maps of the sun, so between the trees of the bank stand shafts of light.
   What a pixel keeps is how much the mist hides of what is behind it (g) and how much of the sun it throws into the eye
   (r); the colours of the hour are laid on in the last pass (FINAL_FRAG, src/render/post.js), which takes both with the depth
   in mind. How much of it there is goes by the hour: `mist` of the keys in lighting.js. None: no pass at all. */
const ON = DOME && AIR_ON;
const MAP = 512, FAR = 1500, HIGH = 4.5, THICK = 0.034, STEPS = 28;   // texels a side; metres; metres; how much a metre of the thickest hides
const f = (v, n = 4) => v.toFixed(n);

const MAP_FRAG = `#include <common>
uniform sampler2D uShore; uniform vec4 uShoreA; varying vec2 vUv;
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(${f(HX, 1)}, ${f(HY, 1)}); float wet = 0.0, w = 0.0, low = 0.0, around = 0.0;
  for (int i = 0; i < 64; i++) {
    float r = sqrt((float(i) + 0.5) / 64.0), a = float(i) * 2.3999632, k = 1.0 - 0.8 * r * r; vec2 d = vec2(cos(a), sin(a)) * r;
    wet += k * step(0.0, texture2D(uShore, (p + d * 170.0 - uShoreA.xy) * uShoreA.zw).r * ${f(FIELD.span, 1)} - ${f(FIELD.land, 1)}); w += k;
    low += exp(-0.7 * terrGrid(p + d * 70.0)); around += terrGrid(p + d * 450.0);
  }
  float level = -log(low / 64.0) / 0.7;
  gl_FragColor = vec4(level, max(smoothstep(0.02, 0.34, wet / w), 0.5 * smoothstep(1.5, 6.0, around / 64.0 - level)), 0.0, 1.0);
}`;
const mistFrag = depth => `${depth}
uniform sampler2D tMap; uniform highp sampler3D tShape; uniform highp sampler2DShadow tSun; uniform mat4 uSunAt[2]; uniform float uSunOn; uniform mat3 uEyeWay; uniform vec3 uEye; uniform vec3 uTo; uniform vec2 uMist;   // how thick; the seconds
varying vec2 vUv;
void main() {
  float z = zAt(vUv); vec3 way = vec3((vUv * 2.0 - 1.0) * uProj.zw, -1.0); float len = length(way), far = min(z * len, ${f(FAR, 1)}); vec3 d = uEyeWay * (way / len);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), T = 1.0, got = 0.0;
  float mu = dot(d, uTo), ph = 0.1 + 0.096 / pow(1.36 - 1.2 * mu, 1.5);   // of the light of the sun, to the eye: as the haze of the night (air.js), over 4
  for (int i = 0; i < ${STEPS}; i++) {
    float a = (float(i) + jit) / ${f(STEPS, 1)}, t = far * a * a, dt = far * 2.0 * a / ${f(STEPS, 1)}; vec3 p = uEye + d * t;
    vec2 m = textureLod(tMap, p.xz * vec2(${(0.5 / HX).toFixed(9)}, ${(0.5 / HY).toFixed(9)}) + 0.5, 0.0).xy; float h = max(p.y - m.x, 0.0) / ${f(HIGH, 2)};
    if (m.y < 0.01 || h > 9.0) continue;
    vec3 q = vec3(p.x - uMist.y * 0.7, p.y * 2.6 - uMist.y * 0.12, p.z - uMist.y * 0.3);
    float big = textureLod(tShape, vec3(q.xz / 640.0, 0.13), 0.0).r, s = textureLod(tShape, q / 260.0, 0.0).r * 0.62 + textureLod(tShape, q.zxy / 83.0 + 0.37, 0.0).r * 0.38;
    h /= 0.45 + 2.2 * smoothstep(0.55, 0.78, big); if (h > 5.0) continue;   // banks of it, and thin places between them
    float k = uMist.x * m.y * exp(-h) * (0.12 + smoothstep(0.54 + 0.04 * h, 0.72, s)) * smoothstep(0.0, 6.0, t); if (k < 1e-5) continue;
    float lit = 1.0;
    if (uSunOn > 0.5 && t < 440.0) lit = texture(tSun, (uSunAt[t < 105.0 ? 0 : 1] * vec4(p, 1.0)).xyz);
    float hide = T * (1.0 - exp(-k * dt)); got += hide * lit; T -= hide;
  }
  gl_FragColor = vec4(got * ph, 1.0 - T, 0.0, z);
}`;
// for the last pass: what the mist before a surface z metres away throws into the eye (r), what it hides (g)
const MIST_GLSL = !ON ? '' : `
uniform sampler2D tMist; uniform vec3 uMistPx; uniform vec3 uMistSky; uniform vec3 uMistSun;   // uMistPx: the size of its texel; 1 while there is any
vec2 mistAt(float z) {
  vec2 g = vUv / uMistPx.xy - 0.5, b = floor(g), f = g - b, s = vec2(0.0); float w = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec4 t = textureLod(tMist, (b + vec2(float(i), float(j)) + 0.5) * uMistPx.xy, 0.0); float d = (t.a - z) / (0.05 * z + 0.25);
    float k = ((i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) + 0.02) / (1.0 + d * d * 8.0); s += t.rg * (k * min(1.0, z / t.a)); w += k;   // a twig before the far bank has less of it than the bank
  }
  return s / w;
}`;

let map = null, mat = null; const M4 = [new THREE.Matrix4(), new THREE.Matrix4()];
// the material, made with the other passes (post.js): depth: how a pass reads the depth; pass(frag, uniforms): a full-screen material
function mistMaterials(depth, proj, pass) {
  if (!ON) return [];
  mat = pass(mistFrag(depth), { tDepth: { value: null }, uProj: { value: proj }, tMap: { value: null }, tShape: { value: null }, tSun: { value: null }, uSunAt: { value: M4 }, uSunOn: { value: 0 }, uEyeWay: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() }, uTo: U.sunDir, uMist: { value: new THREE.Vector2() } });
  return [mat];
}
function chart(shore, draw, pass) {   // the map of the city, once the banks are known
  const m = pass(MAP_FRAG, { uShore: { value: shore.shoreTex }, uShoreA: { value: shore.shoreA } }); terrUniforms(m);
  map = new THREE.WebGLRenderTarget(MAP, MAP, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  draw(m, map); m.dispose();
}
/* much: of the hour; depth: of the picture; to, spare: two targets of a quarter; shore: the field of the banks (waterSsr of
   src/world/water.js); draw(mat, target): a full-screen pass, pass: as above. → whether there is any mist */
function mistPass(much, depth, to, spare, shore, draw, pass) {
  if (!ON || !shore.shoreTex || !domeNoise()) return false;
  if (!map) chart(shore, draw, pass);   // with the first picture, whatever the hour: not in the middle of a fight
  if (!(much > 0.01)) return false;
  const u = mat.uniforms, sh = sun.shadow, on = renderer.shadowMap.enabled && !!sh.map?.depthTexture && sun.intensity > 0.01;
  u.tDepth.value = depth; u.tMap.value = map.texture; u.tShape.value = domeNoise(); u.uMist.value.set(THICK * much, U.time.value % 3000); u.uSunOn.value = on ? 1 : 0;
  if (on) { u.tSun.value = sh.map.depthTexture; for (const i of [0, 1]) M4[i].copy(sh.getMatrix(i)); }
  u.uEyeWay.value.setFromMatrix4(camera.matrixWorld); u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
  draw(mat, to); airSmooth(to, spare, draw);
  return true;
}

export { MIST_GLSL, ON as MIST_ON, mistMaterials, mistPass };
