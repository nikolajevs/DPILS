/* ---------- pictures packed for the video card: BC7 and BC5, a byte to a texel instead of four ----------
   A picture the page sends to the video card lies there as four bytes to a texel, however small its file: a picture of
   2048² is 1.4 MB of WebP and 21 MB on the card, and the city with its fighters, guns and cars came to 2.9 GB of them
   (counted 2026-12-25, docs/graphics.md «Память»). Every desktop card since 2009 reads BC7 (EXT_texture_compression_bptc):
   blocks of 4 × 4 texels of 16 bytes each, a quarter of the memory and fewer bytes to fetch in every draw. The files
   stay as they are, small WebP: BC7 files would be several times longer to load. The card packs them itself, in a
   fragment shader: a pixel of an RGBA32UI target is a block.

   Colours and the maps of roughness and metal: BC7, always its mode 6: one line through the colours of the block in RGBA,
   its ends 7 bits a channel and one more shared by the channels, 16 steps along it. The ends: the main axis of the
   colours, then twice fitted to the steps taken (least squares), the better kept. Normal maps, whose x and y have little
   to do with each other: BC5, a line of 8 steps for x and one for y; the shader works z out (three does it for the
   format: USE_PACKED_NORMALMAP). The normal is made one long first, so a smaller level keeps the direction it had.
   How near they come (measured on the pictures of the models, whole pictures compared): colours 48–51 dB, roughness and metal 37–50 dB,
   normals within half a degree.

   packer(gl) → { ok, encode, store }. ok: this card can, and a test picture came back as it was. It runs in a worker for
   the models (pack-worker.mjs) and in the renderer of the city for its own pictures (pack-city.js). */
const VERT = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }';
const FRAG = layers => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform ${layers ? 'sampler2DArray' : 'sampler2D'} tPic; uniform int uLod, uLayer; uniform bool uSrgb;
out uvec4 block;
const float W[16] = float[16](0.0, 4.0, 9.0, 13.0, 17.0, 21.0, 26.0, 30.0, 34.0, 38.0, 43.0, 47.0, 51.0, 55.0, 60.0, 64.0);
vec4 P[16];
float solid;   // 1: nothing of the block is see-through, and its alpha has to stay 255
// an end of the line as the format can say it: 7 bits a channel, the lowest bit shared
vec4 nearest(vec4 e) {
  vec4 a = clamp(floor(e * 0.5 + 0.5), 0.0, 127.0) * 2.0, b = clamp(floor((e - 1.0) * 0.5 + 0.5), 0.0, 127.0) * 2.0 + 1.0;
  if (solid > 0.5) return vec4(b.rgb, 255.0);
  vec4 p = a - e, q = b - e; return dot(p, p) <= dot(q, q) ? a : b;
}
// the step of every texel between the ends; → the sum of the squared errors
float steps(vec4 a, vec4 b, out int S[16]) {
  vec4 d = b - a; float l = max(dot(d, d), 1e-6), sum = 0.0;
  for (int i = 0; i < 16; i++) {
    int k = int(clamp(floor(dot(P[i] - a, d) / l * 15.0 + 0.5), 0.0, 15.0)); S[i] = k;
    vec4 r = floor(((64.0 - W[k]) * a + W[k] * b + 32.0) / 64.0) - P[i]; sum += dot(r, r);
  }
  return sum;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 4, last = textureSize(tPic, uLod).xy - 1;
  vec4 m = vec4(0.0); solid = 1.0;
  for (int i = 0; i < 16; i++) {
    ivec2 p = min(at + ivec2(i & 3, i >> 2), last);
    vec4 c = texelFetch(tPic, ${layers ? 'ivec3(p, uLayer)' : 'p'}, uLod);
    if (uSrgb) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb));   // the sampler has made it linear
    c = floor(c * 255.0 + 0.5); P[i] = c; m += c; if (c.a < 255.0) solid = 0.0;
  }
  m /= 16.0;
  mat4 C = mat4(0.0);
  for (int i = 0; i < 16; i++) { vec4 d = P[i] - m; C += outerProduct(d, d); }
  vec4 v = C[0]; if (C[1][1] > C[0][0]) v = C[1]; if (C[2][2] > max(C[0][0], C[1][1])) v = C[2]; if (C[3][3] > max(C[0][0], max(C[1][1], C[2][2]))) v = C[3];
  for (int i = 0; i < 6; i++) { v = C * v; v /= max(max(abs(v.x), abs(v.y)), max(max(abs(v.z), abs(v.w)), 1e-6)); }
  float l = dot(v, v); vec4 e0 = m, e1 = m;
  if (l > 1e-6) {
    v /= sqrt(l); float lo = 0.0, hi = 0.0;
    for (int i = 0; i < 16; i++) { float t = dot(P[i] - m, v); lo = min(lo, t); hi = max(hi, t); }
    e0 = clamp(m + v * lo, 0.0, 255.0); e1 = clamp(m + v * hi, 0.0, 255.0);
  }
  vec4 a = nearest(e0), b = nearest(e1); int S[16]; float err = steps(a, b, S);
  for (int n = 0; n < 2; n++) {   // the ends that fit the steps best
    float aa = 0.0, ab = 0.0, bb = 0.0; vec4 pa = vec4(0.0), pb = vec4(0.0);
    for (int i = 0; i < 16; i++) { float w = W[S[i]] / 64.0, u = 1.0 - w; aa += u * u; ab += u * w; bb += w * w; pa += u * P[i]; pb += w * P[i]; }
    float D = aa * bb - ab * ab; if (D < 1e-4) break;
    vec4 a2 = nearest(clamp((pa * bb - pb * ab) / D, 0.0, 255.0)), b2 = nearest(clamp((pb * aa - pa * ab) / D, 0.0, 255.0));
    int T[16]; float e = steps(a2, b2, T); if (e >= err) break;
    err = e; a = a2; b = b2; S = T;
  }
  if (S[0] > 7) { vec4 t = a; a = b; b = t; for (int i = 0; i < 16; i++) S[i] = 15 - S[i]; }   // the first step has 3 bits
  uvec4 A = uvec4(a), B = uvec4(b), p = A >> 1u, q = B >> 1u;
  uint lo = (B.x & 1u) | uint(S[0]) << 1, hi = 0u;
  for (int i = 1; i < 8; i++) lo |= uint(S[i]) << (4 * i);
  for (int i = 8; i < 16; i++) hi |= uint(S[i]) << (4 * (i - 8));
  block = uvec4(64u | p.x << 7 | q.x << 14 | p.y << 21 | q.y << 28, q.y >> 4 | p.z << 3 | q.z << 10 | p.w << 17 | q.w << 24 | (A.x & 1u) << 31, lo, hi);
}`;
const FRAG5 = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tPic; uniform int uLod;
out uvec4 block;
vec2 P[16];
uvec2 half5(vec2 pick) {
  float lo = 255.0, hi = 0.0; for (int i = 0; i < 16; i++) { float v = dot(P[i], pick); lo = min(lo, v); hi = max(hi, v); }
  lo = floor(lo + 0.5); hi = floor(hi + 0.5); uvec2 b = uvec2(uint(hi) | uint(lo) << 8, 0u); if (hi <= lo) return b;
  for (int i = 0; i < 16; i++) {
    uint k = uint(clamp(floor((hi - dot(P[i], pick)) / (hi - lo) * 7.0 + 0.5), 0.0, 7.0)); k = k == 0u ? 0u : k == 7u ? 1u : k + 1u;
    int at = 16 + 3 * i; if (at < 32) b.x |= k << at; if (at >= 32) b.y |= k << (at - 32); else if (at > 29) b.y |= k >> (32 - at);
  }
  return b;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 4, last = textureSize(tPic, uLod) - 1;
  for (int i = 0; i < 16; i++) { vec3 n = texelFetch(tPic, min(at + ivec2(i & 3, i >> 2), last), uLod).xyz * 2.0 - 1.0; float l = length(n); n = l > 1e-3 ? n / l : vec3(0.0, 0.0, 1.0); P[i] = (n.xy * 0.5 + 0.5) * 255.0; }
  block = uvec4(half5(vec2(1.0, 0.0)), half5(vec2(0.0, 1.0)));
}`;
const levelsOf = (w, h) => 1 + Math.floor(Math.log2(Math.max(w, h)));
const blocks = n => Math.max(1, (n + 3) >> 2);
// can be packed: WebGL takes a compressed picture only of whole blocks at its full size
const fits = (w, h) => w % 4 === 0 && h % 4 === 0;

function packer(gl) {
  const ext = gl.getExtension('EXT_texture_compression_bptc'), rg = gl.getExtension('EXT_texture_compression_rgtc'); if (!ext || !rg) return { ok: false };
  const progs = {}; let fb = null;
  function program(kind) {   // 0: a picture, 1: layers of them, 2: a normal map
    if (progs[kind]) return progs[kind];
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, kind === 2 ? FRAG5 : FRAG(kind)]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('bc7: ' + gl.getProgramInfoLog(p));
    const u = n => gl.getUniformLocation(p, n); return (progs[kind] = { p, lod: u('uLod'), layer: u('uLayer'), srgb: u('uSrgb'), vao: gl.createVertexArray() });
  }
  /* The picture in the texture tex, w × h, of n levels (and layers: 0 for a plain picture), into a new buffer of the video card →
     { buf, bytes, parts: [{ level, layer, w, h, at, n }] }. srgb: the texture is SRGB8_ALPHA8; normal: it is a normal map */
  function encode(tex, { w, h, n, layers = 0, srgb = false, normal = false }) {
    const q = program(normal ? 2 : layers ? 1 : 0), target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, parts = []; let bytes = 0;
    for (let y = 0; y < Math.max(1, layers); y++) for (let l = 0; l < n; l++) { const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), size = blocks(lw) * blocks(lh) * 16; parts.push({ level: l, layer: y, w: lw, h: lh, at: bytes, n: size }); bytes += size; }
    const rt = gl.createTexture(), buf = gl.createBuffer(); fb ||= gl.createFramebuffer();
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null);
    gl.bindTexture(gl.TEXTURE_2D, rt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, blocks(w), blocks(h));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_COPY);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(target, tex);
    gl.useProgram(q.p); gl.bindVertexArray(q.vao); gl.uniform1i(q.srgb, srgb ? 1 : 0);
    for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE]) gl.disable(c); gl.colorMask(true, true, true, true);
    for (const p of parts) {
      gl.viewport(0, 0, blocks(p.w), blocks(p.h)); gl.uniform1i(q.lod, p.level); gl.uniform1i(q.layer, p.layer);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, blocks(p.w), blocks(p.h), gl.RGBA_INTEGER, gl.UNSIGNED_INT, p.at);
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindVertexArray(null); gl.bindTexture(target, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(rt);
    return { buf, bytes, parts };
  }
  // the blocks of such a buffer as a new texture of the video card; nothing comes back to the page
  function store({ buf, parts }, { w, h, n, layers = 0, srgb = false, normal = false }) {
    const f = normal ? rg.COMPRESSED_RED_GREEN_RGTC2_EXT : srgb ? ext.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : ext.COMPRESSED_RGBA_BPTC_UNORM_EXT, target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, tex); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buf);
    if (layers) gl.texStorage3D(target, n, f, w, h, layers); else gl.texStorage2D(target, n, f, w, h);
    for (const p of parts) if (layers) gl.compressedTexSubImage3D(target, p.level, 0, 0, p.layer, p.w, p.h, 1, f, p.n, p.at); else gl.compressedTexSubImage2D(target, p.level, 0, 0, p.w, p.h, f, p.n, p.at);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindTexture(target, null);
    return tex;
  }
  // a picture there and back: whether this card packs and reads it right (a driver that does not leaves the pictures as they are)
  function test() {
    const S = 16, px = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) { const x = i % S, y = i >> 4; px.set([x * 16, 40 + y * 8, 255 - x * 12, y < 8 ? 255 : 255 - x * 9], 4 * i); }
    const tex = gl.createTexture(), back = gl.createTexture(), o = { w: S, h: S, n: 1 };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);   // the renderer of the city leaves them as its last picture had them
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const e = encode(tex, o), packed = store(e, o); gl.deleteBuffer(e.buf);
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform sampler2D t; out vec4 c; void main() { c = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }']]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D, back); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, back, 0);
    gl.bindTexture(gl.TEXTURE_2D, packed); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.viewport(0, 0, S, S); gl.bindVertexArray(progs[0].vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const got = new Uint8Array(px.length); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, got);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null);
    for (const t of [tex, back, packed]) gl.deleteTexture(t); gl.deleteProgram(p);
    let worst = 0; for (let i = 0; i < px.length; i++) worst = Math.max(worst, Math.abs(px[i] - got[i]));
    return !gl.getError() && worst <= 14;
  }
  let ok = false; while (gl.getError()) if (gl.isContextLost()) return { ok };
  try { ok = test(); } catch (e) { console.warn(e.message); }
  return { ok, encode, store };
}

export { fits, levelsOf, packer };
