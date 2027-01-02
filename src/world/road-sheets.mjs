/* The asphalt of the streets as a height field: every carriageway is a sheet of triangles (src/world/streets.js), the
   index answers how high the asphalt lies under a point. Car tyres roll on it (wheelGround, src/world/road-surface.js),
   the skirts of the sidewalks stand on it. No page here: tools/road-sheets-test.mjs lays its own sheets.

   Where two streets meet, their sheets lie one over the other. Each is laid on the ground at its own vertices and runs
   straight between them, so the two are up to 20 cm apart, and nothing shows it: the asphalt writes no depth, the last
   one laid is seen. A wheel that took the nearer of the two jumped from one to the other in the middle of the crossing
   as onto a kerb — the road swarm (tools/road-swarm.mjs) found 1100 such steps of more than 6 cm. So between the sheets
   the wheel rolls on their mean, each weighed by how far the point lies inside its rim: a sheet comes in from nothing at
   its own rim, and the ground under the wheel has no edge. */
const S = 32;   // the cells of the index, m
const GAP = 0.4;    // the sheets this near to the level asked for lie on it: their chords follow the terrain to about 0.15 m
const SEAM = 0.01, RIM = 6;   // sheets this close are one; a rim farther than RIM does not matter

/* pos, idx: the vertices [x, y, z] and the triangles of the builder, the first ni of idx; lift(x, z): the ground that y
   is counted from; hx, hz: half the size of the city. Returns heightAt(x, z, level): the height of the asphalt within
   GAP of level; without a level that of the first sheet there; null off the asphalt */
function laySheets(pos, idx, ni, lift, hx, hz) {
  const n = ni / 3, P = pos, NX = Math.ceil(2 * hx / S) + 1, NZ = Math.ceil(2 * hz / S) + 1;
  const col = x => Math.floor((x + hx) / S), row = z => Math.floor((z + hz) / S), inX = i => Math.max(0, Math.min(NX - 1, i)), inZ = j => Math.max(0, Math.min(NZ - 1, j));
  /* heights per triangle corner, in triangle order: the builder is indexed, its triangle t owns vertices idx[3t..],
     not 3t.. — reading H[3t] of a per-vertex array gave the feet of the skirts strangers' heights (wedges and gaps at
     every junction) and, past the array's end, NaN: whole skirt triangles vanished from the kerb line */
  const H = new Float32Array(n * 3), D = new Float32Array(n * 10), cnt = new Int32Array(NX * NZ + 1);
  const cells = (k, fn) => { for (let j = Math.max(0, row(D[k + 7])); j <= Math.min(NZ - 1, row(D[k + 9])); j++) for (let i = Math.max(0, col(D[k + 6])); i <= Math.min(NX - 1, col(D[k + 8])); i++) fn(j * NX + i); };
  for (let t = 0; t < n; t++) {
    const k = t * 10; for (let e = 0; e < 3; e++) { const v = 3 * idx[3 * t + e]; D[k + 2 * e] = P[v]; D[k + 2 * e + 1] = P[v + 2]; H[3 * t + e] = P[v + 1] + lift(P[v], P[v + 2]); }
    D[k + 6] = Math.min(D[k], D[k + 2], D[k + 4]); D[k + 7] = Math.min(D[k + 1], D[k + 3], D[k + 5]); D[k + 8] = Math.max(D[k], D[k + 2], D[k + 4]); D[k + 9] = Math.max(D[k + 1], D[k + 3], D[k + 5]);
    cells(k, c => { cnt[c + 1]++; });
  }
  for (let c = 0; c < NX * NZ; c++) cnt[c + 1] += cnt[c];
  const list = new Int32Array(cnt[NX * NZ]), cur = cnt.slice(0, NX * NZ);
  for (let t = 0; t < n; t++) cells(t * 10, c => { list[cur[c]++] = t; });

  // the sheet of every triangle: the triangles that hang together by their vertices — one street, as it was laid
  const up = new Int32Array(P.length / 3).map((_, v) => v), root = v => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let t = 0; t < n; t++) { const a = root(idx[3 * t]); up[root(idx[3 * t + 1])] = a; up[root(idx[3 * t + 2])] = a; }
  const sheet = new Int32Array(n); for (let t = 0; t < n; t++) sheet[t] = root(idx[3 * t]);

  /* the rims of the sheets in a cell, for each sheet [x1, z1, x2, z2, …]: the edges that one triangle only has. An edge
     that touches the cell has both its triangles in the list of the cell. Made when a wheel first comes there */
  const rims = new Map();
  function rimsOf(cell) {
    let r = rims.get(cell); if (r) return r;
    const once = new Map(), by = new Map();
    for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
      const t = list[q], k = t * 10;
      for (let e = 0; e < 3; e++) {
        const a = k + 2 * e, b = k + 2 * ((e + 1) % 3), first = D[a] < D[b] || D[a] === D[b] && D[a + 1] < D[b + 1], i = first ? a : b, j = first ? b : a;
        const key = `${sheet[t]},${D[i]},${D[i + 1]},${D[j]},${D[j + 1]}`; once.set(key, once.has(key) ? null : [sheet[t], D[i], D[i + 1], D[j], D[j + 1]]);
      }
    }
    for (const e of once.values()) if (e) { const l = by.get(e[0]); if (l) l.push(e[1], e[2], e[3], e[4]); else by.set(e[0], e.slice(1)); }
    r = new Map(); for (const [k, l] of by) r.set(k, Float64Array.from(l));
    rims.set(cell, r); return r;
  }
  // how far the point lies inside the rim of a sheet, RIM at most
  function inRim(px, pz, of) {
    let best = RIM * RIM;
    for (let j = inZ(row(pz - RIM)); j <= inZ(row(pz + RIM)); j++) for (let i = inX(col(px - RIM)); i <= inX(col(px + RIM)); i++) {
      const r = rimsOf(j * NX + i).get(of); if (!r) continue;
      for (let k = 0; k < r.length; k += 4) {
        const ax = r[k] - px, az = r[k + 1] - pz, dx = r[k + 2] - r[k], dz = r[k + 3] - r[k + 1], l2 = dx * dx + dz * dz;
        let t = l2 ? -(ax * dx + az * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + t * dx, ez = az + t * dz, d = ex * ex + ez * ez; if (d < best) best = d;
      }
    }
    return Math.sqrt(best);
  }

  const of = [], at = [], off = [];   // the sheets over a point: their numbers, their heights, how far from the level asked for
  return function heightAt(px, pz, level = null) {
    const i = col(px), j = row(pz); if (i < 0 || j < 0 || i >= NX || j >= NZ) return null;
    const cell = j * NX + i; let m = 0;
    for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
      const t = list[q], k = t * 10;
      if (px < D[k + 6] || pz < D[k + 7] || px > D[k + 8] || pz > D[k + 9]) continue;
      const ax = D[k], az = D[k + 1], bx = D[k + 2], bz = D[k + 3], cx = D[k + 4], cz = D[k + 5];
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) continue;
      const u = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / det, v = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const a = t * 3, h = H[a] + u * (H[a + 1] - H[a]) + v * (H[a + 2] - H[a]);
      if (level === null) return h;
      const d = Math.abs(h - level); if (d >= GAP) continue;
      let s = 0; while (s < m && of[s] !== sheet[t]) s++;
      if (s < m && d >= off[s]) continue;   // a sheet folded over itself in a bend: its nearer leaf
      of[s] = sheet[t]; at[s] = h; off[s] = d; if (s === m) m++;
    }
    if (!m) return null; if (m === 1) return at[0];
    let lo = at[0], hi = at[0]; for (let s = 1; s < m; s++) { lo = Math.min(lo, at[s]); hi = Math.max(hi, at[s]); } if (hi - lo < SEAM) return (lo + hi) / 2;
    let sum = 0, all = 0; for (let s = 0; s < m; s++) { const w = inRim(px, pz, of[s]) + 1e-4; all += w; sum += w * at[s]; }
    return sum / all;
  };
}

export { laySheets };
