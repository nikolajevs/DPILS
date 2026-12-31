import * as THREE from 'three';
import { EDGE_FOG } from './edge-fog.mjs';
import { SMOKE_GLSL, smokeTable } from './smoke-fog.mjs';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { $, progress } from '../core/env.js';
import { FLOAT_RT, LITE } from './device.js';
import { countMemory } from './vram.js';
import { FILM_GLSL, filmOf } from './film.js';

/* ---------- renderer & scene ---------- */
// Colours stay as the city was tuned under three.js r128, before it managed colour spaces: hex values and vertex
// colours are taken as they are (the shaders make vertex colours linear themselves, see SRGB_COLOR_VERTEX), canvas
// textures are marked sRGB and the output is sRGB. Light intensities are multiplied by π where they are set (see
// setTime): three.js no longer scales them by π itself.
THREE.ColorManagement.enabled = false;
const canvas = $('view');
// The HDR pipeline (scene → float target → ambient occlusion, bloom, tone mapping) needs WebGL 2 with float render targets
// (asked of the probe context of src/render/device.js); without them the scene is drawn straight to the screen as before.
const POST = FLOAT_RT;
// Pixels of the scene before the optional enlargement of the finished picture. The mirror, LOD and
// post-processing use these dimensions even if the canvas has more pixels.
const VIEW = { w: 1, h: 1, upscale: false };
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !POST, powerPreference: 'high-performance' }); }
catch (e) { progress.textContent = 'Браузер не смог запустить 3D-графику (WebGL).'; throw new Error('the city cannot be built'); }
countMemory(renderer.getContext());   // the memory of the video card, for the panel of F3 (vram.js)
renderer.outputColorSpace = THREE.SRGBColorSpace;
if (!POST) {   // no last pass here: every material puts its light through the film itself, at one contrast for all hours
  const f = filmOf(1.4, {}), none = 'vec3 CustomToneMapping( vec3 color ) { return color; }', src = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!src.includes(none)) throw new Error('Tone mapping shader changed (three.js update?)');
  THREE.ShaderChunk.tonemapping_pars_fragment = src.replace(none, `${FILM_GLSL}vec3 CustomToneMapping( vec3 color ) { return film( color * toneMappingExposure, vec3( ${f.x.toFixed(6)}, ${f.y.toFixed(6)}, ${f.z.toFixed(6)} ) ); }`);
}
renderer.toneMapping = POST ? THREE.NoToneMapping : THREE.CustomToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
const GL2 = true, MAXTEX = renderer.capabilities.maxTextureSize, ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
let GPU = ''; try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); if (e) GPU = String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL) || ''); } catch (e) {}
// a weak video card (fewer drops of the storm's rain, src/game/storm-fx.js): the built-in Intel graphics and the touch
// screens as src/render/device.js tells them (LITE, its override included), the GPUs of phones, the software renderers
const WEAK_GPU = LITE || /Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(GPU);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 1e-4, 3000);     // .near carries the haze density, .far the distance where the world fades out
const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 3200);
camera.rotation.order = 'YXZ';
const LIGHTDIR = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();   // towards the sun (or the moon)
/* The sun is a SunLight (three r18x): two shadow maps in one atlas, a near one at full detail and a far one for the
   distance, blended where they meet, each on its own texel grid and culled separately, so building edges stay crisp
   instead of one map stretched over the whole city. What the maps cover and when they are drawn: src/render/sun-cascades.js.
   The light has no target: it shines from its position towards the origin, so the position only carries the direction. */
const sun = new SunLight(0xffffff, 3 * Math.PI); scene.add(sun);
sun.position.copy(LIGHTDIR).multiplyScalar(1000);
sun.shadow.radius = 1;
/* Sun only: a separable tent fixed in the shadow map. The rotating Vogel disk left a screen-door pattern
   on window projections and on long shadows at sunset. At subtexel offset f the 1:2:1 filter has weights
   (1-f, 2-f, 1+f, f). Pair adjacent taps with hardware PCF: four lookups for the whole 2D filter. */
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const fn = 'float getSunShadow(', call = 'float cascadeShadow = getShadow(';
  if (!src.includes(fn) || !src.includes(call)) throw new Error('Sun shadow shader changed (three.js update?)');
  /* SUN_SOFT, metres, set by a shader for the leaves of the trees (src/world/tree-material.js): the mean of the map over a disc
     so wide instead, always at the same points of it. The tent is 20 cm wide: on a crown it falls on one leaf or beside it. */
  const DISC = [0.5, 1].flatMap((r, i) => [0, 1, 2].map(k => { const a = (k / 3 + i / 6 + 0.04) * Math.PI * 2; return `vec2(${(r * Math.cos(a)).toFixed(3)}, ${(r * Math.sin(a)).toFixed(3)})`; }));
  THREE.ShaderChunk.shadowmap_pars_fragment = src.replace(call, `
        #ifdef SUN_SOFT
        sunPerM = sunLightShadow.shadowMapSize.y / (2.0 * cascade.w);
        #endif
        float cascadeShadow = sunTent(`).replace(fn, `
    #if defined(SHADOWMAP_TYPE_PCF) && !defined(USE_REVERSED_DEPTH_BUFFER)
    #ifdef SUN_SOFT
    float sunPerM = 1.0;   // texels of the map to a metre
    #endif
    float sunTent(sampler2DShadow atlas, vec2 size, float strength, float bias, float radius, vec4 coord) {
      vec3 p = coord.xyz / coord.w;
      p.z += bias;
      if (p.z > 1.0 || any(greaterThan(abs(p.xy - 0.5), vec2(0.5)))) return 1.0;
      #ifdef SUN_SOFT
      if (SUN_SOFT > 0.0) {
        vec2 r = SUN_SOFT * sunPerM / size;
        return mix(1.0, (${DISC.map(d => `texture(atlas, vec3(p.xy + r * ${d}, p.z))`).join('\n          + ')}) / ${DISC.length.toFixed(1)}, strength);
      }
      #endif
      vec2 grid = p.xy * size - 0.5, base = floor(grid) + 0.5, f = fract(grid);
      vec2 a = 3.0 - 2.0 * f, b = 4.0 - a;
      vec2 lo = (base - (1.0 - f) / a) / size, hi = (base + 1.0 + f / b) / size;
      float s = a.y * (a.x * texture(atlas, vec3(lo, p.z)) + b.x * texture(atlas, vec3(hi.x, lo.y, p.z)))
              + b.y * (a.x * texture(atlas, vec3(lo.x, hi.y, p.z)) + b.x * texture(atlas, vec3(hi, p.z)));
      return mix(1.0, s / 16.0, strength);
    }
    #else
    #define sunTent getShadow
    #endif
    ${fn}`);
}
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.15 * Math.PI); scene.add(hemi);
// uniforms shared by many materials
const CAR_SPEED = { value: 0 };
const U = { night: { value: 0 }, lit: { value: 0 }, time: { value: 0 }, sunDir: { value: LIGHTDIR }, fogGlow: { value: new THREE.Color(0, 0, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, impFar: { value: 2600 }, mirFade: { value: new THREE.Vector2(0, 0) }, shape: { value: 0 }, smoke: { value: smokeTable() }, air: { value: 0 } };   // air: 1 while the light of the lamps, the cars and the torches is drawn in the air (src/render/air.js); impFar: where the far-tree impostors fade out and their tiles stop drawing (src/render/post.js updateLod); mirFade: where the frame of the glass mirror fades out (src/render/mirror.js), 0 0 in every other pass; shape: 1 while the crowns of the trees leave their shape alone (src/render/order.js)

/* Aerial perspective instead of the stock linear fog: haze that thins with height, takes the colour of the sky at the
   horizon and glows towards the sun; near the far plane it closes completely so the edge of the world never shows. */
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float fogDepth; varying vec3 vFogRay;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n fogDepth = -mvPosition.z; vFogRay = mvPosition.xyz * mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; uniform vec3 uFogGlow; uniform vec3 uFogSun; uniform vec2 uMirFade; varying float fogDepth; varying vec3 vFogRay;\n' + EDGE_FOG + '\n' + SMOKE_GLSL + '\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogD = length(vFogRay); vec3 fogR = vFogRay / max(fogD, 1e-3);
  float fogT = fogR.y * fogD / 340.0;
  float fogI = fogNear * exp(-max(cameraPosition.y, 0.0) / 340.0) * fogD * (abs(fogT) > 0.01 ? (1.0 - exp(-fogT)) / fogT : 1.0 - 0.5 * fogT);
  float fogQ = fogD / fogFar; fogQ *= fogQ;
  float fogFactor = 1.0 - exp(-fogI - 5.0 * fogQ * fogQ * fogQ - edgeFog(fogR, fogD));   // edgeFog: the bank of fog behind the quarantine post (edge-fog.mjs)
  float fogS = max(dot(fogR, uFogSun), 0.0);
  vec3 fogC = fogColor + uFogGlow * (pow(fogS, 6.0) * 0.5 + pow(fogS, 48.0) * 0.6);
  // the clamp: a sample of a far edge outside its triangle, where the values of the corners run on (a kerb on the other
  // bank of the river), could shine with minus infinity; the mirror of the water and the glow made black squares of it
  gl_FragColor.rgb = clamp(mix(gl_FragColor.rgb, fogC, fogFactor), 0.0, 900.0);
  if (uSmoke[0].w > 0.5) { float smokeQ = smokeLay(cameraPosition, fogR, fogD); if (smokeQ > 0.0) gl_FragColor.rgb = mix(smokeCol(fogR), gl_FragColor.rgb, exp(-smokeQ)); }   // a smoke screen in the way (smoke-fog.mjs)
  if (uMirFade.y > 0.0) gl_FragColor *= 1.0 - smoothstep(uMirFade.x, uMirFade.y, fogD);   // the far edge of the glass mirror: premultiplied, the city cubes show through
#endif`;
// every fogged material gets the extra fog uniforms; patch may edit the shader further
function hook(m, key, patch) {
  m.onBeforeCompile = (s, r) => { terrUniforms(s, r); s.uniforms.uFogGlow = U.fogGlow; s.uniforms.uFogSun = U.sunDir; s.uniforms.uMirFade = U.mirFade; if (patch) patch(s); };
  if (key) m.customProgramCacheKey = () => key;
  return m;
}

// with the fine patches of the terrain (src/world/terrain.js), the light of the lamps (src/world/lamp-light.js) and the
// shadow maps of the lamps and of what moves (src/render/lamp-shadows.js). r: the renderer compiling it.
// Another one than the city's (the lobby's podium, src/ui/lobby.js) stands outside the city, with the same shaders: no
// terrain under it, no lamps over it, no shadow atlas — empty stand-ins of the right kinds, and the city's tables are not
// sent to its GPU a second time. The lamp table is an unsigned-integer texture: while the city's lamps were not built
// yet, three bound its own empty (non-integer) texture there, and every lit draw of the lobby failed (INVALID_OPERATION)
// — the figure and the podium stayed invisible for the first half of the build, the portraits came out empty.
const NO_SMOKE = { value: smokeTable() };   // no smoke screens: the lobby, and what a screen does not lie over (its own puffs, the gun in hand)
const SH_NONE = { value: null }, TEX_NONE = { value: null }, OFF = { value: new THREE.Vector4(0, 0, 0, 0) };
const LAMP_NONE = { value: new THREE.DataTexture(new Uint32Array(4), 1, 1, THREE.RGBAIntegerFormat, THREE.UnsignedIntType) };
LAMP_NONE.value.internalFormat = 'RGBA32UI'; LAMP_NONE.value.needsUpdate = true;
function terrUniforms(s, r) {
  s.uniforms.uSmoke = r && r !== renderer ? NO_SMOKE : U.smoke;
  s.uniforms.tTerr = U.tTerr; s.uniforms.uTerrA = U.uTerrA; s.uniforms.uTerrB = U.uTerrB;
  for (const k in U) if (/^(tPatch|uPatch|tDet|uDet|tLamp|uLamp|tSh|uSh)/.test(k)) s.uniforms[k] = U[k];
  if (r && r !== renderer) {
    for (const k in s.uniforms) if (/^t(Terr|Patch|Det)/.test(k)) s.uniforms[k] = TEX_NONE;
    s.uniforms.uTerrA = OFF; s.uniforms.tLamp = LAMP_NONE; s.uniforms.uLampOn = OFF; s.uniforms.tShAtlas = SH_NONE; s.uniforms.uShSun = OFF;
    // and with the terrain and the lamps off, their code is left out too — the same picture, the programs of the lobby
    // and the garage compile faster
    noCity(s, 'NO_TERRAIN', 'NO_LAMPS');
  }
}
/* Leave out of a program the code of what its uniforms switch off (it gives 0 there, or is skipped): NO_TERRAIN the lift
   by the terrain in the vertex shader (src/world/terrain.js), NO_LAMPS the loop of the lamps' light in the fragment
   shader (src/world/lamp-light.js). Direct3D compiles each program in full: the lift alone is the height grid, the 1 m
   detail and ten patches, inlined. A raw shader begins with its own #version and is left as it is. */
function noCity(s, vert, frag) {
  const def = (src, d) => !d || /^\s*#version/.test(src) || src.startsWith('#define ' + d + '\n') ? src : '#define ' + d + '\n' + src;
  s.vertexShader = def(s.vertexShader, vert); s.fragmentShader = def(s.fragmentShader, frag);
}

export { ANISO, CAR_SPEED, GPU, LIGHTDIR, MAXTEX, NO_SMOKE, POST, U, VIEW, WEAK_GPU, camera, canvas, hemi, hook, noCity, renderer, scene, sun, terrUniforms };
