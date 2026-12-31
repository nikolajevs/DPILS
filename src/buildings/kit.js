import { GB, Sink } from '../core/geometry.js';
import { METAL, ROUGH } from '../core/stuff.mjs';

/* ---------- the small parts of the houses ----------
   The balconies (balconies.js), the chimneys (chimneys.js), the gates of the garages and the doors of the sheds
   (gates.js) are drawn from one atlas, textures/kit.webp (tools/gen-kit-textures.py), by one material (kit-material.js): the railings cut
   out of it, the panes glass that mirrors the street as the windows do, the paint in the colour of the vertices.
   A builder of these parts is a GB(true) (src/core/geometry.js): aUv in pieces of the atlas (x repeats, y 0…1 from the
   foot of the piece to its top), aInfo the piece, its flags and its seed, or PLAIN, a roughness and a metalness: a part
   of one colour (a post, a hinge, a handrail) without the atlas. Pen draws into it. */
const KIT = {
  sheet: 0, flat: 1, boards: 2, bars: 3, rays: 4, forged: 5, pebble: 6, slate: 7, wood7: 8, wood5: 9, pvc4: 10, pvc6: 11,
  brick: 12, under: 13, conc: 14, render: 15, plate: 16, ribbed: 17, planks: 18, old: 19, bdoor: 24, sdoor: 25, section: 26, linen: 27, box: 31
};
const PLAIN = 255;
// the flags of a piece: its glass open near the eye (a home whose inside is drawn), a lamp behind it at night
const OPEN = 1, LAMP = 2;

/* A builder of these parts. A vertex given without a piece of the atlas is PLAIN with the gloss of what it is made of (stuff): what draws
   plain faces (box, polyA of core/geometry.js) draws into it as well, and both go in one mesh. */
class KitGB extends GB {
  constructor() { super(true); }
  vert(x, y, z, nx, ny, nz, c, u = 0, v = 0, i0 = PLAIN, i1 = ROUGH[this.stuff], i2 = METAL[this.stuff]) { return super.vert(x, y, z, nx, ny, nz, c, u, v, i0, i1, i2); }
}

/* ---------- the pen ----------
   Draws on a wall: (x, z) a point of the wall, (nx, nz) its normal out of the house; a place is (s, d, y): s metres to
   the right as one looks at the wall from outside, d out of it, y up. use(), plain(): what the next faces are made of. */
class Pen {
  constructor(b) { this.b = b; this.off = b.sink === true; this.c = [200, 200, 200]; this.i0 = PLAIN; this.i1 = 204; this.i2 = 0; this.on(0, 0, 0, 1); }
  on(x, z, nx, nz) { this.x = x; this.z = z; this.nx = nx; this.nz = nz; return this; }
  use(piece, c, seed = 0, flags = 0) { this.i0 = piece; this.c = c; this.i1 = flags; this.i2 = seed; return this; }
  plain(c, rough = 0.75, metal = 0) { this.i0 = PLAIN; this.c = c; this.i1 = Math.round(rough * 255); this.i2 = Math.round(metal * 255); return this; }
  v(s, d, y, ns, nd, ny, u, v) {
    const { nx, nz } = this;
    return this.b.vert(this.x + nz * s + nx * d, y, this.z - nx * s + nz * d, nz * ns + nx * nd, ny, nz * nd - nx * ns, this.c, u, v, this.i0, this.i1, this.i2);
  }
  // corners a, b, c, d as [s, d, y], anticlockwise seen from the side the normal n = [ns, nd, ny] looks to; uv: [u0, u1, v0, v1]
  quad(a, b, c, d, n, uv = UV1) {
    if (this.off) return;
    const [u0, u1, v0, v1] = uv, [ns, nd, ny] = n;
    const A = this.v(a[0], a[1], a[2], ns, nd, ny, u0, v0), B = this.v(b[0], b[1], b[2], ns, nd, ny, u1, v0), C = this.v(c[0], c[1], c[2], ns, nd, ny, u1, v1), D = this.v(d[0], d[1], d[2], ns, nd, ny, u0, v1);
    this.b.tri(A, B, C); this.b.tri(A, C, D);
  }
  tri(a, b, c, n) {
    if (this.off) return;
    const [ns, nd, ny] = n; this.b.tri(this.v(a[0], a[1], a[2], ns, nd, ny, 0, 0), this.v(b[0], b[1], b[2], ns, nd, ny, 1, 0), this.v(c[0], c[1], c[2], ns, nd, ny, 0.5, 1));
  }
  // faces square to the wall's axes: out of the wall, back to it, to the left, to the right, up, down. u runs with s
  // (with d on the sides), v with y (with d on the level ones), whichever side they are seen from
  front(s0, s1, y0, y1, d, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s0, d, y0], [s1, d, y0], [s1, d, y1], [s0, d, y1], N_OUT, [u0, u1, v0, v1]); }
  back(s0, s1, y0, y1, d, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s1, d, y0], [s0, d, y0], [s0, d, y1], [s1, d, y1], N_IN, [u1, u0, v0, v1]); }
  left(d0, d1, y0, y1, s, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s, d0, y0], [s, d1, y0], [s, d1, y1], [s, d0, y1], N_L, [u0, u1, v0, v1]); }
  right(d0, d1, y0, y1, s, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s, d1, y0], [s, d0, y0], [s, d0, y1], [s, d1, y1], N_R, [u1, u0, v0, v1]); }
  top(s0, s1, d0, d1, y, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s0, d1, y], [s1, d1, y], [s1, d0, y], [s0, d0, y], N_UP, [u0, u1, v1, v0]); }
  under(s0, s1, d0, d1, y, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s0, d0, y], [s1, d0, y], [s1, d1, y], [s0, d1, y], N_DN, [u0, u1, v0, v1]); }
  /* a box; faces: F out, B back, L, R, T, D. With a piece of the atlas k: the size of the piece in metres [w, h] and
     where its uv begins: the picture runs on round the corner */
  box(s0, s1, d0, d1, y0, y1, faces = 'FLRT', k = null, u = 0, v = 0) {
    if (this.off) return;
    const w = k ? k[0] : 1, h = k ? k[1] : 1, us = (s1 - s0) / w, ud = (d1 - d0) / w, v1 = v + (y1 - y0) / h, vd = v + (d1 - d0) / h;
    for (const f of faces) {
      if (f === 'F') this.front(s0, s1, y0, y1, d1, u, u + us, v, v1);
      else if (f === 'B') this.back(s0, s1, y0, y1, d0, u, u + us, v, v1);
      else if (f === 'L') this.left(d0, d1, y0, y1, s0, u - ud, u, v, v1);
      else if (f === 'R') this.right(d0, d1, y0, y1, s1, u + us + ud, u + us, v, v1);
      else if (f === 'T') this.top(s0, s1, d0, d1, y1, u, u + us, v, vd);
      else this.under(s0, s1, d0, d1, y0, u, u + us, v, vd);
    }
  }
  // a straight bar of square section w from p to q ([s, d, y]), its ends open
  bar(p, q, w) {
    if (this.off) return;
    const t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l;
    const a = Math.abs(t[2]) > 0.8 ? [1, 0, 0] : [-t[1], t[0], 0], k = a[0] * t[0] + a[1] * t[1] + a[2] * t[2]; for (let i = 0; i < 3; i++) a[i] -= k * t[i];
    const al = Math.hypot(...a) || 1; for (let i = 0; i < 3; i++) a[i] /= al;
    // (s, d, y) is a left-handed frame: b so that a × b looks along the bar in the world
    const b = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]], h = w / 2;
    const at = (o, i, j) => [o[0] + (a[0] * i + b[0] * j) * h, o[1] + (a[1] * i + b[1] * j) * h, o[2] + (a[2] * i + b[2] * j) * h];
    for (const [i, j, n] of [[1, 0, a], [-1, 0, a], [0, 1, b], [0, -1, b]]) {
      const g = i + j, m = [n[0] * g, n[1] * g, n[2] * g], c = i ? [[i, -1], [i, 1]] : [[-1, j], [1, j]];
      let P = [at(p, ...c[0]), at(p, ...c[1]), at(q, ...c[1]), at(q, ...c[0])]; if (!ccw(P, m)) P = P.reverse();
      this.quad(P[0], P[1], P[2], P[3], m);
    }
  }
  // an upright round pipe, r0 wide at its foot and r1 at its top, n sides, shaded round; cap: its top closed
  pipe(s, d, y0, y1, r0, r1 = r0, n = 6, cap = false) {
    if (this.off) return;
    let a0 = -1, b0 = -1, f0 = -1, g0 = -1; const ring = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n * 2 * Math.PI, c = Math.cos(t), e = Math.sin(t);
      const a = this.v(s + c * r0, d + e * r0, y0, c, e, 0, i / n, 0), b = this.v(s + c * r1, d + e * r1, y1, c, e, 0, i / n, 1);
      if (i) { this.b.tri(a0, b, a); this.b.tri(a0, b0, b); }   // (s, d) turn the other way round as seen from above
      a0 = a; b0 = b;
      if (cap && i < n) { const k = this.v(s + c * r1, d + e * r1, y1, 0, 0, 1, 0, 0); if (f0 < 0) f0 = k; else { if (g0 >= 0) ring.push([f0, k, g0]); g0 = k; } }
    }
    for (const [p, q, r] of ring) this.b.tri(p, q, r);
  }
}
const UV1 = [0, 1, 0, 1], N_OUT = [0, 1, 0], N_IN = [0, -1, 0], N_L = [-1, 0, 0], N_R = [1, 0, 0], N_UP = [0, 0, 1], N_DN = [0, 0, -1];
/* Whether the corners P go anticlockwise seen from the side n looks to. (s, d, y) is a frame of the left hand (s to the
   right, d towards the eye, y up: s × d points down), so the sign of the product is turned round. */
function ccw(P, n) {
  const [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0;
}

const NOPEN = new Pen(new Sink(true));   // draws nothing
// the hash of the shaders (h12 of SAMPLE_GLSL, src/render/materials.js), to find what one of them drew where
const fr = x => x - Math.floor(x);
function h12(x, y) { const a = fr(x * 0.1031), b = fr(y * 0.1031), d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33); return fr((a + b + 2 * d) * (a + d)); }

export { KIT, KitGB, LAMP, NOPEN, OPEN, Pen, h12 };
