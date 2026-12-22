import { PATCHES, TERR } from './terrain.js';

/* The least and the greatest lift of the terrain over a box of the map: what the shaders may add to the height of a
   vertex somewhere in it (terrainH, src/world/terrain.js) — the height grid, the fine patches, and the 1 m detail with
   and without itself, as it fades out far from the eye. For the bounds of what is drawn in the frame of the level city:
   the culling took ±70 m over all of it, enough for the view, but a pavement 70 m high is never behind a house
   (src/render/occlusion.js).

   Worked out once, when the ground is final: squares of CELL metres, and over them levels of squares twice the size
   each; a box asks the level where it touches three or four squares a side. So the answer is a little wide, never too
   narrow, and a few reads. */
const CELL = 20;
let levels = null;
const R = new Float64Array(2);

function build() {
  const k = Math.max(1, Math.round(CELL / TERR.s)), nx = Math.max(1, Math.ceil((TERR.nx - 1) / k)), nz = Math.max(1, Math.ceil((TERR.nz - 1) / k)), q = TERR.q;
  const L = { s: k * TERR.s, nx, nz, lo: new Float32Array(nx * nz), hi: new Float32Array(nx * nz) };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {   // bilinear between the nodes: the extremes are at them, those of the border shared
    let lo = Infinity, hi = -Infinity;
    for (let b = j * k, be = Math.min(TERR.nz - 1, b + k); b <= be; b++) for (let c = b * TERR.nx + i * k, ce = b * TERR.nx + Math.min(TERR.nx - 1, i * k + k); c <= ce; c++) { const v = q[c]; if (v < lo) lo = v; if (v > hi) hi = v; }
    L.lo[j * nx + i] = lo * 0.1 - TERR.ref; L.hi[j * nx + i] = hi * 0.1 - TERR.ref;
  }
  // lo and hi of the squares the box touches, moved by a and b
  const move = (x0, z0, x1, z1, a, b) => {
    for (let j = Math.max(0, Math.floor((z0 - TERR.z0) / L.s)), je = Math.min(nz - 1, Math.floor((z1 - TERR.z0) / L.s)); j <= je; j++)
      for (let i = Math.max(0, Math.floor((x0 - TERR.x0) / L.s)), ie = Math.min(nx - 1, Math.floor((x1 - TERR.x0) / L.s)); i <= ie; i++) a(j * nx + i, b);
  };
  const D = TERR.det, amp = new Float32Array(nx * nz);
  if (D) {
    const m = D.b * D.s, most = (c, a) => { if (a > amp[c]) amp[c] = a; };
    for (let j = 0; j < D.nbz; j++) for (let i = 0; i < D.nbx; i++) { const id = D.idx[j * D.nbx + i]; if (id && D.amp[id - 1] > 0) move(D.x0 + i * m, D.z0 + j * m, D.x0 + (i + 1) * m, D.z0 + (j + 1) * m, most, D.amp[id - 1]); }
  }
  for (let c = 0; c < amp.length; c++) { L.lo[c] -= amp[c]; L.hi[c] += amp[c]; }
  for (const P of PATCHES) {   // they do not overlap: each adds what it has, or nothing
    const lo = new Map(), hi = new Map(), l = (c, v) => { if (v < (lo.get(c) ?? 0)) lo.set(c, v); }, h = (c, v) => { if (v > (hi.get(c) ?? 0)) hi.set(c, v); };
    for (let j = 0; j < P.nz; j++) for (let i = 0; i < P.nx; i++) { const v = P.d[j * P.nx + i], x = P.x0 + i * P.s, z = P.z0 + j * P.s; if (v) move(x - P.s, z - P.s, x + P.s, z + P.s, v < 0 ? l : h, v); }
    for (const [c, v] of lo) L.lo[c] += v; for (const [c, v] of hi) L.hi[c] += v;
  }
  levels = [L];
  for (let A = L; A.nx > 1 || A.nz > 1;) {
    const mx = Math.ceil(A.nx / 2), mz = Math.ceil(A.nz / 2), B = { s: A.s * 2, nx: mx, nz: mz, lo: new Float32Array(mx * mz).fill(Infinity), hi: new Float32Array(mx * mz).fill(-Infinity) };
    for (let j = 0; j < A.nz; j++) for (let i = 0; i < A.nx; i++) { const c = (j >> 1) * mx + (i >> 1), a = j * A.nx + i; if (A.lo[a] < B.lo[c]) B.lo[c] = A.lo[a]; if (A.hi[a] > B.hi[c]) B.hi[c] = A.hi[a]; }
    levels.push(B); A = B;
  }
}
// [least, greatest] over the box (the same array every time); past the edge of the grid its edge goes on, as in the shaders
function liftRange(x0, z0, x1, z1) {
  if (!TERR.on) { R[0] = R[1] = 0; return R; }
  if (!levels) build();
  let l = 0; const size = Math.max(x1 - x0, z1 - z0); while (l < levels.length - 1 && levels[l].s * 3 < size) l++;
  const L = levels[l], at = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / L.s)));
  const i0 = at(x0, TERR.x0, L.nx), i1 = at(x1, TERR.x0, L.nx), j0 = at(z0, TERR.z0, L.nz), j1 = at(z1, TERR.z0, L.nz); let lo = Infinity, hi = -Infinity;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * L.nx + i; if (L.lo[c] < lo) lo = L.lo[c]; if (L.hi[c] > hi) hi = L.hi[c]; }
  R[0] = lo; R[1] = hi; return R;
}

export { liftRange };
