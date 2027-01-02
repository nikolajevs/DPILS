import * as THREE from 'three';
import { renderer } from './renderer.js';

/* ---------- the picture of the wet street, carried to the eye of this frame ----------
   The city under the street is drawn every second frame, or every third (src/render/street-mirror.js). Looked up in the frames
   between, the picture was right only for what stands 14 m behind the water, the way the ground asks it (src/render/wet.js): at the
   wheel the lamps, the walls and the clouds stood some pixels off in every second frame and sprang back in the next, and the
   street shook as if it were drawn at half the rate. Now the city is drawn into a picture of its own, with its depths, and every frame this pass lays it
   into the one the ground reads: each point where the eye of this frame has it. The pose of the eye stays as it was
   drawn, only its place moves, so the edges of the picture are where they were.
   How: along the line on which a point of the picture can have come, from the near end to the far one, the first
   place whose own depth agrees (a look at the depths for every texel of it, STEPS at most); where none does — what a post has just
   uncovered — what is seen beside the post goes on.
   The alpha is not of the city (the waves of the puddles, src/render/puddles.js) and is taken over as it lies. A point that is not a number stays out,
   before the smaller pictures are made of it (streetSeen, src/render/wet.js). */
const STEPS = 32, NEAREST = 0.4;   // NEAREST: one over the depth in metres of the nearest that is looked for
const matCarry = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  uniforms: { tCity: { value: null }, tFar: { value: null }, uLens: { value: new THREE.Vector4() }, uDeep: { value: new THREE.Vector2() }, uStep: { value: new THREE.Vector4() } },
  vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `#define STEPS ${STEPS}
#define NEAREST ${NEAREST.toFixed(2)}
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tCity, tFar;
uniform vec4 uLens, uStep; uniform vec2 uDeep;   // the lens of the picture (its projection, x and y; of the depths); how far the eye has gone since, in its own axes, and whether it has
out vec4 col;
vec2 look(vec2 at, vec2 size) { return (2.0 * at / size - 1.0 + uLens.zw) / uLens.xy; }   // a texel → the ray through it, 1 deep
float nearness(vec2 at) {   // one over the depth of what is drawn there, 0: the sky; as the eye of this frame has it
  float z = texelFetch(tFar, ivec2(at), 0).x; if (z >= 1.0) return 0.0;
  float i = max(0.0, (2.0 * z - 1.0 + uDeep.x) / uDeep.y);
  return i / max(1.0 + uStep.z * i, 0.1);
}
vec2 cameFrom(vec2 v, float i, vec2 size) {   // where the picture has what the ray v meets at that nearness
  vec2 s = (v + uStep.xy * i) / max(1.0 - uStep.z * i, 0.1);
  return clamp((0.5 * (s * uLens.xy - uLens.zw) + 0.5) * size, vec2(0.5), size - 0.5);
}
void main() {
  col = texelFetch(tCity, ivec2(gl_FragCoord.xy), 0);
  if (uStep.w > 0.5) {
    vec2 size = vec2(textureSize(tCity, 0)), v = look(gl_FragCoord.xy, size), far = cameFrom(v, 0.0, size), from = far; bool found = false;
    int n = int(clamp(ceil(length(cameFrom(v, NEAREST, size) - far)), 1.0, float(STEPS))); float e = NEAREST / float(n);
    for (int k = 0; k <= n; k++) {
      float a = NEAREST - e * float(k), b = nearness(cameFrom(v, a, size));
      if (b > a - e + 1e-5 && (b < a + e || k == 0)) { from = cameFrom(v, b, size); found = true; break; }
    }
    if (!found) from = cameFrom(v, nearness(far), size);   // uncovered just now: beside what stood before it
    if (nearness(from) <= 0.0) {   // the sky right beside a post has some of the post in its colour, and goes with it
      vec2 a = max(from - 1.0, 0.5), b = min(from + 1.0, size - 0.5);
      float i = max(max(nearness(vec2(a.x, from.y)), nearness(vec2(b.x, from.y))), max(nearness(vec2(from.x, a.y)), nearness(vec2(from.x, b.y))));
      if (i > 0.0) from = cameFrom(v, i, size);
    }
    col.rgb = textureLod(tCity, from / size, 0.0).rgb;
  }
  uvec3 bits = floatBitsToUint(col.rgb) & 0x7f800000u; if (any(equal(bits, uvec3(0x7f800000u)))) col.rgb = vec3(0.0);
}`
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matCarry), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; scene.add(quad);
/* city: the picture with its depths; into: the one the ground reads, its left part; lens: the projection the city was drawn with; step: how far the eye has
   gone since, in the axes of that picture; moved: false in the frame that has drawn it */
function carry(city, into, lens, step, moved) {
  const u = matCarry.uniforms, e = lens.elements, nu = renderer.shadowMap.needsUpdate;
  u.tCity.value = city.texture; u.tFar.value = city.depthTexture; u.uLens.value.set(e[0], e[5], e[8], e[9]); u.uDeep.value.set(e[10], e[14]); u.uStep.value.set(step.x, step.y, step.z, moved ? 1 : 0);
  renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(into); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.shadowMap.needsUpdate = nu;
}
export { carry, matCarry };
