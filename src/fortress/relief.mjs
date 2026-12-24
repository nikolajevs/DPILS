/* ---- the works of the fortress as they stand: fortress-relief.js (window.FORT_LAND) ----
   Triangles laid over the ground points of the lidar (tools/fort-relief.mjs): the ramparts, the moats, the ravelins and
   the foot and the top of every retaining wall. The page draws them (ground.js) and walks on them, the server stands its
   bots on them: both read them here. Heights are metres above sea level.

   LAND = { u, x0, z0, h0, n: [vertices, triangles], t: text, base, water }: x and z in 1/u m from x0, z0, h in cm over h0.
   t is one number after another in base 43 (digits from the low one up, a digit with more to come 43 higher in ALPHA):
   the triangles in the order of a walk over them, each next to one before it. A walk begins with three vertices; then for
   every open side, the last one first, 0: nothing lies beyond it, 1: a new vertex, n: the vertex n − 1 before the
   newest. A new vertex is told by its difference from the corner of the parallelogram over the side.
   A wall is where two triangles share a side but not its heights. */
const ALPHA = '()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~', B = 43;
const CODE = new Int16Array(128).fill(-1); for (let k = 0; k < ALPHA.length; k++) CODE[ALPHA.charCodeAt(k)] = k;

function decodeLand(LAND) {
  const { u, x0, z0, h0, n: [nv, nt], t: s } = LAND, X = new Float32Array(nv), Z = new Float32Array(nv), H = new Float32Array(nv), T = new Int32Array(3 * nt), ix = new Int32Array(nv), iz = new Int32Array(nv), ih = new Int32Array(nv);
  let p = 0, v = 0, t = 0;
  const next = () => { let r = 0, m = 1; for (;;) { const d = CODE[s.charCodeAt(p++)]; if (d < B) { if (d < 0 || p > s.length) throw new Error('fortress-relief: bad character at ' + (p - 1)); return r + d * m; } r += (d - B) * m; m *= B; } };
  const diff = () => { const r = next(); return r & 1 ? -(r + 1) / 2 : r / 2; };
  const add = (x, z, h) => { ix[v] = x + diff(); iz[v] = z + diff(); ih[v] = h + diff(); return v++; };
  const sides = new Set(), open = [], tri = (a, b, c) => { T[3 * t] = a; T[3 * t + 1] = b; T[3 * t + 2] = c; t++; for (const [i, j, k] of [[a, b, c], [b, c, a], [c, a, b]]) { sides.add(i * nv + j); open.push(i, j, k); } };
  let lx = 0, lz = 0, lh = 0;
  while (t < nt) {
    const S = []; for (let k = 0; k < 3; k++) { const c = next(), q = c ? v - c : add(lx, lz, lh); lx = ix[q]; lz = iz[q]; lh = ih[q]; S.push(q); } tri(...S);
    while (open.length) { const c = open.pop(), b = open.pop(), a = open.pop(); if (sides.has(b * nv + a)) continue; const k = next(); if (!k) continue;
      tri(b, a, k === 1 ? add(ix[a] + ix[b] - ix[c], iz[a] + iz[b] - iz[c], ih[a] + ih[b] - ih[c]) : v - (k - 1)); }
  }
  for (let k = 0; k < nv; k++) { X[k] = x0 + ix[k] / u; Z[k] = z0 + iz[k] / u; H[k] = h0 + ih[k] / 100; }
  return { nv, nt, X, Z, H, T, ix, iz };
}

/* The triangles, looked up by cells of CELL metres. at(x, z): the height there, NaN outside the works; each: the triangles
   round a box; walls: the pieces of
   the retaining walls { ax, az, bx, bz, the ends; la, lb, the foot there; ha, hb, the top; nx, nz, the unit normal to the
   low side }; rim: the sides at the edge of the works with nothing beyond, [vertex, vertex, …], the works on the left */
const CELL = 4;
function landIndex(L) {
  const { nv, nt, X, Z, H, T, ix, iz } = L; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < nv; k++) { x0 = Math.min(x0, X[k]); x1 = Math.max(x1, X[k]); z0 = Math.min(z0, Z[k]); z1 = Math.max(z1, Z[k]); }
  const NX = Math.floor((x1 - x0) / CELL) + 1, NZ = Math.floor((z1 - z0) / CELL) + 1, off = new Int32Array(NX * NZ + 1);
  const cells = (t, f) => {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2], P = [a, b, c], i1 = Math.floor((Math.max(X[a], X[b], X[c]) - x0) / CELL), j1 = Math.floor((Math.max(Z[a], Z[b], Z[c]) - z0) / CELL);
    for (let j = Math.floor((Math.min(Z[a], Z[b], Z[c]) - z0) / CELL); j <= j1; j++) for (let i = Math.floor((Math.min(X[a], X[b], X[c]) - x0) / CELL); i <= i1; i++) {
      const cx = x0 + (i + 0.5) * CELL, cz = z0 + (j + 0.5) * CELL; let out = false;   // a side with the whole cell beyond it
      for (let e = 0; e < 3 && !out; e++) { const p = P[e], q = P[(e + 1) % 3], dx = X[q] - X[p], dz = Z[q] - Z[p]; out = dx * (cz - Z[p]) - dz * (cx - X[p]) < -(Math.abs(dx) + Math.abs(dz)) * CELL / 2 - 1e-3; }
      if (!out) f(j * NX + i); } };
  for (let t = 0; t < nt; t++) cells(t, c => off[c + 1]++); for (let c = 0; c < NX * NZ; c++) off[c + 1] += off[c];
  const list = new Int32Array(off[NX * NZ]), put = off.slice(0, NX * NZ); for (let t = 0; t < nt; t++) cells(t, c => { list[put[c]++] = t; });
  // the triangle at (x, z), −1 outside; where a side is shared, any of them
  const find = (x, z) => {
    const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1;
    for (let k = off[j * NX + i], e = off[j * NX + i + 1]; k < e; k++) { const t = list[k], a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2], ax = X[a], az = Z[a], bx = X[b], bz = Z[b], cx = X[c], cz = Z[c];
      if ((bx - ax) * (z - az) - (bz - az) * (x - ax) >= -1e-4 && (cx - bx) * (z - bz) - (cz - bz) * (x - bx) >= -1e-4 && (ax - cx) * (z - cz) - (az - cz) * (x - cx) >= -1e-4) return t; }
    return -1; };
  const over = (t, x, z) => { const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2], ux = X[b] - X[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vz = Z[c] - Z[a], D = ux * vz - uz * vx, dx = x - X[a], dz = z - Z[a]; return H[a] + ((dx * vz - dz * vx) * (H[b] - H[a]) + (ux * dz - uz * dx) * (H[c] - H[a])) / D; };
  const at = (x, z) => { const t = find(x, z); return t < 0 ? NaN : over(t, x, z); };
  // f(t) for the triangles whose cells a box touches, some of them more than once
  const each = (ax, az, bx, bz, f) => { for (let j = Math.max(0, Math.floor((az - z0) / CELL)); j <= Math.min(NZ - 1, Math.floor((bz - z0) / CELL)); j++) for (let i = Math.max(0, Math.floor((ax - x0) / CELL)); i <= Math.min(NX - 1, Math.floor((bx - x0) / CELL)); i++) for (let k = off[j * NX + i], e = off[j * NX + i + 1]; k < e; k++) f(list[k]); };
  // the sides with one triangle only; two of them in the same place are a wall
  const seen = new Set(); for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) seen.add(T[3 * t + e] * nv + T[3 * t + (e + 1) % 3]);
  const place = new Map(), pid = new Int32Array(nv); for (let k = 0; k < nv; k++) { const q = ix[k] * 1e6 + iz[k]; let p = place.get(q); if (p === undefined) place.set(q, p = k); pid[k] = p; }
  const lone = new Map(), walls = [], rim = []; for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = T[3 * t + e], b = T[3 * t + (e + 1) % 3]; if (!seen.has(b * nv + a)) lone.set(pid[a] * nv + pid[b], [a, b]); }
  for (const [key, [a, b]] of lone) {
    const o = lone.get(pid[b] * nv + pid[a]); if (!o) { rim.push(a, b); continue; } const [d, c] = o;   // d over b, c over a: the other side
    if (H[a] + H[b] < H[c] + H[d] || (H[a] + H[b] === H[c] + H[d] && key > pid[b] * nv + pid[a])) continue;   // told once, from its high side (on the left of a → b)
    const dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz); walls.push({ ax: X[a], az: Z[a], bx: X[b], bz: Z[b], la: H[c], lb: H[d], ha: H[a], hb: H[b], nx: dz / l, nz: -dx / l });
  }
  return { ...L, x0, z0, x1, z1, find, over, at, each, walls, rim };
}

export { ALPHA, B as DIGITS, decodeLand, landIndex };
