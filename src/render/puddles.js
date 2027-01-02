import * as THREE from 'three';
import { U, camera, renderer } from './renderer.js';
import { macroTex } from './textures.js';
import { DRY, LEVEL, STREET, STREET_ON, inPicture, onPuddle, poolAt } from './street-mirror.js';

/* ---------- the water of the puddles moves ----------
   A wheel that goes through a puddle (src/game/car-splash.mjs) pushes the water out of its way: a wave runs off to both sides of the
   track, comes back from the rim, meets the wave of the other wheel, and the picture of the street in the water breaks up and
   gathers again in three or four seconds. The drops thrown up fall back and ring it.
   The height of the water is worked out on the video card over a square of SIDE metres round the eye, N × N cells: the wave equation,
   one pass a frame. The speed of a wave goes with the depth, so a rim throws it back of its own accord; where the puddles
   lie is the noise of the ground itself (streetWater, src/render/wet.js). Kept are the height (cm), its speed (cm/s), the froth behind a wheel and
   the depth of the puddle. The square follows the eye by whole cells.
   The asphalt and the paving have no place left for one more picture (sixteen are all there are). But they read the picture of the street
   (src/render/street-mirror.js), and of that the fourth number, the alpha, is free: the slope of the water and the froth go there, three
   tiles side by side in its lower left corner, as the last thing drawn into it. The ground looks the wave up where it lies, not on the
   screen: PUDDLE_GLSL.
   Nothing of this runs while no water has been touched for REST seconds, nor where the streets have no mirror. */
const N = 256, SIDE = 24, CELL = SIDE / N, AHEAD = 5, MOST = 24, REST = 9;   // AHEAD: the middle of the square before the eye, metres: what lies behind it is not seen
const SPEED = 0.75, SMOOTH = 0.004, STEEP = 2.2;   // m/s: what three centimetres of water give a wave; m²/s: what takes the shortest ones; the waves are drawn so many times as steep as they are, for cells of nine centimetres hold none of the small sharp ones
U.uRipples = { value: new THREE.Vector4(0, 0, 1 / SIDE, 0) };   // the corner of the square x, z; 1 / its side; the side of its tile in the picture, texels (0: the water lies still)
const STAT = { on: false, steps: 0, stirs: 0, ms: 0 };   // for the tools: window.__city.puddles

// The first few crests off a sole are closer together than two cells of the
// wave field. Resolve them at the ground pixel, while stir handles the longer
// waves, their interference and reflection back from the edge.
const BOOTS = 6, LIFE = 1.16;
const crests = Array.from({ length: BOOTS }, () => new THREE.Vector4());
const axes = Array.from({ length: BOOTS }, () => new THREE.Vector2());
U.uBoot = { value: crests }; U.uSole = { value: axes }; U.uBootCount = { value: 0 };
const born = new Float64Array(BOOTS);
function bootRipple(x, z, dx, dz, k) {
  if (!STREET_ON || (x - camera.position.x) ** 2 + (z - camera.position.z) ** 2 > 14 ** 2) return;
  const i = Math.min(BOOTS - 1, U.uBootCount.value);
  for (let j = i; j > 0; j--) { crests[j].copy(crests[j - 1]); axes[j].copy(axes[j - 1]); born[j] = born[j - 1]; }
  crests[0].set(x, z, 0, k); axes[0].set(dx, dz); born[0] = performance.now() / 1000;
  U.uBootCount.value = i + 1;
}

// Keep the narrow fronts of bullet impacts separate: a burst must not
// evict the steps in the same puddle. Close pellets share a wave.
const SHOTS = 8, SHOT_LIFE = 1.55;
const shots = Array.from({ length: SHOTS }, () => new THREE.Vector4()), fired = new Float64Array(SHOTS);
U.uShots = { value: shots }; U.uShotCount = { value: 0 };
function shotRipple(x, z, k) {
  const now = performance.now() / 1000, count = U.uShotCount.value;
  for (let i = 0; i < count && now - fired[i] < 0.025; i++) {
    const b = shots[i];
    if ((b.x - x) ** 2 + (b.y - z) ** 2 < 0.12 ** 2) {
      b.w = Math.min(1.15, Math.hypot(b.w, k)); return;
    }
  }
  const last = Math.min(SHOTS - 1, count);
  for (let i = last; i > 0; i--) { shots[i].copy(shots[i - 1]); fired[i] = fired[i - 1]; }
  shots[0].set(x, z, 0, k); fired[0] = now;
  U.uShotCount.value = last + 1;
}

/* the noise of the puddles, the same sum as in streetWater (src/render/wet.js): over 0 the water begins */
const DEPTH = `
uniform sampler2D uMacro; uniform vec4 uWet; uniform vec2 uDamp;
float depth(vec2 p) {
  float w = max(uDamp.y, uWet.w * smoothstep(uWet.z, uWet.z + 10.0, length(p - uWet.xy))); if (w <= 0.0) return 0.0;
  float n = mix(textureLod(uMacro, p * 0.0147 + 0.37, 0.0).g, textureLod(uMacro, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.0061, 0.0).r, 0.28);
  n = clamp((n - 0.5) * inversesqrt(0.28 * 0.28 + 0.72 * 0.72) + 0.5, 0.0, 1.0) + 0.1 * (textureLod(uMacro, p * 0.11, 0.0).b - 0.5) - ${LEVEL.toFixed(3)} - ${DRY.toFixed(2)} * (1.0 - w);
  return smoothstep(0.0, 0.035, n);
}`;
const VERT = 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
// raw: their programs do not depend on the lights and the fog of the scene they are drawn in
const raw = (vertexShader, fragmentShader, uniforms, more = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader: 'precision highp float; precision highp int; precision highp sampler2D; out vec4 col;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
const LINES = Array.from({ length: MOST }, () => new THREE.Vector4()), PUSH = Array.from({ length: MOST }, () => new THREE.Vector3());
const matStep = raw(VERT, `${DEPTH}
uniform sampler2D tWas; uniform vec2 uShift; uniform vec4 uAt; uniform vec4 uLine[${MOST}]; uniform vec3 uPush[${MOST}]; uniform float uCount;   // uAt: the corner x, z, the time, 1: nothing was here
vec4 was(ivec2 c) { return uAt.w > 0.5 || any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(${N}))) ? vec4(0.0) : texelFetch(tWas, c, 0); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy) + ivec2(uShift); vec2 p = uAt.xy + gl_FragCoord.xy * ${CELL}; float dt = uAt.z;
  vec4 m = was(c); vec2 sum = vec2(0.0); float froth = 0.0, d = depth(p);
  for (int i = 0; i < 4; i++) { vec4 n = was(c + (i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1))); sum += 0.5 * (d + n.w) * (n.xy - m.xy); froth += n.z - m.z; }
  float v = m.y + (sum.x * ${(SPEED * SPEED / CELL / CELL).toFixed(4)} + sum.y * ${(SMOOTH / CELL / CELL).toFixed(4)}) * dt;
  v *= exp(-dt * (0.5 + 4.0 * (1.0 - d)));
  float h = (m.x + v * dt) * exp(-dt * 0.3), f = max(0.0, m.z + froth * min(0.2, 1.5 * dt)) * exp(-dt * 1.8);
  for (int i = 0; i < ${MOST}; i++) {   // the wheels of this step, each from where it was to where it is, and the drops that fall back
    if (float(i) >= uCount) break;
    vec2 a = uLine[i].xy, b = uLine[i].zw - a, q = p - a; q -= b * clamp(dot(q, b) / max(dot(b, b), 1e-6), 0.0, 1.0);
    float e = dot(q, q) / (uPush[i].x * uPush[i].x); if (e > 9.0) continue;
    h -= uPush[i].y * (1.0 - e) * exp(-e); f = max(f, uPush[i].z * exp(-0.5 * e));   // as much water heaped up round it as it has pressed away
  }
  col = d > 0.0 ? vec4(clamp(h, -2.5, 2.5), clamp(v, -60.0, 60.0), min(f, 1.5), d) : vec4(0.0);
}`, { tWas: { value: null }, uMacro: { value: null }, uWet: null, uDamp: U.uDamp, uShift: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector4() }, uLine: { value: LINES }, uPush: { value: PUSH }, uCount: { value: 0 } });
// into the alpha of the picture of the street: the slope along x, along z, the froth
const matTile = raw(`uniform vec3 uTile; ${VERT.replace('position.xy', 'mix(vec2(-1.0), 2.0 * uTile.x * vec2(3.0, 1.0) / uTile.yz - 1.0, 0.5 * position.xy + 0.5)')}`, `
uniform sampler2D tNow; uniform vec3 uTile;   // the side of a tile, the size of the picture
void main() {
  float t = floor(gl_FragCoord.x / uTile.x), e = ${(1 / N).toFixed(8)}; vec2 u = vec2(gl_FragCoord.x - t * uTile.x, gl_FragCoord.y) / uTile.x, k = t < 0.5 ? vec2(e, 0.0) : vec2(0.0, e);
  col = vec4(0.0, 0.0, 0.0, t > 1.5 ? textureLod(tNow, u, 0.0).z : (textureLod(tNow, u + k, 0.0).x - textureLod(tNow, u - k, 0.0).x) * ${(0.01 * STEEP / (2 * CELL)).toFixed(5)});
}`, { tNow: { value: null }, uTile: { value: new THREE.Vector3(1, 1, 1) } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor });

const quad = new THREE.PlaneGeometry(2, 2), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pass = new THREE.Mesh(quad, matStep), tile = new THREE.Mesh(quad, matTile); pass.frustumCulled = tile.frustumCulled = false; scene.add(pass);
tile.visible = false; tile.renderOrder = 1e6; tile.userData.noProbe = true; if (STREET_ON) inPicture(tile);
let now = null, was = null, ix = 0, iz = 0, fresh = true, until = 0, last = 0;
const W = new THREE.Vector3(), later = [];
function targets() {
  const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
  now = new THREE.WebGLRenderTarget(N, N, o); was = new THREE.WebGLRenderTarget(N, N, o); matStep.uniforms.uMacro.value = macroTex();
  matStep.uniforms.uWet = U.uWet;   // wet.js makes it, which stands above this module
}
// the two programs, asked for with those of the other passes (src/render/post.js): the first puddle is no place to wait for them
const puddlePasses = () => { if (!STREET_ON) return []; if (!now) targets(); return [matStep, matTile].map(m => [m, () => now, 'mirror']); };

let count = 0;
/* something goes through the water from (x0, z0) to (x1, z1) within this frame: r — its half width, metres; push — how deep it
   presses the water down, cm; froth — what it leaves behind, 0…1. after: in so many seconds (a drop on its way down) */
function stir(x0, z0, x1, z1, r, push, froth = 0, after = 0) {
  if (!STREET_ON || !STREET.on) return;
  const e = camera.position; if (Math.abs(x1 - e.x) > SIDE || Math.abs(z1 - e.z) > SIDE) return;
  const t = performance.now() / 1000; until = Math.max(until, t + after + REST);
  if (after) { if (later.length < 96) later.push([t + after, x1, z1, r, push]); return; }
  if (count >= MOST) return;
  LINES[count].set(x0, z0, x1, z1); PUSH[count].set(r, push, froth); count++; STAT.stirs++;
}
function step(dt) {
  if (!now) targets();
  camera.getWorldDirection(W); const l = Math.hypot(W.x, W.z) || 1, s = AHEAD * Math.min(1, 1.5 * l) / l;
  const jx = Math.round((camera.position.x + W.x * s) / CELL) - N / 2, jz = Math.round((camera.position.z + W.z * s) / CELL) - N / 2;
  [now, was] = [was, now];
  const u = matStep.uniforms; u.tWas.value = was.texture; u.uShift.value.set(jx - ix, jz - iz); u.uAt.value.set(jx * CELL, jz * CELL, dt, fresh ? 1 : 0); u.uCount.value = count;
  ix = jx; iz = jz; fresh = false; count = 0; pass.material = matStep;
  const t = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(now); renderer.render(scene, cam); renderer.setRenderTarget(t); renderer.shadowMap.needsUpdate = nu;
  STAT.steps++;
}
// before the picture of the street is drawn (src/render/post.js)
function puddlesFrame() {
  if (!STREET_ON) return;
  const t0 = performance.now(), t = t0 / 1000, dt = Math.min(0.05, t - last); last = t;
  for (let i = 0; i < U.uBootCount.value; i++) {
    crests[i].z = t - born[i];
    if (crests[i].z >= LIFE) { U.uBootCount.value = i; break; }
  }
  for (let i = 0; i < U.uShotCount.value; i++) {
    shots[i].z = t - fired[i];
    if (shots[i].z >= SHOT_LIFE) { U.uShotCount.value = i; break; }
  }
  if (t > until || !STREET.on) { if (STAT.on) { STAT.on = false; fresh = true; } U.uRipples.value.w = 0; tile.visible = false; count = later.length = 0; return; }
  for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= t) { const [, x, z, r, push] = later[i]; later[i] = later[later.length - 1]; later.pop(); stir(x, z, x, z, r, push); }
  STAT.on = true; step(dt); tile.visible = true; STAT.ms = +(performance.now() - t0).toFixed(2);
}
// the picture is about to be drawn: where in it the tiles go. The ground is told at the same moment, for the picture holds for two frames
if (STREET_ON) onPuddle((on, texel, rt) => {
  if (!on || !tile.visible) return;
  const side = Math.min(N, rt.height, Math.floor(rt.viewport.z / 3));
  matTile.uniforms.tNow.value = now.texture; matTile.uniforms.uTile.value.set(side, rt.viewport.z, rt.height);
  U.uRipples.value.set(ix * CELL, iz * CELL, 1 / SIDE, side);
});

// how wet the ground is beyond the wall of the storm, 0…1 (groundWet of src/render/wet.js, but for the roofs)
function stormWet(x, z) { const s = U.uWet.value; return s.w > 0 ? s.w * THREE.MathUtils.smoothstep(Math.hypot(x - s.x, z - s.y), s.z, s.z + 10) : 0; }
/* how deep the water stands at a point of the hard ground, 0…1, for what goes through it: the puddle as the shader draws it
   (streetWater, wetGround). gx, gz: how the ground rises there along x and z; setts: paving, which sheds its water better */
function puddleAt(x, z, gx = 0, gz = 0, setts = false) {
  if (!STREET_ON) return 0;
  const water = Math.max(U.uDamp.value.y, stormWet(x, z)); if (water <= 0) return 0;
  const n = poolAt(x, z) - LEVEL - DRY * (1 - water) - (setts ? 0.04 + 0.06 * (1 - water) : 0); if (n <= 0.008) return 0;
  const p = U.uStreetN.value, tilt = STREET.on ? Math.max(Math.hypot(gx + p.x, gz + p.z), 0.6 * Math.hypot(gx, gz)) : 0.6 * Math.hypot(gx, gz);
  return Math.min(1, (n - 0.008) / 0.03) * (1 - THREE.MathUtils.smoothstep(tilt, 0.025, 0.055));
}

/* GLSL for the ground: the slope of the water at p (xy) and the froth on it (z). After tStreet and uStreet (wet.js) */
const PUDDLE_GLSL = `uniform vec4 uRipples;
uniform vec4 uBoot[${BOOTS}]; uniform vec2 uSole[${BOOTS}]; uniform int uBootCount;
uniform vec4 uShots[${SHOTS}]; uniform int uShotCount;
// The initial cavity collapses into a narrow train of circular waves. The
// front broadens as it travels. stir() carries the slower wake to the rim.
vec3 shotWaves(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${SHOTS}; i++) {
    if (i >= uShotCount) break;
    vec4 b = uShots[i]; vec2 q = p - b.xy;
    if (dot(q, q) > 4.84) continue;
    float t = b.z, age = t / ${SHOT_LIFE}, r = length(q);
    float front = 0.035 + t * (1.58 - 0.24 * t);
    float x = (r - front) / (0.068 + 0.073 * t);
    if (x > 1.4 || x < -4.1) continue;
    vec2 bed = textureLod(uMacro, p * 0.19, 0.0).ba - 0.5;
    x += 0.28 * bed.x;
    float amp = b.w * (1.0 + 0.48 * bed.y) * smoothstep(0.0, 0.075, r)
      * (1.0 - age) * (1.0 - age * age) * exp(-x * x * (x > 0.0 ? 3.2 : 0.24));
    // Let older rings fade into the slower field before a burst displaces
    // them. Pellets arriving together keep the same envelope.
    amp *= 1.0 - smoothstep(4.0, 8.0, float(i)) * smoothstep(0.08, 0.3, t - uShots[0].z);
    float ph = x * (4.6 - 0.48 * x);
    sum += amp * vec3(-q / max(r, 0.001) * (0.155 * sin(ph)), 0.48 * cos(ph));
  }
  return sum;
}
vec3 bootWaves(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${BOOTS}; i++) {
    if (i >= uBootCount) break;
    vec4 b = uBoot[i]; vec2 q = p - b.xy;
    if (dot(q, q) > 1.44) continue;
    // At first the wave wraps the toe and heel. The front rounds out,
    // the crests behind it separate and the short ones die away first.
    float t = b.z, a = t / ${LIFE}, front = 0.075 + t * (1.02 - 0.16 * t);
    q -= uSole[i] * dot(q, uSole[i]) * (0.084 / (0.084 + front)) * (1.0 - a);
    float r = length(q), x = (r - front) / (0.054 + 0.045 * t);
    if (x > 1.3 || x < -3.8) continue;
    // The shallow bottom breaks up a perfectly even front by a few millimetres.
    vec2 bed = textureLod(uMacro, p * 0.15, 0.0).ba - 0.5;
    x += dot(bed, vec2(0.25, 0.09));
    float amp = b.w * (1.0 + 0.5 * bed.x) * (1.0 - a) * (1.0 - a * a) * smoothstep(0.0, 0.09, r)
      * exp(-x * x * (x > 0.0 ? 3.8 : 0.3));
    float ph = x * (4.4 - 0.5 * x);
    sum += amp * vec3(-q / max(r, 0.001) * (0.19 * sin(ph)), 0.52 * cos(ph));
  }
  return sum;
}
vec3 puddleWaves(vec2 p) {
  if (uRipples.w < 1.0) return vec3(0.0);
  vec2 q = (p - uRipples.xy) * uRipples.z, e = min(q, 1.0 - q), px = 1.0 / vec2(textureSize(tStreet, 0)); float k = smoothstep(0.0, 0.08, min(e.x, e.y));
  if (k <= 0.0) return vec3(0.0);
  q = clamp(q * uRipples.w, 0.5, uRipples.w - 0.5);
  return k * vec3(textureLod(tStreet, q * px, 0.0).a, textureLod(tStreet, (q + vec2(uRipples.w, 0.0)) * px, 0.0).a, textureLod(tStreet, (q + vec2(2.0 * uRipples.w, 0.0)) * px, 0.0).a);
}
`;

export { PUDDLE_GLSL, STAT as PUDDLES, bootRipple, shotRipple, puddleAt, puddlePasses, puddlesFrame, stir, stormWet };
