import { TERR } from './terrain.js';
import { levelIn, levelOut } from './terrain-level.mjs';
import { columns, triangles } from '../core/ready-pack.mjs';

/* The finished ground (src/core/ready.js): the heights, levelled, with their fine detail, and what the helpers cut to them,
   the grid under the city and the areas of the map. Reading and levelling terrain.js took the page seconds, and cutting took the
   helpers so long that the page waited for them. The page makes the ground of it as of its own (terrainInit, startGround,
   buildGround), so nothing else has to come with the file, and terrain.js itself is not loaded (src/boot.js).

   made: { heights: { T, q, det }, base, areas: [one for each of AREAS] }; the grid and an area: { flat, tris, dip, rim }
   (src/world/ground-work.mjs). The file holds all the points of the areas in one array, and so their triangles and dips. */
const Q = 1024, MOST = 0xffffffff;
/* What a phone cuts itself is put on the grid of the file: points to 1 / 1024 m, a dip up to the next one, so that both ways
   give the same city to the bit (src/core/ready.js snap) */
const on = a => Float32Array.from(a, x => Math.round(x * Q) / Q + 0), down = d => d && Float32Array.from(d, (x, i) => (i & 1 ? Math.ceil(x * Q) / Q : x));
const settled = c => c && { flat: on(c.flat), tris: c.tris, dip: down(c.dip), rim: c.rim ? { ...settled(c.rim), t: on(c.rim.t) } : null };

// a list of meshes as one; there: which of them are
const LISTS = [['flat', Float32Array], ['tris', Uint32Array], ['dip', Float32Array], ['t', Float32Array]];
function joined(cuts) {
  const v = {};
  for (const [k, A] of LISTS) {
    const l = cuts.map(c => c && c[k]), all = new A(l.reduce((n, a) => n + (a ? a.length : 0), 0)), size = Uint32Array.from(l, a => (a ? a.length : MOST)); let o = 0;
    cuts.forEach((c, i) => { const a = l[i]; if (!a) return; all.set(a, o); if (k === 'tris') { const v0 = v.from[i]; for (let j = o; j < o + a.length; j++) all[j] += v0; } o += a.length; });
    if (k === 'flat') { let n = 0; v.from = l.map(a => { const at = n; n += a ? a.length >> 1 : 0; return at; }); }
    v[k] = { size, all: !all.length ? null : k === 'tris' ? triangles(all) : columns(all, k === 't' ? 1 : 2, Q) };
  }
  delete v.from; return v;
}
function parted(v) {
  const n = v.flat.size.length, out = Array.from({ length: n }, () => ({ flat: null, tris: null, dip: null })); let p = 0;
  for (const [k] of LISTS) {
    const { size, all } = v[k]; let o = 0; p = 0;
    for (let i = 0; i < n; i++) {
      if (size[i] === MOST) { if (k === 'flat') out[i] = null; continue; }
      const a = out[i][k] = all ? all.subarray(o, o + size[i]) : new (k === 'tris' ? Uint32Array : Float32Array)(0); o += size[i];
      if (k === 'tris') { for (let j = 0; j < a.length; j++) a[j] -= p; p += out[i].flat.length >> 1; }
    }
  }
  return out;
}
let kept = null;   // for the file
const keepGround = () => { kept = { heights: null, base: null, areas: [] }; return kept; };
function groundOut() {
  const { heights: { T, q, det }, base, areas } = kept, { nbx, nbz, b, a, x0, z0, s, idx, t, n } = det; kept = null;
  return { T: { x0: T.x0, z0: T.z0, step: T.step, nx: T.nx, nz: T.nz, base: T.base }, q: columns(q, 1), det: { nbx, nbz, b, a, x0, z0, s, q: det.q, idx, t, n }, level: levelOut(), base: joined([base]), areas: joined(areas), rims: joined(areas.map(c => c.rim)) };
}
function groundIn(v) {
  if (TERR.on) throw new Error('the finished ground comes too late');
  window.TERRAIN = v.T; levelIn(v.level);
  const areas = parted(v.areas), rims = parted(v.rims); areas.forEach((a, i) => { a.rim = rims[i]; });
  return { heights: { T: v.T, q: v.q, det: v.det }, base: { ...parted(v.base)[0], rim: null }, areas };
}

export { groundIn, groundOut, keepGround, settled };
