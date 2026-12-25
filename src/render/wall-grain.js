import { GRAIN_GLSL, LAYER } from './grain.js';

/* ---------- the walls near the eye ----------
   What a wall is made of at its true size, and the depth of its windows: for the shaders of the bays (facadeMaterial,
   src/render/materials.js) and of the standard blocks (seriesMaterial, src/buildings/series.js). The atlas they read has a
   bay of 3.4 m in 256 texels: it says where the windows, the trims and the wall are, but a texel of it is as wide as a
   finger, its bricks were twice their size, and the windows lay in one plane with the wall.

   wallAxes  the axes of the wall at this point of it, in the space of the eye, and the size of the pixel on it: all the
             rest is reckoned in metres along the wall (x) and up it (y).
   recess    a window stands back in the wall. The look goes on from the face of the wall into the opening until it meets
             the frame (the plane at the depth D) or a jamb, the head or the sill on its way. The sun does the same the
             other way round, so the edge of the opening throws its shadow on the frame, the glass and the jamb.
   bricks    masonry, brick by brick: no picture, so no repeat and sharp edges at any distance. The joints lie deeper than
             the bricks: they are in the shade when the sun stands high or aside.
   plaster, fibres  the skin of a plastered wall and the grain of a board, from the array of src/render/grain.js. */
const WALL_GLSL = GRAIN_GLSL + `
vec3 wT, wB, wN, wE, wL; vec2 wDx, wDy; float wPx;   // along the wall, up, out of it; the look and the way to the sun in these axes; the pixel, metres
void wallAxes(vec3 N, vec3 P, vec3 sunL) {
  wN = N; wB = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; wT = normalize(cross(wN, wB)); mat3 M = mat3(wT, wB, wN);
  wDx = (dFdx(P) * M).xy; wDy = (dFdy(P) * M).xy; wPx = max(length(wDx), length(wDy)); wE = normalize(P) * M; wL = sunL * M;
}
// a coordinate over the wall (cells of the atlas) that changes by dX, dY from pixel to pixel: metres to its unit; negative: it runs the other way
vec2 unitOf(vec2 dX, vec2 dY) {
  vec2 u = vec2(dX.x, dY.x), v = vec2(dX.y, dY.y);
  return vec2(dot(u, vec2(wDx.x, wDy.x)) / max(dot(u, u), 1e-14), dot(v, vec2(wDx.y, wDy.y)) / max(dot(v, v), 1e-14));
}

float rJamb = 0.0, rSun = 1.0, rSky = 1.0, rIn = 0.0; vec2 rN = vec2(0.0);   // how much of the pixel is a jamb and which way it faces; the sun and the sky that reach this point; how far back it lies
/* p: the point of the wall in metres, r: the opening (left, bottom, right, top), arch: its head is half a circle, D: how
   deep it is. → the point of the window seen through p */
vec2 recess(vec2 p, vec4 r, bool arch, float D) {
  float R = 0.5 * (r.z - r.x), cx = r.x + R, cy = r.w - R;
  vec2 a = p - r.xy, b = r.zw - p; float inside = min(min(a.x, b.x), min(a.y, b.y));
  if (arch && p.y > cy) inside = min(inside, R - length(p - vec2(cx, cy)));
  if (inside <= 0.0) return p;
  vec2 o = wE.xy / max(-wE.z, 0.08), ao = max(abs(o), 1e-4), t = vec2(o.x > 0.0 ? b.x : a.x, o.y > 0.0 ? b.y : a.y) / ao;   // aside for a metre of depth; the depth at which a side is met
  bool up = t.y < t.x; float s = up ? t.y : t.x, k = up ? ao.y : ao.x; rN = up ? vec2(0.0, -sign(o.y)) : vec2(-sign(o.x), 0.0);
  if (arch) {
    vec2 q = p - vec2(cx, cy); float A = dot(o, o) + 1e-8, B = dot(q, o), h = B * B - A * (dot(q, q) - R * R);
    if (h > 0.0) { float w = (sqrt(h) - B) / A; vec2 e = q + o * w; if (e.y > 0.0) { s = w; k = abs(dot(o, normalize(e))); rN = -normalize(e); } }
  }
  rJamb = clamp((D - s) * k / wPx + 0.5, 0.0, 1.0);
  s = min(s, D) * smoothstep(0.0, 1.5 * wPx, inside); rIn = s;   // the edge that hides the frame stays as soft as the picture of it
  p += o * s; a = p - r.xy; b = r.zw - p; float top = arch && p.y > cy ? R - length(p - vec2(cx, cy)) : b.y;
  if (wL.z > 0.02) {   // back to the face of the wall towards the sun: is it within the opening there
    vec2 q = p + wL.xy / wL.z * s; float m = min(min(q.x - r.x, r.z - q.x), min(q.y - r.y, r.w - q.y));
    if (arch && q.y > cy) m = min(m, R - length(q - vec2(cx, cy)));
    rSun = smoothstep(-1.0, 1.0, m / (0.7 * wPx + 0.002 + 0.006 * s / wL.z));
  }
  // the sky: less of it in the corners, least of all under the head
  rSky = mix(1.0, (1.0 - 0.4 * exp(-max(min(a.x, b.x), 0.0) / (0.45 * D))) * (1.0 - 0.5 * exp(-max(top, 0.0) / (0.8 * D))) * (1.0 - 0.2 * exp(-max(a.y, 0.0) / (0.4 * D))), clamp(s / D, 0.0, 1.0));
  return p;
}

// the colour of the bricks of a house painted c on the map: the red of the palette is that of a drawing, fired clay is greyer
vec3 brickTone(vec3 c, float white) { return mix(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.78) * 0.85, c * 0.74, white); }
vec2 wSlope = vec2(0.0);   // the relief of the wall at this point, in its axes: added to the normal (wallNormal)
/* One brick: hs its half size with the joint, r the point from its middle, id its number, q the point on the wall. c comes
   in as the colour of the masonry and goes out as that of the point; white: silicate brick, 0: red. */
void brickAt(inout vec3 c, vec2 id, vec2 r, vec2 hs, vec2 q, vec2 dx, vec2 dy, float white) {
  vec2 fw = abs(dx) + abs(dy) + 1e-5, z = fw / (2.0 * hs); float wide = max(fw.x, fw.y);
  float h1 = h12(id + 3.7), h2 = h12(id * 1.9 + 17.0), h3 = h12(id * 2.7 + 5.1), each = 1.0 / (1.0 + dot(z, z)), arris = 1.0 - smoothstep(0.003, 0.014, wide), near = 1.0 - smoothstep(0.003, 0.012, pixelOf(dx, dy));
  vec2 g = hs - abs(r) - vec2(h2, h3) * vec2(0.004, 0.0022) * arris;   // each a little off its place
  vec3 red = c * mix(1.0, 0.74 + 0.52 * h1, each) * (1.0 + vec3(0.14, -0.03, -0.16) * (h2 - 0.5) * each); red = mix(red, red * vec3(0.5, 0.52, 0.66), step(0.9, h3) * each);   // burnt darker, now and then nearly black
  vec3 b = mix(red, c * mix(1.0, 0.9 + 0.2 * h1, each) * (1.0 + vec3(0.03, 0.0, -0.04) * (h2 - 0.5) * each), white);
  vec2 n = (vec2(h2, h3) - 0.5) * 0.06 * each;
  if (near > 0.0) {
    vec4 t = grainOf(textureGrad(uGrain, vec3((q + vec2(h1, h2)) / 0.8, ${LAYER.concrete}.0), dx / 0.8, dy / 0.8));
    b *= mix(1.0, t.z, near * mix(0.55, 0.4, white)); n += t.xy * near * mix(1.0, 0.7, white);
  }
  float jw = 0.0052, jx = seamOf(g.x, jw, 2.0 * hs.x, fw.x), jy = seamOf(g.y, jw, 2.0 * hs.y, fw.y), j = jx + jy - jx * jy;
  j = max(j, clamp((length(max(0.0095 - g, 0.0)) - 0.0043) / wide + 0.5, 0.0, 1.0) * arris);   // the corners knocked off
  n += sign(r) * (1.0 - smoothstep(vec2(jw), vec2(jw + 0.007), g)) * 0.7 * arris * (1.0 - j);
  vec3 m = mix(vec3(0.33, 0.29, 0.245), vec3(0.4, 0.385, 0.36), white) * (0.86 + 0.28 * h12(floor(q * vec2(9.0, 26.0))) * arris);
  c = mix(b, m, j); wSlope += n;
  rSun *= 1.0 - 0.8 * j * clamp(max(abs(wL.x) * 0.7, wL.y) / max(wL.z, 0.05), 0.0, 1.0);   // the joint lies in the shade of the brick beside it
}
/* A wall of it. white 0: the old red brick, 27 × 7.7 cm with its joint, a course of stretchers and one of headers in turn;
   1: the silicate brick of the Soviet blocks, 26 × 10 cm, every sixth course of headers. */
void bricks(inout vec3 c, vec2 q, vec2 dx, vec2 dy, float white) {
  vec2 s = white > 0.5 ? vec2(0.26, 0.1) : vec2(0.27, 0.0775); float row = floor(q.y / s.y);
  bool head = white > 0.5 ? mod(row, 6.0) > 4.5 : mod(row, 2.0) > 0.5; float len = head ? 0.5 * s.x : s.x;
  float x = (q.x + s.x * (head ? 0.25 : white > 0.5 ? 0.5 * mod(row, 2.0) : 0.5 * mod(floor(row * 0.5), 2.0))) / len, i = floor(x);
  brickAt(c, vec2(i, row), vec2(x - i - 0.5, q.y / s.y - row - 0.5) * vec2(len, s.y), 0.5 * vec2(len, s.y), q, dx, dy, white);
}
// the head of a window in a red wall: bricks on end, fanned out from its middle. l: the point from the middle of the edge, hw: half the width; → false: past it
bool fan(inout vec3 c, vec2 l, float hw, vec2 q, vec2 dx, vec2 dy) {
  float k = 1.0 + l.y * 0.45 / hw; const float H = 0.26;
  if (l.y < 0.0 || l.y > H || abs(l.x) > (hw + 0.02) * k) return false;
  float w = 2.0 * (hw + 0.02) / (2.0 * floor((hw + 0.02) / 0.0775) + 1.0), i = floor(l.x / k / w + 0.5);
  brickAt(c, vec2(i, floor(q.y / 0.5) + 700.0), vec2((l.x / k / w - i) * w * k, l.y - 0.5 * H), 0.5 * vec2(w * k, H), q, dx, dy, 0.0);
  return true;
}
// → how bright, how warm. The picture is laid twice, the second time four times as large and turned: no repeat shows
vec2 plaster(vec2 q, vec2 dx, vec2 dy, float relief) {
  float near = 1.0 - smoothstep(0.006, 0.03, pixelOf(dx, dy)); if (near <= 0.0) return vec2(1.0, 0.0);
  const vec2 S = vec2(0.3846, 0.7692); const vec2 S2 = S * 0.27;
  vec4 a = grainOf(textureGrad(uGrain, vec3(q * S, ${LAYER.plaster}.0), dx * S, dy * S)), b = grainOf(textureGrad(uGrain, vec3(vec2(q.y, -q.x) * S2 + 0.37, ${LAYER.plaster}.0), vec2(dx.y, -dx.x) * S2, vec2(dy.y, -dy.x) * S2));
  wSlope += (a.xy + 0.8 * vec2(-b.y, b.x)) * near * relief;
  return vec2(mix(1.0, a.z * mix(1.0, b.z, 0.7), near), (a.w + b.w) * near);
}
// boards: q.x along the grain
vec2 fibres(vec2 q, vec2 dx, vec2 dy, float relief, bool upright) {
  float near = 1.0 - smoothstep(0.004, 0.02, pixelOf(dx, dy)); if (near <= 0.0) return vec2(1.0, 0.0);
  vec4 a = grainOf(textureGrad(uGrain, vec3(q * vec2(0.8, 1.25), ${LAYER.wood}.0), dx * vec2(0.8, 1.25), dy * vec2(0.8, 1.25)));
  wSlope += (upright ? vec2(-a.y, a.x) : a.xy) * near * relief;
  return vec2(mix(1.0, a.z, near), a.w * near);
}
`;
// after the normal of the material is known: the relief of the wall, and the jamb turned its own way
const WALL_NORMAL = 'normal = normalize(mix(normal + wT * wSlope.x + wB * wSlope.y, wT * rN.x + wB * rN.y, rJamb));';
// the sun of this pixel, as src/render/lamp-shadows.js leaves it: in the shade of the opening and of the joints there is none
const SUN_LINE = 'directLight.color *= receiveShadow ? sunMoving() : 1.0;';
const wallSun = src => { if (!src.includes(SUN_LINE)) throw new Error('wall-grain: the line of the sun in lights_fragment_begin changed (src/render/lamp-shadows.js)'); return src.replace(SUN_LINE, SUN_LINE + ' directLight.color *= rSun;'); };
// the way to the sun in the space of the eye, for wallAxes
const SUN_DIR = '\n#if NUM_DIR_LIGHTS > 0\nvec3 sunV = directionalLights[ 0 ].direction;\n#else\nvec3 sunV = vec3(0.0);\n#endif\n';

// after begin_vertex: the metres along the wall, the way recess and the bricks count them (its normal turned a quarter)
const WALL_X = '\nvWx = dot((modelMatrix * vec4(transformed, 1.0)).xz, normalize(vec2(-normal.z, normal.x) + vec2(1e-6, 0.0)));';
const linGrey = hex => Math.pow(parseInt(hex.slice(1, 3), 16) / 255, 2.2).toFixed(4);   // a grey of the atlas as the shader reads it

export { SUN_DIR, WALL_GLSL, WALL_NORMAL, WALL_X, linGrey, wallSun };
