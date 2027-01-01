/* The beacon above a marked cargo carrier. One draw: two winding trails, a split ring, the shaft of light
   and the sparks it lifts off the ring. All carriers and the loading sample share the geometry and program. */
import * as THREE from 'three';
import { U, WEAK_GPU } from '../render/renderer.js';
import { ADD } from '../render/add-blend.js';
import { worldSpace } from '../render/world-space.js';
import { strips } from './holy-light.js';

const vertexShader = `
uniform float uTime, uPixel;
varying vec4 vLine;
varying float vRange;
const float TAU = 6.2831853;
void main() {
  float x = position.x, s = position.y, i = position.z, t = uTime;
  // Metres per screen pixel at the carrier. Keep the foot just above the name, even through a scope.
  float px = max(0.1, -modelViewMatrix[3].z) * uPixel / projectionMatrix[1][1];
  float limit = mix(48.0, 30.0, smoothstep(3.0, 8.0, projectionMatrix[1][1]));
  float w = clamp(1.65, 16.0*px, limit*px), h = min(30.0, 510.0*px);
  vec3 p = modelMatrix[3].xyz;
  vec2 eye = cameraPosition.xz - p.xz;
  float d = length(eye);
  eye /= max(0.001, d);
  vec2 side = vec2(eye.y, -eye.x);
  float detail = smoothstep(40.0, 135.0, h/px);
  p.y += 2.0 + max(0.4, 40.0*px) + 0.29*w;
  vLine = vec4(x, s, i, 1.0);
  vec2 sprite = vec2(0.0);
  if (i < 1.5) {
    // Two short, bright heads with long tails winding up the axis.
    float a = TAU*(1.9*s - 0.23*t + 0.5*i);
    float r = w * (0.32 + 0.16*cos(8.0*s - t)) * (1.0 - 0.8*s);
    p.xz += vec2(cos(a), sin(a))*r + side*x*max(2.4*px, 0.10*w);
    p.y += h*s;
    vLine.w = detail * (0.65 + 0.35*dot(eye, vec2(cos(a), sin(a))));
  } else if (i < 3.5) {
    // The split ring releases a travelling echo. Tilt both relative to the eye so they never turn edge-on.
    float age = fract(0.54*t), a = TAU*s, radius = 0.67;
    if (i > 2.5) {
      p.y += age*h*0.38;
      radius = 0.28 + 0.70*age;
      vLine.w = detail*smoothstep(0.0, 0.12, age)*(1.0 - smoothstep(0.15, 0.94, age));
    }
    vec3 right = vec3(side.x, 0.0, side.y), toEye = normalize(cameraPosition - p);
    vec3 tilt = 0.94*toEye - 0.34*cross(toEye, right);
    p += (right*cos(a) + tilt*sin(a))*(radius + 0.14*x)*w;
  } else if (i < 4.5) {
    p.xz += side*x*w;
    p.y += h*s;
    vLine.w = px/w;
  } else {
    vec2 q = vec2(x, 2.0*s - 1.0);
    vLine.xy = q;
    if (i < 5.5) {
      sprite = q * vec2(1.22, 0.40)*w;
    } else {
      float seed = fract(i*0.618034), age = fract(0.31*i + t*(0.21 + 0.22*seed));
      float a = TAU*seed + age*4.2;
      p.xz += vec2(cos(a), sin(a))*w*(0.23 + 0.53*fract(i*0.37))*(1.0 - 0.65*age);
      p.y += age*h*(0.22 + 0.65*seed);
      sprite = q * vec2(1.0, 1.3 + 2.0*age)*max(2.2*px, w*0.095)*(0.55 + 0.6*seed);
      vLine.w = detail * smoothstep(0.0, 0.10, age) * (1.0 - smoothstep(0.4, 1.0, age));
    }
  }
  vRange = 1.0 - smoothstep(500.0, 600.0, d);
  vec4 v = viewMatrix * vec4(p, 1.0);
  v.xy += sprite;
  gl_Position = projectionMatrix * v;
}`;

const fragmentShader = `
uniform float uTime, uNight;
varying vec4 vLine;
varying float vRange;
float glow(float x) { return 1.0 / (1.0 + x*x); }
void main() {
  float x = abs(vLine.x), y = vLine.y, i = vLine.z, t = uTime;
  float hot, red, gain = vLine.w;
  if (i < 1.5) {
    float wave = fract(1.55*y - t*0.42 + i*0.36);
    float head = glow((wave - 0.86)*25.0);
    gain *= (1.0 - smoothstep(0.40, 0.95, y)) * (1.0 - x*x);
    hot = glow(x*5.0) * (0.1 + 1.4*head);
    red = glow(x*2.7) * (0.35 + 1.8*wave*wave*(1.0 - smoothstep(0.86, 1.0, wave)) + head);
  } else if (i < 3.5) {
    float arc = fract(3.0*y + (i < 2.5 ? -0.41 : 0.63)*t);
    gain *= smoothstep(0.0, 0.045, arc) * (1.0 - smoothstep(0.79, 0.87, arc));
    hot = glow(x*5.0) * (0.17 + 1.6*arc*arc);
    red = glow(x*2.4) * 2.1;
  } else if (i < 4.5) {
    // A red envelope, a fine incandescent core and a pulse travelling from the ring to the fading tip.
    float pulse = glow((fract(y*1.35 - t*0.54 + 0.5) - 0.5)*24.0);
    float radius = x / (1.0 - 0.56*y + 0.18*pulse);
    float core = max(0.026, 0.70*vLine.w);
    hot = glow(radius/core) * (1.4 + 2.8*pulse);
    red = 2.7*glow(radius*10.0) + (0.30 + 0.52*pulse)*glow(radius*3.3);
    gain = (1.0 - smoothstep(0.22, 1.0, y)) * (1.0 - x*x);
  } else if (i < 5.5) {
    float r = length(vec2(x*3.0, y));
    float flare = glow(y*24.0) * (1.0 - x);
    gain *= (0.9 + 0.1*cos(t*3.4)) * (1.0 - y*y) * (1.0 - x*x);
    hot = 5.0*glow(r*9.0) + 1.2*flare;
    red = 1.8*glow(r*3.0) + 1.6*flare;
  } else {
    float r2 = x*x + y*y;
    hot = 2.2*exp(-9.0*r2);
    red = 2.4*exp(-3.5*r2);
  }
  // Premultiplied light with a little coverage against the daytime sky. Preserve the scene's terrain alpha.
  gain *= vRange;
  vec3 light = vec3(1.0, 0.012, 0.015)*red + vec3(1.0, 0.60, 0.20)*hot;
  float a = clamp((red*0.66 + hot*0.32)*gain, 0.0, 0.96);
  gl_FragColor = vec4(light * gain * mix(1.0, 0.44, uNight), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// U.time is held still by the game loop for reduced motion.
const geometry = strips(4, WEAK_GPU ? 40 : 64, WEAK_GPU ? 16 : 30);
const material = worldSpace(new THREE.ShaderMaterial({
  uniforms: { uTime: U.time, uNight: U.night, uPixel: { value: 0.002 } },
  vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
  side: THREE.DoubleSide, forceSinglePass: true, ...ADD, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
}));
export function carrierLight() {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.noProbe = true; mesh.renderOrder = 6; mesh.frustumCulled = false;
  mesh.onBeforeRender = () => { material.uniforms.uPixel.value = 2 / window.innerHeight; };
  return mesh;
}
