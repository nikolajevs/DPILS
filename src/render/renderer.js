import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { $, progress } from '../core/env.js';
import { FLOAT_RT, LITE } from './device.js';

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
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !POST, powerPreference: 'high-performance' }); }
catch (e) { progress.textContent = 'Браузер не смог запустить 3D-графику (WebGL).'; throw new Error('the city cannot be built'); }
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = POST ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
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
/* The sun is a SunLight (three r18x): the renderer fits its shadow as two cascaded maps in one atlas — a near slice of
   the view frustum at full detail and a far slice for the distance, blended where they meet. Each cascade is snapped
   to its own texel grid and culled separately, so building edges stay crisp instead of one map stretched over the
   whole city. The light has no target: it shines from its position towards the origin, so the position only carries
   the direction. shadow.camera.far is the coverage (how far from the eye shadows reach), driven by updateSun. */
const sun = new SunLight(0xffffff, 3 * Math.PI); scene.add(sun);
sun.position.copy(LIGHTDIR).multiplyScalar(1000);
sun.shadow.radius = 1;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 360;
/* Sun only: a separable tent fixed in the shadow map. The rotating Vogel disk left a screen-door pattern
   on window projections and on long shadows at sunset. At subtexel offset f the 1:2:1 filter has weights
   (1-f, 2-f, 1+f, f). Pair adjacent taps with hardware PCF: four lookups for the whole 2D filter. */
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const fn = 'float getSunShadow(', call = 'float cascadeShadow = getShadow(';
  if (!src.includes(fn) || !src.includes(call)) throw new Error('Sun shadow shader changed (three.js update?)');
  THREE.ShaderChunk.shadowmap_pars_fragment = src.replace(call, 'float cascadeShadow = sunTent(').replace(fn, `
    #if defined(SHADOWMAP_TYPE_PCF) && !defined(USE_REVERSED_DEPTH_BUFFER)
    float sunTent(sampler2DShadow atlas, vec2 size, float strength, float bias, float radius, vec4 coord) {
      vec3 p = coord.xyz / coord.w;
      p.z += bias;
      if (p.z > 1.0 || any(greaterThan(abs(p.xy - 0.5), vec2(0.5)))) return 1.0;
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
/* The texel grid of the cascades turns with the light about the eye, not about the origin of the world. SunLightShadow
   fits each cascade in the light's frame (a rotation about the origin) and snaps its centre to the texel grid of that
   frame: while the light stands the grid is fixed in the world, but as the light turns the grid swings round the
   origin — a kilometre from it each redraw of the running day moved the grid under the eye by some five texels, and
   every edge of every shadow changed its stair at once: the shadows ticked with the redraws. Here the cascades are fitted
   in the world shifted by a pivot P, and when the light turns from R to R′ the pivot turns with it about the eye:
   P′ = C + R′Rᵀ(P − C). The grid at the eye stays where it was, a point d metres away moves by d × the angle. While
   the light stands P stays, so the grid stays fixed in the world as the eye walks, as before. */
{
  const P = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(), O = new THREE.Vector3();
  const Q = new THREE.Quaternion(), QN = new THREE.Quaternion(), QI = new THREE.Quaternion(), M = new THREE.Matrix4();
  const fits = new WeakMap();   // a stand-in of each view camera: its own matrixWorld shifted by −P, the rest read from the camera
  const fit = sun.shadow.updateMatrices, sh = sun.shadow;
  let placed = false;
  sh.updateMatrices = function (light, view) {
    if (view === undefined || typeof this._updateMatrix !== 'function') return fit.call(this, light, view);
    D.setFromMatrixPosition(light.matrixWorld).negate().normalize();   // the frame SunLightShadow takes
    UP.set(0, 1, 0); if (Math.abs(UP.dot(D)) > 0.99) UP.set(0, 0, 1);
    QN.setFromRotationMatrix(M.lookAt(O, D, UP));
    C.setFromMatrixPosition(view.matrixWorld);
    if (!placed || QN.angleTo(Q) > 0.02) P.copy(C);   // the first fit, or a jump of the light (another time, a shot of the city cubes): a grid anew
    else if (!QN.equals(Q)) P.sub(C).applyQuaternion(QI.copy(Q).invert()).applyQuaternion(QN).add(C);
    Q.copy(QN); placed = true;
    let v = fits.get(view);
    if (!v) { v = Object.create(view); v.matrixWorld = new THREE.Matrix4(); fits.set(view, v); }
    v.matrixWorld.copy(view.matrixWorld); const e = v.matrixWorld.elements; e[12] -= P.x; e[13] -= P.y; e[14] -= P.z;
    fit.call(this, light, v);
    // A fixed depth bias of 0.0002 moved a shadow by 10–20 cm on foot and the 5 cm normal offset
    // opened another 28 cm gap on the pavement at a sun elevation of 10°. Base both on the near
    // texel in metres and shorten the normal offset at grazing light. Keep the coarser maps usable.
    const near = this.getCamera(0), texel = 2 * near.right / this.mapSize.x;
    this.bias = -Math.min(0.0002, texel * 0.55 / (near.far - near.near));
    this.normalBias = Math.min(0.05, texel * (0.12 + 0.42 * Math.abs(D.y)));
    for (let i = 0, n = this.getViewportCount(); i < n; i++) {
      const c = this.getCamera(i); c.position.add(P); c.updateMatrixWorld();
      this._updateMatrix(c, this.getMatrix(i), this.getFrustum(i), this.getViewport(i));
    }
  };
}
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.15 * Math.PI); scene.add(hemi);
// uniforms shared by many materials
const CAR_SPEED = { value: 0 };
const U = { night: { value: 0 }, lit: { value: 0 }, time: { value: 0 }, sunDir: { value: LIGHTDIR }, fogGlow: { value: new THREE.Color(0, 0, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, impFar: { value: 2600 }, mirFade: { value: new THREE.Vector2(0, 0) } };   // impFar: where the far-tree impostors fade out and their tiles stop drawing (src/render/post.js updateLod); mirFade: where the frame of the glass mirror fades out (src/render/mirror.js), 0 0 in every other pass

/* Aerial perspective instead of the stock linear fog: haze that thins with height, takes the colour of the sky at the
   horizon and glows towards the sun; near the far plane it closes completely so the edge of the world never shows. */
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float fogDepth; varying vec3 vFogRay;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n fogDepth = -mvPosition.z; vFogRay = mvPosition.xyz * mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; uniform vec3 uFogGlow; uniform vec3 uFogSun; uniform vec2 uMirFade; varying float fogDepth; varying vec3 vFogRay;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogD = length(vFogRay); vec3 fogR = vFogRay / max(fogD, 1e-3);
  float fogT = fogR.y * fogD / 340.0;
  float fogI = fogNear * exp(-max(cameraPosition.y, 0.0) / 340.0) * fogD * (abs(fogT) > 0.01 ? (1.0 - exp(-fogT)) / fogT : 1.0 - 0.5 * fogT);
  float fogQ = fogD / fogFar; fogQ *= fogQ;
  float fogFactor = 1.0 - exp(-fogI - 5.0 * fogQ * fogQ * fogQ);
  float fogS = max(dot(fogR, uFogSun), 0.0);
  vec3 fogC = fogColor + uFogGlow * (pow(fogS, 6.0) * 0.5 + pow(fogS, 48.0) * 0.6);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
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
const SH_NONE = { value: null }, TEX_NONE = { value: null }, OFF = { value: new THREE.Vector4(0, 0, 0, 0) };
const LAMP_NONE = { value: new THREE.DataTexture(new Uint32Array(4), 1, 1, THREE.RGBAIntegerFormat, THREE.UnsignedIntType) };
LAMP_NONE.value.internalFormat = 'RGBA32UI'; LAMP_NONE.value.needsUpdate = true;
function terrUniforms(s, r) {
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

export { ANISO, CAR_SPEED, GPU, LIGHTDIR, MAXTEX, POST, U, WEAK_GPU, camera, canvas, hemi, hook, noCity, renderer, scene, sun, terrUniforms };
