import * as THREE from 'three';
import { POST, U, renderer } from '../render/renderer.js';

/* ---------- the ripples of the water ----------
   A square of open water, TILE metres wide, that repeats without a seam: the sum of WAVES sine waves, from 20 cm to
   5 m long, most of them down the wind and the shorter the more scattered. Every wave runs at the speed water gives
   its length (gravity and, for the shortest, the tension of the surface), so the pattern lives and never comes back,
   where the two copies of one picture it replaced only slid over each other. The video card draws the square anew
   for the frames that show it (one pass over 256 × 256 texels), and the water (src/world/water.js) and its
   screen-space mirror (src/render/post.js) read it at three scales.
   Stored are the slope of the surface (x, z) and the square of the slope. In the smaller copies of the picture that
   the card reads far off, the slopes of the ripples cancel out and the surface would turn to glass; the mean of the
   squares keeps what was lost, and its excess over the square of the mean is how rough the water still is at that
   distance: the mirror blurs by it and the sun spreads into a path of light instead of sparkling pixel by pixel. */
const TILE = 16, SIZE = 256, WAVES = 44, WIND = 0.62, SLOPE = 0.062;   // WIND: the direction the waves run, radians from +x to +z; SLOPE: the r.m.s. slope along each axis
const LIST = (() => {
  let seed = 20261; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const out = [], seen = new Set();
  while (out.length < WAVES) {
    const len = 0.21 * Math.pow(25, (out.length + rnd()) / WAVES), cyc = TILE / len, spread = 1.5 - 0.75 * Math.min(1, len / 2.5);
    const a = WIND + (rnd() + rnd() + rnd() - 1.5) * spread * 1.3, x = Math.round(cyc * Math.cos(a)), z = Math.round(cyc * Math.sin(a)), id = x + ',' + z;
    if ((!x && !z) || seen.has(id) || seen.has(-x + ',' + -z)) { seed += 7; continue; }
    seen.add(id);
    const m = Math.hypot(x, z), k = 2 * Math.PI * m / TILE, l = Math.log(TILE / m / 0.8) / 1.25;
    out.push({ x, z, m, w: Math.sqrt(9.81 * k + 7.3e-5 * k * k * k), ph: rnd() * 2 * Math.PI, s: Math.exp(-l * l) });
  }
  const sum = out.reduce((s, o) => s + o.s * o.s / 2, 0), f = SLOPE * Math.SQRT2 / Math.sqrt(sum);
  for (const o of out) o.s *= f;
  return out;
})();
const uW = { value: LIST.map(o => new THREE.Vector4(o.x, o.z, o.s / o.m, 0)) };
const mat = new THREE.ShaderMaterial({
  uniforms: { uW }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform vec4 uW[${WAVES}]; varying vec2 vUv;
void main() {
  vec2 s = vec2(0.0);
  for (int i = 0; i < ${WAVES}; i++) s += uW[i].xy * (uW[i].z * cos(6.2831853 * dot(uW[i].xy, vUv) + uW[i].w));
  gl_FragColor = vec4(s + 0.5, 4.0 * dot(s, s), 1.0);
}`
});
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; scene.add(q); }
const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: POST ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const WAVE_TEX = { value: rt.texture };

/* The slope of the water at p metres (xy) and the variance of the slope of the ripples too small to see there (z), for
   the wind of 1. The square at its own size, one 2.7 times wider turned aside (the lazy swell between the ripples; and
   no eye finds the repeat in the two together), one three times finer for the water at one's feet. All three drift with
   the stream. uTime: declared before it. */
const WAVES_GLSL = `uniform sampler2D uWaves;
vec3 waves(vec2 p) {
  vec2 q = vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y);
  vec3 a = texture2D(uWaves, p / ${TILE}.0 + uTime * vec2(0.012, 0.007)).xyz, b = texture2D(uWaves, q / 43.0 + 0.37 - uTime * vec2(0.004, -0.003)).xyz, c = texture2D(uWaves, q.yx / 5.3 + 0.11 + uTime * vec2(-0.03, 0.022)).xyz;
  a.xy -= 0.5; b.xy -= 0.5; c.xy -= 0.5;
  vec3 left = vec3(a.z, b.z, c.z) * 0.25 - vec3(dot(a.xy, a.xy), dot(b.xy, b.xy), dot(c.xy, c.xy));
  vec2 s = b.xy * 0.62 + c.yx * 0.4;
  return vec3(a.xy * 0.8 + vec2(0.8 * s.x + 0.6 * s.y, 0.8 * s.y - 0.6 * s.x), dot(max(left, 0.0), vec3(0.64, 0.384, 0.16)));
}`;

/* The square for this moment, before the frame that shows water; drawn once and left alone where every pass is dear
   (still: the levels without the mirror of the water), the drift of the lookups moves it there. */
let drawn = -1;
function wavesFrame(still) {
  const t = U.time.value; if (t === drawn || (still && drawn >= 0)) return;
  drawn = t;
  for (let i = 0; i < WAVES; i++) uW.value[i].w = (LIST[i].ph - LIST[i].w * t) % (2 * Math.PI);
  const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = nu;
}

export { WAVES_GLSL, WAVE_TEX, wavesFrame };
