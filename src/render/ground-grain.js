import { LITE } from './device.js';
import { GRAIN_GLSL, LAYER } from './grain.js';

/* ---------- the grain of the ground near the eye ----------
   How the asphalt, the pavers and the trodden earth take their grain from the array of src/render/grain.js (the shader:
   groundMaterial, src/render/materials.js). The asphalt and the earth are laid in hexagons, each with the picture shifted
   and turned at random (HEX_GLSL): no repeat shows, near or from the air. The pavers need no picture of their joints: the
   shader draws each stone (PAVERS_GLSL), sharp at any distance, no two the same. */

/* Hex tiling without repeats (Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 2022): the plane is cut into hexagons,
   each takes the picture at a random shift and turn, and the three round a point blend by how near their centres are
   (falloff power 7, so the seams are narrow; the brighter sample wins a little there and the stones stay whole). One
   arithmetic hash gives a hexagon its shift and turn. */
const HEX_GLSL = `
struct HexT { vec2 uv1, uv2, uv3; mat2 r1, r2, r3; vec3 w; };
vec3 hexRnd(vec2 v) { vec3 p = fract(vec3(v.xyx) * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yzz) * p.zyx); }
void hexCell(vec2 st, vec2 v, out vec2 uv, out mat2 r) {
  vec3 h = hexRnd(v); float a = h.z * 6.2831853, c = cos(a), s = sin(a); r = mat2(c, -s, s, c);
  vec2 cen = vec2(v.x + 0.5 * v.y, 0.8660254 * v.y) / 3.4641016;
  uv = r * (st - cen) + cen + h.xy;
}
HexT hexTiles(vec2 st) {
  vec2 sk = st * 3.4641016; sk = vec2(sk.x - 0.57735027 * sk.y, 1.15470054 * sk.y);
  vec2 b = floor(sk); vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
  float s = step(0.0, -t.z), s2 = 2.0 * s - 1.0;
  HexT h; h.w = vec3(-t.z * s2, s - t.y * s2, s - t.x * s2);
  hexCell(st, b + vec2(s), h.uv1, h.r1); hexCell(st, b + vec2(s, 1.0 - s), h.uv2, h.r2); hexCell(st, b + vec2(1.0 - s, s), h.uv3, h.r3);
  return h;
}
vec3 hexSharp(HexT h, vec3 v) { vec3 w2 = h.w * h.w, W = mix(vec3(1.0), v, 0.4) * w2 * w2 * w2 * h.w; return W / (W.x + W.y + W.z); }
`;

/* What every ground takes from the array. p: metres of the world, dx, dy: how it changes from pixel to pixel (taken
   before any branch). The stones show where the narrow side of a pixel is under two centimetres: by the size of the
   pixel, not by the distance, so a scope brings them back. */
const GROUND_GLSL = GRAIN_GLSL + HEX_GLSL + `
float gCrack = 1.0;   // the cracks of the asphalt at this point, for the old stretches (groundMaterial)
vec4 hexGrain(vec2 st, float L, vec2 gx, vec2 gy) {
#if ${LITE ? 1 : 0}
  return grainOf(textureGrad(uGrain, vec3(st, L), gx, gy));
#else
  HexT h = hexTiles(st);
  vec4 a = grainOf(textureGrad(uGrain, vec3(h.uv1, L), h.r1 * gx, h.r1 * gy)), b = grainOf(textureGrad(uGrain, vec3(h.uv2, L), h.r2 * gx, h.r2 * gy)), c = grainOf(textureGrad(uGrain, vec3(h.uv3, L), h.r3 * gx, h.r3 * gy));
  vec3 w = hexSharp(h, vec3(a.z, b.z, c.z));
  return vec4(w.x * (transpose(h.r1) * a.xy) + w.y * (transpose(h.r2) * b.xy) + w.z * (transpose(h.r3) * c.xy), dot(w, vec3(a.z, b.z, c.z)), dot(w, vec3(a.w, b.w, c.w)));
#endif
}
// the stains (x, against the mean) and the cracks (y, 1: none) of an old street
vec2 streetWear(vec2 p, vec2 dx, vec2 dy) {
  vec2 st = p / 4.6, gx = dx / 4.6, gy = dy / 4.6;
#if ${LITE ? 1 : 0}
  vec2 m = textureGrad(uGrain, vec3(st, ${LAYER.wear}.0), gx, gy).zw;
#else
  HexT h = hexTiles(st); vec3 w = hexSharp(h, vec3(1.0));
  vec2 m = w.x * textureGrad(uGrain, vec3(h.uv1, ${LAYER.wear}.0), h.r1 * gx, h.r1 * gy).zw + w.y * textureGrad(uGrain, vec3(h.uv2, ${LAYER.wear}.0), h.r2 * gx, h.r2 * gy).zw + w.z * textureGrad(uGrain, vec3(h.uv3, ${LAYER.wear}.0), h.r3 * gx, h.r3 * gy).zw;
#endif
  return vec2(m.x * m.x * 4.0, m.y);
}
vec4 asphaltGrain(vec2 p, vec2 dx, vec2 dy) {
  vec2 m = streetWear(p, dx, dy); gCrack = m.y;
  float near = 1.0 - smoothstep(0.012, 0.03, pixelOf(dx, dy)); vec4 g = vec4(0.0, 0.0, m.x, 0.0);
  if (near > 0.0) { vec4 s = hexGrain(p * 0.8, ${LAYER.asphalt}.0, dx * 0.8, dy * 0.8); g = vec4(s.xy * near, m.x * mix(1.0, s.z, near), s.w * near); }
  return g;
}
vec4 earthGrain(vec2 p, vec2 dx, vec2 dy) {
  float near = 1.0 - smoothstep(0.025, 0.07, pixelOf(dx, dy)); vec4 g = vec4(0.0, 0.0, 1.0, 0.0);
  if (near > 0.0) { vec4 s = hexGrain(p * 0.625, ${LAYER.earth}.0, dx * 0.625, dy * 0.625); g = vec4(s.xy * near, mix(1.0, s.z, near), s.w * near); }
  return g;
}
`;

/* The pavers, as the sidewalks of the city are laid (Mapillary 2020–2024). q: metres of the pattern, x along the course
   and y across it; dx, dy: how it changes from pixel to pixel. Kinds:
     0  the rounded stones of the old town (Rīgas iela by the park): courses 16 cm wide along the walk, 14–22 cm long
     1  the 20 × 10 cm brick in courses along the walk (Saules iela, Vienības laukums)
     2  the same brick in herringbone (Saules iela)
     3  slabs of 35 cm in courses
     4  red clinker of 27 × 13.5 cm, some bricks plum, some grey, here and there a whole patch of plum (the red band of Rīgas iela)
     5  slabs of 30 × 27 cm, one in seven darker (the walks of the pedestrian Rīgas iela)
     6  old cobbles in courses of 18 cm, 23–37 cm long: red, grey, blue and buff (the patches under its trees)
     7  large pale slabs of 60 × 30 cm (Rīgas iela by "Solo")
     8  no stones: iron, a drain, a lid
     9  round field stones of 13–17 cm with wide joints (beside the carriageway of Rīgas iela by the park)
    10  worn setts in courses of 16 cm, 15–25 cm long, grey and dull red (the carriageway of Lāčplēša iela)
   A stone has a tone, a tint and a lean of its own, now and then it is a darker one; its face is the washed concrete
   of the array, shifted from stone to stone, its arris is worn off, sand lies in the joint and moss grows in it (moss).
   The joints are filtered by the pixel: sharp near the eye, a quieter net farther on, and in the end their share of the
   colour; nothing shimmers. c comes in as the colour of the paving and goes out as its surface; the result: the slope in
   the axes of q, the grey of the grain. */
const PAVERS_GLSL = `
vec3 pavers(inout vec3 c, vec2 q, float kind, vec2 dx, vec2 dy, float moss) {
  vec2 fw = abs(dx) + abs(dy) + 1e-5, id, r, hs; float R = 0.003, jw = 0.0021;
  if (kind > 7.5 && kind < 8.5) return vec3(0.0, 0.0, 1.0);
  if (kind < 0.5 || (kind > 5.5 && kind < 6.5) || kind > 8.5) {
    vec2 m = kind < 0.5 ? vec2(0.18, 0.16) : kind < 6.5 ? vec2(0.3, 0.18) : kind < 9.5 ? vec2(0.17, 0.15) : vec2(0.2, 0.16);
    float row = floor(q.y / m.y), x = q.x / m.x + 7.0 * h12(vec2(row, 3.0)), i = floor(x), a = i + 0.5 * h12(vec2(i, row)) - 0.25, b = i + 0.75 + 0.5 * h12(vec2(i + 1.0, row));
    if (x < a) { i -= 1.0; b = a; a = i + 0.5 * h12(vec2(i, row)) - 0.25; } else if (x > b) { i += 1.0; a = b; b = i + 0.75 + 0.5 * h12(vec2(i + 1.0, row)); }
    id = vec2(i, row); r = vec2((x - 0.5 * (a + b)) * m.x, (fract(q.y / m.y) - 0.5) * m.y); hs = 0.5 * vec2((b - a) * m.x, m.y); R = 0.02; jw = 0.0036;
    if (kind > 9.5) { R = 0.026; jw = 0.007; } else if (kind > 8.5) { R = 0.062; jw = 0.011; }
  } else if (kind > 1.5 && kind < 2.5) {
    vec2 u = q * 10.0, k = floor(u); float t = mod(k.x - k.y, 4.0); bool lies = t < 1.5;
    vec2 s = lies ? vec2(2.0, 1.0) : vec2(1.0, 2.0); id = k - (lies ? vec2(step(0.5, t), 0.0) : vec2(0.0, step(t, 2.5))); r = (u - id - 0.5 * s) * 0.1; hs = s * 0.05;
  } else {
    vec2 s = kind < 1.5 ? vec2(0.2, 0.1) : kind < 3.5 ? vec2(0.35) : kind < 4.5 ? vec2(0.27, 0.135) : kind < 5.5 ? vec2(0.3, 0.27) : vec2(0.6, 0.3); vec2 u = q / s; u.x += 0.5 * mod(floor(u.y), 2.0); id = floor(u); r = (u - id - 0.5) * s; hs = 0.5 * s;
  }
  vec2 g = hs - abs(r), z = fw / (2.0 * hs); float wide = max(fw.x, fw.y), h1 = h12(id + 3.1), h2 = h12(id * 1.7 + 11.0), h3 = h12(id * 2.3 + 5.7);
  float each = 1.0 / (1.0 + dot(z, z)), arris = 1.0 - smoothstep(0.004, 0.022, wide), near = 1.0 - smoothstep(0.004, 0.016, pixelOf(dx, dy));
  vec3 s = c * mix(1.0, 0.86 + 0.28 * h1, each) * (1.0 + vec3(0.09, 0.0, -0.1) * (h2 - 0.5) * each) * (1.0 - 0.2 * step(0.92, h3) * each);
  if (kind > 3.5) {   // the colours of the mixed ones
    vec3 w = vec3(1.0);
    if (kind < 4.5) w = h3 > 0.94 || (h1 > 0.25 && h12(floor(id / vec2(4.0, 9.0)) + 0.7) > 0.93) ? vec3(0.74, 0.62, 0.74) : h2 < 0.09 ? vec3(0.66, 0.86, 1.02) : vec3(1.03, 0.98, 0.96);
    else if (kind < 5.5) w = vec3(h3 > 0.86 ? 0.86 : 1.02);
    else if (kind > 9.5) w = h1 < 0.4 ? vec3(1.07, 0.96, 0.93) : h1 < 0.7 ? vec3(0.94, 0.97, 1.02) : h1 < 0.86 ? vec3(1.15, 1.08, 1.0) : vec3(0.83, 0.81, 0.83);
    else if (kind > 8.5) w = h1 < 0.3 ? vec3(1.08, 0.94, 0.88) : h1 < 0.6 ? vec3(0.84, 0.88, 0.93) : h1 < 0.8 ? vec3(1.16, 1.1, 1.0) : vec3(0.76, 0.75, 0.76);
    else if (kind < 6.5) w = h1 < 0.36 ? vec3(1.12, 0.86, 0.78) : h1 < 0.64 ? vec3(0.8, 0.88, 0.97) : h1 < 0.82 ? vec3(1.22, 1.1, 0.96) : vec3(0.76, 0.72, 0.74);
    s *= mix(vec3(1.0), w, each);
  }
  vec2 n = (vec2(h2, h3) - 0.5) * 0.07 * each; float grey = 1.0;
  if (near > 0.0) {
    vec4 t = grainOf(textureGrad(uGrain, vec3((q + vec2(h1, h2) * 1.1) / 1.1, ${LAYER.concrete}.0), dx / 1.1, dy / 1.1));
    grey = mix(1.0, t.z, near); s *= mix(1.0, grey, 0.62) * (1.0 + t.w * near * vec3(0.25, 0.0, -0.25)); n += t.xy * near * 0.8;
  }
  float jx = seamOf(g.x, jw, 2.0 * hs.x, fw.x), jy = seamOf(g.y, jw, 2.0 * hs.y, fw.y), j = jx + jy - jx * jy;
  j = max(j, clamp((length(max(R - g, 0.0)) - R) / wide + 0.5, 0.0, 1.0) * arris);   // the corners rounded off
  float e = min(g.x, g.y); s *= 1.0 - 0.2 * (1.0 - smoothstep(jw, jw + 0.012, e)) * arris;
  n += sign(r) * (1.0 - smoothstep(vec2(jw), vec2(jw + 0.009), g)) * 0.75 * arris * (1.0 - j);
  c = mix(s, mix(vec3(0.078, 0.068, 0.054), vec3(0.045, 0.062, 0.02), moss) * (0.7 + 0.6 * h1), j * 0.86);
  return vec3(n, mix(1.0, grey, 0.5) * (1.0 - 0.3 * j));
}
// a slope in the axes of the pattern q turned into those of the world p, from how both change over the pixel
vec2 pvTurn(vec2 n, vec2 qx, vec2 qy, vec2 px, vec2 py) {
  float d = px.x * py.y - py.x * px.y; if (abs(d) < 1e-12) return vec2(0.0);
  vec2 a = (qx * py.y - qy * px.y) / d, b = (qy * px.x - qx * py.x) / d;   // dq/dx, dq/dz
  return vec2(dot(n, a), dot(n, b));
}
`;

export { GROUND_GLSL, PAVERS_GLSL };
