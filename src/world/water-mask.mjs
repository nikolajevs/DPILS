/* The water of the city as the page and the server both read it: the water polygons of citydata.js (the areas of class 0:
   rivers, lakes, ponds, the moat), a raster of 4 m over them and the exact test by the shore. The page builds its WMASK
   from it (src/world/data.js: the trees keep out of the water, the ground and the banks are laid by it) and the server
   its own (server/world.mjs), so a grenade plunges into the same river online as in the training game.
   polys: [{ rings: [Float32Array of x, z, …] (the first the outline, the rest its islands), bb: [x0, z0, x1, z1] }] */
function pipRing(x, z, r) { let c = false; const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
// the point in the water: inside an outline and not on one of its islands
export function inWaterPolys(polys, x, z) {
  for (const a of polys) { const bb = a.bb; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue; if (!pipRing(x, z, a.rings[0])) continue; let hole = false; for (let k = 1; k < a.rings.length; k++) if (pipRing(x, z, a.rings[k])) { hole = true; break; } if (!hole) return true; }
  return false;
}
/* the raster over the city's half-extents hx, hy: m — 0 land, 1 water, 2 by a shore (within a cell of an outline: the
   exact test decides), o — the cells water touches, without the margin of m (the depth grids, src/world/ground.js) */
export function waterRaster(polys, hx, hy) {
  const S = 4, X0 = -hx - 8, Z0 = -hy - 8, NX = Math.ceil((2 * hx + 16) / S), NZ = Math.ceil((2 * hy + 16) / S), m = new Uint8Array(NX * NZ), o = new Uint8Array(NX * NZ);
  for (const a of polys) {
    const bb = a.bb, j0 = Math.max(0, Math.floor((bb[1] - Z0) / S)), j1 = Math.min(NZ - 1, Math.floor((bb[3] - Z0) / S));
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + (j + 0.5) * S, xs = [];
      for (const r of a.rings) { const n = r.length >> 1; for (let i = 0, k = n - 1; i < n; k = i++) { const zi = r[2 * i + 1], zk = r[2 * k + 1]; if ((zi > z) !== (zk > z)) xs.push(r[2 * i] + (r[2 * k] - r[2 * i]) * (z - zi) / (zk - zi)); } }
      xs.sort((p, q) => p - q);
      for (let q = 0; q + 1 < xs.length; q += 2) { const i0 = Math.max(0, Math.ceil((xs[q] - X0) / S - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[q + 1] - X0) / S - 0.5)); for (let i = i0; i <= i1; i++) m[j * NX + i] = o[j * NX + i] = 1; }
    }
  }
  for (const a of polys) for (const r of a.rings) { const n = r.length >> 1; for (let i = 0, k = n - 1; i < n; k = i++) {
    const x1 = r[2 * k], z1 = r[2 * k + 1], x2 = r[2 * i], z2 = r[2 * i + 1], steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.5));
    for (let s = 0; s <= steps; s++) { const ci = Math.floor((x1 + (x2 - x1) * s / steps - X0) / S), cj = Math.floor((z1 + (z2 - z1) * s / steps - Z0) / S);
      if (ci >= 0 && cj >= 0 && ci < NX && cj < NZ) o[cj * NX + ci] = 1;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = ci + di, jj = cj + dj; if (ii >= 0 && jj >= 0 && ii < NX && jj < NZ) m[jj * NX + ii] = 2; } } } }
  return { m, o, S, X0, Z0, NX, NZ };
}
// the point in the water, fast: the raster settles most points at once, the exact test only those by a shore
export function waterAtRaster(W, polys, x, z) {
  const i = Math.floor((x - W.X0) / W.S), j = Math.floor((z - W.Z0) / W.S), v = i >= 0 && j >= 0 && i < W.NX && j < W.NZ ? W.m[j * W.NX + i] : 0;
  return v === 1 || (v === 2 && inWaterPolys(polys, x, z));
}
