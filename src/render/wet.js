import * as THREE from 'three';
import { U } from './renderer.js';
import { COVER_GLSL } from './rain-cover.js';

/* ---------- the wet ground of the storm ----------
   Beyond the wall of the storm it rains (src/game/storm-fx.js), and the ground there is wet: asphalt and paving go
   dark and take a sheen, earth and sand darken, grass a little; near the eye, while the rain falls round it, the drops
   ring the film of water on the hard ground. Under a roof — a bridge, a passage, a shelter, a tree, a bench — the
   ground stays dry: the map of what stands over each point (src/render/rain-cover.js) says where. The wall leaves wet
   ground behind it as the circle shrinks, and when the round is over the city dries in half a minute.
   The ground is otherwise dry and matte on purpose (src/render/materials.js groundMaterial: at eye level the sheen of
   wet patches shimmered and hid the far players), so the storm's sheen is near only: the roughness of the soaked
   ground comes back to the dry one between 30 and 80 m from the eye — far off the wet ground is only darker — and no
   screen-space mirror is added (the SSR of src/render/post.js stays on the water). All of it hangs on uniforms: the
   programs are the same with and without the storm, nothing recompiles when it comes. */
U.uWet = { value: new THREE.Vector4(0, 0, 1e9, 0) };   // the circle of the storm: middle x, z, radius; how wet beyond it (0…1)
U.uWetRain = { value: 0 };   // the rain falling round the eye (0…1): the rings on the water

// how a ground takes the rain: the share of its colour left when soaked, its roughness then, the rings of the drops
const HARD = [0.6, 0.34, 1], LOOSE = [0.66, 0.72, 0], GRASS = [0.82, 0.8, 0];
const kind = key => (/asph|pave|deck|esplanade|marks/.test(key) ? HARD : /land|lawn|base|pitch/.test(key) ? GRASS : LOOSE);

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

// the GLSL groundMaterial puts into its shader for the ground of this key: pars (before main), and the colour,
// roughness and normal steps (each after the material's own; gWet is the wetness at the fragment)
function wetGround(key) {
  const [dark, rough, ring] = kind(key);
  return {
    pars: WET_PARS,
    color: `
      #ifdef USE_FOG
      float gWet = groundWet(vWxz, cameraPosition.y + vFogRay.y);   // vFogRay: from the eye to the point, in the world (renderer.js fog_vertex)
      #else
      float gWet = 0.0;
      #endif
      diffuseColor.rgb *= 1.0 - ${(1 - dark).toFixed(3)} * gWet;`,
    rough: `
      roughnessFactor = mix(roughnessFactor, ${rough.toFixed(3)}, gWet * (1.0 - smoothstep(30.0, 80.0, length(vViewPosition))));`,
    normal: ring ? `
      if (gWet > 0.0 && uWetRain > 0.0) {   // the rings of the drops, near the eye only
        float rk = gWet * uWetRain * (1.0 - smoothstep(10.0, 22.0, length(vViewPosition)));
        if (rk > 0.0) { vec2 rs = rainRings(vWxz, uWetT) * (0.22 * rk); normal = normalize(normal + mat3(viewMatrix) * vec3(-rs.x, 0.0, -rs.y)); }
      }` : ''
  };
}
// the storm (src/game/storm-fx.js, each of its frames): its circle, how wet beyond it, the rain round the eye
function setWet(x, z, r, k, rain) { U.uWet.value.set(x, z, r, k); U.uWetRain.value = rain; }
// the uniforms of the wet ground, for the material's onBeforeCompile
function wetUniforms(s) {
  s.uniforms.uWet = U.uWet; s.uniforms.uWetRain = U.uWetRain; s.uniforms.uWetT = U.time;
  s.uniforms.tRainCover = U.tRainCover; s.uniforms.uRainCover = U.uRainCover; s.uniforms.uRainCoverY = U.uRainCoverY;
}

export { setWet, wetGround, wetUniforms };
