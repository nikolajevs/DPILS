/* The four columns of «Царь горы». A shaft of sun through incense, threads of light curling around it in space,
   and rose windows suspended over the cross, at the spring of the arc to the crown, and high up in the clouds.
   The same wave kindles them in turn at the opening and travels up them at the stroke of the bell.
   Everything is local to the cross and depth-tested. One draw for each layer, no lights, textures or post passes. */
import * as THREE from 'three';
import { POST, U } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { reduceMotion } from '../core/env.js';

export const BEAM_H = 420, ARC_H = 58;
// Shared by the columns, crown and connecting streams, including their daylight tint and fallback without HDR.
export const LIGHT_BASE = `
uniform float uTime, uNight, uPower;
uniform vec3 uColor, uThread;
const float TAU = 6.2831853;
float glow(float x) { return 1.0 / (1.0 + x*x); }
`;
const COLUMN = `
uniform float uWide, uFront, uRise, uRoof;
const float H = ${BEAM_H}.0, ARC = ${ARC_H}.0;
float lit(float h) { return smoothstep(-6.0, 5.0, uRise - h); }
float pulse(float h) { return glow((h - uFront) / (5.0 + h * 0.065)); }
float level(float i) { return i < 0.5 ? 13.0 : (i < 1.5 ? ARC : uRoof); }
`;

// Premultiplied light. A little extinction behind the coloured parts keeps the gold and the ruby visible against
// sunlit clouds. The white centre can bloom in HDR. The soft wings are drawn even at the lowest graphics setting.
export const LIGHT_FS = LIGHT_BASE + `
vec3 jewel(vec3 c) { return c * c * vec3(1.0, 0.74, 0.51); }
void light(vec3 rgb, float alpha, float strength) {
  rgb *= strength * mix(1.0, 0.5, uNight);
  #ifdef LDR
    rgb = 1.0 - exp(-rgb);
  #endif
  gl_FragColor = vec4(rgb, clamp(alpha * strength * (1.0 - 0.8*uNight), 0.0, 1.0));
}
`;

const COMMON = LIGHT_BASE + COLUMN, LIGHT = LIGHT_FS + COLUMN;

export function lightMesh(geometry, uniforms, vertexShader, fragmentShader, order) {
  const defines = {};
  if (LITE) defines.LITE = 1;
  if (!POST) defines.LDR = 1;
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, defines, side: THREE.DoubleSide, forceSinglePass: true,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.userData.noProbe = true; mesh.renderOrder = order; mesh.frustumCulled = false;
  return mesh;
}

// One vertical section through the axis, turned to the eye. Widen it gently in the distance so even the core
// still covers a pixel across the city. Above the last rose the shaft fans out into the sky.
const SHAFT_VS = COMMON + `
varying vec2 vP;
void main() {
  vec3 axis = modelMatrix[3].xyz;
  vec2 eye = cameraPosition.xz - axis.xz;
  vec2 side = vec2(eye.y, -eye.x) / max(length(eye), 0.001);
  float h = uv.y * H, fan = smoothstep(uRoof - 65.0, H, h);
  float x = position.x * (16.0 * uWide + 70.0 * fan);
  vP = vec2(x, h);
  gl_Position = projectionMatrix * viewMatrix * vec4(axis + vec3(side.x*x, h, side.y*x), 1.0);
}`;
const SHAFT_FS = LIGHT + `
varying vec2 vP;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float mist(vec2 p) {
  vec2 k = floor(p), f = fract(p);
  f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash(k), hash(k+vec2(1,0)), f.x), mix(hash(k+vec2(0,1)), hash(k+1.0), f.x), f.y);
}
void main() {
  float h = vP.y, t = uTime, beat = pulse(h);
  float fan = smoothstep(uRoof - 65.0, H, h);
  float w = uWide * (0.32 + 0.68*smoothstep(0.0, 13.0, h)) + 4.35*fan;
  float x = vP.x / w, r = abs(x);
  float fade = smoothstep(0.0, 1.4, h) * (1.0 - smoothstep(uRoof - 30.0, H, h));
  fade *= 1.0 - smoothstep(10.0, 15.9, r);
  // A slow billow, with long, independently sliding filaments caught in its folds.
  float wind = mist(vec2(x * 0.35 + t * 0.17, h * 0.045 - t * 0.37));
  float fold = x + (wind - 0.5) * 1.65 + 0.32*sin(h * 0.073 - t * 0.75);
  float silk = mist(vec2(fold * 1.36, h * 0.030 - t * 0.59));
  float strands = silk*silk;
  #ifndef LITE
    float fine = mist(vec2(fold * 4.1 + silk, h * 0.086 - t * 1.3));
    strands *= mix(0.36 + 2.4*fine*fine, 1.0, smoothstep(0.12, 0.65, fwidth(x)));
  #endif
  float stream = glow((fold + 2.5 * (silk-0.5)) * 0.38) * (0.09 + 1.8*strands);
  fade *= lit(h + 0.9*r + 16.0*(0.5-silk));
  float plume = glow(r * 0.17) * (0.10 + 0.38*wind*wind + 0.22*strands);
  float core = glow(r / (0.25 + 0.11*wind + 0.32*beat));
  float fire = glow(r * 0.82) * (0.86 + 0.28*wind + beat);
  vec3 hue = jewel(uColor);
  vec3 haze = mix(hue, vec3(0.42, 0.24, 1.0), 0.68*smoothstep(2.5, 12.0, r));
  vec3 col = hue * (1.32*fire + 0.67*stream) + haze * plume * 0.81;
  col += mix(uColor, vec3(1.0, 0.96, 0.88), 0.72) * core * (3.1 + 1.4*silk);
  col += uThread * beat * (fire + plume*2.2);
  light(col, 0.96*fire + 0.91*stream + 0.70*plume, fade * uPower * (1.0 - 0.55*fan));
}`;

// Strip coordinates in position: side, fraction along the strip and its index. The shader bends it in 3D.
export function strips(count, segments, quads = 0) {
  const pos = [], indices = [];
  for (let k = 0; k < count + quads; k++) {
    const steps = k < count ? segments : 1;   // optional stars ride the same draw as the strips
    for (let i = 0; i <= steps; i++) {
      const n = pos.length / 3, f = i / steps;
      pos.push(-1, f, k, 1, f, k);
      if (i < steps) indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  return geo;
}

// The paths open out from the cross and gather again under the high rose. Closely paired threads, each
// with a different pitch. The head of the wave pulls them apart for a moment as it passes.
const THREAD_VS = COMMON + `
varying vec4 vLine;
void main() {
  float i = position.z, s = position.y, t = uTime;
  float h = s * (0.32 + 0.68*s) * (uRoof + 74.0), beat = pulse(h);   // finer at the tight turns by the cross
  float pair = floor(i*0.5), twin = mod(i, 2.0);
  float a = pair*2.4 + 0.19*twin + sin(h*0.067 - t*0.62 + i)*0.25;
  a += (h*0.060 + 1.8*log(1.0+h*0.13) - t*0.58) * (pair < 1.5 ? 1.0 : -0.75);
  float r = (5.4 + 0.037*h + twin * 1.4 + 2.1*sin(h*0.082 - t*0.73 + pair*2.5)) * smoothstep(0.0, 10.0, h);
  r *= 1.0 + 0.52*beat - 0.46*glow((h-uRoof)/24.0);
  vec3 p = modelMatrix[3].xyz + vec3(cos(a)*r, h, sin(a)*r);
  vec2 eye = cameraPosition.xz - p.xz;
  vec2 side = vec2(eye.y, -eye.x) / max(length(eye), 0.001);
  float width = 0.83 + h*0.004 + length(eye)*0.002;
  p.xz += side * position.x * width;
  vLine = vec4(position.x, h, i, (1.0 - twin*0.56) * (1.0 - smoothstep(680.0, 1050.0, length(eye))));
  gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0);
}`;
const THREAD_FS = LIGHT + `
varying vec4 vLine;
void main(){
  float x = vLine.x, h = vLine.y, seed = vLine.z, t = uTime;
  float u = h*0.108 - t*1.52 + seed*3.3;
  float wave = 0.5 + 0.5*sin(u + 1.5*sin(0.49*u + seed));
  float hair = glow(x*8.0) + glow((x - 0.32 - 0.12*sin(2.1*u))*22.0)*0.43;
  float tail = (0.24 + 1.55*wave*wave + pulse(h)) * (1.0 - x*x);
  float fade = lit(h) * smoothstep(0.0, 6.0, h) * (1.0 - smoothstep(uRoof - 26.0, uRoof + 70.0, h));
  vec3 col = jewel(uThread) * (hair + 0.36*glow(x*2.8)) + uThread*hair*wave*1.85;
  light(col, hair*0.84, tail * fade * vLine.w * uPower);
}`;

// Three floating rosettes echo the eight rays on the ground. Their outlines, lancets and small lozenges are
// traced in polar coordinates on tilted annuli. Fade the filigree into a single rim at a grazing angle.
const ROSE_VS = COMMON + `
varying vec4 vRose;
void main(){
  float i = position.z, h = level(i);
  float a = TAU*position.y, r = 0.79 + position.x * 0.47;
  float t = uTime * (i == 1.0 ? -0.22 : 0.16);
  float size = i < 0.5 ? 9.0 : (i < 1.5 ? 21.0 : 39.0);
  // The passing star leaves the rose aglow for another half second.
  float after = uFront - h;
  float wave = smoothstep(-8.0, 6.0, after) * (1.0 - smoothstep(6.0, 136.0 + 0.38*h, after));
  float open = smoothstep(-3.0, 27.0, uRise - h);
  float radius = r * size * (0.32 + 0.68*open) * (1.0 + 0.23*wave);
  float tilt = (i == 1.0 ? 0.29 : 0.145)*sin(a + 0.67*t + 1.1*i);
  if (i > 1.5) tilt *= 1.0 - smoothstep(2.2, 4.1, uWide);
  vec3 p = vec3(cos(a)*radius, h + tilt*radius, sin(a)*radius);
  vRose = vec4(r * vec2(cos(a+t), sin(a+t)), wave, open);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
}`;
const ROSE_FS = LIGHT + `
varying vec4 vRose;
float stroke(float d, float width, float px) {
  return (1.0 - smoothstep(0.0, width + px, abs(d))) * min(1.0, width*2.0 / px);
}
void main() {
  float r = length(vRose.xy), a = atan(vRose.y, vRose.x), beat = vRose.z;
  float px = max(fwidth(r), 0.001), detail = 1.0 - smoothstep(0.044, 0.18, px);
  float small = 1.0 - smoothstep(0.018, 0.07, length(fwidth(vRose.xy)));
  float petal = abs(cos(4.0*a)), facet = abs(fract(8.0*a/TAU + 0.5)*2.0-1.0);
  float rose = stroke(r - (0.48 + 0.41*petal), 0.011, px);
  rose += stroke(r - (0.49 + 0.30*abs(sin(4.0*a))), 0.009, px);
  rose += 0.62*stroke(r - (0.77 + 0.14*facet), 0.009, px);
  float diamond = abs(r - 1.0) + facet*0.49;
  float gems = stroke(diamond - 0.135, 0.016, px) + 2.0*glow(diamond*23.0);
  float bars = max(0.0,cos(64.0*a)) * smoothstep(1.025, 1.045, r) * (1.0-smoothstep(1.07, 1.078, r));
  float rim = stroke(r - 1.0, 0.019 + 0.014*(1.0-small), px) + 0.55*stroke(r - 0.913, 0.009, px);
  float glint = pow(max(0.0, cos(a*4.0 - uTime*1.6)), 18.0);
  float pattern = rim + detail*(rose*0.76 + gems + 0.65*bars*small + stroke(r - 0.48, 0.012, px));
  float veil = glow((r - 0.97)*10.0) * (0.22 + 0.37*glint + 0.16*(1.0-small)) + glow((r-0.7)*6.0)*0.08;
  float fade = smoothstep(0.32, 0.45, r) * (1.0-smoothstep(1.15, 1.26, r));
  vec3 col = jewel(uThread) * (veil + pattern) + uThread * pattern * (0.47 + 2.55*glint);
  light(col, pattern*1.26 + veil, uPower * vRose.w * fade * (1.0 + 1.15*beat));
}`;

// A star at the cross and each rose, one travelling star on the wave and a shower of embers. Quads let the
// long horizontal rays leave the frame without clipping the rest of the star.
const STARS = 5, SPARKS = LITE ? 150 : 410;
const STAR_VS = COMMON + `
varying vec2 vQ;
varying vec2 vStar;
void main() {
  float i = position.z, t = uTime;
  vec3 p = vec3(0.0);
  vec2 size;
  float power, star = 1.0 - step(${STARS}.0, i);
  if (star > 0.5) {
    float h = i < 0.5 ? 0.45 : (i > 3.5 ? uFront : level(i-1.0));
    float beat = pulse(h);
    float radius = i < 0.5 ? 12.0 : (i > 3.5 ? 19.0 : 7.0 + 0.14*h);
    p.y = h;
    size = vec2(1.62, 0.83)*radius * (1.0 + 0.5*beat);
    power = (i < 0.5 ? 1.0 : 0.64) * (0.92 + 0.08*sin(t*2.2+i)) + 1.65*beat;
    if (i > 3.5) power *= smoothstep(-1.0, 2.0, h);
    power *= lit(h+0.5) * (1.0 - smoothstep(H-110.0, H, h));
  } else {
    vec3 seed = fract(i * vec3(0.618034,0.754878,0.414214));
    float k = fract(seed.x + (0.035 + seed.y*0.045)*t);
    float h = k*k*(120.0 + 204.0*seed.z);
    float a = seed.y*TAU + t*0.42 + k*3.0;
    float r = (2.0 + 15.0*seed.z + 0.06*h)*smoothstep(0.0, 7.0, h);
    p = vec3(cos(a)*r, h, sin(a)*r);
    float twinkle = pow(0.5+0.5*sin(t*(2.1+seed.x*2.0)+i), 5.0);
    float dist = distance(cameraPosition, p + modelMatrix[3].xyz);
    float radius = (0.046 + 0.082*seed.y + 0.0019*dist) * (1.0 + 0.55*twinkle);
    size = vec2(radius, radius*(1.0 + 1.15*seed.z));
    power = (0.58 + twinkle*2.9 + pulse(h)) * lit(h) * smoothstep(0.0, 0.18, k);
    power *= (1.0 - smoothstep(0.64, 1.0, k)) * (1.0 - smoothstep(480.0, 1050.0, dist));
  }
  vQ = vec2(position.x, position.y*2.0-1.0);
  vStar = vec2(star,power);
  vec4 mv = modelViewMatrix * vec4(p,1.0);
  if (power > 0.0) mv.xy += vQ * size;
  gl_Position = projectionMatrix * mv;
}`;
export const STAR_FS = LIGHT_FS + `
varying vec2 vQ;
varying vec2 vStar;
void main(){
  vec2 q = abs(vQ);
  float r = length(q);
  if (r > 1.0) discard;
  float core, haze;
  if (vStar.x > 0.5) {
    vec2 d = vec2(q.x*1.95,q.y);
    float l = length(d);
    float streak = glow(q.y * 150.0) * exp(-q.x*3.1);
    float rays = 0.47*glow((d.x - d.y)*95.0) * exp(-l*3.8) + glow(d.x*136.0)*exp(-l*4.2);
    core = 3.2*glow(l*18.0) + 1.35*streak + rays;
    haze = 0.77*glow(l*3.25) + 0.38*glow(q.y*32.0)*exp(-q.x*4.0);
  } else {
    float glint = glow(q.x*26.0)*glow(q.y*2.2) + 0.7*glow(q.y*24.0)*glow(q.x*2.8);
    core = 3.2*exp(-r*r*38.0) + glint;
    haze = 0.5*glow(r*4.5);
  }
  float fade = 1.0 - smoothstep(0.68, 1.0, r);
  vec3 col = mix(uThread, vec3(1.0,0.98,0.82),0.38) * core + jewel(uColor)*haze;
  light(col, haze*0.7 + 0.38*core, fade * vStar.y * uPower);
}`;

// All four materials share the uniforms of this altar. holySample precompiles them with the rest of the event,
// and clearHoly disposes them and their geometry with the group.
export function makeColumn(group, top, index) {
  const u = {
    uTime: { value: index * 2.37 }, uNight: U.night, uWide: { value: 1 }, uPower: { value: 1 },
    uFront: { value: 1000 }, uRise: { value: 1000 }, uRoof: { value: 205 + 18 * index },
    uColor: { value: new THREE.Color() }, uThread: { value: new THREE.Color() },
  };
  function layer(geo, vertexShader, fragmentShader, order) {
    const m = lightMesh(geo, u, vertexShader, fragmentShader, order);
    m.position.y = top;
    group.add(m);
    return m;
  }
  layer(new THREE.PlaneGeometry(2, 1, 1, 32), SHAFT_VS, SHAFT_FS, 18);
  const threads = layer(strips(LITE ? 4 : 6, LITE ? 88 : 144), THREAD_VS, THREAD_FS, 19);
  layer(strips(3, LITE ? 64 : 112), ROSE_VS, ROSE_FS, 20);
  const stars = layer(strips(STARS + SPARKS, 1), STAR_VS, STAR_FS, 21);

  let bell = null;
  return {
    strike(color) { bell = color; },   // 'bell' can precede the next owner update by a second
    tick(dt, distance, age, { wave, burst, col }, taking, held) {
      // The four columns light in sequence. A late join sees the race where it stands.
      const t = age - 0.21 * index;
      const rise = !reduceMotion && t < 3 ? 100 * t + 49 * t * t : 1000;
      u.uRise.value = rise;
      u.uFront.value = wave && !reduceMotion ? (265 + 290 * wave) * wave : rise;
      if (!wave) bell = null;
      // Let the flow speed up as the altar is taken, without a jump in phase. Leave room to see the fight below.
      u.uTime.value += dt * (reduceMotion ? 0.12 : (taking ? 1.65 : 1) + burst * 1.45);
      u.uColor.value.copy(col);
      u.uThread.value.lerp(bell || taking || col, Math.min(1, dt * 10));
      u.uPower.value = (held ? 1.0 : 0.86) * (0.18 + 0.82 * THREE.MathUtils.smoothstep(distance, 5, 43));
      u.uWide.value = 1 + 0.0023 * distance;
      const fine = distance < 1100;
      threads.visible = fine;
      stars.geometry.setDrawRange(0, 6 * (STARS + (fine ? SPARKS : 0)));
    },
  };
}
