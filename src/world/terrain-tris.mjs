/* The heights of the ground and the cutting of what lies on it, apart from three and from the page: the page
   (src/world/terrain.js) and its helpers beside the page (src/world/ground-worker.mjs) work the same ground out through
   this module, so a triangle cut in either is the same to the last bit.

   groundShape(S, PATCHES): S is the ground — the height grid (q: decimetres, nx × nz nodes a step s apart from x0, z0;
   ref: the zero level), the fine detail det (src/world/terrain-code.mjs detailTiles, with the amplitudes of its tiles:
   amp, sb, nsx, nsz) or null, and the smallest triangles mt and dmt; PATCHES are the fine patches over it (setPatch in
   src/world/terrain.js). Both are read as they are at each call: the page fills them while it lays the ground out. */
import { detailAt } from './terrain-code.mjs';

/* The cells of PCELL metres any fine patch touches: the height of every point of the city asked each of the ten patches
   whether it lies in it, and outside them (all but 1 % of the city) the answer is no. */
const PCELL = 64;

function groundShape(S, PATCHES) {
  let mask = null, masked = -1, mx0 = 0, mz0 = 0, mnx = 0, mnz = 0;
  function maskPatches() {
    masked = PATCHES.length; if (!masked) return;
    mx0 = Math.min(...PATCHES.map(P => P.bb[0])); mz0 = Math.min(...PATCHES.map(P => P.bb[1]));
    mnx = Math.floor((Math.max(...PATCHES.map(P => P.bb[2])) - mx0) / PCELL) + 1; mnz = Math.floor((Math.max(...PATCHES.map(P => P.bb[3])) - mz0) / PCELL) + 1; mask = new Uint8Array(mnx * mnz);
    for (const { bb } of PATCHES) for (let j = Math.floor((bb[1] - mz0) / PCELL); j <= Math.floor((bb[3] - mz0) / PCELL); j++) for (let i = Math.floor((bb[0] - mx0) / PCELL); i <= Math.floor((bb[2] - mx0) / PCELL); i++) mask[j * mnx + i] = 1;
  }
  function gridH(x, z) {   // the height grid alone, without the fine patch
    const nx = S.nx, q = S.q; let gx = (x - S.x0) / S.s, gz = (z - S.z0) / S.s;
    gx = gx < 0 ? 0 : gx > nx - 1.001 ? nx - 1.001 : gx; gz = gz < 0 ? 0 : gz > S.nz - 1.001 ? S.nz - 1.001 : gz;
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i, a = q[k], b = q[k + 1], c = q[k + nx], d = q[k + nx + 1];
    return ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) * 0.1 - S.ref;
  }
  // the grid and the detail, without the fine patches
  const baseH = (x, z) => S.det ? gridH(x, z) + detailAt(S.det, x, z) : gridH(x, z);
  function patchOne(P, x, z) {
    const gx = (x - P.x0) / P.s, gz = (z - P.z0) / P.s; if (gx < 0 || gz < 0 || gx >= P.nx - 1.001 || gz >= P.nz - 1.001) return 0;
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * P.nx + i, d = P.d;
    return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fz) + (d[k + P.nx] * (1 - fx) + d[k + P.nx + 1] * fx) * fz;
  }
  function patchAt(x, z) {
    if (masked !== PATCHES.length) maskPatches();
    const i = Math.floor((x - mx0) / PCELL), j = Math.floor((z - mz0) / PCELL); if (!(i >= 0 && j >= 0 && i < mnx && j < mnz) || !mask[j * mnx + i]) return 0;
    let h = 0; for (let k = 0; k < PATCHES.length; k++) h += patchOne(PATCHES[k], x, z); return h;
  }
  // the same bilinear height as the shaders, from the same decimetres (and the same steps of the detail)
  const groundH = (x, z) => PATCHES.length ? baseH(x, z) + patchAt(x, z) : baseH(x, z);
  // what is finer than the grid: the detail and the patches
  const fineH = (x, z) => (S.det ? detailAt(S.det, x, z) : 0) + (PATCHES.length ? patchAt(x, z) : 0);
  /* the largest value of the tiles of the fine detail in the box, 0 where it has none (superblocks of 8 × 8 blocks
     first, each with the largest value of its tiles: most of a long side's box is empty) */
  function detAmp(x0, z0, x1, z1) {
    const D = S.det; if (!D) return 0;
    const m = D.b * D.s, bi0 = Math.max(0, Math.floor((x0 - D.x0) / m)), bi1 = Math.min(D.nbx - 1, Math.floor((x1 - D.x0) / m)), bj0 = Math.max(0, Math.floor((z0 - D.z0) / m)), bj1 = Math.min(D.nbz - 1, Math.floor((z1 - D.z0) / m));
    let a = 0;
    for (let sj = bj0 >> 3; sj <= bj1 >> 3; sj++) for (let si = bi0 >> 3; si <= bi1 >> 3; si++) {
      const sa = D.sb[sj * D.nsx + si]; if (sa <= a) continue;
      if (bi0 <= si << 3 && bi1 >= (si << 3) + 7 && bj0 <= sj << 3 && bj1 >= (sj << 3) + 7) { a = sa; continue; }   // the whole superblock in the box
      for (let bj = Math.max(bj0, sj << 3); bj <= Math.min(bj1, (sj << 3) + 7); bj++) for (let bi = Math.max(bi0, si << 3); bi <= Math.min(bi1, (si << 3) + 7); bi++) { const id = D.idx[bj * D.nbx + bi]; if (id && D.amp[id - 1] > a) a = D.amp[id - 1]; }
    }
    return a;
  }
  const detIn = (x0, z0, x1, z1) => detAmp(x0, z0, x1, z1) > 0;   // whether the fine detail has a tile in the box
  // the smallest triangle subTris cuts in the fine patches over the box: 1.5 m, or less where a patch asks for it (mt: a
  // step it draws sharper than that, src/world/underpass.js)
  function patchMt(x0, z0, x1, z1) { let m = 1.5; for (const P of PATCHES) if (P.mt && x1 >= P.bb[0] && x0 <= P.bb[2] && z1 >= P.bb[1] && z0 <= P.bb[3]) m = Math.min(m, P.mt); return m; }
  function inPatch(x0, z0, x1, z1) { for (let k = 0; k < PATCHES.length; k++) { const b = PATCHES[k].bb; if (x1 >= b[0] && x0 <= b[2] && z1 >= b[1] && z0 <= b[3]) return true; } return false; }

  /* The largest gap between the ground and the straight line from (ax, az) at height ha to (bx, bz) at hb, looked at until
     it passes tol. Along the line the gap is a parabola between the points where it crosses the lines of the height grid:
     from the ends and the middle of each piece its peak is exact. Where the line passes tiles of the fine detail, the
     grid alone answers first, give or take the largest value of those tiles (detAmp; half of the tiles stay within 10 cm):
     only a line it leaves in doubt walks the lines of the 1 m lattice (the 5 m lines are among them) — walked every time,
     the lattice took most of the time the ground took to build. In the fine patch: a look every half metre. Its midpoint
     is looked at first. */
  function lineGap(ax, az, bx, bz, ha, hb, tol) {
    const dx = bx - ax, dz = bz - az, dh = hb - ha, x0 = Math.min(ax, bx), z0 = Math.min(az, bz), x1 = Math.max(ax, bx), z1 = Math.max(az, bz);
    if (inPatch(x0, z0, x1, z1)) {
      const n = 2 * Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.min(...PATCHES.map(P => P.s)))); let e = Math.abs(groundH(ax + dx / 2, az + dz / 2) - ha - dh / 2);
      for (let k = 1; k < n && e <= tol; k++) { const t = k / n; e = Math.max(e, Math.abs(groundH(ax + dx * t, az + dz * t) - ha - dh * t)); }
      return e;
    }
    const a = detAmp(x0, z0, x1, z1);
    if (!a) return walk(false, S.s, S.x0, S.z0, ax, az, dx, dz, ha, dh, tol);
    const eg = walk(false, S.s, S.x0, S.z0, ax, az, dx, dz, ha, dh, tol + a);   // the detail moves the gap by a at most
    if (eg > tol + a || eg + a <= tol) return eg > tol + a ? eg - a : eg;
    const D = S.det; return walk(true, D.s, D.x0, D.z0, ax, az, dx, dz, ha, dh, tol);
  }
  // along the line over the lines of a lattice (step st from X0, Z0): the grid alone, or with the fine detail (fine)
  function walk(fine, st, X0, Z0, ax, az, dx, dz, ha, dh, tol) {
    const D = S.det, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, wx = Math.abs(dx) > 1e-9, wz = Math.abs(dz) > 1e-9;
    let gx = dx > 0 ? Math.floor((ax - X0) / st) + 1 : Math.ceil((ax - X0) / st) - 1, gz = dz > 0 ? Math.floor((az - Z0) / st) + 1 : Math.ceil((az - Z0) / st) - 1;
    const gap = t => { const x = ax + dx * t, z = az + dz * t; return (fine ? gridH(x, z) + detailAt(D, x, z) : gridH(x, z)) - ha - dh * t; };
    let t0 = 0, f0 = gap(0), e = Math.max(Math.abs(f0), Math.abs(gap(0.5)));
    while (t0 < 1 && e <= tol) {
      const tx = wx ? (X0 + gx * st - ax) / dx : 2, tz = wz ? (Z0 + gz * st - az) / dz : 2, t1 = Math.min(tx, tz, 1);
      if (t1 > t0 + 1e-9) {
        const f1 = gap(t1), fm = gap((t0 + t1) / 2), C = 2 * (f0 + f1 - 2 * fm), B = f1 - f0 - C, u = C !== 0 ? -B / (2 * C) : -1;
        e = Math.max(e, Math.abs(f1), Math.abs(fm), u > 0 && u < 1 ? Math.abs(f0 + B * u + C * u * u) : 0); t0 = t1; f0 = f1;
      }
      // the end reached: a last piece shorter than 1e-9 of the line (t0 = 1 − 2e-14 after the crossings) moved neither t0
      // nor the next lines, and the loop never ended (met on the 5 m grid, never on the 20 m one)
      if (t1 >= 1) break;
      if (tx <= t1) gx += sx; if (tz <= t1) gz += sz;
    }
    return e;
  }

  /* Triangles split along their longest side until they lie on the ground to within tol metres (or get small). Inside a
     cell of the height grid the gap between the bilinear ground and the plane of a triangle is a saddle with no peak of
     its own, so it peaks on a node of the grid or on a side: the test takes every node inside the triangle (and every node
     of the fine patch where it is in) and the whole of each side, and is exact. The midpoints of the sides alone missed
     hills inside big triangles (the base ground ran up to 4.5 m under them) and split flat ground on noise. A side keeps
     its middle point and its error, as the triangles on both sides of it and the halves of a split ask for them again:
     the new points are shared between the two triangles of a split side, and a side left whole lies on the ground to
     within tol all along, so the points the triangle beyond it adds on it open no crack wider than that.
     A job is done in two parts, both in steps, so that the page can answer in between: cut(n) splits n more triangles and
     close(n) joins n more (the conformity pass, below); each tells whether it is through. run(n) does both. The result
     is then in out: { flat: Float64Array of x, z, tris: Uint32Array }. A big mesh can be cut in bands side by side
     (src/world/ground-work.mjs): between the two parts each band takes over from its neighbours which sides on the
     line between them they have split (marks, mark), and the result is the one of the whole mesh.
     parents(n0) says what the points it added lie between: a value given with the first ones goes on over them.
     closer: [x, z, r, t] — within r metres of (x, z) the triangles lie on the ground to within t instead (the town inside
     the fortress, whose paving shows what grass hides), or null. */
  function subTrisJob(flat, tris, tol, closer = null) {
    // the tolerance over a box
    const tolIn = (x0, z0, x1, z1) => { if (!closer) return tol; const dx = Math.max(x0 - closer[0], 0, closer[0] - x1), dz = Math.max(z0 - closer[1], 0, closer[1] - z1); return dx * dx + dz * dz < closer[2] * closer[2] ? closer[3] : tol; };
    let lim = tol;   // of the triangle looked at
    const q = S.q, nx = S.nx, nz = S.nz, G = S.s, X0 = S.x0, Z0 = S.z0, ref = S.ref, D = S.det, DM = D ? D.b * D.s : 1;
    let F = new Float64Array(Math.max(64, 4 * flat.length)), H = new Float64Array(F.length >> 1).fill(NaN), nv = flat.length >> 1;   // the points and their heights
    F.set(flat);
    const hAt = i => { let h = H[i]; if (h !== h) h = H[i] = groundH(F[2 * i], F[2 * i + 1]); return h; };
    /* the sides met so far, in an open hash of the pair of their ends: the middle point (or -1) and the error (or -1) */
    let cap = 1 << 10, tab = new Int32Array(cap).fill(-1), ns = 0, SL = new Int32Array(cap >> 1), SU = new Int32Array(cap >> 1), SM = new Int32Array(cap >> 1), SE = new Float64Array(cap >> 1);
    const at = (lo, hi) => { let k = (Math.imul(lo, 0x9E3779B1) ^ Math.imul(hi, 0x85EBCA6B)) >>> 0; k = (k ^ k >>> 15) & cap - 1; for (;;) { const i = tab[k]; if (i < 0 || SL[i] === lo && SU[i] === hi) return k; k = k + 1 & cap - 1; } };
    const slot = (a, b) => {
      const lo = a < b ? a : b, hi = a < b ? b : a; let k = at(lo, hi); if (tab[k] >= 0) return tab[k];
      if (ns === cap >> 1) {
        cap *= 2; tab = new Int32Array(cap).fill(-1); const grow = (A, T) => { const B = new T(cap >> 1); B.set(A); return B; };
        SL = grow(SL, Int32Array); SU = grow(SU, Int32Array); SM = grow(SM, Int32Array); SE = grow(SE, Float64Array);
        for (let i = 0; i < ns; i++) tab[at(SL[i], SU[i])] = i; k = at(lo, hi);
      }
      tab[k] = ns; SL[ns] = lo; SU[ns] = hi; SM[ns] = -1; SE[ns] = -1; return ns++;
    };
    const split = (a, b) => {
      const i = slot(a, b); if (SM[i] >= 0) return SM[i];
      if (2 * nv === F.length) { const F2 = new Float64Array(4 * nv), H2 = new Float64Array(2 * nv).fill(NaN); F2.set(F); H2.set(H); F = F2; H = H2; }
      F[2 * nv] = (F[2 * a] + F[2 * b]) / 2; F[2 * nv + 1] = (F[2 * a + 1] + F[2 * b + 1]) / 2; return SM[i] = nv++;
    };
    const sideOff = (a, b) => { const i = slot(a, b), ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], t = closer ? tolIn(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)) : tol; if (SE[i] < 0) SE[i] = lineGap(ax, az, bx, bz, hAt(a), hAt(b), t); return SE[i] > t; };
    // where the row z leaves the triangle on the left (lr 1) and on the right (lr -1)
    const cut = (z, px, pz, qx, qz, lr) => z < Math.min(pz, qz) || z > Math.max(pz, qz) ? lr * Infinity : pz === qz ? (lr < 0 ? Math.max(px, qx) : Math.min(px, qx)) : px + (qx - px) * (z - pz) / (qz - pz);
    const left = (z, ax, az, bx, bz, cx, cz) => Math.min(cut(z, ax, az, bx, bz, 1), cut(z, bx, bz, cx, cz, 1), cut(z, cx, cz, ax, az, 1));
    const right = (z, ax, az, bx, bz, cx, cz) => Math.max(cut(z, ax, az, bx, bz, -1), cut(z, bx, bz, cx, cz, -1), cut(z, cx, cz, ax, az, -1));
    // whether a node of a grid (origin x0, z0, step s, nx × nz nodes) inside triangle abc lies further than tol from its
    // plane h = ha + gx (x - ax) + gz (z - az); the ground at a node: of the coarse grid itself, or worked out (whole)
    const nodesOff = (a, b, c, x0, z0, s, gnx, gnz, whole) => {
      const ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1], ha = hAt(a), hb = hAt(b), hc = hAt(c);
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) return false;
      const gx = ((hb - ha) * (cz - az) - (hc - ha) * (bz - az)) / det, gz = ((hc - ha) * (bx - ax) - (hb - ha) * (cx - ax)) / det;
      for (let j = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / s)), je = Math.min(gnz - 1, Math.floor((Math.max(az, bz, cz) - z0) / s)); j <= je; j++) {
        const z = z0 + j * s, xl = left(z, ax, az, bx, bz, cx, cz), xr = right(z, ax, az, bx, bz, cx, cz);
        for (let i = Math.max(0, Math.ceil((xl - x0) / s)), ie = Math.min(gnx - 1, Math.floor((xr - x0) / s)); i <= ie; i++) if (Math.abs((whole ? groundH(x0 + i * s, z) : q[j * nx + i] * 0.1 - ref) - ha - gx * (x0 + i * s - ax) - gz * (z - az)) > lim) return true;
      }
      return false;
    };
    /* the nodes of the fine detail inside the triangle (in a cell of its 1 m lattice the ground is bilinear too, the gap a
       saddle): only in the blocks that have a tile, and only where the grid can be off the plane there by more than tol
       less the largest value of the tile (the grid minus a plane is bilinear in each of its cells: its extremes over the
       cells round the block are on their corners). The blocks first, a row of them at a time; the lines of the lattice
       are cut with the triangle only where a block of the row is in doubt */
    let doubt = new Uint8Array(64), devs = new Float64Array(64);
    const detOff = (a, b, c) => {
      const ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1], ha = hAt(a), hb = hAt(b), hc = hAt(c);
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) return false;
      const gx = ((hb - ha) * (cz - az) - (hc - ha) * (bz - az)) / det, gz = ((hc - ha) * (bx - ax) - (hb - ha) * (cx - ax)) / det;
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
      const bi0 = Math.max(0, Math.floor((x0 - D.x0) / DM)), bi1 = Math.min(D.nbx - 1, Math.floor((x1 - D.x0) / DM)), nb = bi1 - bi0 + 1, idx = D.idx, amp = D.amp, t = D.t, ds = D.s, db = D.b;
      if (nb > doubt.length) doubt = new Uint8Array(2 * nb);
      for (let bj = Math.max(0, Math.floor((z0 - D.z0) / DM)), bj1 = Math.min(D.nbz - 1, Math.floor((z1 - D.z0) / DM)); bj <= bj1; bj++) {
        const BZ = D.z0 + bj * DM, j0 = Math.max(0, Math.floor((BZ - Z0) / G)), je = Math.min(nz - 1, Math.ceil((BZ + DM - Z0) / G)); let any = false;
        // how far the grid is off the plane at most, by columns of its nodes: the blocks share the nodes between them
        const c0 = Math.max(0, Math.floor((D.x0 + bi0 * DM - X0) / G)), c1 = Math.min(nx - 1, Math.ceil((D.x0 + (bi1 + 1) * DM - X0) / G));
        if (c1 - c0 >= devs.length) devs = new Float64Array(2 * (c1 - c0 + 1));
        for (let i = c0; i <= c1; i++) { const h = ref + ha + gx * (X0 + i * G - ax); let e = 0; for (let j = j0; j <= je; j++) { const v = Math.abs(q[j * nx + i] * 0.1 - h - gz * (Z0 + j * G - az)); if (v > e) e = v; } devs[i - c0] = e; }
        for (let n = 0; n < nb; n++) {
          const id = idx[bj * D.nbx + bi0 + n]; doubt[n] = 0; if (!id) continue;
          const BX = D.x0 + (bi0 + n) * DM, room = lim - amp[id - 1] - 1e-9;
          for (let i = Math.max(0, Math.floor((BX - X0) / G)), ie = Math.min(nx - 1, Math.ceil((BX + DM - X0) / G)); i <= ie; i++) if (devs[i - c0] > room) { doubt[n] = 1; any = true; break; }
        }
        if (!any) continue;
        for (let j = 0; j < db; j++) {
          const z = BZ + j * ds; if (z < z0 || z > z1) continue;
          const xl = left(z, ax, az, bx, bz, cx, cz), xr = right(z, ax, az, bx, bz, cx, cz), hz = gz * (z - az);
          let gj = (z - Z0) / G; gj = gj < 0 ? 0 : gj > nz - 1.001 ? nz - 1.001 : gj; const jg = Math.floor(gj), fz = gj - jg, k0 = jg * nx;
          for (let n = 0; n < nb; n++) {
            if (!doubt[n]) continue; const BX = D.x0 + (bi0 + n) * DM, o = (idx[bj * D.nbx + bi0 + n] - 1) * D.a * D.a + j * D.a;
            // baseH at the nodes of the lattice, the same sums: the detail there is the value of the node itself
            for (let i = Math.max(0, Math.ceil((xl - BX) / ds)), ie = Math.min(db - 1, Math.floor((xr - BX) / ds)); i <= ie; i++) {
              const x = BX + i * ds; let gi = (x - X0) / G; gi = gi < 0 ? 0 : gi > nx - 1.001 ? nx - 1.001 : gi;
              const ig = Math.floor(gi), fx = gi - ig, k = k0 + ig, h1 = q[k], h2 = q[k + 1], h3 = q[k + nx], h4 = q[k + nx + 1];
              if (Math.abs(((h1 + (h2 - h1) * fx) * (1 - fz) + (h3 + (h4 - h3) * fx) * fz) * 0.1 - ref + t[o + i] * D.q - (ha + gx * (x - ax) + hz)) > lim) return true;
            }
          }
        }
      }
      return false;
    };
    const off = (a, b, c, fine) => sideOff(a, b) || sideOff(b, c) || sideOff(c, a) || nodesOff(a, b, c, X0, Z0, G, nx, nz, fine) || (fine ? PATCHES.some(P => nodesOff(a, b, c, P.x0, P.z0, P.s, P.nx, P.nz, true)) : !!D && detOff(a, b, c));
    // the triangles to look at, three points and the depth each, the last first; the ones that lie on the ground
    let st = new Int32Array(Math.max(1024, 2 * tris.length)), sp = 0, T = new Uint32Array(Math.max(1024, 4 * tris.length)), nt = 0;
    const push = (a, b, c, d) => { if (sp + 4 > st.length) { const s2 = new Int32Array(2 * st.length); s2.set(st); st = s2; } st[sp] = a; st[sp + 1] = b; st[sp + 2] = c; st[sp + 3] = d; sp += 4; };
    for (let t = 0; t < tris.length; t += 3) push(tris[t], tris[t + 1], tris[t + 2], 0);
    /* Conformity pass: a side one triangle bisected may be left whole by the triangle beyond it (that side lay on the
       ground to within tol, so it was never split there). The two then meet in a T-junction: the whole side sags up to
       tol below the midpoint the split side carries, and from a low camera that sag opens a sub-pixel crack through
       which the layer below shows as a pale streak on the slope. Give every whole side the midpoint its neighbour
       already carries (a "green" split, no new points); the children inherit the remaining marked sides, so three
       marked sides refine to four triangles. Sides created here are halves or interior diagonals nobody else carries
       whole, so one pass suffices. */
    let O = null, no = 0;
    const mid = (u, v) => { const i = tab[at(u < v ? u : v, u < v ? v : u)]; return i < 0 ? -1 : SM[i]; };
    const emit = (a, b, c) => {
      let m = mid(a, b); if (m >= 0 && m !== a && m !== b && m !== c) { emit(a, m, c); emit(m, b, c); return; }
      m = mid(b, c); if (m >= 0 && m !== a && m !== b && m !== c) { emit(a, b, m); emit(a, m, c); return; }
      m = mid(c, a); if (m >= 0 && m !== a && m !== b && m !== c) { emit(a, b, m); emit(m, b, c); return; }
      if (no + 3 > O.length) { const o2 = new Uint32Array(2 * O.length); o2.set(O); O = o2; }
      O[no] = a; O[no + 1] = b; O[no + 2] = c; no += 3;
    };
    let green = 0;
    const job = {
      out: null,
      cut(n) {
        while (sp && n-- > 0) {
          sp -= 4; const a = st[sp], b = st[sp + 1], c = st[sp + 2], d = st[sp + 3], ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1];
          const lab = Math.hypot(bx - ax, bz - az), lbc = Math.hypot(cx - bx, cz - bz), lca = Math.hypot(ax - cx, az - cz), lm = Math.max(lab, lbc, lca);
          const tx0 = Math.min(ax, bx, cx), tz0 = Math.min(az, bz, cz), tx1 = Math.max(ax, bx, cx), tz1 = Math.max(az, bz, cz), fine = inPatch(tx0, tz0, tx1, tz1);
          const mn = fine ? patchMt(tx0, tz0, tx1, tz1) : lm <= S.mt && D && detIn(tx0, tz0, tx1, tz1) ? S.dmt : S.mt, dm = fine ? 24 : 22;
          if (lm > mn && d < dm && (lm > 400 || (lim = tolIn(tx0, tz0, tx1, tz1), off(a, b, c, fine)))) {
            if (lab === lm) { const m = split(a, b); push(a, m, c, d + 1); push(m, b, c, d + 1); }
            else if (lbc === lm) { const m = split(b, c); push(a, b, m, d + 1); push(a, m, c, d + 1); }
            else { const m = split(c, a); push(a, b, m, d + 1); push(m, b, c, d + 1); }
          } else {
            if (nt + 3 > T.length) { const t2 = new Uint32Array(2 * T.length); t2.set(T); T = t2; }
            T[nt] = a; T[nt + 1] = b; T[nt + 2] = c; nt += 3;
          }
        }
        return !sp;
      },
      // the sides along the line z that were split: the x of their two ends, one after another
      marks(z) { const o = []; for (let i = 0; i < ns; i++) if (SM[i] >= 0 && F[2 * SL[i] + 1] === z && F[2 * SU[i] + 1] === z) o.push(F[2 * SL[i]], F[2 * SU[i]]); return new Float64Array(o); },
      // the sides along the line z that the band beyond it split: split here too, the long ones first (their halves follow)
      mark(z, list) {
        const at = new Map(), order = []; for (let i = 0; i < nv; i++) if (F[2 * i + 1] === z) at.set(F[2 * i], i);
        for (let i = 0; i < list.length; i += 2) order.push(i);
        for (const i of order.sort((i, j) => Math.abs(list[j + 1] - list[j]) - Math.abs(list[i + 1] - list[i]))) { const a = at.get(list[i]), b = at.get(list[i + 1]); if (a === undefined || b === undefined) continue; const m = split(a, b); at.set(F[2 * m], m); }
      },
      close(n) {
        if (!O) O = new Uint32Array(Math.max(16, nt + (nt >> 2)));
        while (green < nt && n-- > 0) { emit(T[green], T[green + 1], T[green + 2]); green += 3; }
        if (green < nt) return false;
        job.out = { flat: F.slice(0, 2 * nv), tris: O.slice(0, no) }; return true;
      },
      run: n => job.cut(n) && job.close(n),
      // of the points added after the first n0: the two each lies halfway between (made before it), one pair after another
      parents(n0) { const o = new Int32Array(2 * (nv - n0)); for (let i = 0; i < ns; i++) if (SM[i] >= 0) { o[2 * (SM[i] - n0)] = SL[i]; o[2 * (SM[i] - n0) + 1] = SU[i]; } return o; },
    };
    return job;
  }
  return { gridH, baseH, groundH, fineH, detAmp, detIn, inPatch, patchMt, lineGap, subTrisJob };
}

export { groundShape };
