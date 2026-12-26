import * as THREE from 'three';
import { LITE } from './device.js';
import { POST, renderer } from './renderer.js';

/* ---------- the clouds, worked out once ----------
   How thick the clouds are over a point is a sum of ten waves of noise, and a point of the sky asks three times: for
   itself and twice towards the sun. With four random numbers a wave that was a quarter of all the work on the points of
   the screen of a phone at night (Mali-G76, x -1478, z 1296, 2026-12-26), for a picture that only drifts.
   On the light page the sum is drawn once into a square that repeats, and the sky (src/world/terrain.js) and its mirror
   in the water (src/world/water.js) look it up. To repeat, every wave is twice as fine as the one before, not 2.03
   times, and its lattice closes at the edge of the square: the same kind of clouds, only not the very same ones. The
   square is TILE units of the sky wide: from overhead down to where the clouds sink into the haze it is some four units.
   Elsewhere, and where a float target cannot be drawn into, they are worked out in place as before.

   CLOUD_GLSL: float cloudSum(vec2 p), the sum with mipmaps by the derivatives of p; cloudSumAt, half as fine, for the ripples of the water;
   CLOUD_U: its uniforms (none in place). */
const TILE = 16, SIZE = 1024, BAKED_CLOUDS = LITE && POST;
const HASH = 'float cnH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }\n';
const CLOUD_U = {};
let bake = null;
if (BAKED_CLOUDS) {
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  CLOUD_U.uClouds = { value: rt.texture };
  bake = () => {
    const mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vUv;\n' + HASH + `float cnWave(vec2 p, float n) { vec2 i = floor(p), f = p - i, a = mod(i, n), b = mod(i + 1.0, n); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cnH(a), cnH(vec2(b.x, a.y)), f.x), mix(cnH(vec2(a.x, b.y)), cnH(b), f.x), f.y); }
float cnSum(vec2 p, float n) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * cnWave(p, n); p = p * 2.0 + vec2(17.1, 9.2); n *= 2.0; a *= 0.5; } return s; }
void main() { vec2 p = vUv * ${TILE}.0; gl_FragColor = vec4(cnSum(p, ${TILE}.0) + 0.3 * cnSum(p * 0.3125 + 5.3, ${TILE * 0.3125}.0), 0.0, 0.0, 1.0); }`
    });
    const scene = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; scene.add(q);
    const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(rt); renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = nu;
    q.geometry.dispose(); mat.dispose();
  };
}
// before the first picture with a sky in it
function cloudsReady() { if (bake) { const b = bake; bake = null; b(); } }
const CLOUD_GLSL = BAKED_CLOUDS ? `uniform sampler2D uClouds;
float cloudSum(vec2 p) { return texture2D(uClouds, p * ${1 / TILE}).r; }
float cloudSumAt(vec2 p) { return textureLod(uClouds, p * ${1 / TILE}, 1.0).r; }
` : '';

export { BAKED_CLOUDS, CLOUD_GLSL, CLOUD_U, cloudsReady };
