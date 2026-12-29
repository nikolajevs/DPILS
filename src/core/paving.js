/* ---------- how the paving lies ----------
   The pavers of the sidewalks, paths and squares are drawn by the ground shader (PAVERS_GLSL, src/render/ground-grain.js).
   It asks of every vertex where it lies in the pattern (attribute aLay): the metres along the course, the metres across it
   and the kind of pattern. A sidewalk and a path know that when they are laid (GB.laid: along their line and out from its
   edge, so the courses bend with the street). A square, a forecourt or a band of paving has only its outline: its courses
   run along the main direction of its sides (mainAxis). */
const LAY = { OLD: 0, BRICK: 1, HERRING: 2, SLAB: 3, CLINKER: 4, GRANITE: 5, SETT: 6, PLATE: 7, FLAT: 8, FIELD: 9, WORN: 10 };   // the patterns: src/render/ground-grain.js

/* The main direction of the sides given to add (dx, dz each): every side counts by its length, and a side across counts
   for the same direction as one along (the angle is taken four times over, modulo a right angle) */
class Axis {
  constructor() { this.c = 0; this.s = 0; }
  add(dx, dz) { const l = Math.hypot(dx, dz); if (l > 1e-6) { const a = 4 * Math.atan2(dz, dx); this.c += l * Math.cos(a); this.s += l * Math.sin(a); } }
  get() { const a = Math.hypot(this.c, this.s) > 1e-6 ? Math.atan2(this.s, this.c) / 4 : 0; return [Math.cos(a), Math.sin(a)]; }
}
// of rings of flat x, z pairs
function mainAxis(rings) {
  const A = new Axis();
  for (const r of rings) { const n = r.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A.add(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]); } }
  return A.get();
}

/* The attribute aLay of a builder: pos (x, y, z a vertex, nv of them), idx (ni indices), lay: what is known already (three
   floats a vertex, NaN where not; or null), kind: the pattern of the pieces that did not say */
function layOut(pos, nv, idx, ni, lay, kind = LAY.BRICK) {
  const out = new Float32Array(nv * 3); let todo = !lay;
  if (lay) { out.set(lay.subarray(0, nv * 3)); for (let i = 0; i < nv && !todo; i++) if (Number.isNaN(out[3 * i])) todo = true; }
  if (!todo) return out;
  // the pieces that hang together by their triangles, each with the direction of its own outline: the edges of one triangle only
  const up = new Int32Array(nv); for (let i = 0; i < nv; i++) up[i] = i;
  const root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const free = i => !lay || Number.isNaN(lay[3 * i]), edges = new Map();
  for (let t = 0; t < ni; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e], b = idx[t + (e + 1) % 3]; if (!free(a)) continue;
    const ra = root(a), rb = root(b); if (ra !== rb) up[ra] = rb;
    const k = a < b ? a * nv + b : b * nv + a; edges.set(k, (edges.get(k) || 0) + 1);
  }
  const axes = new Map(), dirs = new Map();
  for (const [k, n] of edges) { if (n > 1) continue; const a = Math.floor(k / nv), b = k - a * nv, r = root(a); let A = axes.get(r); if (!A) axes.set(r, A = new Axis()); A.add(pos[3 * b] - pos[3 * a], pos[3 * b + 2] - pos[3 * a + 2]); }
  for (let i = 0; i < nv; i++) {
    if (!free(i)) continue;
    const r = root(i); let d = dirs.get(r); if (!d) { const A = axes.get(r); dirs.set(r, d = A ? A.get() : [1, 0]); }
    const x = pos[3 * i], z = pos[3 * i + 2]; out[3 * i] = x * d[0] + z * d[1]; out[3 * i + 1] = z * d[0] - x * d[1]; out[3 * i + 2] = kind;
  }
  return out;
}

export { LAY, layOut, mainAxis };
