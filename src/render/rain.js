import * as THREE from 'three';
import { reduceMotion } from '../core/env.js';
import { U, VIEW, WEAK_GPU, scene } from './renderer.js';
import { COVER_GLSL } from './rain-cover.js';
import { RAIN_LIGHT } from '../world/lamp-light.js';
import { ADD } from './add-blend.js';

/* One instanced quad per drop, no positions to upload per frame. The first LAND drops play all the way
   through impact: the very same quad turns into the spray at the end of its path. The rest fill the air,
   including above the roofs. Both fields wrap in world space, out of sight at the edges of their boxes. */
const LAND = WEAK_GPU ? 520 : 1280, AIR = WEAK_GPU ? 2800 : 6800;
const VS = `#include <common>
${COVER_GLSL}
${RAIN_LIGHT}
attribute vec4 aSeed;
uniform vec4 uWet, uWind;   // centre x,z and radius of the circle (wet.js); drift x,z and velocity x,z
uniform float uTime, uPixel, uRain;
varying vec4 vDrop;          // across, along, age of splash (< 0 in flight), clearance or aspect of ring
varying vec3 vLight;         // strength, light of lamps, variation of the spray
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float size = aSeed.w, speed = 10.5 + 6.0 * size, sail = 1.12 - 0.30 * size;
  vec3 velocity = vec3(uWind.z * sail, -speed, uWind.w * sail);
  vec3 p;
  float age = -1.0, fade = 1.0;
  if (gl_InstanceID < ${LAND}) {
    // Count backwards from the instant of impact. The landing point stays fixed as the eye moves.
    float period = 0.68 + 0.37 * aSeed.x, cycle = uTime / period + aSeed.z;
    vec2 h = fract(aSeed.xy + floor(cycle) * vec2(0.618034, 0.414214));
    vec2 q = mod(h * 30.0 - cameraPosition.xz, 30.0) - 15.0;
    fade = 1.0 - smoothstep(10.0, 15.0, length(q));
    if (fade <= 0.0) return;
    vec2 xz = cameraPosition.xz + q;
    float t = (fract(cycle) - 1.0) * period + 0.17;
    p = vec3(xz.x, max(rainRoof(xz), terrainH(xz)) + 0.035, xz.y);
    p += velocity * min(0.0, t);
    age = t / 0.17;
    fade *= smoothstep(0.0, 0.15, fract(cycle));
    if (age >= 0.0 && ${reduceMotion ? 'true' : 'false'}) return;
  } else {
    vec3 box = vec3(56.0, 26.0, 56.0);
    vec3 drift = vec3(uWind.x * sail, -speed * uTime, uWind.y * sail);
    vec3 q = mod(aSeed.xyz * box + drift - cameraPosition, box) - 0.5 * box;
    fade = (1.0 - smoothstep(16.0, 28.0, length(q.xz))) * (1.0 - smoothstep(8.0, 13.0, abs(q.y)));
    p = cameraPosition + q;
  }
  vec3 d = p - cameraPosition, eye = mat3(viewMatrix) * d;
  float depth = -eye.z, dist = length(d);
  if (depth < 0.35 || abs(eye.x) * projectionMatrix[0][0] > depth + 1.0 ||
      abs(eye.y) * projectionMatrix[1][1] > depth + 1.5) return;
  fade *= smoothstep(uWet.z, uWet.z + 3.0, distance(p.xz, uWet.xy));
  fade *= smoothstep(0.9, 2.8, dist) * (1.0 - 0.48 * smoothstep(6.0, 25.0, dist));
  if (fade <= 0.001) return;
  float px = uPixel * depth / projectionMatrix[1][1];   // metres per pixel here
  float rnd = fract(aSeed.z * 41.3 + aSeed.y * 19.7);
  vec2 c = position.xy;
  if (age < 0.0) {
    // A soft streak along the projected velocity. Cap its length and width through a zoomed sight.
    vec3 travel = -velocity * (0.017 + 0.013 * rnd);
    travel *= min(1.0, 95.0 * px / length(travel));
    float cut = p.y - rainRoof(p.xz);
    if (cut + travel.y <= 0.0) return;
    vec3 line = mat3(viewMatrix) * travel;
    vec3 side = cross(line, eye);
    side *= inversesqrt(max(1e-10, dot(side, side)));
    float w = clamp(0.003 + size * 0.004, 1.1 * px, 2.4 * px);
    float along = c.y * 0.5 + 0.5;
    eye += line * along + side * (c.x * w);
    vDrop = vec4(c.x, along, -1.0, cut + travel.y * along);
  } else {
    // The compressed ring opens to a circle as the eye looks down on it.
    eye.xy += c * clamp(0.085 + 0.065 * size, 3.0 * px, 32.0 * px);
    vDrop = vec4(c, age, clamp(abs(d.y) / dist, 0.13, 1.0));
  }
  vLight = vec3(fade * uRain * (0.34 + 0.66 * size), rainLight(p), rnd);
  gl_Position = projectionMatrix * vec4(eye, 1.0);
}`;

const FS = `
uniform vec3 uSky;
uniform float uFlash;
varying vec4 vDrop;
varying vec3 vLight;
float spray(vec2 c, float t, float aspect, float seed) {
  float r = length(vec2(c.x, c.y / aspect));
  float ring = r - (0.06 + t * 0.82);
  float a = exp(-ring * ring * 155.0) * (1.0 - t) * 0.64;
  for (int i = 0; i < 4; i++) {
    float h = fract(seed * 3.71 + float(i) * 0.618);
    float x = (float(i) - 1.5 + 0.65 * (h - 0.5)) * (0.06 + 0.40 * t);
    float y = (1.0 + 2.0 * h) * t * (1.0 - t) * (1.0 - 0.75 * aspect);
    vec2 v = (c - vec2(x, y)) * vec2(1.4, 1.0);
    a += exp(-dot(v, v) * 125.0) * (1.0 - t * t);
  }
  return min(1.0, a);
}
void main() {
  float a;
  if (vDrop.z < 0.0) {
    if (vDrop.w < 0.0) discard;
    float t = vDrop.y;
    a = (1.0 - smoothstep(0.0, 1.0, abs(vDrop.x))) * smoothstep(0.0, 0.09, t) * (1.0 - t);
  } else {
    a = spray(vDrop.xy, vDrop.z, vDrop.w, vLight.z);
  }
  vec3 light = uSky + vec3(0.52, 0.37, 0.20) * vLight.y + vec3(0.32, 0.38, 0.52) * uFlash;
  gl_FragColor = vec4(light, a * vLight.x);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let rain;
function build() {
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
  geo.instanceCount = LAND + AIR;
  const seed = new Float32Array(geo.instanceCount * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uWet: U.uWet, tRainCover: U.tRainCover, uRainCover: U.uRainCover, uRainCoverY: U.uRainCoverY,
      uTime: { value: 0 }, uPixel: { value: 0 }, uRain: { value: 0 }, uWind: { value: new THREE.Vector4() },
      uFlash: { value: 0 }, uSky: { value: new THREE.Color() },
    },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
    ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor,   // keep the ground tags in the scene alpha
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  rain = new THREE.Mesh(geo, mat); rain.frustumCulled = false; rain.renderOrder = 22; rain.userData.noProbe = true;
  scene.add(rain);
}

const MOON = new THREE.Color(0.065, 0.085, 0.115);
export function rainTick(now, strength, flash) {
  if (strength <= 0.01) { if (rain) rain.visible = false; return; }
  if (!rain) build();
  rain.visible = true;
  const u = rain.material.uniforms, t = (now / 1000) % 1800;
  // The velocity is the derivative of the drift. Multiplying a changing wind by elapsed time
  // would throw the rain sideways faster and faster over the course of the match.
  const k = reduceMotion ? 0 : 1, a = 0.81 * t, b = 1.73 * t;
  u.uWind.value.set(4.4 * t + k * (2.6 * Math.sin(a) + 0.55 * Math.sin(b)), 1.7 * t + k * 1.4 * Math.cos(a),
    4.4 + k * (2.106 * Math.cos(a) + 0.9515 * Math.cos(b)), 1.7 - k * 1.134 * Math.sin(a));
  u.uTime.value = t; u.uPixel.value = 2 / Math.max(1, VIEW.h);
  u.uFlash.value = flash;
  u.uSky.value.copy(scene.fog.color).multiplyScalar(1.35).add(MOON);
  u.uRain.value = strength * (reduceMotion ? 0.18 : 0.36 + 0.055 * Math.cos(a));
}
