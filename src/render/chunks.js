import * as THREE from 'three';
import { TERR, terrainH } from '../world/terrain.js';
import { due, pause } from '../core/pause.js';
import { LITE } from './device.js';
import { nearOnly } from './near.js';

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

const grown = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
// the vertices `used` of an attribute one after another: a function for each kind of array (one for all of them ran four
// times slower: the engine compiles it for no kind in particular)
const bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.length);
function takeFloats(a, r, s, used, n) {
  if (s === 3) for (let w = 0, o = 0; w < n; w++) { const v = 3 * used[w]; a[o++] = r[v]; a[o++] = r[v + 1]; a[o++] = r[v + 2]; }
  else for (let w = 0, o = 0; w < n; w++) { const v = s * used[w]; for (let c = 0; c < s; c++) a[o++] = r[v + c]; }
}
function takeBytes(a, r, s, used, n) {
  if (s === 3) for (let w = 0, o = 0; w < n; w++) { const v = 3 * used[w]; a[o++] = r[v]; a[o++] = r[v + 1]; a[o++] = r[v + 2]; }
  else for (let w = 0, o = 0; w < n; w++) { const v = s * used[w]; for (let c = 0; c < s; c++) a[o++] = r[v + c]; }
}
function takeAny(a, r, s, used, n) { for (let w = 0; w < n; w++) for (let c = 0; c < s; c++) a[w * s + c] = r[used[w] * s + c]; }

async function splitGeometry(g, size, lift) {
  const names = Object.keys(g.attributes), R = names.map(n => g.attributes[n].array), S = names.map(n => g.attributes[n].itemSize), NA = names.length, PQ = names.indexOf('position'), idx = g.index.array;
  const INT = R.map(r => !(r instanceof Float32Array || r instanceof Float64Array)), pos = R[PQ], nt = idx.length / 3, nvs = pos.length / 3;
  /* the list of what lies in the tiles, in the old order of the triangles: LT the tile, LE a whole triangle by its number t,
     a clipped piece of one as -(1 + its number in pieces) */
  let LT = new Int32Array(nt + 1024), LE = new Int32Array(nt + 1024), nl = 0; const pieces = [];
  const tileOf = new Map(), room = [];   // a tile by its place → its number; how many entries it has
  let lastK = -1, lastT = 0;
  const put = (k, e) => {
    if (k !== lastK) { lastK = k; lastT = tileOf.get(k); if (lastT === undefined) { tileOf.set(k, lastT = room.length); room.push(0); } }
    if (nl === LT.length) { LT = grown(LT, nl + 1); LE = grown(LE, nl + 1); }
    LT[nl] = lastT; LE[nl++] = e; room[lastT]++;
  };
  const place = (i, j) => (i + 1000) * 4096 + j + 1000;
  // a vertex of a piece: its raw attribute values, one array per attribute (normalized integers stay in their own scale)
  // and, last, the terrain lift at the vertex: interpolated like the rest, it is the lift of the old surface at a new vertex
  const vert = v => { const o = new Array(NA + 1); for (let q = 0; q < NA; q++) { const s = S[q], r = R[q], a = new Array(s); for (let c = 0; c < s; c++) a[c] = r[v * s + c]; o[q] = a; } o[NA] = [lift ? lift(pos[3 * v], pos[3 * v + 2]) : 0]; return o; };
  const lerp = (p, q, f) => { const o = new Array(NA + 1); for (let k = 0; k <= NA; k++) { const a = p[k], b = q[k], m = new Array(a.length); for (let c = 0; c < a.length; c++) m[c] = a[c] + (b[c] - a[c]) * f; o[k] = m; } return o; };
  // Sutherland–Hodgman: keep the part of the polygon where coordinate ax (0 x, 2 z) is ≥ lo (s = 1) or ≤ lo (s = −1)
  const clip = (poly, ax, lo, s) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[PQ][ax] - lo) * s, db = (b[PQ][ax] - lo) * s;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) out.push(lerp(a, b, da / (da - db)));
    }
    return out;
  };
  const VK = new Int32Array(nvs); for (let v = 0; v < nvs; v++) VK[v] = place(Math.floor(pos[3 * v] / size), Math.floor(pos[3 * v + 2] / size));   // the place of each vertex
  for (let t = 0; t < nt; t++) {
    if ((t & 4095) === 0 && due()) await pause();
    const v0 = idx[3 * t], v1 = idx[3 * t + 1], v2 = idx[3 * t + 2], k = VK[v0];
    if (k === VK[v1] && k === VK[v2]) { put(k, t); continue; }   // most of them: whole in one tile
    const x0 = pos[3 * v0], x1 = pos[3 * v1], x2 = pos[3 * v2], z0 = pos[3 * v0 + 2], z1 = pos[3 * v1 + 2], z2 = pos[3 * v2 + 2];
    const i0 = Math.floor(Math.min(x0, x1, x2) / size), i1 = Math.floor(Math.max(x0, x1, x2) / size), j0 = Math.floor(Math.min(z0, z1, z2) / size), j1 = Math.floor(Math.max(z0, z1, z2) / size);
    const tri = [vert(v0), vert(v1), vert(v2)];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      let poly = clip(tri, 0, i * size, 1); if (poly.length < 3) continue;
      poly = clip(poly, 0, (i + 1) * size, -1); if (poly.length < 3) continue;
      poly = clip(poly, 2, j * size, 1); if (poly.length < 3) continue;
      poly = clip(poly, 2, (j + 1) * size, -1); if (poly.length < 3) continue;
      pieces.push(poly); put(place(i, j), -pieces.length);
    }
  }
  // the entries of each tile together, in their order
  const from = new Int32Array(room.length + 1); for (let k = 0; k < room.length; k++) from[k + 1] = from[k] + room[k];
  const E = new Int32Array(nl), at = from.slice(); for (let q = 0; q < nl; q++) E[at[LT[q]]++] = LE[q];
  LT = LE = null;
  const remap = new Int32Array(nvs).fill(-1), used = new Uint32Array(nvs), out = []; let ix = new Int32Array(12288);   // ix: a corner of a piece as −1 − its number among those of the pieces
  for (let k = 0; k < room.length; k++) {
    if (due()) await pause();
    let nu = 0, np = 0, ni = 0;
    for (let q = from[k]; q < from[k + 1]; q++) {
      const e = E[q];
      if (e >= 0) {
        if (ni + 3 > ix.length) ix = grown(ix, ni + 3);
        for (let c = 3 * e; c < 3 * e + 3; c++) { const v = idx[c]; let r = remap[v]; if (r < 0) { r = remap[v] = nu; used[nu++] = v; } ix[ni++] = r; }
      } else {
        const n = pieces[-e - 1].length; if (ni + 3 * n > ix.length) ix = grown(ix, ni + 3 * n);
        for (let m = 1; m < n - 1; m++) { ix[ni++] = -1 - np; ix[ni++] = -1 - np - m; ix[ni++] = -1 - np - m - 1; } np += n;
      }
    }
    const nv = nu + np, A = R.map((r, q) => new r.constructor(nv * S[q])), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    for (let i = 0; i < ni; i++) { const v = ix[i]; index[i] = v < 0 ? nu - 1 - v : v; }
    for (let q = 0; q < NA; q++) { const r = R[q]; if (r instanceof Float32Array) takeFloats(A[q], r, S[q], used, nu); else if (r.BYTES_PER_ELEMENT === 1) takeBytes(bytes(A[q]), bytes(r), S[q], used, nu); else takeAny(A[q], r, S[q], used, nu); }
    if (np) { let nn = nu;
      for (let q = from[k]; q < from[k + 1]; q++) if (E[q] < 0) for (const V of pieces[-E[q] - 1]) {
        for (let a = 0; a < NA; a++) { const s = S[a], to = A[a], x = V[a]; for (let c = 0; c < s; c++) to[nn * s + c] = INT[a] ? Math.round(x[c]) : x[c]; }
        if (lift) { const x = V[PQ]; A[PQ][nn * 3 + 1] = x[1] + V[NA][0] - lift(x[0], x[2]); }
        nn++;
      } }
    for (let i = 0; i < nu; i++) remap[used[i]] = -1;
    const ng = new THREE.BufferGeometry();
    names.forEach((n, q) => { const a = g.attributes[n]; ng.setAttribute(n, new THREE.BufferAttribute(A[q], S[q], a.normalized)); });
    ng.setIndex(new THREE.BufferAttribute(index, 1)); ng.userData = g.userData;
    out.push(ng);
  }
  return out;
}
// cuts every big mesh of the scene that spans more than two tiles; returns how many meshes were cut
async function splitBigMeshes(scene) {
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
  for (const o of todo) {
    // does the material lift its vertices by the terrain (all built-in ones do, through project_vertex)?
    const m = o.material, lifts = TERR.on && !m.userData.noTerr && (!m.isShaderMaterial || /terrainH|project_vertex/.test(m.vertexShader));
    for (const g of await splitGeometry(o.geometry, chunkOf(o, alone), lifts ? terrainH : null)) {
      const c = new THREE.Mesh(g, o.material);
      c.renderOrder = o.renderOrder; c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.customDepthMaterial = o.customDepthMaterial; c.customDistanceMaterial = o.customDistanceMaterial;
      c.onBeforeRender = o.onBeforeRender; c.onAfterRender = o.onAfterRender; c.userData = o.userData; c.frustumCulled = true;
      o.add(c);
    }
    o.geometry.dispose(); o.geometry = EMPTY; o.layers.disableAll();
  }
  // drawn only near on a touch screen: the tiles just cut and the meshes too small to be cut
  scene.traverse(o => { const m = o.material, k = m && !Array.isArray(m) && m.userData.nearOnly; if (k && o.isMesh && o.geometry.index && o.geometry.index.count) nearOnly(o, k); });
  return todo.length;
}

export { MIN_TRIS, splitBigMeshes };
