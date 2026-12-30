import * as THREE from 'three';
import { U, camera, scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { loadInto, mkCanvas } from '../render/textures.js';
import { sky } from '../world/terrain.js';

/* ---------- burning fuel: flames, fireballs, black smoke, the glowing ground ----------
   The fire is not painted, it is filmed: every flame, fireball and puff of soot plays a sequence of a real fluid
   simulation (textures/fire.webp, made by tools/gen-fire-atlas.py from Unity's CC0 sequences). One grey picture
   holds them all: two loops of a flame of 60 frames each on the left, a petrol fireball that burns out into black smoke
   on the right (32 frames of its light, and under them the same 32 of how much it hides). A frame is blended into the
   next one, so the motion is smooth at any speed. The picture holds heat, not colour: the shader gives the colour, from
   the deep red of a cooling lick through orange to the yellow-white of the root, in light brighter than white, for the
   film and the glow of the page (src/render/film.js) to burn out as a camera does.

   All of it is one draw call, sorted from the far to the near, and blended premultiplied: a sprite adds its own light
   and hides what is behind it by its own share. So a flame shines on a night street and still stands out against a
   sunlit wall, the soot covers the fire behind it and the fire in front covers the soot.

   A sprite (put): kind 0 a flame, standing on its point (x, y, z), its root there, leaning by lx, lz (the metres its
   tip is off, per metre of height); 1 a fireball or a puff of soot round its point, turned by roll. w, h: its size;
   f: the frame; mir: ±1, mirrored; op: how much of it there is (a flame is eaten away from its thin edges, as it goes
   out, a puff thins); heat: the gain of its light; floor: the height under which a flame has not begun yet; under: the
   light of the fire below on a puff of soot. */
const MAX = 460;
const FLAME = 0, BALL = 1, FLAME_N = 60, BALL_N = 32;   // the frames of a loop of flame (the second begins at 64), of the fireball
const blank = mkCanvas(4, 4); blank.getContext('2d').fillRect(0, 0, 4, 4);   // black: no fire till the picture has come
const ATLAS = new THREE.CanvasTexture(blank);
ATLAS.format = THREE.RedFormat; ATLAS.colorSpace = THREE.NoColorSpace; ATLAS.generateMipmaps = true; ATLAS.minFilter = THREE.LinearMipmapLinearFilter; ATLAS.anisotropy = 2;
loadInto('textures/fire.webp', ATLAS);

// the light of burning fuel by its heat t (0…1 and over), and the noise of the ground
const FIRE_GLSL = `
vec3 fireLight(float t) { return vec3(1.0, 0.2, 0.018) * (2.9 * t / (1.0 + 0.5 * t)) + vec3(1.0, 0.6, 0.15) * (1.7 * t * t); }`;
const NOISE_GLSL = `
float fh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y); }`;
// the haze of the page (src/render/renderer.js fog_fragment) laid on a premultiplied colour: only over the share it covers
const FOG_PRE = THREE.ShaderChunk.fog_fragment.replace('clamp(mix(gl_FragColor.rgb, fogC, fogFactor), 0.0, 900.0)', 'clamp(mix(gl_FragColor.rgb, fogC * gl_FragColor.a, fogFactor), 0.0, 900.0)').replace('mix(smokeCol(fogR), gl', 'mix(smokeCol(fogR) * gl_FragColor.a, gl');
if (!/fogC \* gl_FragColor\.a/.test(FOG_PRE) || !/smokeCol\(fogR\) \* gl_FragColor\.a/.test(FOG_PRE)) throw new Error('fire.js: the fog of the page changed');
const fogU = () => ({ fogColor: { value: new THREE.Color() }, fogNear: { value: 0 }, fogFar: { value: 1 }, uFogGlow: U.fogGlow, uFogSun: U.sunDir, uMirFade: U.mirFade, uSmoke: U.smoke });
// premultiplied; the alpha of the picture is left alone: it carries marks of the scene (src/render/post.js)
const PRE = { transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const su = sky && sky.material && sky.material.uniforms;   // the colours the sky's clouds have at this hour: the soot takes the same light
const LIT = su && su.uCloudLit ? su.uCloudLit : { value: new THREE.Vector3(1.35, 1.3, 1.22) }, DARK = su && su.uCloudDark ? su.uCloudDark : { value: new THREE.Vector3(0.36, 0.43, 0.56) };
const UP = { value: new THREE.Vector3(0, 1, 0) };
const VERT = `attribute vec4 iA, iB, iC, iD;
uniform vec3 uUp;
varying vec4 vUv; varying vec4 vK; varying vec4 vL; varying float vY;
#include <common>
#include <fog_pars_vertex>
vec2 cell(float f, vec2 q) {
  if (iA.w < 0.5) return vec2((mod(f, 16.0) + q.x) / 32.0, 1.0 - (floor(f / 16.0) + 1.0 - q.y) / 8.0);
  return vec2(0.5 + (mod(f, 8.0) + q.x) / 16.0, 1.0 - (floor(f / 8.0) + 1.0 - q.y) / 8.0);
}
void main() {
  vec2 q = uv; vec3 p = iA.xyz;
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), C = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float f0 = floor(iC.x), f1;
  if (iA.w < 0.5) {   // a flame: its root at the point, its tip bent by the wind
    p += R * ((q.x - 0.5) * iB.x) + uUp * (q.y * iB.y) + vec3(iB.z, 0.0, iB.w) * (q.y * q.y * iB.y);
    float loop = floor(f0 / 64.0) * 64.0; f1 = loop + mod(f0 - loop + 1.0, ${FLAME_N}.0);
  } else {
    float s = sin(iB.z), c = cos(iB.z); vec2 o = (q - 0.5) * iB.xy;
    p += R * (c * o.x - s * o.y) + C * (s * o.x + c * o.y); f1 = min(f0 + 1.0, ${BALL_N - 1}.0);
  }
  if (iC.y < 0.0) q.x = 1.0 - q.x;
  vUv = vec4(cell(f0, q), cell(f1, q)); vK = vec4(iA.w, iC.x - f0, iC.z, iC.w); vL = vec4(iD.xyz, uv.y); vY = p.y;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = `uniform sampler2D tFire; uniform vec3 uLit, uDark;
varying vec4 vUv; varying vec4 vK; varying vec4 vL; varying float vY;
#include <common>
#include <fog_pars_fragment>
${FIRE_GLSL}
void main() {
  float e = mix(texture2D(tFire, vUv.xy).r, texture2D(tFire, vUv.zw).r, vK.y);
  if (vK.x < 0.5) {
    // the flame: eaten from its thin edges as it goes out; nothing below the floor, so no quad is seen cutting the ground
    e = max(e - (1.0 - vK.z), 0.0) * smoothstep(0.0, 0.3, vY - vL.y);
    float t = e * e * vK.w;
    gl_FragColor = vec4(fireLight(t) * vL.x, (1.0 - exp(-7.0 * t)) * min(1.0, vL.x));
  } else {
    // the fireball: its light in stops; what is dimmer than lit smoke is the shading of the smoke itself
    float L = (exp2(e * 15.0) - 1.0) / 200.0, a = mix(texture2D(tFire, vUv.xy - vec2(0.0, 0.5)).r, texture2D(tFire, vUv.zw - vec2(0.0, 0.5)).r, vK.y) * vK.z;
    float t = max(L - 0.05, 0.0); t = 0.17 * pow(log2(1.0 + 0.4 * t), 1.4) + 0.05 * smoothstep(0.0, 0.8, t); t = 0.95 * (1.0 - exp(-t / 0.95));
    float stops = e * 15.0, shade = 0.9 * smoothstep(0.0, 3.4, stops) * (1.0 - smoothstep(2.4, 5.4, stops));
    vec3 soot = mix(uDark, uLit, shade * 0.75) * (0.012 + 0.05 * shade);
    soot += vec3(1.0, 0.27, 0.05) * (vL.z * 0.16 * (0.1 + 0.9 * shade * shade) * (1.0 - vL.w));   // the fire under it
    gl_FragColor = vec4((soot + fireLight(t) * vL.x) * a, a);
  }
  if (gl_FragColor.a < 0.002) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${FOG_PRE}
}`;
const mat = worldSpace(new THREE.ShaderMaterial({ uniforms: Object.assign({ tFire: { value: ATLAS }, uUp: UP, uLit: LIT, uDark: DARK }, fogU()), vertexShader: VERT, fragmentShader: FRAG, ...PRE }));
const quad = new THREE.PlaneGeometry(1, 1, 1, 4), geo = new THREE.InstancedBufferGeometry();
geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv); geo.instanceCount = 0;
const DATA = ['iA', 'iB', 'iC', 'iD'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; });
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; mesh.userData.noProbe = true; scene.add(mesh);

// every field at once (see PD in nades.js). A sprite with life runs by itself (its flight, its frames, its end); without
// one it is held by its owner, who moves it and drops it
const SP = { kind: FLAME, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, w: 1, h: 1, lx: 0, lz: 0, roll: 0, spin: 0, f: 0, f0: 0, f1: 0, fp: 1, mir: 1, op: 1, op0: 1, heat: 1, heat0: 1, floor: -1e9, under: 0, under0: 0, t: 0, life: 0, s0: 1, s1: 1, grow: 2, asp: 1, drag: 0, rise: 0, wind: 0, grav: 0, fin: 0, fout: 0.6, d: 0, on: false };
const list = [], free = Array.from({ length: MAX }, () => ({ ...SP }));
function put(o) {
  let p = free.pop();
  if (!p) { const i = list.findIndex(q => q.life > 0); if (i < 0) return null; p = list.splice(i, 1)[0]; }   // full: the oldest of those that run by themselves
  Object.assign(p, SP, o); p.on = true; if (o.f0) p.f = p.f0; p.op0 = p.op; p.heat0 = p.heat; p.under0 = p.under; list.push(p); return p;
}
function drop(p) { const i = p && p.on ? list.indexOf(p) : -1; if (i < 0) return; list.splice(i, 1); p.on = false; free.push(p); }
const WIND = [0.9, 0.35];   // m/s, as in nades.js
// the frame n frames on, in its own loop
const turn = (f, n) => { const b = f >= 64 ? 64 : 0; return b + (f - b + n) % FLAME_N; };
const ORDER = (a, b) => b.d - a.d;
function step(dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; if (!p.life) continue;
    p.t += dt;
    if (p.t >= p.life) { list.splice(i, 1); p.on = false; free.push(p); continue; }
    const k = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) ** p.grow);
    if (p.drag) {
      const e = Math.exp(-p.drag * dt), wk = p.wind * Math.min(1, p.t / 1.2), tx = WIND[0] * wk, tz = WIND[1] * wk;
      p.vx = tx + (p.vx - tx) * e; p.vy = p.rise + (p.vy - p.rise) * e; p.vz = tz + (p.vz - tz) * e;
    }
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.roll += p.spin * dt;
    p.w = s; p.h = s * p.asp;
    if (p.kind === FLAME) p.f = turn(p.f, dt * 38); else p.f = p.f0 + (p.f1 - p.f0) * k ** p.fp;
    let a = p.fin ? Math.min(1, p.t / p.fin) : 1; if (k > p.fout) { const q = (k - p.fout) / (1 - p.fout); a *= 1 - q * q * (3 - 2 * q); }
    p.op = p.op0 * a; p.under = p.under0 * (1 - k) * (1 - k);
  }
}
function draw() {
  const n = list.length; mesh.visible = n > 0; geo.instanceCount = n; if (!n) return;
  const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], fx = -e[8], fy = -e[9], fz = -e[10];
  // looked at from above, the flames lean back to the picture: from a roof an upright quad would be a thin line
  const down = Math.max(0, Math.min(1, (-fy - 0.35) / 0.5)) * 0.85; UP.value.set(e[4] * down, 1 + (e[5] - 1) * down, e[6] * down).normalize();
  for (const p of list) p.d = (p.x - cx) * fx + (p.y - cy) * fy + (p.z - cz) * fz + (p.kind === BALL ? -0.25 * p.w * (p.heat > 0 ? 1 : 0) : 0);
  list.sort(ORDER);
  const [A, B, C, D] = DATA.map(a => a.array);
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const p = list[i], dd = Math.hypot(p.x - cx, p.y + (p.kind ? 0 : p.h * 0.4) - cy, p.z - cz), r = 0.35 + 0.4 * p.w, near = dd < r + 0.4 ? Math.max(0, Math.min(1, (dd - 0.4) / r)) : 1;   // one the camera walks into melts away
    A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = p.kind;
    B[o] = p.w; B[o + 1] = p.h; B[o + 2] = p.kind ? p.roll : p.lx; B[o + 3] = p.lz;
    C[o] = p.f; C[o + 1] = p.mir; C[o + 2] = p.kind ? p.op * near : p.op; C[o + 3] = p.heat;
    D[o] = p.kind ? p.heat : near; D[o + 1] = p.floor; D[o + 2] = p.under;
  }
  for (const a of DATA) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
}

/* ---------- the ground under the fire ----------
   The filler lies on the ground and burns there: a skin of fire that crawls, and when the flames are gone, embers in
   the cracks of the char, breathing and dying for a few seconds more. A patch is a small net of points laid over the
   ground (surf gives the height), each point with the heat of the burning cells round it, its embers and how
   black it is burnt. The black stays for CHAR_S, as the scorch of a blast does. */
const GN = 24, PATCH_MAX = 8, SIDE = GN + 1, EMBER_S = 9, CHAR_S = 45;   // the seconds the embers take to go out, the black ground to be gone
const gMat = worldSpace(new THREE.ShaderMaterial({
  uniforms: Object.assign({ uTime: U.time, uLit: LIT, uDark: DARK }, fogU()),
  vertexShader: `attribute vec3 aHeat; varying vec3 vH; varying vec2 vP;
#include <common>
#include <fog_pars_vertex>
void main() { vH = aHeat; vP = position.xz; vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `uniform float uTime; uniform vec3 uLit, uDark; varying vec3 vH; varying vec2 vP;
#include <common>
#include <fog_pars_fragment>
${FIRE_GLSL}${NOISE_GLSL}
void main() {
  if (vH.x + vH.y + vH.z < 0.01) discard;
  vec2 p = fract(vP / 512.0) * 512.0;   // small numbers for the noise
  float big = fn(p * 1.7), mid = fn(p * 4.3 + 7.0), fine = fn(p * 13.0 + 3.0);
  // the skin of fire: crawling tongues of light, torn at the rim of the patch
  float crawl = fn(p * 3.1 + vec2(uTime * 0.7, -uTime * 0.5)) * 0.6 + fn(p * 7.0 + vec2(-uTime * 1.3, uTime * 0.9)) * 0.4;
  float on = smoothstep(0.42, 0.75, vH.x + (big * 0.6 + mid * 0.4 - 0.5) * 0.9);
  float t = on * smoothstep(0.28, 0.8, crawl) * (0.45 + 0.55 * vH.x);
  // under it the filler itself, a black film, and the char it leaves
  float grit = fn(p * 31.0), rag = (big * 0.4 + mid * 0.35 + fine * 0.25 - 0.5) * 1.3;   // the rim torn into streaks and specks
  float black = smoothstep(0.1, 0.62, vH.z * (1.0 + rag) + rag * 0.35 * min(1.0, vH.z * 4.0)) * (0.74 + 0.22 * fine);
  vec3 ash = (uDark + 0.25 * uLit) * (0.008 + 0.11 * smoothstep(0.62, 0.95, grit * 0.6 + mid * 0.5) * vH.z);
  // the embers: the cracks between the crusts, and the heat seen through them
  float crack = 1.0 - abs(2.0 * fn(p * 5.5 + 2.0 * big) - 1.0); crack *= crack; crack *= crack;
  float em = smoothstep(0.25, 0.8, vH.y + (mid - 0.5) * 0.7) * (0.12 + crack * (0.5 + 0.5 * fine)) * (0.7 + 0.3 * sin(uTime * (1.5 + 2.0 * big) + mid * 20.0));
  gl_FragColor = vec4(fireLight(t * 0.6) + vec3(1.0, 0.16, 0.02) * (em * em * 4.6 * vH.y) + ash * black, black);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${FOG_PRE}
}`, ...PRE, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, side: THREE.DoubleSide }));
const patches = Array.from({ length: PATCH_MAX }, () => {
  const g = new THREE.BufferGeometry(), ix = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aHeat', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3).setUsage(THREE.DynamicDrawUsage));
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const a = j * SIDE + i; ix.push(a, a + SIDE, a + 1, a + 1, a + SIDE, a + SIDE + 1); }
  g.setIndex(ix);
  const m = new THREE.Mesh(g, gMat); m.frustumCulled = false; m.visible = false; m.renderOrder = -0.55; m.userData.noProbe = true; scene.add(m);
  return { m, g, on: false, near: null, cells: null, age: 0, idle: false };
});
/* cells: [{ x, y, z, k }] — k its heat now, kept up by the owner; surf(x, z): the height of the surface there */
function layGlow(x, z, r, cells, surf) {
  const g = patches.find(p => !p.on) || patches.reduce((a, b) => (a.age > b.age ? a : b)), half = r + 0.7, P = g.g.attributes.position.array, H = g.g.attributes.aHeat.array;
  g.on = true; g.idle = false; g.age = 0; g.cells = cells; g.near = [];
  for (let j = 0, n = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, n++) {
    const px = x + (i / GN * 2 - 1) * half, pz = z + (j / GN * 2 - 1) * half, w = [];
    cells.forEach((c, q) => { const d = Math.hypot(c.x - px, c.z - pz); if (d < 1.25) w.push(q, (1 - d / 1.25) ** 0.7); });
    P[n * 3] = px; P[n * 3 + 1] = surf(px, pz) + 0.03; P[n * 3 + 2] = pz; H[n * 3] = H[n * 3 + 1] = H[n * 3 + 2] = 0; g.near.push(w);
  }
  g.g.attributes.position.needsUpdate = g.g.attributes.aHeat.needsUpdate = true; g.m.visible = true;
  return g;
}
function stepGlow(dt) {
  for (const g of patches) {
    if (!g.on) continue;
    g.age += dt; const H = g.g.attributes.aHeat.array, cool = Math.exp(-dt / (EMBER_S * 0.4));
    if (g.age > CHAR_S) { g.on = false; g.m.visible = false; g.cells = null; continue; }
    const last = CHAR_S - g.age, fade = last < 10 ? dt / Math.max(dt, last) : 0;   // the black pales over its last ten seconds
    if (g.idle && !fade) continue;   // burnt out and black: nothing changes for half a minute
    let any = 0;
    for (let n = 0; n < g.near.length; n++) {
      const w = g.near[n]; if (!w.length) continue;
      let h = 0; if (!g.idle) for (let q = 0; q < w.length; q += 2) h = Math.max(h, g.cells[w[q]].k * w[q + 1]);
      const o = n * 3; H[o] = h; const e = H[o + 1] = Math.max(H[o + 1] * cool, Math.min(1, h * 1.4)); if (e > any) any = e;
      if (fade) H[o + 2] *= 1 - fade; else H[o + 2] = Math.max(H[o + 2], Math.min(H[o + 2] + dt * 0.8, Math.min(1, h * 1.6)));
    }
    g.g.attributes.aHeat.needsUpdate = true;
    if (any < 0.02 && g.age > 9) g.idle = true;
  }
}
/* The hot air over the nearest patch, for the last pass of the page (src/render/post.js), which bends the picture there:
   its middle, its reach in metres, its strength (0: none). nades.js keeps it. */
const HAZE = { x: 0, y: 0, z: 0, r: 5, k: 0 };
function fireTick(dt) { step(dt); stepGlow(dt); draw(); }
function fireClear() {
  for (const p of list) { p.on = false; free.push(p); } list.length = 0; draw();
  for (const g of patches) { g.on = false; g.m.visible = false; g.cells = null; }
  HAZE.k = 0;
}
// one of each out of the scene, for the warm-up of the shaders (nades.js nadeSamples)
const fireSamples = () => [new THREE.Mesh(geo, mat), new THREE.Mesh(patches[0].g, gMat)];

export { BALL, HAZE, FLAME, FLAME_N, drop, fireClear, fireSamples, fireTick, layGlow, list as fireList, put, turn };
