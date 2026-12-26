import * as THREE from 'three';
import { TERR, fineH, terrainH } from './terrain.js';
import { BAKED, bakedDepth, bakedTwin } from '../render/world-space.js';

/* ---------- the heights of the ground put into the still city, once ----------
   The city is built level, and the shaders lift every vertex by the ground under it: four texels of the height grid, two
   of the fine detail, a look into each of the ten patches (terrainH, src/world/terrain.js) — for every vertex, in every
   frame and every pass, though neither the houses nor the ground move. The ground itself asked for more: its normal took
   twelve texels of the grid and four times the detail and the patches. Half of all the work of the video card on the
   vertices of a frame at the phone's level was that (docs/mobile/findings.md, «Рельеф в вершинах»).

   On a phone and on Intel's built-in graphics (BAKED, src/render/world-space.js) the page adds the same height, from the
   same numbers, to the vertices of a piece as it goes into its batch (src/render/batch.js), and the programs of the
   batches have no lift (TERR_BAKED). What else a vertex shader asked the ground for comes as an attribute, only where a
   material says it wants it:
     aLift  (userData.overGround) the height that was added: the dirt at the foot of a wall lies by the height over the ground;
     aSlope (userData.slope) x and z of the normal of the ground, in 16 bits each: 'grid' — of the height grid alone, 'fine' —
            with the detail and the patches too, as the ground layers are lit.
   What is built near the eye takes the heights too (bakeMesh), and so does each place of a shape that stands in hundreds
   of them (onGround): a tree, a flower, a lamp. The cars at the kerbs and what moves are lifted by their shaders as
   before. For the two to agree far from the eye as well, the fine detail does not fade out there any more (detailEye). */
const N = 8, X = new Float64Array(N), Z = new Float64Array(N), H = new Float64Array(N);   // the last points asked for: the corners of a wall come in twos and fours
let last = 0;
function heightAt(x, z) {
  for (let k = last, i = 0; i < N; i++) { if (X[k] === x && Z[k] === z) return H[k]; k = k === 0 ? N - 1 : k - 1; }
  last = last === N - 1 ? 0 : last + 1; X[last] = x; Z[last] = z; return (H[last] = terrainH(x, z));
}
// dh/dx and dh/dz of the height grid, smooth: terrSlope of the shaders (src/world/terrain.js), number by number
const S = new Float64Array(2);
function gridSlope(x, z) {
  const { q, nx, nz, s } = TERR, u = Math.min(nx - 2.001, Math.max(1, (x - TERR.x0) / s)), v = Math.min(nz - 2.001, Math.max(1, (z - TERR.z0) / s)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
  const o = j * nx + i, p = o + nx, a = q[o - nx], b = q[o - nx + 1], c = q[o - 1], d = q[o], e = q[o + 1], h = q[o + 2], k = q[p - 1], l = q[p], m = q[p + 1], n = q[p + 2], r = q[p + nx], t = q[p + nx + 1], w = 0.05 / s;   // decimetres, over two steps
  S[0] = (((e - c) * (1 - f) + (h - d) * f) * (1 - g) + ((m - k) * (1 - f) + (n - l) * f) * g) * w;
  S[1] = (((l - a) * (1 - f) + (m - b) * f) * (1 - g) + ((r - d) * (1 - f) + (t - e) * f) * g) * w;
}
/* The heights put into the vertices from … to of P; L, A: of the material's attributes, null where it asks for none.
   fine: the slope with what is finer than the grid; D: half the step it is taken over */
const D = 0.75;
function lift(P, L, A, fine, from, to) {
  for (let i = from, o = 3 * from; i < to; i++, o += 3) {
    const x = P[o], z = P[o + 2], h = heightAt(x, z); P[o + 1] += h; if (L) L[i] = h;
    if (A) {
      gridSlope(x, z); let a = -S[0], b = -S[1]; if (fine) { a += (fineH(x - D, z) - fineH(x + D, z)) / (2 * D); b += (fineH(x, z - D) - fineH(x, z + D)) / (2 * D); }
      const k = 32767 / Math.sqrt(a * a + 1 + b * b); A[2 * i] = Math.round(a * k); A[2 * i + 1] = Math.round(b * k);
    }
  }
}
// what a material asks for beside the heights, of n vertices of the geometry g: [aLift, aSlope]
function asked(g, { overGround, slope }, n) {
  const L = overGround ? new Float32Array(n) : null, A = slope ? new Int16Array(2 * n) : null;
  if (L) g.setAttribute('aLift', new THREE.BufferAttribute(L, 1)); if (A) g.setAttribute('aSlope', new THREE.BufferAttribute(A, 2, true));
  return [L, A];
}
/* A piece on its way into a batch, with the heights in it → the geometry to put there. own: nothing else draws the arrays
   of g, so its positions are changed where they are; otherwise it is left alone and the copy has positions of its own. */
function bakeTerrain(g, material, own) {
  const was = g.attributes.position, n = was.count, P = own ? was.array : was.array.slice();
  const out = new THREE.BufferGeometry(); for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); out.setIndex(g.index);
  if (!own) out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const [L, A] = asked(out, material.userData, n); if (TERR.on) lift(P, L, A, material.userData.slope === 'fine', 0, n);
  return out;
}
// the heights taken out again, of a piece that is given back to be drawn on its own
function unbakeTerrain(P) { for (let o = 0; o < P.length; o += 3) P[o + 1] -= terrainH(P[o], P[o + 2]); return P; }


/* ---------- the same for what is built near the eye ----------
   The rooms of the houses, their details, the shops (src/landmarks/lazy-tiles.js) are half of the triangles round the
   player, and no batch has them. Such a mesh takes the heights as it is handed over, before the video card has it: STEP
   vertices at a time (a fraction of a millisecond), as everything of a tile is done, and draws with the twin of its
   material that does not lift.
   Not what is changed after it is drawn, by heights over the ground: the fences and the hedges (userData.edited; of
   their materials userData.lifted, so that a tile with nothing to break has no program of its own). */
const STEP = 1500;
const IDENT = new THREE.Matrix4();
function bakes(o) {
  const m = o.material, p = o.geometry && o.geometry.attributes.position;
  if (!BAKED || !o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || Array.isArray(m) || m.isShaderMaterial || m.baked || m.userData.noTerr || m.userData.lifted) return false;
  return !o.userData.edited && !!p && !p.isInterleavedBufferAttribute && p.itemSize === 3 && p.array instanceof Float32Array;
}
// the mesh o drawn by the twins of its materials
function drawBaked(o) { o.customDepthMaterial = bakedDepth(o.material, o.customDepthMaterial); o.material = bakedTwin(o.material); }
function* bakeMesh(m) {
  m.updateMatrixWorld(true);
  for (const o of m.isMesh ? [m] : m.children) {
    if (!bakes(o) || !o.matrixWorld.equals(IDENT)) continue;
    const g = o.geometry, P = g.attributes.position.array, n = P.length / 3, u = o.material.userData, [L, A] = asked(g, u, n);
    if (TERR.on) for (let i = 0; i < n; i += STEP) { lift(P, L, A, u.slope === 'fine', i, Math.min(n, i + STEP)); yield; }
    drawBaked(o);
  }
}
// what builds a tile, with the heights in each mesh it hands over
function* bakeTile(build) { for (const m of build) { if (m) yield* bakeMesh(m); yield m; } }

/* ---------- the same for one shape in many places ----------
   The trees and their pictures, the flowers, the reeds, the lamps with their halos, the ladders, the covers of the streets
   were a fifth of the triangles of a phone's frame and more than two fifths of the work on its vertices: a picture of a
   tree has four of them, and each asked for the ground anew (docs/mobile/findings.md, «Штучные предметы»). The matrix of
   each place takes the height of the ground there instead, once.
   onGround: for the matrix at o of A, of what stands at (x, z). r, metres: about how far its corners reach. Then it leans
   as the ground does over that distance (a shear: a post stays upright, a cover lies on its slope), as a shader that
   lifts every vertex by its own ground would have it.
   standBaked: all the matrices of the instanced mesh m, which stands unturned, and the twin of its material. */
function onGround(A, o, x, z, r = 0) {
  if (!BAKED || !TERR.on) return;
  if (r > 0) {
    const a = (terrainH(x + r, z) - terrainH(x - r, z)) / (2 * r), b = (terrainH(x, z + r) - terrainH(x, z - r)) / (2 * r);
    for (let c = o; c < o + 12; c += 4) A[c + 1] += a * A[c] + b * A[c + 2];
  }
  A[o + 13] += terrainH(x, z);
}
function standBaked(m, r = 0) {
  if (!BAKED) return;
  const A = m.instanceMatrix.array, p = m.position; for (let o = 0; o < A.length; o += 16) onGround(A, o, A[o + 12] + p.x, A[o + 14] + p.z, r);
  drawBaked(m);
}

export { bakeTerrain, bakeTile, bakes, drawBaked, onGround, standBaked, unbakeTerrain };
