import { hb } from '../core/util.js';

/* ---- the faces of the halls (halls.js) and of the things in them (exhibits.js), in the vertices of hall-material.js ---- */
// a look: the colour, the kind of surface (HALL), how much of it, the light of a lamp close by
const K = (c, kind, much = 0, glow = 0) => ({ c: hb(c), i: [kind, Math.round(255 * much), Math.round(255 * glow)] });
// a face of points [x, y, z] with one normal or one for each, T: [u, v] of each, glow: the light of a near lamp at each
function quad(B, P, N, T, k, glow = null) {
  const own = N[0].length, n0 = own ? N[0] : N, v = P.map((p, i) => { const n = own ? N[i] : N; return B.vert(p[0], p[1], p[2], n[0], n[1], n[2], k.c, T[i][0], T[i][1], k.i[0], k.i[1], glow ? Math.round(255 * glow[i]) : k.i[2]); });
  const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], up = (uy * wz - uz * wy) * n0[0] + (uz * wx - ux * wz) * n0[1] + (ux * wy - uy * wx) * n0[2] >= 0;
  for (let i = 1; i + 1 < v.length; i++) if (up) B.tri(v[0], v[i], v[i + 1]); else B.tri(v[0], v[i + 1], v[i]);
}

export { K, quad };
