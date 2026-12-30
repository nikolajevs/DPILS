/* The far models of the fighters worked out (src/game/far-models.js tells what they are and asks for them): by a helper
   beside the page (src/core/helpers.js), or by the page itself where it has none. Numbers in, numbers out.

   The vertices within a cube of `cell` metres that face one way become one, and the triangles that shrink to nothing or
   fall on one another go. A cube gathers what falls into it, each piece weighed by its area. The faces are told apart by
   the six ways they can face, so a thin thing (a barrel, a strap) keeps its two sides. What the pictures of the materials
   show — colour, roughness, metal, occlusion, glow; the relief of a normal map evens out — is taken into the vertices.

   m: { cells: [metres, …], unit: metres to a unit of the positions, skinned, parts: [{
     p, n (3 numbers to a vertex), m, nm (the matrices that take them into the frame of the model), index | null, flip (a
     mirroring matrix), j, w (the four bones of a vertex) | null, bone (of a stiff piece on a skeleton, −1 without),
     vc: the colour of each vertex, 3 numbers | null, uv: { name: 2 numbers to a vertex }, maps: { c, r, a, e: { d: RGBA bytes, size, uv: its name, m: its matrix } | null },
     col, glow: [r, g, b], rough, metal, spec, ao: numbers, rm, mm, paint: the map r tells the
     roughness, the metal, the paint of a car (src/render/metal.js); cut: the opacity under which a triangle is a hole, 0 if there are none, opacity }] }
   → per cell { position, normal (the fourth number: the share of paint), color, surf (roughness, metal, specular, occlusion), glow | null, skinIndex, skinWeight, index } */
const S = 18;   // numbers to a cube: weight, place 3, normal 3, colour 3, surface 4, glow 3, paint
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

class Bin {
  constructor(cell) { this.k = 1 / cell; this.map = new Map(); this.n = 0; this.a = new Float64Array(S * 1024); this.skin = []; this.tris = []; this.seen = new Set(); }
  cube(x, y, z, nx, ny, nz) {
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), way = ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
    const key = (((Math.floor(x * this.k) + 4096) * 8192 + Math.floor(y * this.k) + 4096) * 8192 + Math.floor(z * this.k) + 4096) * 8 + way;
    let i = this.map.get(key);
    if (i === undefined) { this.map.set(key, i = this.n++); if (S * this.n > this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; } }
    return i;
  }
  bone(i, j, w) { let l = this.skin[i]; if (!l) l = this.skin[i] = []; for (let q = 0; q < l.length; q += 2) if (l[q] === j) { l[q + 1] += w; return; } l.push(j, w); }
  tri(a, b, c) {
    if (a === b || b === c || a === c) return;
    if (b < a && b < c) { const q = a; a = b; b = c; c = q; } else if (c < a && c < b) { const q = c; c = b; b = a; a = q; }
    const key = (a * 65536 + b) * 65536 + c; if (this.seen.has(key)) return;
    this.seen.add(key); this.tris.push(a, b, c);
  }
}

// a part into the bin
function pour(bin, o, unit) {
  const n = o.p.length / 3, p = new Float32Array(3 * n), nn = new Float32Array(3 * n), id = new Uint32Array(n), m = o.m, q9 = o.nm;
  for (let i = 0; i < 3 * n; i += 3) {
    const x = o.p[i], y = o.p[i + 1], z = o.p[i + 2], a = o.n[i], b = o.n[i + 1], c = o.n[i + 2];
    p[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    const nx = q9[0] * a + q9[3] * b + q9[6] * c, ny = q9[1] * a + q9[4] * b + q9[7] * c, nz = q9[2] * a + q9[5] * b + q9[8] * c, l = 1 / (len(nx, ny, nz) || 1);
    nn[i] = nx * l; nn[i + 1] = ny * l; nn[i + 2] = nz * l;
    id[i / 3] = bin.cube(p[i] * unit, p[i + 1] * unit, p[i + 2] * unit, nx, ny, nz);
  }
  // a picture as a reader: where the texel of a corner begins in its bytes, read a little inside the triangle, off the seams
  const reader = t => {
    if (!t) return null;
    const f = o.uv[t.uv], w = t.size, k = t.m; if (!f) return null;
    return { d: t.d, f, at(i, j, l) { const u = f[2 * i] * 0.6 + (f[2 * j] + f[2 * l]) * 0.2, v = f[2 * i + 1] * 0.6 + (f[2 * j + 1] + f[2 * l + 1]) * 0.2, x = k[0] * u + k[3] * v + k[6], y = k[1] * u + k[4] * v + k[7]; return 4 * (Math.min(w - 1, Math.floor((y - Math.floor(y)) * w)) * w + Math.min(w - 1, Math.floor((x - Math.floor(x)) * w))); } };
  };
  const C = reader(o.maps.c), R = reader(o.maps.r), O = reader(o.maps.a), E = reader(o.maps.e), glows = o.glow[0] + o.glow[1] + o.glow[2] > 0;
  const t = [0, 0, 0], a = [0, 0, 0], h = [0, 0, 0], count = o.index ? o.index.length : n;
  for (let f = 0; f + 2 < count; f += 3) {
    for (let k = 0; k < 3; k++) t[k] = o.index ? o.index[f + k] : f + k;
    if (o.flip) { const q = t[1]; t[1] = t[2]; t[2] = q; }
    if (C) { h[0] = C.at(t[0], t[1], t[2]); h[1] = C.at(t[1], t[2], t[0]); h[2] = C.at(t[2], t[0], t[1]); }
    if (o.cut && (C ? (C.d[h[0] + 3] + C.d[h[1] + 3] + C.d[h[2] + 3]) / 765 : 1) * o.opacity < o.cut) continue;   // a hole, or glass
    const i0 = 3 * t[0], i1 = 3 * t[1], i2 = 3 * t[2], ex = p[i1] - p[i0], ey = p[i1 + 1] - p[i0 + 1], ez = p[i1 + 2] - p[i0 + 2], fx = p[i2] - p[i0], fy = p[i2 + 1] - p[i0 + 1], fz = p[i2 + 2] - p[i0 + 2];
    const w = len(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) + 1e-12;
    for (let k = 0; k < 3; k++) {   // each corner takes a third of the triangle
      const i = t[k], j = t[(k + 1) % 3], l = t[(k + 2) % 3], c = a[k] = id[i], q = S * c, r = bin.a;
      r[q] += w; r[q + 1] += w * p[3 * i]; r[q + 2] += w * p[3 * i + 1]; r[q + 3] += w * p[3 * i + 2]; r[q + 4] += w * nn[3 * i]; r[q + 5] += w * nn[3 * i + 1]; r[q + 6] += w * nn[3 * i + 2];
      const d = C && C.d, g = h[k], tint = o.vc; for (let v = 0; v < 3; v++) r[q + 7 + v] += w * (d ? LIN[d[g + v]] : 1) * o.col[v] * (tint ? tint[3 * i + v] : 1);
      let rough = o.rough, metal = o.metal; if (R) { const g = R.at(i, j, l); if (o.rm) rough *= R.d[g + 1] / 255; if (o.mm) metal *= R.d[g + 2] / 255; if (o.paint) r[q + 17] += w * R.d[g] / 255; }
      r[q + 10] += w * rough; r[q + 11] += w * metal; r[q + 12] += w * o.spec; r[q + 13] += w * (O ? 1 + (O.d[O.at(i, j, l)] / 255 - 1) * o.ao : 1);
      if (glows) { const g = E ? E.at(i, j, l) : 0; for (let v = 0; v < 3; v++) r[q + 14 + v] += w * o.glow[v] * (E ? LIN[E.d[g + v]] : 1); }
      if (o.j) { for (let s = 4 * i; s < 4 * i + 4; s++) if (o.w[s] > 0) bin.bone(c, o.j[s], o.w[s] * w); } else if (o.bone >= 0) bin.bone(c, o.bone, w);
    }
    bin.tri(a[0], a[1], a[2]);
  }
}
// what one bin has gathered into larger cubes
function again(bin, from, unit) {
  const r = from.a, to = new Uint32Array(from.n);
  for (let i = 0; i < from.n; i++) {
    const q = S * i; if (!r[q]) continue;   // only holes fell into it
    const w = unit / r[q], c = to[i] = bin.cube(r[q + 1] * w, r[q + 2] * w, r[q + 3] * w, r[q + 4], r[q + 5], r[q + 6]);
    for (let k = 0; k < S; k++) bin.a[S * c + k] += r[q + k];
    const l = from.skin[i]; if (l) for (let k = 0; k < l.length; k += 2) bin.bone(c, l[k], l[k + 1]);
  }
  for (let f = 0; f < from.tris.length; f += 3) bin.tri(to[from.tris[f]], to[from.tris[f + 1]], to[from.tris[f + 2]]);
}
// the arrays of a far model; the cubes no triangle uses are left out
function arrays(bin, skinned) {
  const at = new Int32Array(bin.n).fill(-1), used = []; for (const i of bin.tris) if (at[i] < 0) { at[i] = used.length; used.push(i); }
  const n = used.length, r = bin.a, position = new Float32Array(3 * n), normal = new Int8Array(4 * n), color = new Float32Array(3 * n), surf = new Uint8Array(4 * n), glow = new Float32Array(3 * n); let glows = false;
  const skinIndex = skinned ? new Uint16Array(4 * n) : null, skinWeight = skinned ? new Uint16Array(4 * n) : null;
  used.forEach((c, i) => {
    const q = S * c, w = 1 / r[q], l = 127 / (len(r[q + 4], r[q + 5], r[q + 6]) || 1);
    for (let k = 0; k < 3; k++) { position[3 * i + k] = r[q + 1 + k] * w; normal[4 * i + k] = Math.round(r[q + 4 + k] * l); color[3 * i + k] = r[q + 7 + k] * w; glow[3 * i + k] = r[q + 14 + k] * w; if (glow[3 * i + k] > 0.004) glows = true; }
    normal[4 * i + 3] = Math.round(127 * r[q + 17] * w);
    for (let k = 0; k < 4; k++) surf[4 * i + k] = Math.round(255 * Math.min(1, r[q + 10 + k] * w));
    if (!skinned) return;   // the four bones that hold it most, their shares of the whole
    const s = bin.skin[c], o = []; for (let k = 0; k < s.length; k += 2) o.push([s[k], s[k + 1]]);
    o.sort((x, y) => y[1] - x[1]); if (o.length > 4) o.length = 4;
    const sum = o.reduce((x, y) => x + y[1], 0); let left = 65535;
    for (let k = o.length - 1; k >= 0; k--) { const v = k ? Math.round(65535 * o[k][1] / sum) : left; skinIndex[4 * i + k] = o[k][0]; skinWeight[4 * i + k] = v; left -= v; }
  });
  return { position, normal, color, surf, glow: glows ? glow : null, skinIndex, skinWeight, index: (n > 65535 ? Uint32Array : Uint16Array).from(bin.tris, i => at[i]) };
}

function farWork({ cells, unit, skinned, parts }) {
  let bin = new Bin(cells[0]); for (const o of parts) pour(bin, o, unit);
  const out = [arrays(bin, skinned)];
  for (const c of cells.slice(1)) { const b = new Bin(c); again(b, bin, unit); out.push(arrays(b, skinned)); bin = b; }
  return out;
}

export { farWork };
