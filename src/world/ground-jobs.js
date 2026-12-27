import { HX, HY } from '../core/env.js';
import { ask, helpers, tellHelpers } from '../core/helpers.js';
import { due, pause } from '../core/pause.js';
import { groundWork } from './ground-work.mjs';
import { groundShape } from './terrain-tris.mjs';
import { PATCHES, TERR } from './terrain.js';

/* ---------- the ground worked out beside the page ----------
   Cutting the ground until it lies on the lidar relief was the longest step of the build: 12 of its 67 s on a processor
   of a cloud machine, two million triangles tried, all on the thread of the page. Those sums need only the heights, so
   the helpers do them (src/core/helpers.js), each on its own copy of the ground, while the page paints the textures and
   plans the houses (src/main.js). They get the same numbers through the same code (src/world/terrain-tris.mjs): the
   ground is the one the page would cut itself, triangle for triangle. Without helpers the page does it, as before.

   giveGround() tells them the heights once these are final (terrainInit). */
function giveGround() {
  const { x0, z0, s, nx, nz, ref, mt, dmt, q, det } = TERR;
  tellHelpers({ ground: { x0, z0, s, nx, nz, ref, mt, dmt, q, det }, patches: PATCHES.map(P => ({ x0: P.x0, z0: P.z0, s: P.s, nx: P.nx, nz: P.nz, d: P.d, bb: P.bb, mt: P.mt })) });
}
let local = null;
const byPage = m => (local ||= groundWork(TERR, PATCHES))(m);
// one mesh cut by the page, answering in between
async function cutHere({ flat, tris, tol, dips, closer, soft }) {
  const job = groundShape(TERR, PATCHES).subTrisJob(flat, tris, tol, closer); while (!job.run(1024)) if (due()) await pause();
  if (due()) await pause(); return { ...job.out, dip: dips ? byPage({ do: 'dips', ...job.out }).dip : null, rim: soft ? byPage({ do: 'rim', ...job.out, tol, dips, soft }).rim : null };
}

/* The soft edge of a mesh { flat, tris } the page has laid into the builder b itself, or of outlines { rings }, soft metres
   wide (src/world/soft-edge.mjs), laid right after it; col: its colour, or a function of x, z; keep(x, z): is there an
   edge at all. The key of its material must be in SOFT (src/render/materials.js) */
function layEdge(b, mesh, soft, tol, col, keep = null) {
  const r = TERR.on && byPage({ do: 'rim', ...mesh, tol, soft }).rim; if (!r) return;
  const v0 = b.v; b.ensure(r.t.length);
  for (let i = 0; i < r.t.length; i++) { const x = r.flat[2 * i], z = r.flat[2 * i + 1]; b.soft(b.vert(x, 0, z, 0, 1, 0, typeof col === 'function' ? col(x, z) : col), r.t[i]); }
  const F = r.flat, mid = (i, c) => (F[2 * r.tris[i] + c] + F[2 * r.tris[i + 1] + c] + F[2 * r.tris[i + 2] + c]) / 3;
  for (let i = 0; i < r.tris.length; i += 3) if (!keep || keep(mid(i, 0), mid(i, 1))) b.triUp(v0 + r.tris[i], v0 + r.tris[i + 1], v0 + r.tris[i + 2]);
}

/* The meshes parts: [{ flat, tris, tol, dips, soft }] cut until they lie on the ground → a function that gives the promise
   of the i-th: { flat, tris, dip, rim } (dip: [node of the height grid, metres …], how much the deep grid goes down under
   it; rim: the soft rim round it, soft metres wide, src/world/soft-edge.mjs).
   They go to the helpers in bundles of about the same ground */
function cutMeshes(parts) {
  const out = []; let from = 0, sum = 0;
  parts.forEach((p, i) => {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < p.flat.length; k += 2) { x0 = Math.min(x0, p.flat[k]); x1 = Math.max(x1, p.flat[k]); z0 = Math.min(z0, p.flat[k + 1]); z1 = Math.max(z1, p.flat[k + 1]); }
    sum += (x1 - x0) * (z1 - z0) + 500; if (sum < 1e6 && i < parts.length - 1) return;
    const some = parts.slice(from, i + 1), got = ask({ do: 'cut', parts: some }).then(r => r.out, () => null);
    some.forEach((q, k) => out.push(got.then(r => (r ? r[k] : null)))); from = i + 1; sum = 0;
  });
  // (what no helper did is cut here when it is asked for, one after another)
  return i => out[i].then(r => r || cutHere(parts[i]));
}

/* The grid of squares over the city, NX × NZ of them, cut until it lies on the ground: in bands of its rows side by side,
   which then tell each other the sides they split on the lines between them, and are put together again, each point on
   those lines once → a function that gives the promise of { flat, tris, dip }. closer: where it lies closer (subTrisJob).
   As many bands with any number of helpers: the order of the points hangs on it, and one file holds the ground of a phone
   and of a computer (tools/ready.mjs) */
const BANDS = 8;
function cutGrid(NX, NZ, tol, closer = null) {
  const X = i => -HX + i * 2 * HX / NX, Z = j => -HY + j * 2 * HY / NZ;
  const rows = (j0, j1) => {
    const flat = [], tris = []; for (let j = j0; j <= j1; j++) for (let i = 0; i <= NX; i++) flat.push(X(i), Z(j));
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < NX; i++) { const k = j * (NX + 1) + i; tris.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2); }
    return { flat, tris, tol, closer };
  };
  const K = Math.min(NZ, BANDS), at = k => Math.round(k * NZ / K);
  const first = Array.from({ length: K }, (_, k) => ask({ do: 'band', key: k, ...rows(at(k), at(k + 1)), lines: [k ? Z(at(k)) : null, k < K - 1 ? Z(at(k + 1)) : null].filter(z => z !== null) }));
  const bands = first.map(async (p, k) => {
    const me = await p, marks = []; if (k) marks.push((await first[k - 1]).out.marks.at(-1)); if (k < K - 1) marks.push((await first[k + 1]).out.marks[0]);
    return (await ask({ do: 'close', key: k, marks }, me.by)).out;
  });
  const got = Promise.all(bands).then(b => joinBands(b, k => Z(at(k))), () => null);
  return () => got.then(r => r || cutHere({ ...rows(0, NZ), dips: true }));
}
function joinBands(bands, Z) {
  let nv = 0, nt = 0, nd = 0; for (const b of bands) { nv += b.flat.length; nt += b.tris.length; nd += b.dip.length; }
  const flat = new Float64Array(nv), tris = new Uint32Array(nt), dip = new Float64Array(nd); let v = 0, t = 0, d = 0, seam = null;
  bands.forEach((b, k) => {
    const id = new Uint32Array(b.flat.length >> 1), z0 = k ? Z(k) : NaN, z1 = k < bands.length - 1 ? Z(k + 1) : NaN, next = new Map();
    for (let i = 0; i < id.length; i++) {
      const x = b.flat[2 * i], z = b.flat[2 * i + 1], old = z === z0 ? seam.get(x) : undefined;
      if (old !== undefined) { id[i] = old; continue; }
      id[i] = v; flat[2 * v] = x; flat[2 * v + 1] = z; if (z === z1) next.set(x, v); v++;
    }
    for (let i = 0; i < b.tris.length; i++) tris[t++] = id[b.tris[i]];
    dip.set(b.dip, d); d += b.dip.length; seam = next;
  });
  return { flat: flat.slice(0, 2 * v), tris, dip };
}

/* How deep the streets and the paved grounds sag under the ground (ground-work.mjs sag): the meshes shared out between
   the helpers by their triangles, a big one in pieces, and of their answers the deepest at each node and point
   → a promise of { dip, vlow } */
const deepest = (a, b) => { for (const [A, B] of [[a.dip, b.dip], [a.vlow, b.vlow]]) if (A) for (let i = 0; i < A.length; i++) if (B[i] > A[i]) A[i] = B[i]; };
const own = a => (a.byteLength === a.buffer.byteLength ? a : a.slice());   // a part of a buffer is sent with all of it
async function sagOf(meshes, base, rings) {
  const n = helpers(), all = { do: 'sag', base, rings, HX, HY };
  try {
    if (!n) throw new Error('no helpers');
    const total = meshes.reduce((a, m) => a + m.index.length, 0), most = Math.ceil(total / n / 3) * 3 + 3, sets = Array.from({ length: n }, () => []); let k = 0, room = most;
    for (const m of meshes) for (let i = 0; i < m.index.length;) { const c = Math.min(room, m.index.length - i); sets[k].push({ ...m, pos: own(m.pos), index: m.index.slice(i, i + c) }); i += c; room -= c; if (!room && k < n - 1) { k++; room = most; } }
    const got = await Promise.all(sets.map(meshes => ask({ ...all, meshes }))), { dip, vlow } = got[0].out;
    for (const { out } of got.slice(1)) deepest({ dip, vlow }, out);
    return { dip, vlow };
  } catch (e) {
    let got = null;
    for (const m of meshes) { const r = byPage({ ...all, meshes: [m] }); if (got) deepest(got, r); else got = r; if (due()) await pause(); }
    return got || { dip: new Float32Array(TERR.nx * TERR.nz), vlow: null };
  }
}

export { cutGrid, cutMeshes, giveGround, layEdge, sagOf };
