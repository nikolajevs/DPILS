import * as THREE from 'three';
import { camera, renderer, scene } from './renderer.js';
import { faceRuns, facesAway } from './facing.mjs';
import { OPEN_R } from './materials.js';
import { OCC, addBoxes, hiddenBox } from './occlusion.js';
import { houseOf, look, opens, shows } from './openings.mjs';
import { runStarts } from './runs.mjs';
import { liftRange } from '../world/lift-range.js';
import { sky } from '../world/terrain.js';

/* ---------- which pieces of the still city a camera draws ----------
   The boxes of small stretches of the city, and the test of one against the view of a camera: for the batches
   (src/render/batch.js: the ranges of their one draw call) and, here, for all else that stands still. A box is in world
   metres, with every lift the shaders may add for the terrain under it (src/world/lift-range.js): so it holds what is
   drawn of the stretch, wherever the eye is, and no more than that. For the picture of the eye itself a box behind the
   houses is left out too (src/render/occlusion.js). */

/* the planes of a frustum, flat: x, y, z, w of each; for each the corner of a box farthest along it and the one nearest
   (as places in x0, y0, z0, x1, y1, z1). Loaded once for a run of tests, and kept while the frustum is the same */
const N = new Float64Array(24), FAR = new Uint8Array(18), NEAR = new Uint8Array(18);
function planes(f) {
  const P = f.planes; if (P[0].constant === N[3] && P[1].constant === N[7] && P[2].constant === N[11] && P[3].constant === N[15] && P[4].constant === N[19] && P[5].constant === N[23] && P[0].normal.x === N[0] && P[2].normal.y === N[9]) return;
  for (let p = 0; p < 6; p++) {
    const q = f.planes[p], n = q.normal, o = 4 * p, c = 3 * p; N[o] = n.x; N[o + 1] = n.y; N[o + 2] = n.z; N[o + 3] = q.constant;
    FAR[c] = n.x > 0 ? 3 : 0; FAR[c + 1] = n.y > 0 ? 4 : 1; FAR[c + 2] = n.z > 0 ? 5 : 2;
    NEAR[c] = 3 - FAR[c]; NEAR[c + 1] = 5 - FAR[c + 1]; NEAR[c + 2] = 7 - FAR[c + 2];
  }
}
const M = new THREE.Matrix4(), FR = new THREE.Frustum();
const frustumOf = cam => FR.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
// whether the box at o of B reaches into the view; only the planes of the mask cut (all: 63)
function inView(B, o, cut) {
  for (let p = 0; cut; p++, cut >>= 1) {
    if (!(cut & 1)) continue; const q = 4 * p, c = 3 * p;
    if (B[o + FAR[c]] * N[q] + B[o + FAR[c + 1]] * N[q + 1] + B[o + FAR[c + 2]] * N[q + 2] + N[q + 3] < 0) return false;
  }
  return true;
}
/* A box against all six planes: −1 when it is out of the view, else the mask of the planes that cut it (0: all of it is
   in); depth is then how far its middle lies past the near plane (twice). */
let depth = 0;
function sides(B, o) {
  let cut = 0;
  for (let p = 0; p < 6; p++) {
    const q = 4 * p, c = 3 * p, x = N[q], y = N[q + 1], z = N[q + 2], w = N[q + 3], a = B[o + FAR[c]] * x + B[o + FAR[c + 1]] * y + B[o + FAR[c + 2]] * z + w; if (a < 0) return -1;
    const b = B[o + NEAR[c]] * x + B[o + NEAR[c + 1]] * y + B[o + NEAR[c + 2]] * z + w; if (b < 0) cut |= 1 << p;
    depth = a + b;   // the near plane is the last
  }
  return cut;
}
const depthOf = () => depth;

/* The boxes of a geometry that stands in world coordinates, one for each run of so many of its indices (or vertices,
   without an index), or for each of the runs of runStarts → Float32Array of x0, y0, z0, x1, y1, z1. lifted: by the
   terrain. PAD: what rounding may add. */
const PAD = 0.02;
function runBoxes(g, run, lifted = true, m = null) {
  const p = g.attributes.position, A = p.array, s = p.isInterleavedBufferAttribute ? 0 : p.itemSize, plain = s === 3 && !p.normalized && !m && A instanceof Float32Array;
  const ix = g.index ? g.index.array : null, n = ix ? ix.length : p.count, at = typeof run === 'number' ? null : run, B = new Float32Array(6 * (at ? at.length - 1 : Math.ceil(n / run))), v = new THREE.Vector3();
  for (let o = 0; o < B.length; o += 6) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let j = at ? at[o / 6] : o / 6 * run, e = at ? at[o / 6 + 1] : Math.min(n, j + run); j < e; j++) {
      let x, y, z; const k = ix ? ix[j] : j;
      if (plain) { x = A[3 * k]; y = A[3 * k + 1]; z = A[3 * k + 2]; } else { v.fromBufferAttribute(p, k); if (m) v.applyMatrix4(m); x = v.x; y = v.y; z = v.z; }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    put(B, o, x0, y0, z0, x1, y1, z1, lifted);
  }
  return B;
}
// the boxes of boxesOf (src/render/runs.mjs), worked out by a helper, as runBoxes gives them
function liftBoxes(B, lifted) { for (let o = 0; o < B.length; o += 6) put(B, o, B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 4], B[o + 5], lifted); return B; }
function put(B, o, x0, y0, z0, x1, y1, z1, lifted) {
  let lo = 0, hi = 0; if (lifted) [lo, hi] = liftRange(x0, z0, x1, z1);
  B[o] = x0 - PAD; B[o + 1] = y0 + lo - PAD; B[o + 2] = z0 - PAD; B[o + 3] = x1 + PAD; B[o + 4] = y1 + hi + PAD; B[o + 5] = z1 + PAD;
}
// of an instanced mesh: a box for each run of its instances
function instanceBoxes(o, run, lifted) {
  const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
  const n = o.count, B = new Float32Array(6 * Math.ceil(n / run)), b = new THREE.Box3(), u = new THREE.Box3(), m = new THREE.Matrix4();
  for (let a = 0, k = 0; a < n; a += run, k += 6) {
    u.makeEmpty(); for (let i = a, e = Math.min(n, a + run); i < e; i++) { o.getMatrixAt(i, m); u.union(b.copy(g.boundingBox).applyMatrix4(m.premultiply(o.matrixWorld))); }
    put(B, k, u.min.x, u.min.y, u.min.z, u.max.x, u.max.y, u.max.z, lifted);
  }
  return B;
}


/* ---------- what stands still outside the batches ----------
   Some 200 calls of a frame draw what no batch took: a layer of pavement alone in its place, the flowers of the parks,
   the lamps by their tiles, the reeds, the wires' brackets. three knew one sphere of each, 70 m larger than the thing
   for the terrain, or nothing at all (frustumCulled off: the layers over the whole city), and most of them went out
   from anywhere, for nothing. Here each keeps the boxes of some PARTS parts of it — runs of its triangles, or of its
   instances — and is drawn when one of them is in view and, for the eye, not hidden by the houses. All or nothing: a
   part more or less of so little is not worth ranges.

   Not what puts its vertices elsewhere in its shader: a ShaderMaterial (but one that only lifts them by the ground says
   so: userData.stays, the water), the trees (userData.sways, src/world/trees.js).
   One that is changed after all — moved, given other instances — goes back to how three culled it. */
const PARTS = 48, STILL = { objects: 0, parts: 0, left: 0 };
// what does not stand still, and what hangs on it: the sky round the eye, the lights, the camera, the movers (src/render/lamp-shadows.js)
const moving = o => o === sky || o.isLight || o.isCamera || o.userData.moves || o.userData.moverR !== undefined;
const list = m => (Array.isArray(m) ? m : [m]);
const lifts = m => !m.userData.noTerr && !m.baked;   // its shader adds the height of the ground (baked: it is in the vertices, src/render/world-space.js)
function cover(o) {
  const g = o.geometry, ms = list(o.material), inst = o.isInstancedMesh, p = g && g.attributes.position;
  if (!p || !p.count || o.isSkinnedMesh || o.isBatchedMesh || g.morphAttributes.position || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  if (ms.some(m => !m || m.isShaderMaterial && !m.userData.stays || m.userData.sways) || inst && (!o.count || o.instanceMatrix.usage !== THREE.StaticDrawUsage) || p.usage !== THREE.StaticDrawUsage) return false;
  const lifted = lifts(ms[0]); if (ms.some(m => lifts(m) !== lifted)) return false;
  o.updateWorldMatrix(true, false);
  const ways = !lifted && !inst ? turnRuns(o) : null;   // before all that reads the order of its triangles
  const n = inst ? o.count : g.index ? g.index.count : p.count, run = inst ? Math.ceil(n / PARTS) : 3 * Math.max(8, Math.ceil(n / 3 / PARTS));
  const runs = !inst && g.index && p.itemSize === 3 && !p.normalized && !p.isInterleavedBufferAttribute && p.array instanceof Float32Array ? runStarts(p.array, g.index.array, run, 2 * PARTS) : run;   // cut at the gaps too
  const B = inst ? instanceBoxes(o, run, lifted) : runBoxes(g, runs, lifted, same(o.matrixWorld, IDENT) ? null : o.matrixWorld), parts = B.length / 6, tested = ms.every(m => m.depthTest), occ = tested ? addBoxes(B) : -1;
  const all = Float32Array.from(B.subarray(0, 6)); for (let k = 6; k < B.length; k++) all[k % 6] = k % 6 < 3 ? Math.min(all[k % 6], B[k]) : Math.max(all[k % 6], B[k]);   // all of it in one box: most of the city is out of the view
  const at = o.matrixWorld.clone(), was = o.frustumCulled, A = inst ? o.instanceMatrix : p, version = A.version, count = o.count; let up = false;
  /* What came after the worker got its boxes (the tiles built near the eye) is asked about here, each part once for an
     answer of the worker: 1 hidden, 2 seen, 0 not asked yet */
  const told = tested && occ < 0 ? new Uint8Array(parts) : null; let stamp = -1;
  const hid = (k, b) => { if (!told) return OCC.hidden[occ + k] === 1; if (!told[k]) told[k] = hiddenBox(B[b], B[b + 2], B[b + 3], B[b + 5], B[b + 4]) ? 1 : 2; return told[k] === 1; };
  o.frustumCulled = true;
  // whether a part of it is in the view whose planes are loaded, and, for the eye, not behind the houses
  const seen = eye => {
    if (!inView(all, 0, 63)) return false; const hide = eye && OCC.on && tested; if (hide && told && stamp !== OCC.stamp) { stamp = OCC.stamp; told.fill(0); }
    for (let k = 0, b = 0; k < parts; k++, b += 6) if (inView(B, b, 63) && !(hide && hid(k, b))) return true;
    return false;
  };
  const m0 = ms.length === 1 && !Array.isArray(o.material) ? ms[0] : null;
  if (m0) o.still = { ways, seen: () => seen(true), fits: () => up && !o.matrixAutoUpdate && A.version === version && o.count === count && o.geometry === g && o.material === m0 && m0.visible && !m0.transparent && !(m0.transmission > 0) };   // src/render/kept.js
  o.intersectsFrustum = f => {
    if (A.version !== version || o.count !== count || o.geometry !== g || !same(o.matrixWorld, at)) { delete o.intersectsFrustum; delete o.still; if (ways) { delete o.onBeforeRender; delete o.onAfterRender; } o.frustumCulled = was; return true; }
    if (!up) { up = true; return true; }   // its first time it goes to the video card, in view or not: not in the middle of a game
    planes(f); return !(ways && OCC.main && !ways()) && seen(OCC.main || OCC.under);
  };
  const s = inst ? o : g; if (!s.boundingSphere && same(at, IDENT)) s.boundingSphere = new THREE.Box3().setFromArray(B).getBoundingSphere(new THREE.Sphere());   // three sorts by its middle
  STILL.objects++; STILL.parts += parts; return true;
}
/* A mesh of some size goes out without what faces away from the eye (src/render/facing.mjs) or is out of
   its view: the rooms of the houses round a square were 191 thousand triangles of a frame, 56 thousand of them faced the
   eye in its view (2026-12-26). Its indices are put in the order of where the triangles face, and for the eye it is drawn
   by ranges: the first by three itself, the others by one call more, right after, while the program and the buffers are
   still set. Only where the order of its triangles shows nowhere and three leaves their backs out by itself: not glass,
   not leaves. For any other camera (the sun's, the mirrors') it goes out whole.
   Returns what lists the ranges for the eye, or for any within `about` metres of it: false when there are none. */
const LEAST = 3 * 400, BRIDGE = 3 * 128;   // indices: the smallest mesh worth it; a gap so short goes out with the ranges beside it (as in src/render/batch.js)
const O3 = THREE.Object3D.prototype, plainDraw = m => m.side === THREE.FrontSide && !m.transparent && m.depthTest && m.depthWrite && !m.wireframe;
function turnRuns(o) {
  const g = o.geometry, p = g.attributes.position, ix = g.index, m = o.material, multi = renderer.extensions.get('WEBGL_multi_draw');
  if (!multi || !ix || ix.count < LEAST || Array.isArray(m) || !plainDraw(m) || g.groups.length || o.userData.edited || !same(o.matrixWorld, IDENT)) return null;
  if (!(p.array instanceof Float32Array) || p.isInterleavedBufferAttribute || p.itemSize !== 3 || !p.array.length || !ix.array.length || o.onBeforeRender !== O3.onBeforeRender || o.onAfterRender !== O3.onAfterRender) return null;
  const rooms = !!o.userData.rooms, { at, cone } = faceRuns(p.array, ix.array, rooms), n = at.length - 1, box = runBoxes(g, at, false), home = Int32Array.from({ length: n }, (_, r) => (rooms ? houseOf(p.array, ix.array, at[r], at[r + 1]) : -1)), gl = renderer.getContext(), size = ix.array.BYTES_PER_ELEMENT, type = size === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  ix.needsUpdate = true;
  const from = new Int32Array(n), count = new Int32Array(n); let k = 0, ready = false;   // from: in bytes
  o.onBeforeRender = (r, sc, cam) => { ready = k > 0 && OCC.main && cam === camera; if (ready) g.setDrawRange(from[0] / size, count[0]); };
  o.onAfterRender = () => {
    if (!ready) return; g.setDrawRange(0, Infinity); if (k < 2) return;
    multi.multiDrawElementsWEBGL(gl.TRIANGLES, count, 1, type, from, 1, k - 1);
    const seen = renderer.info.render; seen.calls++; for (let i = 1; i < k; i++) seen.triangles += count[i] / 3;
  };
  return (about = 0) => {
    const { x, y, z } = EYE.setFromMatrixPosition(camera.matrixWorld); let gap = Infinity; k = 0;
    for (let r = 0; r < n; r++) {
      const c = at[r + 1] - at[r], h = home[r]; if (h >= 0 && !opens(h) || facesAway(cone, 9 * r, x, y, z, about) || !inView(box, 6 * r, 63) || h >= 0 && !shows(h, box, 6 * r)) { gap += c; continue; }
      if (gap <= BRIDGE) count[k - 1] += gap + c; else { from[k] = at[r] * size; count[k++] = c; } gap = 0;
    }
    return k > 0;
  };
}
// before the scene is drawn for the eye, after occFrame: what of the rooms shows through the openings of the houses (openings.mjs)
function lookIn() { const { x, y, z } = EYE.setFromMatrixPosition(camera.matrixWorld); look(x, y, z, M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements.slice(), camera.near, OPEN_R, OCC.on ? hiddenBox : null, OCC.whole); }
const EYE = new THREE.Vector3();
const IDENT = new THREE.Matrix4(), same = (a, b) => { const p = a.elements, q = b.elements; return p[12] === q[12] && p[13] === q[13] && p[14] === q[14] && p[0] === q[0] && p[2] === q[2] && p[5] === q[5]; };
// all that came with the city (not in before) and stands still
function coverStill(before) {
  const walk = o => {
    if (moving(o)) return;
    if (o.isMesh && o.layers.mask && !o.isBatchedMesh && !cover(o)) STILL.left++;
    for (const c of o.children) walk(c);
  };
  for (const o of scene.children) if (!before.has(o)) walk(o);
}

/* ---------- vehicles ----------
   An instanced mesh of what moves over the city (the trams, the buses, the trains): drawn when one of its instances is
   in view and not hidden: r metres round its middle, lo … hi metres over it. */
const V = new Float32Array(6);
function coverMovers(o, r, lo, hi) {
  let up = false; const lifted = lifts(list(o.material)[0]);
  o.frustumCulled = true;
  o.intersectsFrustum = f => {
    if (!up && o.count) { up = true; return true; }
    planes(f); const a = o.instanceMatrix.array, hide = OCC.main && OCC.on;
    for (let i = 0, k = 12; i < o.count; i++, k += 16) {
      const x = a[k], y = a[k + 1], z = a[k + 2]; let h0 = 0, h1 = 0; if (lifted) [h0, h1] = liftRange(x - r, z - r, x + r, z + r);
      V[0] = x - r; V[1] = y + lo + h0; V[2] = z - r; V[3] = x + r; V[4] = y + hi + h1; V[5] = z + r;
      if (inView(V, 0, 63) && !(hide && hiddenBox(V[0], V[2], V[3], V[5], V[4]))) return true;
    }
    return false;
  };
}

export { STILL, cover, coverMovers, coverStill, depthOf, frustumOf, inView, liftBoxes, lookIn, moving, planes, runBoxes, sides };
