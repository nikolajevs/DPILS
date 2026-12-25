/* The soft edges of the land use, apart from three and from the page: the helpers beside the page work them out where
   they cut the ground (src/world/ground-work.mjs).

   The areas of the map are polygons, and they were painted to their outline: a wood, a yard, a field ended on the lawn
   along a ruled line with sharp corners, like a plan. Now a rim lies round each of them, W metres wide outwards, in the
   colour and the kind of the area itself. Across it a value t runs from 0 at the outline to 1 at the outer side, and the
   ground shader lets the area run out somewhere between the two, by noises of the world (EDGE_GLSL,
   src/render/materials.js): bays and tongues some metres long, tufts at their ends. The areas are painted over each other
   in their order, each with its rim, so the rim of one lies under the next.

   Round a corner that sticks out the rim is an arc; in a corner that goes in its two sides meet on the bisector and it is
   as narrow as the sides next to it are short, so that it does not fold over itself. */

const ARC = Math.PI / 5;   // the widest step of an arc
const STRAIGHT = Math.cos(0.004);   // a point of a side where the cutting to the relief put one, not a corner

/* flat, tris: a mesh of one area lying in the plane. → the rim round it as a mesh of its own { flat, tris, t: per point }
   with the points of the outline where the area has them (no crack between the two), or null */
function softRim(flat, tris, W) {
  const n = flat.length >> 1, sides = new Map();
  // the sides of one triangle only, each run so that the area lies on its left
  for (let k = 0; k < tris.length; k += 3) for (let e = 0; e < 3; e++) {
    const a = tris[k + e], b = tris[k + (e + 1) % 3], c = tris[k + (e + 2) % 3], key = a < b ? a * n + b : b * n + a;
    if (sides.has(key)) { sides.set(key, null); continue; }
    const s = (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]);
    sides.set(key, s >= 0 ? [a, b] : [b, a]);
  }
  const from = new Map(); let left = 0;
  for (const s of sides.values()) if (s) { left++; const l = from.get(s[0]); if (l) l.push(s[1]); else from.set(s[0], [s[1]]); }
  const rings = [];
  for (const [start, l0] of from) while (l0.length) {
    // one outline, from point to point until it closes
    const P = []; let i = start;
    for (;;) { const l = from.get(i); if (!l || !l.length) break; const x = flat[2 * i], z = flat[2 * i + 1], q = P[P.length - 1]; if (!q || Math.hypot(x - q[0], z - q[1]) > 0.02) P.push([x, z]); i = l.pop(); if (i === start) break; }
    if (P.length > 1 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.02) P.pop();
    if (i === start && P.length > 2) rings.push(P);
  }
  return ringRim(rings, W);
}
// the same round outlines [[x, z], …] that are known already, each run so that the area lies on its left
function ringRim(rings, W) {
  const F = [], T = [], t = [], put = (x, z, v) => { F.push(x, z); t.push(v); return t.length - 1; }; put.F = F;
  for (const P of rings) rimOf(P, W, put, T);
  return T.length ? { flat: new Float64Array(F), tris: new Uint32Array(T), t } : null;
}
function rimOf(P, W, put, T) {
  const n = P.length, D = P.map((p, i) => { const q = P[(i + 1) % n], x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z); return [x / l, z / l, l]; });
  const C = []; for (let i = 0; i < n; i++) { const a = D[(i + n - 1) % n], b = D[i]; if (a[0] * b[0] + a[1] * b[1] < STRAIGHT) C.push(i); }   // the corners
  if (C.length < 3) return;
  const run = C.map((c, k) => { const e = C[(k + 1) % C.length]; let l = 0; for (let i = c; i !== e; i = (i + 1) % n) l += D[i][2]; return l; });   // the straight side after each corner
  // the outer points of each corner: the first belongs to the side before it, the last to the side after it
  const outer = C.map((c, k) => {
    const [x, z] = P[c], a = D[(c + n - 1) % n], b = D[c], cos = a[0] * b[0] + a[1] * b[1], sin = a[0] * b[1] - a[1] * b[0], th = Math.atan2(sin, cos), half = Math.abs(Math.tan(th / 2));
    if (th > ARC) { const m = Math.ceil(th / ARC), a0 = Math.atan2(-a[0], a[1]); return Array.from({ length: m + 1 }, (_, j) => { const g = a0 + th * j / m; return put(x + W * Math.cos(g), z + W * Math.sin(g), 1); }); }
    const w = th > 0 ? W : Math.max(0.3 * W, Math.min(W, 0.5 * Math.min(run[(k + C.length - 1) % C.length], run[k]) / Math.max(half, 1e-6))), m = w / Math.max(0.1, 1 + cos);
    return [put(x + (a[1] + b[1]) * m, z - (a[0] + b[0]) * m, 1)];
  });
  C.forEach((c, k) => {
    const e = C[(k + 1) % C.length], O = outer[k], a = O[O.length - 1], b = outer[(k + 1) % C.length][0], [dx, dz] = D[c], [x0, z0] = P[c], at = i => (put.F[2 * i] - x0) * dx + (put.F[2 * i + 1] - z0) * dz;
    const ua = at(a), ub = at(b), I = [], S = [];   // the points of the side, and those of the outer line beside them
    for (let i = c, u = 0; ; i = (i + 1) % n) { I.push([put(P[i][0], P[i][1], 0), u]); if (i === e && I.length > 1) break; u += D[i][2]; }
    S.push([a, ua]); for (const [, u] of I) if (u > ua + 0.5 && u < ub - 0.5) { const f = (u - ua) / (ub - ua); S.push([put(put.F[2 * a] + (put.F[2 * b] - put.F[2 * a]) * f, put.F[2 * a + 1] + (put.F[2 * b + 1] - put.F[2 * a + 1]) * f, 1), u]); } S.push([b, ub]);
    for (let j = 1; j < O.length; j++) T.push(I[0][0], O[j - 1], O[j]);
    for (let i = 0, j = 0; i < I.length - 1 || j < S.length - 1;)
      if (j === S.length - 1 || i < I.length - 1 && I[i + 1][1] <= S[j + 1][1]) { T.push(I[i][0], S[j][0], I[i + 1][0]); i++; } else { T.push(I[i][0], S[j][0], S[j + 1][0]); j++; }
  });
}

export { ringRim, softRim };
