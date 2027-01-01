import * as THREE from 'three';
import { U, WEAK_GPU, camera, renderer, scene } from './renderer.js';
import { compileShadows } from './programs.js';

/* ---------- the cover of the rain: what stands over each point near the eye ----------
   The rain of the storm (src/game/storm-fx.js) fell through everything: the deck of a bridge, the vault of a passage,
   a bus shelter, the crown of a tree. Now the city round the eye is drawn from straight above into a depth map, each
   texel the height of the topmost thing over that point — the «collision height texture» of the rain in the
   Threejs-Punk demo (github.com/ektogamat/threejs-conference, MIT), here in WebGL and with no compute: the drops of
   the storm are worked out from the time in their vertex shader, so each just reads the map where it falls. A drop
   under the height is not drawn (it is under a roof), a splash lands on it, and the wet ground (src/render/wet.js)
   stays dry under it.
   The map is drawn by three's own shadow renderer, as the lamp maps of src/render/lamp-shadows.js are: only what casts
   a shadow (not the sky, the water, the glass, the smoke), with the same depth materials (the alpha cut-outs of the
   leaves), and what moves is left out (sm.render of lamp-shadows.js hides it). Like those maps it is drawn inside
   the render of the frame, in its shadow step: outside renderer.render three has no state of a frame to draw with. One
   catch: for a one-sided material the shadow renderer draws the back faces (the trick against shadow acne), and from
   straight above the back of a roof is its underside, or nothing; and the deck of a bridge casts no shadow of its own
   (tram-wires.js), only its steel and concrete underside does, which faces down. So in this pass every depth material
   is drawn from both sides (onBeforeShadow of meshes and batches, for this pass only): the map keeps the topmost face
   over each point, up or down, roof or soffit.
   A 96 m square round the eye at 512² (80 m at 256² on a weak GPU), drawn again only when the eye has gone 12 m from
   its middle or 20 m up or down. Even at that offset the 28 m of rain around the eye fit inside the map. */
const RES = WEAK_GPU ? 256 : 512, HALF = WEAK_GPU ? 40 : 48, STEP = 12, LIFT = 20, UP = 150, DOWN = 60;
const STAT = { draws: 0, ms: 0, on: false };   // for checks: window.__city.rainCover

class CoverShadow extends THREE.LightShadow {
  constructor() {
    super(new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, UP + DOWN));
    this.mapSize.set(RES, RES); this.fr = new THREE.Frustum();
  }
  getFrustum() { return this.fr; }
  updateMatrices() {}   // placed by draw()
}
const LIGHT = { name: 'rain cover', castShadow: true, shadow: new CoverShadow() };
const cam = LIGHT.shadow.camera;
cam.up.set(0, 0, -1);   // north up the map: u grows with x, v against z (see rainRoof)
let rt = null, cx = 0, cy = -1e9, cz = 0;
const M4 = new THREE.Matrix4(), CC = new THREE.Color();
// both sides for this pass: three sets the side anew at each use, so the sun's next pass has its own. A BatchedMesh (the
// houses, src/render/batch.js) has an onBeforeShadow of its own (it culls its pieces for the shadow camera): wrapped too
const O3 = THREE.Object3D.prototype, BM = THREE.BatchedMesh.prototype, o3Shadow = O3.onBeforeShadow, bmShadow = BM.onBeforeShadow;
function o3Both(r, o, c, sc, g, depth) { depth.side = THREE.DoubleSide; }
function bmBoth(r, o, c, sc, g, depth, grp) { bmShadow.call(this, r, o, c, sc, g, depth, grp); depth.side = THREE.DoubleSide; }

U.tRainCover = { value: null };
U.uRainCover = { value: new THREE.Vector4(0, 0, 1 / (2 * HALF), 0) };   // the middle of the map x, z; 1 / its side; on
U.uRainCoverY = { value: new THREE.Vector2(0, 1) };   // depth → height: y = x − depth · y

function target() {
  const d = new THREE.DepthTexture(RES, RES, THREE.UnsignedIntType);
  d.format = THREE.DepthFormat; d.compareFunction = null; d.minFilter = d.magFilter = THREE.NearestFilter;   // read as heights, not compared
  const t = new THREE.WebGLRenderTarget(RES, RES, { format: THREE.RedFormat, depthTexture: d, generateMipmaps: false });
  renderer.initRenderTarget(t); return t;
}
const sm = renderer.shadowMap;
let base = null, want = false, asked = false;
function open() { if (!rt) { rt = target(); U.tRainCover.value = rt.depthTexture; } }
/* With the shadows on, the sun and the lamps have the programs of this map already. With them off nobody else needs them: they
   are asked for with the shaders of the city (post.js warmUp), and at the start of a storm if the player has turned the shadows
   off since (storm.js). */
export function askCover() {
  if (sm.enabled || asked) return; asked = true; open();
  const prev = renderer.getRenderTarget();
  try { renderer.setRenderTarget(rt); compileShadows(renderer, scene, cam, o => o.castShadow, THREE.DoubleSide); } finally { renderer.setRenderTarget(prev); }
}
function draw(sc, x, y, z) {
  const t0 = performance.now(), tx = 2 * HALF / RES;
  cx = Math.round(x / tx) * tx; cz = Math.round(z / tx) * tx; cy = y;   // on the map's own texel grid: a roof edge does not crawl from one drawing to the next
  cam.position.set(cx, cy + UP, cz); cam.lookAt(cx, cy + UP - 1, cz); cam.updateMatrixWorld();
  LIGHT.shadow.fr.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem);
  LIGHT.shadow.map = rt;
  // On low quality the sun and lamp shadows stay off. Enable the depth pass only for this top-down camera.
  renderer.getClearColor(CC); const ca = renderer.getClearAlpha(), nu = sm.needsUpdate, enabled = sm.enabled;
  sm.enabled = sm.needsUpdate = true; O3.onBeforeShadow = o3Both; BM.onBeforeShadow = bmBoth;
  try { base.call(sm, [LIGHT], sc, cam); } finally {
    O3.onBeforeShadow = o3Shadow; BM.onBeforeShadow = bmShadow;
    sm.enabled = enabled; sm.needsUpdate = nu; renderer.setClearColor(CC, ca);
  }
  U.uRainCover.value.set(cx, cz, 1 / (2 * HALF), 1);
  U.uRainCoverY.value.set(cy + UP - 1, UP + DOWN - 1);   // orthographic: the depth is linear from the near plane (1 m under the camera) to the far
  STAT.draws++; STAT.ms = +(performance.now() - t0).toFixed(2);
}
/* the shadow step of every render: after the maps of the frame (the sun's, the lamps'), for the main camera only, the
   cover when it is wanted and the eye has gone far enough. Hooked over sm.render when it is first wanted, in the hidden
   first frame of the load (mp.js warmSamples), when lamp-shadows.js has long hooked its own: so this is the outer one, the
   lamp maps' own passes do not come here, and this pass, through theirs, has what moves hidden. */
function hook() {
  open(); base = sm.render;
  sm.render = function (lights, sc, c) {
    base.call(this, lights, sc, c);
    if (!want || c !== camera) return;
    const p = camera.position;
    if (U.uRainCover.value.w === 0 || Math.max(Math.abs(p.x - cx), Math.abs(p.z - cz)) > STEP || Math.abs(p.y - cy) > LIFT) draw(sc, p.x, p.y, p.z);
  };
}
// each frame of the storm (storm-fx.js): on — the storm's rain or its wet ground may be within the map; the map itself
// is drawn in the render of the frame that follows
function rainCoverTick(on) {
  STAT.on = want = on;
  if (want && !base) hook();
  if (!want) U.uRainCover.value.w = 0;
}

/* GLSL for a shader that reads the map (the uniforms are U.tRainCover, U.uRainCover, U.uRainCoverY) */
const COVER_GLSL = `
uniform sampler2D tRainCover; uniform vec4 uRainCover; uniform vec2 uRainCoverY;
// the height of the topmost thing over (x, z) that stops the rain: −1e4 where nothing does, or off the map
float rainRoofAt(vec2 uv) {
  float d = texture2D(tRainCover, uv).x;
  return d >= 1.0 ? -1e4 : uRainCoverY.x - d * uRainCoverY.y;
}
float rainRoof(vec2 p) {
  if (uRainCover.w < 0.5) return -1e4;
  vec2 uv = 0.5 + (p - uRainCover.xy) * vec2(uRainCover.z, -uRainCover.z);
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return -1e4;
  return rainRoofAt(uv);
}
// how far the point p at the height y is under a roof (0 open sky … 1 under it): the four texels round it, so the edge
// of a dry patch is soft, not in steps of the map; a roof is anything 0.4 m and more over the point (a kerb is not, a
// bench is), and the map gives way to the open sky over its last fifth, so its edge never shows
float rainCovered(vec2 p, float y) {
  if (uRainCover.w < 0.5) return 0.0;
  vec2 uv = 0.5 + (p - uRainCover.xy) * vec2(uRainCover.z, -uRainCover.z), e = abs(uv - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.8, 0.98, max(e.x, e.y));
  if (edge <= 0.0) return 0.0;
  vec2 g = uv * ${RES.toFixed(1)} - 0.5, i = floor(g), f = g - i, tx = vec2(${(1 / RES).toFixed(6)});
  vec2 u0 = (i + 0.5) * tx;
  float y0 = y + 0.4;
  float a = step(y0, rainRoofAt(u0)), b = step(y0, rainRoofAt(u0 + vec2(tx.x, 0.0)));
  float c = step(y0, rainRoofAt(u0 + vec2(0.0, tx.y))), d = step(y0, rainRoofAt(u0 + tx));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) * edge;
}`;

export { COVER_GLSL, STAT as RAIN_COVER, rainCoverTick };
