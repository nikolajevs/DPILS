/* spatial hash of line segments */
class SegGrid {
  constructor(cell) { this.cell = cell; this.m = new Map(); this.s = []; }
  add(x1, z1, x2, z2, a, b) {
    const id = this.s.length / 6; this.s.push(x1, z1, x2, z2, a, b); const c = this.cell;
    const i0 = Math.floor(Math.min(x1, x2) / c), i1 = Math.floor(Math.max(x1, x2) / c), j0 = Math.floor(Math.min(z1, z2) / c), j1 = Math.floor(Math.max(z1, z2) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = (i + 2000) * 4096 + (j + 2000); let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(id); }
  }
  near(x, z, r, fn) {
    const c = this.cell, s = this.s;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.m.get((i + 2000) * 4096 + (j + 2000)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const o = l[q] * 6, x1 = s[o], z1 = s[o + 1], dx = s[o + 2] - x1, dz = s[o + 3] - z1, l2 = dx * dx + dz * dz;
        let t = l2 ? ((x - x1) * dx + (z - z1) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = x1 + t * dx, pz = z1 + t * dz, d = Math.hypot(x - px, z - pz);
        if (d <= r) fn(l[q], d, px, pz);
      }
    }
  }
}

export { SegGrid };
