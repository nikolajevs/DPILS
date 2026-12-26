import * as THREE from 'three';
import { TERR, terrainH } from '../world/terrain.js';
import { ask, helpers } from '../core/helpers.js';
import { letGo, sharedBuffers } from '../core/let-go.mjs';
import { due, pause } from '../core/pause.js';
import { LITE } from './device.js';
import { nearOnly } from './near.js';
import { renderer } from './renderer.js';
import { RUN } from './runs.mjs';
import { cutTiles } from './tiles.mjs';
import { BAKED } from './world-space.js';

/* ---------- big meshes cut into tiles ----------
   The ground layers, the street markings, the depth grid under the ground and the plain geometry of the landmarks
   are each one mesh over the whole city: they could not be culled, so every frame drew all of them, millions of
   triangles behind the camera included, and every redraw of the shadow map drew the casting ones whole. After the
   city is built each such mesh is cut into square tiles (CHUNK metres) that are culled one by one.

   A triangle that crosses the edge of a tile is clipped by it (its attributes interpolated along the edges), so
   every piece of a mesh lies inside its own tile. The ground layers are painted over each other in the order of
   their triangles without writing depth; whatever overlaps in one place therefore stays in one tile, in its old
   order, and the tiles themselves never overlap.

   The shaders lift every vertex by the height of the terrain under it, so a vertex made on the edge of a tile would
   take the lift of its own point where the old triangle had the straight line between the lifts of its corners (a
   crease in a roof or in the deck of a bridge on a slope). Its height is set so that the two agree: the surface drawn
   is the old one.

   The mesh itself stays where it was, holding its tiles as children, and is no longer drawn itself (its layers are
   emptied): code that keeps it to show or hide it still works.

   A touch screen and the built-in Intel graphics (LITE, src/render/device.js) cut them into tiles of 500 m (FINE). A
   tile of 1.5 km in view was drawn whole, mostly behind the eye or to its side: at the spawn of the training (by
   Vienības nams) the plain geometry of the landmarks alone was ≈ 850 thousand triangles of a phone's frame, and on a
   laptop with Iris Xe these tiles held 4.6 million triangles of «низкая» even with the distances of «минимум». The pieces stay batched (src/render/batch.js: more ranges in the same call),
   and most tiles now keep their indices in 16 bits. Layers painted without depth that share their renderOrder
   may still need a separate draw per tile (batch.js checks the material and the split mesh once the tiles exist),
   so they keep the 1.5 km tiles. A layer alone in its place is cut fine, and so is a material drawn
   only near (userData.nearOnly: the street markings), registered for src/render/near.js. A computer with a video card
   of its own keeps the 1.5 km tiles (its shadow cascades see far, and its frame is not bound by the triangles). */
const CHUNK = 1500, FINE = 500, MIN_TRIS = 40000;
const layered = m => m.transparent || !m.depthWrite || !m.depthTest;   // as src/render/batch.js
// the size of the tiles of a mesh; alone: the layered materials of each place in the painting order
const chunkOf = (o, alone) => { const m = o.material; return LITE && (!layered(m) || m.userData.nearOnly || alone.get(o.renderOrder).size === 1) ? FINE : CHUNK; };
// what the cut mesh keeps: a valid geometry with nothing in it (it is not drawn any more)
const IDENT = new THREE.Matrix4(), EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); EMPTY.setIndex([]);

/* Who cuts them. The meshes over the whole city stand when the fortress does, long before the city is built, and the
   helpers beside the page (src/core/helpers.js) have little to do from then on: cutEarly hands them over there, and by the
   end most are cut. splitBigMeshes brings the rest, and the page takes from the same line as the helpers. The sums are the
   same in both (src/render/tiles.mjs). The arrays of a mesh go to the helper and are not copied (it would be 200 MB more at
   once); nothing reads them any more, only the cut. With the tiles comes what src/render/batch.js would work out of each of
   them next (READY): the heights of the ground in the vertices, the runs, their boxes. */
const READY = new Map();   // the geometry of a tile → { baked: the heights are in it, L, N, runs, box }
const LINE = [], CREW = [];   // the meshes that wait, the biggest last; what the helpers promised
let lost = null;   // the error of a helper that did not give back what it had
const own = a => (a.byteLength === a.buffer.byteLength ? a : a.slice());   // a part of a buffer is sent with all of it

// the big meshes of the scene that span more than two tiles, into the line; returns how many
function lineUp(scene) {
  const todo = [], alone = new Map();
  scene.traverse(o => { const m = o.material; if (o.isMesh && m && !Array.isArray(m) && layered(m)) { const s = alone.get(o.renderOrder) || new Set(); s.add(m); alone.set(o.renderOrder, s); } });
  for (const o of scene.children) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || !o.geometry.index || Array.isArray(o.material) || o.geometry.groups.length || o.geometry.morphAttributes.position || o.children.length) continue;
    if (Object.values(o.geometry.attributes).some(a => a.isInterleavedBufferAttribute)) continue;
    o.updateMatrixWorld(); if (!o.matrixWorld.equals(IDENT)) continue;   // the tiles and the terrain lift are taken in the frame of the city
    const g = o.geometry; if (g.index.count / 3 < MIN_TRIS) continue;
    if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox;
    if (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 2 * chunkOf(o, alone)) continue;
    todo.push(o);
  }
  const shared = todo.length ? sharedBuffers(scene) : null, mine = a => (shared.has(a.buffer) ? a.slice() : own(a));
  for (const o of todo) {
    // does the material lift its vertices by the terrain (all built-in ones do, through project_vertex)?
    const m = o.material, g = o.geometry, as = Object.entries(g.attributes), lifts = TERR.on && !m.userData.noTerr && (!m.isShaderMaterial || /terrainH|project_vertex/.test(m.vertexShader));
    LINE.push({ o, g, size: chunkOf(o, alone), lifts, names: as, R: as.map(([, a]) => mine(a.array)), S: as.map(([, a]) => a.itemSize), PQ: as.findIndex(([n]) => n === 'position'), index: mine(g.index.array) });
    o.geometry = EMPTY; o.layers.disableAll();
  }
  LINE.sort((a, b) => a.index.length - b.index.length);
  return todo.length;
}
// the tiles in the place of their mesh
function putTiles({ o, g, names }, tiles, baked) {
  for (const { A, index, L, N, runs, box } of tiles) {
    const t = new THREE.BufferGeometry(); names.forEach(([n, a], q) => t.setAttribute(n, new THREE.BufferAttribute(A[q], a.itemSize, a.normalized)));
    t.setIndex(new THREE.BufferAttribute(index, 1)); t.userData = g.userData; if (runs) READY.set(t, { baked, L, N, runs, box });
    const c = new THREE.Mesh(t, o.material);
    c.renderOrder = o.renderOrder; c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.customDepthMaterial = o.customDepthMaterial; c.customDistanceMaterial = o.customDistanceMaterial;
    c.onBeforeRender = o.onBeforeRender; c.onAfterRender = o.onAfterRender; c.userData = o.userData; c.frustumCulled = true;
    o.add(c);
  }
  g.dispose();
}
async function cutHere(job) {
  const cut = cutTiles(job, job.lifts ? terrainH : null); let q = cut.next();
  while (!q.done) { if (due()) await pause(); q = cut.next(); }
  letGo(...job.R, job.index); putTiles(job, q.value, false);
}
let busy = 0;   // the helpers at work
// one helper: a mesh after another, while there are any
async function cutBeside() {
  busy++;
  while (LINE.length && helpers()) {
    const job = LINE.pop(), { R, S, PQ, index, size, lifts, o: { material: m } } = job, bake = BAKED && lifts && !m.isShaderMaterial ? { lift: !!m.userData.overGround, slope: m.userData.slope || null } : null;
    try { const { out } = await ask({ do: 'tiles', R, S, PQ, index, size, lifts, bake, run: renderer.extensions.has('WEBGL_multi_draw') ? RUN : 0 }, null, [...new Set([...R, index].map(a => a.buffer))]); putTiles(job, out.tiles, !!bake); }
    catch (e) { if (e.lost) lost = e; else { if (e.back) Object.assign(job, e.back); LINE.push(job); } break; }   // the page cuts it
  }
  busy--;
}
function callCrew() { for (let i = 0; i < Math.min(helpers(), LINE.length); i++) CREW.push(cutBeside()); }
// the meshes that nothing will be added to any more, while the page goes on with the build (src/main.js)
function cutEarly(scene) { if (TERR.on && helpers()) { lineUp(scene); callCrew(); } }
const cutting = () => busy > 0;   // are they still at it?
// cuts every big mesh of the scene that spans more than two tiles
async function splitBigMeshes(scene) {
  lineUp(scene); callCrew();
  while (LINE.length || CREW.length) { while (LINE.length) await cutHere(LINE.pop()); await Promise.all(CREW.splice(0)); }
  if (lost) throw lost;
  // drawn only near on a touch screen: the tiles just cut and the meshes too small to be cut
  scene.traverse(o => { const m = o.material, k = m && !Array.isArray(m) && m.userData.nearOnly; if (k && o.isMesh && o.geometry.index && o.geometry.index.count) nearOnly(o, k); });
}

export { MIN_TRIS, READY, cutEarly, cutting, splitBigMeshes };
