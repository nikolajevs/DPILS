import * as THREE from 'three';
import { TERR, fineH, terrainH } from './terrain.js';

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
   What is not in a batch (the trees, the lamps, what is built near the eye) is lifted by its shader as before. For the two
   to agree far from the eye as well, the fine detail does not fade out there any more (detailEye). */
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
/* A piece on its way into a batch, with the heights in it → the geometry to put there. own: nothing else draws the arrays
   of g, so its positions are changed where they are; otherwise it is left alone and the copy has positions of its own. */
function bakeTerrain(g, material, own) {
  const { overGround, slope } = material.userData, was = g.attributes.position, n = was.count, P = own ? was.array : was.array.slice();
  const out = new THREE.BufferGeometry(); for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); out.setIndex(g.index);
  if (!own) out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const L = overGround ? new Float32Array(n) : null, A = slope ? new Int16Array(2 * n) : null, fine = slope === 'fine', D = 0.75;   // D: half the step the fine slope is taken over
  if (TERR.on) for (let i = 0, o = 0; i < n; i++, o += 3) {
    const x = P[o], z = P[o + 2], h = heightAt(x, z); P[o + 1] += h; if (L) L[i] = h;
    if (A) {
      gridSlope(x, z); let a = -S[0], b = -S[1]; if (fine) { a += (fineH(x - D, z) - fineH(x + D, z)) / (2 * D); b += (fineH(x, z - D) - fineH(x, z + D)) / (2 * D); }
      const k = 32767 / Math.sqrt(a * a + 1 + b * b); A[2 * i] = Math.round(a * k); A[2 * i + 1] = Math.round(b * k);
    }
  }
  if (L) out.setAttribute('aLift', new THREE.BufferAttribute(L, 1)); if (A) out.setAttribute('aSlope', new THREE.BufferAttribute(A, 2, true));
  return out;
}
// the heights taken out again, of a piece that is given back to be drawn on its own
function unbakeTerrain(P) { for (let o = 0; o < P.length; o += 3) P[o + 1] -= terrainH(P[o], P[o + 2]); return P; }

export { bakeTerrain, unbakeTerrain };
