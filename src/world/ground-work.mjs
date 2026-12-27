/* The long sums of the ground, apart from three and from the page, so that the helpers beside the page can do them
   (src/core/helpers.js) and the page itself where it has no helpers (src/world/ground-jobs.js). Each piece of
   work is a message { do: its name, … } and gives an answer:
   cut    parts: [{ flat, tris, tol, dips, soft }] — meshes cut until they lie on the ground (terrain-tris.mjs), each
          → { flat, tris, dip, rim } (dip: what the deep grid must go down under it, if dips says so; rim: with soft)
   rim    flat, tris, tol, dips, soft: the soft rim of a mesh cut already, soft metres wide (soft-edge.mjs), cut to the
          ground too → { rim: { flat, tris, dip, t } or null }, t: per point, 0 at the outline … 1 outside;
          rings instead of flat, tris: the outlines themselves (ringRim)
   band   flat, tris, tol, lines: a band of a big mesh cut up to its joining, kept here under key → { marks }: the sides
          it split on each of the lines (the z of its edges)
   close  key, marks: of the neighbours, on the same lines → { flat, tris, dip }, the band joined to them
   dips   flat, tris → { dip } alone
   sag    how deep the streets and the paved grounds sag under the ground: see below */
import { ringRim, softRim } from './soft-edge.mjs';
import { groundShape } from './terrain-tris.mjs';

/* The ground layers are drawn without writing depth; a grid DEEP under the ground writes it first, a second one TOP_CLEAR
   under it after them (src/world/ground.js) */
const DEEP = 0.5, DEEP_MARGIN = 0.1, TOP_CLEAR = 0.2, DIP_MAX = 1.5;
const CELL = 32;   // metres a cell of the index of the drawn ground (surfaceIndex)

/* The drawn triangles of a ground layer { flat, tris } by cells of 32 m, with the height of the ground at their points:
   src/world/ground.js lays the paving on them (groundSurf), clearSurface below compares the streets with them.
   HX, HY: half the size of the city */
function surfaceIndex({ flat: F, tris: T }, height, HX, HY) {
  const H = new Float32Array(F.length / 2);
  for (let i = 0; i < F.length; i += 2) H[i >> 1] = height(F[i], F[i + 1]);
  const n = T.length / 3, S = CELL, NX = Math.ceil(2 * HX / S) + 1, NZ = Math.ceil(2 * HY / S) + 1;
  const D = new Float32Array(n * 10), cnt = new Int32Array(NX * NZ + 1);
  for (let t = 0; t < n; t++) {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2], k = t * 10;
    const ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1];
    D[k] = ax; D[k + 1] = az; D[k + 2] = bx; D[k + 3] = bz; D[k + 4] = cx; D[k + 5] = cz;
    D[k + 6] = Math.min(ax, bx, cx); D[k + 7] = Math.min(az, bz, cz); D[k + 8] = Math.max(ax, bx, cx); D[k + 9] = Math.max(az, bz, cz);
    for (let j = Math.max(0, Math.floor((D[k + 7] + HY) / S)); j <= Math.min(NZ - 1, Math.floor((D[k + 9] + HY) / S)); j++)
      for (let i = Math.max(0, Math.floor((D[k + 6] + HX) / S)); i <= Math.min(NX - 1, Math.floor((D[k + 8] + HX) / S)); i++) cnt[j * NX + i + 1]++;
  }
  for (let c = 0; c < NX * NZ; c++) cnt[c + 1] += cnt[c];
  const idx = new Int32Array(cnt[NX * NZ]), cur = cnt.slice(0, NX * NZ);
  for (let t = 0; t < n; t++) {
    const k = t * 10;
    for (let j = Math.max(0, Math.floor((D[k + 7] + HY) / S)); j <= Math.min(NZ - 1, Math.floor((D[k + 9] + HY) / S)); j++)
      for (let i = Math.max(0, Math.floor((D[k + 6] + HX) / S)); i <= Math.min(NX - 1, Math.floor((D[k + 8] + HX) / S)); i++) idx[cur[j * NX + i]++] = t;
  }
  return { D, H, T, idx, cnt, NX, NZ, S, HX, HY };
}

/* In a hollow a base triangle can bridge 0.35 m above the terrain. Compare the actual planes of the base
   and road over their overlap: the largest height difference is at a corner of the clipped polygon, sometimes
   halfway along a long road edge. Clip in x,z carrying the excess height with each corner. A triangle clipped
   by three half-planes has at most six corners; reuse the buffers for the whole city. */
const clipA = new Float64Array(18), clipB = new Float64Array(18);
function clipEdge(src, dst, n, x, z, dx, dz) {
  let m = 0, j = n - 3, prev = dx * (src[j + 1] - z) - dz * (src[j] - x);
  for (let i = 0; i < n; i += 3) {
    const cur = dx * (src[i + 1] - z) - dz * (src[i] - x);
    if ((prev < 0) !== (cur < 0)) {
      const t = prev / (prev - cur);
      for (let k = 0; k < 3; k++) dst[m++] = src[j + k] + t * (src[i + k] - src[j + k]);
    }
    if (cur >= 0) { dst[m++] = src[i]; dst[m++] = src[i + 1]; dst[m++] = src[i + 2]; }
    j = i; prev = cur;
  }
  return m;
}
// the points of the base (vlow) lowered under the street triangle where the base stands over it
function clearSurface(surf, vlow, ax, az, ya, bx, bz, yb, cx, cz, yc) {
  const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(det) < 1e-9) return;
  const sign = Math.sign(det), gx = ((yb - ya) * (cz - az) - (yc - ya) * (bz - az)) / det;
  const gz = ((yc - ya) * (bx - ax) - (yb - ya) * (cx - ax)) / det;
  const { D, H, T, idx, cnt, NX, NZ, S, HX, HY } = surf;
  const x0 = Math.min(ax, bx, cx), z0 = Math.min(az, bz, cz), x1 = Math.max(ax, bx, cx), z1 = Math.max(az, bz, cz);
  const i0 = Math.max(0, Math.floor((x0 + HX) / S)), i1 = Math.min(NX - 1, Math.floor((x1 + HX) / S));
  const j0 = Math.max(0, Math.floor((z0 + HY) / S)), j1 = Math.min(NZ - 1, Math.floor((z1 + HY) / S));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cell = j * NX + i;
    for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
      const t = idx[q], k = t * 10;
      if (x1 < D[k + 6] || z1 < D[k + 7] || x0 > D[k + 8] || z0 > D[k + 9]) continue;
      for (let w = 0; w < 3; w++) {
        const x = D[k + 2 * w], z = D[k + 2 * w + 1];
        clipA[3 * w] = x; clipA[3 * w + 1] = z;
        clipA[3 * w + 2] = H[T[3 * t + w]] - ya - gx * (x - ax) - gz * (z - az) - (TOP_CLEAR - 0.05);
      }
      if (Math.max(clipA[2], clipA[5], clipA[8]) <= 0) continue;
      let n = clipEdge(clipA, clipB, 9, ax, az, sign * (bx - ax), sign * (bz - az));
      if (n) n = clipEdge(clipB, clipA, n, bx, bz, sign * (cx - bx), sign * (cz - bz));
      if (n) n = clipEdge(clipA, clipB, n, cx, cz, sign * (ax - cx), sign * (az - cz));
      let d = 0;
      for (let p = 2; p < n; p += 3) d = Math.max(d, clipB[p]);
      if (d <= 0 || d > DIP_MAX) continue;
      for (let w = 0; w < 3; w++) { const v = T[3 * t + w]; vlow[v] = Math.max(vlow[v], d); }
    }
  }
}

// S, patches: the ground of groundShape → (the message) => its answer
function groundWork(S, patches) {
  const { groundH, inPatch, subTrisJob } = groundShape(S, patches), held = new Map();
  // the nodes of the height grid under the box, one call each: (their index)
  const nodes = (x0, z0, x1, z1, f) => {
    const { nx, nz, s } = S;
    for (let j = Math.max(0, Math.floor((z0 - S.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((z1 - S.z0) / s)); j <= j1; j++)
      for (let i = Math.max(0, Math.floor((x0 - S.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((x1 - S.x0) / s)); i <= i1; i++) f(j * nx + i);
  };
  /* The ground layers lie within their tol of the ground (subTris: 0.35 m), so above a grid DEEP under it. A triangle
     that got as small as subTris cuts (S.mt: 3 m on the 5 m grid) can dip deeper under a sharp edge: the grid is
     lowered under it, on the nodes of the cells it touches, by what it dips deeper. → [node, metres, node, metres …] */
  function dipsOf(flat, tris) {
    const n = 8, out = [];
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2], ax = flat[2 * a], az = flat[2 * a + 1], bx = flat[2 * b], bz = flat[2 * b + 1], cx = flat[2 * c], cz = flat[2 * c + 1];
      if (Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - bx, cz - bz), Math.hypot(ax - cx, az - cz)) > S.mt + 0.01) continue;
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz); if (inPatch(x0, z0, x1, z1)) continue;
      const ha = groundH(ax, az), hb = groundH(bx, bz), hc = groundH(cx, cz); let e = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, v = j / n; e = Math.max(e, groundH(ax + (bx - ax) * u + (cx - ax) * v, az + (bz - az) * u + (cz - az) * v) - ha - (hb - ha) * u - (hc - ha) * v); }
      const d = e + DEEP_MARGIN - DEEP; if (d > 0) nodes(x0, z0, x1, z1, k => out.push(k, d));
    }
    return new Float64Array(out);
  }
  /* How much deeper the depth grids go under the streets, the sidewalks, the rails and the paved grounds. Across a street
     its ribbon is straight while the ground may arch under it (up to 1.5 m on a crowned dam): the grids are lowered there
     (dip), so that they do not hide the street, with a 0.15 m margin under it. A look at the midpoints of the sides and
     the middle of each triangle picks those that sag more than TOP_CLEAR - 0.15 under the terrain; such a triangle is cut
     into pieces no longer than a cell, and each piece lowers only the nodes under itself by its own sag. Lowered over the
     box of the whole triangle by its deepest sag, as it was, a sidewalk hundreds of metres long sagging metres under a
     bank sank the grids that much over the whole box: every hill, bank and embankment around it let the houses and the
     trees behind show through its slopes. A piece more than DIP_MAX under the ground lowers nothing: it is buried, and
     the grass over it is what is seen there.
     meshes: [{ pos, index, ox, oy, oz, asph }]; base: the drawn base ground { flat, tris }; rings: the roundabouts
     [x, z, r]; HX, HY: half the size of the city → { dip: per node of the height grid, vlow: per point of the base } */
  function sag({ meshes, base, rings, HX, HY }) {
    const H = groundH, m = 4, s = S.s, st = [], dip = new Float32Array(S.nx * S.nz), surf = base && surfaceIndex(base, H, HX, HY), vlow = surf && new Float32Array(surf.H.length);
    const nearRing = (x0, z0, x1, z1) => { for (const [x, z, r] of rings) if (x1 > x - r && x0 < x + r && z1 > z - r && z0 < z + r) return true; return false; };
    for (const { pos: A, index: I, ox, oy, oz, asph } of meshes) for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2], ax = A[a] + ox, az = A[a + 2] + oz, bx = A[b] + ox, bz = A[b + 2] + oz, cx = A[c] + ox, cz = A[c + 2] + oz;
      const x0 = Math.min(ax, bx, cx), z0 = Math.min(az, bz, cz), x1 = Math.max(ax, bx, cx), z1 = Math.max(az, bz, cz);
      const ya = A[a + 1] + oy + H(ax, az), yb = A[b + 1] + oy + H(bx, bz), yc = A[c + 1] + oy + H(cx, cz);
      // Also keep the paving and islands clear at roundabouts, as before, and the walks and the sand of Valkas iela.
      if (surf && (asph || nearRing(x0, z0, x1, z1))) clearSurface(surf, vlow, ax, az, ya, bx, bz, yb, cx, cz, yc);
      // A street can straddle a fine patch. Only skip the coarse grid adjustment after clearing the base outside it.
      if (inPatch(x0, z0, x1, z1)) continue;
      const gap = (u, v) => H(ax + (bx - ax) * u + (cx - ax) * v, az + (bz - az) * u + (cz - az) * v) - ya - (yb - ya) * u - (yc - ya) * v;
      if (Math.max(gap(0.5, 0), gap(0.5, 0.5), gap(0, 0.5), gap(1 / 3, 1 / 3)) < TOP_CLEAR - 0.15) continue;
      // pieces: x, z and the ribbon's height at their corners, halved across the longest side down to a cell
      st.length = 0; st.push(ax, az, ya, bx, bz, yb, cx, cz, yc);
      while (st.length) {
        const qy = st.pop(), qz = st.pop(), qx = st.pop(), py = st.pop(), pz = st.pop(), px = st.pop(), ry = st.pop(), rz = st.pop(), rx = st.pop();
        const l0 = (px - rx) ** 2 + (pz - rz) ** 2, l1 = (qx - px) ** 2 + (qz - pz) ** 2, l2 = (rx - qx) ** 2 + (rz - qz) ** 2, L = Math.max(l0, l1, l2);
        if (L > s * s) {
          if (L === l0) { const hx = (rx + px) / 2, hz = (rz + pz) / 2, hy = (ry + py) / 2; st.push(rx, rz, ry, hx, hz, hy, qx, qz, qy, hx, hz, hy, px, pz, py, qx, qz, qy); }
          else if (L === l1) { const hx = (px + qx) / 2, hz = (pz + qz) / 2, hy = (py + qy) / 2; st.push(px, pz, py, hx, hz, hy, rx, rz, ry, hx, hz, hy, qx, qz, qy, rx, rz, ry); }
          else { const hx = (qx + rx) / 2, hz = (qz + rz) / 2, hy = (qy + ry) / 2; st.push(qx, qz, qy, hx, hz, hy, px, pz, py, hx, hz, hy, rx, rz, ry, px, pz, py); }
          continue;
        }
        let d = 0; for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { const u = i / m, v = j / m;
          d = Math.max(d, H(rx + (px - rx) * u + (qx - rx) * v, rz + (pz - rz) * u + (qz - rz) * v) - ry - (py - ry) * u - (qy - ry) * v); }
        d += 0.15 - TOP_CLEAR; if (d > 0 && d <= DIP_MAX) nodes(Math.min(rx, px, qx), Math.min(rz, pz, qz), Math.max(rx, px, qx), Math.max(rz, pz, qz), k => { if (dip[k] < d) dip[k] = d; });
      }
    }
    return { dip, vlow };
  }
  const whole = (job, dips) => { const { flat, tris } = job.out; return { flat, tris, dip: dips ? dipsOf(flat, tris) : null }; };
  function rim({ flat, tris, rings, tol, dips, soft }) {
    const r = rings ? ringRim(rings, soft) : softRim(flat, tris, soft); if (!r) return null;
    const job = subTrisJob(r.flat, r.tris, tol), n0 = r.t.length; while (!job.run(1e9));
    const up = job.parents(n0), t = new Float32Array(job.out.flat.length >> 1); t.set(r.t);
    for (let i = n0; i < t.length; i++) t[i] = (t[up[2 * (i - n0)]] + t[up[2 * (i - n0) + 1]]) / 2;
    return { ...whole(job, dips), t };
  }
  const DO = {
    cut: ({ parts }) => parts.map(({ flat, tris, tol, dips, soft }) => { const job = subTrisJob(flat, tris, tol); while (!job.run(1e9)); const out = whole(job, dips); if (soft) out.rim = rim({ ...out, tol, dips, soft }); return out; }),
    rim: m => ({ rim: rim(m) }),
    band: ({ key, flat, tris, tol, closer, lines }) => { const job = subTrisJob(flat, tris, tol, closer); job.cut(Infinity); held.set(key, { job, lines }); return { marks: lines.map(z => job.marks(z)) }; },
    close: ({ key, marks }) => { const { job, lines } = held.get(key); held.delete(key); lines.forEach((z, i) => job.mark(z, marks[i])); job.close(Infinity); return whole(job, true); },
    dips: ({ flat, tris }) => ({ dip: dipsOf(flat, tris) }),
    sag,
  };
  return m => DO[m.do](m);
}

export { DEEP, TOP_CLEAR, groundWork, surfaceIndex };
