/* What the ground of the city hides of itself, apart from three and from the page.

   The base ground lies under the whole city and the areas of the map (woods, yards, industry) are painted over it: over
   half of the city it was shaded twice, and at night from the air the ground is most of the work of a frame. A triangle
   of the base that lies wholly under areas is not made at all (buildGround, src/world/ground.js).

   The city is a lattice of STEP metres. A cell is covered when one area holds all of it: its middle is in a triangle of
   the area and no outline of that area crosses it. So the base stays under every seam between two areas (they are cut to
   the relief apart, each in its own way) and under their soft edges, and MARGIN cells more, since the two layers lie on
   the heights to within a third of a metre each and are seen aslant. */
const STEP = 4, MARGIN = 1;

// HX, HY: half the size of the city → { add(rings, flat, tris): an area that is painted opaque; hides(x0, z0, x1, z1): whether areas cover the box }
function groundCover(HX, HY) {
  const NX = Math.ceil(2 * HX / STEP), NZ = Math.ceil(2 * HY / STEP), covered = new Uint8Array(NX * NZ), line = new Uint16Array(NX * NZ); let n = 0;
  const cx = x => (x + HX) / STEP, cz = z => (z + HY) / STEP, clampX = i => Math.max(0, Math.min(NX - 1, i));
  // the cells a side of an outline runs through, row by row
  function side(x1, z1, x2, z2) {
    if (z1 > z2) [x1, z1, x2, z2] = [x2, z2, x1, z1];
    const k = z2 > z1 ? (x2 - x1) / (z2 - z1) : 0;
    for (let j = Math.max(0, Math.floor(z1)), j1 = Math.min(NZ - 1, Math.floor(z2)); j <= j1; j++) {
      const a = k ? x1 + k * (Math.max(j, z1) - z1) : x1, b = k ? x1 + k * (Math.min(j + 1, z2) - z1) : x2, i1 = Math.floor(Math.max(a, b));
      for (let i = Math.max(0, Math.floor(Math.min(a, b))); i <= i1 && i < NX; i++) line[j * NX + i] = n;
    }
  }
  function add(rings, flat, tris) {
    if (++n > 65535) { line.fill(0); n = 1; }
    for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) side(cx(r[j]), cz(r[j + 1]), cx(r[i]), cz(r[i + 1]));
    for (let t = 0; t < tris.length; t += 3) {
      const a = 2 * tris[t], b = 2 * tris[t + 1], c = 2 * tris[t + 2], X = [cx(flat[a]), cx(flat[b]), cx(flat[c])], Z = [cz(flat[a + 1]), cz(flat[b + 1]), cz(flat[c + 1])];
      for (let j = Math.max(0, Math.ceil(Math.min(Z[0], Z[1], Z[2]) - 0.5)), j1 = Math.min(NZ - 1, Math.floor(Math.max(Z[0], Z[1], Z[2]) - 0.5)); j <= j1; j++) {
        const z = j + 0.5; let lo = Infinity, hi = -Infinity;
        for (let e = 0; e < 3; e++) { const f = (e + 1) % 3, d = Z[f] - Z[e]; if (Math.min(Z[e], Z[f]) > z || Math.max(Z[e], Z[f]) < z || d === 0) continue; const x = X[e] + (X[f] - X[e]) * (z - Z[e]) / d; lo = Math.min(lo, x); hi = Math.max(hi, x); }
        for (let i = Math.max(0, Math.ceil(lo - 0.5)); i <= hi - 0.5 && i < NX; i++) if (line[j * NX + i] !== n) covered[j * NX + i] = 1;
      }
    }
  }
  function hides(x0, z0, x1, z1) {
    if (x0 < -HX || z0 < -HY || x1 > HX || z1 > HY) return false;
    const i1 = clampX(Math.floor(cx(x1)) + MARGIN), j1 = Math.min(NZ - 1, Math.floor(cz(z1)) + MARGIN);
    for (let j = Math.max(0, Math.floor(cz(z0)) - MARGIN); j <= j1; j++) for (let i = clampX(Math.floor(cx(x0)) - MARGIN); i <= i1; i++) if (!covered[j * NX + i]) return false;
    return true;
  }
  return { add, hides };
}
/* The triangles of a mesh { flat, tris } that show, with the points they take: { flat, tris } */
function shownOf({ flat: F, tris: T }, hides) {
  const at = new Int32Array(F.length / 2).fill(-1), flat = [], tris = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = 2 * T[t], b = 2 * T[t + 1], c = 2 * T[t + 2];
    if (hides(Math.min(F[a], F[b], F[c]), Math.min(F[a + 1], F[b + 1], F[c + 1]), Math.max(F[a], F[b], F[c]), Math.max(F[a + 1], F[b + 1], F[c + 1]))) continue;
    for (let k = t; k < t + 3; k++) { const v = T[k]; if (at[v] < 0) { at[v] = flat.length / 2; flat.push(F[2 * v], F[2 * v + 1]); } tris.push(at[v]); }
  }
  return { flat, tris };
}

export { groundCover, shownOf };
