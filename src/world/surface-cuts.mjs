// Project a line segment onto the triangles of the other streets. A cell can hold both
// decks of a crossing. Test the level at the intersection, not at the end of a long way.
const CELL = 12;
const key = (i, j) => (i + 2000) * 4096 + j;

class SurfaceCuts {
  constructor(sameLevel) {
    this.sameLevel = sameLevel;
    this.cells = new Map();
    this.triangles = new Float32Array(8 * 16384);
    this.seen = new Uint32Array(0);
    this.size = this.stamp = 0;
  }
  add(owner, ax, az, bx, bz, cx, cz) {
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) < 1e-8) return;
    const id = this.size++, k = id * 8;
    if (k === this.triangles.length) {
      const larger = new Float32Array(k * 2);
      larger.set(this.triangles);
      this.triangles = larger;
    }
    const a = this.triangles;
    a[k] = ax; a[k + 1] = az; a[k + 2] = bx; a[k + 3] = bz;
    a[k + 4] = cx; a[k + 5] = cz; a[k + 6] = Math.sign(det); a[k + 7] = owner;
    const i1 = Math.floor(Math.max(ax, bx, cx) / CELL), j1 = Math.floor(Math.max(az, bz, cz) / CELL);
    for (let i = Math.floor(Math.min(ax, bx, cx) / CELL); i <= i1; i++) {
      for (let j = Math.floor(Math.min(az, bz, cz) / CELL); j <= j1; j++) {
        const cell = key(i, j);
        let list = this.cells.get(cell);
        if (!list) this.cells.set(cell, list = []);
        list.push(id);
      }
    }
  }
  // Append [lo, hi] inside each triangle, parameterised from 0 to 1 along the segment.
  cuts(owner, x, z, dx, dz, out, includeSelf = false) {
    if (this.seen.length < this.size) this.seen = new Uint32Array(this.size);
    const stamp = ++this.stamp, a = this.triangles;
    const i1 = Math.floor(Math.max(x, x + dx) / CELL), j1 = Math.floor(Math.max(z, z + dz) / CELL);
    for (let i = Math.floor(Math.min(x, x + dx) / CELL); i <= i1; i++) {
      for (let j = Math.floor(Math.min(z, z + dz) / CELL); j <= j1; j++) {
        const list = this.cells.get(key(i, j));
        if (!list) continue;
        for (const id of list) {
          if (this.seen[id] === stamp) continue;
          this.seen[id] = stamp;
          const k = id * 8, other = a[k + 7];
          if (!includeSelf && owner === other) continue;
          const r = intersection(a, k, x, z, dx, dz);
          if (!r) continue;
          const t = (r[0] + r[1]) / 2;
          if (this.sameLevel(owner, other, x + dx * t, z + dz * t)) out.push(r);
        }
      }
    }
  }
}

// Clip against the three inward half-planes, independent of the winding of the triangle.
function intersection(a, k, x, z, dx, dz) {
  const sign = a[k + 6];
  let lo = 0, hi = 1;
  for (let i = k; i < k + 6; i += 2) {
    const j = i === k + 4 ? k : i + 2;
    const nx = (a[i + 1] - a[j + 1]) * sign, nz = (a[j] - a[i]) * sign;
    const start = (x - a[i]) * nx + (z - a[i + 1]) * nz, slope = dx * nx + dz * nz;
    if (Math.abs(slope) < 1e-12) {
      if (start < 0) return null;
      continue;
    }
    if (slope > 0) lo = Math.max(lo, -start / slope);
    else hi = Math.min(hi, -start / slope);
    if (hi - lo < 1e-6) return null;
  }
  return [lo, hi];
}

export { SurfaceCuts };
