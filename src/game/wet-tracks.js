import * as THREE from 'three';
import { U, scene } from '../render/renderer.js';
import { macroTex } from '../render/textures.js';
import { worldSpace } from '../render/world-space.js';

/* ---------- what the water leaves on the dry street ----------
   A wheel that comes out of a puddle prints its wet tread on the asphalt, fainter with every metre, and the water it has thrown out
   dries in blots round the puddle. Wet stone is only darker: no shine is drawn (under a clear sky a shining rim of a puddle read
   as a blue stain, src/render/wet.js), and on the streets of the night, damp all over, little of it shows.
   Both are quads of one mesh, written in a ring like the rubber of the skids (src/game/vehicles.js): the oldest give their place to the new.
   Nothing is done for them after that: a quad carries the moment it was laid, and the shader dries it — first where there
   was the least water, so a track breaks up into patches before it is gone. */
const MOST = 2600, DRIES = 48;   // quads; seconds a soaked spot takes by day
const geo = new THREE.BufferGeometry();
{
  const idx = new Uint32Array(MOST * 6);
  for (let i = 0; i < MOST; i++) { const j = i * 4; idx.set([j, j + 2, j + 1, j + 2, j + 3, j + 1], i * 6); }
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 12), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array(MOST * 16), 4).setUsage(THREE.DynamicDrawUsage));   // along, across (−1…1), how wet (negative: a blot, both of the first −1…1), the moment
  geo.setDrawRange(0, 0);
}
const uNow = { value: 0 };
const mat = worldSpace(new THREE.ShaderMaterial({
  name: 'wet-tracks', uniforms: { uNow, uMacro: { value: null }, uDamp: U.uDamp }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'attribute vec4 aWet; varying vec4 vWet; varying vec3 vAt; void main() { vWet = aWet; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D uMacro; uniform float uNow; uniform vec2 uDamp; varying vec4 vWet; varying vec3 vAt;
void main() {
  float age = uNow - vWet.w, d = distance(vAt, cameraPosition), far = 1.0 - smoothstep(55.0, 95.0, d); if (age < 0.0 || far <= 0.0) discard;
  float w = abs(vWet.z), blot = step(vWet.z, 0.0), n = 0.6 * texture2D(uMacro, vAt.xz * 0.23).b + 0.4 * texture2D(uMacro, vAt.zx * 0.71 + 0.3).b, grain = texture2D(uMacro, vAt.xz * 1.3).a, near = 1.0 - smoothstep(2.0, 7.0, d);
  float edge;
  bool boot = vWet.z < -1.5;
  if (boot) {
    w -= 2.0;
    // x heel to toe, y towards the outside. Little pressure under the arch.
    // Split the tread into chevrons up close, let it merge a few metres away.
    float x = vWet.x, y = vWet.y, v = abs(y);
    float heel = length(vec2((x + 0.61) / 0.29, y / 0.68));
    float ball = length(vec2((x - 0.37) / 0.56, (y + 0.06) / 0.79));
    float arch = length(vec2((x + 0.24) / 0.41, (y - 0.41) / 0.24));
    float r = min(min(heel, ball), arch);
    float groove = abs(fract(4.5 * x + 0.55 * v) - 0.5);
    float lug = smoothstep(0.06, 0.21, groove) * smoothstep(0.015, 0.13, v);
    edge = (1.0 - smoothstep(0.82, 1.03, r + 0.45 * (grain - 0.5) + 0.24 * (n - 0.5)))
      * mix(0.86, 0.54 + 0.46 * lug, near) * (1.0 - 0.42 * (1.0 - smoothstep(0.0, 0.32, abs(x + 0.23))));
  } else if (blot > 0.5) { float r = length(vWet.xy); edge = smoothstep(1.0, 0.72, r + 0.75 * (n - 0.35)); }
  else {   // the tread: three grooves along it, the cuts across its shoulders
    float v = abs(vWet.y), groove = smoothstep(0.05, 0.11, abs(v - 0.34)) * smoothstep(0.03, 0.09, v), cut = v > 0.45 ? smoothstep(0.1, 0.28, abs(fract(vWet.x * 26.0 + v * 1.5) - 0.5)) : 1.0;
    edge = smoothstep(1.0, 0.62, v + 0.35 * (n - 0.5) + 0.3 * (grain - 0.5)) * mix(0.9, mix(0.55, 1.0, groove) * mix(0.8, 1.0, cut), near);
  }
  float dry = age / ((boot ? 15.0 : ${DRIES.toFixed(1)}) * (0.3 + 0.7 * w) * (1.0 + uDamp.x)), left = w * (1.0 - dry);   // by night it takes twice as long
  float k = smoothstep(0.0, 0.3, left - (0.33 * n + 0.14 * grain) * (0.4 + dry)) * edge * min(1.0, 0.45 + w) * far * mix(1.0, 0.45, uDamp.x);
  if (k < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, mix(0.25, 0.4, blot) * k);   // the wheel behind runs over the track of the one before it: two layers of a tread make the darkness of a blot
}`
}));
mat.uniforms.uMacro.value = macroTex();
const mesh = new THREE.Mesh(geo, mat);
mesh.frustumCulled = false; mesh.userData.noProbe = true; mesh.name = 'skid-wet'; scene.add(mesh);   // in the scene from the start: its shader is compiled with the city's. The mirror of the street leaves it out (by its name)
const P = geo.attributes.position, A = geo.attributes.aWet; let n = 0, newest = -1e9;
function write(p, a) {
  const i = n++ % MOST; P.array.set(p, i * 12); A.array.set(a, i * 16);
  P.addUpdateRange(i * 12, 12); A.addUpdateRange(i * 16, 16); P.needsUpdate = A.needsUpdate = true;
  geo.setDrawRange(0, Math.min(n, MOST) * 6);
}
// a piece of a track, from one end { x, y, z, w (how wet), u (metres along) } to the other; half: half the width of the tyre
function wetTrack(a, b, half) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * half, nz = dx / l * half, t = newest = uNow.value;
  write([a.x + nx, a.y, a.z + nz, a.x - nx, a.y, a.z - nz, b.x + nx, b.y, b.z + nz, b.x - nx, b.y, b.z - nz], [a.u, 1, a.w, t, a.u, -1, a.w, t, b.u, 1, b.w, t, b.u, -1, b.w, t]);
}
// a blot of the half width r, pulled out to `long` times that along (dx, dz), wet from `after` seconds on
function wetBlot(x, y, z, r, dx, dz, long, w, after, side = 0) {
  const ax = dx * r * long, az = dz * r * long, bx = -dz * r, bz = dx * r, t = uNow.value + after; newest = Math.max(newest, t);
  const across = side || 1, tag = side ? -2 - w : -w;   // -3…-2 sole, -1…0 blot, 0…1 tyre
  write([x - ax + bx, y, z - az + bz, x - ax - bx, y, z - az - bz, x + ax + bx, y, z + az + bz, x + ax - bx, y, z + az - bz], [-1, across, tag, t, -1, -across, tag, t, 1, across, tag, t, 1, -across, tag, t]);
}
const wetPrint = (x, y, z, dx, dz, side, w) => wetBlot(x, y, z, 0.082, dx, dz, 2.08, w, 0, side);
function wetTick(dt) {
  uNow.value += dt;
  if (n && uNow.value - newest > 2 * DRIES + 1) { n = 0; geo.setDrawRange(0, 0); }   // all of it is dry
}
function wetClear() { n = 0; geo.setDrawRange(0, 0); }

export { wetBlot, wetClear, wetPrint, wetTick, wetTrack };
