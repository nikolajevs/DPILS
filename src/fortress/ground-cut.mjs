import { Tris } from '../core/let-go.mjs';

/* ---- the ground of the city ends at the edge of the works ----
   The page draws the ground of the city as sheets laid on the height grid, without depth; under the works that grid is
   only their height at every fifth metre and stands over the foot of each wall. So the sheets are cut along the edge of
   the works (rim of relief.mjs), where the triangles of ground.js begin.

   cutter(L) → cut(P, s, tris, ox, oz): the triangles without what lies in the works. P: the corners, s numbers each, x the
   first of them and z the last, over ox, oz. → { tris, n, add, mix, on }: add the new corners [x, z, …], numbered on from
   the n old ones, mix [a, b, c, wa, wb, wc, …] the triangle each of them lies in and its weights there (a sheet is as high
   at them as it was), on whether it lies on the edge of the works; or null when nothing of it lies there. */
const S = 16, EPS = 1e-3;
function cutter(L) {
  const { X, Z, rim } = L, NX = Math.floor((L.x1 - L.x0) / S) + 1, NZ = Math.floor((L.z1 - L.z0) / S) + 1, cells = Array.from({ length: NX * NZ }, () => []), n = rim.length / 2, seen = new Int32Array(n).fill(-1);
  for (let k = 0; k < n; k++) { const a = rim[2 * k], b = rim[2 * k + 1];
    for (let j = Math.floor((Math.min(Z[a], Z[b]) - L.z0) / S); j <= Math.floor((Math.max(Z[a], Z[b]) - L.z0) / S); j++) for (let i = Math.floor((Math.min(X[a], X[b]) - L.x0) / S); i <= Math.floor((Math.max(X[a], X[b]) - L.x0) / S); i++) cells[j * NX + i].push(k); }
  let stamp = 0;
  const near = (x0, z0, x1, z1) => { const out = []; stamp++; if (stamp > 2e9) { seen.fill(-1); stamp = 0; }
    for (let j = Math.max(0, Math.floor((z0 - L.z0) / S)); j <= Math.min(NZ - 1, Math.floor((z1 - L.z0) / S)); j++) for (let i = Math.max(0, Math.floor((x0 - L.x0) / S)); i <= Math.min(NX - 1, Math.floor((x1 - L.x0) / S)); i++)
      for (const k of cells[j * NX + i]) { if (seen[k] === stamp) continue; seen[k] = stamp; const a = rim[2 * k], b = rim[2 * k + 1]; if (Math.max(X[a], X[b]) > x0 && Math.min(X[a], X[b]) < x1 && Math.max(Z[a], Z[b]) > z0 && Math.min(Z[a], Z[b]) < z1) out.push(k); }
    return out; };
  // the piece of the side p → q within a convex polygon (corners x, z, …), as two shares of it, or null
  const within = (P, px, pz, qx, qz) => { let t0 = 0, t1 = 1; const m = P.length / 2, s = Math.sign(area(P));
    for (let i = 0; i < m; i++) { const j = (i + 1) % m, ex = P[2 * j] - P[2 * i], ez = P[2 * j + 1] - P[2 * i + 1], l = Math.hypot(ex, ez) || 1, d0 = s * (ex * (pz - P[2 * i + 1]) - ez * (px - P[2 * i])) / l, d1 = s * (ex * (qz - P[2 * i + 1]) - ez * (qx - P[2 * i])) / l;
      if (d0 < EPS && d1 < EPS) return null; if (d0 < 0) t0 = Math.max(t0, d0 / (d0 - d1)); else if (d1 < 0) t1 = Math.min(t1, d0 / (d0 - d1)); }
    return (t1 - t0) * Math.hypot(qx - px, qz - pz) > 0.02 ? [t0, t1] : null; };
  // a convex polygon halved by the line through p and q
  const halve = (P, px, pz, qx, qz) => { const A = [], C = [], m = P.length / 2, dx = qx - px, dz = qz - pz, l = Math.hypot(dx, dz), side = i => { const d = (dx * (P[2 * i + 1] - pz) - dz * (P[2 * i] - px)) / l; return Math.abs(d) < EPS ? 0 : d; };
    for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = side(i), b = side(j); if (a >= 0) A.push(P[2 * i], P[2 * i + 1]); if (a <= 0) C.push(P[2 * i], P[2 * i + 1]);
      if (a * b < 0) { const t = a / (a - b), x = P[2 * i] + (P[2 * j] - P[2 * i]) * t, z = P[2 * i + 1] + (P[2 * j + 1] - P[2 * i + 1]) * t; A.push(x, z); C.push(x, z); } }
    return Math.abs(area(A)) > 1e-3 && Math.abs(area(C)) > 1e-3 ? [A, C] : [P]; };
  /* the polygon with every corner of the edge that lies on one of its sides: the works have a height of their own at each of
     them, and a sheet that ran straight past it stood off them by what the ground bends there */
  const alongRim = (P, rims) => { const o = [], m = P.length / 2; let more = false;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m, x = P[2 * i], z = P[2 * i + 1], dx = P[2 * j] - x, dz = P[2 * j + 1] - z, l = Math.hypot(dx, dz), on = []; o.push(x, z); if (l < 0.05) continue;
      for (const k of rims) { const v = rim[2 * k], t = ((X[v] - x) * dx + (Z[v] - z) * dz) / l; if (t > 0.02 && t < l - 0.02 && Math.abs((X[v] - x) * dz - (Z[v] - z) * dx) / l < 0.004) on.push([t, v]); }
      for (const [, v] of on.sort((a, b) => a[0] - b[0])) if (Math.hypot(o[o.length - 2] - X[v], o[o.length - 1] - Z[v]) > 0.02) { o.push(X[v], Z[v]); more = true; } }
    return more ? o : P; };
  const cut = (P0, s, tris, ox = 0, oz = 0) => {
    const out = new Tris(tris.length + 3000), add = [], mix = [], on = [], n0 = P0.length / s; let gone = 0;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2], ax = P0[s * a] + ox, az = P0[s * a + s - 1] + oz, bx = P0[s * b] + ox, bz = P0[s * b + s - 1] + oz, cx = P0[s * c] + ox, cz = P0[s * c + s - 1] + oz;
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
      if (x1 <= L.x0 || x0 >= L.x1 || z1 <= L.z0 || z0 >= L.z1) { out.push(a, b, c); continue; }
      const D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(D) < 1e-6) { out.push(a, b, c); continue; }
      const rims = near(x0, z0, x1, z1);
      if (!rims.length) { if (L.find(ax / 3 + bx / 3 + cx / 3, az / 3 + bz / 3 + cz / 3) < 0) out.push(a, b, c); else gone++; continue; }   // no edge near it: all in the works, or none of it
      let P = [[ax, az, bx, bz, cx, cz]]; const edge = (x, z) => rims.some(k => { const p = rim[2 * k], q = rim[2 * k + 1], dx = X[q] - X[p], dz = Z[q] - Z[p], l2 = dx * dx + dz * dz || 1, t = ((x - X[p]) * dx + (z - Z[p]) * dz) / l2; return t > -0.02 && t < 1.02 && Math.abs((x - X[p]) * dz - (z - Z[p]) * dx) < 0.004 * Math.sqrt(l2); });
      for (const k of rims) { const p = rim[2 * k], q = rim[2 * k + 1]; P = P.flatMap(R => within(R, X[p], Z[p], X[q], Z[q]) ? halve(R, X[p], Z[p], X[q], Z[q]) : [R]); }
      const keep = P.filter(R => { let x = 0, z = 0; const m = R.length / 2; for (let i = 0; i < m; i++) { x += R[2 * i] / m; z += R[2 * i + 1] / m; } return L.find(x, z) < 0; });
      if (keep.length === P.length) { out.push(a, b, c); continue; }   // cut or not, all of it stays
      gone++;
      const ids = new Map(), id = (x, z) => {
        if (Math.abs(x - ax) + Math.abs(z - az) < EPS) return a; if (Math.abs(x - bx) + Math.abs(z - bz) < EPS) return b; if (Math.abs(x - cx) + Math.abs(z - cz) < EPS) return c;
        const key = Math.round(x * 500) + ',' + Math.round(z * 500); let v = ids.get(key); if (v !== undefined) return v;
        const wb = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / D, wc = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / D;
        ids.set(key, v = n0 + add.length / 2); add.push(x - ox, z - oz); on.push(edge(x, z)); mix.push(a, b, c, 1 - wb - wc, wb, wc); return v; };
      for (const R0 of keep) { const R = alongRim(R0, rims), V = []; for (let i = 0; i < R.length; i += 2) V.push(id(R[i], R[i + 1]));
        if (R !== R0) { let x = 0, z = 0; const m = R0.length / 2; for (let i = 0; i < m; i++) { x += R0[2 * i] / m; z += R0[2 * i + 1] / m; } const o = id(x, z); for (let i = 0; i < V.length; i++) { const j = (i + 1) % V.length; if (V[i] !== V[j] && V[i] !== o && V[j] !== o) out.push(o, V[i], V[j]); } continue; }   // round its middle: on a side there are corners in a line now
        for (let i = 2; i < V.length; i++) if (V[0] !== V[i - 1] && V[i - 1] !== V[i] && V[0] !== V[i]) out.push(V[0], V[i - 1], V[i]); }
    }
    return gone ? { tris: out.list, n: n0, add, mix, on } : null;
  };
  cut.box = [L.x0, L.z0, L.x1, L.z1]; return cut;
}
function area(P) { let s = 0; const m = P.length / 2; for (let i = 0; i < m; i++) { const j = (i + 1) % m; s += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; } return s / 2; }

export { cutter };
