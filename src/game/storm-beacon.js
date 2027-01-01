/* The final point of the storm. The shaft and its two orbits are a distant guide over the roofs.
   The healing circle and the sparks at your feet belong to the street and respect its depth.
   Share the hill event's strip geometry and premultiplied daylight / HDR light. */
import * as THREE from 'three';
import { STORM } from '../../server/storm.mjs';
import { reduceMotion } from '../core/env.js';
import { groundH } from '../fortress/ground-height.js';
import { camera, U, WEAK_GPU } from '../render/renderer.js';
import { macroTex } from '../render/textures.js';
import { worldSpace } from '../render/world-space.js';
import { walkLift } from '../world/terrain.js';
import { LIGHT_FS, STAR_FS, lightMesh, strips } from './holy-light.js';

const GOLD = LIGHT_FS + `
const vec3 amber = vec3(1.0, 0.32, 0.018);
const vec3 gold = vec3(1.0, 0.58, 0.075);
const vec3 hot = vec3(1.0, 0.85, 0.50);
float line(float d, float halfWidth, float px) {
  return (1.0 - smoothstep(max(0.0, halfWidth - px), halfWidth + px, abs(d))) * min(1.0, 1.6*halfWidth/px);
}
`;

// One section through the shaft, upright even when the camera rolls. Only the guide bypasses
// the far plane: the far side of the city may lie beyond it at the lower graphics settings.
const GUIDE = `
uniform float uWide, uStar, uStrength, uFar;
vec4 projectGuide(vec4 eye) {
  vec4 p = projectionMatrix * eye;
  p.z = min(p.z, p.w * 0.99999);
  return p;
}
`;
const SHAFT_VS = GUIDE + `
varying vec2 vP;
void main() {
  vec3 axis = modelMatrix[3].xyz;
  vec2 eye = cameraPosition.xz - axis.xz;
  vec2 side = vec2(eye.y, -eye.x) / max(length(eye), 0.001);
  float h = uv.y * 880.0;
  float x = position.x * (16.0 + 13.0*smoothstep(380.0, 880.0, h));
  vP = vec2(x, h);
  gl_Position = projectGuide(viewMatrix * vec4(axis + vec3(side.x*x*uWide, h, side.y*x*uWide), 1.0));
}`;

const SHAFT_FS = GOLD + `
uniform float uWide, uStar, uStrength, uFar;
uniform sampler2D tNoise;
varying vec2 vP;
void main() {
  float h = vP.y, t = uTime;
  float fan = smoothstep(380.0, 880.0, h);
  float w = mix(0.26, 1.0, smoothstep(0.0, 10.0, h)) + 1.5*fan;
  float x = vP.x/w, r = abs(x);
  // Long rippling sheets, a white-hot spine and a surge climbing through both.
  float y = h / uWide;
  vec4 billow = texture2D(tNoise, vec2(x*0.031 + 0.027*t, y*0.008 - 0.11*t));
  float fold = x + (billow.r - 0.5)*1.6 + 0.22*sin(y*0.51 - t*1.6);
  vec4 silk = texture2D(tNoise, vec2(fold*0.13, y*0.012 - t*0.19));
  float strands = smoothstep(0.29, 0.81, dot(silk.rgb, vec3(0.48,0.31,0.21)));
  float surge = pow(0.5 + 0.5*cos(0.18*y - 2.45*t), 8.0);
  float core = glow(r / (0.23 + 0.09*surge));
  float fire = glow(x*0.96) * (0.95 + 0.46*strands + 0.38*surge);
  float veil = glow(fold*0.31) * (0.10 + 0.53*strands*strands + 0.09*surge);
  vec3 col = hot*core*4.1 + gold*fire*1.32 + amber*veil;
  float cover = core + 0.78*fire + 0.68*veil;

  // A cut diamond suspended in the light. Leave the point of the star clear in bright clouds.
  vec2 q = abs(vec2(vP.x, (h - uStar)/uWide));
  float gem = q.x*1.36 + q.y;
  float px = max(0.01, 0.58*fwidth(gem));
  float edge = line(gem - 4.2, 0.23, px);
  float inside = 1.0 - smoothstep(4.0 - px, 4.0 + px, gem);
  float sun = glow(length(q)*2.2)*4.1 + glow(q.x*4.2)*glow(q.y*0.56)*2.0;
  float flare = glow(q.y*5.2)*exp(-q.x*0.29) + 0.25*glow(q.y*1.8)*exp(-q.x*0.17);
  col = mix(col, amber * (0.08 + 0.24*step(q.y, 1.36*q.x)) + hot*sun, inside);
  col += gold * (2.7*edge + 0.52*glow((gem-4.2)*1.5)) + hot*flare*1.7;
  cover = max(cover, inside + edge);
  float foot = mix(0.08 + 0.92*smoothstep(1.5, 4.4, h) + 0.45*glow(h*3.0), 1.0, uFar);
  float fade = (1.0 - fan) * (1.0 - smoothstep(11.0, 15.9, r));
  light(col, cover, fade * foot * uStrength);
}`;

// Four streamers gather at the star. Two tilted arcs cross around it, each with a bright moving tip.
const THREAD_VS = GUIDE + `
uniform float uTime;
varying vec2 vLine;
const float TAU = 6.2831853;
void main() {
  float i = position.z, s = position.y, t = uTime, x = position.x;
  vec3 p = modelMatrix[3].xyz, eye = cameraPosition - p;
  vec3 right = vec3(eye.z, 0.0, -eye.x) / max(length(eye.xz), 0.001);
  float lit;
  if (i < 4.0) {
    // Offset across the shaft, so a tight bend never folds a ribbon back over itself.
    float a = i*2.40 + (s*9.2 - t*0.91)*(i < 2.0 ? 1.0 : -0.75) + 0.32*sin(17.0*s - t + i);
    float r = (2.1 + 1.3*sin(7.0*s + i*2.5 - t*0.56) + i*0.48) * smoothstep(0.0, 0.25, s);
    r *= 1.0 - 0.94*smoothstep(0.76, 1.0, s);
    float h = s*uStar;
    p += vec3(r*cos(a)*uWide, h, r*sin(a)*uWide) + right * (x*uWide);
    lit = (0.25 + pow(0.5 + 0.5*cos(s*16.0 - 2.6*t + i), 3.0)) *
      mix(smoothstep(1.65, 3.7, h), smoothstep(0.03,0.27,s), uFar) * (1.0 - smoothstep(0.69,0.93,s));
  } else {
    // Bank in opposite directions around the sight line. Neither orbit turns edge-on.
    float side = i == 4.0 ? 1.0 : -1.0;
    float a = s*TAU + side*t, bank = side*(0.29 + 0.12*sin(0.53*t));
    p.y += uStar;
    vec3 n = normalize(cameraPosition - p), up = cross(n, right);
    vec3 major = right*cos(bank) + up*sin(bank);
    vec3 minor = n*0.937 + cross(n, major)*0.35;
    p += (cos(a)*major + sin(a)*minor) * uWide * ((i == 4.0 ? 9.2 : 7.3) + 0.86*x);
    lit = (0.25 + 2.1*s*s*s)*smoothstep(0.0,0.05,1.0-s);
  }
  vLine = vec2(x, lit);
  gl_Position = projectGuide(viewMatrix * vec4(p,1.0));
}`;
const THREAD_FS = GOLD + `
uniform float uStrength;
varying vec2 vLine;
void main() {
  float x = vLine.x;
  float strand = glow(6.5*x), haze = glow(2.4*x);
  vec3 c = mix(gold, hot, 0.25*vLine.y)*strand*2.2 + amber*haze*0.65;
  light(c, strand + 0.36*haze, uStrength * vLine.y * (1.0 - x*x));
}`;

// A depth-tested mesh fitted to the actual street. Its coordinates stay in metres as the last wall
// closes: only the light shrinks, so the mesh never has to be rebuilt during the fight.
const RING_VS = `
varying vec2 vP;
void main() {
  vP = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const RING_FS = GOLD + `
uniform float uRadius, uBoost, uRingFade;
varying vec2 vP;
void main() {
  vec2 p = vP / max(0.01, uRadius);
  float r = length(p);
  float px = max(0.0001, 0.60*fwidth(r));
  if (r >= 1.13) discard;
  float a = atan(p.y, p.x + 0.00001);
  float t = uTime;
  float fine = 1.0 - smoothstep(0.014, 0.08, px);
  // A fixed hairline at the limit of the bonus, moving highlights and inward-pointing notches.
  float rim = line(r - 1.0, 0.014, px);
  float chase = pow(0.5 + 0.5*cos(3.0*a - t*1.65), 5.0);
  float track = line(r - 0.955, 0.0045, px) + line(r - 0.74, 0.005, px);
  float tick = smoothstep(0.42, 0.66, cos(80.0*a)) * line(r - 0.922, 0.016, px);
  float notch = abs(fract(a*8.0/TAU + 0.5) - 0.5);
  float chevron = line(r - 0.62 - 0.54*notch, 0.008, px) * (1.0 - smoothstep(0.11, 0.18, notch));
  // Eight medical crosses in lozenges. Between them a broken band with light travelling along it.
  vec2 q = vec2(notch*0.67, abs(r - 0.85));
  float badge = line(q.x + q.y - 0.105, 0.006, px);
  float cross = 1.0 - smoothstep(0.0, px, max(min(q.x,q.y) - 0.017, max(q.x,q.y) - 0.056));
  float band = line(r - 0.85, 0.008, px) * smoothstep(0.19, 0.22, notch);
  float seal = line(r - 0.22, 0.009, px) + line(r - 0.255, 0.004, px);
  seal += line(abs(p.x) + abs(p.y) - 0.17, 0.008, px);
  float wave = fract(0.37*t);
  float ripple = glow((r - wave)*22.0) * sin(wave*3.14159);
  float bed = (1.0 - smoothstep(0.95, 1.0, r)) * (0.052 + 0.08*uBoost + 0.13*ripple);
  float rays = pow(abs(cos(a*4.0)), 18.0) * glow((r-0.26)*7.0);
  float detail = fine*(0.62*track + 0.63*tick*smoothstep(0.06,0.11,notch) + badge + 0.8*chevron + seal + band*(0.46 + 1.8*chase));
  float goldLight = (0.65 + 1.1*chase)*glow((r-1.0)*24.0) + glow(r*8.0)*1.6;
  vec3 col = amber*(bed + goldLight) + gold*(detail + rim*1.6 + rays*0.55) + hot*(2.3*cross*fine + rim*chase);
  float fade = 1.0 - smoothstep(1.02, 1.13, r);
  light(col, 1.5*bed + 0.42*goldLight + 0.8*detail + rim + cross*fine, fade*uRingFade);
}`;

// Tiny glints shed by the ring and caught in the updraft. Use quads instead of point sprites so
// the size stays bounded even when a spark passes through the camera.
const SPARK_VS = `
uniform float uTime, uRadius, uWide, uStar, uStrength, uRingFade;
varying vec2 vQ, vStar;
void main() {
  float i = position.z, t = uTime;
  vec3 seed = fract((i + 1.0)*vec3(0.618034, 0.754878, 0.414214));
  float k = fract(seed.x + (0.13 + 0.16*seed.z)*t);
  float a = seed.y*6.2831853 + k*(i < 90.0 ? 0.21 : 2.8);
  float r = i < 90.0 ? uRadius*(0.84 + 0.16*seed.z - 0.09*k) : uWide*(1.0 + 5.2*seed.z)*smoothstep(0.0,0.56,k);
  float h = i < 90.0 ? 0.10 + k*(0.55 + seed.z*0.8) : k*k*uStar*1.22;
  vec4 eye = modelViewMatrix * vec4(r*cos(a), h, r*sin(a), 1.0);
  float glint = pow(0.5 + 0.5*cos(3.1*t + i), 4.0);
  float size = min(0.045 + 0.036*glint, max(0.0, -eye.z)*0.008) + max(0.0, -eye.z)*0.0035;
  float bright = (i < 90.0 ? uRingFade : uStrength) * (0.7 + 1.85*glint);
  vQ = vec2(position.x, position.y*2.0-1.0);
  vStar = vec2(0.0, bright * smoothstep(0.0, 0.18, k) * (1.0 - smoothstep(0.64, 1.0, k)));
  eye.xy += vQ * vec2(size, size*(1.25 + 1.2*seed.z));
  gl_Position = projectionMatrix * eye;
}`;

const smooth = THREE.MathUtils.smoothstep;
export function makeStormBeacon() {
  const group = new THREE.Group();
  group.name = 'stormBeacon'; group.visible = false; group.userData.noProbe = true;
  const u = {
    uTime: { value: 0 }, uNight: U.night, tNoise: { value: macroTex() }, uPower: { value: 1 },
    uColor: { value: new THREE.Color(1, 0.62, 0.12) }, uThread: { value: new THREE.Color(1, 0.65, 0.13) },
    uRadius: { value: STORM.healR }, uBoost: { value: 0 }, uRingFade: { value: 0 },
    uWide: { value: 1 }, uStar: { value: 10 }, uStrength: { value: 0 }, uFar: { value: 0 },
  };
  function layer(geometry, vs, fs, order, guide = false) {
    const mesh = lightMesh(geometry, u, vs, fs, order);
    // Keep the ground heights in the scene alpha intact (post.js).
    Object.assign(worldSpace(mesh.material), { depthTest: !guide, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    group.add(mesh);
    return mesh;
  }
  const span = STORM.healR * 2.3;
  const disk = new THREE.PlaneGeometry(span, span, 32, 32).rotateX(-Math.PI / 2);
  const ring = layer(disk, RING_VS, RING_FS, 18);
  const sparks = layer(strips(WEAK_GPU ? 145 : 270, 1), SPARK_VS, STAR_FS, 19);
  const shaft = layer(new THREE.PlaneGeometry(2, 1, 1, 16), SHAFT_VS, SHAFT_FS, 21, true);
  const threads = layer(strips(6, WEAK_GPU ? 56 : 96), THREAD_VS, THREAD_FS, 22, true);

  function place({ x, z }) {
    const base = groundH(x, z);
    group.position.set(x, base, z);
    const pos = disk.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = x + pos.getX(i), pz = z + pos.getZ(i), g = groundH(px, pz);
      const floor = walkLift(px, pz, g);
      pos.setY(i, (Math.abs(floor - g) < 0.5 ? floor : g) + 0.10 - base);
    }
    pos.needsUpdate = true;
  }

  function tick(dt, radius, inside) {
    const d = Math.hypot(group.position.x - camera.position.x, group.position.z - camera.position.z);
    const zoom = smooth(camera.fov, 16, 54);
    if (!reduceMotion) u.uTime.value += dt;
    u.uRadius.value = radius;
    u.uBoost.value += ((inside ? 1 : 0) - u.uBoost.value) * Math.min(1, dt * 5);
    u.uRingFade.value = (1 - smooth(d, 65, 120)) * smooth(radius, 0, 0.65);
    u.uFar.value = smooth(d, 80, 260);
    // Keep the entire crown above a standing player and cap its angular size up close.
    u.uWide.value = (0.62 * (1 - Math.exp(-d / 37)) + 0.0065 * d) * (0.26 + 0.74 * zoom);
    u.uStar.value = 4.3 + 0.145 * d / (1 + d / 6800);
    u.uStrength.value = smooth(d, 5, 24) * (0.025 + 0.975 * zoom);
    u.uPower.value = (1 - smooth(d, 290, 550)) * zoom;
    ring.visible = u.uRingFade.value > 0;
    sparks.visible = u.uPower.value > 0 && radius > 0;
    shaft.visible = threads.visible = u.uStrength.value > 0.002;
  }
  return { group, place, tick };
}
