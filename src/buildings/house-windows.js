import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { U, hook } from '../render/renderer.js';
import { SAMPLE_GLSL, WEAR_GLSL } from '../render/materials.js';
import { ATLAS_ROWS } from '../render/facade-atlas.mjs';
import { BRK, BRK_GLSL } from '../render/broken-glass.js';
import { GLASS_GLSL, MU } from '../render/mirror.js';
import { PU } from '../render/cityprobe.js';
import { WIN, glassBack } from './houses.mjs';
import { setRoom } from './house-rooms.js';

// One quad per opening, facing in. From the street it is the glass of the window: the facade leaves its own out near the
// eye (OPEN_R in src/render/materials.js) and keeps the frame; farther off it draws both.
// aUv is centred, in metres. aInfo holds either the series pane count (0 = glazed stair) or the
// facade cell + 4 and its pixel coordinates. Reuse its mask so even asymmetric sashes line up.
const PAINT = [242, 235, 217], STEEL = [93, 104, 108], WOOD = [170, 124, 80];
function windowPane(b, plan, w, room) {
  setRoom(b, room);
  const { x1, z1, tx, tz, nx, nz, s0, s1, y0, y1 } = w, row = plan.arow;
  const cell = w.panes ?? 4 + row * 4 + w.col;
  const rect = w.panes != null ? null : WIN[row][w.col];
  const tint = w.tint || (plan.indus || (row === 4 && w.col === 1) ? STEEL : row === 5 || row === 9 ? WOOD : PAINT);
  const point = (i, j) => {
    const s = i ? s1 : s0, d = glassBack(w, plan);
    return b.vert(x1 + tx * s - nx * d, j ? y1 : y0, z1 + tz * s - nz * d, -nx, 0, -nz,
      tint, (i - 0.5) * (s1 - s0), (j - 0.5) * (y1 - y0), cell,
      rect ? Math.min(255, rect[i * 2]) : w.rail || 0, rect ? rect[3 - j * 2] : w.bar || 0);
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
uniform mediump sampler2DArray uFac;
float sash(float fw, out float rim) {
  vec2 p = vPane.xy, halfSize = vPane.zw, gap = halfSize - abs(p);
  float edge = min(gap.x, gap.y);
  float cell = floor(vAtlas.x + 0.5);
  if (cell < 3.5 && vAtlas.z > 1.5) { rim = edge; return 0.0; }   // glass alone: its bars are drawn with the wall (src/fortress/halls.js)
  vec2 at = vec2(mod(cell, 4.0), floor(cell / 4.0) - 1.0) + vAtlas.yz / 256.0;
  at = vec2(at.x * 0.25, 1.0 - at.y / ${ATLAS_ROWS}.0);
  float mask = textureLod(uFac, vec3(at, 1.0), max(0.0, log2(fw * 70.0))).g;
  if (cell < 3.5) {
    // Match seriesAtlas: 55 mm rails, transom at 70%, door glass in one piece.
    if (cell < 0.5) edge = min(edge, abs(mod(p.y + halfSize.y + 1.8 + 0.434, 0.933) - 0.4665) - 0.032);
    if (cell > 1.5) {
      float hw = 0.0275 + vAtlas.y * 0.005, pitch = (2.0 * halfSize.x - 2.0 * hw) / cell;   // an old house of the fortress has thicker rails (vAtlas.y, cm)
      edge = min(edge, abs(mod(gap.x - hw + pitch * 0.5, pitch) - pitch * 0.5) - hw);
      edge = min(edge, abs(p.y - halfSize.y * 0.4) - hw);
      if (vAtlas.z > 0.5) edge = min(edge, abs(p.y + halfSize.y * 0.3) - 0.016);
    }
    mask = 1.0;
  }
  float bevel = cell < 3.5 ? 0.054 + vAtlas.y * 0.01 : 0.033;
  float rail = max(1.0 - smoothstep(0.34, 0.66, mask), 1.0 - smoothstep(bevel - fw, bevel + fw, min(gap.x, gap.y)));
  if (cell < 3.5) rail = max(rail, 1.0 - smoothstep(-fw, fw, edge));
  rim = min(edge, min(gap.x, gap.y) - bevel);
  return rail;
}
`;
const GLASS = `
uniform float uNight;
// From the street: the room shows through, over it what the pane mirrors — the same street, sky and city as the glass of the
// farther windows (src/render/mirror.js), little at a straight look and much at a grazing one.
vec4 outsidePane(vec3 N, vec3 V, vec3 mid, vec2 broken, float rail, vec3 frame) {
  vec2 tilt = vec2(sin(dot(mid, vec3(1.7, 2.3, 1.1))), cos(dot(mid, vec3(1.3, 1.9, 2.1)))) * vec2(0.009, 0.013);   // no two panes stand quite in one plane
  vec3 wt = paneNormal(N, tilt + brkTilt);
  float day = 1.0 - uNight, x = pow(1.0 - clamp(dot(V, wt), 0.0, 1.0), 5.0);
  vec3 mirrored = glassEnv(mix(vec3(0.012, 0.016, 0.03), vec3(0.42, 0.52, 0.64), day), vGlassP, N, wt) * (0.04 + 0.96 * x);
  float a = min(0.95, 0.15 + 0.85 * x);
  vec3 c = (mirrored + vec3(0.010, 0.016, 0.017) * day) / a;
  c = mix(c, vec3(0.60, 0.70, 0.69) * (0.05 + day + 0.5 * vBulb.w), broken.y); a = max(a, 0.95 * broken.y) * (1.0 - broken.x);
  return mix(vec4(c, a), vec4(frame, 1.0), rail);
}
vec4 insidePane() {
  vec2 p = vPane.xy, halfSize = vPane.zw;
  vec2 uv = 0.5 + 0.5 * p / halfSize;
  float fw = max(0.0005, max(length(dFdx(p)), length(dFdy(p)))), rim;
  float rail = sash(fw, rim);
  float seal = (1.0 - smoothstep(0.006 - fw, 0.01 + fw, rim)) * (1.0 - rail);
  float lit = vBulb.w, day = 1.0 - uNight;
  vec3 frame = vFrame * (vec3(0.018) + day * vec3(0.38, 0.41, 0.45) + lit * vec3(0.22, 0.15, 0.085));
  frame *= 0.76 + 0.28 * uv.y + 0.22 * (1.0 - smoothstep(0.0, 0.009 + fw, abs(rim + 0.009)));

  // a broken pane (src/render/broken-glass.js): the room is seen clear through the hole, each piece left glints its own way
  vec2 broken = uBrk.z > 0.0 && rail < 0.99 ? brokenGlass(vGlassP, -normalize(vInward), fw) : vec2(0.0);
  vec3 N = normalize(vInward), T = vec3(N.z, 0.0, -N.x), V = normalize(cameraPosition - vGlassP);
  float grazing = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  float dust = wvn(p * vec2(20.0, 3.0)) * (1.0 - smoothstep(0.0, 0.11, rim));
  // A cool sky tint and a soft, oblique glint that moves with the eye. Mirror the actual ceiling
  // light in the glass at night without a render target or additional scene pass.
  float sweep = dot(V, T) + 0.31 * V.y + 0.07 * p.x + 4.0 * (brkTilt.x + brkTilt.y);
  float glint = 1.0 - smoothstep(0.0, 0.18, abs(sweep + 0.24));
  glint += 0.55 * (1.0 - smoothstep(0.0, 0.032, abs(sweep + 0.47)));
  vec3 toLamp = vBulb.xyz - vGlassP;
  float spot = length(toLamp - reflect(-V, N) * length(toLamp));
  float lamp = lit * (1.0 - smoothstep(0.06, 0.22, spot) + 0.1 / (0.25 + spot * spot));
  vec3 glass = vec3(0.18, 0.29, 0.37) * (0.065 + day * (0.55 + uv.y * 0.6 + glint * 1.05));
  glass += vec3(1.0, 0.73, 0.41) * (0.04 * lit + lamp);
  float opacity = 0.13 + 0.29 * grazing * grazing + 0.12 * dust + 0.12 * glint + 0.19 * lamp;
  glass = mix(glass, vec3(0.66, 0.75, 0.76) * (0.07 + day + 0.35 * lit), broken.y);
  opacity = max(opacity, 0.92 * broken.y) * (1.0 - broken.x);
  return dot(N, V) < 0.0 ? outsidePane(-N, V, vGlassP - T * p.x - vec3(0.0, p.y, 0.0), broken, rail, frame)
    : mix(mix(vec4(glass, opacity), vec4(frame, 1.0), rail), vec4(frame * 0.08, 0.9), seal);
}
`;
// the table with the broken panes, as src/world/lamp-light.js reads it in the lit materials (this one is unlit)
const TABLE = `
uniform highp usampler2D tLamp;
uvec4 lampT(int t) { return texelFetch(tLamp, ivec2(t & 4095, t >> 12), 0); }
`;
function frameShader(s) {
  s.uniforms.uFac = { value: STATE.facAtlas };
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
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, shadowSide: THREE.BackSide });
  return hook(mat, 'inside-window', s => {
    frameShader(s);
    Object.assign(s.uniforms, PU, MU, BRK, { uLit: U.lit, uNight: U.night });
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
    s.fragmentShader = VARYINGS + SAMPLE_GLSL + WEAR_GLSL + GLASS_GLSL + BRK_GLSL + TABLE +
      s.fragmentShader.replace('#include <common>', GLASS + '#include <common>').replace('#include <color_fragment>', 'diffuseColor = insidePane();');
  });
}

export { windowDepth, windowMaterial, windowPane };
