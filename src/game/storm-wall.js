import * as THREE from 'three';
import { reduceMotion } from '../core/env.js';
import { DOME, domeNoise } from '../render/cloud-dome.js';
import { renderer, WEAK_GPU } from '../render/renderer.js';
import { macroTex } from '../render/textures.js';

/* The cylinder stands on the gameplay boundary. Wind moves the weather around it, never the line
   on the ground. Sample in metres about the axis: no UV seam, and no changing integer number of
   repetitions to make the pattern jump when the circle shrinks. */
const VS = `#include <common>
uniform float uTurn;
varying vec3 vW;
varying vec2 vWind, vNormal;
varying float vGround;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vGround = terrainH(w.xz);
  vNormal = normal.xz;
  float c = cos(uTurn), s = sin(uTurn);
  vWind = mat2(c, -s, s, c) * vNormal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FS = `
uniform sampler2D tWeather;
uniform float uRadius, uTime, uOutside, uLum, uDrive;
uniform vec4 uS1, uS2;
varying vec3 vW;
varying vec2 vWind, vNormal;
varying float vGround;

// Two projections of the same sheet. At glancing angles the other axis takes over.
// The four channels of the city's noise texture have different scales and are mipmapped.
vec4 sheet(vec2 q, float y, vec2 scale) {
  vec4 x = texture2D(tWeather, vec2(q.x, y) * scale);
  vec4 z = texture2D(tWeather, vec2(q.y, y) * scale);
  return mix(x, z, smoothstep(0.18, 0.82, vWind.x * vWind.x));
}
#ifdef VOLUME
uniform highp sampler3D tShape;
// Several layers along the line of sight. A higher sample tells which crests catch light.
// The same 3D noise as the sky, rolled sideways and sheared at the base of the cloud.
vec2 bank(vec3 p, vec3 ray) {
  float cover = 0.0, light = 0.0;
  float air = textureLod(tShape, p / 1580.0, 0.0).r;
  float tower = smoothstep(0.39, 0.79, air);
  for (int i = 0; i < 6; i++) {
    vec3 q = p + ray * (float(i) * 16.0);
    float h = q.y;
    q.y = h * 1.23 - uTime * 2.4;
    q.x += 0.36 * h + 1.7 * uTime;
    float lump = textureLod(tShape, q / 538.0, 0.0).r;
    float curl = textureLod(tShape, q.zxy / 124.0 + vec3(0.0, 0.0, uTime * 0.038), 0.0).r;
    float overhead = textureLod(tShape, q / 538.0 + vec3(-0.027, 0.060, 0.012), 0.0).r;
    float base = smoothstep(12.0, 108.0 - 44.0 * tower, h);
    float cap = 1.0 - smoothstep(97.0 + 80.0 * tower, 214.0 + 222.0 * tower, h);
    float density = mix(lump, curl, 0.28) + (0.25 + 0.09 * tower) * base * cap;
    float w = (1.0 - cover) * smoothstep(0.67, 0.94, density) * smoothstep(0.0, 0.35, cap);
    float lit = clamp(0.26 + 1.8 * (lump - overhead) + 0.81 * (curl - 0.57), 0.0, 1.0);
    light += w * (0.09 + lit * (0.25 + 0.83 * smoothstep(38.0, 224.0, h))) * (1.0 - 0.09 * float(i));
    cover += w;
  }
  return vec2(cover, light);
}
#else
vec2 bank(vec3 p, vec3 ray) {
  vec4 n = sheet(p.xz, p.y - uTime * 2.4, vec2(0.0025, 0.0048));
  float a = dot(n.rgb, vec3(0.55, 0.30, 0.15));
  float profile = smoothstep(14.0, 104.0, p.y) * (1.0 - smoothstep(154.0, 400.0, p.y));
  float cover = smoothstep(0.6, 1.15, a + profile * 0.84);
  return vec2(cover, cover * (0.08 + 0.42 * a));
}
#endif

float flash(vec4 s) {
  vec3 d = vW - s.xyz;
  d.y *= 0.43;
  return s.w * exp(-length(d) * 0.013);
}
void main() {
  vec3 eye = vW - cameraPosition;
  float dist = length(eye), h = max(0.0, vW.y - vGround);
  vec3 ray = eye / max(dist, 0.01);
  float grazing = 1.0 - abs(dot(ray.xz, vNormal));
  float far = smoothstep(24.0, 280.0, dist);
  vec2 p = vWind * uRadius, tangent = vec2(-vWind.y, vWind.x);
  float t = uTime;
  // Gusts through the rain. Broad swathes break into narrow streaks as the drops fall.
  vec4 wind = sheet(p, vW.y + 4.0 * t, vec2(0.004, 0.012));
  vec2 slant = p + tangent * (0.22 * h + 1.7 * (wind.g - 0.5));
  vec4 veil = sheet(slant, vW.y + 12.0 * t, vec2(0.020, 0.004));
  vec4 fine = sheet(slant + tangent * (veil.b - 0.5) * 0.24, vW.y + 16.0 * t, vec2(0.090, 0.012));
  float shower = dot(veil, vec4(0.48, 0.26, 0.18, 0.08));
  float rain = smoothstep(0.24, 0.79, 0.66 * shower + 0.34 * wind.r);
  float streak = smoothstep(0.48, 0.89, dot(fine.gba, vec3(0.26, 0.44, 0.30))) * rain;

  // Deep blue squalls under a rolling bank of cloud. Apply the same turn to the sight line.
  vec2 d = vWind * dot(ray.xz, vNormal) + tangent * dot(ray.xz, vec2(-vNormal.y, vNormal.x));
  vec2 cloud = vec2(0.0);
  if (h > 8.0) cloud = bank(vec3(p.x, h, p.y), vec3(d.x, ray.y, d.y));
  cloud *= smoothstep(8.0, 50.0, h);
  float top = 1.0 - smoothstep(240.0, 445.0, h);
  float deck = 1.0 - smoothstep(60.0, 230.0, h);
  vec3 cold = mix(vec3(0.06, 0.46, 1.0), vec3(0.32, 0.17, 1.0), uOutside);
  vec3 col = mix(vec3(0.009, 0.016, 0.065), vec3(0.047, 0.079, 0.18), wind.r);
  col += cold * (rain * 0.18 + streak * 0.22 + 0.08 * grazing) * deck;
  float high = smoothstep(40.0, 225.0, h);
  col = mix(col, mix(vec3(0.007, 0.010, 0.034), vec3(0.036, 0.050, 0.093), high), cloud.x);
  col += cloud.y * vec3(0.18, 0.235, 0.34);
  col += vec3(0.054, 0.065, 0.11) * smoothstep(400.0, 2100.0, dist);
  // Torn ribbons of charged mist rise against the falling rain. The brightest thread follows
  // the terrain, narrow at the player's feet and still legible from a rooftop.
  vec4 mist = sheet(p - 0.52 * h * tangent, h - 1.6 * t, vec2(0.049, 0.064));
  vec4 wisp = sheet(p + tangent * (1.3 * mist.b - h), h - 2.5 * t, vec2(0.14, 0.14));
  float foam = dot(mist, vec4(0.38, 0.28, 0.24, 0.10));
  float roll = smoothstep(0.30, 0.72, foam * 0.6 + wisp.r * 0.22 + wisp.b * 0.18);
  float arc = abs(h - 0.13 - (0.1 + 0.8 * foam * foam + 0.11 * mist.a) * wind.g);
  float aa = min(0.55, fwidth(h));
  float edge = 1.0 - smoothstep(0.0, 0.032 + aa, arc);
  float hem = exp(-h / (0.55 + 3.1 * foam)) * (0.2 + 0.7 * roll + 0.4 * rain);
  float scud = exp(-h * 0.085) * roll;
  float power = 0.78 + 0.32 * uDrive;
  col += power * (cold * (hem + edge) + vec3(0.49, 0.87, 1.0) * (edge + exp(-h * 4.5)));
  col += vec3(0.135, 0.24, 0.52) * scud;
  float bolt = flash(uS1) + flash(uS2);
  col += vec3(0.33, 0.52, 1.0) * bolt * (0.45 + rain + 2.4 * cloud.y);

  float alpha = (0.31 + 0.32 * rain + 0.12 * grazing + 0.18 * scud + 0.34 * far) * deck;
  alpha = mix(alpha, 0.985, cloud.x);
  alpha += 0.36 * hem + 0.62 * edge + 0.18 * bolt;
  // Let the street resolve through the curtain as the player crosses it, especially coming back in.
  alpha *= mix(0.12, 1.0, smoothstep(0.3, 7.0, dist)) * (1.0 - 0.27 * uOutside * deck);
  gl_FragColor = vec4(col * uLum, min(0.99, alpha) * top);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeStormWall() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uTurn: { value: 0 }, uDrive: { value: 0 }, uLum: { value: 1 }, uOutside: { value: 0 },
      uRadius: { value: 1 }, uS1: { value: new THREE.Vector4() }, uS2: { value: new THREE.Vector4() },
      tWeather: { value: macroTex() }, tShape: { value: null },
    },
    defines: DOME && !WEAK_GPU ? { VOLUME: 1 } : {},
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: false,   // outside, see the far bank through the near one
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, WEAK_GPU ? 512 : 1024, 1, true), mat);
  wall.renderOrder = 20; wall.frustumCulled = false; wall.visible = false; wall.userData.noProbe = true;
  return wall;
}

export function moveStormWall(wall, c, dt, outside, closing) {
  wall.scale.set(c.r, 540, c.r);
  wall.position.set(c.x, 215, c.z);
  const u = wall.material.uniforms;
  u.uRadius.value = c.r; u.uOutside.value = outside;
  u.uLum.value = Math.min(1.35, Math.max(0.7, 1.05 / (renderer.toneMappingExposure || 1)));
  u.tShape.value = domeNoise();
  // Integrate the angular speed. Using time / radius would spin up the whole history of the
  // storm at each contraction. The gusts pick up smoothly as a hold ends.
  const speed = reduceMotion ? 0.15 : 1;
  u.uDrive.value += ((closing ? 1 : 0) - u.uDrive.value) * (1 - Math.exp(-dt * 1.8));
  u.uTime.value += dt * speed;
  u.uTurn.value += dt * speed * (3.4 + 3.8 * u.uDrive.value + 0.7 * Math.sin(u.uTime.value * 0.8)) / Math.max(c.r, 42);
}
