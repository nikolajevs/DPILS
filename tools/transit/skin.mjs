/* The skin of a vehicle: one smooth surface from the middle of its back round a side to the middle of its front, painted
   and cut like a sheet of card.
   Its shape. prof: the right half of the cross-section, [half width, height] from the lowest edge up to the middle of the
   roof. An end (front, rear): cl — how long the part is that turns from the side to the middle of the end face; p — how
   square the corner is in plan (2 an ellipse, 6 nearly square; a number or [height, p] pairs); back — how far the middle
   of the end face stands back from ±L at each height, [height, metres] (the rake of the windscreen).
   The sheet has the coordinates u (along the side it is z itself) and h (up a wall it is the height itself, over the roof
   it goes on with the length of the section). Outlines are given as they are measured on photos: from the side (z, y) or
   from the front (x, y), a third number rounds the corner. Regions laid over one another cover what is under them. */
import ClipperLib from 'clipper-lib';
import * as THREE from 'three';

const { Clipper, ClipperOffset, ClipType, PolyType, PolyFillType, JoinType, EndType, PolyTree, JS } = ClipperLib, K = 1e5;
const lerp = (P, x) => { if (typeof P === 'number') return P; if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[P.length - 1][1]; };
const toC = p => p.map(q => ({ X: Math.round(q[0] * K), Y: Math.round(q[1] * K) })), fromC = p => p.map(q => [q.X / K, q.Y / K]);
const op = (type, A, B, tree) => { const c = new Clipper(), out = tree ? new PolyTree() : []; if (A.length) c.AddPaths(A, PolyType.ptSubject, true); if (B.length) c.AddPaths(B, PolyType.ptClip, true); c.Execute(type, out, PolyFillType.pftNonZero, PolyFillType.pftNonZero); return out; };
export const union = (A, B) => op(ClipType.ctUnion, A, B), minus = (A, B) => op(ClipType.ctDifference, A, B), cross = (A, B, tree) => op(ClipType.ctIntersection, A, B, tree);
export function grow(A, d, round = true) { const o = new ClipperOffset(2, 0.002 * K), out = []; o.AddPaths(A, round ? JoinType.jtRound : JoinType.jtMiter, EndType.etClosedPolygon); o.Execute(out, d * K); return out; }
function stroke(pts, w) { const o = new ClipperOffset(2, 0.002 * K), out = []; o.AddPath(toC(pts), JoinType.jtMiter, EndType.etOpenButt); o.Execute(out, w / 2 * K); return out; }
// the corners with a third number rounded by that radius
export function rounded(poly, n = 4) {
  const out = [], N = poly.length;
  for (let i = 0; i < N; i++) {
    const [x, y, r] = poly[i]; if (!r) { out.push([x, y]); continue; }
    const a = poly[(i + N - 1) % N], b = poly[(i + 1) % N], u = [a[0] - x, a[1] - y], v = [b[0] - x, b[1] - y], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const ang = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / lu / lv))), d = Math.min(r / Math.tan(ang / 2), lu * 0.49, lv * 0.49);
    const A = [x + u[0] / lu * d, y + u[1] / lu * d], B = [x + v[0] / lv * d, y + v[1] / lv * d];
    for (let k = 0; k <= n; k++) { const t = k / n, s = 1 - t; out.push([s * s * A[0] + 2 * s * t * x + t * t * B[0], s * s * A[1] + 2 * s * t * y + t * t * B[1]]); }
  }
  return out;
}
export const rect = (x0, x1, y0, y1, r = 0) => [[x0, y0, r], [x1, y0, r], [x1, y1, r], [x0, y1, r]];
const dense = (P, step, closed = true) => { const o = []; for (let i = 0; i < (closed ? P.length : P.length - 1); i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } if (!closed) o.push(P[P.length - 1]); return o; };

export class Skin {
  constructor({ L, prof, front, rear, wall = 1e9, segs = 12, crease = [] }) {
    this.L = L; this.prof = prof; this.segs = segs; this.crease = crease; let h = prof[0][1]; this.H = [h];
    for (let i = 1; i < prof.length; i++) { const dx = prof[i][0] - prof[i - 1][0], dy = prof[i][1] - prof[i - 1][1]; h += prof[i][1] <= wall && Math.abs(dy) > Math.abs(dx) * 0.7 && this.H[i - 1] === prof[i - 1][1] ? dy : Math.hypot(dx, dy); this.H.push(h); }
    this.h0 = this.H[0]; this.h1 = h; this.top = prof[prof.length - 1][1];
    this.F = this.end(front, 1); this.R = this.end(rear, -1); this.u0 = this.R.zc - this.R.K; this.u1 = this.F.zc + this.F.K;
  }
  end(e, s) { const zc = this.L - e.cl; return { ...e, s, zc: s * zc, K: (this.half(1.2) + e.cl) * 0.86 }; }
  seg(h) { const H = this.H; let i = 1; while (i < H.length - 1 && h > H[i]) i++; return [i, Math.max(0, Math.min(1, (h - H[i - 1]) / (H[i] - H[i - 1])))]; }
  half(h) { const [i, t] = this.seg(h), P = this.prof; return P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t; }
  y(h) { const [i, t] = this.seg(h), P = this.prof; return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t; }
  hy(y) { const P = this.prof; if (y <= P[0][1]) return this.h0; for (let i = 1; i < P.length; i++) if (y <= P[i][1]) return this.H[i - 1] + (this.H[i] - this.H[i - 1]) * (y - P[i - 1][1]) / Math.max(1e-6, P[i][1] - P[i - 1][1]); return this.h1; }
  // the depth of an end (from where the side starts to turn to the middle of the end face) at h
  depth(E, h) { return this.L - lerp(E.back, h) - Math.abs(E.zc); }
  at(u, h) {
    const X = this.half(h), y = this.y(h), E = u > this.F.zc ? this.F : u < this.R.zc ? this.R : null; if (!E) return [X, y, u];
    const a = Math.min(1, Math.abs(u - E.zc) / E.K) * Math.PI / 2, p = lerp(E.p, h), c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.pow(c, p) + Math.pow(s, p), -1 / p);
    return [a >= Math.PI / 2 - 1e-9 ? 0 : X * r * c, y, E.zc + E.s * this.depth(E, h) * r * s];
  }
  normal(u, h) {
    const e = 0.012, a0 = this.at(Math.max(this.u0, u - e), h), a1 = this.at(Math.min(this.u1, u + e), h), b0 = this.at(u, Math.max(this.h0, h - e)), b1 = this.at(u, Math.min(this.h1, h + e));
    const a = a1.map((x, i) => x - a0[i]), b = b1.map((x, i) => x - b0[i]); let n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]]; const l = Math.hypot(...n);
    if (l < 1e-9 || h >= this.h1 - 1e-6) return [0, 1, 0]; n = n.map(x => x / l); if (u <= this.u0 + 1e-6 || u >= this.u1 - 1e-6) { n[0] = 0; const m = Math.hypot(n[1], n[2]) || 1; n[1] /= m; n[2] /= m; } return n;
  }
  // measured from the side: (z, y) → the sheet; from an end: (x ≥ 0, y)
  uz(z, h) { for (const E of [this.F, this.R]) if ((z - E.zc) * E.s > 0) { const s = Math.min(0.9999, (z - E.zc) * E.s / this.depth(E, h)), p = lerp(E.p, h); return E.zc + E.s * E.K * Math.atan2(s, Math.pow(1 - Math.pow(s, p), 1 / p)) / (Math.PI / 2); } return z; }
  ux(x, h, E) { const c = Math.min(1, Math.max(0, x / Math.max(1e-6, this.half(h)))), p = lerp(E.p, h); return E.zc + E.s * E.K * Math.atan2(Math.pow(1 - Math.pow(c, p), 1 / p), c) / (Math.PI / 2); }
  side(poly) { return [toC(dense(rounded(poly), 0.06).map(([z, y]) => { const h = this.hy(y); return [this.uz(z, h), h]; }))]; }
  face(poly, E = this.F) { return [toC(dense(rounded(poly), 0.05).map(([x, y]) => { const h = this.hy(y); return [this.ux(x, h, E), h]; }))]; }
  back(poly) { return this.face(poly, this.R); }
  sheet(poly) { return [toC(rounded(poly))]; }   // in the coordinates of the sheet
  lineS(pts, w) { return stroke(dense(pts, 0.06, false).map(([z, y]) => { const h = this.hy(y); return [this.uz(z, h), h]; }), w); }
  lineF(pts, w, E = this.F) { return stroke(dense(pts, 0.05, false).map(([x, y]) => { const h = this.hy(y); return [this.ux(x, h, E), h]; }), w); }
  get all() { return [toC(rect(this.u0, this.u1, this.h0, this.h1))]; }
  /* draws the regions into the mesh: [{ on: paths, look (null: a hole), off (metres out of the skin, − into it), rim (the
     look of the edge between the two) , glass: into the mesh of the glass }…]; mirror −1: the right side of the vehicle (−x), 1 the left;
     within: only there; shift: everything that far out of the skin; flip: seen from the inside; coarse: fewer pieces round the ends */
  paint(M, G, regions, { mirror = -1, within = null, shift = 0, flip = false, coarse = 1 } = {}) {
    let over = []; const seen = [], full = within || this.all;
    for (let i = regions.length - 1; i >= 0; i--) { const g = regions[i]; let on = cross(g.on, full); seen.unshift([g, minus(on, over)]); over = union(over, on); }
    const n = Math.max(3, Math.round(this.segs / coarse)), U = [], H = [];
    for (let i = 0; i <= n; i++) U.push(this.u0 + this.R.K * i / n); for (let i = 0; i <= n; i++) U.push(this.F.zc + this.F.K * i / n);
    for (const E of [this.F, this.R]) this.H.forEach(h => H.includes(h) || H.push(h));
    if (coarse < 1.5) for (const E of [this.F, this.R]) if (Array.isArray(E.back)) for (const [h] of E.back) if (h > this.h0 && h < this.h1 && !H.some(x => Math.abs(x - h) < 0.02)) H.push(h);
    H.sort((a, b) => a - b);
    for (const [g, vis] of seen) {
      if (!g.look || !vis.length) continue; const T = g.glass ? G : M, off = (g.off || 0) + shift, bb = Clipper.GetBounds(vis);
      for (let i = 0; i + 1 < U.length; i++) { if (U[i + 1] * K <= bb.left || U[i] * K >= bb.right || U[i + 1] - U[i] < 1e-6) continue;
        for (let j = 0; j + 1 < H.length; j++) { if (H[j + 1] * K <= bb.top || H[j] * K >= bb.bottom) continue;
          const tree = cross(vis, [toC([[U[i], H[j]], [U[i + 1], H[j]], [U[i + 1], H[j + 1]], [U[i], H[j + 1]]])], true), mid = [(U[i] + U[i + 1]) / 2, (H[j] + H[j + 1]) / 2];
          for (const ex of JS.PolyTreeToExPolygons(tree)) this.fill(T, ex, g, off, mirror, flip, mid);
        } }
      if (g.rim && g.off && !flip) for (const path of cross(g.on, full)) this.edge(M, fromC(path), g, shift, mirror);
    }
  }
  fill(T, ex, g, off, mirror, flip, mid) {
    const c = fromC(ex.outer).map(p => new THREE.Vector2(...p)), hs = ex.holes.map(h => fromC(h).map(p => new THREE.Vector2(...p))); if (c.length < 3 || Math.abs(THREE.ShapeUtils.area(c)) < 2e-6) return;
    const all = [...c, ...hs.flat()], tris = THREE.ShapeUtils.triangulateShape(c, hs);
    const ids = all.map(p => { const cr = this.crease.some(h => Math.abs(h - p.y) < 1e-4), hn = cr ? p.y + Math.sign(mid[1] - p.y) * 0.02 : p.y, a = this.at(p.x, p.y), n = this.normal(p.x, hn), s = flip ? -1 : 1, q = [0, 1, 2].map(i => a[i] + n[i] * off); if (a[0] < 1e-6) q[0] = 0;
      return T.v([mirror * q[0], q[1], q[2]], [s * mirror * n[0], s * n[1], s * n[2]], g.look, g.uv && g.uv(p.x, p.y)); });
    for (const [a, b, d] of tris) T.tri(ids[a], ids[b], ids[d]);
  }
  edge(T, path, g, shift, mirror) {
    const P = dense(path, 0.09), n = P.length, area = P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1, d = g.off;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6 || Math.min(a[0], b[0]) > this.u1 - 1e-4 || Math.max(a[0], b[0]) < this.u0 + 1e-4) continue;
      const q = [a, b].map(([u, h]) => { const p = this.at(u, h), m = this.normal(u, h); return [0, 1].map(k => p.map((x, j) => (x + m[j] * (shift + (k ? d : 0))) * (j ? 1 : mirror))); });
      // the rim of a hollow looks into it, that of a raised piece away from it
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], o = this.at(...m), i1 = this.at(m[0] - (b[1] - a[1]) / l * sg * 0.01, m[1] + (b[0] - a[0]) / l * sg * 0.01), w = i1.map((x, j) => (x - o[j]) * (j ? 1 : mirror) * (d < 0 ? 1 : -1));
      const F = [q[0][0], q[1][0], q[1][1], q[0][1]], e = F[1].map((x, j) => x - F[0][j]), f = F[3].map((x, j) => x - F[0][j]), c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      T.flat(c[0] * w[0] + c[1] * w[1] + c[2] * w[2] > 0 ? F : F.reverse(), g.rim);
    }
  }
}
