import { letGo } from '../core/let-go.mjs';
import { groundLift } from '../world/ground-lift.mjs';
import { groundShape } from '../world/terrain-tris.mjs';
import { boxesOf, runStarts } from './runs.mjs';

/* ---------- the big meshes cut into tiles, the sums ----------
   What src/render/chunks.js does with a mesh, apart from three and from the page: the helpers beside it cut most of
   them (tileWork), the page the rest, with the same code (cutTiles). */
const grown = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); letGo(a); return b; };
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

/* One mesh cut into square tiles of size metres. R: the arrays of its attributes, S: how many numbers of each a vertex
   takes, PQ: which of them is the position, index; lift(x, z): the height of the ground, null: the mesh is not lifted.
   Rests at every yield → [{ A: the arrays of the tile, index }] */
function* cutTiles({ R, S, PQ, index: idx, size }, lift) {
  const NA = R.length;
  const INT = R.map(r => !(r instanceof Float32Array || r instanceof Float64Array)), pos = R[PQ], nt = idx.length / 3, nvs = pos.length / 3;
  /* the list of what lies in the tiles, in the old order of the triangles: LT the tile, LE a whole triangle by its number t,
     a clipped piece of one as -(1 + its number) */
  let LT = new Int32Array(nt + 1024), LE = new Int32Array(nt + 1024), nl = 0;
  const tileOf = new Map(), room = [];   // a tile by its place → its number; how many entries it has
  let lastK = -1, lastT = 0;
  const put = (k, e) => {
    if (k !== lastK) { lastK = k; lastT = tileOf.get(k); if (lastT === undefined) { tileOf.set(k, lastT = room.length); room.push(0); } }
    if (nl === LT.length) { LT = grown(LT, nl + 1); LE = grown(LE, nl + 1); }
    LT[nl] = lastT; LE[nl++] = e; room[lastT]++;
  };
  const place = (i, j) => (i + 1000) * 4096 + j + 1000;
  /* What is cut: a vertex of a piece is W numbers in a row — the values of its attributes as they are (normalized integers
     stay in their own scale) and, last, the terrain lift at it: interpolated like the rest, it is the lift of the old surface
     at a new vertex. The pieces lie one after another in PV, the piece k from the vertex PF[k] to PF[k + 1]. (Each vertex was
     a list of lists: 235 MB of them in the page by the end of the cutting.) */
  const AT = []; let W = 0; for (const s of S) { AT.push(W); W += s; } const PX = AT[PQ], PZ = PX + 2, LIFT = W++;
  let PV = new Float64Array(8192 * W), PF = new Int32Array(8192), nv = 0, np = 0;
  const tri = new Float64Array(3 * W); let one = new Float64Array(32 * W), two = new Float64Array(32 * W);   // a triangle; it cut by the sides of a tile, one after another
  const vert = (v, i) => { let o = i * W; for (let q = 0; q < NA; q++) { const s = S[q], r = R[q]; for (let c = 0; c < s; c++) tri[o++] = r[v * s + c]; } tri[o] = lift ? lift(pos[3 * v], pos[3 * v + 2]) : 0; };
  // Sutherland–Hodgman: keep the part of the polygon P of n vertices where the coordinate at ax is ≥ lo (s = 1) or ≤ lo (s = −1) → Q, how many it has
  const clip = (P, n, Q, ax, lo, s) => {
    let m = 0;
    for (let i = 0; i < n; i++) {
      const a = i * W, b = (i + 1) % n * W, da = (P[a + ax] - lo) * s, db = (P[b + ax] - lo) * s;
      if (da >= 0) { const o = m++ * W; for (let c = 0; c < W; c++) Q[o + c] = P[a + c]; }
      if ((da >= 0) !== (db >= 0)) { const f = da / (da - db), o = m++ * W; for (let c = 0; c < W; c++) Q[o + c] = P[a + c] + (P[b + c] - P[a + c]) * f; }
    }
    return m;
  };
  const VK = new Int32Array(nvs); for (let v = 0; v < nvs; v++) VK[v] = place(Math.floor(pos[3 * v] / size), Math.floor(pos[3 * v + 2] / size));   // the place of each vertex
  for (let t = 0; t < nt; t++) {
    if ((t & 4095) === 0) yield;
    const v0 = idx[3 * t], v1 = idx[3 * t + 1], v2 = idx[3 * t + 2], k = VK[v0];
    if (k === VK[v1] && k === VK[v2]) { put(k, t); continue; }   // most of them: whole in one tile
    const x0 = pos[3 * v0], x1 = pos[3 * v1], x2 = pos[3 * v2], z0 = pos[3 * v0 + 2], z1 = pos[3 * v1 + 2], z2 = pos[3 * v2 + 2];
    const i0 = Math.floor(Math.min(x0, x1, x2) / size), i1 = Math.floor(Math.max(x0, x1, x2) / size), j0 = Math.floor(Math.min(z0, z1, z2) / size), j1 = Math.floor(Math.max(z0, z1, z2) / size);
    vert(v0, 0); vert(v1, 1); vert(v2, 2);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      let n = clip(tri, 3, one, PX, i * size, 1); if (n < 3) continue;
      n = clip(one, n, two, PX, (i + 1) * size, -1); if (n < 3) continue;
      n = clip(two, n, one, PZ, j * size, 1); if (n < 3) continue;
      n = clip(one, n, two, PZ, (j + 1) * size, -1); if (n < 3) continue;
      if ((nv + n) * W > PV.length) PV = grown(PV, (nv + n) * W); if (np + 2 > PF.length) PF = grown(PF, np + 2);
      PV.set(two.subarray(0, n * W), nv * W); nv += n; PF[++np] = nv; put(place(i, j), -np);
    }
  }
  // the entries of each tile together, in their order
  const from = new Int32Array(room.length + 1); for (let k = 0; k < room.length; k++) from[k + 1] = from[k] + room[k];
  const E = new Int32Array(nl), at = from.slice(); for (let q = 0; q < nl; q++) E[at[LT[q]]++] = LE[q];
  letGo(LT, LE, VK, at); LT = LE = null;
  const remap = new Int32Array(nvs).fill(-1), used = new Uint32Array(nvs), out = []; let ix = new Int32Array(12288);   // ix: a corner of a piece as −1 − its number among those of the pieces
  for (let k = 0; k < room.length; k++) {
    yield;
    let nu = 0, nc = 0, ni = 0;   // nc: the vertices of its pieces
    for (let q = from[k]; q < from[k + 1]; q++) {
      const e = E[q];
      if (e >= 0) {
        if (ni + 3 > ix.length) ix = grown(ix, ni + 3);
        for (let c = 3 * e; c < 3 * e + 3; c++) { const v = idx[c]; let r = remap[v]; if (r < 0) { r = remap[v] = nu; used[nu++] = v; } ix[ni++] = r; }
      } else {
        const n = PF[-e] - PF[-e - 1]; if (ni + 3 * n > ix.length) ix = grown(ix, ni + 3 * n);
        for (let m = 1; m < n - 1; m++) { ix[ni++] = -1 - nc; ix[ni++] = -1 - nc - m; ix[ni++] = -1 - nc - m - 1; } nc += n;
      }
    }
    const all = nu + nc, A = R.map((r, q) => new r.constructor(all * S[q])), index = all > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    for (let i = 0; i < ni; i++) { const v = ix[i]; index[i] = v < 0 ? nu - 1 - v : v; }
    for (let q = 0; q < NA; q++) { const r = R[q]; if (r instanceof Float32Array) takeFloats(A[q], r, S[q], used, nu); else if (r.BYTES_PER_ELEMENT === 1) takeBytes(bytes(A[q]), bytes(r), S[q], used, nu); else takeAny(A[q], r, S[q], used, nu); }
    if (nc) { let nn = nu;
      for (let q = from[k]; q < from[k + 1]; q++) if (E[q] < 0) for (let v = PF[-E[q] - 1] * W, end = PF[-E[q]] * W; v < end; v += W) {
        for (let a = 0; a < NA; a++) { const s = S[a], to = A[a], x = v + AT[a]; for (let c = 0; c < s; c++) to[nn * s + c] = INT[a] ? Math.round(PV[x + c]) : PV[x + c]; }
        if (lift) A[PQ][nn * 3 + 1] = PV[v + PX + 1] + PV[v + LIFT] - lift(PV[v + PX], PV[v + PZ]);
        nn++;
      } }
    for (let i = 0; i < nu; i++) remap[used[i]] = -1;
    out.push({ A, index });
  }
  letGo(E, remap, used, ix, PV, PF);
  return out;
}

/* For a helper; S, patches: the ground of groundShape → (the message) => its answer. The message: what cutTiles takes and
   lifts: does the ground lift the mesh; run: how many indices make a run; bake: { lift, slope } where its batch has the
   heights of the ground in its vertices (src/world/bake.js), with the attributes aLift and aSlope its material wants.
   → { tiles: [{ A, index, L, N, runs, box }] }: the arrays with the heights in them, those attributes, the runs of the
   tile (runs.mjs) and their boxes. It lets go of what came only at the very end: after an error the page gets it back
   (src/core/helper-worker.mjs) */
function tileWork(S, patches) {
  const { groundH, fineH } = groundShape(S, patches), lift = groundLift(S, groundH, fineH);
  return m => {
    const { R, S: sizes, PQ, index, lifts, bake, run } = m, job = cutTiles(m, lifts ? groundH : null); let q = job.next(); while (!q.done) q = job.next();
    for (const t of q.value) {
      const P = t.A[PQ], n = P.length / sizes[PQ]; t.L = t.N = null;
      if (bake) { if (bake.lift) t.L = new Float32Array(n); if (bake.slope) t.N = new Int16Array(2 * n); lift(P, t.L, t.N, bake.slope === 'fine', 0, n); }
      t.runs = run ? runStarts(P, t.index, run) : Int32Array.of(0, t.index.length); t.box = boxesOf(P, t.index, t.runs);
    }
    letGo(...R, index); return { tiles: q.value };
  };
}

export { cutTiles, tileWork };
