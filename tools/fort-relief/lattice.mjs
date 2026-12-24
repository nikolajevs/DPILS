/* The surface of the ground on a lattice of 0.5 m, out of the points of the lidar.

   A node takes the plane that most of the points round it lie on (weights that fall with the distance and with the
   distance from the plane, over again three times): the noise of the points goes, and at the edge of a rampart, where two
   slopes meet, one of them wins instead of a rounding between the two. A point behind a wall, seen from the node, is not
   asked: the terreplein does not run down to the foot of the wall that holds it. */
const R1 = 3, R2 = 4.5, R3 = 7;

// points [x, z, h, class, …] sorted by cells of 1 m: near(x, z, r, f) calls f(k) for those of the cells within r of (x, z), k their place in P
function indexed(A) {
  const n = A.length / 4; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < 4 * n; i += 4) { x0 = Math.min(x0, A[i]); x1 = Math.max(x1, A[i]); z0 = Math.min(z0, A[i + 1]); z1 = Math.max(z1, A[i + 1]); }
  x0 = Math.floor(x0); z0 = Math.floor(z0); const NX = Math.floor(x1) - x0 + 1, NZ = Math.floor(z1) - z0 + 1, off = new Int32Array(NX * NZ + 1), cell = new Int32Array(n);
  for (let i = 0; i < n; i++) { const c = (Math.floor(A[4 * i + 1]) - z0) * NX + Math.floor(A[4 * i]) - x0; cell[i] = c; off[c + 1]++; }
  for (let c = 0; c < NX * NZ; c++) off[c + 1] += off[c];
  const P = new Float32Array(4 * n), at = off.slice(0, NX * NZ); for (let i = 0; i < n; i++) { const k = 4 * at[cell[i]]++; P[k] = A[4 * i]; P[k + 1] = A[4 * i + 1]; P[k + 2] = A[4 * i + 2]; P[k + 3] = A[4 * i + 3]; }
  const near = (x, z, r, f) => { const i0 = Math.max(0, Math.floor(x - r) - x0), i1 = Math.min(NX - 1, Math.floor(x + r) - x0); if (i1 < i0) return; for (let j = Math.max(0, Math.floor(z - r) - z0); j <= Math.min(NZ - 1, Math.floor(z + r) - z0); j++) for (let k = off[j * NX + i0], e = off[j * NX + i1 + 1]; k < e; k++) f(4 * k); };
  return { P, n, near };
}

// the segments of the walls [x1, z1, x2, z2], by cells of 2 m: what is within 2.5 m of a cell
function wallGrid(walls, r = 2.5) {
  const cells = new Map(), key = (i, j) => i * 65536 + j;
  for (const w of walls) for (let i = Math.floor((Math.min(w[0], w[2]) - r) / 2); i <= Math.floor((Math.max(w[0], w[2]) + r) / 2); i++) for (let j = Math.floor((Math.min(w[1], w[3]) - r) / 2); j <= Math.floor((Math.max(w[1], w[3]) + r) / 2); j++) {
    const cx = i * 2 + 1, cz = j * 2 + 1, dx = w[2] - w[0], dz = w[3] - w[1], t = Math.max(0, Math.min(1, ((cx - w[0]) * dx + (cz - w[1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(w[0] + dx * t - cx, w[1] + dz * t - cz) > r + 1.5) continue; const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(w);
  }
  return (x, z) => cells.get(key(Math.floor(x / 2), Math.floor(z / 2)));
}
const crosses = (w, ax, az, bx, bz) => {
  const dx = w[2] - w[0], dz = w[3] - w[1], s1 = dx * (az - w[1]) - dz * (ax - w[0]), s2 = dx * (bz - w[1]) - dz * (bx - w[0]); if ((s1 > 0) === (s2 > 0)) return false;
  const ex = bx - ax, ez = bz - az; return (ex * (w[1] - az) - ez * (w[0] - ax) > 0) !== (ex * (w[3] - az) - ez * (w[2] - ax) > 0);
};
const segD = (w, x, z) => { const dx = w[2] - w[0], dz = w[3] - w[1], t = Math.max(0, Math.min(1, ((x - w[0]) * dx + (z - w[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(w[0] + dx * t - x, w[1] + dz * t - z); };

/* the height at (x, z), as seen from (x + ex, z + ez) — a step off a wall for a node that stands on it; NaN where there are
   no points */
const QX = new Float64Array(4096), QZ = new Float64Array(4096), QH = new Float64Array(4096), QW = new Float64Array(4096);
function heightAt(pts, near, x, z, ex = 0, ez = 0) {
  const P = pts.P, ws = near(x, z), sx = x + ex, sz = z + ez; let n = 0;
  for (const r of [R1, R2, R3]) {
    n = 0; const r2 = r * r;
    pts.near(x, z, r, k => { if (n >= 4096) return; const dx = P[k] - x, dz = P[k + 1] - z; if (dx * dx + dz * dz > r2) return;
      if (ws) for (const w of ws) if (crosses(w, sx, sz, P[k], P[k + 1])) return; QX[n] = dx; QZ[n] = dz; QH[n] = P[k + 2]; QW[n] = Math.exp(-(dx * dx + dz * dz) * 4.5 / r2); n++; });
    if (n >= 7) break;
  }
  if (n < 3) return NaN;
  let a = 0, b = 0, c = 0;
  for (let it = 0; it < 5; it++) {
    const sg = it < 2 ? 0.45 : it === 2 ? 0.25 : 0.14; let w0 = 0, wx = 0, wz = 0, wh = 0, xx = 0, xz = 0, zz = 0, xh = 0, zh = 0;
    for (let i = 0; i < n; i++) { let w = QW[i]; if (it) { const r = (QH[i] - a - b * QX[i] - c * QZ[i]) / sg; w /= 1 + r * r * r * r; } const X = QX[i], Z = QZ[i], H = QH[i];
      w0 += w; wx += w * X; wz += w * Z; wh += w * H; xx += w * X * X; xz += w * X * Z; zz += w * Z * Z; xh += w * X * H; zh += w * Z * H; }
    if (w0 < 1e-6) break;
    const mx = wx / w0, mz = wz / w0, mh = wh / w0, A = xx / w0 - mx * mx + 0.004, B = xz / w0 - mx * mz, D = zz / w0 - mz * mz + 0.004, E = xh / w0 - mx * mh, F = zh / w0 - mz * mh, det = A * D - B * B;
    b = (E * D - F * B) / det; c = (F * A - E * B) / det; a = mh - b * mx - c * mz;
  }
  // a slope laid over points all to one side reaches no further than they do
  let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { if (QH[i] < lo) lo = QH[i]; if (QH[i] > hi) hi = QH[i]; } return Math.max(lo - 0.3, Math.min(hi + 0.3, a));
}

/* G: { X0, Z0, W, H, st } the lattice, on(i, j) the nodes wanted → Float32Array of heights, NaN filled from around */
function lattice(pts, walls, G, on) {
  const near = wallGrid(walls), out = new Float32Array(G.W * G.H).fill(NaN);
  for (let j = 0; j < G.H; j++) for (let i = 0; i < G.W; i++) if (on(i, j)) out[j * G.W + i] = heightAt(pts, near, G.X0 + i * G.st, G.Z0 + j * G.st);
  // holes (under a bridge, under trees on a slope): the mean of the nodes round them, from the edge inwards, then smoothed
  const hole = []; for (let j = 1; j < G.H - 1; j++) for (let i = 1; i < G.W - 1; i++) if (on(i, j) && Number.isNaN(out[j * G.W + i])) hole.push(j * G.W + i);
  let left = hole.slice(); for (let it = 0; it < 400 && left.length; it++) { const put = [], next = []; for (const k of left) { let s = 0, n = 0; for (const q of [k - 1, k + 1, k - G.W, k + G.W]) if (!Number.isNaN(out[q])) { s += out[q]; n++; } if (n) put.push(k, s / n); else next.push(k); } for (let q = 0; q < put.length; q += 2) out[put[q]] = put[q + 1]; left = next; }
  for (let it = 0; it < 200; it++) for (const k of hole) { let s = 0, n = 0; for (const q of [k - 1, k + 1, k - G.W, k + G.W]) if (!Number.isNaN(out[q])) { s += out[q]; n++; } if (n) out[k] = s / n; }
  return { h: out, holes: hole.length, near };
}

export { crosses, heightAt, indexed, lattice, segD, wallGrid };
