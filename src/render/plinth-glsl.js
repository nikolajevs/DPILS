/* ---------- the plinths, in the shader of the facades ----------
   A plinth is drawn with the walls, by the same material in the same call: the rows of the facade shader from 12 on
   (aInfo.x) are its materials, from 20 on the openings in it. src/buildings/plinths.js writes the vertices, the cells lie
   in the rows 12 and 13 of the atlas (src/render/facade-atlas.mjs).
     a wall of it: aUv — metres along the wall and up from the top edge (below it: negative), aInfo — the material, the
       seed of the house, 0. vWy is the height over the ground.
     an opening: aUv — metres from its lower left corner as seen from outside, aInfo — 20 + its kind, a seed of its own,
       its height in centimetres. Its recess is reckoned in the shader (openAt): no hole is cut in the wall. */
const PLINTH = { cement: 12, panel: 13, stone: 14, slabs: 15, red: 16, white: 17 };
const OPENING = { window: 20, cover: 21, louvre: 22, holes: 23, bars: 24 };
const OPEN_W = [1.0, 1.0, 0.27, 0.32, 0.86];   // the width of each kind with its surround, m

const plinthGLSL = rows => `
// where the point m of a plinth lies in the atlas; half a texel of the mip level is kept from the edges of the cell
void plinthAt(float row, vec2 m, vec2 dX, vec2 dY, float sd, inout vec2 auv, inout vec2 gx, inout vec2 gy) {
  float k = row - 12.0;
  vec3 at = k < 0.5 ? vec3(0.0, 12.0, 1.0) : k < 1.5 ? vec3(1.0, 12.0, 1.0) : k < 2.5 ? vec3(2.0, 12.0, 2.0) : k < 3.5 ? vec3(0.0, 13.0, 1.0) : k < 4.5 ? vec3(1.0, 13.0, 1.0) : vec3(0.0, 11.0, 1.0);
  vec2 size = k < 1.5 ? vec2(1.4) : k < 2.5 ? vec2(2.6, 1.3) : k < 3.5 ? vec2(1.2) : vec2(3.4, 3.0);
  vec2 cell = vec2(256.0 * at.z, 256.0), a = dX / size * cell, b = dY / size * cell;
  vec2 e = min(vec2(0.5), 0.5 * sqrt(max(min(dot(a, a), dot(b, b)), 1.0)) / cell);
  vec2 f = clamp(fract(m / size + vec2(sd * 7.3, 0.0)), e, 1.0 - e);
  const vec2 AT = vec2(0.25, 1.0 / ${rows}.0);
  auv = (vec2(at.x + f.x * at.z, ${rows - 1}.0 - at.y + f.y)) * AT; gx = dX / size * vec2(at.z, 1.0) * AT; gy = dY / size * vec2(at.z, 1.0) * AT;
}
/* What is larger than a tile: m as above, h the height over the ground, px a pixel in metres. Stains and patches of new
   render, the seams of the panels, cracks, the runs of water under the ledge, and at the foot the dirt the rain throws
   up and moss. soft: how much of it the material takes. */
vec3 plinthLook(vec3 col, float row, vec2 m, float h, float sd, float px) {
  m.y = min(m.y, 0.0);   // kilometres away a pixel is metres wide: its samples lie past the top edge, and the exp() of the runs below blew up there — white flares over the night city
  float k = row - 12.0, soft = k < 1.5 ? 1.0 : k < 2.5 ? 0.45 : k < 3.5 ? 0.35 : 0.7; vec2 o = vec2(m.x + sd * 97.0, m.y);
  float n1 = wvn(o * vec2(0.6, 1.0)), n2 = wvn(o * vec2(2.3, 3.1) + 9.0), n3 = mix(0.5, wvn(o * vec2(9.0, 11.0) + 3.0), clamp(2.0 - px * 24.0, 0.0, 1.0));
  col *= 1.0 + soft * (0.46 * (n1 - 0.5) + 0.26 * (n2 - 0.5));
  if (k < 0.5) {   // cement: patched in places, lighter or darker, and cracked
    float g = floor(o.x / 2.9), r = h12(vec2(g, sd * 13.0)), r2 = h12(vec2(g + 5.0, sd * 29.0));
    if (r > 0.6) {
      vec2 d = abs(vec2(fract(o.x / 2.9) * 2.9 - 1.45 - (r2 - 0.5) * 0.9, m.y + 0.28 + 0.4 * r2)) - vec2(0.18 + 0.75 * fract(r * 17.0), 0.12 + 0.2 * r2);
      col *= mix(1.0, r > 0.8 ? 1.3 : 0.76, 1.0 - smoothstep(-0.03, 0.03 + px, max(d.x, d.y) + (n3 - 0.5) * 0.1 + (n2 - 0.5) * 0.1));
    }
    float c = abs(wvn(o * vec2(0.7, 0.35) + vec2(n2, n3) * 0.16 + 31.0) - 0.5);
    col *= 1.0 - 0.55 * (1.0 - smoothstep(0.003, 0.006 + px, c)) * smoothstep(0.55, 0.75, n1) * clamp(1.4 - px * 60.0, 0.0, 1.0);
  } else if (k < 1.5) {   // the plinth panels, 3.2 m each, the seams smeared with mortar
    float d = (0.5 - abs(fract(m.x / 3.2) - 0.5)) * 3.2;
    col *= 0.9 + 0.2 * h12(vec2(floor(m.x / 3.2), sd * 41.0));
    col = mix(col, vec3(0.3, 0.29, 0.27), 0.6 * (1.0 - smoothstep(0.045, 0.07 + px, d + (n3 - 0.5) * 0.05)));
    col *= 1.0 - 0.6 * (1.0 - smoothstep(0.006, 0.011 + px, d)) * min(1.0, 0.012 / max(px, 0.012));
  }
  float run = smoothstep(0.52, 0.9, wvn(vec2(o.x * 4.6, m.y * 0.5 + sd * 7.0)));
  col *= 1.0 - (0.34 * run * exp(m.y * 1.6) + 0.12 * exp(m.y * 14.0)) * (0.4 + 0.6 * soft);
  float e = h + (n2 - 0.5) * 0.34 + (n3 - 0.5) * 0.12, high = h - m.y, dirt = 1.0 - smoothstep(0.0, clamp(0.6 * high, 0.12, 0.52), e);   // less of it on a low one, and on what is washed
  col = mix(col, col * vec3(0.56, 0.53, 0.48) + vec3(0.006, 0.005, 0.003), dirt * (0.4 + 0.4 * soft) * clamp(high * 1.2, 0.6, 1.0));
  float moss = (1.0 - smoothstep(0.02, 0.26, h + (n3 - 0.5) * 0.24)) * smoothstep(0.42, 0.7, n1 * 0.6 + n2 * 0.4 + (sd - 0.5) * 0.2);
  return mix(col, vec3(0.052, 0.066, 0.022) * (0.7 + 0.6 * n3), moss * 0.7);
}
/* An opening: a surround on the face of the plinth and a recess behind it. The ray of the eye goes on into the recess
   until it meets the back (its cell in the atlas: auv) or a side; → x: how much of the pixel is the back or a side,
   y: 1 the back, 0 a side, z: the light there. */
vec3 openAt(float kind, float hgt, vec2 uv, vec2 dX, vec2 dY, vec3 N, vec3 view, inout vec2 auv, inout vec2 gx, inout vec2 gy) {
  bool small = kind > 1.5 && kind < 3.5;
  vec2 sz = vec2(kind < 1.5 ? ${OPEN_W[0].toFixed(2)} : kind < 2.5 ? ${OPEN_W[2].toFixed(2)} : kind < 3.5 ? ${OPEN_W[3].toFixed(2)} : ${OPEN_W[4].toFixed(2)}, hgt * 0.01);
  float mg = small ? 0.025 : 0.06, D = small ? 0.03 : kind < 0.5 ? 0.15 : kind < 1.5 ? 0.035 : 0.13, px = max(length(dX), length(dY));
  vec2 lo = vec2(mg), hi = sz - mg; vec2 q = min(uv - lo, hi - uv);
  float in1 = clamp(min(q.x, q.y) / max(px, 1e-4) + 0.5, 0.0, 1.0);
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, T = normalize(cross(up, N)), r = normalize(view);
  vec2 s = vec2(dot(r, T), dot(r, up)) / max(-dot(r, N), 0.06);   // aside for a metre of depth
  vec2 p = clamp(uv, lo, hi), t = (mix(lo, hi, step(0.0, s)) - p) / (abs(s) + 1e-4) * sign(s + 1e-6);   // the depth at which it meets the side walls
  float d = min(t.x, t.y), back = step(D, d); vec2 b = p + s * min(d, D), f = clamp((b - lo) / (hi - lo), 0.004, 0.996);
  float light = back > 0.5 ? mix(0.5, 1.0, smoothstep(0.0, 1.3 * D, hi.y - b.y)) * mix(0.7, 1.0, smoothstep(0.0, 0.8 * D, min(b.x - lo.x, hi.x - b.x)))
    : (t.y < t.x ? (s.y > 0.0 ? 0.3 : 0.95) : 0.6) * (1.0 - 0.45 * clamp(d / D, 0.0, 1.0));
  vec4 c = kind < 0.5 ? vec4(2.0, 0.5, 1.0, 0.5) : kind < 1.5 ? vec4(2.0, 0.0, 1.0, 0.5) : kind < 2.5 ? vec4(3.0, 0.5, 0.5, 0.5) : kind < 3.5 ? vec4(3.5, 0.5, 0.5, 0.5) : vec4(3.0, 0.0, 1.0, 0.5);
  const vec2 AT = vec2(0.25, 1.0 / ${rows}.0);
  auv = (vec2(0.0, ${rows - 1}.0 - 13.0) + c.xy + f * c.zw) * AT; vec2 g = c.zw / (hi - lo) * AT; gx = dX * g; gy = dY * g;
  return vec3(in1, back, light);
}
`;

export { OPENING, OPEN_W, PLINTH, plinthGLSL };
