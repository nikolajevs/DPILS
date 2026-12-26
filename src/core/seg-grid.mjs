/* spatial hash of line segments */
class SegGrid {
  constructor(cell) { this.cell = cell; this.m = new Map(); this.s = []; }
  add(x1, z1, x2, z2, a, b) {
    const id = this.s.length / 6; this.s.push(x1, z1, x2, z2, a, b); const c = this.cell;
    const i0 = Math.floor(Math.min(x1, x2) / c), i1 = Math.floor(Math.max(x1, x2) / c), j0 = Math.floor(Math.min(z1, z2) / c), j1 = Math.floor(Math.max(z1, z2) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = (i + 2000) * 4096 + (j + 2000); let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(id); }
  }
  // the lists cut to what they hold (a list grows by half more than it needs): once the city stands
  trim() { this.s = this.s.slice(); for (const [k, l] of this.m) this.m.set(k, l.slice()); }
  near(x, z, r, fn) {
    const c = this.cell, s = this.s, r2 = r * r * (1 + 1e-9);   // r2: a segment farther than this is left out before its exact distance is taken
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.m.get((i + 2000) * 4096 + (j + 2000)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const o = l[q] * 6, x1 = s[o], z1 = s[o + 1], dx = s[o + 2] - x1, dz = s[o + 3] - z1, l2 = dx * dx + dz * dz;
        let t = l2 ? ((x - x1) * dx + (z - z1) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = x1 + t * dx, pz = z1 + t * dz, ex = x - px, ez = z - pz; if (ex * ex + ez * ez > r2) continue;
        const d = Math.hypot(ex, ez);
        if (d <= r) fn(l[q], d, px, pz);
      }
    }
  }
  // All contacts returned by near() refer to the SAME starting centre. Only correct the
  // remaining penetration along each normal, even if a jamb or a grid cell repeats it.
  pushOut(body, radius, blocks) {
    const { x, z } = body;
    this.near(x, z, radius + 0.06, (id, d, px, pz) => {   // include the half thickness of partitions
      const reach = radius + this.s[id * 6 + 4];
      if (d >= reach || d < 1e-5 || !blocks(id, px, pz)) return;
      const nx = (x - px) / d, nz = (z - pz) / d;
      const depth = reach - ((body.x - px) * nx + (body.z - pz) * nz);
      if (depth > 0) { body.x += nx * depth; body.z += nz * depth; }
    });
  }
}

export { SegGrid };
