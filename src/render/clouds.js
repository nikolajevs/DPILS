import * as THREE from 'three';
import { LITE } from './device.js';
import { POST, U, renderer } from './renderer.js';

/* ---------- the clouds, worked out once ----------
   How thick the clouds are over a point is a sum of ten waves of noise, and a point of the sky asks three times: for
   itself and twice towards the sun. With four random numbers a wave that was a quarter of all the work on the points of
   the screen of a phone at night (Mali-G76, x -1478, z 1296, 2026-12-26), for a picture that only drifts.
   On the light page the sum is drawn once into a square that repeats, and the sky (src/world/terrain.js) and its mirror
   in the water (src/world/water.js) look it up. To repeat, every wave is twice as fine as the one before, not 2.03
   times, and its lattice closes at the edge of the square: the same kind of clouds, only not the very same ones. The
   square is TILE units of the sky wide: from overhead down to where the clouds sink into the haze it is some four units.
   On a computer with a video card of its own the clouds are the very same ones as if each point summed them, and the sky
   costs a fraction of it: the square does not repeat, it is a window on the endless sum (WINDOW units wide, more than four texels to
   the finest wave), and what drifts is only where the sky looks into it. Once the sky has drifted to its edge (every ten
   minutes or so) it is drawn anew a little farther on (cloudsReady, before each frame): a few milliseconds of one frame.
   The water of a computer still sums them in place: it is seldom in the picture.
   Where a float target cannot be drawn into, they are worked out in place as before.

   CLOUD_GLSL: float cloudSum(vec2 p), the sum with mipmaps by the derivatives of p; cloudSumAt (LITE), half as fine, for the ripples of the water;
   CLOUD_U: its uniforms (none in place). */
const TILE = 16, SIZE = LITE ? 1024 : 2048, BAKED_CLOUDS = POST;
const HASH = 'float cnH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }\n';
const CLOUD_U = {};
// the sum as the sky has always had it (src/world/terrain.js)
const SUM_GLSL = `float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cnH(i), cnH(i + vec2(1.0, 0.0)), f.x), mix(cnH(i + vec2(0.0, 1.0)), cnH(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }`;
const TILE_FRAG = `float cnWave(vec2 p, float n) { vec2 i = floor(p), f = p - i, a = mod(i, n), b = mod(i + 1.0, n); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cnH(a), cnH(vec2(b.x, a.y)), f.x), mix(cnH(vec2(a.x, b.y)), cnH(b), f.x), f.y); }
float cnSum(vec2 p, float n) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * cnWave(p, n); p = p * 2.0 + vec2(17.1, 9.2); n *= 2.0; a *= 0.5; } return s; }
void main() { vec2 p = vUv * ${TILE}.0; gl_FragColor = vec4(cnSum(p, ${TILE}.0) + 0.3 * cnSum(p * 0.3125 + 5.3, ${TILE * 0.3125}.0), 0.0, 0.0, 1.0); }`;
const WINDOW_FRAG = `uniform vec4 uCloudAt;\n${SUM_GLSL}\nvoid main() { vec2 p = uCloudAt.xy + vUv / uCloudAt.z; gl_FragColor = vec4(fbm(p) + 0.3 * fbm(p * 0.31 + 5.3), 0.0, 0.0, 1.0); }`;
/* The sky asks for points up to 1.5 / 0.12 units from the drift (at the horizon, where the clouds are gone in the haze) and
   half a unit on, towards the sun; the drift is DRIFT units a second (both: SKY_FRAG, src/world/terrain.js) */
const DRIFT = [0.004, 0.0015], NEED = 12.6, WINDOW = 28, SLACK = WINDOW / 2 - NEED;
let bake = null;
if (BAKED_CLOUDS) {
  const wrap = LITE ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap, anisotropy: 4 });
  CLOUD_U.uClouds = { value: rt.texture }; if (!LITE) CLOUD_U.uCloudAt = { value: new THREE.Vector4(0, 0, 1 / WINDOW, 0) };   // the corner of the window, 1 / its side
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: LITE ? {} : { uCloudAt: CLOUD_U.uCloudAt },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vUv;\n' + HASH + (LITE ? TILE_FRAG : WINDOW_FRAG) });
  const scene = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; scene.add(q);
  bake = () => {
    const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(rt); renderer.render(scene, eye); renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = nu;
    if (LITE) { bake = null; q.geometry.dispose(); mat.dispose(); }
  };
}
// before a picture with a sky in it
let first = true;
function cloudsReady() {
  if (!bake) return; if (LITE) { bake(); return; }
  const at = CLOUD_U.uCloudAt.value, t = U.time.value, x = t * DRIFT[0] - WINDOW / 2, y = t * DRIFT[1] - WINDOW / 2;   // the corner of a window about the drift
  if (!first && Math.abs(at.x - x) < SLACK && Math.abs(at.y - y) < SLACK) return;
  first = false; at.x = x + 0.9 * SLACK; at.y = y; bake();   // ahead of it: it goes along x the most
}
const CLOUD_GLSL = !BAKED_CLOUDS ? '' : LITE ? `uniform sampler2D uClouds;
float cloudSum(vec2 p) { return texture2D(uClouds, p * ${1 / TILE}).r; }
float cloudSumAt(vec2 p) { return textureLod(uClouds, p * ${1 / TILE}, 1.0).r; }
` : `uniform sampler2D uClouds; uniform vec4 uCloudAt;
float cloudSum(vec2 p) { return texture2D(uClouds, (p - uCloudAt.xy) * uCloudAt.z).r; }
`;

export { BAKED_CLOUDS, CLOUD_GLSL, CLOUD_U, cloudsReady };
