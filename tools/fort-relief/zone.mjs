/* The zone of the works: where the triangles of fortress-relief.js take the place of the city's own ground. */

// squared distance (in nodes) of every node to the nearest one with m = v (Felzenszwalb and Huttenlocher)
function dist2(m, W, H, v = 1) {
  const INF = 1e12, D = new Float32Array(W * H), n = Math.max(W, H), f = new Float64Array(n), o = new Float64Array(n), at = new Int32Array(n), z = new Float64Array(n + 1);
  for (let k = 0; k < W * H; k++) D[k] = m[k] === v ? 0 : INF;
  const line = len => { let k = 0; at[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) { let s; do { const p = at[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0); k++; at[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = at[k]; o[q] = (q - p) * (q - p) + f[p]; } };
  for (let i = 0; i < W; i++) { let any = false; for (let j = 0; j < H; j++) { f[j] = D[j * W + i]; any ||= f[j] < INF; } if (!any) continue; line(H); for (let j = 0; j < H; j++) D[j * W + i] = Math.min(INF, o[j]); }
  for (let j = 0; j < H; j++) { let any = false; for (let i = 0; i < W; i++) { f[i] = D[j * W + i]; any ||= f[i] < INF; } if (!any) continue; line(W); for (let i = 0; i < W; i++) D[j * W + i] = Math.min(INF, o[i]); }
  return D;
}
// r in nodes
const grow = (m, W, H, r) => { const d = dist2(m, W, H, 1), o = new Uint8Array(W * H); for (let k = 0; k < o.length; k++) o[k] = d[k] <= r * r ? 1 : 0; return o; };
const shrink = (m, W, H, r) => { const d = dist2(m, W, H, 0), o = new Uint8Array(W * H); for (let k = 0; k < o.length; k++) o[k] = d[k] > r * r ? 1 : 0; return o; };

// the connected parts of m = v: [label per node (from 1), size of each label]
function parts(m, W, H, v = 1) {
  const L = new Int32Array(W * H), size = [0], st = [];
  for (let s = 0; s < W * H; s++) { if (m[s] !== v || L[s]) continue; const id = size.length; let n = 0; L[s] = id; st.push(s);
    while (st.length) { const k = st.pop(), i = k % W, j = (k / W) | 0; n++; if (i > 0 && m[k - 1] === v && !L[k - 1]) { L[k - 1] = id; st.push(k - 1); } if (i < W - 1 && m[k + 1] === v && !L[k + 1]) { L[k + 1] = id; st.push(k + 1); } if (j > 0 && m[k - W] === v && !L[k - W]) { L[k - W] = id; st.push(k - W); } if (j < H - 1 && m[k + W] === v && !L[k + W]) { L[k + W] = id; st.push(k + W); } }
    size.push(n); }
  return [L, size];
}

/* the outlines of the nodes with m = 1 as closed rings of node coordinates [i, j, …] (half steps: between the nodes),
   the marked side on the left hand going round with j down the page; then thinned to within tol nodes */
function outlines(m, W, H, tol) {
  const next = new Map(), key = (i, j) => j * (2 * W + 2) + i, on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && m[j * W + i] === 1, put = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
  // corners of the cells (i, j) … (i + 1, j + 1) round a node, in doubled coordinates
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (m[j * W + i] !== 1) continue; const a = 2 * i, b = 2 * j;
    if (!on(i, j - 1)) put(key(a, b), key(a + 2, b)); if (!on(i + 1, j)) put(key(a + 2, b), key(a + 2, b + 2)); if (!on(i, j + 1)) put(key(a + 2, b + 2), key(a, b + 2)); if (!on(i - 1, j)) put(key(a, b + 2), key(a, b)); }
  const rings = [];
  for (const [s] of next) while (next.get(s) && next.get(s).length) { const r = []; let k = s, dir = -1;
    for (;;) { const o = next.get(k); if (!o || !o.length) break; let q = 0; if (o.length > 1 && dir >= 0) { const turn = c => { const d = c - k, e = d === 2 ? 0 : d === 2 * (2 * W + 2) ? 1 : d === -2 ? 2 : 3; return (e - dir + 4) % 4; }; q = turn(o[0]) === 1 ? 0 : turn(o[1]) === 1 ? 1 : 0; }   // at a corner two parts share: keep to the same part
      const c = o.splice(q, 1)[0], d = c - k; dir = d === 2 ? 0 : d === 2 * (2 * W + 2) ? 1 : d === -2 ? 2 : 3; r.push((k % (2 * W + 2)) / 2 - 0.5, Math.floor(k / (2 * W + 2)) / 2 - 0.5); k = c; if (k === s) break; }
    if (r.length >= 8) rings.push(r); }
  return rings.map(r => thin(smooth(r), tol)).filter(r => r.length >= 8);
}
// the steps of the raster drawn straight: the middles of its sides
function smooth(r) { const n = r.length / 2, o = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; o.push((r[2 * i] + r[2 * j]) / 2, (r[2 * i + 1] + r[2 * j + 1]) / 2); } return o; }
// Douglas and Peucker on a closed ring, begun at its two points furthest apart
function thin(r, tol) {
  const n = r.length / 2; let a = 0, b = 0, best = -1; for (let i = 0; i < n; i++) { const d = Math.hypot(r[2 * i] - r[0], r[2 * i + 1] - r[1]); if (d > best) { best = d; b = i; } }
  const keep = new Uint8Array(n); keep[a] = keep[b] = 1;
  const run = (i, j) => { const st = [[i, j]]; while (st.length) { const [p, q] = st.pop(); if (q - p < 2) continue; const x1 = r[2 * (p % n)], z1 = r[2 * (p % n) + 1], dx = r[2 * (q % n)] - x1, dz = r[2 * (q % n) + 1] - z1, l2 = dx * dx + dz * dz || 1; let m = -1, md = tol;
    for (let k = p + 1; k < q; k++) { const x = r[2 * (k % n)], z = r[2 * (k % n) + 1], t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x1 + dx * t - x, z1 + dz * t - z); if (d > md) { md = d; m = k; } } if (m >= 0) { keep[m % n] = 1; st.push([p, m], [m, q]); } } };
  run(a, b); run(b, a + n); const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(r[2 * i], r[2 * i + 1]); return o;
}

export { dist2, grow, outlines, parts, shrink };
