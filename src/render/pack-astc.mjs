/* ---------- the blocks of a phone: ASTC and EAC ----------
   A phone has no BC7 and BC5; it has ASTC for colours and EAC (RG11) for the two halves of a normal, the same 16 bytes
   to a block of 4 × 4 texels. The way to the ends of the line is that of packer.mjs; the shaders are written apart, because
   a phone has to compile them while the city is being built, one program after another, and nobody plays before the last
   one is done (docs/graphics.md «Память»). So: no arrays (a phone's card cannot index them, the compiler writes every
   loop out sixteen times over), the texels are fetched again in every loop, the steps lie in two words, four bits each,
   and how often a loop runs is told by a uniform (uAll, always 16), else a compiler writes it out all the same. By Mesa's
   compiler for the Mali-G76 a picture is 1230 instructions instead of 5930 and a normal map 300 instead of 9900, and each is
   compiled in hundredths of a second instead of 3–5 s. The card pays with fetches, 97 for a block of colours instead of 16
   and 576 for one of normals: all of them of the same 16 texels, about half a second for all pictures of the city (reckoned).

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
// the texel i of the block, 0…255; what it was before the sampler made it linear
const COLOUR = layers => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform ${layers ? 'sampler2DArray' : 'sampler2D'} tPic; uniform int uLod, uLayer, uAll; uniform bool uSrgb;
out uvec4 block;
ivec2 at, last;
bool solid;   // nothing of the block is see-through, and its alpha has to stay 255
vec4 texel(int i) {
  ivec2 p = min(at + ivec2(i & 3, i >> 2), last); vec4 c = texelFetch(tPic, ${layers ? 'ivec3(p, uLayer)' : 'p'}, uLod);
  if (uSrgb) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb));
  return floor(c * 255.0 + 0.5);
}
float weight(int k) { int w = solid ? k << 2 | k >> 2 : k << 3 | k; return float(w > 32 ? w + 1 : w); }   // 0…64
vec4 nearest(vec4 e) {   // an end as the format can say it
  bvec4 up = greaterThan(e, vec4(127.5)); vec4 l = mix(e, 255.0 - e, up), v = min(floor(l + 0.5), 126.0);
  v += mix(vec4(0.0), mix(vec4(-1.0), vec4(1.0), greaterThan(l, v)), equal(mod(v, 4.0), vec4(3.0)));
  v = mix(v, 255.0 - v, up); if (solid) v.a = 255.0; return v;
}
int trits(int a, int b, int c, int d, int e) {
  int C = c == 2 ? (b == 2 ? 12 | a : 3 | a << 2 | b << 4) : a | b << 2 | c << 4;
  return d == 2 && e == 2 ? 28 | (C & 3) | (C >> 2) << 5 : C | (e == 2 ? 3 << 5 | d << 7 : d << 5 | e << 7);
}
uvec2 three(uvec2 S) {   // eight steps of four bits → of three
  S = S & 0x07070707u | (S & 0x70707070u) >> 1; S = S & 0x003F003Fu | (S & 0x3F003F00u) >> 2; return S & 0xFFFu | S >> 4 & 0xFFF000u;
}
uvec2 mirrored(uvec2 v) {
  v = v >> 1 & 0x55555555u | (v & 0x55555555u) << 1; v = v >> 2 & 0x33333333u | (v & 0x33333333u) << 2;
  v = v >> 4 & 0x0F0F0F0Fu | (v & 0x0F0F0F0Fu) << 4; v = v >> 8 & 0x00FF00FFu | (v & 0x00FF00FFu) << 8; return v >> 16 | v << 16;
}
uvec4 pack(vec4 a, vec4 b, uvec2 S) {
  if (dot(b.rgb - a.rgb, vec3(1.0)) < 0.0) { vec4 t = a; a = b; b = t; S = (solid ? 0xFFFFFFFFu : 0x77777777u) - S; }
  ivec4 x = ivec4(a), y = ivec4(b), p = ivec4(greaterThan(x, ivec4(127))), q = ivec4(greaterThan(y, ivec4(127)));
  x += p * (255 - 2 * x); y += q * (255 - 2 * y); ivec4 M = x >> 2 << 1 | p, N = y >> 2 << 1 | q; x &= 3; y &= 3; if (solid) x.w = y.w = 0;
  int T = trits(x.x, y.x, x.y, y.y, x.z), U = trits(y.z, x.w, y.w, 0, 0);
  uint u = uint(M.x | (T & 3) << 6 | N.x << 8 | (T >> 2 & 3) << 14 | M.y << 16 | (T >> 4 & 1) << 22), v = uint(N.y | (T >> 5 & 3) << 6 | M.z << 8 | (T >> 7) << 14),
    w = solid ? uint(N.z | (U & 3) << 6) : uint(N.z | (U & 3) << 6 | M.w << 8 | (U >> 2 & 3) << 14 | N.w << 16 | (U >> 4 & 1) << 22);
  if (!solid) { S = three(S); S = uvec2(S.x | S.y << 24, S.y >> 8); }
  return uvec4((solid ? 0x10242u : 0x18053u) | u << 17, u >> 15 | v << 8 | w << 23, w >> 9, 0u) | uvec4(0u, 0u, mirrored(S).yx);
}
void main() {
  at = ivec2(gl_FragCoord.xy) * 4; last = textureSize(tPic, uLod).xy - 1;
  vec4 m = vec4(0.0), first = texel(0); bool one = true; solid = true;
  for (int i = 0; i < uAll; i++) { vec4 c = texel(i); m += c; if (c.a < 255.0) solid = false; if (c != first) one = false; }
  if (one) { uvec4 v = uvec4(first) * 257u; block = uvec4(0xFFFFFDFCu, 0xFFFFFFFFu, v.r | v.g << 16, v.b | v.a << 16); return; }
  m /= 16.0; mat4 C = mat4(0.0);
  for (int i = 0; i < uAll; i++) { vec4 d = texel(i) - m; C += outerProduct(d, d); }
  vec4 v = C[0]; if (C[1][1] > C[0][0]) v = C[1]; if (C[2][2] > max(C[0][0], C[1][1])) v = C[2]; if (C[3][3] > max(C[0][0], max(C[1][1], C[2][2]))) v = C[3];
  for (int i = 0; i < 6; i++) { v = C * v; v /= max(max(abs(v.x), abs(v.y)), max(max(abs(v.z), abs(v.w)), 1e-6)); }
  float l = dot(v, v), most = solid ? 15.0 : 7.0, err = 0.0; vec4 a = m, b = m, e0 = m, e1 = m; uvec2 S = uvec2(0u);
  if (l > 1e-6) {
    v /= sqrt(l); float lo = 0.0, hi = 0.0;
    for (int i = 0; i < uAll; i++) { float t = dot(texel(i) - m, v); lo = min(lo, t); hi = max(hi, t); }
    e0 = clamp(m + v * lo, 0.0, 255.0); e1 = clamp(m + v * hi, 0.0, 255.0);
  }
  for (int n = 0; n < 3; n++) {   // the main axis of the colours, then twice the ends that fit the steps best; the better is kept
    vec4 p = nearest(e0), q = nearest(e1), d = q - p; float k = max(dot(d, d), 1e-6), e = 0.0; uvec2 T = uvec2(0u);
    float aa = 0.0, ab = 0.0, bb = 0.0; vec4 pa = vec4(0.0), pb = vec4(0.0);
    for (int i = 0; i < uAll; i++) {   // the step of every texel between the ends, the sum of the squared errors, and what the ends that fit these steps best come from
      vec4 c = texel(i); int s = int(clamp(floor(dot(c - p, d) / k * most + 0.5), 0.0, most)); float w = weight(s);
      if (i < 8) T.x |= uint(s) << (4 * i); else T.y |= uint(s) << (4 * i - 32);
      vec4 r = floor(((64.0 - w) * p + w * q + 32.0) / 64.0) - c; e += dot(r, r);
      w /= 64.0; float u = 1.0 - w; aa += u * u; ab += u * w; bb += w * w; pa += u * c; pb += w * c;
    }
    if (n > 0 && e >= err) break;
    err = e; a = p; b = q; S = T; if (n == 2) break;
    float D = aa * bb - ab * ab; if (D < 1e-4) break;
    e0 = clamp((pa * bb - pb * ab) / D, 0.0, 255.0); e1 = clamp((pb * aa - pa * ab) / D, 0.0, 255.0);
  }
  block = pack(a, b, S);
}`;

const ROWS = [[3, 6, 9, 15], [3, 7, 10, 13], [2, 5, 8, 13], [2, 4, 6, 13], [3, 6, 8, 12], [3, 7, 9, 11], [4, 7, 8, 11], [3, 5, 8, 11], [2, 6, 8, 10], [2, 5, 8, 10], [2, 4, 8, 10], [2, 5, 7, 10], [3, 4, 7, 10], [1, 2, 3, 10], [4, 6, 8, 9], [3, 5, 7, 9]];
// the lower four offsets of a row; the upper four are these mirrored, one less
const vec = a => `vec4(${a.map(v => v.toFixed(1)).join(', ')})`;
const SLOPES = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tPic; uniform int uLod, uAll;
out uvec4 block;
const vec4 LOW[16] = vec4[16](${ROWS.map(r => vec(r.map(v => -v))).join(', ')});
ivec2 at, last;
float slope(int i, int way) {   // x or y of the normal of the texel i, 0…2047
  vec3 n = texelFetch(tPic, min(at + ivec2(i & 3, i >> 2), last), uLod).xyz * 2.0 - 1.0; float l = length(n); n = l > 1e-3 ? n / l : vec3(0.0, 0.0, 1.0);
  return ((way == 0 ? n.x : n.y) * 0.5 + 0.5) * 255.0 * 2047.0 / 255.0;
}
uint turned(uint v) { return v >> 24 | (v >> 8 & 0xFF00u) | (v & 0xFF00u) << 8 | v << 24; }
void main() {
  at = ivec2(gl_FragCoord.xy) * 4; last = textureSize(tPic, uLod) - 1;
  for (int h = 0; h < 2; h++) {
    float lo = 2047.0, hi = 0.0; for (int i = 0; i < uAll; i++) { float v = slope(i, h); lo = min(lo, v); hi = max(hi, v); }
    float best = 1e12, base = 0.0, mul = 0.0; int row = 0; vec4 L = vec4(0.0), H = L;
    for (int r = 0; r < uAll; r++) {
      float a = LOW[r].w, b = -a - 1.0, m = clamp(floor((hi - lo) / ((b - a) * 8.0) + 0.5), 0.0, 15.0), k = m < 0.5 ? 1.0 : m * 8.0, c = clamp(floor(((lo + hi - (a + b) * k) * 0.5 - 4.0) / 8.0 + 0.5), 0.0, 255.0), sum = 0.0;
      vec4 l = clamp(c * 8.0 + 4.0 + LOW[r] * k, 0.0, 2047.0), u = clamp(c * 8.0 + 4.0 + (-LOW[r] - 1.0) * k, 0.0, 2047.0);
      for (int i = 0; i < uAll; i++) { float v = slope(i, h); vec4 x = min(abs(l - v), abs(u - v)); x.xy = min(x.xy, x.zw); float e = min(x.x, x.y); sum += e * e; }
      if (sum < best) { best = sum; row = r; base = c; mul = m; L = l; H = u; }
    }
    uvec2 o = uvec2(uint(base) << 24 | uint(mul) << 20 | uint(row) << 16, 0u);
    for (int i = 0; i < uAll; i++) {
      float v = slope((i & 3) << 2 | i >> 2, h); vec4 x = abs(L - v), y = abs(H - v), z = min(x, y); z.xy = min(z.xy, z.zw); float e = min(z.x, z.y);   // down the columns
      uint k = x.x == e ? 0u : x.y == e ? 1u : x.z == e ? 2u : x.w == e ? 3u : y.x == e ? 4u : y.y == e ? 5u : y.z == e ? 6u : 7u;
      int s = 45 - 3 * i; if (s >= 32) o.x |= k << (s - 32); else { o.y |= k << s; if (s > 29) o.x |= k >> (32 - s); }
    }
    o = uvec2(turned(o.x), turned(o.y)); if (h == 0) block.xy = o; else block.zw = o;
  }
}`;

export { COLOUR, SLOPES };
