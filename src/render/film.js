/* ---------- the film: from the light of the scene to the colours of the screen ----------
   Used by the last passes of src/render/post.js, and by the materials themselves where the scene is drawn straight to
   the screen (src/render/renderer.js: no float render targets). The numbers of a time of day — the contrast, the
   saturation, the tints of the shade and of the light — are in its key (src/render/lighting.js).

   The curve: every channel x goes to xⁿ / (xⁿ + k), with k chosen so that the mid grey of the scene (0.18) stays the mid
   grey of the picture, whatever the contrast n is, and scaled so that WHITE is white. The ACES fit it replaced has the
   same shoulder but a much harder toe: it took 0.02 to 0.007 (here 0.011), so everything in the shade of a clear day
   sank to black. Before the curve the channels are drawn a little together, after it apart again (the matrices of
   AgX for the sRGB primaries): a bright saturated light burns through its own hue to white as on film, instead of
   clipping to a flat patch of cyan or yellow. */
const WHITE = 10;   // the exposed light that is drawn as full white
const FILM_GLSL = `
const mat3 FILM_IN = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
const mat3 FILM_OUT = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
vec3 film(vec3 c, vec3 f) {   // f: the contrast, the half level, the gain to white (filmOf)
  c = pow(max(FILM_IN * c, vec3(0.0)), vec3(f.x));
  return clamp(FILM_OUT * (c / (c + f.y) * f.z), 0.0, 1.0);
}
vec3 toScreen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
`;
const filmOf = (n, out) => { const k = Math.pow(0.18, n) * (0.82 / 0.18); out.x = n; out.y = k; out.z = 1 + k / Math.pow(WHITE, n); return out; };

/* The grade over the curve, in the linear light of the screen: the shade takes one tint, the light another (both keep
   the brightness), then the colours gain saturation — the pale ones more than those already full, so the plaster and
   the sky open up while grass and signs do not turn to neon. */
const GRADE_GLSL = `
vec3 grade(vec3 c, vec3 shade, vec3 light, float sat) {
  const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
  float y = dot(c, Y);
  c *= mix(shade, light, smoothstep(0.02, 0.55, y));
  c *= y / max(dot(c, Y), 1e-5);
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), full = (hi - lo) / max(hi, 1e-4);
  return clamp(mix(vec3(y), c, 1.0 + (sat - 1.0) * (1.4 - full)), 0.0, 1.0);
}`;

/* The glow of the lens. The first pass takes the scene to a quarter of its size (each of the four taps averages 2 × 2
   pixels, the brightest weigh less: a glint of one pixel must not flash over the street) and lets through a small share
   of all light (VEIL: every lens has it, it ties the bright sky to what stands before it) and all of what is over the
   threshold of the time of day. Then down to 1/64, each time by the 13-tap filter of Jimenez (no blocks, no
   shimmer as the camera moves), and back up through a tent, every level laid over the finer one: a tight core round a
   lamp and a wide soft halo in one picture of a quarter of the screen. */
const VEIL = 0.03;
const GLOW_IN_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThresh; uniform float uExposure; varying vec2 vUv;
void main() {
  vec3 s = vec3(0.0); float w = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec3 c = clamp(textureLod(tSrc, vUv + (vec2(float(i), float(j)) * 2.0 - 1.0) * uPx, 0.0).rgb * uExposure, vec3(0.0), vec3(24.0));
    float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); s += c * k; w += k;
  }
  s /= w; float br = max(s.r, max(s.g, s.b));
  gl_FragColor = vec4(s * (${VEIL} + (1.0 - ${VEIL}) * max(br - uThresh, 0.0) / max(br, 1e-4)), 1.0);
}`;
const GLOW_DOWN_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
vec3 T(float x, float y) { return textureLod(tSrc, vUv + vec2(x, y) * uPx, 0.0).rgb; }
void main() {
  vec3 c = (T(-1.0, -1.0) + T(1.0, -1.0) + T(-1.0, 1.0) + T(1.0, 1.0)) * 0.125;
  c += (T(0.0, 0.0) * 4.0 + (T(-2.0, 0.0) + T(2.0, 0.0) + T(0.0, -2.0) + T(0.0, 2.0)) * 2.0 + T(-2.0, -2.0) + T(2.0, -2.0) + T(-2.0, 2.0) + T(2.0, 2.0)) * 0.03125;
  gl_FragColor = vec4(c, 1.0);
}`;
const GLOW_UP_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uMix; varying vec2 vUv;
vec3 T(float x, float y) { return textureLod(tSrc, vUv + vec2(x, y) * uPx, 0.0).rgb; }
void main() {
  vec3 c = T(0.0, 0.0) * 4.0 + (T(-1.0, 0.0) + T(1.0, 0.0) + T(0.0, -1.0) + T(0.0, 1.0)) * 2.0 + T(-1.0, -1.0) + T(1.0, -1.0) + T(-1.0, 1.0) + T(1.0, 1.0);
  gl_FragColor = vec4(c / 16.0, uMix);   // laid over the finer level: uMix of the wide light, the rest of the tight one
}`;

/* The edges and the crispness of the finished picture (its brightness is in alpha). The four samples of a pixel are
   averaged as light, before the curve: where a leaf or a wire stands against the sky, one sample of the sky outweighs
   three of the leaf, and the edge comes out as steps again. So the finished picture is smoothed once more along its
   edges (FXAA: the direction of the edge, the two ends of its step, a shift of the sample across it by how near the
   end is; and thin lines lose their breaks by the share of the pixel they do not fill). Away from edges the same five
   samples sharpen: more where the picture is soft, less where a bright or a dark limit is near (the weight of
   AMD's CAS), so asphalt, plaster and bricks gain bite without a light rim round the roofs. */
const EDGE_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp; varying vec2 vUv;
float Y(vec2 p) { return textureLod(tSrc, p, 0.0).a; }
void main() {
  vec4 m = textureLod(tSrc, vUv, 0.0);
  float n = Y(vUv + vec2(0.0, uPx.y)), s = Y(vUv - vec2(0.0, uPx.y)), e = Y(vUv + vec2(uPx.x, 0.0)), w = Y(vUv - vec2(uPx.x, 0.0));
  float hi = max(m.a, max(max(n, s), max(e, w))), lo = min(m.a, min(min(n, s), min(e, w))), range = hi - lo;
  if (range < max(0.055, hi * 0.17)) {   // no edge here: sharpen
    float k = -uSharp * sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0));
    gl_FragColor = vec4(clamp(m.rgb + ((n + s + e + w) * k + m.a) / (1.0 + 4.0 * k) - m.a, 0.0, 1.0), 1.0);
    return;
  }
  float ne = Y(vUv + uPx), sw = Y(vUv - uPx), nw = Y(vUv + vec2(-uPx.x, uPx.y)), se = Y(vUv + vec2(uPx.x, -uPx.y));
  float across = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m.a) + abs(ne + se - 2.0 * e);
  float along = abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m.a) + abs(sw + se - 2.0 * s);
  bool flat_ = across >= along;   // the edge runs along the row
  // what thin lines and lone pixels differ from their surroundings by
  float sub = clamp(abs((2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0 - m.a) / range, 0.0, 1.0);
  sub = smoothstep(0.0, 1.0, sub); sub *= sub * 0.6;
  float a = flat_ ? s : w, b = flat_ ? n : e, ga = abs(a - m.a), gb = abs(b - m.a);
  float side = ga >= gb ? -1.0 : 1.0, px = flat_ ? uPx.y : uPx.x;
  float mid = 0.5 * (m.a + (ga >= gb ? a : b)), g = 0.25 * max(ga, gb);
  vec2 p = vUv + (flat_ ? vec2(0.0, side * 0.5 * px) : vec2(side * 0.5 * px, 0.0)), d = flat_ ? vec2(uPx.x, 0.0) : vec2(0.0, uPx.y);
  // the ends of the step, walked both ways with growing strides
  float t0 = 0.0, t1 = 0.0, d0 = 0.0, d1 = 0.0; bool e0 = false, e1 = false;
  for (int i = 0; i < 9; i++) {
    float st = i < 4 ? 1.0 : i < 6 ? 2.0 : i < 8 ? 4.0 : 8.0;
    if (!e0) { t0 += st; d0 = Y(p - d * t0) - mid; e0 = abs(d0) >= g; }
    if (!e1) { t1 += st; d1 = Y(p + d * t1) - mid; e1 = abs(d1) >= g; }
    if (e0 && e1) break;
  }
  bool near0 = t0 < t1;
  float shift = ((near0 ? d0 : d1) < 0.0) != (m.a - mid < 0.0) ? 0.5 - min(t0, t1) / (t0 + t1) : 0.0;
  shift = max(shift, sub) * side * px;
  gl_FragColor = vec4(textureLod(tSrc, vUv + (flat_ ? vec2(0.0, shift) : vec2(shift, 0.0)), 0.0).rgb, 1.0);
}`;

// The slider still sets exactly the old number of scene pixels. Only enlarge the final colour image,
// at most twice along a side and up to 1.5 MP. Neither limit can lower the player's chosen resolution.
function frameSize(width, height, dpr, pr, enabled) {
  const scene = Math.min(dpr, pr);
  const w = Math.max(1, Math.floor(width * scene)), h = Math.max(1, Math.floor(height * scene));
  const limit = Math.min(dpr, 2 * scene, Math.sqrt(1500000 / (width * height)));
  const upscale = !!enabled && Math.floor(width * limit) > w && Math.floor(height * limit) > h;
  return { w, h, upscale, ratio: upscale ? limit : scene };
}

// Five bilinear samples in the finished, display-referred image. Restore local contrast lost in the
// stretch. Suppress grain and soften the correction on high-contrast steps (wires against the sky).
// Never introduce a colour outside the range of the neighbours, even at the edge of the canvas.
const UPSCALE_FRAG = `uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  vec3 n = texture2D(tSrc, vUv + vec2(0.0, uPx.y)).rgb;
  vec3 s = texture2D(tSrc, vUv - vec2(0.0, uPx.y)).rgb;
  vec3 e = texture2D(tSrc, vUv + vec2(uPx.x, 0.0)).rgb;
  vec3 w = texture2D(tSrc, vUv - vec2(uPx.x, 0.0)).rgb;
  vec3 lo = min(c, min(min(n, s), min(e, w)));
  vec3 hi = max(c, max(max(n, s), max(e, w)));
  float span = dot(hi - lo, vec3(0.299, 0.587, 0.114));
  float gain = smoothstep(0.008, 0.04, span) * mix(0.85, 0.32, smoothstep(0.15, 0.65, span));
  vec3 detail = c - 0.25 * (n + s + e + w);
  gl_FragColor = vec4(clamp(c + gain * detail, lo, hi), 1.0);
}`;

export { EDGE_FRAG, FILM_GLSL, GLOW_DOWN_FRAG, GLOW_IN_FRAG, GLOW_UP_FRAG, GRADE_GLSL, UPSCALE_FRAG, VEIL, filmOf, frameSize };
