import { LITE } from '../render/device.js';
import { POST } from '../render/renderer.js';
import { hb } from '../core/util.js';

/* ---------- the glass in the pictures of the landmarks ----------
   A pane in them had its reflection painted: a pale band over a dark one, the same in every pane at every hour. It stood for
   the sky while the glass mirrored nothing; now it mirrors the street and the clouds (glassLights, src/render/mirror.js), and the bands lay
   under that like stripes on a curtain. So the picture keeps the colour of the glass alone: dark, for behind it is a room, and a
   little lighter at the foot, where the day falls on the floor. The coated glass of the malls and the offices is a tinted mirror: its
   colour is that of what it mirrors, its metal says how much (COATED, the ORM of such a pane).
   On a phone, and without the HDR frame, the bands stay: there the glass has the sky alone. */
const TRUE_GLASS = POST && !LITE, COATED = TRUE_GLASS ? 'rgb(0,26,214)' : 'rgb(0,34,140)';
// the fill of a pane from y to y + h (points of the canvas g); c: its three painted bands, from above; mid: where the second and the third lie
function glassFill(g, y, h, c, mid = [0.45, 0.55], coated = false) {
  const q = g.createLinearGradient(0, y, 0, y + h);
  if (!TRUE_GLASS) { q.addColorStop(0, c[0]); q.addColorStop(mid[0], c[1]); q.addColorStop(mid[1], c[2]); q.addColorStop(1, c[0]); return q; }
  const [a, b, d] = c.map(hb), body = a.map((v, i) => 0.45 * v + 0.35 * b[i] + 0.2 * d[i]), at = f => `rgb(${body.map(v => Math.min(255, Math.round(v * f))).join()})`;
  q.addColorStop(0, at(coated ? 1.04 : 0.6)); q.addColorStop(0.6, at(coated ? 1.04 : 0.64)); q.addColorStop(1, at(coated ? 1.12 : 0.86)); return q;
}

/* ---------- the room behind that glass ----------
   Lit, a pane was one even sheet of light, and forty of them side by side a white screen on the wall. Behind the glass there is
   a room now, found by the ray through it (lmRoom): a ceiling with its lamps, a back wall with cupboards, tables in
   between, a floor that shines a little. It has no geometry; its frame is the wall itself and the height over the floor, which
   comes from the picture: the red of the ORM holds, one number over a whole tile, where the tile ends below (in steps of 16 rows)
   and whether it is a window, SILL over the floor of a room, or the front of a hall that begins at its foot (roomUp). A height
   painted there as a slope went up in steps of 4 cm, and the edges of all that stood in the rooms with it. */
const SILL = 0.85, TALL = 2.2;   // metres; a tile from TALL up is the front of a hall
function roomUp(o, X, Y, pw, ph, h, AH) {
  if (!TRUE_GLASS) return;
  o.save(); o.globalCompositeOperation = 'lighter'; o.fillStyle = `rgb(${Math.max(1, Math.round((AH - Y - ph) / 16) * 2 + (h >= TALL ? 1 : 0))},0,0)`; o.fillRect(X, Y, pw, ph); o.restore();
}
// such a picture is not packed (src/render/pack-city.js): a block of colours keeps no exact number, and one step is another floor
const roomsIn = t => { if (TRUE_GLASS) t.userData.whole = true; return t; };
// the same number read back, up: the height over the floor. uRoomAt: the picture's height in points, points to a metre (0: it tells of no rooms)
const ROOM_AT = `
  int rn = int(texelFetch(roughnessMap, ivec2(vRoughnessMapUv * vec2(textureSize(roughnessMap, 0))), 0).r * 255.0 + 0.5); float hall = float(rn & 1), up = (vRoughnessMapUv.y * uRoomAt.x - float(rn >> 1) * 16.0) / uRoomAt.y + mix(${SILL}, 0.1, hall);`;
/* hall: 1 a hall, 0 a room; up: metres over its floor; P, N: the point of the glass and its normal in the world; f: metres of the glass to a point of the frame
   → rgb: how light what is seen there stands, 1 a white wall under the lamps; a: the lamps, and their shine on the floor */
const ROOM_GLSL = `
uniform vec2 uRoomAt;
float lmRnd(float x) { return fract(sin(x * 12.9898 + 4.137) * 43758.5453); }
vec3 lmHue(float r) { return mix(vec3(0.85, 0.80, 0.72), 0.55 + 0.45 * cos(6.2832 * (r * 7.3 + vec3(0.0, 0.33, 0.67))), 0.4); }
vec4 lmRoom(float hall, float up, vec3 P, vec3 N, float f) {
  up = max(up, 0.02); float H = mix(3.2, 4.3, hall), D = mix(4.8, 11.0, hall), r = max(distance(P, cameraPosition), 0.05);
  vec3 d = (P - cameraPosition) / r; vec2 n = normalize(N.xz + 1e-5), g = vec2(0.8575, -0.5145);
  // along the wall and into the house. The streets of the centre lie square to g: panes set round a bend share one ceiling
  float c = dot(n, g), s = n.x * g.y - n.y * g.x; vec2 A = max(abs(c), abs(s)) > 0.95 ? (abs(c) > abs(s) ? vec2(-g.y, g.x) : g) : vec2(-n.y, n.x), B = vec2(-A.y, A.x);
  float deep = max(-dot(d.xz, n), 0.04), tb = D / deep, tv = (d.y > 0.0 ? H - up : up) / max(abs(d.y), 1e-3), t = min(tb, tv), y = up + d.y * t;
  vec3 h = P + d * t; vec2 q = vec2(dot(h.xz, A), dot(h.xz, B)); f *= (r + t) / r;
  vec2 e = abs(fract(q / 2.4) - 0.5) * 2.4; float light, lamp = 0.0; vec3 hue = vec3(1.0, 0.985, 0.95);
  if (tv < tb) {
    float fl = f / max(abs(d.y), 0.1);
    if (d.y > 0.0) {   // the ceiling: panels of light in a grid, each with a pool round it
      lamp = 5.0 * mix(clamp((0.3 - max(e.x, e.y)) / max(fl, 0.004) + 0.5, 0.0, 1.0), 0.0625, smoothstep(0.35, 1.4, fl));
      vec2 j = abs(fract(q / 0.6 + 0.5) - 0.5) * 0.6; light = 0.46 + 0.3 * exp(-1.6 * dot(e, e)) - 0.1 * (1.0 - smoothstep(0.012, 0.03 + fl, min(j.x, j.y))) * (1.0 - smoothstep(0.03, 0.12, fl));
    } else { light = 0.24 + 0.06 * exp(-1.2 * dot(e, e)); hue = vec3(1.0, 0.9, 0.78); lamp = 0.35 * exp(-3.0 * dot(e, e)) * (1.0 - smoothstep(0.5, 1.6, fl)); }
  } else {   // the back wall: lighter under the lamps, with what stands along it and hangs on it
    float k = q.x / 1.3, i = floor(k), a = lmRnd(i), x = min(fract(k), 1.0 - fract(k)), tall = a < 0.3 ? 2.05 : a < 0.62 ? 1.15 : 0.0;
    float thing = max(step(y, tall) * smoothstep(0.02, 0.05, x), step(0.62, a) * step(0.16, x) * step(abs(y - 1.75), 0.2 + 0.5 * (a - 0.62)));
    float far1 = 1.0 - smoothstep(0.4, 1.3, f), own = lmRnd(i + 57.0), it = 0.14 + 0.32 * own; thing *= far1; vec3 its = lmHue(own);
    if (hall > 0.5 && a < 0.62) {   // a shop: shelves, on them rows of goods
      vec2 gd = vec2(q.x / 0.15, y / 0.36), w = floor(gd), u = fract(gd); float r1 = lmRnd(w.x + 31.0 * w.y), full = step(u.y, 0.45 + 0.4 * r1) * step(0.08, u.x), near = 1.0 - smoothstep(0.05, 0.16, f);
      it = mix(0.3, mix(0.1, 0.28 + 0.34 * r1, full), near); its = mix(lmHue(floor(gd.x / 4.0) * 0.17 + w.y * 0.31), lmHue(lmRnd(floor(w.x / 3.0) + 17.0 * w.y)), near);
    }
    light = mix(0.42 + 0.2 * smoothstep(0.6, H, y), it, thing); hue = mix(hue, its, thing);
  }
  // tables, plants and chairs nearer the glass
  float tm = (0.3 + 0.12 * hall) * D / deep, ym = up + d.y * tm;
  if (tm < t && ym > 0.0 && ym < 1.5) {
    float k = dot((P + d * tm).xz, A) / 0.95, i = floor(k), a = lmRnd(i + 13.0), x = abs(fract(k) - 0.5);
    float on = a < 0.42 ? step(ym, 0.76) * step(0.68, ym) + step(ym, 0.7) * step(0.38, x) * step(x, 0.42) : a < 0.7 ? step(ym, 0.6 + a) * step(x, 0.3 + 0.1 * sin(ym * 9.0 + a * 40.0)) : 0.0;
    on *= 1.0 - smoothstep(0.2, 0.7, f); light = mix(light, 0.1 + 0.1 * a, on); hue = mix(hue, a < 0.42 ? vec3(1.0, 0.86, 0.68) : vec3(0.8, 1.0, 0.72), on); lamp *= 1.0 - on;
  }
  return vec4(light * hue, lamp);
}
`;

export { COATED, ROOM_AT, ROOM_GLSL, TRUE_GLASS, glassFill, roomUp, roomsIn };
