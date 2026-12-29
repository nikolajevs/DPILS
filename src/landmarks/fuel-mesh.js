import { STATE } from '../core/state.js';
import { terrainH } from '../world/terrain.js';
import { K, quad } from '../fortress/hall-mesh.js';
import { FK } from './fuel-material.js';
import { SG } from './fuel-signs.js';

/* ---- the pen of the filling stations (fuel.js, fuel-shop.js): a frame on the ground, s along (ux, uz), v across it along
   (vx, vz), y over its level; every face carries its place in metres for the patterns of fuel-material.js ---- */
const Z4 = [[0, 0], [0, 0], [0, 0], [0, 0]];
class Pen {
  constructor(B, x, z, ux, uz, vx = -uz, vz = ux) { Object.assign(this, { B, x, z, ux, uz, vx, vz }); }
  p(s, v, y) { return [this.x + this.ux * s + this.vx * v, y, this.z + this.uz * s + this.vz * v]; }
  n(s, v, y) { return [this.ux * s + this.vx * v, y, this.uz * s + this.vz * v]; }
  // the same pen moved to (s, v), turned a quarter q times
  at(s, v, q = 0) { const [x, , z] = this.p(s, v, 0), U = [[this.ux, this.uz], [this.vx, this.vz], [-this.ux, -this.uz], [-this.vx, -this.vz]]; return new Pen(this.B, x, z, ...U[q % 4], ...U[(q + 1) % 4]); }
  face(P, n, k, T = Z4, glow = null) { quad(this.B, P.map(q => this.p(...q)), n[0].length ? n.map(q => this.n(...q)) : this.n(...n), T, k, glow); }
  // f: which faces: f at v0, b at v1, l at s0, r at s1, t, d
  box(s0, s1, v0, v1, y0, y1, k, f = 'fblrt', top = k) {
    for (const c of f) {
      if (c === 'f' || c === 'b') { const v = c === 'f' ? v0 : v1; this.face([[s0, v, y0], [s1, v, y0], [s1, v, y1], [s0, v, y1]], [0, c === 'f' ? -1 : 1, 0], k, [[s0, y0], [s1, y0], [s1, y1], [s0, y1]]); }
      else if (c === 'l' || c === 'r') { const s = c === 'l' ? s0 : s1; this.face([[s, v0, y0], [s, v1, y0], [s, v1, y1], [s, v0, y1]], [c === 'l' ? -1 : 1, 0, 0], k, [[v0, y0], [v1, y0], [v1, y1], [v0, y1]]); }
      else { const y = c === 't' ? y1 : y0; this.face([[s0, v0, y], [s1, v0, y], [s1, v1, y], [s0, v1, y]], [0, 0, c === 't' ? 1 : -1], c === 't' ? top : k, [[s0, v0], [s1, v0], [s1, v1], [s0, v1]]); }
    }
  }
  // a round bar from a to b, [s, v, y] each
  rod(a, b, r, k, n = 8, ends = false, r1 = r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map(q => q / l), e = Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let i1 = cr(w, e); const m = Math.hypot(...i1); i1 = i1.map(q => q / m); const i2 = cr(w, i1), dir = i => { const t = 2 * Math.PI * i / n, c = Math.cos(t), s = Math.sin(t); return i1.map((q, j) => q * c + i2[j] * s); }, on = (o, q, rr) => o.map((x, j) => x + q[j] * rr);
    for (let i = 0; i < n; i++) { const p = dir(i), q = dir(i + 1), u0 = 2 * Math.PI * r * i / n, u1 = 2 * Math.PI * r * (i + 1) / n; this.face([on(a, p, r), on(a, q, r), on(b, q, r1), on(b, p, r1)], [p, q, q, p], k, [[u0, 0], [u1, 0], [u1, l], [u0, l]]); }
    if (ends) for (const [o, g, rr] of [[a, -1, r], [b, 1, r1]]) this.face(Array.from({ length: n }, (_, i) => on(o, dir(i), rr)), w.map(q => q * g), k, Array.from({ length: n }, (_, i) => [rr * Math.cos(i), rr * Math.sin(i)]));
  }
  path(P, r, k, n = 5) { for (let i = 0; i + 1 < P.length; i++) this.rod(P[i], P[i + 1], r, k, n); }
  // turned about the upright through (s, v): prof [[r, y], …]
  lathe(s, v, prof, k, n = 14) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l;
      for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n, b = 2 * Math.PI * (j + 1) / n, c = [Math.cos(a), Math.sin(a)], d = [Math.cos(b), Math.sin(b)], u = q => 2 * Math.PI * Math.max(r0, r1) * q / n; this.face([[s + c[0] * r0, v + c[1] * r0, y0], [s + d[0] * r0, v + d[1] * r0, y0], [s + d[0] * r1, v + d[1] * r1, y1], [s + c[0] * r1, v + c[1] * r1, y1]], [[c[0] * nr, c[1] * nr, ny], [d[0] * nr, d[1] * nr, ny], [d[0] * nr, d[1] * nr, ny], [c[0] * nr, c[1] * nr, ny]], k, [[u(j), y0], [u(j + 1), y0], [u(j + 1), y1], [u(j), y1]]); }
    }
  }
  // an upright prism over the outline pts [[s, v], …], turned either way
  prism(pts, y0, y1, k, top = k) {
    let A = 0; const n = pts.length; for (let i = 0; i < n; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % n]; A += a * d - c * b; }
    for (let i = 0; i < n; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % n], l = Math.hypot(c - a, d - b); if (l < 1e-4) continue; const q = Math.sign(A) / l; this.face([[a, b, y0], [c, d, y0], [c, d, y1], [a, b, y1]], [(d - b) * q, (a - c) * q, 0], k, [[a + b, y0], [a + b + l, y0], [a + b + l, y1], [a + b, y1]]); }
    if (top) this.face(pts.map(([s, v]) => [s, v, y1]), [0, 0, 1], top, pts);
  }
  /* A sign on the upright plane v, seen from q (−1: from the side of smaller v), its middle at s, from y0 to y1; w: its
     width, as the picture has it when left out. deep: raised letters, so far before the plane;
     kind: that of a sign in another material than the one of the stations */
  sign(name, s, y0, y1, v, q, { tint = '#ffffff', glow = 0.6, w = 0, rough = 0.35, deep = 0, side = '#8f9296', kind = FK.sign } = {}) {
    const t = SG[name], W = (w || (y1 - y0) * t.a) / 2, mir = this.ux * this.vz - this.uz * this.vx < 0 !== q < 0, [a, b] = mir ? [t.u1, t.u0] : [t.u0, t.u1], T = [[a, t.v0], [b, t.v0], [b, t.v1], [a, t.v1]];
    const put = (d, k) => this.face([[s - W, v + q * d, y0], [s + W, v + q * d, y0], [s + W, v + q * d, y1], [s - W, v + q * d, y1]], [0, q, 0], k, T);
    if (deep) { const e = K(side, kind, 0.5, 0); for (let i = 0, n = Math.ceil(deep / 0.022); i < n; i++) put(0.01 + deep * i / n, e); }
    put(deep + 0.012, K(tint, kind, rough, glow));
  }
}
// heights over the level gb as the ground lifts what is drawn: the same few points come again and again
const lift = gb => { let x0 = NaN, z0 = 0, t = 0; return (x, y, z) => { if (x !== x0 || z !== z0) { x0 = x; z0 = z; t = terrainH(x, z); } return gb - t; }; };
// draws with everything lifted to the level gb
function level(gb, fn) { const was = STATE.GBC; STATE.GBC = lift(gb); try { return fn(); } finally { STATE.GBC = was; } }

export { K, Pen, level, lift, quad };
