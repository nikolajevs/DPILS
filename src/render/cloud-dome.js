import * as THREE from 'three';
import { LITE } from './device.js';
import { POST, U, WEAK_GPU, renderer } from './renderer.js';

/* ---------- the clouds as bodies of air ----------
   The clouds of the sky were a flat pattern (src/render/clouds.js); on a computer they are heaps of cloud now, found by
   marching along the sight line through a layer 1.4–2.8 km over the city. Where the ray meets a cloud it asks how much of
   the light of the sun (of the moon) comes there through the cloud itself, in a march of its own towards the sun: hence
   the bright tops, the shaded bases, the rim of light against the sun.
   A march for every point of the screen in every frame would be dear and for a sky that takes minutes to change a waste. The
   whole dome of the sky is drawn into a square (stereographic: the zenith in the middle, the horizon the circle), a tile
   or two a frame, and the sky (SKY_FRAG, src/world/terrain.js) and the water look it up. Three squares: from A to B the
   picture goes over while C is drawn, for the moment C will be ready; so nothing jumps and nothing waits for a frame.
   Between two squares the wind moves the picture on.
   A texel holds no colours: how much sun reaches what is seen there, how much sky, how clear the air before it is, how much it
   hides. The sky lays the colours of the hour on it, so a flash of lightning or the dark of the storm is there at once.

   The shapes: two blocks of noise that repeat in all three ways, drawn on the video card when the page starts — the large one
   billows of gradient noise over cells (Worley), the small one cells only, for the frayed edges.
   DOME_GLSL: vec4 cloudDome(vec3 d) towards d — sun, sky, clear, all × the cover; the cover. DOME_U: its uniforms. */
const DOME = POST && !LITE, SOFT = WEAK_GPU;   // SOFT: drawn on the processor, or a video chip of a phone
const SIZE = SOFT ? 512 : 1536, TILES = SOFT ? 4 : 12, STEPS = SOFT ? 48 : 112, SHAPE = SOFT ? 48 : 128, FRAY = SOFT ? 24 : 32;
const LOW = 1250, HIGH = 3250, WIND = [11, 4.5], CYCLE = 2.5;   // metres; metres a second; seconds a square takes
const EARTH = 6371000, CLEAR = 24000;   // the way through the air on which a cloud keeps 1/e of its contrast

const f1 = v => v.toFixed(1);
const NOISE = `
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd3(ivec3 c, int n) { return vec3(pcg(uvec3((c % n + n) % n) + uvec3(n * 57 + 11)) >> 8u) / 16777215.0; }
float grad3(vec3 p, int n) {   // gradient noise that repeats after n cells, about −1 … 1
  vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); ivec3 c = ivec3(i); float r[8];
  for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2); r[k] = dot(rnd3(c + o, n) * 2.0 - 1.0, f - vec3(o)); }
  return mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y), mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z) * 1.4;
}
float cells(vec3 p, int n) {   // 1 at the hearts of the cells, 0 between them
  vec3 i = floor(p), f = p - i; ivec3 c = ivec3(i); float m = 1.0;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 o = ivec3(x, y, z); vec3 d = vec3(o) + rnd3(c + o, n) - f; m = min(m, dot(d, d)); }
  return 1.0 - min(sqrt(m), 1.0);
}
float cells3(vec3 p, int n) { return cells(p * float(n), n) * 0.625 + cells(p * float(2 * n), 2 * n) * 0.25 + cells(p * float(4 * n), 4 * n) * 0.125; }
uniform float uZ; varying vec2 vUv;`;
const SHAPE_FRAG = `${NOISE}
void main() {
  vec3 p = vec3(vUv, uZ); float s = 0.0, a = 0.5; int n = 4;
  for (int i = 0; i < 4; i++) { s += a * grad3(p * float(n), n); a *= 0.5; n *= 2; }
  float billow = abs(s) * 1.7, w = cells3(p, 4);   // Perlin over Worley (Schneider): billows that hang together
  gl_FragColor = vec4(clamp(mix(w, 1.0, clamp(0.5 + s * 0.75, 0.0, 1.0) * 0.55) * (0.78 + 0.22 * w) + 0.10 * billow, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;
const FRAY_FRAG = `${NOISE}
void main() { gl_FragColor = vec4(cells3(vec3(vUv, uZ), 3), 0.0, 0.0, 1.0); }`;
// how thick the cloud is at p (metres; y over the city), 0 … 1; h: how high in the layer
const DENS = `
uniform sampler3D tShape, tFray; uniform vec4 uAt; uniform vec3 uTo; uniform float uCover;   // uAt: the way of the wind so far, the seconds, the grain
float body(vec3 p, float h) {
  vec2 w = p.xz + uAt.xy;
  float land = textureLod(tShape, vec3(w / 31000.0, 0.31), 0.0).r, part = clamp(uCover + (land - 0.60) * 1.2, 0.0, 1.0);   // fields of clouds and clear sky between them
  float s = textureLod(tShape, vec3(w.x, p.y + uAt.z * 0.9, w.y) / 6000.0, 0.0).r;
  float tall = 0.30 + 0.70 * part, form = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.22 * tall, tall, h));
  return s * (0.62 + 0.38 * form) - (1.0 - 0.9 * part) - 0.30 * (1.0 - form);
}
float thick(vec3 p, float b) {
  vec3 q = p + vec3(uAt.x, uAt.z * 1.6, uAt.y); float e = textureLod(tFray, q / 610.0, 0.0).r * 0.66 + textureLod(tFray, q.zxy / 187.0, 0.0).r * 0.34;   // the buds of its edge
  return clamp((b - 0.5 * (0.8 - e) * (1.0 - smoothstep(0.0, 0.34, b))) * 6.0, 0.0, 1.0);
}`;
const MARCH = `varying vec2 vUv;${DENS}
float up(vec3 p) { return (length(vec2(length(p.xz), p.y + ${f1(EARTH)})) - ${f1(EARTH + LOW)}) / ${f1(HIGH - LOW)}; }   // how high in the layer, over the round earth
float to(float y, float H) { float b = ${f1(EARTH)} * y; return sqrt(b * b + 2.0 * ${f1(EARTH)} * H + H * H) - b; }
void main() {
  vec2 q = vUv * 2.0 - 1.0; float r = dot(q, q); if (r > 1.03) { gl_FragColor = vec4(0.0); return; }
  vec3 d = vec3(2.0 * q.x, max(1.0 - r, 0.0), 2.0 * q.y) / (1.0 + r); d = normalize(vec3(d.x, max(d.y, 0.012), d.z));
  float t0 = to(d.y, ${f1(LOW)}), t1 = min(to(d.y, ${f1(HIGH)}), t0 + 16000.0), ds = (t1 - t0) / ${f1(STEPS)}, T = 1.0;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uAt.w); vec3 sum = vec3(0.0);
  for (int i = 0; i < ${STEPS}; i++) {
    float t = t0 + (float(i) + jit) * ds; vec3 p = d * t; float h = up(p), b = body(p, h);
    if (b <= 0.0) continue;
    float k = thick(p, b); if (k <= 0.004) continue;
    // the cloud between here and the sun: closer steps first
    float deep = 0.0, s = 45.0, at = 0.0;
    for (int j = 0; j < 6; j++) { at += s; vec3 l = p + uTo * at; float g = up(l); if (g > 1.0) break; float c = body(l, g); if (c > 0.0) deep += (j < 2 ? thick(l, c) : min(c * 6.0, 1.0)) * s; s *= 1.6; }
    // the light goes on through a cloud by scattering many times over: deeper than by exp() alone
    float x = deep * 0.036, lit = 0.62 * exp(-x) + 0.26 * exp(-0.32 * x) + 0.12 * exp(-0.09 * x);
    lit *= 1.0 - 0.45 * exp(-3.5 * k - 0.9 * x) * (1.0 - h);   // the thin and the fresh throw less back
    float a = 1.0 - exp(-k * 0.026 * ds), w = T * a;
    // and of the light of the sky what the cloud above lets through: a heavy cloud has a dark base, a thin one a bright one
    float over = max(body(p + vec3(0.0, 220.0, 0.0), h + 0.11), 0.0) * 220.0 + max(body(p + vec3(0.0, 640.0, 0.0), h + 0.32), 0.0) * 520.0;
    sum += w * vec3(lit, 0.22 + 0.78 * exp(-over * 0.016) * (0.55 + 0.45 * smoothstep(-0.05, 0.6, h)), exp(-t / ${f1(CLEAR)})); T -= w;
    if (T < 0.015) { sum /= 1.0 - T; T = 0.0; break; }
  }
  gl_FragColor = vec4(sum, 1.0 - T);
}`;
const DOME_U = {};
const DOME_GLSL = !DOME ? '' : `
uniform sampler2D tDomeA, tDomeB; uniform vec4 uDomeGo; uniform vec2 uDome;   // uDomeGo: how far the wind has carried A and B, by the height of the clouds; uDome: B's share, 1 where the dome is drawn
vec4 domeAt(sampler2D t, vec3 d, vec2 go) {
  d = normalize(vec3(d.xz - go * d.y, d.y).xzy); vec2 q = (d.xz / (1.0 + d.y) * 0.5 + 0.5) * ${f1(SIZE)} - 0.5, i = floor(q), f = q - i;   // a smooth look-up (B-spline) of four reads: a texel is two or three points of the screen
  vec2 a = f * f, w3 = a * f / 6.0, w0 = 1.0 / 6.0 - f * 0.5 + a * 0.5 - w3, w1 = 2.0 / 3.0 - a + 3.0 * w3, g1 = 1.0 - w0 - w1, g0 = w0 + w1, h0 = (i - 0.5 + w1 / g0) / ${f1(SIZE)}, h1 = (i + 1.5 + w3 / g1) / ${f1(SIZE)};
  return (textureLod(t, h0, 0.0) * g0.x + textureLod(t, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y + (textureLod(t, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(t, h1, 0.0) * g1.x) * g1.y;
}
vec4 cloudDome(vec3 d) { d.y = max(d.y, 0.002); return mix(domeAt(tDomeA, d, uDomeGo.xy), domeAt(tDomeB, d, uDomeGo.zw), uDome.x); }
// the clouds before the sky col towards d, in the colours of the hour; s: the cosine to the sun, sun: the light of its aureole there
vec3 domeOver(vec3 col, vec3 d, float s, vec3 sun) {
  vec4 c = cloudDome(d); if (c.a < 0.003) return col;
  vec3 k = c.rgb / c.a, cc = uCloudDark * (0.5 + 0.8 * k.g) + uCloudLit * (k.r * (0.82 + 0.5 * pow(s, 8.0)));
  cc += (sun + uSkyGlow * (0.8 * pow(s, 10.0))) * (1.0 - c.a);   // the bright rim towards the sun, through thin cloud
  return mix(col, mix(col, cc, k.b), c.a);   // the far ones sink into the haze
}`;

let tick = () => {}, renew = () => {}, ask = () => {}, noise = null;
if (DOME) {
  const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const pass = (frag, uniforms) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: frag, uniforms });
  const square = () => { const t = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.at = 0; return t; };
  let A = square(), B = square(), C = square(), mat = null, next = 0, whole = true, last = 0;
  DOME_U.tDomeA = { value: A.texture }; DOME_U.tDomeB = { value: B.texture }; DOME_U.uDomeGo = { value: new THREE.Vector4() }; DOME_U.uDome = { value: new THREE.Vector2(1, 0) };
  const draw = f => { const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate, auto = renderer.autoClear; renderer.shadowMap.needsUpdate = false; renderer.autoClear = false; f(); renderer.autoClear = auto; renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = nu; };
  function block(n, frag) {
    const t = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); t.texture.wrapR = THREE.RepeatWrapping;
    const m = pass(frag, { uZ: { value: 0 } }); quad.material = m;
    for (let z = 0; z < n; z++) { m.uniforms.uZ.value = (z + 0.5) / n; renderer.setRenderTarget(t, z); renderer.render(scene, eye); }
    m.dispose(); return t.texture;
  }
  // the tiles of the square the circle of the sky goes through, from the middle out
  const tiles = []; for (let j = 0; j < TILES; j++) for (let i = 0; i < TILES; i++) { const n = v => Math.max(0, Math.abs((v + 0.5) / TILES * 2 - 1) - 1 / TILES); if (Math.hypot(n(i), n(j)) < 1.02) tiles.push([i, j]); }
  mat = pass(MARCH, { tShape: { value: null }, tFray: { value: null }, uAt: { value: new THREE.Vector4() }, uTo: { value: new THREE.Vector3(0, 1, 0) }, uCover: { value: 0 } });
  const begin = (cover, ahead) => {   // what the square C will show: the clouds a moment from now
    const u = mat.uniforms, t = U.time.value + ahead, s = U.sunDir.value; next = 0; C.at = t;
    u.uAt.value.set(t * WIND[0], t * WIND[1], t, Math.random()); u.uCover.value = cover;
    u.uTo.value.set(s.x, Math.max(s.y, 0.16), s.z).normalize();   // a sun on the horizon would light nothing but the first cloud
  };
  const some = n => { quad.material = mat; const e = SIZE / TILES; C.scissorTest = true; for (; n > 0 && next < tiles.length; n--, next++) { const [i, j] = tiles[next]; C.scissor.set(i * e, j * e, e, e); renderer.setRenderTarget(C); renderer.render(scene, eye); } };
  /* before each frame: cover, how much of the sky the clouds take. */
  tick = cover => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    draw(() => {
      if (!mat.uniforms.tShape.value) { mat.uniforms.tShape.value = noise = block(SHAPE, SHAPE_FRAG); mat.uniforms.tFray.value = block(FRAY, FRAY_FRAG); }
      if (whole) { whole = false; begin(cover, 0); some(1e9); [B, C] = [C, B]; [A, C] = [C, A]; A.at = B.at; begin(cover, CYCLE); }   // the first of all, or after a leap of the clock: at once
      some(Math.max(1, Math.min(4, Math.ceil(tiles.length * dt / CYCLE))));
      if (next >= tiles.length) { [A, B, C] = [B, C, A]; begin(cover, CYCLE); }
    });
    const t = U.time.value, go = DOME_U.uDomeGo.value, H = (LOW + HIGH) / 2, k = v => (t - v) / H;
    DOME_U.tDomeA.value = (A.at === B.at ? B : A).texture; DOME_U.tDomeB.value = B.texture; DOME_U.uDome.value.set(next / tiles.length, 1);
    go.set(WIND[0] * k(A.at), WIND[1] * k(A.at), WIND[0] * k(B.at), WIND[1] * k(B.at)).multiplyScalar(-1);
  };
  renew = () => { whole = true; };
  ask = () => draw(() => { quad.material = mat; renderer.setRenderTarget(C); renderer.compile(scene, eye); });
}
/* domeTick(cover): before each frame; domeLeap(): the clock has leapt, the clouds are to be lit anew at once; domeOff(f): f with
   the flat clouds, for the pictures of other hours (the cubes of the reflections); domeAsk(): the program of the march,
   the longest of the page to compile, asked for ahead of the first picture; domeNoise(): the large block of noise, for others,
   null until it is drawn */
const domeTick = cover => tick(cover), domeLeap = () => renew(), domeAsk = () => ask(), domeNoise = () => noise;
function domeOff(f) { if (!DOME) return f(); const v = DOME_U.uDome.value, y = v.y; v.y = 0; try { return f(); } finally { v.y = y; } }

export { DOME, DOME_GLSL, DOME_U, domeAsk, domeLeap, domeNoise, domeOff, domeTick };
