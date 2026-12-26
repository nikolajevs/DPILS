/* The heights of the ground put into the vertices of a piece of the still city (why: src/world/bake.js), apart from three
   and from the page, so that the helpers beside it can do it too (src/render/tiles.mjs). T: the ground (TERR);
   height(x, z): its height there, fineOf(x, z): what of it is finer than the grid → lift(P, L, A, fine, from, to) */
function groundLift(T, height, fineOf) {
  const N = 8, X = new Float64Array(N).fill(NaN), Z = new Float64Array(N), H = new Float64Array(N).fill(NaN);   // the last points asked for: the corners of a wall come in twos and fours
  let last = 0;
  function heightAt(x, z) {
    for (let k = last, i = 0; i < N; i++) { if (X[k] === x && Z[k] === z) return H[k]; k = k === 0 ? N - 1 : k - 1; }
    last = last === N - 1 ? 0 : last + 1; X[last] = x; Z[last] = z; return (H[last] = height(x, z));
  }
  // dh/dx and dh/dz of the height grid, smooth: terrSlope of the shaders (src/world/terrain.js), number by number
  const S = new Float64Array(2);
  function gridSlope(x, z) {
    const { q, nx, nz, s } = T, u = Math.min(nx - 2.001, Math.max(1, (x - T.x0) / s)), v = Math.min(nz - 2.001, Math.max(1, (z - T.z0) / s)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const o = j * nx + i, p = o + nx, a = q[o - nx], b = q[o - nx + 1], c = q[o - 1], d = q[o], e = q[o + 1], h = q[o + 2], k = q[p - 1], l = q[p], m = q[p + 1], n = q[p + 2], r = q[p + nx], t = q[p + nx + 1], w = 0.05 / s;   // decimetres, over two steps
    S[0] = (((e - c) * (1 - f) + (h - d) * f) * (1 - g) + ((m - k) * (1 - f) + (n - l) * f) * g) * w;
    S[1] = (((l - a) * (1 - f) + (m - b) * f) * (1 - g) + ((r - d) * (1 - f) + (t - e) * f) * g) * w;
  }
  /* The heights put into the vertices from … to of P; L, A: of the material's attributes, null where it asks for none.
     fine: the slope with what is finer than the grid; D: half the step it is taken over */
  const D = 0.75;
  function lift(P, L, A, fine, from, to) {
    for (let i = from, o = 3 * from; i < to; i++, o += 3) {
      const x = P[o], z = P[o + 2], h = heightAt(x, z); P[o + 1] += h; if (L) L[i] = h;
      if (A) {
        gridSlope(x, z); let a = -S[0], b = -S[1]; if (fine) { a += (fineOf(x - D, z) - fineOf(x + D, z)) / (2 * D); b += (fineOf(x, z - D) - fineOf(x, z + D)) / (2 * D); }
        const k = 32767 / Math.sqrt(a * a + 1 + b * b); A[2 * i] = Math.round(a * k); A[2 * i + 1] = Math.round(b * k);
      }
    }
  }
  return lift;
}

export { groundLift };
