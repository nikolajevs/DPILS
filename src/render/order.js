import * as THREE from 'three';
import { POST, U, camera, renderer, scene } from './renderer.js';
import { OCC } from './occlusion.js';
import { FAR_GLSL } from '../world/vidzemes-tunnel.mjs';
import { EDGE_VERT } from './materials.js';
import { PART, REC, kindOf, part } from './parts.js';
import { meet } from './uploads.js';
import { AGAIN, EMPTY, FILL, LAYER, MARK, NONE, OVER, SETTLE, SHAPE, SHUT, STAMP, arrange } from './order-list.mjs';
import { SLOPE_ATTR } from './world-space.js';
import { TOUCH } from './device.js';
import { terrainH } from '../world/terrain.js';
import { FIELD } from '../world/shore-field.mjs';

/* ---------- each point of the picture is worked out once ----------
   The ground of the city is painted in layers, the lower first (renderOrder −51 … −30: the fields, the lawns, the
   verges, the asphalt, the paving), over a sky that fills the whole screen; the houses, then the arms and the gun
   cover what they cover. So a point of the screen was worked out three times and more, the sky under all of them, and
   on a phone it is the points that hold the frame (docs/mobile/findings.md, «Что держит видеокарту телефона, M8»).

   Here the same draws go the other way round: first what is nearest, the lowest layer and the sky last, and every point
   that is taken is passed over before its shader runs. The picture stays as it was: who is above whom is kept in the
   stencil. A thing leaves there the place it had in the old order (2 … 254; the arms, the houses and all that comes
   after the ground 255), and a layer of the ground is drawn only where nothing that used to be drawn after it stands.
     1. the arms and the gun in the hands (children of the camera), over everything
     2. what puts down the depth the ground is tested against: the decks, the banks and the two depth grids, as before
     3. the houses, the cars, the people; the crowns of the trees, their shape first and then their colour; the grass blades
        after them. Then the sheets of depth that came after the last
        street: they take away the things they hide (SHUT, src/render/order-list.mjs)
     4. the streets, the paving: the layers over the upper grid (groundDepth, src/world/ground.js), from the top one down
     5. the fields, the lawns, the verges under them, from the top one down. In the old order these came before the upper
        grid, which on a steep bank or a crest stands a little out of them: so where nothing is painted yet its depth is
        wiped and the lower one put down again (WIPE), and after them the upper one returns
     6. the sky, where nothing is
   A layer that is blended over what lies under it, for a soft edge (EDGE_GLSL, src/render/materials.js) or a hole, has to
   wait for that: it is drawn after the others of its kind, in the old order. The two that cover most of the ground leave
   their places in the stencil first, where they are whole (CORE), so what lies under them is not worked out for nothing.
   What is transparent comes after all this, as before. What is put down twice is depth and stencil alone, a few draws
   of the cheapest kind.

   The order itself: arrange, src/render/order-list.mjs (tools/order-test.mjs holds it against the old one).
   Only on a page that draws into a target of its own (POST: the canvas has no stencil), only while the city is drawn for
   the eye (OCC.main).
   localStorage 'dpils-oldorder' set to 1, or __city.ORDER.off = true, draws in the old order (to compare); ORDER.once = true the crowns of the trees in one go,
   ORDER.sheer = true the ground without its sheets of depth (the crests let through what is behind them),
   ORDER.apart = true the solid things by the numbers of their materials, not by their programs. */
const ORDER = { able: POST, off: false, once: false, apart: false, sheer: false, on: false, without: '', chosen: 0 };   // without: the part left out while the frame is measured (src/game/gpu-test.js); chosen: when three had chosen what to draw, before the first call
try { ORDER.off = localStorage.getItem('dpils-oldorder') === '1'; } catch (e) {}

const FUNC = { [MARK]: THREE.AlwaysStencilFunc, [LAYER]: THREE.GreaterEqualStencilFunc, [EMPTY]: THREE.GreaterEqualStencilFunc, [AGAIN]: THREE.GreaterEqualStencilFunc, [OVER]: THREE.GreaterEqualStencilFunc, [SHUT]: THREE.EqualStencilFunc, [SHAPE]: THREE.AlwaysStencilFunc, [STAMP]: THREE.AlwaysStencilFunc, [SETTLE]: THREE.EqualStencilFunc };
/* The crowns go twice (src/render/order-list.mjs) with the very same program: another one would put the corners a hair
   elsewhere, and FILL asks for the very same depth. U.shape at 1: the shader stops once it knows how much of a leaf is there. */
// a triangle over the whole screen at the farthest depth, made in the shader: it never goes through the scene, so three uploads no vertices for it
const WIPE = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 1.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false, depthFunc: THREE.AlwaysDepth, side: THREE.DoubleSide }));
WIPE.geometry.setDrawRange(0, 3);
const CORE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
{ const base = CORE.onBeforeCompile;   // the page's own patch (src/world/terrain.js) stays
  CORE.onBeforeCompile = function (s, r) {   // the ground between the areas has no aEdge: read as 0, whole. Round the tunnel, whose mouths are holes, no word is given
    base.call(this, s, r);
    s.vertexShader = 'attribute float aEdge; varying vec3 vCore;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nvCore = vec3((modelMatrix * vec4(transformed, 1.0)).xz, ${EDGE_VERT});`);
    s.fragmentShader = `varying vec3 vCore;\n${FAR_GLSL}\n` + s.fragmentShader.replace('void main() {', 'void main() {\n  if (vCore.z > 0.0 || !offMouth(vCore.xy)) discard;');
  };
  CORE.customProgramCacheKey = () => 'ground-core'; }
/* The ground as a sheet of depth (arrange, src/render/order-list.mjs): the very triangles of its layers, every corner moved
   away from the eye along its look, so the outline of a hill stays where it is painted and hides what is behind it. How
   far: as far as the look goes to get uSink metres under the ground there (what stands on the ground may sink into
   it that much: the layers lie on the heights to within some decimetres, the things on the heights themselves), but on
   a crest, where the look runs along the ground, no farther than on level ground at that distance (uEyeUp: the eye over
   the ground). Not over the water, whose surface lies about as high as the ground drawn under it. Not where the ground
   stands steeper than STEEP: that is no slope but the step of the heights behind a wall, some decimetres wide, and a
   triangle of three metres over it comes out through the foot of the wall (Kārklu iela under the railway). */
const STEEP = 0.62;   // the cosine: 52°
const NO_SHORE = new THREE.DataTexture(new Uint8Array(4), 1, 1); NO_SHORE.needsUpdate = true;
const SHORE = { tex: { value: NO_SHORE }, a: { value: new THREE.Vector4(0, 0, 0, 0) } }, EYE_UP = { value: 1.7 };
function sheet(sink, writes = true) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: writes, fog: false }), base = m.onBeforeCompile, k = { value: sink };
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r); Object.assign(s.uniforms, { uSink: k, uEyeUp: EYE_UP, uShore: SHORE.tex, uShoreA: SHORE.a });
    s.vertexShader = SLOPE_ATTR + 'attribute float aEdge; varying vec3 vCore; varying vec3 vLies; uniform float uSink; uniform float uEyeUp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vCore = vec3((modelMatrix * vec4(transformed, 1.0)).xz, ${EDGE_VERT}); vLies = mvPosition.xyz;
      if (uSink > 0.0) {
        #ifdef TERR_BAKED
        vec3 up = vec3(aSlope.x, sqrt(max(0.0, 1.0 - dot(aSlope, aSlope))), aSlope.y);
        #else
        vec2 lean = terrSlope(terrWorld.xz); vec3 up = normalize(vec3(-lean.x, 1.0, -lean.y));
        #endif
        float off = max(length(mvPosition.xyz), 0.01), dive = abs(dot(mvPosition.xyz, mat3(viewMatrix) * up)) / off;
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 + min(uSink / max(dive, 1e-3), 0.5 + off * uSink / uEyeUp) / off), 1.0);
      }`);
    s.fragmentShader = `varying vec3 vCore; varying vec3 vLies; uniform float uSink; uniform sampler2D uShore; uniform vec4 uShoreA;\n${FAR_GLSL}\n` + s.fragmentShader.replace('void main() {', `void main() {
  if (vCore.z > 0.0 || !offMouth(vCore.xy) || uShoreA.z > 0.0 && texture2D(uShore, (vCore.xy - uShoreA.xy) * uShoreA.zw).r * ${FIELD.span.toFixed(1)} > ${(FIELD.land - 1).toFixed(1)}) discard;
  vec3 face = cross(dFdx(vLies), dFdy(vLies)); if (uSink > 0.0 && abs(dot(face, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) < ${STEEP} * length(face)) discard;`);
  };
  m.customProgramCacheKey = () => 'ground-sheet'; m.userData.near = true; return m;
}
const SHEETS = ORDER.able && !TOUCH ? { stamp: sheet(0, false), near: sheet(0.2), far: sheet(0.7) } : null;
const PARTS = new Set([WIPE.material, CORE, ...(SHEETS ? Object.values(SHEETS) : [])]); CORE.userData.near = true;
const inHand = o => { for (let p = o.parent; p; p = p.parent) if (p === camera) return true; return false; };
const means = { inHand, wipe: WIPE, core: CORE }, programOf = m => renderer.properties.get(m).currentProgram;
let list = null, at = 0, more = null;
// Before the city is drawn: its list of draws (three makes one a scene and keeps it) sorts itself our way
// shore: the distances from the banks (waterSsr, src/world/water.js), for the sheets of the ground
// kept: called with what three has listed as opaque, before it is sorted, while the city is drawn for the eye (src/render/post.js)
function orderFrame(kept = null, shore = null) {
  if (!ORDER.able) return; more = kept;
  if (SHEETS) {
    if (shore?.shoreTex) { SHORE.tex.value = shore.shoreTex; SHORE.a.value = shore.shoreA; }
    const e = camera.matrixWorld.elements; EYE_UP.value = Math.min(6, Math.max(1, e[13] - terrainH(e[12], e[14])));
  }
  const l = renderer.renderLists.get(scene, 0); if (l === list) return;
  list = l; const sort = l.sort;
  l.sort = function (a, b) { if (OCC.main) more?.(l.opaque); sort(a, b); if (OCC.main) { at = 0; means.once = ORDER.once; means.sheets = ORDER.sheer ? null : SHEETS; means.program = ORDER.apart ? null : programOf; ORDER.on = !ORDER.off && arrange(l.opaque, means, ORDER.without); if (ORDER.without === 'all') l.transparent.length = 0; meet(l.opaque); meet(l.transparent); ORDER.chosen = performance.now(); } };
}
/* A layer of the ground is drawn by a batch and, where a piece of it stayed alone, as a mesh, both by one material: three
   sorts by its number (src/render/batch.js). At every change from the one to the other three worked out the program of the
   material anew, its key of some hundred parts and its list of uniforms, only to find the one it had a moment ago. Here what
   three keeps of a material is put aside for each of the two and put back. */
const TWO = ['currentProgram', 'uniformsList', 'batching', 'batchingColor', 'vertexAlphas', 'vertexTangents'];
const aside = new WeakMap();   // material → [as a mesh, as a batch]
function turnTo(m, batch) {
  const p = renderer.properties.get(m); if (p.batching === undefined || p.batching === batch) return;
  let a = aside.get(m); if (!a) aside.set(m, a = [null, null]);
  const o = a[+!batch] ||= {}, n = a[+batch]; for (const k of TWO) o[k] = p[k];
  o.lights = p.lightsStateVersion; o.version = p.__version; if (n && n.lights === p.lightsStateVersion && n.version === p.__version) for (const k of TWO) p[k] = n[k];
}
if (ORDER.able) {
  const draw = renderer.renderBufferDirect, GL = renderer.getContext(); let before = null;   // the material drawn last
  // the materials are shared, the places are not: the stencil is set draw by draw, walking along the list with three
  renderer.renderBufferDirect = function (cam, sc, geometry, material, object, group) {
    let mark = NONE, place = 0;
    if (REC.on && OCC.main && cam === camera) part(PARTS.has(material) ? PART.ground : kindOf(object, material, camera));
    if (ORDER.on && OCC.main && sc === scene && cam === camera) {
      const q = list.opaque; let i = at;
      while (i < q.length && !(q[i].object === object && q[i].material === material && q[i].group === group)) i++;
      if (i < q.length) { ({ mark, place } = q[i]); at = i + 1; }
    }
    if (material.userData.near && object.userData.near) {   // what is near only (src/render/batch.js)
      const { starts, counts, count } = object.userData.near; if (!count) return;
      object._multiDrawStarts = starts; object._multiDrawCounts = counts; object._multiDrawCount = count;
    }
    const color = material.colorWrite, deep = material.depthWrite, func = material.depthFunc, shape = mark === SHAPE ? 1 : 0;
    if (shape !== U.shape.value) {   // three sends the uniforms of a material once, when it comes after another: after itself it is told here
      U.shape.value = shape; const program = material === before && renderer.properties.get(material).currentProgram; if (program) program.getUniforms().setValue(GL, 'uShape', shape);
    }
    before = material; if (mark === LAYER || mark === OVER) turnTo(material, object.isBatchedMesh === true);
    if (mark === NONE) material.stencilWrite = false;
    else if (mark === FILL) { material.stencilWrite = material.depthWrite = false; material.depthFunc = THREE.EqualDepth; GL.disable(GL.SAMPLE_ALPHA_TO_COVERAGE); }   // the samples of a leaf are told by the depth
    else {
      material.stencilWrite = true; material.stencilRef = place; material.stencilFunc = FUNC[mark];
      material.stencilZPass = mark === MARK || mark === LAYER || mark === SHAPE || mark === STAMP ? THREE.ReplaceStencilOp : mark === SHUT ? THREE.ZeroStencilOp : THREE.KeepStencilOp;
      if (mark === AGAIN || mark === SHAPE) material.colorWrite = false;
      if (mark === SHUT) material.depthWrite = false;   // the depth of the thing it takes away stays: farther than the sheet, so the streets a finger under the sheet are not cut
    }
    draw.call(this, cam, sc, geometry, material, object, group);
    material.colorWrite = color; material.depthWrite = deep; material.depthFunc = func;
  };
}
// the depth of the scene's target: with the stencil beside it where the order needs one
function depthOf(w, h) {
  const t = new THREE.DepthTexture(w, h, ORDER.able ? THREE.UnsignedInt248Type : THREE.UnsignedIntType);
  if (ORDER.able) t.format = THREE.DepthStencilFormat;
  return t;
}
/* Nobody reads the depth of this frame: say so, or a video card that draws in tiles (every phone) writes it out to
   memory, screen by screen, each frame. Called with the scene's target still bound. */
function dropDepth() {
  const gl = renderer.getContext();
  gl.invalidateFramebuffer(gl.FRAMEBUFFER, [ORDER.able ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT]);
}

export { ORDER, depthOf, dropDepth, orderFrame };
