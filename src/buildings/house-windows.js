import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { U, hook } from '../render/renderer.js';
import { SAMPLE_GLSL, WEAR_GLSL } from '../render/materials.js';
import { ATLAS_ROWS } from '../render/textures.js';
import { BRK, FRACTURE_GLSL } from '../render/broken-glass.js';
import { WIN } from './houses.mjs';
import { setRoom } from './house-rooms.js';

// One inward-facing quad per opening. The outward face and distant LOD already belong to the facade.
// aUv is centred, in metres. aInfo holds either the series pane count (0 = glazed stair) or the
// facade cell + 4 and its pixel coordinates. Reuse its mask so even asymmetric sashes line up.
const PAINT = [242, 235, 217], STEEL = [93, 104, 108], WOOD = [170, 124, 80];
function windowPane(b, plan, w, room) {
  setRoom(b, room);
  const { x1, z1, tx, tz, nx, nz, s0, s1, y0, y1 } = w, row = plan.arow;
  const cell = plan.ser ? w.panes : 4 + row * 4 + w.col;
  const rect = plan.ser ? null : WIN[row][w.col];
  const tint = plan.indus || (row === 4 && w.col === 1) ? STEEL : row === 5 || row === 9 ? WOOD : PAINT;
  const point = (i, j) => {
    const s = i ? s1 : s0, d = plan.ser ? 0.035 : 0.08;
    return b.vert(x1 + tx * s - nx * d, j ? y1 : y0, z1 + tz * s - nz * d, -nx, 0, -nz,
      tint, (i - 0.5) * (s1 - s0), (j - 0.5) * (y1 - y0), cell,
      rect ? Math.min(255, rect[i * 2]) : 0, rect ? rect[3 - j * 2] : 0);
  };
  const a = point(0, 0), c = point(1, 0), e = point(1, 1), f = point(0, 1);
  b.tri(a, c, e); b.tri(a, e, f);
}

const PANE = `
varying vec4 vPane;
varying vec3 vAtlas;
`;
const VARYINGS = `
varying vec3 vGlassP, vInward, vFrame;
varying vec4 vBulb;
`;
// The same frame clips the light in the sun shadow map. Transparent glass never casts a shadow.
const FRAME = `
uniform sampler2D uMask;
float sash(float fw, out float rim) {
  vec2 p = vPane.xy, halfSize = vPane.zw, gap = halfSize - abs(p);
  float edge = min(gap.x, gap.y);
  float cell = floor(vAtlas.x + 0.5);
  vec2 at = vec2(mod(cell, 4.0), floor(cell / 4.0) - 1.0) + vAtlas.yz / 256.0;
  at = vec2(at.x * 0.25, 1.0 - at.y / ${ATLAS_ROWS}.0);
  float mask = textureLod(uMask, at, max(0.0, log2(fw * 70.0))).g;
  if (cell < 3.5) {
    // Match seriesAtlas: 55 mm rails, transom at 70%, door glass in one piece.
    if (cell < 0.5) edge = min(edge, abs(mod(p.y + halfSize.y + 1.8 + 0.434, 0.933) - 0.4665) - 0.032);
    if (cell > 1.5) {
      float pitch = (2.0 * halfSize.x - 0.055) / cell;
      edge = min(edge, abs(mod(gap.x - 0.0275 + pitch * 0.5, pitch) - pitch * 0.5) - 0.0275);
      edge = min(edge, abs(p.y - halfSize.y * 0.4) - 0.0275);
    }
    mask = 1.0;
  }
  float bevel = cell < 3.5 ? 0.054 : 0.033;
  float rail = max(1.0 - smoothstep(0.34, 0.66, mask), 1.0 - smoothstep(bevel - fw, bevel + fw, min(gap.x, gap.y)));
  if (cell < 3.5) rail = max(rail, 1.0 - smoothstep(-fw, fw, edge));
  rim = min(edge, min(gap.x, gap.y) - bevel);
  return rail;
}
`;
const GLASS = `
uniform float uNight;
vec4 insidePane() {
  vec2 p = vPane.xy, halfSize = vPane.zw;
  vec2 uv = 0.5 + 0.5 * p / halfSize;
  float fw = max(0.0005, max(length(dFdx(p)), length(dFdy(p)))), rim;
  float rail = sash(fw, rim);
  float seal = (1.0 - smoothstep(0.006 - fw, 0.01 + fw, rim)) * (1.0 - rail);
  float lit = vBulb.w, day = 1.0 - uNight;
  vec3 frame = vFrame * (vec3(0.018) + day * vec3(0.38, 0.41, 0.45) + lit * vec3(0.22, 0.15, 0.085));
  frame *= 0.76 + 0.28 * uv.y + 0.22 * (1.0 - smoothstep(0.0, 0.009 + fw, abs(rim + 0.009)));

  vec3 N = normalize(vInward), T = vec3(N.z, 0.0, -N.x), V = normalize(cameraPosition - vGlassP);
  float grazing = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  float dust = wvn(p * vec2(20.0, 3.0)) * (1.0 - smoothstep(0.0, 0.11, rim));
  // A cool sky tint and a soft, oblique glint that moves with the eye. Mirror the actual ceiling
  // light in the glass at night without a render target or additional scene pass.
  float sweep = dot(V, T) + 0.31 * V.y + 0.07 * p.x;
  float glint = 1.0 - smoothstep(0.0, 0.18, abs(sweep + 0.24));
  glint += 0.55 * (1.0 - smoothstep(0.0, 0.032, abs(sweep + 0.47)));
  vec3 toLamp = vBulb.xyz - vGlassP;
  float spot = length(toLamp - reflect(-V, N) * length(toLamp));
  float lamp = lit * (1.0 - smoothstep(0.06, 0.22, spot) + 0.1 / (0.25 + spot * spot));
  vec3 glass = vec3(0.18, 0.29, 0.37) * (0.065 + day * (0.55 + uv.y * 0.6 + glint * 1.05));
  glass += vec3(1.0, 0.73, 0.41) * (0.04 * lit + lamp);
  float opacity = 0.13 + 0.29 * grazing * grazing + 0.12 * dust + 0.12 * glint + 0.19 * lamp;
  for (int i = 0; i < uBrkN; i++) {
    vec4 hit = uBrk[i];
    vec3 delta = hit.xyz - vGlassP;
    vec2 h = p + vec2(dot(delta, T), delta.y);
    bool blast = hit.w > 5.0;
    if (blast) {
      if (length(vec2(length(h), dot(delta, N))) > hit.w - 10.0) continue;
    } else if (abs(dot(delta, N)) > 0.6 || any(greaterThan(abs(h), halfSize))) continue;
    vec2 damage = fracture(blast ? p : p - h, blast ? 0.95 : 0.3 + 0.75 * hit.w);
    glass = mix(glass, vec3(0.65, 0.75, 0.82) * (0.1 + day), damage.y);
    opacity = (opacity + 0.28 * damage.y) * (1.0 - damage.x);
    break;
  }
  return mix(mix(vec4(glass, opacity), vec4(frame, 1.0), rail), vec4(frame * 0.08, 0.9), seal);
}
`;
function frameShader(s) {
  s.uniforms.uMask = { value: STATE.facMask };
  s.vertexShader = PANE + 'attribute vec2 aUv; attribute vec3 aInfo;\n' +
    s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = vec4(aUv, abs(aUv)); vAtlas = aInfo;');
  s.fragmentShader = PANE + FRAME + s.fragmentShader;
}
function windowDepth() {
  return hook(new THREE.MeshDepthMaterial(), 'inside-window-depth', s => {
    frameShader(s);
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'float rim; if (sash(0.001, rim) < 0.5) discard;');
  });
}
function windowMaterial() {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  return hook(mat, 'inside-window', s => {
    frameShader(s);
    Object.assign(s.uniforms, BRK, { uLit: U.lit, uNight: U.night });
    s.vertexShader = VARYINGS + `
      attribute vec3 aTint, aLamp;
      attribute vec4 aRm, aRm2;
      uniform float uNight, uLit;
    ` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vGlassP = terrWorld.xyz;
      vInward = normal;
      vFrame = pow(aTint, vec3(2.2));
      float height = floor(aRm2.w / 16.0); // evenly lit halls have no pendant to reflect
      vBulb = vec4(aLamp, step(1.0, height) * uNight * smoothstep(1.0 - uLit, 1.025 - uLit, aRm.z / 255.0));
      vBulb.y += 1.5 + 0.2 * height;`);
    s.fragmentShader = VARYINGS + SAMPLE_GLSL + WEAR_GLSL + FRACTURE_GLSL +
      s.fragmentShader.replace('#include <common>', GLASS + '#include <common>').replace('#include <color_fragment>', 'diffuseColor = insidePane();');
  });
}

export { windowDepth, windowMaterial, windowPane };
