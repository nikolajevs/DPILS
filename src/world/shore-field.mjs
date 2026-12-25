/* The distance from the banks of the waters, as the water is drawn by it (src/world/water.js): signed, metres inside the
   water, minus metres on the land, on the raster of 4 m of the water mask (src/world/water-mask.mjs). Near a bank it is the
   exact distance to the outline of OSM, so read between the cells it is 0 right on the outline: counted from cell to
   cell alone it was some 2 m there, and the water began with a hard straight edge along every side of the outline. */
export const FIELD = { land: 6, span: 64 };   // a byte of the texture: 0 is 6 m inland, 255 is 58 m from the bank
const NEAR = 9;   // exact within so many metres of the outline, farther out from cell to cell

export function shoreField(polys, W) {
  const { NX, NZ, S, X0, Z0 } = W, n = NX * NZ, d = new Float32Array(n).fill(1e6), wet = new Uint8Array(n);
  for (const a of polys) {
    const bb = a.bb, j0 = Math.max(0, Math.ceil((bb[1] - Z0) / S - 0.5)), j1 = Math.min(NZ - 1, Math.floor((bb[3] - Z0) / S - 0.5));
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + (j + 0.5) * S, xs = [];
      for (const r of a.rings) { const m = r.length >> 1; for (let i = 0, k = m - 1; i < m; k = i++) { const zi = r[2 * i + 1], zk = r[2 * k + 1]; if ((zi > z) !== (zk > z)) xs.push(r[2 * i] + (r[2 * k] - r[2 * i]) * (z - zi) / (zk - zi)); } }
      xs.sort((p, q) => p - q);
      for (let q = 0; q + 1 < xs.length; q += 2) wet.fill(1, j * NX + Math.max(0, Math.ceil((xs[q] - X0) / S - 0.5)), Math.max(0, j * NX + Math.min(NX - 1, Math.floor((xs[q + 1] - X0) / S - 0.5)) + 1));
    }
  }
  for (const a of polys) for (const r of a.rings) {
    const m = r.length >> 1;
    for (let i = 0, k = m - 1; i < m; k = i++) {
      const ax = r[2 * k], az = r[2 * k + 1], dx = r[2 * i] - ax, dz = r[2 * i + 1] - az, l2 = dx * dx + dz * dz;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - NEAR - X0) / S - 0.5)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, ax + dx) + NEAR - X0) / S - 0.5));
      const j0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - NEAR - Z0) / S - 0.5)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, az + dz) + NEAR - Z0) / S - 0.5));
      for (let v = j0; v <= j1; v++) for (let u = i0; u <= i1; u++) {
        const px = X0 + (u + 0.5) * S - ax, pz = Z0 + (v + 0.5) * S - az, t = l2 > 1e-9 ? Math.max(0, Math.min(1, (px * dx + pz * dz) / l2)) : 0;
        const q = Math.hypot(px - dx * t, pz - dz * t), c = v * NX + u; if (q < d[c]) d[c] = q;
      }
    }
  }
  const D1 = S, D2 = S * Math.SQRT2;
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = j * NX + i; if (!wet[k] || d[k] < NEAR) continue; d[k] = Math.min(d[k], d[k - 1] + D1, d[k - NX] + D1, d[k - NX - 1] + D2, d[k - NX + 1] + D2); }
  for (let j = NZ - 2; j > 0; j--) for (let i = NX - 2; i > 0; i--) { const k = j * NX + i; if (!wet[k] || d[k] < NEAR) continue; d[k] = Math.min(d[k], d[k + 1] + D1, d[k + NX] + D1, d[k + NX + 1] + D2, d[k + NX - 1] + D2); }
  const data = new Uint8Array(n), k = 255 / FIELD.span;
  for (let c = 0; c < n; c++) data[c] = Math.round(Math.max(0, Math.min(255, ((wet[c] ? d[c] : -d[c]) + FIELD.land) * k)));
  return data;
}
