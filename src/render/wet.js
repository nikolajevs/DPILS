import * as THREE from 'three';
import { U } from './renderer.js';
import { COVER_GLSL } from './rain-cover.js';
import { PUDDLE_GLSL } from './puddles.js';
import { COUNT } from './puddle-self.js';
import { DRY, LEVEL, REACH, STREET_ON } from './street-mirror.js';

/* ---------- the wet ground of the storm ----------
   Beyond the wall of the storm it rains (src/game/storm-fx.js), and the ground there is wet: asphalt and paving go
   dark and take a sheen, earth and sand darken, grass a little; near the eye, while the rain falls round it, the drops
   ring the film of water on the hard ground. Under a roof — a bridge, a passage, a shelter, a tree, a bench — the
   ground stays dry: the map of what stands over each point (src/render/rain-cover.js) says where. The wall leaves wet
   ground behind it as the circle shrinks, and when the round is over the city dries in half a minute.
   The ground is otherwise dry and matte on purpose (src/render/materials.js groundMaterial: at eye level the sheen of
   wet patches shimmered and hid the far players), so the storm's sheen is near only: the roughness of the soaked
   ground comes back to the dry one between 30 and 80 m from the eye — far off the wet ground is only darker. The city
   stands in it as in the wet streets of the night (below). All of it hangs on uniforms: the
   programs are the same with and without the storm, nothing recompiles when it comes. */
U.uWet = { value: new THREE.Vector4(0, 0, 1e9, 0) };   // the circle of the storm: middle x, z, radius; how wet beyond it (0…1)
U.uWetRain = { value: 0 };   // the rain falling round the eye (0…1): the rings on the water

// how a ground takes the rain: the share of its colour left when soaked, its roughness then, the rings of the drops
const HARD = [0.6, 0.34, 1], LOOSE = [0.66, 0.72, 0], GRASS = [0.82, 0.8, 0];
const kind = key => (/asph|pave|deck|esplanade|mark/.test(key) ? HARD : /land|lawn|base|pitch/.test(key) ? GRASS : LOOSE);

const WET_PARS = `${COVER_GLSL}
uniform vec4 uWet; uniform float uWetRain; uniform float uWetT;
// the rings of the rain on a wet surface: a grid of 0.5 m cells, each with a drop at a point and a moment of its own
// period; its ring widens over a cell and dies away. The slope of the film of water (∂h/∂x, ∂h/∂z) at p, in metres.
vec2 rainRings(vec2 p, float t) {
  vec2 g = p * 2.0, c = floor(g), s = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 k = c + vec2(float(i), float(j));
    float a = h12(k), b = h12(k + 19.19), e = h12(k + 41.7);
    float ph = fract(t * (0.75 + 0.5 * e) + a);
    vec2 d = g - k - 0.15 - 0.7 * vec2(a, b);
    float r = length(d) + 1e-4, x = r - 1.25 * ph;
    float band = smoothstep(-0.5, -0.2, x) * smoothstep(0.02, -0.12, x);
    s += d / r * (sin(x * 24.0) * band * (1.0 - ph) * (1.0 - ph));
  }
  return s;
}
// how wet the ground is at p (its height y): beyond the wall of the storm, not under a roof
float groundWet(vec2 p, float y) {
  if (uWet.w <= 0.0) return 0.0;
  float k = uWet.w * smoothstep(uWet.z, uWet.z + 10.0, length(p - uWet.xy));
  return k > 0.0 ? k * (1.0 - rainCovered(p, y)) : 0.0;
}
`;   // the newline: three's own shader follows, and it opens with a #define

/* ---------- the streets of the night, wet after the rain ----------
   The hard ground of a street by night holds a film of water between its stones and stands in puddles in its hollows, and the
   city stands in both (the picture of src/render/street-mirror.js):
   - a puddle is a mirror: the picture as it is, a breath of ripples on it, as much of it as water throws back at that
     angle (Fresnel: little at your feet, the most of it farther on). Where the puddles lie is a noise in world metres, a few metres
     across, more of them in some streets than in others, and none on a slope; as the street dries they shrink from their rims, and
     by day a few are left (`pools` of the hour, src/render/lighting.js). A car that goes through sends waves over it and leaves froth
     behind its wheels (src/render/puddles.js): they turn the look as the ripples do, and under froth there is no mirror;
   - the film follows the stones, each of which looks a little its own way: over the sum of them a light is drawn out into a
     streak towards the eye. TAPS looks along that streak, each from a small picture of the mirror (its mipmaps), and near the eye the
     stones of the asphalt themselves turn the look, so the streak breaks into sparks.
   From NEAR to END metres it goes back to the dry matte street, in which a far player is seen best. Only where there is a mirror to
   look into (`mirror` of the quality levels, src/render/lighting.js): without one the streets stay dry. */
const TAPS = 8, NEAR = 36, END = REACH;
const STREET_PARS = `
uniform vec4 uBodies[${COUNT}], uTiles[${COUNT}]; uniform mat4 uBodyM[${COUNT}]; uniform int uBodyCount;
uniform sampler2D tStreet; uniform mat4 uStreetM; uniform vec3 uStreetN; uniform vec4 uStreet; uniform vec2 uDamp;   // uDamp: the film the night has left, the water in the hollows
float gPool = 0.0, gFilm = 0.0, gSheen = 0.0, gFroth = 0.0; vec2 gWave = vec2(0.0);   // the standing water and the film at the fragment, 0…1; how much the film shines; the froth on the water and the slope of its waves
${PUDDLE_GLSL}void streetWater(vec2 p, vec3 nw, float film, float water, float level) {   // nw: the normal of the ground there, in the world
  float n = mStr(texture2D(uMacro, p * 0.0147 + 0.37).g, texture2D(uMacro, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.0061).r, 0.28) + 0.1 * (texture2D(uMacro, p * 0.11).b - 0.5) - level - ${DRY.toFixed(2)} * (1.0 - water);   // the same sum in src/render/street-mirror.js (poolAt)
  gPool = smoothstep(0.008, 0.024, n) * (1.0 - smoothstep(0.025, 0.055, max(length(nw.xz - uStreetN.xz), 0.6 * length(nw.xz)))); 
  float rim = 0.8 * smoothstep(-0.05, 0.0, n) * step(0.001, water); gSheen = film * (0.5 + 0.5 * smoothstep(-0.25, 0.0, n)); gFilm = max(gSheen, rim);   // round a puddle the ground is damp by day too: darker, without shine (with it the rim was a blue stain under a clear sky)
}
bool streetBad(vec3 v) { uvec3 b = floatBitsToUint(v) & 0x7f800000u; return any(equal(b, uvec3(0x7f800000u))); }
vec4 streetSeen(vec4 c, float lod) {   // what the picture shows there; a: 1 inside it, less at its edges
  vec2 uv = c.xy / max(c.w, 1e-3), e = smoothstep(vec2(0.0), vec2(0.035), min(uv, 1.0 - uv));
  vec2 texel = clamp(uv * uStreet.yz, vec2(0.5), uStreet.yz - 0.5);
  vec2 at = texel / vec2(textureSize(tStreet, 0)); vec3 s = textureLod(tStreet, at, lod).rgb;
  // one point that is not a number spoils every smaller picture over it, a block of texels at a time: there the full picture is read, and
  // at the point itself nothing (by the bits: src/render/post.js, BAD_GLSL)
  if (streetBad(s)) { s = textureLod(tStreet, at, 0.0).rgb; if (streetBad(s)) return vec4(0.0); }
  return vec4(s, c.w > 0.0 ? e.x * e.y : 0.0);
}
// Follow the local wave normal to each subject's distance. Resolve overlapping
// silhouettes by distance to the reflected eye, whatever their atlas order.
vec4 bodiesSeen(vec3 p, vec3 r) {
  vec4 seen = vec4(0.0);
  float closest = 1e4;
  vec2 size = vec2(textureSize(tStreet, 0));
  for (int i = 0; i < ${COUNT}; i++) {
    if (i >= uBodyCount) break;
    vec4 obj = uBodies[i], tile = uTiles[i];
    if (obj.w >= closest) continue;
    vec3 delta = p - obj.xyz;
    float height = dot(delta, uStreetN);
    float reach = obj.w + tile.w;
    if (abs(height) > 0.36 || dot(delta, delta) > reach * reach) continue;
    vec4 a = uBodyM[i] * vec4(p - height * uStreetN, 1.0), b = uBodyM[i] * vec4(r, 0.0);
    if (b.w < 0.1 || a.w < 0.01 || a.w > reach) continue;
    vec4 hit = a + b * (max(0.0, obj.w - a.w) / b.w);
    vec2 uv = hit.xy / hit.w;
    if (any(greaterThan(abs(uv - 0.5), vec2(0.5)))) continue;
    vec2 at = tile.xy + clamp(uv * tile.z, 0.5, tile.z - 0.5);
    vec4 sampleBody = textureLod(tStreet, at / size, 0.0);
    if (sampleBody.a <= 0.0 || streetBad(sampleBody.rgb)) continue;
    closest = obj.w;
    seen = sampleBody * (1.0 - smoothstep(0.15, 0.36, abs(height)));
  }
  return seen;
}
float streetFres(float c) { float q = 1.0 - clamp(c, 0.0, 1.0); q *= q; return 0.05 + 0.95 * q * q; }   // a little more than water gives: by the lamps the dry street is brighter than a real one
// ray: from the eye to the point; tilt: the slope of the stones there (and of the rings of the rain); sky: what is over the street, where the picture does not reach
vec3 streetShine(vec3 col, vec3 ray, vec2 stones, vec2 rings, vec3 sky, float t) {
  float d = length(ray), near = 1.0 - smoothstep(${NEAR.toFixed(1)}, ${END.toFixed(1)}, d); if (near <= 0.0) return col;
  vec3 v = ray / d, p = cameraPosition + ray, up = uStreetN; vec2 w = p.xz;
  if (gFilm > 0.0 && gPool < 1.0) {
    vec3 r = reflect(v, up); vec2 to = r.xz / max(length(r.xz), 1e-4); float at = asin(clamp(r.y, 0.0, 1.0));
    float s = mix(0.08, 0.17, smoothstep(3.0, 14.0, d)), mid = at - clamp(2.0 * dot(stones + rings, to), -0.35, 0.35), lo = max(mid - 1.8 * s, 0.012), hi = max(mid + 2.2 * s, lo + 0.05);
    vec4 a = uStreetM * vec4(p + 14.0 * vec3(to * cos(lo), sin(lo)).xzy, 1.0), b = uStreetM * vec4(p + 14.0 * vec3(to * cos(hi), sin(hi)).xzy, 1.0);
    float lod = log2(max(length((b.xy / max(b.w, 1e-3) - a.xy / max(a.w, 1e-3)) * uStreet.yz) / ${TAPS.toFixed(1)}, 1.0)), sum = 0.0; vec3 got = vec3(0.0);
    for (int i = 0; i < ${TAPS}; i++) {
      float k = (float(i) + 0.5) / ${TAPS.toFixed(1)}, e = mix(lo, hi, k), x = (e - mid) / (1.2 * s), g = exp(-x * x); sum += g;
      vec4 q = streetSeen(mix(a, b, k), lod); got += q.rgb * (q.a * g * streetFres(sin(0.5 * (at + e))));
    }
    float take = gSheen * (1.0 - gPool) * near * uStreet.x;
    col += got / max(sum, 1e-3) * take * 1.25;
  }
  if (gPool > 0.0) {
    vec2 rip = 0.0016 * uStreet.w * (sin(dot(w, vec2(7.1, 2.6)) + t * 1.7) * vec2(0.94, 0.34) + sin(dot(w, vec2(-3.9, 10.3)) - t * 2.1) * vec2(-0.35, 0.94) + sin(dot(w, vec2(13.7, -9.4)) + t * 2.9) * vec2(0.82, -0.57)) * (1.0 - smoothstep(8.0, 30.0, d));
    rip += rings + gWave;
    if ((uBootCount > 0 && d < 15.0) || (uShotCount > 0 && d < 32.0)) {
      vec3 crest = vec3(0.0);
      if (uBootCount > 0 && d < 15.0) crest += bootWaves(w) * (1.0 - smoothstep(7.0, 15.0, d));
      if (uShotCount > 0 && d < 32.0) crest += shotWaves(w) * (1.0 - smoothstep(12.0, 32.0, d));
      rip += crest.xy;
      col *= 1.0 + clamp(crest.z, -0.5, 0.85) * gPool;   // light focused on the bottom, most visible looking straight down
      col += sky * (0.12 * dot(crest.xy, crest.xy) + 0.065 * max(0.0, crest.z)) * gPool;
    }
    vec3 n = normalize(up - vec3(rip.x, 0.0, rip.y)), r = reflect(v, n); r.y = max(r.y, 0.01);
    vec4 q = streetSeen(uStreetM * vec4(p + 14.0 * r, 1.0), 0.0); float f = streetFres(-dot(v, n)), k = gPool * near;
    vec3 water = mix(col, mix(sky, q.rgb, q.a * uStreet.x), f);
    if (uBodyCount > 0) {
      vec4 body = bodiesSeen(p, r);
      // The figure screens the bright sky. Keep some light from the bottom
      // and lift detail in the reflected clothes even looking steeply down.
      // Colour is premultiplied by coverage at the edges of the silhouette.
      water += (col * (0.48 * (1.0 - f)) - water) * body.a + body.rgb * mix(0.65, 1.0, f);
    }
    col = mix(col, water, k);
  }
  return col;
}
`;

// the GLSL groundMaterial puts into its shader for the ground of this key: pars (before main), and the colour,
// roughness and normal steps (each after the material's own; gWet is the wetness at the fragment)
function wetGround(key, macro = false) {
  const [dark, rough, ring] = kind(key), street = STREET_ON && ring && macro, level = /pave|esplanade/.test(key) ? `${(LEVEL + 0.04).toFixed(3)} + 0.06 * (1.0 - w.y)` : LEVEL.toFixed(3);   // paving sheds its water better, and dries sooner: a puddle a step across is a blue stain on it by day
  return {
    pars: WET_PARS + (street ? STREET_PARS : ''),
    color: `
      #ifdef USE_FOG
      float gWet = groundWet(vWxz, cameraPosition.y + vFogRay.y);   // vFogRay: from the eye to the point, in the world (renderer.js fog_vertex)
      #else
      float gWet = 0.0;
      #endif
${!street ? `
      diffuseColor.rgb *= 1.0 - ${(1 - dark).toFixed(3)} * gWet;` : `
      { vec2 w = max(uDamp, vec2(gWet)); if (w.y > 0.0) { streetWater(vWxz, normalize(vNormal) * mat3(viewMatrix), w.x, w.y, ${level});
        if (gPool > 0.0 && uRipples.w > 0.0) {   // at the wheel the whole puddle runs past in a moment: the waves are lower then, as the ripples are (uStreet.w)
          vec3 wv = puddleWaves(vWxz); gWave = wv.xy * (1.0 - smoothstep(14.0, 26.0, length(vViewPosition))) * mix(0.45, 1.0, uStreet.w);
          if (wv.z > 0.02) { float b = 0.1 + 0.5 * texture2D(uMacro, vWxz * 0.47).b + 0.35 * texture2D(uMacro, vWxz * 1.7).a; gFroth = smoothstep(b, b + 0.5, wv.z) * gPool; gPool *= 1.0 - 0.7 * gFroth; }
        }
        diffuseColor.rgb *= (1.0 - max(${(1 - dark).toFixed(3)} * gWet, 0.36 * gFilm)) * (1.0 - 0.35 * gPool); if (gFroth > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.36, 0.37), 0.75 * gFroth); } }`}`,
    rough: `
      roughnessFactor = mix(roughnessFactor, ${rough.toFixed(3)}, gWet * (1.0 - smoothstep(30.0, 80.0, length(vViewPosition))));${street ? `
      roughnessFactor = mix(roughnessFactor, 0.9, gPool);` : ''}`,
    normal: ring ? `${street ? `
      if (gPool > 0.0) normal = normalize(mix(normal, mat3(viewMatrix) * uStreetN, gPool));
      vec2 gRing = vec2(0.0);` : ''}
      if (gWet > 0.0 && uWetRain > 0.0) {   // the rings of the drops, near the eye only
        float rk = gWet * uWetRain * (1.0 - smoothstep(10.0, 22.0, length(vViewPosition)));
        if (rk > 0.0) { vec2 rs = rainRings(vWxz, uWetT) * (0.22 * rk); ${street ? 'gRing = rs * 0.5; ' : ''}normal = normalize(normal + mat3(viewMatrix) * vec3(-rs.x, 0.0, -rs.y)); }
      }` : '',
    // before the colour goes out: outgoingLight is all of the light of the ground; stones: GLSL, the slope of its grain in the world
    shine: stones => (street ? `
      #if defined(USE_FOG) && defined(USE_ENVMAP)
      if (gFilm > 0.0) outgoingLight = streetShine(outgoingLight, vFogRay, ${stones}, gRing, getIBLRadiance(geometryViewDir, normal, 0.1), uWetT);
      #endif
` : '')
  };
}
// the storm (src/game/storm-fx.js, each of its frames): its circle, how wet beyond it, the rain round the eye
function setWet(x, z, r, k, rain) { U.uWet.value.set(x, z, r, k); U.uWetRain.value = rain; }
// the uniforms of the wet ground, for the material's onBeforeCompile
function wetUniforms(s) {
  if (STREET_ON) { s.uniforms.uBodies = U.uBodies; s.uniforms.uBodyM = U.uBodyM; s.uniforms.uTiles = U.uTiles; s.uniforms.uBodyCount = U.uBodyCount; }
  if (STREET_ON) { s.uniforms.uBoot = U.uBoot; s.uniforms.uSole = U.uSole; s.uniforms.uBootCount = U.uBootCount; }
  if (STREET_ON) { s.uniforms.uShots = U.uShots; s.uniforms.uShotCount = U.uShotCount; }
  s.uniforms.uWet = U.uWet; s.uniforms.uWetRain = U.uWetRain; s.uniforms.uWetT = U.time;
  if (STREET_ON) { s.uniforms.tStreet = U.tStreet; s.uniforms.uStreetM = U.uStreetM; s.uniforms.uStreetN = U.uStreetN; s.uniforms.uStreet = U.uStreet; s.uniforms.uDamp = U.uDamp; s.uniforms.uRipples = U.uRipples; }
  s.uniforms.tRainCover = U.tRainCover; s.uniforms.uRainCover = U.uRainCover; s.uniforms.uRainCoverY = U.uRainCoverY;
}

export { setWet, wetGround, wetUniforms };
