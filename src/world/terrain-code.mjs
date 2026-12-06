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

// the text → Int16Array of nx × nz heights
function decodeHeights(s, nx, nz) {
  const q = new Int16Array(nx * nz); let p = 0;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    let z = CODE[s.charCodeAt(p++)];
    if (z === ESC) { z = (CODE[s.charCodeAt(p)] * B + CODE[s.charCodeAt(p + 1)]) * B + CODE[s.charCodeAt(p + 2)]; p += 3; }
    if (z < 0) throw new Error('terrain: bad character at ' + (p - 1));
    q[k] = guess(q, k, i, j, nx) + (z & 1 ? -(z + 1) / 2 : z / 2);
  }
  if (p !== s.length) throw new Error('terrain: ' + (s.length - p) + ' characters left over');
  return q;
}

/* The grid of a parsed terrain.js (window.TERRAIN): the heights of the text (enc 'med'), or of the older base64 of
   little-endian Int16 (no enc). */
function terrainHeights(T) {
  if (T.enc === 'med') return decodeHeights(T.h, T.nx, T.nz);
  const bin = atob(T.h), n = bin.length >> 1, q = new Int16Array(n);
  for (let k = 0; k < n; k++) q[k] = (bin.charCodeAt(2 * k) | bin.charCodeAt(2 * k + 1) << 8) << 16 >> 16;
  return q;
}

export { decodeHeights, encodeHeights, terrainHeights };
