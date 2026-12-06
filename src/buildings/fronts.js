import { C } from '../core/env.js';
import { dec, edgeN, pip } from '../core/util.js';

/* ---- the front of a shed or a garage ----
   The wall that takes the door of a shed or the gates of a garage (fl 4 of the facade shader, src/render/materials.js).
   A garage box (up to ≈ 8.5 m long and 45 m²) opens on a short side, a longer building on a long side. Of the two
   candidate sides the one with free ground in front of it wins: a box backed onto its neighbour opens onto the drive,
   a shed does not open into the wall of the house beside it. The footprints of all the houses of citydata.js go into a
   grid the first time a front is asked for (≈ 2 MB, dropped by frontsDone when the buildings are built). */
const CELL = 20;
let G = null;
const key = (i, j) => (i + 1000) * 4096 + j + 1000;
function grid() {
  if (G) return G;
  G = new Map();
  for (let id = 0; id < C.b.length; id++) {
    const rec = C.b[id]; if (rec.length < 8) continue;
    const r = dec(rec[7]); if (r.length < 6) continue;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    const e = { id, r, x0, z0, x1, z1 };
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i, j); let l = G.get(k); if (!l) G.set(k, l = []); l.push(e); }
  }
  return G;
}
function taken(x, z, self) {
  for (const e of grid().get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) if (e.id !== self && x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && pip(x, z, e.r)) return true;
  return false;
}
// how free the ground is in front of a side: a point 1 m out counts most, then 2.5 m and 4.5 m
function freedom(id, r, i, e) {
  const j = (i + 1) % (r.length >> 1), mx = (r[2 * i] + r[2 * j]) / 2, mz = (r[2 * i + 1] + r[2 * j + 1]) / 2;
  let s = 0; for (const [d, w] of [[1, 4], [2.5, 2], [4.5, 1]]) if (!taken(mx + e[0] * d, mz + e[1] * d, id)) s += w;
  return s;
}
function frontOf(id, outer, garage, area) {
  const n = outer.length >> 1, E = [];
  let top = -1;
  for (let i = 0; i < n; i++) { const e = edgeN(outer, i); E.push(e); if (top < 0 || e[2] > E[top][2]) top = i; }
  if (top < 0 || E[top][2] < 0.5) return -1;
  const [tx, tz] = [-E[top][1], E[top][0]];   // along the longest side
  const box = garage && area < 45 && E[top][2] < 8.5;
  let cand = [];
  for (let i = 0; i < n; i++) {
    const e = E[i], along = Math.abs(-e[1] * tx + e[0] * tz);
    if (box ? along < 0.5 && e[2] >= 2 : along > 0.85 && e[2] >= 0.7 * E[top][2]) cand.push(i);
  }
  if (!cand.length) cand = [top];
  cand.sort((a, b) => E[b][2] - E[a][2]); cand = cand.slice(0, 2);
  let best = cand[0], bs = -1;
  for (const i of cand) { const s = freedom(id, outer, i, E[i]); if (s > bs) { bs = s; best = i; } }
  return best;
}
function frontsDone() { G = null; }

export { frontOf, frontsDone };
