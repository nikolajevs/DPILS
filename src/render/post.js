import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { clock } from '../game/loop.js';
import { GFX, MIRROR, TOD, timeI } from './lighting.js';
import { P } from '../game/player.js';
import { IMP_HI, IMP_U, ITILE, impTiles, treeNear, treeTiles } from '../world/trees.js';
import { nearLod } from './near.js';
import { interiorLod } from '../buildings/house-draw.js';
import { floraLod } from '../landmarks/flora.js';
import { gardensLod } from '../landmarks/gardens.js';
import { fencesLod } from '../landmarks/fences.js';
import { worksLod } from '../landmarks/industry.js';
import { hedgesLod } from '../landmarks/hedges.js';
import { tiles } from '../buildings/walls.js';
import { detailLod } from '../buildings/buildings.js';
import { terrainH } from '../world/terrain.js';
import { CAR_SPEED, GPU, LIGHTDIR, POST, U, camera, renderer, scene, sun } from './renderer.js';
import { PU, updateProbes } from './cityprobe.js';
import { mirrorPass } from './mirror.js';
import { askEarly, combos, compileShadows, compileSome, endEarly, whenReady } from './programs.js';
import { WATER_SKY, waterSkyU, waterSsr } from '../world/water.js';
import { TILE, TTILE, reduceMotion } from '../core/env.js';

/* ---------- HDR post-processing: ambient occlusion from depth, bloom, tone mapping ---------- */
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/* NaN or ±Inf: all bits of the exponent set. A test of the bits, not isnan()/isinf(): ANGLE's D3D compiler takes a
   float for never NaN and may drop those calls (warning X3577 in the console), which left the guards below empty */
const BAD_GLSL = `bool badF(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
bool badV(vec3 v) { return badF(v.x) || badF(v.y) || badF(v.z); }`;
const DEPTH_GLSL = `uniform sampler2D tDepth; uniform vec4 uProj;
float zAt(vec2 uv) { return uProj.x * uProj.y / (uProj.y - textureLod(tDepth, uv, 0.0).x * (uProj.y - uProj.x)); }
vec3 posAt(vec2 uv) { float z = zAt(uv); return vec3((uv * 2.0 - 1.0) * uProj.zw * z, z); }
${BAD_GLSL}`;
/* The depth the AO and the mirror store for "nothing here" (the sky, a pixel off the water): beyond any view depth
   (the far plane stays under 18 km, the flight ceiling is 1500 m) and inside the half float of their targets (65504
   at most). It was 1e5: a GPU stores the overflow as infinity, but SwiftShader stores NaN, and the NaN of the mirror
   turned every pixel that writes depth black — buildings, trees, wires — at «высокая» and «средняя». A depth tested
   with "< NOZ" is real: the sentinel fails it, and so do a NaN and an infinity. */
const NOZ = '6e4';
/* Scalable ambient obscurance (McGuire et al.): a spiral of depth taps around the pixel, normal rebuilt from depth.
   The pass runs at half resolution, so the centre of its pixel falls on the border of two depth texels, and so do
   its ±1 px neighbours: the nearest fetch picked either side, a neighbour could read the very texel of the centre and
   the rebuilt normal tilted — on walls seen at a grazing angle every other column shaded itself into dark stripes.
   The centre is therefore pinned to one texel of its 2×2 block (uv0) and every tap rebuilds its position from the
   centre of the texel it actually reads (posT). */
const AO_FRAG = `${DEPTH_GLSL}
uniform vec2 uPx; uniform float uAoRes; varying vec2 vUv;
uniform vec3 uLightView; uniform float uSunContact;
#define NS 12
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 posT(vec2 uv) { return posAt((floor(uv / uPx) + 0.5) * uPx); }
// Trace the last half metre to the sun where back-face shadow maps miss the foot of a prop.
// In this pass +Z points into the scene. Require a blocker above the receiver plane and close
// to the ray, so a sloping pavement or a foreground silhouette cannot shadow a distant wall.
float sunContact(vec3 p, vec3 n) {
  vec3 light = vec3(uLightView.xy, -uLightView.z);
  float facing = dot(n, light);
  if (uSunContact <= 0.0 || p.z >= 26.0 || facing <= 0.02) return 0.0;
  float jitter = ign(gl_FragCoord.xy + 7.0), hit = 0.0;
  for (int i = 0; i < 8; i++) {
    float t = (float(i) + jitter) / 8.0;
    vec3 q = p + light * (0.02 + 0.54 * t * t);
    if (q.z <= uProj.x) break;
    vec2 uv = q.xy / (q.z * uProj.zw) * 0.5 + 0.5;
    if (any(greaterThan(abs(uv - 0.5), vec2(0.5)))) break;
    vec3 delta = posT(uv) - q;
    if (delta.z < -0.005 && dot(n, delta) > 0.004) {
      // The visible face of a planter can be its whole width in front of the point touched by the ray.
      hit = max(hit, (1.0 - t * t * t) * (1.0 - smoothstep(0.46, 1.15, -delta.z)));
    }
  }
  return hit * uSunContact * smoothstep(0.02, 0.18, facing) * (1.0 - smoothstep(10.0, 26.0, p.z));
}
void main() {
  vec2 uv0 = (floor(vUv / uPx - 0.5 + 1e-3) + 0.5) * uPx;
  if (textureLod(tDepth, uv0, 0.0).x >= 0.999999) { gl_FragColor = vec4(1.0, ${NOZ}, 1.0, 1.0); return; }
  vec3 P = posAt(uv0);
  vec3 l = posAt(uv0 - vec2(uPx.x, 0.0)), r = posAt(uv0 + vec2(uPx.x, 0.0)), dn = posAt(uv0 - vec2(0.0, uPx.y)), up = posAt(uv0 + vec2(0.0, uPx.y));
  vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(dn.z - P.z) < abs(up.z - P.z) ? P - dn : up - P;
  vec3 cn = cross(dy, dx); float cl = length(cn); vec3 n = cl > 1e-12 ? cn / cl : vec3(0.0, 0.0, -1.0);
  // The tap term (v·n)/|v|² is in 1/m, so a crease shades in proportion to 1/R: tuned for the far 18 m spiral, the
  // 1.5 m one near the eye turned the foot of every wall black over a metre-wide band. The R / 18 keeps the far look
  // and makes the darkening of a crease the same at any distance.
  float R = clamp(P.z * 0.10, 1.5, 18.0), rPix = min(R / (P.z * uProj.w) * 0.5 * uAoRes, 0.14 * uAoRes), ao = 1.0;
  if (rPix > 1.5) {
    float phi = ign(gl_FragCoord.xy) * 6.2831853, sum = 0.0;
    for (int i = 0; i < NS; i++) {
      float a = (float(i) + 0.5) / float(NS), ang = float(i) * 2.3999632 + phi;
      vec3 v = posT(uv0 + vec2(cos(ang), sin(ang)) * (sqrt(a) * rPix) * uPx * 2.0) - P;
      float vv = dot(v, v), f = max(R * R - vv, 0.0);
      sum += f * f * f * max((dot(v, n) - 0.004 * P.z - 0.015) / (vv + 0.02), 0.0);
    }
    ao = max(0.0, 1.0 - sum * 5.0 * (R / 18.0) / (float(NS) * R * R * R * R * R * R));
  }
  if (badF(ao) || !(ao >= 0.0)) ao = 1.0;   // recessed windows can leave a degenerate depth stencil
  // the middle scale (3 m): courtyards enclosed by walls, porches and canopies over the pavement — occluders too big
  // for the contact spiral and too near for the large one, which reaches whole buildings at a distance. Its tap term
  // is the cosine of the tap over the surface (≤ 1), not cos/|v|: taps a few centimetres up the wall no longer drive
  // it to its floor, the foot of a wall settles near 0.5 (a right-angled crease hides half the sky) and fades out
  // over a metre or two.
  float aoM = 1.0, Rm = 3.0;
  float rPixM = min(Rm / (P.z * uProj.w) * 0.5 * uAoRes, 0.10 * uAoRes);
  if (rPixM > 1.0) {
    float phiM = ign(gl_FragCoord.xy + 31.0) * 6.2831853, sumM = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + 0.5) / 8.0, ang = float(i) * 2.3999632 + phiM;
      vec3 v = posT(uv0 + vec2(cos(ang), sin(ang)) * (sqrt(a) * rPixM) * uPx * 2.0) - P;
      float vv = dot(v, v), f = max(Rm * Rm - vv, 0.0);
      sumM += f * f * f * max((dot(v, n) - 0.003 * P.z - 0.01) / sqrt(vv + 0.01), 0.0);
    }
    aoM = max(0.0, 1.0 - sumM * 2.0 / (8.0 * Rm * Rm * Rm * Rm * Rm * Rm));
    if (badF(aoM) || !(aoM >= 0.0)) aoM = 1.0;
  }
  ao *= 0.25 + 0.75 * aoM;
  // contact shadows: a second, tight spiral (35 cm) that darkens the seams where geometry meets — wall bases, curbs,
  // props on the ground. The cascaded sun map cannot resolve such small occluders, so this carries the contact detail.
  float contact = 1.0, Rc = 0.35;
  float rPixC = min(Rc / (P.z * uProj.w) * 0.5 * uAoRes, 0.1 * uAoRes);
  if (rPixC > 0.75) {
    float phiC = ign(gl_FragCoord.xy + 17.0) * 6.2831853, sumC = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + 0.5) / 8.0, ang = float(i) * 2.3999632 + phiC;
      vec3 v = posT(uv0 + vec2(cos(ang), sin(ang)) * (sqrt(a) * rPixC) * uPx * 2.0) - P;
      float vv = dot(v, v), f = max(Rc * Rc - vv, 0.0);
      sumC += f * f * f * max((dot(v, n) - 0.002 * P.z - 0.006) / (vv + 0.005), 0.0);
    }
    contact = max(0.0, 1.0 - sumC * 6.5 / (8.0 * Rc * Rc * Rc * Rc * Rc * Rc));
    if (badF(contact) || !(contact >= 0.0)) contact = 1.0;
  }
  contact *= 1.0 - 0.88 * sunContact(P, n);
  gl_FragColor = vec4(ao, P.z, contact, 1.0);
}`;
/* The AO is noisy by design: a dozen taps a pixel, their spiral turned anew from pixel to pixel. The 3×3 of the final
   pass hid it on open ground, but where a wall meets the pavement every column caught the crease differently and the
   foot of the plinths stood in a comb of dark teeth. A separable bilateral blur at the AO resolution (9 taps a pass,
   σ 2 texels) averages the turns away. Its depth weight follows the plane of the centre: the tap is compared with the
   depth that plane would have there — linear in 1/z on screen, the slope taken from the centre's nearer neighbour —
   so the blur runs along a wall seen at a grazing angle, where the depth changes fast, and stops at silhouettes. The
   contact term (b) is tight: it takes only the inner 5 taps. g carries the depth of the centre unchanged. */
const AO_BLUR_FRAG = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec4 c = textureLod(tSrc, vUv, 0.0);
  if (!(c.g < ${NOZ})) { gl_FragColor = c; return; }   // the sky (NOZ)
  float q0 = 1.0 / c.g, ql = 1.0 / textureLod(tSrc, vUv - uDir, 0.0).g, qr = 1.0 / textureLod(tSrc, vUv + uDir, 0.0).g;
  float sq = abs(qr - q0) < abs(q0 - ql) ? qr - q0 : q0 - ql, tol = 0.015 * c.g + 0.03;
  float a = c.r, w = 1.0, k5 = c.b, w5 = 1.0;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    float fi = float(i);
    vec4 t = textureLod(tSrc, vUv + uDir * fi, 0.0);
    float qe = q0 + sq * fi;
    float k = qe > 0.0 && t.g < ${NOZ} ? exp(-fi * fi / 8.0) * max(0.0, 1.0 - abs(t.g - 1.0 / qe) / tol) : 0.0;
    a += t.r * k; w += k;
    if (abs(i) <= 2) { k5 += t.b * k; w5 += k; }
  }
  gl_FragColor = vec4(a / w, c.g, k5 / w5, 1.0);
}`;
/* Screen-space reflections for the water. No extra geometry pass: the mask is rebuilt from the depth buffer alone —
   a flat normal near the terrain where the shore field says water stands. The ripples are the very normal map of the
   water (src/world/water.js), so the mirror agrees with what the surface already shows. The ray marches the depth of
   the scene (28 growing steps, 5 of bisection); where it finds geometry, the static city cube gives way to the true
   buildings (the delta keeps the probe as the fallback where the ray leaves the screen). The ground does not mirror:
   the damp-asphalt puddles shimmered at eye level and hid the far players. Half the resolution, faded at the screen
   edge and with the ray's distance; «низкая»/«минимум» skip it (GFX.ssr, lighting.js).
   The camera is the city's, in uView and uCamPos: the pass itself is drawn by fsCam, an orthographic camera at the
   origin, so the viewMatrix and cameraPosition three.js gives a shader here are the identity and zero. With them the
   world point of a pixel landed far from where it is, the terrain and the shore field were read there, and the mask
   of the water almost never held: the mirror showed nothing at all. */
const SSR_FRAG = `${DEPTH_GLSL}
#include <common>
uniform mat4 uView; uniform vec3 uCamPos;   // the city camera's view matrix and position (not fsCam's)
uniform sampler2D tScene; uniform sampler2D uShore; uniform sampler2D uNormal;
uniform vec4 uShoreA; uniform vec2 uPx; uniform vec2 uSsrPx; uniform float uTime;
uniform samplerCube uProbeA; uniform samplerCube uProbeB; uniform float uProbeMix; uniform float uProbeOn;
varying vec2 vUv;
${WATER_SKY}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 viewN(vec3 P) {
  vec3 l = posAt(vUv - vec2(uPx.x, 0.0)), r = posAt(vUv + vec2(uPx.x, 0.0)), dn = posAt(vUv - vec2(0.0, uPx.y)), up = posAt(vUv + vec2(0.0, uPx.y));
  vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(dn.z - P.z) < abs(up.z - P.z) ? P - dn : up - P;
  vec3 cn = cross(dy, dx); float cl = length(cn); return cl > 1e-12 ? cn / cl : vec3(0.0, 0.0, -1.0);
}
/* ry: how fast the ray rises (the world y of R). No hit counts till the ray stands h0 over the water: the surface it
   starts on is a plane at a grazing angle, its depth steps a long way from one texel to the next, and the nearest
   texel put the ray "behind" the water itself — the river mirrored its own glints in white specks all over. h0 grows
   with the distance, as those steps do; what stands lower than that over the water mirrors into the waterline. */
/* The steps grow by a quarter each (G), from half a metre, so the 28 of them reach maxD: they grew by a tenth after a
   few of 0.4 m, and the ray gave up 26 m out — nothing of the far bank could ever be found. The jitter shifts them by
   up to one step, and a hit may lie behind the depth by as much as the ray moved in depth over its last step (a
   coarse step jumps over the surface it crosses). */
vec3 march(vec3 P, vec3 R, float ry, float maxD, float blur, out float conf) {
  conf = 0.0;
  const float G = 1.27;
  float t = 0.5 * pow(G, ign(gl_FragCoord.xy)), prev = 0.0, pz = P.z, h0 = 0.2 + P.z * 0.002;
  vec2 uv = vUv; bool hit = false;
  for (int i = 0; i < 28; i++) {
    vec3 Q = P + R * t;
    if (Q.z <= 0.05) break;
    uv = Q.xy / (Q.z * uProj.zw) * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    if (textureLod(tDepth, uv, 0.0).x >= 0.999999) break;   // the sky: nothing to mirror
    float dz = Q.z - zAt(uv);
    if (t * ry > h0 && dz > 0.02 + t * 0.002 && dz < max(0.5, abs(Q.z - pz) + t * 0.03)) {   // behind the surface, but not through it
      float lo = prev, hi = t;
      for (int k = 0; k < 5; k++) {
        float m = (lo + hi) * 0.5; vec3 Qm = P + R * m;
        vec2 um = Qm.xy / (Qm.z * uProj.zw) * 0.5 + 0.5;
        if (Qm.z - zAt(um) > 0.0) hi = m; else lo = m;
      }
      t = hi; hit = true; break;
    }
    prev = t; pz = Q.z; t *= G;
    if (t > maxD) break;
  }
  if (!hit) return vec3(0.0);
  vec3 Q = P + R * t; uv = Q.xy / (Q.z * uProj.zw) * 0.5 + 0.5;
  float edge = smoothstep(0.0, 0.10, uv.x) * smoothstep(1.0, 0.90, uv.x) * smoothstep(0.0, 0.10, uv.y) * smoothstep(1.0, 0.90, uv.y);
  conf = edge * (1.0 - smoothstep(maxD * 0.55, maxD, t));
  vec2 e = uSsrPx * blur * (1.0 + t * 0.012);   // a cross tap for the ripple's roughness, wider far off
  return textureLod(tScene, uv, 0.0).rgb * 0.4
    + (textureLod(tScene, uv + vec2(e.x, 0.0), 0.0).rgb + textureLod(tScene, uv - vec2(e.x, 0.0), 0.0).rgb
    + textureLod(tScene, uv + vec2(0.0, e.y), 0.0).rgb + textureLod(tScene, uv - vec2(0.0, e.y), 0.0).rgb) * 0.15;
}
void main() {
  gl_FragColor = vec4(0.0, 0.0, 0.0, ${NOZ});   // no mirror here (NOZ)
  if (textureLod(tDepth, vUv, 0.0).x >= 0.999999) return;
  vec3 P = posAt(vUv);
  vec3 n = viewN(P);
  vec3 nw = normalize(vec3(n.x, n.y, -n.z) * mat3(uView));
  if (nw.y < 0.6) return;   // the mirror lies flat: water, not walls, roofs or boats' sides
  vec3 w = uCamPos + vec3(P.x, P.y, -P.z) * mat3(uView);
  float th = terrainH(w.xz);
  float shore = texture2D(uShore, (w.xz - uShoreA.xy) * uShoreA.zw).r;
  vec3 Vw = normalize(uCamPos - w);
  vec3 col = vec3(0.0); float conf = 0.0;
  if (shore > 0.005 && w.y - th < 1.2) {   // water (the depth there is its surface: waterDepth in src/world/water.js); dry ground mirrors nothing
    vec3 n1 = texture2D(uNormal, w.xz / 34.0 + uTime * vec2(0.010, 0.006)).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormal, w.xz / 13.0 + uTime * vec2(-0.012, 0.018)).xyz * 2.0 - 1.0;
    vec3 wn = normalize(vec3(n1.x + n2.x, n1.z * n2.z, n1.y + n2.y));   // the map's z up, as in the water shader
    wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), smoothstep(150.0, 1500.0, length(P)) * 0.75));
    vec3 Rw = reflect(-Vw, wn);
    if (Rw.y < 0.03) return;   // a steep ripple would mirror the bed, not the city
    float F = 0.05 + 0.95 * pow(1.0 - max(dot(wn, Vw), 0.0), 4.0);
    if (F < 0.06) return;   // seen from high above (a flight), the water mirrors next to nothing: no march
    vec3 nv = mat3(uView) * wn;
    vec3 hit = march(P, reflect(normalize(P), normalize(vec3(nv.x, nv.y, -nv.z))), Rw.y, 420.0, 0.8, conf);
    vec3 Rp = normalize(vec3(Rw.x, max(Rw.y, 0.02), Rw.z));
    // what the water mirrors there now (src/world/water.js): the city cubes, or the sky beyond their reach
    vec3 pc = conf > 0.0 ? mix(waterSky(Rw), mix(textureCube(uProbeA, Rp).rgb, textureCube(uProbeB, Rp).rgb, uProbeMix), uProbeOn) : vec3(0.0);
    // as much as the water shows over the bed (its alpha in src/world/water.js, without the foam): it fades in over
    // the first metres from the bank, and so does its mirror
    float sm = shore * 64.0, a = clamp(0.55 + 0.4 * smoothstep(3.0, 16.0, sm) + F * 0.3, 0.0, 1.0) * smoothstep(0.0, 3.5, sm) * smoothstep(0.06, 0.12, F);
    col = a * F * conf * (hit - pc);   // the cube (the sky) keeps the mirror where the ray found nothing
  }
  gl_FragColor = vec4(col, P.z);
}`;
const BRIGHT_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThresh; uniform float uExposure; varying vec2 vUv;
void main() {
  vec3 s = vec3(0.0); float w = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec3 c = min(textureLod(tSrc, vUv + (vec2(float(i), float(j)) - 0.5) * uPx, 0.0).rgb * uExposure, vec3(24.0));
    float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); s += c * k; w += k;
  }
  s /= w; float br = max(s.r, max(s.g, s.b));
  gl_FragColor = vec4(s * (max(br - uThresh, 0.0) / max(br, 1e-4)), 1.0);
}`;
const DOWN_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
void main() { gl_FragColor = vec4((texture2D(tSrc, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uPx).rgb) * 0.25, 1.0); }`;
/* Single scattering in the air between the eye and the first visible surface. The near sun cascade already
   covers the first 90 m of the view, even on foot. Its projection is orthographic, so we transform the eye
   and one unit of the view ray once, then just step along that line in the atlas. Uniform steps in d/(d+30)
   spend more samples near the eye and give distant air less weight. The jitter stays still across frames. */
const RAY_GLSL = `
const float AIR_SCALE = 30.0;
vec3 viewRay(vec2 uv) { return vec3((uv * 2.0 - 1.0) * uProj.zw, -1.0); }
float airPath(float d) { d = min(d, 78.0); return d / (d + AIR_SCALE); }`;
const RAY_FRAG = `${DEPTH_GLSL}
${RAY_GLSL}
uniform highp sampler2DShadow tSun;
uniform mat4 uViewToSun;
varying vec2 vUv;
void main() {
  vec3 ray = viewRay(vUv);
  float path = airPath(zAt(vUv) * length(ray));
  vec3 eye = uViewToSun[3].xyz, dir = mat3(uViewToSun) * normalize(ray);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float lit = 0.0;
  for (int i = 0; i < 32; i++) {
    float t = (float(i) + jitter) * (path / 32.0);
    vec3 p = eye + dir * (AIR_SCALE * t / (1.0 - t));
    lit += texture(tSun, p);
  }
  gl_FragColor = vec4(lit / 32.0, path, 0.0, 1.0);
}`;
const FINAL_FRAG = `${DEPTH_GLSL}
${RAY_GLSL}
uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tSSR; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3;
uniform vec2 uAoPx; uniform vec2 uSsrPx; uniform float uExposure; uniform float uBloom; uniform float uAo; uniform float uContact; uniform float uSsr; uniform float uSeed; uniform float uCarSpeed;
uniform sampler2D tRays; uniform vec3 uLightView; uniform vec3 uRayC; uniform int uRayMode;
varying vec2 vUv;
vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  return clamp(O * fit(I * (c / 0.6)), 0.0, 1.0);
}
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// Filter the fraction of lit air at half resolution, but take the path length at full resolution so even a
// thin post or the edge of a window stops the shafts. Neighbours across a jump in depth contribute very little.
float rayLight(float path) {
  vec2 grid = vUv / uAoPx - 0.5;
  vec2 base = floor(grid + 0.5);
  float sum = 0.0, weight = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 p = base + vec2(float(i), float(j)), delta = abs(p - grid);
    vec2 tap = textureLod(tRays, (p + 0.5) * uAoPx, 0.0).rg;
    float diff = (tap.g - path) * 36.0;
    float k = (1.5 - delta.x) * (1.5 - delta.y) / (1.0 + diff * diff);
    sum += tap.r * k; weight += k;
  }
  return sum / weight;
}
// Custom graphics: glow enabled but shadow maps disabled. Only use sky inside the frame.
float skyLight() {
  vec2 sunUv = 0.5 - 0.5 * uLightView.xy / (uLightView.z * uProj.zw);
  vec2 edge = abs(sunUv - 0.5);
  float fade = 1.0 - smoothstep(0.48, 0.70, max(edge.x, edge.y));
  if (fade <= 0.0) return 0.0;
  float s = 0.0, jitter = h12(gl_FragCoord.xy);
  for (int i = 0; i < 24; i++) {
    vec2 p = mix(vUv, sunUv, (float(i) + jitter) / 24.0);
    if (any(greaterThan(abs(p - 0.5), vec2(0.5)))) break;
    s += step(0.999999, textureLod(tDepth, p, 0.0).x);
  }
  return s * (fade / 24.0);
}
void main() {
  vec4 sceneSample = texture2D(tScene, vUv);
  vec3 sceneCol = sceneSample.rgb;
  vec2 radial = vUv - vec2(0.5, 0.46); float speedBlur = uCarSpeed * smoothstep(0.10, 0.72, length(radial));
  if (speedBlur > 0.001) {
    vec2 shift = radial * (speedBlur * 0.095);
    vec3 blurred = sceneCol * 0.40;
    blurred += texture2D(tScene, clamp(vUv - shift * 0.25, vec2(0.001), vec2(0.999))).rgb * 0.25;
    blurred += texture2D(tScene, clamp(vUv - shift * 0.50, vec2(0.001), vec2(0.999))).rgb * 0.20;
    blurred += texture2D(tScene, clamp(vUv - shift, vec2(0.001), vec2(0.999))).rgb * 0.15;
    sceneCol = mix(sceneCol, blurred, smoothstep(0.02, 0.20, speedBlur));
  }
  vec3 col = sceneCol * uExposure;
  if (uAo > 0.0 && textureLod(tDepth, vUv, 0.0).x < 0.999999) {
    float z = zAt(vUv), a = 0.0, c = 0.0, w = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 s = textureLod(tAO, vUv + vec2(float(i), float(j)) * uAoPx, 0.0).rgb;
      float k = max(0.0, 1.0 - abs(s.g - z) / (0.08 * z + 0.05)) + 1e-3; a += s.r * k; c += s.b * k; w += k;
    }
    a /= w; c /= w; if (badF(a)) a = 1.0; if (badF(c)) c = 1.0;
    a = mix(a, 1.0, clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)) * 0.4, 0.0, 0.65));   // sunlit surfaces keep most of their brightness
    col *= mix(1.0, a, uAo * (1.0 - smoothstep(1500.0, 3000.0, z)));
    // Opaque rooms put their contact strength in the HDR target's spare alpha channel (interiorMaterial).
    // Keep the full outdoor response on everything else, including the street seen through a window.
    col *= mix(1.0, c, uContact * sceneSample.a * (1.0 - smoothstep(40.0, 140.0, z)));
  }
  if (uSsr > 0.0 && textureLod(tDepth, vUv, 0.0).x < 0.999999) {   // the mirror, upsampled by depth like the AO
    float z = zAt(vUv); vec3 s = vec3(0.0); float w = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec4 t = textureLod(tSSR, vUv + (vec2(float(i), float(j)) - 0.5) * uSsrPx, 0.0);
      float k = (t.a < ${NOZ} ? max(0.0, 1.0 - abs(t.a - z) / (0.05 * z + 0.03)) : 0.0) + 1e-3;   // off the water: NOZ
      s += t.rgb * k; w += k;
    }
    vec3 m = s / w; if (badV(m)) m = vec3(0.0);   // one bad texel must not blacken the scene
    col += m * uExposure;   // read from the scene before its exposure, as the scene itself above
  }
  if (uBloom > 0.0) col += (texture2D(tB1, vUv).rgb * 0.45 + texture2D(tB2, vUv).rgb * 0.33 + texture2D(tB3, vUv).rgb * 0.22) * uBloom;
  if (uRayMode != 0) {
    vec3 ray = viewRay(vUv);
    float mu = clamp(dot(normalize(ray), uLightView), 0.0, 1.0);
    float phase = smoothstep(0.15, 0.8, mu) * (0.15 + 0.85 / (1.0 + 19.0 * (1.0 - mu)));
    float path = airPath(zAt(vUv) * length(ray));
    float lit = uRayMode == 2 ? rayLight(path) : skyLight();
    // Make individual shafts visible through small gaps without lifting the whole sunlit street.
    float scattered = lit * (1.0 + 1.95 * (1.0 - lit) * (1.0 - lit));
    col += uRayC * (phase * path * scattered);
  }
  col = aces(col);
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 1.06);
  vec2 q = vUv - 0.5; col *= 1.0 - 0.32 * dot(q, q);
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), col));
  col += (h12(gl_FragCoord.xy + uSeed) - 0.5) * (2.0 / 255.0);
  gl_FragColor = vec4(col, 1.0);
}`;
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene();
const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
const fsMat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
const PROJ = new THREE.Vector4(), PXV = new THREE.Vector2(), LIGHT_VIEW = new THREE.Vector3();
const SOFT = /SwiftShader|llvmpipe|Software/i.test(GPU);   // software WebGL: no mirror in the glass, as no city cubes (cityprobe.js)
// scale: the share of the drawing buffer the scene is drawn at (set by the frame rate, see src/game/perf.js); the
// last pass draws it up to the full canvas
const PP = { rt: null, ao: null, ao2: null, ssr: null, bl: [], w: 0, h: 0, msaa: -1, scale: 1 };
let matAO, matAoBlur, matSSR, matBright, matDown, matRays, matFinal;
if (POST) {
  const t = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
  matAO = fsMat(AO_FRAG, { tDepth: t(), uProj: { value: PROJ }, uPx: v2(), uAoRes: { value: 1 }, uLightView: { value: LIGHT_VIEW }, uSunContact: { value: 0 } });
  matAoBlur = fsMat(AO_BLUR_FRAG, { tSrc: t(), uDir: v2() });
  matSSR = fsMat(SSR_FRAG, Object.assign({ tDepth: t(), tScene: t(), uProj: { value: PROJ }, uPx: v2(), uSsrPx: v2(), uShore: t(), uShoreA: { value: new THREE.Vector4() }, uNormal: t(), uTime: U.time, uView: { value: camera.matrixWorldInverse }, uCamPos: { value: new THREE.Vector3() } }, PU, waterSkyU()));
  matBright = fsMat(BRIGHT_FRAG, { tSrc: t(), uPx: v2(), uThresh: { value: 2 }, uExposure: { value: 1 } });
  matDown = fsMat(DOWN_FRAG, { tSrc: t(), uPx: v2() });
  matRays = fsMat(RAY_FRAG, { tDepth: t(), tSun: t(), uProj: { value: PROJ }, uViewToSun: { value: new THREE.Matrix4() } });
  matFinal = fsMat(FINAL_FRAG, { tDepth: t(), uProj: { value: PROJ }, tScene: t(), tAO: t(), tSSR: t(), tB1: t(), tB2: t(), tB3: t(), uAoPx: v2(), uSsrPx: v2(), uExposure: { value: 1 }, uBloom: { value: 0 }, uAo: { value: 0 }, uContact: { value: 0 }, uSsr: { value: 0 }, uSeed: { value: 0 }, uCarSpeed: CAR_SPEED, tRays: t(), uLightView: { value: LIGHT_VIEW }, uRayMode: { value: 0 }, uRayC: { value: new THREE.Color() } });
}
function ppTargets(w, h, msaa) {
  w = Math.max(1, Math.round(w * PP.scale)); h = Math.max(1, Math.round(h * PP.scale));
  if (PP.rt && PP.w === w && PP.h === h && PP.msaa === msaa) return;
  for (const t of [PP.rt, PP.ao, PP.ao2, PP.ssr, ...PP.bl]) if (t) t.dispose();
  PP.w = w; PP.h = h; PP.msaa = msaa;
  const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false };
  PP.rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: Math.max(0, msaa) }, o));
  PP.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  const small = k => new THREE.WebGLRenderTarget(Math.max(1, w >> k), Math.max(1, h >> k), Object.assign({ depthBuffer: false }, o));
  PP.ao = small(1); PP.ao2 = small(1); PP.ssr = small(1); PP.bl = [1, 2, 3, 4].map(small);
}
function fsPass(mat, target) { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
// Avoid visiting hidden objects, batch stand-ins and empty instance pools for the main camera and each shadow pass.
// three walks what is hidden too: it draws nothing of it, yet composes the matrix of every node below it. A bot out of
// sight is a hidden group of some 250 nodes (bones, guns): 32 of them were 8000 matrices a frame, a sixth of the page's
// main thread. An object shown again gets its matrices in the first frame it is drawn in (updateMatrix marks them).
// Rechecked each frame as LOD and pool counts change. As with the mirror pass, the scene graph and parent links stay
// intact outside the synchronous render.
const drawList = [];
function renderCity() {
  const all = scene.children;
  drawList.length = 0;
  for (const o of all) {
    if (!o.visible) continue;
    if (o.isMesh && !o.children.length) {
      if (!o.matrixAutoUpdate && !o.layers.mask) continue;
      if (o.isInstancedMesh && o.count === 0) continue;
    }
    drawList.push(o);
  }
  try { scene.children = drawList; renderer.render(scene, camera); }
  finally { scene.children = all; }
}
function renderFrame() {
  renderer.info.reset();
  updateProbes(camera.position.x, camera.position.z);   // the two nearest city cubes for the water and the glass
  if (!POST) { mirrorPass(0); renderCity(); return; }
  const q = GFX, T = TOD;   // the light of this moment: a fixed time or the running day (lighting.js)
  renderer.getDrawingBufferSize(PXV); ppTargets(PXV.x, PXV.y, q.msaa);
  mirrorPass(MIRROR[q.mirror], PP.w, PP.h, (STATE.started || STATE.warmView) && !SOFT, terrainH);   // the glass of the wall in view: its mirror, drawn before the scene that samples it (src/render/mirror.js)
  renderer.setRenderTarget(PP.rt); renderCity();
  const th = Math.tan(camera.fov * Math.PI / 360); PROJ.set(camera.near, camera.far, th * camera.aspect, th);
  LIGHT_VIEW.copy(LIGHTDIR).transformDirection(camera.matrixWorldInverse);
  if (q.ao) {
    const u = matAO.uniforms; u.tDepth.value = PP.rt.depthTexture; u.uPx.value.set(1 / PP.w, 1 / PP.h); u.uAoRes.value = PP.ao.height;
    u.uSunContact.value = q.shadow ? THREE.MathUtils.smoothstep(sun.intensity / Math.PI, 0.35, 1.5) : 0;
    fsPass(matAO, PP.ao);
    const b = matAoBlur.uniforms;   // the noise of the spiral turns blurred away: across, then down, back into PP.ao
    b.tSrc.value = PP.ao.texture; b.uDir.value.set(1 / PP.ao.width, 0); fsPass(matAoBlur, PP.ao2);
    b.tSrc.value = PP.ao2.texture; b.uDir.value.set(0, 1 / PP.ao.height); fsPass(matAoBlur, PP.ao);
  }
  let ssrOn = false;
  if (q.ssr) {
    const wu = waterSsr();   // the shore field and the ripple map appear while the city is built; till then, no mirror
    if (wu.shoreTex && wu.normal && wu.normal.value) {
      const u = matSSR.uniforms;
      u.tDepth.value = PP.rt.depthTexture; u.tScene.value = PP.rt.texture;
      u.uPx.value.set(1 / PP.w, 1 / PP.h); u.uSsrPx.value.set(1 / PP.ssr.width, 1 / PP.ssr.height);
      u.uShore.value = wu.shoreTex; u.uShoreA.value.copy(wu.shoreA); u.uNormal.value = wu.normal.value;
      u.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);   // uView is camera.matrixWorldInverse itself, brought up to date by the render above
      fsPass(matSSR, PP.ssr); ssrOn = true;
    }
  }
  if (q.bloom) {
    let u = matBright.uniforms; u.tSrc.value = PP.rt.texture; u.uPx.value.set(1 / PP.w, 1 / PP.h); u.uThresh.value = T.thresh; u.uExposure.value = T.exp; fsPass(matBright, PP.bl[0]);
    u = matDown.uniforms; for (let k = 1; k < 4; k++) { u.tSrc.value = PP.bl[k - 1].texture; u.uPx.value.set(1 / PP.bl[k - 1].width, 1 / PP.bl[k - 1].height); fsPass(matDown, PP.bl[k]); }
  }
  const u = matFinal.uniforms;
  u.tScene.value = PP.rt.texture; u.tDepth.value = PP.rt.depthTexture; u.tAO.value = PP.ao.texture; u.tSSR.value = PP.ssr.texture; u.tB1.value = PP.bl[1].texture; u.tB2.value = PP.bl[2].texture; u.tB3.value = PP.bl[3].texture;
  u.uAoPx.value.set(1 / PP.ao.width, 1 / PP.ao.height); u.uSsrPx.value.set(1 / PP.ssr.width, 1 / PP.ssr.height); u.uExposure.value = T.exp; u.uBloom.value = q.bloom ? T.bloom : 0; u.uAo.value = q.ao ? 0.85 : 0; u.uContact.value = q.ao ? 0.9 : 0; u.uSsr.value = ssrOn ? 1 : 0; u.uSeed.value = reduceMotion ? 0 : (clock * 60 % 64);
  // The AO blur has finished with ao2. Use it for the shafts even when AO is off. U.sunCol includes the storm.
  const strength = q.bloom ? T.rays * T.exp * THREE.MathUtils.smoothstep(-LIGHT_VIEW.z, 0.05, 0.45) : 0;
  u.tRays.value = PP.ao2.texture; u.uRayMode.value = 0;
  if (strength * sun.intensity > 0.001) {
    const alt = camera.position.y - terrainH(camera.position.x, camera.position.z);
    const haze = 1 / (1 + 0.06 * Math.max(0, alt - 3));
    u.uRayC.value.copy(U.sunCol.value).multiplyScalar(strength * 0.335 * haze);
    if (q.shadow && sun.shadow.map?.depthTexture) {
      const r = matRays.uniforms;
      r.tSun.value = sun.shadow.map.depthTexture; r.tDepth.value = PP.rt.depthTexture;
      r.uViewToSun.value.multiplyMatrices(sun.shadow.getMatrix(0), camera.matrixWorld);
      fsPass(matRays, PP.ao2); u.uRayMode.value = 2;
    } else u.uRayMode.value = 1;
  }
  fsPass(matFinal, null);
}
/* Compiles the shaders of everything in the scene before the first frame, a slice of about 40 ms at a time with a
   frame between them, so the page stays responsive and the loading bar can follow: one object of each combination of
   material and kind of object (src/render/programs.js combos), into the target the scene is drawn into. Then it waits
   for the browser to finish them (whenReady): asked for and not waited for, the programs were finished by the first
   frame, which stopped the page for 5–13 s. On ANGLE even COMPLETION_STATUS_KHR occasionally blocked for
   the entire queue (30 s with 240 programs). Bound the queue as well as the time spent submitting it. */
const sceneTarget = () => { if (!POST) return; renderer.getDrawingBufferSize(PXV); ppTargets(PXV.x, PXV.y, GFX.msaa); renderer.setRenderTarget(PP.rt); };
// after a step of the build: the programs of what it has drawn, asked for at once
// (src/render/programs.js askEarly); more: groups that join the scene later
const PASSES = POST ? [[matAO, () => PP.ao], [matAoBlur, () => PP.ao2], [matSSR, () => PP.ssr], [matBright, () => PP.bl[0]], [matDown, () => PP.bl[1]], [matRays, () => PP.ao2], [matFinal, () => null]] : [];
function compilePass([m, t]) { fsQuad.material = m; renderer.setRenderTarget(t()); renderer.compile(fsScene, fsCam); renderer.setRenderTarget(null); }
const askShaders = (before, nextFrame, more = []) => askEarly([scene, ...more], before, camera, sceneTarget, nextFrame, PASSES.map(p => () => compilePass(p)));
async function warmUp(report, nextFrame) {
  endEarly();
  const objs = combos(), batch = 12, until = performance.now() + 60000;
  const target = sceneTarget;
  target();
  try { compileShadows(renderer, scene, camera); } finally { renderer.setRenderTarget(null); }
  let ready = renderer.info.programs.length;
  for (let i = 0; i < objs.length;) {
    target();
    try { i = compileSome(objs, i, camera, 40, ready + batch); } finally { renderer.setRenderTarget(null); }
    report(0.9 * i / objs.length); await nextFrame();
    if (renderer.info.programs.length >= ready + batch) {
      await whenReady(null, nextFrame, until - performance.now());
      ready = renderer.info.programs.length;
    }
  }
  // the passes after the scene, each into the kind of target it draws into (the output encoding is part of a program)
  if (POST) { target(); renderer.setRenderTarget(null);
    for (const p of PASSES) compilePass(p); }
  await whenReady(f => report(0.9 + 0.1 * f), nextFrame, until - performance.now());
}
/* The sun shadow is redrawn only when a coarse cell of the camera state changes: the cascades snap their centres to
   their own texel grids (SunLightShadow), so between redraws the maps stay fixed in the world and do not shimmer.
   Coverage grows with the eye's height above the ground — on foot the near cascade keeps street detail, in flight the
   slices stretch so the ground below stays inside them. The last cascade fades to no shadow at the coverage edge.
   The running day turns the light (src/render/lighting.js), and the maps are redrawn as it turns. The shadow of an
   edge h metres above the ground moves on the ground by up to h × angle / sin² of the light's height: a light 44° up
   (noon) moves it twice the angle, a light 10° up thirty times. So the step of the light between redraws is
   texel × sin² / 100 — the shadow of an edge 25 m up moves by under a quarter of a near-cascade texel at a time, and
   the shadows creep with the sun instead of stepping. The step was one for all heights (texel/200): at noon fine, but
   in the morning and the evening a house's shadow jumped by a few texels three times a second — the shadows ticked.
   The redraws are at most 20 a second: on foot at «высокая» (texel ≈ 6 cm) about 3 a second at noon, 6 with the
   sun 30° up and 20 below ~16°, ~2 ms each on an RTX 3050; at «средняя» and in flight the texel is larger and the
   redraws rarer. The cascades' texel grid turns with the light about the eye (src/render/renderer.js), so a redraw
   does not shift the stairs of every edge at once. */
let shadowFar = 0, shadowT = -1e9;
const shadowDir = new THREE.Vector3();   // the light the cascades were last drawn in
function updateSun() {
  sun.position.copy(LIGHTDIR).multiplyScalar(1000);   // the light shines from its position towards the origin
  if (!renderer.shadowMap.enabled) return;
  const texel = 2 * sun.shadow.getCamera(0).right / sun.shadow.mapSize.x, s = Math.max(0.05, LIGHTDIR.y), now = performance.now();
  const turned = TOD.sunI > 0.01 && now - shadowT >= 50 && LIGHTDIR.angleTo(shadowDir) > Math.min(0.0026, texel * s * s / 100);   // no light (the blue dusk) — nothing to redraw
  const alt = Math.max(0, P.y - terrainH(P.x, P.z));
  const far = Math.min(2400, Math.round((360 + alt * 1.8) / 20) * 20);
  const step = far * 0.02;
  const key = Math.round(camera.position.x / step) + ',' + Math.round(camera.position.z / step) + ',' +
    Math.round(camera.rotation.y / 0.05) + ',' + Math.round(camera.rotation.x / 0.08) + ',' +
    Math.round(camera.fov) + ',' + camera.aspect + ',' + Math.round(camera.near * 20) + ',' + Math.round(camera.far / 200) + ',' +
    far + ',' + timeI + ',' + GFX.shadow;
  if (key !== shadowKey || STATE.shadowDirty || turned) {
    shadowKey = key; STATE.shadowDirty = false; shadowDir.copy(LIGHTDIR); shadowT = now;
    if (far !== shadowFar) { shadowFar = far; sun.shadow.camera.far = far; }
    renderer.shadowMap.needsUpdate = true;
  }
}
let shadowKey = ''; STATE.shadowDirty = true;
renderer.shadowMap.autoUpdate = false;
STATE.lodTimer = 0;
function updateLod() {
  const q = GFX, x = camera.position.x, z = camera.position.z, y = Math.max(0, camera.position.y - terrainH(x, z));
  const dist = (x0, z0, s) => { const dx = Math.max(x0 - x, 0, x - x0 - s), dz = Math.max(z0 - z, 0, z - z0 - s); return Math.hypot(dx, dz, y * 0.5); };
  for (const t of tiles.values()) { const v = dist(t.x0, t.z0, TILE) < q.det; for (const m of t.det) m.visible = v; }
  detailLod(x, z, y, q.det * 1.3);   // the details of the other houses, built near only (src/buildings/buildings.js)
  floraLod(x, z, y, q.tree);   // the flowers of the parks: drawn as far as the near trees (src/landmarks/flora.js)
  gardensLod(x, z, y, q.tree + 60, q.det * 1.6);   // the private yards: their small things a little farther than the near trees (src/landmarks/gardens.js)
  worksLod(x, z, y, q.det * 2.2);   // the fences of the industrial grounds, taller, a little farther (src/landmarks/industry.js)
  hedgesLod(x, z, y, q.det * 2.2);   // the hedges as far (src/landmarks/hedges.js)
  fencesLod(x, z, y, q.det * 1.6);   // their fences and gates as far as the rest of the yards (src/landmarks/fences.js)
  interiorLod(x, z, y);   // the insides of the homes, near only (src/buildings/house-draw.js)
  nearLod(x, z, y, q.det);   // LITE: the markings and the lamp posts only near (src/render/near.js)
  // Far-tree impostors fade into the haze and their tiles stop drawing past impFar: at eye level a few hundred tile
  // draws of sub-pixel trees in fog were a large share of the frame (worst on Firefox, slow per draw). The radius
  // grows with height so a flight still sees the forest out to where the haze closes; the shader fades over the last
  // 500 m (uImpFar) so the cull is never a visible pop.
  // A tree tile near the eye shows its trees as models; the impostors are drawn by tiles of 2 × 2 tree tiles
  // (src/world/trees.js), and the shader folds those of a tile shown as models into a point (IMP_U: their keys).
  const impFar = Math.min(q.far, 2600 + y * 6); U.impFar.value = impFar;
  const hiKeys = IMP_U.hi.value; let nHi = 0;
  for (const t of treeTiles.values()) {
    const v = dist(t.x0, t.z0, TTILE) < q.tree; t.near = v;
    if (t.hi.length && t.hi[0].visible !== v) STATE.shadowDirty = true; for (const m of t.hi) m.visible = v;
    if (v) { if (nHi < IMP_HI) hiKeys[nHi++] = t.key; else if (!lodWarned) { lodWarned = true; console.warn('updateLod: more tree tiles near than IMP_HI, their impostors stay'); } }
  }
  IMP_U.n.value = nHi;
  treeNear(x, z, q.tree);   // LITE: the models of the near trees one by one (src/world/trees.js)
  for (const it of impTiles) { let lo = false; if (dist(it.x0, it.z0, ITILE) < impFar) for (const t of it.subs) if (!t.near) { lo = true; break; } it.lo.visible = lo; }
}
let lodWarned = false;

export { PP, askShaders, renderFrame, updateLod, updateSun, warmUp };
