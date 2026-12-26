/* ---------- the blocks of a phone: ASTC and EAC ----------
   A phone has no BC7 and BC5; it has ASTC for colours and EAC (RG11) for the two halves of a normal, the same 16 bytes
   to a block of 4 × 4 texels. What stands here is what of the shaders of packer.mjs differs with the format.

   ASTC, one line through the colours of the block, as BC7 is taken. Its 128 bits, from the lowest: 11 the mode of the
   block (how many steps the line has), 2 the number of lines less one, 4 the kind of the ends, the ends; the steps of the
   texels lie from the highest bit down, each mirrored.
     nothing see-through: ends RGB, 16 steps (mode 0x242, kind 8);
     else: ends RGBA, 8 steps (mode 0x053, kind 12): the bits of the alpha come from the steps;
     one colour: a block that says it whole, with no loss (0xDFC, the "void extent").
   The ends are numbers of 192 levels: six bits and a digit of three (a trit); five trits are packed into eight bits that
   lie between the six-bit parts. The levels are 0, 1, 2, 4, 5, 6, 8 … 126 and the same mirrored from 255: a number is off
   by one at most. The second end must be the brighter one: with the other order the decoder reads other colours.

   EAC, for x and for y: a middle, one of 16 rows of 8 offsets and what they are multiplied by. The row that comes
   nearest is taken. Its bytes run from the highest, its texels down the columns. */
const ASTC = `
float weight(int k) { int w = solid > 0.5 ? k << 2 | k >> 2 : k << 3 | k; return float(w > 32 ? w + 1 : w); }
float most() { return solid > 0.5 ? 15.0 : 7.0; }
vec4 nearest(vec4 e) {
  bvec4 up = greaterThan(e, vec4(127.5)); vec4 l = mix(e, 255.0 - e, up), v = min(floor(l + 0.5), 126.0);
  v += mix(vec4(0.0), mix(vec4(-1.0), vec4(1.0), greaterThan(l, v)), equal(mod(v, 4.0), vec4(3.0)));
  v = mix(v, 255.0 - v, up); if (solid > 0.5) v.a = 255.0; return v;
}
uvec4 B;
void put(uint v, int at, int n) { int w = at >> 5, s = at & 31; B[w] |= v << s; if (s + n > 32) B[w + 1] |= v >> (32 - s); }
int trits(int a, int b, int c, int d, int e) {
  int C = c == 2 ? (b == 2 ? 12 | a : 3 | a << 2 | b << 4) : a | b << 2 | c << 4;
  return d == 2 && e == 2 ? 28 | (C & 3) | (C >> 2) << 5 : C | (e == 2 ? 3 << 5 | d << 7 : d << 5 | e << 7);
}
uvec4 pack(vec4 a, vec4 b, int S[16]) {
  if (dot(b.rgb - a.rgb, vec3(1.0)) < 0.0) { vec4 t = a; a = b; b = t; int m = int(most()); for (int i = 0; i < 16; i++) S[i] = m - S[i]; }
  B = uvec4(solid > 0.5 ? 0x242 | 8 << 13 : 0x053 | 12 << 13, 0, 0, 0);
  int M[8], D[8], n = solid > 0.5 ? 6 : 8;
  for (int i = 0; i < 8; i++) { int v = int((i & 1) == 0 ? a[i >> 1] : b[i >> 1]), up = v > 127 ? 1 : 0; if (up == 1) v = 255 - v; D[i] = i < n ? v & 3 : 0; M[i] = v >> 2 << 1 | up; }
  int T = trits(D[0], D[1], D[2], D[3], D[4]), U = trits(D[5], D[6], D[7], 0, 0);
  put(uint(M[0] | (T & 3) << 6 | M[1] << 8 | (T >> 2 & 3) << 14 | M[2] << 16 | (T >> 4 & 1) << 22), 17, 23);
  put(uint(M[3] | (T >> 5 & 3) << 6 | M[4] << 8 | (T >> 7) << 14), 40, 15);
  if (n == 6) put(uint(M[5] | (U & 3) << 6), 55, 8);
  else put(uint(M[5] | (U & 3) << 6 | M[6] << 8 | (U >> 2 & 3) << 14 | M[7] << 16 | (U >> 4 & 1) << 22), 55, 23);
  int bits = solid > 0.5 ? 4 : 3;
  for (int i = 0; i < 16; i++) { int s = S[i]; uint r = uint(bits == 4 ? (s & 1) << 3 | (s & 2) << 1 | (s & 4) >> 1 | s >> 3 : (s & 1) << 2 | (s & 2) | s >> 2); put(r, 128 - bits * (i + 1), bits); }
  return B;
}
uvec4 whole(vec4 c) { uvec4 v = uvec4(c) * 257u; return uvec4(0xFFFFFDFCu, 0xFFFFFFFFu, v.r | v.g << 16, v.b | v.a << 16); }`;

const ROWS = [[3, 6, 9, 15, 2, 5, 8, 14], [3, 7, 10, 13, 2, 6, 9, 12], [2, 5, 8, 13, 1, 4, 7, 12], [2, 4, 6, 13, 1, 3, 5, 12], [3, 6, 8, 12, 2, 5, 7, 11], [3, 7, 9, 11, 2, 6, 8, 10], [4, 7, 8, 11, 3, 6, 7, 10], [3, 5, 8, 11, 2, 4, 7, 10],
  [2, 6, 8, 10, 1, 5, 7, 9], [2, 5, 8, 10, 1, 4, 7, 9], [2, 4, 8, 10, 1, 3, 7, 9], [2, 5, 7, 10, 1, 4, 6, 9], [3, 4, 7, 10, 2, 3, 6, 9], [1, 2, 3, 10, 0, 1, 2, 9], [4, 6, 8, 9, 3, 5, 7, 8], [3, 5, 7, 9, 2, 4, 6, 8]];
const vec = a => `vec4(${a.map(v => v.toFixed(1)).join(', ')})`;
const EAC = `
const vec4 LOW[16] = vec4[16](${ROWS.map(r => vec(r.slice(0, 4).map(v => -v))).join(', ')});
const vec4 HIGH[16] = vec4[16](${ROWS.map(r => vec(r.slice(4))).join(', ')});
float value(float base, float mul, float off) { return clamp(base * 8.0 + 4.0 + off * (mul < 0.5 ? 1.0 : mul * 8.0), 0.0, 2047.0); }
uint turned(uint v) { return v >> 24 | (v >> 8 & 0xFF00u) | (v & 0xFF00u) << 8 | v << 24; }
uvec2 half5(vec2 pick) {
  float V[16], lo = 2047.0, hi = 0.0; for (int i = 0; i < 16; i++) { V[i] = dot(P[i], pick) * 2047.0 / 255.0; lo = min(lo, V[i]); hi = max(hi, V[i]); }
  float best = 1e12, base = 0.0, mul = 0.0; int row = 0;
  for (int r = 0; r < 16; r++) {
    float a = LOW[r].w, b = HIGH[r].w, m = clamp(floor((hi - lo) / ((b - a) * 8.0) + 0.5), 0.0, 15.0), k = m < 0.5 ? 1.0 : m * 8.0, c = clamp(floor(((lo + hi - (a + b) * k) * 0.5 - 4.0) / 8.0 + 0.5), 0.0, 255.0), sum = 0.0;
    vec4 L = clamp(c * 8.0 + 4.0 + LOW[r] * k, 0.0, 2047.0), H = clamp(c * 8.0 + 4.0 + HIGH[r] * k, 0.0, 2047.0);
    for (int i = 0; i < 16; i++) { vec4 x = abs(L - V[i]), y = abs(H - V[i]); x = min(x, y); x.xy = min(x.xy, x.zw); float e = min(x.x, x.y); sum += e * e; }
    if (sum < best) { best = sum; row = r; base = c; mul = m; }
  }
  uvec2 o = uvec2(uint(base) << 24 | uint(mul) << 20 | uint(row) << 16, 0u);
  for (int i = 0; i < 16; i++) {
    float v = V[(i & 3) << 2 | i >> 2], least = 1e6; uint k = 0u;   // down the columns
    for (int j = 0; j < 8; j++) { float e = abs(value(base, mul, j < 4 ? LOW[row][j] : HIGH[row][j - 4]) - v); if (e < least) { least = e; k = uint(j); } }
    int at = 45 - 3 * i; if (at >= 32) o.x |= k << (at - 32); else { o.y |= k << at; if (at > 29) o.x |= k >> (32 - at); }
  }
  return uvec2(turned(o.x), turned(o.y));
}`;

export { ASTC, EAC };
