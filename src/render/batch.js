import * as THREE from 'three';
import { POST, VIEW, camera, renderer, scene } from './renderer.js';
import { letGo, letGoGeometry, sharedBuffers } from '../core/let-go.mjs';
import { due, pause } from '../core/pause.js';
import { MIN_TRIS, READY } from './chunks.js';
import { depthOf, frustumOf, inView, liftBoxes, moving, planes, runBoxes, sides } from './culling.js';
import { RUN, runStarts } from './runs.mjs';
import { LITE } from './device.js';
import { OCC, addBoxes } from './occlusion.js';
import { itemsOf, releaseOnUpload, sendGeometry } from './release.js';
import { AS_BATCH, BAKED, batchDepth, batchTwin, twin } from './world-space.js';
import { bakeTerrain, unbakeTerrain } from '../world/bake.js';
import { terrainH } from '../world/terrain.js';

/* ---------- the still city in few draw calls ----------
   After the city is built (and its big meshes cut into tiles, src/render/chunks.js) it is a few thousand meshes that
   never move, most of them pieces of one material: the facades, roofs and plain parts of 800 m tiles of houses (and
   their detail, shown near), the ground layers and the street surfaces in tiles of 1.5 km. Each piece in view was a
   draw call of its own — three.js binds its program, its uniforms and its buffers again for every one — and they were
   most of the ~500–650 calls of a frame at eye level, where the frame waits for the processor, not the video card.

   batchStatic puts the pieces of one material (and one set of draw settings) into one THREE.BatchedMesh: one buffer of
   all their vertices, drawn by one multiDrawElements call (WEBGL_multi_draw) that lists the ranges in view. What of a
   piece is in view is worked out run by run (below), for each camera — the screen, the cascades of the sun, the lamp
   maps, the city cubes. Where the browser lacks WEBGL_multi_draw, three draws the ranges one by one, a range a piece.

   The meshes stay in the scene as stand-ins: not drawn any more (no layers, an empty geometry), but code that keeps
   them to show or hide them still works — the detail of far tiles (updateLod in src/render/post.js), what the city
   cubes hide (userData.noProbe). Before each render the batches take the visibility of their stand-ins (with their
   parents), so every pass sees what it saw before.

   Which meshes: what the build of the city added to the scene (not the pools of the game made before it: spoons,
   flashes, arms), plain meshes that stand still in the frame of the city (identity world matrix — every piece of the
   tiles is built in world coordinates), with one material of three's own kind (not a ShaderMaterial), indexed static
   geometry without groups, morphs or draw ranges, no callbacks of their own. Pieces painted over each other without
   depth (transparent, or not writing depth) keep their order: such a material is batched only if no other object of
   that kind shares its renderOrder, or for non-overlapping tiles of a single opaque layer sorted by material below.
   A stand-in that is moved after all (the safety net of src/render/static-world.js finds it) gets its geometry back
   from the batch and is drawn on its own again: unbatch.

   The arrays of a batch are let go once they are on the video card (src/render/release.js): nothing reads them, the
   bounds of every piece are worked out before; unbatch reads the range of its piece back from the video card.

   No matrix texture. A batch reads each piece's matrix from a texture in its vertex shader; the facades and the
   landmark details already use all 16 texture units of a shader, and every piece here has the identity matrix anyway.
   The batching chunks therefore give the identity: no texture is read, none is uploaded. Every BatchedMesh of this
   page is one of these (they are all made here, and only of identity pieces).

   The heights of the ground: the pieces take them into their vertices as they
   go into a batch, and the programs of the batches do not lift (src/world/bake.js). */
{
  const pars = THREE.ShaderChunk.batching_pars_vertex, k = pars.indexOf('#ifdef USE_BATCHING_COLOR');
  if (k < 0 || !THREE.ShaderChunk.batching_vertex.includes('getBatchingMatrix')) console.warn('three.js: the batching chunks changed; src/render/batch.js keeps them as they are');
  else { THREE.ShaderChunk.batching_pars_vertex = pars.slice(k); THREE.ShaderChunk.batching_vertex = '#ifdef USE_BATCHING\n\tconst mat4 batchingMatrix = mat4( 1.0 );\n#endif\n'; }
}

const STAT = { batches: 0, pieces: 0, geometries: 0, left: 0, given: 0, turned: 0, ms: 0, wall: 0, bake: 0, send: 0 };   // turned: how often a piece was shown or hidden; ms: the work of batchStatic, wall: with its pauses; bake: of it, the heights of the ground; send: of it, the arrays on their way to the video card
const BATCHES = [];   // { bm, px: the stand-ins, vis: the visibility each instance has now (null: given back) }
const PROXY = new WeakMap();   // stand-in → [its batch, its instance, where its geometry lies in the batch]
const IDENT = new THREE.Matrix4(), EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); EMPTY.setIndex([]);
const O3 = THREE.Object3D.prototype;
const TERRAIN_MARGIN = 70;   // how much the lift of the terrain may differ over the city, metres
const layered = m => m.transparent || !m.depthWrite || !m.depthTest;
// In three's opaque list material.id precedes depth. Pavement and markings can therefore share renderOrder
// with a different material: replacing all the non-overlapping tiles of one split mesh by a batch cannot
// change which layer is painted first. Transparent and transmissive draws sort by depth instead.
function separateLayer(list) {
  const { material, parent } = list[0];
  if (material.transparent || material.transmission || !parent.isMesh || parent.layers.mask || parent.children.length !== list.length) return false;
  return list.every(o => o.parent === parent);
}
// the attributes a piece brings: a batch takes those of its first piece, the others must have the same
const sig = g => Object.keys(g.attributes).sort().map(n => { const a = g.attributes[n]; return n + ':' + a.itemSize + (a.normalized ? 'n' : '') + a.array.constructor.name; }).join(',');

function fits(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || PROXY.has(o)) return false;
  const m = o.material, g = o.geometry;
  if (!m || Array.isArray(m) || m.isShaderMaterial || m.wireframe || !g || !g.index || !g.index.count || !g.attributes.position) return false;
  if (g.groups.length || g.morphAttributes.position || g.morphAttributes.normal || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  for (const n in g.attributes) { const a = g.attributes[n]; if (a.isInterleavedBufferAttribute || a.usage !== THREE.StaticDrawUsage) return false; }
  if (o.onBeforeRender !== O3.onBeforeRender || o.onAfterRender !== O3.onAfterRender || o.onBeforeShadow !== O3.onBeforeShadow || o.onAfterShadow !== O3.onAfterShadow) return false;
  if (o.layers.mask !== 1) return false;
  return o.matrixWorld.equals(IDENT);
}

// what is drawn by one batch: one material and one set of draw settings
const groupKey = o => { const m = o.material; return [m.id, o.renderOrder, o.castShadow, o.receiveShadow, o.customDepthMaterial ? o.customDepthMaterial.id : 0, o.customDistanceMaterial ? o.customDistanceMaterial.id : 0, sig(o.geometry)].join('|'); };
/* Where the heights of the ground go into the vertices, a mesh alone of its material is a batch too: only a batch has them
   (and its runs are culled finer than the parts of src/render/culling.js, if the browser draws many ranges in one call) */
const singles = () => BAKED && renderer.extensions.has('WEBGL_multi_draw');
/* The meshes of the city standing so far that batchStatic could take once it is built → Map(mesh → 1: it will be (a second
   piece of its group stands already, or it is big enough to be cut into tiles), 0: alone so far, drawn as it is, -1: not
   known before the end (a layer painted without depth)). For the shaders asked for early (src/render/programs.js
   askEarly); before: as of batchStatic */
function toBatch(before) {
  scene.updateMatrixWorld();
  const groups = new Map(), out = new Map();
  const walk = o => { if (moving(o)) return; if (o.material && fits(o)) { const k = groupKey(o); let l = groups.get(k); if (!l) groups.set(k, l = []); l.push(o); } for (const c of o.children) walk(c); };
  for (const o of scene.children) if (!before.has(o)) walk(o);
  for (const l of groups.values()) for (const o of l) out.set(o, l.length > 1 || o.geometry.index.count >= 3 * MIN_TRIS ? (layered(o.material) ? -1 : 1) : singles() && !o.material.transparent ? 1 : 0);
  return out;
}

/* What of a batch is drawn, run by run. A tile that just touches the view, or stands behind a row of houses with one
   corner out, would go out with hundreds of thousands of triangles. Consecutive triangles mostly belong to one building
   or one stretch of street, so the box of every RUN of them (fewer where they lie far apart: src/render/runs.mjs) is kept (world metres with the lift of the terrain:
   src/render/culling.js), without rearranging the indices: a run is drawn when its box reaches into the view, and for
   the eye itself only when the houses do not hide it (src/render/occlusion.js). Runs that follow one another go out as
   one range; the pieces come nearest first, their triangles in their old order.

   256 triangles a run (RUN): measured on Iris Xe under Direct3D (2026-12-22), a range costs the browser ≈ 0.4 µs and the video
   card nothing, 256 triangles of the plainest shader 1.1 µs, of the ground three times that. Runs of 1024 with boxes
   70 m up and down (the margin of the spheres in src/main.js) left twice as much standing behind the houses.

   three fills the ranges in _updateDrawParameters, just before it draws the batch; here that is ours, over flat arrays:
   a frame looks at tens of thousands of runs, twice more when the sun's shadows are drawn. For the eye they are filled
   as early as three asks whether the batch is in view at all (intersectsFrustum), into arrays of the batch's own (the
   shadow maps are drawn in between): a batch with nothing in view costs no call and no change of the program. */
/* Under OpenGL ES a call with many ranges is as many calls for the driver of a phone. So on the light page a gap of so many
   indices between two ranges goes out with them: what lies in it is out of the view or behind a house, and shows nowhere.
   (Not what is left out for being too thin, below.) */
const BRIDGE = LITE ? 2 * RUN : 0;
/* What is thinner than THIN of a pixel is not drawn for the eye. A stone of a kerb is 15 cm across: 700 m away it is a
   seventh of a pixel, and a flight over the city (2026-12-25: 12.8 million triangles, 36 frames a second
   on the page of the owner) drew every kerb and every rail of it, each triangle shading four pixels to change none.
   userData.fine of a material: how thick its things are, metres. The size of a pixel is that of the picture drawn, so a
   finer screen sees them farther. */
const THIN = 0.15;
const farthest = m => (m.userData.fine ? m.userData.fine * camera.projectionMatrix.elements[5] * VIEW.h / 2 / THIN : 0);
// the square of the distance from the eye to the box at o of B
function away(B, o) {
  const x = EYE.x < B[o] ? B[o] - EYE.x : EYE.x > B[o + 3] ? EYE.x - B[o + 3] : 0, y = EYE.y < B[o + 1] ? B[o + 1] - EYE.y : EYE.y > B[o + 4] ? EYE.y - B[o + 4] : 0, z = EYE.z < B[o + 2] ? B[o + 2] - EYE.z : EYE.z > B[o + 5] ? EYE.z - B[o + 5] : 0;
  return x * x + y * y + z * z;
}
const EYE = new THREE.Vector3();
let starts = new Int32Array(0), counts = new Int32Array(0);   // the ranges of a batch for any other camera, drawn at once
const PIECES = 8192, KEYS = new Float64Array(PIECES), CUT = new Uint8Array(PIECES);   // the pieces in view: their depth and number in one number, to sort; the planes that cut each
/* The two layers of the ground that cover most of it (userData.whole, src/render/materials.js groundMaterial) are drawn
   once more for their places alone (CORE, src/render/order.js). Far away the ground is a few rows of the screen and the
   most of the triangles, so that goes for what is near only: down to a fortieth of a radian under the horizon. near: the
   ranges of those runs. */
const FLAT = 40;
const nearest = () => (Math.max(1.7, EYE.y - terrainH(EYE.x, EYE.z)) * FLAT * camera.projectionMatrix.elements[5] / 1.54) ** 2;
function fill(B, hidden, S, C, eye = false, near = null) {
  const { vis, run, own, box, at, cnt, occ, back } = B, n = vis.length, far = eye ? farthest(B.bm.material) ** 2 : 0; let m = 0, k = 0;
  if (far || near) EYE.setFromMatrixPosition(camera.matrixWorld);
  const reach = near ? nearest() : 0; let q = 0, last = -1;   // last: the run of the last near range
  for (let i = 0; i < n; i++) {
    if (!vis[i]) continue;   // hidden, or given back
    const c = sides(own, 6 * i); if (c < 0 || far && away(own, 6 * i) > far) continue;
    CUT[i] = c; KEYS[m++] = Math.floor(((back ? -depthOf() : depthOf()) + 2e5) * 16) * PIECES + i;
  }
  if (m > 1) KEYS.subarray(0, m).sort();
  for (let j = 0; j < m; j++) {
    const i = KEYS[j] % PIECES, c = CUT[i]; let gap = Infinity;   // gap: how much was left out since the last run drawn of this piece
    for (let r = run[i], e = run[i + 1]; r < e; r++) {
      if (far && away(box, 6 * r) > far) { gap = Infinity; continue; }
      if (hidden !== null && hidden[occ + r] === 1 || c !== 0 && !inView(box, 6 * r, c)) { gap += cnt[r]; continue; }
      if (gap <= BRIDGE) C[k - 1] += gap + cnt[r]; else { S[k] = at[r]; C[k++] = cnt[r]; } gap = 0;
      if (near && away(box, 6 * r) < reach) { if (last === r - 1 && r > run[i]) near.counts[q - 1] += cnt[r]; else { near.starts[q] = at[r]; near.counts[q++] = cnt[r]; } last = r; }
    }
  }
  if (near) near.count = q;
  return k;
}
// the batch bm asks for its ranges itself
function byRuns(B) {
  const bm = B.bm, S = new Int32Array(B.at.length), C = new Int32Array(B.at.length); let n = 0, up = false, drawn = false;
  const near = POST && bm.material.userData.whole ? bm.userData.near = { starts: new Int32Array(S.length), counts: new Int32Array(S.length), count: 0 } : null;
  if (starts.length < S.length) { starts = new Int32Array(S.length); counts = new Int32Array(S.length); }
  const use = (s, c, k) => { bm._multiDrawStarts = s; bm._multiDrawCounts = c; bm._multiDrawCount = k; };
  bm.frustumCulled = true;
  bm.intersectsFrustum = f => {
    if (!OCC.main && !OCC.shadow) return true;   // the mirror, the city cubes: filled when it is drawn
    planes(f);
    if (OCC.main) look(); else use(starts, counts, fill(B, null, starts, counts));
    if (OCC.main && !drawn) { drawn = true; if (!n && S.length) { S[0] = B.at[0]; C[0] = 3; n = 1; } }   // the driver takes the buffers at the first triangle drawn from them: one goes out for the eye at the load, in view or not, or a district would send its own when the player is carried there
    if (!up) { up = true; return true; }   // its first time it goes to the video card, in view or not: not in the middle of a game
    return (OCC.main ? n : bm._multiDrawCount) > 0;
  };
  const m = bm.material, look = () => { n = fill(B, OCC.on && B.occ >= 0 ? OCC.hidden : null, S, C, true, near); return n > 0; };
  bm.still = { ways: null, seen: look, fits: () => up && !bm.matrixAutoUpdate && bm.material === m && m.visible && !m.transparent && !(m.transmission > 0) };   // src/render/kept.js
  bm._updateDrawParameters = cam => {
    if (OCC.main && cam === camera) { use(S, C, n); return; }
    if (!OCC.shadow) { planes(frustumOf(cam)); use(starts, counts, fill(B, OCC.under && OCC.on && B.occ >= 0 ? OCC.hidden : null, starts, counts)); }
  };
}

// the box round all the boxes of B, into R at o
function around(B, R, o) {
  R[o] = R[o + 1] = R[o + 2] = Infinity; R[o + 3] = R[o + 4] = R[o + 5] = -Infinity;
  for (let k = 0; k < B.length; k += 6) for (let c = 0; c < 3; c++) { if (B[k + c] < R[o + c]) R[o + c] = B[k + c]; if (B[k + 3 + c] > R[o + 3 + c]) R[o + 3 + c] = B[k + 3 + c]; }
  return R;
}
/* A geometry put into a batch that is being filled. BatchedMesh writes its indices one by one through their attributes
   (setX, getX), 0.4 s of the loading for the city; here they go from array to array. The rest is what its own
   setGeometryAt does (three 0.187) for a piece that takes exactly the room kept for it. */
function putGeometry(id, g) {
  const info = this._geometryInfo[id], v0 = info.vertexStart, i0 = info.indexStart, to = this.geometry, I = g.index.array, J = to.index.array, n = I.length;
  for (const k in to.attributes) {
    const a = g.attributes[k], b = to.attributes[k];
    if (a.array.constructor !== b.array.constructor) throw new Error('batch: the attribute ' + k + ' is of another type');
    b.array.set(a.array, v0 * b.itemSize); b.needsUpdate = true;
  }
  for (let i = 0; i < n; i++) J[i0 + i] = v0 + I[i];
  to.index.needsUpdate = true;
  info.vertexCount = info.reservedVertexCount; info.indexCount = info.count = n; info.start = i0;
  info.boundingBox = g.boundingBox && g.boundingBox.clone(); info.boundingSphere = g.boundingSphere && g.boundingSphere.clone();
  this._visibilityChanged = true; return id;
}
// a tile cut by a helper (src/render/chunks.js), with what its material asks of the ground beside the heights
function tileOf(g, { L, N }) {
  if (L) g.setAttribute('aLift', new THREE.BufferAttribute(L, 1)); if (N) g.setAttribute('aSlope', new THREE.BufferAttribute(N, 2, true));
  return g;
}
// such tiles that no batch took: their own programs lift them
function onTheirOwn() { for (const [g, r] of READY) if (r.baked) { unbakeTerrain(g.attributes.position.array); g.boundingBox = null; } READY.clear(); }
const box3 = (b, o) => new THREE.Box3(new THREE.Vector3(b[o], b[o + 1], b[o + 2]), new THREE.Vector3(b[o + 3], b[o + 4], b[o + 5]));
// before: the objects that were in the scene before the city was built (src/main.js). localStorage 'dpils-nobatch'
// set to 1 leaves every piece on its own (to compare)
async function batchStatic(before) {
  try { if (localStorage.getItem('dpils-nobatch') === '1') { onTheirOwn(); return 0; } } catch (e) {}
  const t0 = performance.now(); let seg = t0, work = 0;
  scene.updateMatrixWorld(true);
  // what stands still, by material and draw settings; and the renderOrders of what is painted without depth
  const groups = new Map(), orders = new Map(), keep = new Set();
  const noteLayer = (o, m, key) => {
    if (!layered(m)) return;
    let order = orders.get(o.renderOrder);
    if (!order) orders.set(o.renderOrder, order = new Map());
    let parts = order.get(m);
    if (!parts) order.set(m, parts = new Set());
    parts.add(key);
  };
  const walk = o => {
    if (moving(o)) return;   // and what hangs on it
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (fits(o)) {
        const m = o.material, k = groupKey(o);
        let G = groups.get(k); if (!G) groups.set(k, G = { k, list: [] }); G.list.push(o);
        noteLayer(o, m, k);
      } else if (o.layers.mask) {   // (a mesh cut into tiles is not drawn itself: src/render/chunks.js)
        if (o.geometry) keep.add(o.geometry);   // drawn as it is: its geometry stays
        for (const m of ms) noteLayer(o, m, o);
      }
    }
    for (const c of o.children) walk(c);
  };
  for (const o of scene.children) if (!before.has(o)) walk(o);
  const taken = [], uses = new Map(), shared = sharedBuffers(scene);   // uses: a geometry → how many batches take it, or meshes that keep it
  for (const G of groups.values()) {
    const m = G.list[0].material, order = orders.get(G.list[0].renderOrder);
    const one = G.list.length < 2, alone = one && !singles() && G.list[0].geometry.index.count < 3 * MIN_TRIS;   // alone, only a big one: for its runs
    const over = !alone && layered(m) && (order.get(m).size > 1 || (order.size > 1 && !(one && singles() ? !m.transparent && !m.transmission : separateLayer(G.list))));   // (one mesh keeps its place in the order: its material keeps its number)
    if (over) STAT.left += G.list.length;
    if (!alone && !over) taken.push(G);
    for (const g of new Set(G.list.map(o => o.geometry))) uses.set(g, (uses.get(g) || 0) + 1);
  }
  for (const G of taken) {
    const m = G.list[0].material, o0 = G.list[0], bakes = BAKED && !m.userData.noTerr, as = BAKED && !layered(m);   // as: by the program of the meshes with the heights in them (./world-space.js)
    // the geometries in the order they are added: each lies after the previous one in the buffers of the batch
    const geos = new Map(); let nv = 0, ni = 0;
    for (const o of G.list) { const g = o.geometry; if (geos.has(g)) continue; geos.set(g, { id: -1, v0: nv, vn: g.attributes.position.count, i0: ni, in: g.index.count, runs: null, box: null }); nv += g.attributes.position.count; ni += g.index.count; }
    const bm = new THREE.BatchedMesh(G.list.length, nv, ni, layered(m) ? m : as ? batchTwin(m, bakes, renderer) : twin(m));   // (the same material under another number; what is painted without depth keeps its number: three sorts by it)
    bm.setGeometryAt = putGeometry;
    bm.name = 'batch ' + (m.name || m.type) + ' ×' + G.list.length;
    bm.renderOrder = o0.renderOrder; bm.castShadow = o0.castShadow; bm.receiveShadow = o0.receiveShadow;
    bm.customDepthMaterial = o0.customDepthMaterial; bm.customDistanceMaterial = o0.customDistanceMaterial;
    if (as) { bm.isBatchedMesh = AS_BATCH; bm.customDepthMaterial = batchDepth(m, o0.customDepthMaterial, renderer); }
    const step = renderer.extensions.has('WEBGL_multi_draw') ? RUN : Infinity, runs = [], bytes = nv > 65535 ? 4 : 2;   // bytes: of an index, as BatchedMesh makes them
    const B = { bm, px: [], vis: [], run: [0], own: new Float32Array(6 * G.list.length), box: null, at: [], cnt: [], occ: -1, back: m.transparent, bakes };
    for (const o of G.list) {
      if (due()) { work += performance.now() - seg; await pause(); seg = performance.now(); }
      const g = o.geometry, at = geos.get(g), n = at.in, i = B.px.length;
      if (at.id < 0) {
        const mine = uses.get(g) === 1 && !keep.has(g), P = g.attributes.position.array, own = mine && !shared.has(P.buffer), t = performance.now(), r = READY.get(g), b = r ? tileOf(g, r) : bakes ? bakeTerrain(g, m, own) : g; STAT.bake += performance.now() - t; READY.delete(g);
        at.runs = r ? r.runs : step === Infinity ? Int32Array.of(0, n) : runStarts(b.attributes.position.array, b.index.array, step); at.box = r ? liftBoxes(r.box, !bakes) : runBoxes(b, at.runs, !bakes); at.id = bm.addGeometry(b); STAT.geometries++;
        if (mine) letGoGeometry(b, shared); if (bakes && !own) letGo(b.attributes.position.array);   // it lies in the batch now
      }
      runs.push(at.box); for (let r = 0; r + 1 < at.runs.length; r++) { B.at.push((at.i0 + at.runs[r]) * bytes); B.cnt.push(at.runs[r + 1] - at.runs[r]); } B.run.push(B.at.length);
      around(at.box, B.own, 6 * i);
      const id = bm.addInstance(at.id); B.px.push(o); B.vis.push(true);
      if (id !== i || i >= PIECES || bm.geometry.index.array.BYTES_PER_ELEMENT !== bytes) throw new Error('batch: unexpected instance id or index');
      PROXY.set(o, [B, id, at]); o.layers.disableAll();
    }
    B.run = Int32Array.from(B.run); B.at = Int32Array.from(B.at); B.cnt = Int32Array.from(B.cnt); B.box = new Float32Array(6 * B.at.length); { let k = 0; for (const b of runs) { B.box.set(b, k); k += b.length; } }
    if (m.depthTest) B.occ = addBoxes(B.box);
    byRuns(B);
    for (const n in bm.geometry.attributes) bm.geometry.attributes[n].clearUpdateRanges();   // uploaded whole on the first draw
    if (bm.geometry.index) bm.geometry.index.clearUpdateRanges();
    for (const g of geos.keys()) if (!keep.has(g)) g.dispose();
    for (const o of G.list) o.geometry = EMPTY;
    bm.boundingBox = box3(around(B.own, new Float32Array(6), 0), 0); bm.boundingSphere = bm.boundingBox.getBoundingSphere(new THREE.Sphere());
    releaseOnUpload(bm.geometry, true); { const t = performance.now(); sendGeometry(bm.geometry); STAT.send += performance.now() - t; }   // at once: till the first frame the page held all of them, 430 MB
    scene.add(bm); BATCHES.push(B);
    STAT.batches++; STAT.pieces += G.list.length;
  }
  onTheirOwn(); sync();
  STAT.ms = Math.round(work + performance.now() - seg); STAT.wall = Math.round(performance.now() - t0);
  return STAT.batches;
}

// the batches take the visibility of their stand-ins and of the stand-ins' parents (one out of the scene is hidden)
function sync() {
  let last = null, up = false;   // the parent asked last and whether it is shown: the tiles of one mesh follow one another
  for (const B of BATCHES) {
    const px = B.px, vis = B.vis;
    for (let i = 0; i < px.length; i++) {
      if (vis[i] === null) continue;
      const o = px[i], p = o.parent; if (p !== last) { let q = last = p; while (q && q !== scene && q.visible) q = q.parent; up = q === scene; }
      const v = up && o.visible;
      if (vis[i] !== v) { vis[i] = v; B.bm.setVisibleAt(i, v); STAT.turned++; }
    }
  }
}
let fresh = false;   // asked for already before this picture (renderCity, src/render/post.js)
function syncBatches() { sync(); fresh = true; }
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (fresh) fresh = false; else sync(); return prev.apply(this, a); }; }

// a stand-in drawn on its own again (and the stand-ins under it, which move with it): its geometry copied back out
// of the batch, its instance hidden for good
function unbatch(root) { root.traverse(giveBack); }
function giveBack(o) {
  const r = PROXY.get(o); if (!r) return; PROXY.delete(o);
  const [B, i, at] = r, src = B.bm.geometry, g = new THREE.BufferGeometry();
  for (const n in src.attributes) { const a = src.attributes[n]; g.setAttribute(n, new THREE.BufferAttribute(itemsOf(a, at.v0, at.vn), a.itemSize, a.normalized)); }
  if (B.bakes) unbakeTerrain(g.attributes.position.array);   // its own program lifts it
  const ix = itemsOf(src.index, at.i0, at.in); for (let k = 0; k < ix.length; k++) ix[k] -= at.v0;
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = box3(B.own, 6 * i).getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += TERRAIN_MARGIN;   // it may go where the ground is higher
  o.geometry = g; o.layers.set(0); B.vis[i] = null; B.bm.setVisibleAt(i, false); STAT.given++; STAT.turned++;
}
const isStandIn = o => PROXY.has(o);

export { STAT as BATCH, TERRAIN_MARGIN, batchStatic, isStandIn, layered, syncBatches, toBatch, unbatch };
