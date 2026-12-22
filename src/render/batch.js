import * as THREE from 'three';
import { renderer, scene } from './renderer.js';
import { sky } from '../world/terrain.js';
import { boundSphere, indexBox } from '../core/bounds.js';
import { due, pause } from '../core/pause.js';
import { MIN_TRIS } from './chunks.js';
import { itemsOf, releaseOnUpload } from './release.js';

/* ---------- the still city in few draw calls ----------
   After the city is built (and its big meshes cut into tiles, src/render/chunks.js) it is a few thousand meshes that
   never move, most of them pieces of one material: the facades, roofs and plain parts of 800 m tiles of houses (and
   their detail, shown near), the ground layers and the street surfaces in tiles of 1.5 km. Each piece in view was a
   draw call of its own — three.js binds its program, its uniforms and its buffers again for every one — and they were
   most of the ~500–650 calls of a frame at eye level, where the frame waits for the processor, not the video card.

   batchStatic puts the pieces of one material (and one set of draw settings) into one THREE.BatchedMesh: one buffer of
   all their vertices, drawn by one multiDrawElements call (WEBGL_multi_draw) that lists the ranges of the pieces in
   view. Every piece is still culled on its own, by the same sphere as before (with the terrain margin of src/main.js),
   for each camera — the screen, the cascades of the sun, the lamp maps, the city cubes. Where the browser lacks
   WEBGL_multi_draw, three draws the ranges one by one, as before.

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
   page is one of these (they are all made here, and only of identity pieces). */
{
  const pars = THREE.ShaderChunk.batching_pars_vertex, k = pars.indexOf('#ifdef USE_BATCHING_COLOR');
  if (k < 0 || !THREE.ShaderChunk.batching_vertex.includes('getBatchingMatrix')) console.warn('three.js: the batching chunks changed; src/render/batch.js keeps them as they are');
  else { THREE.ShaderChunk.batching_pars_vertex = pars.slice(k); THREE.ShaderChunk.batching_vertex = '#ifdef USE_BATCHING\n\tconst mat4 batchingMatrix = mat4( 1.0 );\n#endif\n'; }
}

const STAT = { batches: 0, pieces: 0, geometries: 0, left: 0, given: 0, ms: 0, wall: 0 };   // ms: the work of batchStatic, wall: with its pauses
const BATCHES = [];   // { bm, px: the stand-ins, vis: the visibility each instance has now (null: given back) }
const PROXY = new WeakMap();   // stand-in → [its batch, its instance, where its geometry lies in the batch]
const IDENT = new THREE.Matrix4(), BOX = new THREE.Box3(), SPH = new THREE.Sphere(), EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); EMPTY.setIndex([]);
const O3 = THREE.Object3D.prototype;
const moving = o => o === sky || o.isLight || o.isCamera || o.userData.moves || o.userData.moverR !== undefined;   // as src/render/static-world.js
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
const groupKey = o => { const m = o.material; return [m.id, o.renderOrder, o.castShadow, o.receiveShadow, o.frustumCulled, o.customDepthMaterial ? o.customDepthMaterial.id : 0, o.customDistanceMaterial ? o.customDistanceMaterial.id : 0, sig(o.geometry)].join('|'); };
/* The meshes of the city standing so far that batchStatic could take once it is built → Map(mesh → 1: it will be (a second
   piece of its group stands already, or it is big enough to be cut into tiles), 0: alone so far, drawn as it is, -1: not
   known before the end (a layer painted without depth)). For the shaders asked for early (src/render/programs.js
   askEarly); before: as of batchStatic */
function toBatch(before) {
  scene.updateMatrixWorld();
  const groups = new Map(), out = new Map();
  const walk = o => { if (moving(o)) return; if (o.material && fits(o)) { const k = groupKey(o); let l = groups.get(k); if (!l) groups.set(k, l = []); l.push(o); } for (const c of o.children) walk(c); };
  for (const o of scene.children) if (!before.has(o)) walk(o);
  for (const l of groups.values()) for (const o of l) out.set(o, l.length < 2 && o.geometry.index.count < 3 * MIN_TRIS ? 0 : layered(o.material) ? -1 : 1);
  return out;
}

/* A tile that just touches the view can still submit hundreds of thousands of triangles. Consecutive triangles
   often belong to one building or stretch of street. Keep a box per run of 1024 triangles, without rearranging
   indices or duplicating vertices. The shader lifts the vertices (same margin as the spheres in main.js).
   Only large opaque batches with multi-draw: on the single-draw fallback each extra range costs a draw call. */
const TERRAIN_MARGIN = 70, RUN = 3 * 1024;
const pad = new THREE.Vector3(1, TERRAIN_MARGIN, 1);
function runBoxes(g) {
  const ix = g.index.array, boxes = [];
  for (let start = 0; start < ix.length; start += RUN) {
    boxes.push(indexBox(g, start, Math.min(start + RUN, ix.length)).expandByVector(pad));
  }
  return boxes;
}

// BatchedMesh (three r187) gives customSort the sphere-visible ranges before converting starts to byte offsets.
// Keep its opaque sort and each tile's original triangle order. Adjacent surviving runs go out as one range.
// Scratch records are consumed immediately by three, including on each shadow pass.
const proj = new THREE.Matrix4(), frustum = new THREE.Frustum(), ranges = [];
const frontToBack = (a, b) => a.z - b.z;
function cullRuns(boxes) {
  return function (list, camera) {
    list.sort(frontToBack);
    if (!list.length || camera.isArrayCamera || !this.perObjectFrustumCulled) return;
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
    frustum.setFromProjectionMatrix(proj, camera.coordinateSystem, camera.reversedDepth);
    let n = 0;
    for (const tile of list) {
      const runs = boxes[tile.index];
      let prev = null;
      for (let k = 0; k < runs.length; k++) {
        if (!frustum.intersectsBox(runs[k])) { prev = null; continue; }
        const count = Math.min(RUN, tile.count - k * RUN);
        if (prev) { prev.count += count; continue; }
        prev = ranges[n++] ||= {};
        prev.index = tile.index; prev.start = tile.start + k * RUN; prev.count = count;
      }
    }
    list.length = n;
    for (let i = 0; i < n; i++) list[i] = ranges[i];
  };
}

/* The material of a batch: the same material under another number. Some materials of the city draw both batches and
   meshes of their own (the yards and the details built near the eye). three keeps one program per material: at every
   change from a batch to a mesh and back it worked the program out anew, a score of times a frame. The twin reads
   everything from its material (its prototype), so a change of colour or light reaches both, and three keeps the
   program of each. The version is counted on the material itself, whichever of the two is asked for a new program. */
const twin = m => Object.create(m, { id: { value: new THREE.Material().id }, version: { get: () => m.version, set: v => { m.version = v; } } });

// before: the objects that were in the scene before the city was built (src/main.js). localStorage 'dpils-nobatch'
// set to 1 leaves every piece on its own (to compare)
async function batchStatic(before) {
  try { if (localStorage.getItem('dpils-nobatch') === '1') return 0; } catch (e) {}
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
  for (const G of groups.values()) {
    if (G.list.length < 2) continue;
    const m = G.list[0].material, o0 = G.list[0];
    if (layered(m)) {
      const order = orders.get(o0.renderOrder);
      if (order.get(m).size > 1 || (order.size > 1 && !separateLayer(G.list))) { STAT.left += G.list.length; continue; }
    }
    // the geometries in the order they are added: each lies after the previous one in the buffers of the batch
    const geos = new Map(); let nv = 0, ni = 0;
    for (const o of G.list) { const g = o.geometry; if (geos.has(g)) continue; if (!g.boundingSphere) boundSphere(g); geos.set(g, { id: -1, v0: nv, vn: g.attributes.position.count, i0: ni, in: g.index.count, sphere: g.boundingSphere.clone() }); nv += g.attributes.position.count; ni += g.index.count; }
    const boxes = ni >= 90000 && o0.frustumCulled && !m.transparent && renderer.extensions.has('WEBGL_multi_draw') ? [] : null;
    // Reserve room in the multi-draw buffers for every run of every instance, even for shared geometries.
    const capacity = boxes ? G.list.reduce((n, o) => n + Math.ceil(o.geometry.index.count / RUN), 0) : G.list.length;
    const bm = new THREE.BatchedMesh(capacity, nv, ni, layered(m) ? m : twin(m));   // (what is painted without depth keeps its number: three sorts by it)
    if (boxes) bm.setCustomSort(cullRuns(boxes));
    bm.name = 'batch ' + (m.name || m.type) + ' ×' + G.list.length;
    bm.renderOrder = o0.renderOrder; bm.castShadow = o0.castShadow; bm.receiveShadow = o0.receiveShadow;
    bm.frustumCulled = bm.perObjectFrustumCulled = o0.frustumCulled;
    bm.customDepthMaterial = o0.customDepthMaterial; bm.customDistanceMaterial = o0.customDistanceMaterial;
    const B = { bm, px: [], vis: [] };
    for (const o of G.list) {
      if (due()) { work += performance.now() - seg; await pause(); seg = performance.now(); }
      const g = o.geometry, at = geos.get(g);
      if (boxes) boxes.push(at.boxes ||= runBoxes(g));
      if (at.id < 0) { if (!g.boundingBox) g.boundingBox = indexBox(g, 0, g.index.count); at.id = bm.addGeometry(g); STAT.geometries++; }   // the piece's sphere, the terrain margin included, is the batch's for it
      const id = bm.addInstance(at.id); B.px.push(o); B.vis.push(true);
      if (id !== B.px.length - 1) throw new Error('batch: unexpected instance id');
      PROXY.set(o, [B, id, at]); o.layers.disableAll();
    }
    for (const n in bm.geometry.attributes) bm.geometry.attributes[n].clearUpdateRanges();   // uploaded whole on the first draw
    if (bm.geometry.index) bm.geometry.index.clearUpdateRanges();
    for (const g of geos.keys()) if (!keep.has(g)) g.dispose();
    for (const o of G.list) o.geometry = EMPTY;
    bm.computeBoundingSphere(); bm.computeBoundingBox();
    // the bounds of each piece, which three works out from the arrays when first asked: before they are let go
    for (const at of geos.values()) { bm.getBoundingBoxAt(at.id, BOX); bm.getBoundingSphereAt(at.id, SPH); }
    releaseOnUpload(bm.geometry);
    scene.add(bm); BATCHES.push(B);
    STAT.batches++; STAT.pieces += G.list.length;
  }
  sync();
  STAT.ms = Math.round(work + performance.now() - seg); STAT.wall = Math.round(performance.now() - t0);
  return STAT.batches;
}

// the batches take the visibility of their stand-ins and of the stand-ins' parents (one out of the scene is hidden)
function sync() {
  for (const B of BATCHES) {
    const px = B.px, vis = B.vis;
    for (let i = 0; i < px.length; i++) {
      if (vis[i] === null) continue;
      let o = px[i]; while (o && o !== scene && o.visible) o = o.parent;
      const v = o === scene;
      if (vis[i] !== v) { vis[i] = v; B.bm.setVisibleAt(i, v); }
    }
  }
}
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { sync(); return prev.apply(this, a); }; }

// a stand-in drawn on its own again (and the stand-ins under it, which move with it): its geometry copied back out
// of the batch, its instance hidden for good
function unbatch(root) { root.traverse(giveBack); }
function giveBack(o) {
  const r = PROXY.get(o); if (!r) return; PROXY.delete(o);
  const [B, i, at] = r, src = B.bm.geometry, g = new THREE.BufferGeometry();
  for (const n in src.attributes) { const a = src.attributes[n]; g.setAttribute(n, new THREE.BufferAttribute(itemsOf(a, at.v0, at.vn), a.itemSize, a.normalized)); }
  const ix = itemsOf(src.index, at.i0, at.in); for (let k = 0; k < ix.length; k++) ix[k] -= at.v0;
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = at.sphere.clone();
  o.geometry = g; o.layers.set(0); B.vis[i] = null; B.bm.setVisibleAt(i, false); STAT.given++;
}
const isStandIn = o => PROXY.has(o);

export { STAT as BATCH, TERRAIN_MARGIN, batchStatic, isStandIn, layered, toBatch, unbatch };
