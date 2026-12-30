/* The heights of terrain.js as text: the page, the game server (server/world.mjs) and the tools (tools/terrain.js,
   tools/crop-city.js) read and write the grid through this module.

   The grid is nx × nz heights in decimetres over `base` (Int16, row by row from the north-west corner). Each one is
   written as its difference from a guess made of the three neighbours before it — the median edge predictor of
   LOCO-I: the one to the west (a), to the north (b) and to the north-west (c) give min(a, b) or max(a, b) across an
   edge, a + b − c on a slope — folded to a non-negative number (0, −1, 1, −2, 2 … → 0, 1, 2, 3, 4 …). A number under 85
   is one character of ALPHA, a larger one the character ALPHA[85] and three more (base 86). The ground changes little
   from one node to the next, so nearly every node is one character from the first few of ALPHA: text that the server
   compresses well (brotli, server/compress.mjs), with no base64 in between to break the bytes apart. */
const ALPHA = '()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~', B = ALPHA.length, ESC = B - 1;
const CODE = new Int16Array(128).fill(-1); for (let k = 0; k < B; k++) CODE[ALPHA.charCodeAt(k)] = k;

function guess(q, k, i, j, nx) {
  if (!j) return i ? q[k - 1] : 0;
  if (!i) return q[k - nx];
  const a = q[k - 1], b = q[k - nx], c = q[k - nx - 1];
  return c >= Math.max(a, b) ? Math.min(a, b) : c <= Math.min(a, b) ? Math.max(a, b) : a + b - c;
}

// Int16Array of nx × nz heights → the text
function encodeHeights(q, nx, nz) {
  const out = [];
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const r = q[k] - guess(q, k, i, j, nx), z = r >= 0 ? 2 * r : -2 * r - 1;
    if (z < ESC) out.push(ALPHA[z]);
    else out.push(ALPHA[ESC], ALPHA[Math.floor(z / (B * B)) % B], ALPHA[Math.floor(z / B) % B], ALPHA[z % B]);
  }
  return out.join('');
}

// nx × nz values of the text from character p into q (from element o): the character after them
function decodeAt(s, p, q, o, nx, nz) {
  const v = o ? q.subarray(o, o + nx * nz) : q;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    let z = CODE[s.charCodeAt(p++)];
    if (z === ESC) { z = (CODE[s.charCodeAt(p)] * B + CODE[s.charCodeAt(p + 1)]) * B + CODE[s.charCodeAt(p + 2)]; p += 3; }
    if (z < 0) throw new Error('terrain: bad character at ' + (p - 1));
    v[k] = guess(v, k, i, j, nx) + (z & 1 ? -(z + 1) / 2 : z / 2);
  }
  return p;
}
// the text → Int16Array of nx × nz heights
function decodeHeights(s, nx, nz) {
  const q = new Int16Array(nx * nz), p = decodeAt(s, 0, q, 0, nx, nz);
  if (p !== s.length) throw new Error('terrain: ' + (s.length - p) + ' characters left over');
  return q;
}

/* The fine detail of the ground (terrain.js d, dm, dh: tools/terrain.js): what the 1 m lattice of the lidar adds to the
   bilinear heights of the coarse grid, in blocks of b × b nodes, only the blocks where it adds something. dm lists the
   blocks that are there, row by row: before each, the number of blocks skipped (one character of ALPHA under 85, else
   the character ALPHA[85] and four more, base 86). dh holds their values (in steps of d.q metres), block after block,
   each block like the heights above (the median guess inside the block). */
function encodeGaps(list) {
  const out = []; let prev = -1;
  for (const k of list) { const g = k - prev - 1; prev = k;
    if (g < ESC) out.push(ALPHA[g]);
    else out.push(ALPHA[ESC], ALPHA[Math.floor(g / (B * B * B)) % B], ALPHA[Math.floor(g / (B * B)) % B], ALPHA[Math.floor(g / B) % B], ALPHA[g % B]); }
  return out.join('');
}
function decodeGaps(s) {
  const out = []; let prev = -1;
  for (let p = 0; p < s.length;) {
    let g = CODE[s.charCodeAt(p++)];
    if (g === ESC) { g = ((CODE[s.charCodeAt(p)] * B + CODE[s.charCodeAt(p + 1)]) * B + CODE[s.charCodeAt(p + 2)]) * B + CODE[s.charCodeAt(p + 3)]; p += 4; }
    if (g < 0) throw new Error('terrain: bad block list at ' + (p - 1));
    out.push(prev += g + 1);
  }
  return out;
}
// the blocks (their indices, row by row, and Int16Array of b × b values each) → { dm, dh }
function encodeDetail(blocks, v, b) {
  const n = b * b, out = [];
  for (let t = 0; t < blocks.length; t++) out.push(encodeHeights(v.subarray(t * n, (t + 1) * n), b, b));
  return { dm: encodeGaps(blocks), dh: out.join('') };
}
// a parsed terrain.js → { blocks: [index …], v: Int16Array of b × b values a block } or null
function terrainDetail(T) {
  if (!T.d || !T.dm) return null;
  const b = T.d.b, blocks = decodeGaps(T.dm), v = new Int16Array(blocks.length * b * b); let p = 0;
  for (let t = 0; t < blocks.length; t++) p = decodeAt(T.dh, p, v, t * b * b, b, b);
  if (p !== T.dh.length) throw new Error('terrain: ' + (T.dh.length - p) + ' characters of detail left over');
  return { blocks, v };
}

/* The grid of a parsed terrain.js (window.TERRAIN): the heights of the text (enc 'med'), or of the older base64 of
   little-endian Int16 (no enc). */
function terrainHeights(T) {
  if (T.enc === 'med') return decodeHeights(T.h, T.nx, T.nz);
  const bin = atob(T.h), n = bin.length >> 1, q = new Int16Array(n);
  for (let k = 0; k < n; k++) q[k] = (bin.charCodeAt(2 * k) | bin.charCodeAt(2 * k + 1) << 8) << 16 >> 16;
  return q;
}

/* The fine detail as a lookup: per block of the lattice (row by row, d.nbx × d.nbz) its tile + 1 or 0, and the tiles of
   (b + 1) × (b + 1) values — a block with the first row and column of its neighbours to the east and south (0 where
   there is none), so that the bilinear value inside a block needs nothing else; the page sends the same tiles to the
   GPU. keep(x, z), if given, scales the value at each node (the page levels some places: src/world/terrain.js).
   A block of the file with nothing of its own but beside one with values on their common edge gets a tile too (its own
   values 0): the ground in its last row and column of cells runs up to its neighbours' first values. Without it the
   detail dropped to 0 there, a step along the edge (18 700 blocks, 65 of them by more than half a metre). */
function detailTiles(T, det, keep) {
  const { nbx, nbz, b } = T.d, n0 = det.blocks.length, a = b + 1, bb = b * b, idx = new Int32Array(nbx * nbz);
  det.blocks.forEach((k, i) => { idx[k] = i + 1; });
  const at = (bi, bj, i, j) => { if (bi >= nbx || bj >= nbz) return 0; const id = idx[bj * nbx + bi]; return id && id <= n0 ? det.v[(id - 1) * bb + j * b + i] : 0; };
  const blocks = det.blocks.slice();
  for (let bj = 0; bj < nbz; bj++) for (let bi = 0; bi < nbx; bi++) {
    if (idx[bj * nbx + bi]) continue;
    let e = at(bi + 1, bj + 1, 0, 0); for (let k = 0; k < b && !e; k++) e = at(bi + 1, bj, 0, k) || at(bi, bj + 1, k, 0);
    if (e) blocks.push(bj * nbx + bi);
  }
  for (let s = n0; s < blocks.length; s++) idx[blocks[s]] = s + 1;
  const n = blocks.length, t = new Int8Array(n * a * a);
  for (let s = 0; s < n; s++) {
    const k = blocks[s], bi = k % nbx, bj = (k - bi) / nbx, o = s * a * a;
    for (let j = 0; j < a; j++) for (let i = 0; i < a; i++) {
      let v = at(bi + (i === b ? 1 : 0), bj + (j === b ? 1 : 0), i % b, j % b);
      if (v && keep) v = Math.round(v * keep(T.d.x0 + (bi * b + i) * T.d.s, T.d.z0 + (bj * b + j) * T.d.s));
      t[o + j * a + i] = Math.max(-127, Math.min(127, v));
    }
  }
  return { nbx, nbz, b, a, x0: T.d.x0, z0: T.d.z0, s: T.d.s, q: T.d.q, idx, t, n };
}
// the detail at a point (metres) from detailTiles
function detailAt(D, x, z) {
  const gx = (x - D.x0) / D.s, gz = (z - D.z0) / D.s, bi = Math.floor(gx / D.b), bj = Math.floor(gz / D.b);
  if (bi < 0 || bj < 0 || bi >= D.nbx || bj >= D.nbz) return 0;
  const id = D.idx[bj * D.nbx + bi]; if (!id) return 0;
  let lx = gx - bi * D.b, lz = gz - bj * D.b, i = Math.floor(lx), j = Math.floor(lz);
  if (i > D.b - 1) i = D.b - 1; if (j > D.b - 1) j = D.b - 1; const fx = lx - i, fz = lz - j, a = D.a, o = (id - 1) * a * a + j * a + i, t = D.t;
  return ((t[o] * (1 - fx) + t[o + 1] * fx) * (1 - fz) + (t[o + a] * (1 - fx) + t[o + a + 1] * fx) * fz) * D.q;
}

/* The ground laid anew in a box [x0, z0, x1, z1] of the page: lay(x, z, y) gives the height of a node of the fine lattice that
   was y. T, q: the grid; D: its detailTiles, which take it (a block that has no tile yet gets one). The heights count from
   the ground at (−1487, 1263), as everywhere on the page */
function layGround(T, q, D, boxes, lay) {
  const grid = (x, z) => { const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.step)), gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.step)), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * T.nx + i;
    return ((q[k] * (1 - u) + q[k + 1] * u) * (1 - v) + (q[k + T.nx] * (1 - u) + q[k + T.nx + 1] * u) * v) * 0.1; };
  const ref = grid(-1487, 1263), aa = D.a * D.a, W = D.b * D.s, want = new Set();
  for (const [x0, z0, x1, z1] of boxes) for (let j = Math.floor((z0 - D.z0) / W); j <= Math.floor((z1 - D.z0) / W); j++) for (let i = Math.floor((x0 - D.x0) / W); i <= Math.floor((x1 - D.x0) / W); i++) want.add(j * D.nbx + i);
  const fresh = [...want].filter(k => !D.idx[k]); if (fresh.length) { const t = new Int8Array((D.n + fresh.length) * aa); t.set(D.t.subarray(0, D.n * aa)); D.t = t; for (const k of fresh) D.idx[k] = ++D.n; }
  for (const k of want) {
    const bi = k % D.nbx, bj = (k - bi) / D.nbx, o = (D.idx[k] - 1) * aa;
    for (let j = 0; j < D.a; j++) for (let i = 0; i < D.a; i++) { const x = D.x0 + (bi * D.b + i) * D.s, z = D.z0 + (bj * D.b + j) * D.s, g = grid(x, z) - ref, y = g + D.t[o + j * D.a + i] * D.q, w = lay(x, z, y); if (w !== y) D.t[o + j * D.a + i] = Math.max(-127, Math.min(127, Math.round((w - g) / D.q))); }
  }
  return D;
}

export { layGround, decodeHeights, detailAt, detailTiles, encodeDetail, encodeHeights, terrainDetail, terrainHeights };
