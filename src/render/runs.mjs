/* The runs a mesh is culled by (src/render/batch.js; cover, src/render/culling.js): where each begins, and where the last one ends, in its indices.
   A: the positions, x y z of each vertex; ix: the indices; most: the indices of a run, as a rule.

   But what is rare — the panes of one shop, the kerbs of one kind — is one material for the whole city, a few hundred
   triangles in all: its only run was a box kilometres wide, in view from everywhere and hidden by no house. On Kr.
   Valdemāra iela at the phone's settings (2026-12-26) 45 such calls of a frame, each with a program of its own, drew not
   one point. So a run ends too where the next triangle stands more than GAP metres off, or makes it wider than WIDE, once
   it has 1 / few of all the triangles. tools/runs-test.mjs checks it. */
const RUN = 3 * 256;   // the indices of a run (why so many: src/render/batch.js)
const GAP = 25, WIDE = 160, FEW = 512;
function runStarts(A, ix, most, few = FEW) {
  const n = ix.length, least = 3 * Math.ceil(n / 3 / few), out = [0];
  if (least >= most) { for (let a = most; a < n; a += most) out.push(a); out.push(n); return Int32Array.from(out); }
  let from = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let j = 0; j + 2 < n; j += 3) {
    const a = 3 * ix[j], b = 3 * ix[j + 1], c = 3 * ix[j + 2];
    const u0 = Math.min(A[a], A[b], A[c]), u1 = Math.max(A[a], A[b], A[c]), v0 = Math.min(A[a + 2], A[b + 2], A[c + 2]), v1 = Math.max(A[a + 2], A[b + 2], A[c + 2]);
    if (j - from >= most || j - from >= least && (Math.max(u0 - x1, x0 - u1, v0 - z1, z0 - v1) > GAP || Math.max(x1, u1) - Math.min(x0, u0) > WIDE || Math.max(z1, v1) - Math.min(z0, v0) > WIDE)) {
      out.push(from = j); x0 = z0 = Infinity; x1 = z1 = -Infinity;
    }
    if (u0 < x0) x0 = u0; if (u1 > x1) x1 = u1; if (v0 < z0) z0 = v0; if (v1 > z1) z1 = v1;
  }
  out.push(n); return Int32Array.from(out);
}

// the box round each of the runs `at`: x0, y0, z0, x1, y1, z1
function boxesOf(A, ix, at) {
  const B = new Float32Array(6 * (at.length - 1));
  for (let r = 0, o = 0; o < B.length; r++, o += 6) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let j = at[r], e = at[r + 1]; j < e; j++) {
      const k = 3 * ix[j], x = A[k], y = A[k + 1], z = A[k + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    B[o] = x0; B[o + 1] = y0; B[o + 2] = z0; B[o + 3] = x1; B[o + 4] = y1; B[o + 5] = z1;
  }
  return B;
}

export { FEW, GAP, RUN, WIDE, boxesOf, runStarts };
