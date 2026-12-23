import * as THREE from 'three';
import { OPEN_R, ROOM_LIGHT_GLSL, SAMPLE_GLSL, std } from '../render/materials.js';
import { ANISO, U, hook } from '../render/renderer.js';
import { GLASS_GLSL, MU, glassLights } from '../render/mirror.js';
import { PU } from '../render/cityprobe.js';
import { LITE } from '../render/device.js';

/* ---------- the material of the small parts of the houses ----------
   One for all the pieces of the atlas textures/kit.webp and the plain parts between them; what the attributes of a
   builder (KitGB) say is in kit.js. */
let matKit = null, matKitDepth = null;
/* where a piece lies in the atlas. The point stays half a texel of the mip level inside its cell: the neighbours do
   not bleed in from afar. Brick, concrete and render repeat up the wall too. */
const KIT_GLSL = `
bool kitCut(float id) { return id > 1.5 && id < 5.5 || id > 26.5 && id < 27.5; }
vec2 kitAt(vec2 uv, float id, vec2 dx, vec2 dy) {
  float row = floor(id * 0.25 + 0.01), col = id - 4.0 * row, tall = id > 15.5 && id < 19.5 || id > 23.5 && id < 26.5 ? 2.0 : 1.0;
  vec2 cell = vec2(512.0, 256.0 * tall), a = dx * cell, b = dy * cell;
  vec2 e = min(vec2(0.5), 0.5 * sqrt(max(min(dot(a, a), dot(b, b)), 1.0)) / cell);
  bool up = id > 11.5 && id < 12.5 || id > 13.5 && id < 15.5;
  vec2 f = clamp(vec2(fract(uv.x), up ? fract(uv.y) : uv.y), e, 1.0 - e);
  return vec2((col + f.x) * 0.25, 1.0 - (row + tall * (1.0 - f.y)) * 0.125);
}
vec2 kitScale(float id) { return vec2(0.25, id > 15.5 && id < 19.5 || id > 23.5 && id < 26.5 ? 0.25 : 0.125); }
`;
const KIT_VERT = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vKit; varying vec3 vKitI; varying vec3 vKitC;\n';

// a texture that is one grey pixel until its picture has come
function kitTex(file, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.fillStyle = '#8080c0'; g.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(c); t.anisotropy = LITE ? Math.min(4, ANISO) : ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return { t, ready: loadPicture(file).then(img => { if (!img) return; t.dispose(); t.image = img; t.needsUpdate = true; }) };
}
// at half its size on a weak device. The colour under a clear pixel counts (it is the colour of paint, of glass): the
// bitmap must not be multiplied by its alpha
async function loadPicture(file) {
  const img = await new Promise(res => new THREE.ImageLoader().load(file, res, undefined, () => res(null)));
  if (!img || !LITE || !window.createImageBitmap) return img;
  try { return await window.createImageBitmap(img, { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' }); } catch (e) { return img; }
}

async function kitMaterials() {
  const col = kitTex('textures/kit.webp', true), nrm = kitTex('textures/kit_n.webp', false);
  await Promise.all([col.ready, nrm.ready]);
  for (const { t } of [col, nrm]) if (window.ImageBitmap && t.image instanceof window.ImageBitmap) t.flipY = false;   // a bitmap is turned over when it is made, not when it is uploaded
  const tex = { uKit: { value: col.t }, uKitN: { value: nrm.t } };
  matKit = std({ roughness: 0.8, metalness: 0 }, 'kit', s => {
    Object.assign(s.uniforms, tex, PU, MU, { uNight: U.night, uLit: U.lit });
    s.vertexShader = KIT_VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = aUv; vKitI = aInfo; vKitC = pow(aTint, vec3(2.2));');
    s.fragmentShader = 'uniform sampler2D uKit; uniform sampler2D uKitN; uniform float uNight; uniform float uLit;\nvarying vec2 vKit; varying vec3 vKitI; varying vec3 vKitC;\n' + SAMPLE_GLSL + ROOM_LIGHT_GLSL + GLASS_GLSL + KIT_GLSL +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec3 ki = floor(vKitI + 0.5);   // interpolated constants drift by an ulp
        vec2 kdx = dFdx(vKit), kdy = dFdy(vKit), kAt = vec2(0.0), kGx = kdx, kGy = kdy;
        float kRough = ki.y / 255.0, kMetal = ki.z / 255.0, kGlass = 0.0, kFar = length(vViewPosition);
        vec3 kN = vec3(0.0);
        diffuseColor.rgb = vKitC;
        if (ki.x < 250.0) {
          vec2 ks = kitScale(ki.x); kGx = kdx * ks; kGy = kdy * ks; kAt = kitAt(vKit, ki.x, kdx, kdy);
          vec4 kt = ATLAS(uKit, kAt, kGx, kGy), kn = ATLAS(uKitN, kAt, kGx, kGy);
          float tint = clamp(kt.a * 2.0 - 1.0, 0.0, 1.0);
          if (kitCut(ki.x)) {   // cut out: sharp while a texel is larger than a pixel, its share of the pixel farther off
            float hi = max(kt.r, max(kt.g, kt.b)), lo = min(kt.r, min(kt.g, kt.b));
            tint = 1.0 - smoothstep(0.34, 0.6, (hi - lo) / (hi + 0.004));   // a grey takes the paint, rust and bare wood do not; the blend at their edge does, or it would be a pale rim
            vec2 tx = vec2(512.0, 256.0); float px = sqrt(min(dot(kdx * tx, kdx * tx), dot(kdy * tx, kdy * tx)));   // texels a pixel
            float near = clamp((kt.a - 0.5) / max(fwidth(kt.a), 1e-3) + 0.5, 0.0, 1.0);
            diffuseColor.a = mix(near, min(1.0, kt.a * 1.1 + 0.05 * step(0.02, kt.a)), smoothstep(0.8, 1.8, px));
            if (diffuseColor.a < 0.06) discard;
          }
          bool pane = ki.x > 7.5 && ki.x < 11.5 || ki.x > 23.5 && ki.x < 24.5 || ki.x > 30.5;
          if (pane) kGlass = 1.0 - smoothstep(0.13, 0.24, kn.b);
          float kEdge = max(fwidth(kGlass), 1e-3);
          if (kGlass > 0.0 && mod(ki.y, 2.0) > 0.5 && kFar < ${OPEN_R}.0) {   // the glass of a home whose inside is drawn (src/buildings/house-draw.js) is not there, only its frame: painted to the edge, without the dark of the glass
            diffuseColor.a = clamp((0.5 - kGlass) / kEdge + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.06) discard;
            kt.rgb = mix(kt.rgb, vec3(0.42), kGlass); tint = mix(tint, 1.0, kGlass); kGlass = 0.0;
          }
          diffuseColor.rgb = kt.rgb * mix(vec3(1.0), vKitC, tint);
          kRough = mix(kn.b, 0.06, kGlass); kMetal = 0.0;
          kN.xy = (kn.rg * 2.0 - 1.0) * (1.0 - kGlass); kN.z = 1.0;
        }
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
        .replace('#include <lights_fragment_maps>', glassLights('kGlass', 'paneTilt(floor(vKit * vec2(4.0, 1.0)) + ki.xz, 0.0)'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (LITE ? '' : `
        if (kN.z > 0.5 && kFar < 90.0) {   // the normals of the atlas on a frame taken from its uv
          vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp), p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 tT = p2 * kdx.x + p1 * kdy.x, tB = p2 * kdx.y + p1 * kdy.y;
          normal = normalize(normal * sqrt(max(0.05, 1.0 - dot(kN.xy, kN.xy))) + (kN.x * tT * inversesqrt(max(dot(tT, tT), 1e-12)) + kN.y * tB * inversesqrt(max(dot(tB, tB), 1e-12))) * (1.0 - smoothstep(30.0, 90.0, kFar)));
        }`))
        .replace('#include <emissivemap_fragment>', `
        if (kGlass > 0.0 && uNight > 0.0 && mod(floor(ki.y * 0.5), 2.0) > 0.5) {   // the lamp of the room behind it; the seed says how late it burns
          float hw = ki.z / 255.0, tone = h12(ki.zx + 17.0), lit = smoothstep(1.0 - uLit, 1.025 - uLit, hw);
          totalEmissiveRadiance += kGlass * uNight * lit * roomLight(h12(ki.zx + 3.0), tone) * (0.25 + 1.6 * diffuseColor.rgb);   // brighter through a curtain, on the wall behind
        }`)
        .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= 1.0 - 0.7 * kGlass;');   // the sun on a pane lights the room, not the glass (as the facades, materials.js)
  });
  matKit.extensions = { derivatives: true };
  matKit.alphaToCoverage = true;      // the edges of the bars; without multisampling it does nothing
  matKit.shadowSide = THREE.DoubleSide;   // a sheet is one face: it throws its shadow lit from either side
  // into the shadow maps: the holes of what is cut out let the light through
  matKitDepth = hook(new THREE.MeshDepthMaterial(), 'kit-depth', s => {
    Object.assign(s.uniforms, { uKit: tex.uKit });
    s.vertexShader = KIT_VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = aUv; vKitI = aInfo; vKitC = aTint;');
    s.fragmentShader = 'uniform sampler2D uKit;\nvarying vec2 vKit; varying vec3 vKitI;\n' + SAMPLE_GLSL + KIT_GLSL + s.fragmentShader.replace('#include <alphatest_fragment>', `
      float kid = floor(vKitI.x + 0.5); vec2 kdx = dFdx(vKit), kdy = dFdy(vKit);
      if (kitCut(kid)) { vec2 ks = kitScale(kid); if (ATLAS(uKit, kitAt(vKit, kid, kdx, kdy), kdx * ks, kdy * ks).a < 0.42) discard; }`);
  });
  matKitDepth.polygonOffset = true; matKitDepth.polygonOffsetFactor = 1.5; matKitDepth.polygonOffsetUnits = 4;   // its lit faces are in the map too: off their own shadow
}
// the mesh of a builder of these parts (null: nothing in it); more: the builder goes on with the next piece (GB.take)
function kitMesh(b, shadow = true, more = false) {
  const m = more ? b.take(matKit) : b.mesh(matKit); if (!m) return null;
  m.receiveShadow = true; m.castShadow = shadow; if (shadow) m.customDepthMaterial = matKitDepth;
  return m;
}

export { kitMaterials, kitMesh, matKit, matKitDepth };
