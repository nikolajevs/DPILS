import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { clock } from '../game/loop.js';
import { GFX, MIRROR, TOD, timeI } from './lighting.js';
import { P } from '../game/player.js';
import { ITILE, impTiles, treesNear } from '../world/trees.js';
import { lampsNear } from '../world/lamps.js';
import { postsLod } from '../world/street-posts.js';
import { tracksNear } from '../world/tracks.js';
import { nearLod } from './near.js';
import { interiorLod } from '../buildings/house-draw.js';
import { hallLod } from '../fortress/halls.js';
import { peteraLod } from '../petera/inside.js';
import { ledusLod } from '../ledus/inside.js';
import { spwLod } from '../speedway/rooms.js';
import { unityLod } from '../unity/house.js';
import { shopLod } from '../buildings/shop-draw.js';
import { fuelLod } from '../landmarks/fuel.js';
import { serviceLod } from '../landmarks/service.js';
import { benchLod } from '../landmarks/bench.js';
import { floraLod } from '../landmarks/flora.js';
import { gardensLod } from '../landmarks/gardens.js';
import { fencesLod } from '../landmarks/fences.js';
import { borderLod } from '../landmarks/border.js';
import { worksLod } from '../landmarks/industry.js';
import { hedgesLod } from '../landmarks/hedges.js';
import { tiles } from '../buildings/walls.js';
import { detailLod } from '../buildings/buildings.js';
import { terrainH, sky } from '../world/terrain.js';
import { AREAS, onRoad } from '../world/data.js';
import { walkH } from '../world/walkgrid.js';
import { pip } from '../core/util.js';
import { CAR_SPEED, GPU, LIGHTDIR, POST, U, VIEW, camera, renderer, scene, sun, terrUniforms } from './renderer.js';
import { AIR_GLSL, AIR_ON, airCompile, airMaterials, airOff, airPass } from './air.js';
import { PU, updateProbes } from './cityprobe.js';
import { mirrorPass } from './mirror.js';
import { puddlePasses, puddlesFrame } from './puddles.js';
import { STREET_ON, streetMirror } from './street-mirror.js';
import { matCarry } from './street-carry.js';
import { lookIn } from './culling.js';
import { OCC, hiddenBox, occFrame } from './occlusion.js';
import { wheelGround } from '../world/road-surface.js';
import { awake } from './awake.js';
import { look, offScreen, unseen } from './out-of-view.js';
import { goNow, sent } from './first-draw.js';
import { KEPT, into, offer, settle, start } from './kept.js';
import { syncBatches } from './batch.js';
import { ORDER, depthOf, dropDepth, orderFrame } from './order.js';
import { cloudsReady } from './clouds.js';
import { askCover } from './rain-cover.js';
import { DOME, domeAsk, domeTick } from './cloud-dome.js';
import { MIST_GLSL, MIST_ON, mistMaterials, mistPass } from './mist.js';
import { SMOKE_GLSL } from './smoke-fog.mjs';
import { PART, part } from './parts.js';
import { unitsFrame } from './units.js';
import { sunReach, updateMaps } from './sun-cascades.js';
import { askEarly, combos, compileShadows, compileSome, endEarly, whenReady } from './programs.js';
import { EDGE_FRAG, FILM_GLSL, GLOW_DOWN_FRAG, GLOW_IN_FRAG, GLOW_UP_FRAG, GRADE_GLSL, UPSCALE_FRAG, VEIL, filmOf } from './film.js';
import { LITE, TOUCH } from './device.js';
import { MET, WATER_SURFACE, waterDepthOn, waterSsr } from '../world/water.js';
import { WAVE_TEX, wavesFrame } from '../world/waves.js';
import { GRASS, grassFrame } from '../world/grass.js';
import { litterFrame } from '../world/litter.js';
import { HAZE } from '../game/fire.js';
import { TILE, reduceMotion } from '../core/env.js';

/* ---------- HDR post-processing: ambient occlusion from depth, the mirror of the water, the sun shafts ----------
   The film (the curve and the grade), the glow and the last pass over the finished picture: src/render/film.js. */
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
uniform highp sampler2D tHalf; uniform vec2 uPx; uniform float uAoRes; varying vec2 vUv;
uniform vec3 uLightView; uniform vec3 uUp; uniform float uSunContact;
uniform highp sampler2DShadow tSun; uniform mat4 uViewToSun;
#define NS 12
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// the point seen at uv, from the depth at half the size (HALF_FRAG); w: a blade of grass, too thin and too many to shade what is beside them tap by tap
vec4 tapAt(vec2 uv) {
  ivec2 i = min(ivec2(max(uv, 0.0) * 0.5 / uPx), textureSize(tHalf, 0) - 1); float s = texelFetch(tHalf, i, 0).x, z = abs(s);
  return vec4(((vec2(2 * i) + 0.5) * uPx * 2.0 - 1.0) * uProj.zw * z, z, s < 0.0 ? 1.0 : 0.0);
}
vec3 posT(vec2 uv) { return tapAt(uv).xyz; }
/* What lies under a point hides from it no more than the light has counted already: the lower half of the surroundings
   is the ground as the sun falls on it (surroundings, src/render/lighting.js). Without this every wall, step and kerb
   stood in the shade on a black foot, dark three times over, once by each of the spirals below, for the pavement that
   in truth throws the light up. A quarter stays: the crease itself. */
float under(vec3 v, float vv) { return 1.0 - 0.75 * clamp(-2.5 * dot(v, uUp) * inversesqrt(vv + 1e-4), 0.0, 1.0); }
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
    vec4 tap = tapAt(uv); vec3 delta = tap.xyz - q;
    if (delta.z < -0.005 && dot(n, delta) > 0.004 && tap.w < 0.5) {
      // The visible face of a planter can be its whole width in front of the point touched by the ray.
      hit = max(hit, (1.0 - t * t * t) * (1.0 - smoothstep(0.46, 1.15, -delta.z)));
    }
  }
  if (hit <= 0.0) return 0.0;
  // Only what the near map (the left half of the atlas, src/render/sun-cascades.js) leaves in the sun: the ground beside
  // a kerb already lay in its shadow, was darkened a second time, and a black band ran along the shady side of every street.
  vec3 s = (uViewToSun * vec4(vec3(p.xy, -p.z) + (vec3(n.xy, -n.z) + uLightView) * 0.02, 1.0)).xyz;
  if (all(greaterThan(s, vec3(0.002))) && all(lessThan(s, vec3(0.498, 0.998, 1.0)))) hit *= texture(tSun, s);
  return hit * uSunContact * smoothstep(0.02, 0.18, facing) * (1.0 - smoothstep(10.0, 26.0, p.z));
}
void main() {
  vec2 uv0 = (floor(vUv / uPx - 0.5 + 1e-3) + 0.5) * uPx;
  if (textureLod(tDepth, uv0, 0.0).x >= 0.999999) { gl_FragColor = vec4(1.0, ${NOZ}, 1.0, 0.0); return; }
  vec3 P = posAt(uv0), P0 = P;
  vec3 l = posAt(uv0 - vec2(uPx.x, 0.0)), r = posAt(uv0 + vec2(uPx.x, 0.0)), dn = posAt(uv0 - vec2(0.0, uPx.y)), up = posAt(uv0 + vec2(0.0, uPx.y));
  vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(dn.z - P.z) < abs(up.z - P.z) ? P - dn : up - P;
  vec3 cn = cross(dy, dx); float cl = length(cn); vec3 n = cl > 1e-12 ? cn / cl : vec3(0.0, 0.0, -1.0);
  P = posT(uv0);   // the ground where it is seen (HALF_FRAG); the foot of a wall that goes on under it is ground there
  if (P.z < P0.z * 0.999 && dot(n, uUp) < 0.8) n = uUp;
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
      sum += f * f * f * max((dot(v, n) - 0.004 * P.z - 0.015) / (vv + 0.02), 0.0) * under(v, vv);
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
      sumM += f * f * f * max((dot(v, n) - 0.003 * P.z - 0.01) / sqrt(vv + 0.01), 0.0) * under(v, vv);
    }
    aoM = max(0.0, 1.0 - sumM * 2.0 / (8.0 * Rm * Rm * Rm * Rm * Rm * Rm));
    if (badF(aoM) || !(aoM >= 0.0)) aoM = 1.0;
  }
  ao *= 0.25 + 0.75 * aoM;
  // contact shadows: a second, tight spiral (35 cm) that darkens the seams where geometry meets — wall bases, curbs,
  // props on the ground. The cascaded sun map cannot resolve such small occluders, so this carries the contact detail.
  // Its tap term is a cosine too (≤ 1): over |v|² a single tap on the face of a kerb took all the light, and with 0, 1 or 2
  // of the eight falling on it the foot of the kerb was ragged.
  float contact = 1.0, Rc = 0.35, grass = 0.0;   // grass: the share of the blades round here, the final pass lets both shades go by it
  float rPixC = min(Rc / (P.z * uProj.w) * 0.5 * uAoRes, 0.1 * uAoRes);
  if (rPixC > 0.75) {
    float phiC = ign(gl_FragCoord.xy + 17.0) * 6.2831853, sumC = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + 0.5) / 8.0, ang = float(i) * 2.3999632 + phiC;
      vec2 uv = uv0 + vec2(cos(ang), sin(ang)) * (sqrt(a) * rPixC) * uPx * 2.0; vec4 tap = tapAt(uv); if (tap.w > 0.5) { grass += 0.3; continue; }
      vec3 v = tap.xyz - P;
      float vv = dot(v, v), f = max(Rc * Rc - vv, 0.0);
      sumC += f * f * f * max((dot(v, n) - 0.002 * P.z - 0.006) / sqrt(vv + 0.002), 0.0) * under(v, vv);
    }
    contact = max(0.0, 1.0 - sumC * 2.5 / (8.0 * Rc * Rc * Rc * Rc * Rc * Rc));
    if (badF(contact) || !(contact >= 0.0)) contact = 1.0;
  }
  contact *= 1.0 - 0.7 * sunContact(P, n);   // what the shade of the map takes from sunlit asphalt
  gl_FragColor = vec4(ao, P0.z, contact, tapAt(uv0).w > 0.5 ? 1.0 : min(grass, 1.0));
}`;
/* The distance of the picture's points at half the size, one of each 2 × 2 (the one the AO is worked out for), less than 0 for
   a blade of grass (its alpha in the scene, −1: src/world/grass.js; a blade that takes one, two or three of the four
   samples of a pixel leaves 0.5, 0 or −0.5 there. Taken for solid things, those threw dark blots on the lawns by the ray to
   the sun). The spirals and the ray to the sun read some thirty points a pixel, all over a circle that turns from pixel to
   pixel: out of the full depth, 7 MB, and the scene beside it, 14 MB, nearly every read went to the memory of the card. Here
   all they ask for is 1.7 MB and lies in its cache: 1.5–2.2 ms a frame became 1.0–1.3 on an RTX 3050 at 1920 × 912
   (2026-12-27), with the same shades.
   onGround: no layer of the ground writes depth, only a grid that lies 0.15–0.5 m under what is seen (terrainDepth in
   src/world/ground.js). To the shade passes a kerb of 15 cm was a wall of half a metre, with a black band 30 cm wide along
   its foot. What lies under the terrain and is seen all the same is ground: such a point goes back along its ray up to the
   terrain, or to the slab of a sidewalk, which says in the alpha how high it lies (1 + rise: groundMaterial). The lift
   fades out where the ground is cut deeper than that (a road under a bridge) and beyond 60–90 m. */
const HALF_FRAG = `#include <common>
uniform highp sampler2D tDepth; uniform highp sampler2D tScene; uniform vec4 uProj; uniform float uGrass; uniform vec2 uPx; uniform mat4 uView; uniform vec3 uCamPos;
float onGround(float z, float a) {
  if (z > 90.0 || a < 0.98) return z;
  vec2 q = ((floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx * 2.0 - 1.0) * uProj.zw;
  vec3 d = vec3(q, -1.0) * mat3(uView);   // the way of the ray a metre into the view
  if (d.y > -0.02) return z;
  vec2 w = uCamPos.xz + d.xz * (z + 0.3 / d.y);
  float h = clamp(a - 1.0, 0.0, 0.4), up = terrainH(w) + h - uCamPos.y - d.y * z;   // how far under the ground the depth lies
  up *= smoothstep(0.0, 0.02, up) * (1.0 - smoothstep(0.6, 0.9, up)) * (1.0 - smoothstep(60.0, 90.0, z));
  return max(z + up / d.y, 0.3 * z);
}
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy) * 2; float z = uProj.x * uProj.y / (uProj.y - texelFetch(tDepth, i, 0).x * (uProj.y - uProj.x));
  float a = texelFetch(tScene, i, 0).a;
  bool blade = uGrass > 0.5 && (a < 0.0 || abs(abs(a - 0.25) - 0.25) < 0.03);
  gl_FragColor = vec4(blade ? -z : onGround(z, a), 0.0, 0.0, 1.0);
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
  float a = c.r, w = 1.0, k5 = c.b, w5 = 1.0, g = c.a;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    float fi = float(i);
    vec4 t = textureLod(tSrc, vUv + uDir * fi, 0.0);
    float qe = q0 + sq * fi;
    float k = qe > 0.0 && t.g < ${NOZ} ? exp(-fi * fi / 8.0) * max(0.0, 1.0 - abs(t.g - 1.0 / qe) / tol) : 0.0;
    a += t.r * k; g += t.a * k; w += k;
    if (abs(i) <= 2) { k5 += t.b * k; w5 += k; }
  }
  gl_FragColor = vec4(a / w, c.g, k5 / w5, g / w);
}`;
/* Screen-space reflections for the water. No extra geometry pass: the mask is rebuilt from the depth buffer alone —
   a flat normal near the terrain where the shore field says water stands. The ripples, the Fresnel and the roughness
   are the water's own (WATER_SURFACE in src/world/water.js). What the ray meets is not laid over the picture here: the
   water takes it in the next frame, in place of its sky and of the static city cube (MET in src/world/water.js), and
   keeps those where the ray leaves the screen. rgb: the colour met times how surely, alpha: 1 + how surely, less than
   1: no water there. A target just cleared (alpha 1) thus mirrors nothing, not black.
   The ground does not mirror: the damp-asphalt puddles shimmered at eye level and hid the far players. Half the
   resolution, faded at the screen edge and with the ray's distance; «низкая»/«минимум» skip it (GFX.ssr, lighting.js).
   The camera is the city's, in uView and uCamPos: the pass itself is drawn by fsCam, an orthographic camera at the
   origin, so the viewMatrix and cameraPosition three.js gives a shader here are the identity and zero. With them the
   world point of a pixel landed far from where it is, the terrain and the shore field were read there, and the mask
   of the water almost never held: the mirror showed nothing at all.
   The pass runs at half the size: like the AO it stands on the centre of one texel of the full depth (uv0). Read on the
   border of two, a neighbour could be the very texel of the centre, the surface stood on edge there and was no water:
   rows of bright gaps across every mirrored tree. */
const SSR_FRAG = `${DEPTH_GLSL}
#include <common>
uniform mat4 uView; uniform vec3 uCamPos;   // the city camera's view matrix and position (not fsCam's)
uniform sampler2D tScene; uniform sampler2D uShore;
uniform vec4 uShoreA; uniform vec2 uPx; uniform vec2 uSsrPx; uniform float uTime;
varying vec2 vUv;
${WATER_SURFACE}
const float FAR = 420.0; const int STEPS = 32;   // FAR: how far a ray goes, metres
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 viewN(vec2 uv, vec3 P) {
  vec3 l = posAt(uv - vec2(uPx.x, 0.0)), r = posAt(uv + vec2(uPx.x, 0.0)), dn = posAt(uv - vec2(0.0, uPx.y)), up = posAt(uv + vec2(0.0, uPx.y));
  vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(dn.z - P.z) < abs(up.z - P.z) ? P - dn : up - P;
  vec3 cn = cross(dy, dx); float cl = length(cn); return cl > 1e-12 ? cn / cl : vec3(0.0, 0.0, -1.0);
}
/* The steps are even on the screen, from the water to where the ray ends or leaves the frame (1/z runs evenly along it).
   They grew by a quarter each in metres: on the far bank a step was 30 m, whether it fell on a tree or on a gap between
   the leaves was chance, and another chance in the next frame.
   ry: how fast the ray rises (the world y of R). No hit counts till the ray stands h0 over the water: the surface it
   starts on is a plane at a grazing angle, its depth steps a long way from one texel to the next, and the nearest
   texel put the ray "behind" the water itself — the river mirrored its own glints in white specks all over. h0 grows
   with the distance, as those steps do; what stands lower than that over the water mirrors into the waterline.
   A hit may lie behind the depth by as much as the ray moved in depth over its last step. The sky between two things
   does not stop the ray, and one that ends in the sky mirrors the sky it sees, with all that hangs in the air and
   writes no depth: the wall of the storm stood in the river in shreds, only where a tree happened to be behind it. */
vec4 march(vec2 uv0, vec3 P, vec3 R, float ry, float rough) {
  float end = R.z < 0.0 ? min(FAR, (P.z - 0.1) / -R.z) : FAR; vec3 E = P + R * end;
  vec2 d = E.xy / (E.z * uProj.zw) * 0.5 + 0.5 - uv0, room = mix(uv0, 1.0 - uv0, step(0.0, d)) / max(abs(d), 1e-6);
  float cut = min(1.0, min(room.x, room.y)), ia = 1.0 / P.z, ib = 1.0 / E.z, h0 = 0.2 + P.z * 0.002;
  float j = ign(gl_FragCoord.xy), s0 = 0.0, s1 = 0.0, pz = P.z, t = 0.0; bool hit = false, sky = false;
  for (int i = 0; i < STEPS; i++) {
    s1 = cut * (float(i) + j) / float(STEPS);
    float z = 1.0 / mix(ia, ib, s1); t = s1 * end * ib * z;
    vec2 uv = uv0 + d * s1; sky = textureLod(tDepth, uv, 0.0).x >= 0.999999;
    float dz = z - zAt(uv);
    if (!sky && t * ry > h0 && dz > 0.02 + t * 0.002 && dz < max(0.5, abs(z - pz) + t * 0.03)) { hit = true; break; }   // behind the surface, but not through it
    s0 = s1; pz = z;
  }
  if (hit) {
    for (int k = 0; k < 5; k++) { float m = (s0 + s1) * 0.5; if (1.0 / mix(ia, ib, m) > zAt(uv0 + d * m)) s1 = m; else s0 = m; }
    t = s1 * end * ib / mix(ia, ib, s1);
  } else if (sky) { s1 = cut; t = FAR; }
  else return vec4(0.0);
  /* At the top and the bottom the mirror fades out before the edge. At the sides only as far as the ray went aside:
     it mostly runs straight up the screen, and the water at the very side mirrors what stands over it there. One that
     leaves by the side with the sky behind it keeps the sky of the edge: it changes little from there on. */
  vec2 uv = uv0 + d * s1, e = smoothstep(vec2(0.0), vec2(clamp(2.0 * abs(uv.x - uv0.x), 0.004, 0.10), 0.10), min(uv, 1.0 - uv));
  float conf = e.y * (hit ? e.x * (1.0 - smoothstep(FAR * 0.55, FAR, t)) : 1.0);
  // the ripples too small to be drawn smear the mirror up and down, the farther the thing stands behind the water the
  // more: a pillar runs down the river in one long streak. The disc of the sun is cut off: the water has its own glints
  float sm = min(16.0, 1.0 + rough * t / (t + P.z) / uProj.w * 0.9 / uSsrPx.y), sum = 0.0; vec3 c = vec3(0.0);
  for (int i = -3; i <= 3; i++) {
    vec3 q = textureLod(tScene, uv + vec2(0.0, float(i) * 0.65 * sm * uSsrPx.y), 0.0).rgb; if (badV(q)) continue;
    float k = exp(-0.22 * float(i * i)); c += min(q, vec3(4.0)) * k; sum += k;
  }
  return sum > 0.0 ? vec4(c / sum, 1.0) * conf : vec4(0.0);
}
void main() {
  gl_FragColor = vec4(0.0);   // no water here
  vec2 uv0 = (floor(vUv / uPx - 0.5 + 1e-3) + 0.5) * uPx;
  if (textureLod(tDepth, uv0, 0.0).x >= 0.999999) return;
  vec3 P = posAt(uv0);
  vec3 n = viewN(uv0, P);
  vec3 nw = normalize(vec3(n.x, n.y, -n.z) * mat3(uView));
  if (nw.y < 0.6) return;   // the mirror lies flat: water, not walls, roofs or boats' sides
  vec3 w = uCamPos + vec3(P.x, P.y, -P.z) * mat3(uView);
  float shore = outline(uShore, uShoreA, w.xz);
  if (shore < 0.3 || w.y - terrainH(w.xz) > 1.2) return;   // the depth of water is its surface: waterDepth in src/world/water.js; dry ground mirrors nothing
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  vec3 Vw = normalize(uCamPos - w), wn; float F, rough;
  surface(w.xz, Vw, waterline(w.xz, shore, 1.0), 0.0, wn, F, rough);
  if (F < 0.03) return;   // seen from high above (a flight), the water mirrors next to nothing: no march
  vec3 Rw = reflect(-Vw, wn); Rw.y = abs(Rw.y);
  vec3 rv = mat3(uView) * Rw;
  gl_FragColor += march(uv0, P, normalize(vec3(rv.xy, -rv.z)), max(Rw.y, 0.02), rough) * smoothstep(0.03, 0.06, F);
}`;
/* A ray meets a leaf or misses it, a ripple turns it up or down: one texel of the mirror says «tree», the next «sky», and
   they change places with every step of the eye. A small blur, across and then down, makes of them how much of each. */
const MET_BLUR_FRAG = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  gl_FragColor = textureLod(tSrc, vUv, 0.0);
  if (gl_FragColor.a < 1.0) return;
  vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -2; i <= 2; i++) { vec4 t = textureLod(tSrc, vUv + uDir * float(i), 0.0); float k = t.a < 1.0 ? 0.0 : exp(-0.62 * float(i * i)); s += t * k; w += k; }
  gl_FragColor = s / w;
}`;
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
${SMOKE_GLSL}
uniform mat4 uView; uniform vec3 uCamPos;
uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tGlow;
uniform vec2 uAoPx; uniform float uExposure; uniform float uBloom; uniform float uAo; uniform float uContact; uniform float uSeed; uniform float uCarSpeed;
uniform sampler2D tRays; uniform vec3 uLightView; uniform vec3 uRayC; uniform int uRayMode;
uniform vec4 uHaze; uniform vec2 uHazeZT;
uniform vec3 uFilm; uniform float uSat; uniform float uLeaf; uniform vec3 uShade; uniform vec3 uLight; uniform float uLuma;
varying vec2 vUv;
${FILM_GLSL}${GRADE_GLSL}${AIR_ON ? AIR_GLSL : ''}${MIST_GLSL}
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
// the air shimmering over burning fuel (src/game/fire.js HAZE): uHaze is the middle of it on the screen, its half size in
// screen heights and how far it bends; uHazeZT its distance and the time. Nothing nearer than the fire is bent.
vec2 hazeUv() {
  vec2 d = (vUv - uHaze.xy) * vec2(uProj.z / uProj.w, 1.0) / uHaze.z; d.y *= 0.7;
  float m = 1.0 - smoothstep(0.15, 1.0, length(d));
  if (m <= 0.0 || zAt(vUv) < uHazeZT.x) return vUv;
  float t = uHazeZT.y; vec2 p = d * 8.0 - vec2(0.0, t * 4.6);
  vec2 w = vec2(sin(p.y * 2.3 + 1.7 * sin(p.x * 1.9 + t * 1.3)) + 0.6 * sin(p.y * 5.1 - p.x * 3.7), 0.7 * sin(p.x * 2.9 + p.y * 1.7 + 1.3 * sin(p.y * 2.1)));
  return vUv + w * (m * uHaze.w);
}
void main() {
  vec4 sceneSample = texture2D(tScene, uHaze.w > 0.0 ? hazeUv() : vUv);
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
  // what a smoke screen hides (src/render/smoke-fog.mjs): the shades and the mirror below read the depth of what stands
  // behind it, and drew the outline of a man on the white
  float smk = 0.0;
  if (uSmoke[0].w > 0.5) { vec3 v = viewRay(vUv); float l = length(v); smk = 1.0 - exp(-smokeLay(uCamPos, (v / l) * mat3(uView), min(zAt(vUv) * l, 1e4))); }
  if (uAo > 0.0 && textureLod(tDepth, vUv, 0.0).x < 0.999999) {
    float z = zAt(vUv), a = 0.0, c = 0.0, g = 0.0, w = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec4 s = textureLod(tAO, vUv + vec2(float(i), float(j)) * uAoPx, 0.0);
      float k = max(0.0, 1.0 - abs(s.g - z) / (0.08 * z + 0.05)) + 1e-3; a += s.r * k; c += s.b * k; g += s.a * k; w += k;
    }
    a /= w; c /= w; g = max(g / w, clamp(-sceneSample.a, 0.0, 1.0)); if (badF(a)) a = 1.0; if (badF(c)) c = 1.0;
    a = mix(a, 1.0, clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)) * 0.4, 0.0, 0.65));   // sunlit surfaces keep most of their brightness
    a = mix(a, 1.0, max(0.85 * g, smk)); c = mix(c, 1.0, max(g, smk));   // in the grass: its blades are dark at the root themselves, and these passes make of them blots
    // light that reaches a corner has been thrown about its own walls: red comes back from brick, green from leaves, so
    // the corner keeps the colour of the surface instead of a grey smear (the many bounces of Jimenez et al., fitted
    // over the albedo; the hue of the pixel stands for the albedo here)
    vec3 alb = col * (0.62 / max(max(col.r, max(col.g, col.b)), 1e-4));
    vec3 bounced = max(vec3(a), ((a * (2.0404 * alb - 0.3324) + (0.6417 - 4.7951 * alb)) * a + (2.7552 * alb + 0.6903)) * a);
    col *= mix(vec3(1.0), bounced, uAo * (1.0 - smoothstep(1500.0, 3000.0, z)));
    // Opaque rooms put their contact strength in the HDR target's spare alpha channel (interiorMaterial).
    // Keep the full outdoor response on everything else, including the street seen through a window.
    col *= mix(1.0, c, uContact * min(abs(sceneSample.a), 1.0) * (1.0 - smoothstep(40.0, 140.0, z)));
  }
${MIST_ON ? '  if (uMistPx.z > 0.0) { vec2 m = mistAt(zAt(vUv)) * (1.0 - smk); col = col * (1.0 - m.g) + (uMistSky * m.g + uMistSun * m.r) * uExposure; }   // the mist over the water (mist.js)\n' : ''}  if (uBloom > 0.0) col = col * (1.0 - uBloom * ${VEIL}) + texture2D(tGlow, vUv).rgb * uBloom;
  if (uRayMode != 0) {
    vec3 ray = viewRay(vUv);
    float mu = clamp(dot(normalize(ray), uLightView), 0.0, 1.0);
    float phase = smoothstep(0.15, 0.8, mu) * (0.15 + 0.85 / (1.0 + 19.0 * (1.0 - mu)));
    float path = airPath(zAt(vUv) * length(ray)) * (1.0 - smk);
    float lit = uRayMode == 2 ? rayLight(path) : skyLight();
    // Make individual shafts visible through small gaps without lifting the whole sunlit street.
    float scattered = lit * (1.0 + 1.95 * (1.0 - lit) * (1.0 - lit));
    col += uRayC * (phase * path * scattered);
  }
${AIR_ON ? '  if (uAirPx.z > 0.0) col += airLight(zAt(vUv)) * (uExposure * (1.0 - smk));   // the lamps, the headlights and the torches in the air (air.js)\n' : ''}  vec2 q = vUv - 0.5; col *= 1.0 - 0.32 * dot(q, q);   // the corners of the lens: of its light, so a lamp there stays white
  col = toScreen(grade(film(col, uFilm), uShade, uLight, uSat, uLeaf));
  col += (h12(gl_FragCoord.xy + uSeed) - 0.5) * (2.0 / 255.0);
  gl_FragColor = vec4(col, mix(1.0, dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114)), uLuma));   // the brightness for the last pass
}`;
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene();
const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
const fsMat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
const PROJ = new THREE.Vector4(), LIGHT_VIEW = new THREE.Vector3(), HZ = new THREE.Vector3();
const SOFT = /SwiftShader|llvmpipe|Software/i.test(GPU);   // software WebGL: no mirror in the glass, as no city cubes (cityprobe.js)
// All targets stay at the scene's resolution or below. Only the last pass goes to the larger canvas.
const PP = { rt: null, half: null, ao: null, ao2: null, ssr: null, air: null, air2: null, mist: null, pic: null, smooth: null, end: null, bl: [], w: 0, h: 0, msaa: -1 };
let matHalf, matAO, matAoBlur, matSSR, matMetBlur, matGlowIn, matGlowDown, matGlowUp, matRays, matFinal, matEdge, matUpscale, matsAir = [];
if (POST) {
  const t = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
  matHalf = fsMat(HALF_FRAG, { tDepth: t(), tScene: t(), uProj: { value: PROJ }, uGrass: { value: 0 }, uPx: v2(), uView: { value: camera.matrixWorldInverse }, uCamPos: { value: new THREE.Vector3() } });
  terrUniforms(matHalf);
  matAO = fsMat(AO_FRAG, { tDepth: t(), tHalf: t(), uProj: { value: PROJ }, uPx: v2(), uAoRes: { value: 1 }, uLightView: { value: LIGHT_VIEW }, uUp: { value: new THREE.Vector3() }, uSunContact: { value: 0 }, tSun: t(), uViewToSun: { value: new THREE.Matrix4() } });
  matAoBlur = fsMat(AO_BLUR_FRAG, { tSrc: t(), uDir: v2() });
  matSSR = fsMat(SSR_FRAG, { tDepth: t(), tScene: t(), uProj: { value: PROJ }, uPx: v2(), uSsrPx: v2(), uShore: t(), uShoreA: { value: new THREE.Vector4() }, uWaves: WAVE_TEX, uTime: U.time, uView: { value: camera.matrixWorldInverse }, uCamPos: { value: new THREE.Vector3() } });
  matMetBlur = fsMat(MET_BLUR_FRAG, { tSrc: t(), uDir: v2() });
  matGlowIn = fsMat(GLOW_IN_FRAG, { tSrc: t(), uPx: v2(), uThresh: { value: 2 }, uExposure: { value: 1 } });
  matGlowDown = fsMat(GLOW_DOWN_FRAG, { tSrc: t(), uPx: v2() });
  matGlowUp = fsMat(GLOW_UP_FRAG, { tSrc: t(), uPx: v2(), uMix: { value: 0.62 } }); matGlowUp.transparent = true;
  matRays = fsMat(RAY_FRAG, { tDepth: t(), tSun: t(), uProj: { value: PROJ }, uViewToSun: { value: new THREE.Matrix4() } });
  matFinal = fsMat(FINAL_FRAG, { tDepth: t(), uProj: { value: PROJ }, tScene: t(), tAO: t(), tGlow: t(), uAoPx: v2(), uExposure: { value: 1 }, uBloom: { value: 0 }, uAo: { value: 0 }, uContact: { value: 0 }, uSeed: { value: 0 }, uCarSpeed: CAR_SPEED, tRays: t(), uLightView: { value: LIGHT_VIEW }, uRayMode: { value: 0 }, uRayC: { value: new THREE.Color() },
    uSmoke: U.smoke, uView: { value: camera.matrixWorldInverse }, uCamPos: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector4() }, uHazeZT: { value: new THREE.Vector2() }, uFilm: { value: new THREE.Vector3() }, uSat: { value: 1 }, uLeaf: { value: 0 }, uShade: { value: new THREE.Vector3(1, 1, 1) }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uLuma: { value: 0 }, tAir: t(), uAirPx: { value: new THREE.Vector3() }, tMist: t(), uMistPx: { value: new THREE.Vector3() }, uMistSky: { value: new THREE.Vector3() }, uMistSun: U.sunCol });
  matEdge = fsMat(EDGE_FRAG, { tSrc: t(), uPx: v2(), uSharp: { value: 0.12 } });
  matsAir = [...airMaterials(DEPTH_GLSL, PROJ, fsMat), ...mistMaterials(DEPTH_GLSL, PROJ, fsMat)];
  if (TOUCH) matUpscale = fsMat(UPSCALE_FRAG, { tSrc: t(), uPx: v2() });
}
function ppTargets() {
  const { w, h, upscale } = VIEW, { msaa, edge } = GFX;
  const changed = !PP.rt || PP.w !== w || PP.h !== h || PP.msaa !== msaa;
  // Only the combination of FXAA and enlargement needs a second 8-bit picture.
  if (PP.smooth && (changed || !edge || !upscale)) { PP.smooth.dispose(); PP.smooth = null; }
  if (changed) allocateTargets(w, h, msaa);
  if (edge && upscale && !PP.smooth) PP.smooth = PP.pic.clone();
  PP.end = edge || upscale ? PP.pic : null;
}
function allocateTargets(w, h, msaa) {
  for (const t of [PP.rt, PP.half, PP.ao, PP.ao2, PP.ssr, PP.air, PP.air2, PP.mist, PP.pic, ...PP.bl]) if (t) t.dispose();
  PP.w = w; PP.h = h; PP.msaa = msaa; met = false;
  const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false };
  PP.rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: Math.max(0, msaa) }, o, { stencilBuffer: ORDER.able, resolveStencilBuffer: false }));
  PP.rt.depthTexture = depthOf(w, h);
  const small = k => new THREE.WebGLRenderTarget(Math.max(1, w >> k), Math.max(1, h >> k), Object.assign({ depthBuffer: false }, o));
  PP.half = new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  PP.ao = small(1); PP.ao2 = small(1); PP.ssr = small(1); PP.bl = [2, 3, 4, 5, 6].map(small);
  if (AIR_ON) { PP.air = small(2); PP.air2 = small(2); }
  if (MIST_ON) PP.mist = small(2);
  PP.pic = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });   // the finished picture, 8 bits, for the last pass (EDGE_FRAG)
}
function fsPass(mat, target) { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
// Avoid visiting hidden objects, batch stand-ins and empty instance pools for the main camera and each shadow pass.
// three walks what is hidden too: it draws nothing of it, yet composes the matrix of every node below it. A bot out of
// sight is a hidden group of some 250 nodes (bones, guns): 32 of them were 8000 matrices a frame, a sixth of the page's
// main thread. An object shown again gets its matrices in the first frame it is drawn in (updateMatrix marks them).
// Rechecked each frame as LOD and pool counts change. As with the mirror pass, the scene graph and parent links stay
// intact outside the synchronous render.
// What stands still in the city is not walked at all while the view holds (src/render/kept.js): it joins the list of the draws
// once three has made it. The shadows are drawn next, and they take in what the eye does not see: from casters.
const drawList = [], casters = [];
function forEye(o, keep) { if (!keep || !offer(o)) drawList.push(o); }
function renderCity() {
  const all = scene.children, keep = KEPT.able && !KEPT.off;
  drawList.length = casters.length = 0; look(); if (LITE) lookIn();   // what the houses hide from the eye is left out (src/render/occlusion.js, openings.mjs)
  if (keep) { syncBatches(); start(); }
  for (const o of awake(all)) {   // what batches and tiles draw instead is not even looked at (src/render/awake.js)
    if (!o.visible) continue;
    if (o.isMesh && !o.children.length) {
      if (!o.matrixAutoUpdate && !o.layers.mask) continue;
      if (o.isInstancedMesh && o.count === 0) continue;
    }
    if (unseen(o)) { if (o.userData.placed) o.updateMatrixWorld(); continue; }   // src/render/out-of-view.js
    if (offScreen(o)) { o.updateMatrixWorld(); continue; }
    casters.push(o);
    if (keep && o.userData.spread) { for (const c of o.children) if (c.visible) forEye(c, keep); } else forEye(o, keep);
  }
  if (keep) settle();
  orderFrame(keep ? opaque => { into(opaque); scene.children = casters; } : null, waterSsr());   // what covers the most is drawn first (src/render/order.js)
  goNow(drawList);   // what has been built unseen, to the video card (src/render/first-draw.js)
  try { scene.children = drawList; OCC.main = true; renderer.render(scene, camera); }
  finally { scene.children = all; OCC.main = false; sent(); }
}
/* What the rays of the water met stays for the next frame, with the camera that saw it: the water finds its own points in
   it, so a turn of the head moves nothing. Not after a frame without the pass, nor after a jump (a respawn, another
   player's eyes): one frame then mirrors the sky and the cubes. */
const metAt = new THREE.Vector3(), eyeAt = new THREE.Vector3(), TO_UV = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
let met = false;
function metOn(ssr) { const on = met && ssr && eyeAt.setFromMatrixPosition(camera.matrixWorld).distanceTo(metAt) < 5; met = false; return on ? 1 : 0; }
function metKeep() {
  met = true; metAt.setFromMatrixPosition(camera.matrixWorld);
  MET.tMet.value = PP.ssr.texture; MET.uMetPx.value.set(1 / PP.ssr.width, 1 / PP.ssr.height, 0);
  MET.uMetM.value.copy(TO_UV).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
}
// what the mirror of the wet street asks of the city; hard: asphalt or paving there
let squares = null;
const CITY = { sky, terrainH, awake, occ: OCC, hiddenBox, wheelGround, hard: (x, z) => onRoad(x, z, 12) || walkH(x, z) > 0 || (squares ||= AREAS.filter(a => a.cls === 12)).some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.rings[0])) };
function renderFrame() {
  renderer.info.reset(); unitsFrame();   // a picture many materials share keeps its place (src/render/units.js)
  cloudsReady();   // the clouds have drifted on (src/render/clouds.js)
  if (DOME) domeTick(sky.material.uniforms.uCover.value);
  updateProbes(camera.position.x, camera.position.z);   // the two nearest city cubes for the water and the glass
  wavesFrame(!GFX.ssr);   // the ripples of the water for this moment (src/world/waves.js)
  waterDepthOn(!!(GFX.ssr || GFX.ao || GFX.bloom));   // the mirror, the shade in the corners and the glare of the sun read it
  occFrame();   // what the houses hide from the eye: asked by renderCity and by the mirror of the street
  if (!POST) { mirrorPass(0); renderCity(); return; }
  const q = GFX, T = TOD;   // the light of this moment: a fixed time or the running day (lighting.js)
  ppTargets();
  part(PART.mirror);
  mirrorPass(MIRROR[q.mirror], PP.w, PP.h, (STATE.started || STATE.warmView) && !SOFT, terrainH);   // the glass of the wall in view: its mirror, drawn before the scene that samples it (src/render/mirror.js)
  puddlesFrame();   // the waves of the puddles: they go into that picture (src/render/puddles.js)
  streetMirror(MIRROR[q.mirror], PP.w, PP.h, STATE.started || STATE.warmView, T.wet, T.pools, CITY);   // the wet street of the night: the city in it (src/render/street-mirror.js)
  part(PART.grass); grassFrame(q.grass); litterFrame(q.grass);
  part(PART.pick); MET.uMetPx.value.z = metOn(q.ssr); renderer.setRenderTarget(PP.rt); renderCity(); MET.uMetPx.value.z = 0; part(PART.effects);
  if (TOUCH && !q.ao && !q.ssr && !q.bloom && !(HAZE.k > 0.02) && !PP.rt.samples) dropDepth();   // no pass after this one reads it
  const th = Math.tan(camera.fov * Math.PI / 360); PROJ.set(camera.near, camera.far, th * camera.aspect, th);
  LIGHT_VIEW.copy(LIGHTDIR).transformDirection(camera.matrixWorldInverse);
  if (q.ao) {
    const d = matHalf.uniforms; d.tDepth.value = PP.rt.depthTexture; d.tScene.value = PP.rt.texture; d.uGrass.value = GRASS.tiles ? 1 : 0; d.uPx.value.set(1 / PP.w, 1 / PP.h); d.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
    fsPass(matHalf, PP.half);
    const u = matAO.uniforms; u.tDepth.value = PP.rt.depthTexture; u.tHalf.value = PP.half.texture; u.uPx.value.set(1 / PP.w, 1 / PP.h); u.uAoRes.value = PP.ao.height;
    { const m = camera.matrixWorldInverse.elements; u.uUp.value.set(m[4], m[5], -m[6]); }   // in these passes +z points into the scene
    const map = q.shadow && sun.shadow.map?.depthTexture;
    if (map) { u.tSun.value = map; u.uViewToSun.value.multiplyMatrices(sun.shadow.getMatrix(0), camera.matrixWorld); }
    u.uSunContact.value = map ? THREE.MathUtils.smoothstep(sun.intensity / Math.PI, 0.35, 1.5) : 0;
    fsPass(matAO, PP.ao);
    const b = matAoBlur.uniforms;   // the noise of the spiral turns blurred away: across, then down, back into PP.ao
    b.tSrc.value = PP.ao.texture; b.uDir.value.set(1 / PP.ao.width, 0); fsPass(matAoBlur, PP.ao2);
    b.tSrc.value = PP.ao2.texture; b.uDir.value.set(0, 1 / PP.ao.height); fsPass(matAoBlur, PP.ao);
  }
  if (q.ssr) {
    const wu = waterSsr();   // the shore field appears while the city is built; till then, no mirror
    if (wu.shoreTex) {
      const u = matSSR.uniforms;
      u.tDepth.value = PP.rt.depthTexture; u.tScene.value = PP.rt.texture;
      u.uPx.value.set(1 / PP.w, 1 / PP.h); u.uSsrPx.value.set(1 / PP.ssr.width, 1 / PP.ssr.height);
      u.uShore.value = wu.shoreTex; u.uShoreA.value.copy(wu.shoreA);
      u.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);   // uView is camera.matrixWorldInverse itself, brought up to date by the render above
      fsPass(matSSR, PP.ssr);
      const b = matMetBlur.uniforms;
      b.tSrc.value = PP.ssr.texture; b.uDir.value.set(1 / PP.ssr.width, 0); fsPass(matMetBlur, PP.ao2);
      b.tSrc.value = PP.ao2.texture; b.uDir.value.set(0, 1 / PP.ssr.height); fsPass(matMetBlur, PP.ssr);
      metKeep();
    }
  }
  if (q.bloom) {
    const from = (u, t) => { u.tSrc.value = t.texture; u.uPx.value.set(1 / t.width, 1 / t.height); }, n = PP.bl.length;
    const g = matGlowIn.uniforms; from(g, PP.rt); g.uThresh.value = T.thresh; g.uExposure.value = T.exp; fsPass(matGlowIn, PP.bl[0]);
    for (let k = 1; k < n; k++) { from(matGlowDown.uniforms, PP.bl[k - 1]); fsPass(matGlowDown, PP.bl[k]); }
    renderer.autoClear = false;   // each level laid over the finer one
    for (let k = n - 1; k > 0; k--) { from(matGlowUp.uniforms, PP.bl[k]); fsPass(matGlowUp, PP.bl[k - 1]); }
    renderer.autoClear = true;
  }
  const u = matFinal.uniforms; u.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
  u.tScene.value = PP.rt.texture; u.tDepth.value = PP.rt.depthTexture; u.tAO.value = PP.ao.texture; u.tGlow.value = PP.bl[0].texture;
  u.uAoPx.value.set(1 / PP.ao.width, 1 / PP.ao.height); u.uExposure.value = T.exp; u.uBloom.value = q.bloom ? T.bloom : 0; u.uAo.value = q.ao ? 0.85 : 0; u.uContact.value = q.ao ? 0.9 : 0; u.uSeed.value = reduceMotion ? 0 : (clock * 60 % 64);
  filmOf(T.con, u.uFilm.value); u.uSat.value = T.sat; u.uLeaf.value = T.leaf; u.uShade.value.fromArray(T.shade); u.uLight.value.fromArray(T.light); u.uLuma.value = q.edge ? 1 : 0;
  // the hot air over a fire: seen within 60 m, weaker with the distance
  u.uHaze.value.w = 0;
  if (HAZE.k > 0.02 && !reduceMotion) {
    HZ.set(HAZE.x, HAZE.y, HAZE.z).applyMatrix4(camera.matrixWorldInverse); const z = -HZ.z;
    if (z > 1 && z < 60) { u.uHaze.value.set(0.5 + 0.5 * HZ.x / (z * PROJ.z), 0.5 + 0.5 * HZ.y / (z * PROJ.w), 0.5 * HAZE.r / (z * PROJ.w), Math.min(0.0019, 0.015 / z) * HAZE.k * (1 - z / 60)); u.uHazeZT.value.set(Math.max(1.2, z - HAZE.r), clock % 600); }
  }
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
  if (MIST_ON) { const on = mistPass(q.bloom ? T.mist : 0, PP.rt.depthTexture, PP.mist, PP.air2, waterSsr(), fsPass, fsMat); u.tMist.value = PP.mist.texture; u.uMistPx.value.set(1 / PP.mist.width, 1 / PP.mist.height, on ? 1 : 0);
    const a = T.c.hor, b = T.c.top; u.uMistSky.value.set(0.45 * a.r + 0.35 * b.r, 0.45 * a.g + 0.35 * b.g, 0.45 * a.b + 0.35 * b.b); }
  if (AIR_ON) { const on = q.bloom ? airPass(PP.rt.depthTexture, PP.air, PP.air2, fsPass, 1) : airOff(); u.tAir.value = PP.air.texture; u.uAirPx.value.set(1 / PP.air.width, 1 / PP.air.height, on ? 1 : 0); }
  fsPass(matFinal, PP.end);   // onto the screen, or into PP.pic for the last pass
  if (!PP.end) return;
  if (q.edge) {
    const e = matEdge.uniforms; e.tSrc.value = PP.pic.texture; e.uPx.value.set(1 / PP.w, 1 / PP.h);
    fsPass(matEdge, PP.smooth);
  }
  if (VIEW.upscale) {
    const s = matUpscale.uniforms; s.tSrc.value = (PP.smooth || PP.pic).texture; s.uPx.value.set(1 / PP.w, 1 / PP.h);
    fsPass(matUpscale, null);
  }
}
/* Compiles the shaders of everything in the scene before the first frame, a slice of about 40 ms at a time with a
   frame between them, so the page stays responsive and the loading bar can follow: one object of each combination of
   material and kind of object (src/render/programs.js combos), into the target the scene is drawn into. Then it waits
   for the browser to finish them (whenReady): asked for and not waited for, the programs were finished by the first
   frame, which stopped the page for 5–13 s. On ANGLE even COMPLETION_STATUS_KHR occasionally blocked for
   the entire queue (30 s with 240 programs). Bound the queue as well as the time spent submitting it. */
const sceneTarget = () => { if (!POST) return; ppTargets(); renderer.setRenderTarget(PP.rt); };
// after a step of the build: the programs of what it has drawn, asked for at once
// (src/render/programs.js askEarly); more: groups that join the scene later
/* The passes, each with the target it draws into and the setting that turns it on. A phone at «низкая» draws
   none of them but matFinal, and it compiles its programs one after another: there only those in use are asked for. One that
   the player turns on in the settings is compiled by its first frame. */
const PASSES = POST ? [[matHalf, () => PP.half, 'ao'], [matAO, () => PP.ao, 'ao'], [matAoBlur, () => PP.ao2, 'ao'], [matSSR, () => PP.ssr, 'ssr'], [matMetBlur, () => PP.ao2, 'ssr'], [matGlowIn, () => PP.bl[0], 'bloom'], [matGlowDown, () => PP.bl[1], 'bloom'], [matGlowUp, () => PP.bl[0], 'bloom'],
  [matRays, () => PP.ao2, 'shadow'], [matFinal, () => PP.end], [matEdge, () => PP.smooth, 'edge']] : [];
if (matUpscale) PASSES.push([matUpscale, () => null]);
for (const m of matsAir) PASSES.push([m, () => PP.air, 'bloom']);
PASSES.push(...puddlePasses()); if (STREET_ON) PASSES.push([matCarry, () => PP.rt, 'mirror']);
function compilePass([m, t, on]) { if (TOUCH && on && !GFX[on]) return; fsQuad.material = m; renderer.setRenderTarget(t()); renderer.compile(fsScene, fsCam); renderer.setRenderTarget(null); }
const askShaders = (before, nextFrame, roots) => askEarly(roots, before, camera, sceneTarget, nextFrame, [domeAsk, ...PASSES.map(p => () => compilePass(p))]);
async function warmUp(report, nextFrame, only) {
  endEarly();
  const objs = combos(only), batch = 12, until = performance.now() + 60000;
  const target = sceneTarget;
  target();
  try { compileShadows(renderer, scene, camera, only); } finally { renderer.setRenderTarget(null); }
  if (!only) askCover();   // the map of the roofs over the rain of a storm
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
    for (const p of PASSES) compilePass(p);
    airCompile(PP.air); domeAsk(); }
  await whenReady(f => report(0.9 + 0.1 * f), nextFrame, until - performance.now());
}
/* The sun's shadow maps for the frame to come (src/render/sun-cascades.js). Their reach grows with the eye's height
   above the ground: on foot the near map keeps street detail, in flight they stretch so the ground below stays inside.
   They stretch in steps of a fifth, and back only a good way below the step up. Another reach is another texel, and with it
   the edges of all shadows and the light on every crown are cut anew: with steps of 20 m, one for every 11 m of height
   over the ground, a climbing flight, or a level one over uneven ground, redrew both maps so a few times a second. */
const reachOf = k => Math.min(2400, Math.round(18 * 1.2 ** k) * 20);
let sunStep = 0;
let shadowKey = ''; STATE.shadowDirty = true;
renderer.shadowMap.autoUpdate = false;
function updateSun() {
  sun.position.copy(LIGHTDIR).multiplyScalar(1000);   // the light shines from its position towards the origin
  if (!renderer.shadowMap.enabled) return;
  const alt = Math.max(0, P.y - terrainH(P.x, P.z)), want = 360 + 1.8 * alt;
  while (want > 1.1 * reachOf(sunStep) && sunStep < 11) sunStep++;
  while (sunStep > 0 && want < 1.03 * reachOf(sunStep - 1)) sunStep--;   // 1.03: on foot it is the first
  const far = reachOf(sunStep);
  const key = timeI + ',' + GFX.shadow, all = STATE.shadowDirty || key !== shadowKey;
  shadowKey = key; STATE.shadowDirty = false;
  updateMaps(far, alt, LIGHTDIR, TOD.sunI > 0.01, all);   // no light (the blue dusk): its turning shows nothing
}
STATE.lodTimer = 0;
function updateLod() {
  const q = GFX, x = camera.position.x, z = camera.position.z, y = Math.max(0, camera.position.y - terrainH(x, z));
  const dist = (x0, z0, s) => { const dx = Math.max(x0 - x, 0, x - x0 - s), dz = Math.max(z0 - z, 0, z - z0 - s); return Math.hypot(dx, dz, y * 0.5); };
  for (const t of tiles.values()) { const v = dist(t.x0, t.z0, TILE) < q.det; for (const m of t.det) m.visible = v; }
  detailLod(x, z, y, q.det * 1.3);   // the details of the other houses, built near only (src/buildings/buildings.js)
  benchLod(x, z, y, q.det);
  floraLod(x, z, y, q.tree);   // the flowers of the parks: drawn as far as the near trees (src/landmarks/flora.js)
  gardensLod(x, z, y, q.tree + 60, q.det * 1.6);   // the private yards: their small things a little farther than the near trees (src/landmarks/gardens.js)
  worksLod(x, z, y, q.det * 2.2);   // the fences of the industrial grounds, taller, a little farther (src/landmarks/industry.js)
  hedgesLod(x, z, y, q.det * 2.2);   // the hedges as far (src/landmarks/hedges.js)
  fencesLod(x, z, y, q.det * 1.6);   // their fences and gates as far as the rest of the yards (src/landmarks/fences.js)
  borderLod(x, z, y, q.det);   // the quarantine round the city: its posts and its fence (src/landmarks/border.js)
  interiorLod(x, z, y);   // the insides of the homes, near only (src/buildings/house-draw.js)
  hallLod(x, z, y);   // and the halls of the arsenals (src/fortress/halls.js)
  shopLod(x, z, y);   // the shops (src/buildings/shop-draw.js)
  unityLod(x, z, y);   // the rooms of Vienības nams (src/unity/house.js)
  peteraLod(x, z, y);   // the church of St Peter from within (src/petera/inside.js)
  ledusLod(x, z, y);   // the ice hall from within (src/ledus/inside.js)
  spwLod(x, z, y);   // the rooms of the stadium Lokomotīve (src/speedway/rooms.js)
  fuelLod(x, z, y);   // the shops and the small things of the filling stations (src/landmarks/fuel.js)
  serviceLod(x, z, y);   // the insides of the car services (src/landmarks/service-room.js)
  nearLod(x, z, y, q.det);   // LITE: the markings and the lamp posts only near (src/render/near.js)
  postsLod(x, z, y, q.det);   // the signs, the lamps of the parks, the flagpoles (src/world/street-posts.js)
  lampsNear(x, z, y);   // the full models of the lamps round the eye (src/world/lamps.js)
  tracksNear(x, z, y);   // the sleepers of the tracks (src/world/tracks.js)
  // Far-tree impostors fade into the haze and their tiles stop drawing past impFar: at eye level a few hundred tile
  // draws of sub-pixel trees in fog were a large share of the frame (worst on Firefox, slow per draw). The radius
  // grows with height so a flight still sees the forest out to where the haze closes; the shader fades over the last
  // 500 m (uImpFar) so the cull is never a visible pop.
  const impFar = Math.min(q.far, 2600 + y * 6); U.impFar.value = impFar;
  for (const it of impTiles) it.lo.visible = dist(it.x0, it.z0, ITILE) < impFar;
  treesNear(x, z, y, q.tree, renderer.shadowMap.enabled ? Math.min(900, sunReach() + 30) : 0);   // the trees round the eye, one by one, as models (src/world/trees.js)
}

export { PP, askShaders, renderFrame, updateLod, updateSun, warmUp };
