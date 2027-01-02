import * as THREE from 'three';
import { hb } from '../core/util.js';
import { SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { U } from '../render/renderer.js';
import { SURF } from '../fortress/hall-material.js';
import { F } from './plan.mjs';

/* ---- the material of the rooms of Vienības nams ----
   One for the walls, the floors and all that stands in them: aUv metres (0 … 1 on a picture), aTint the colour, aInfo [the
   kind of surface (KIN), how much of it, —]. The light is worked out while the rooms are drawn (light.js) and lies in
   the vertices: aRm [the daylight from the windows of the room, the light of its lamps (both as the root of a quarter),
   how warm the lamps are, a seed]. The sun itself comes in by the shadow map. */
const KIN = { paint: 0, parquet: 1, boards: 2, tiles: 3, cloth: 4, wood: 5, lamp: 6, gloss: 7, metal: 8, books: 9, canvas: 10, photo: 11, velvet: 12, goods: 13, screen: 14, marble: 15, lino: 16, sky: 17, bottles: 18, ceil: 19, brick: 20, singer: 21, mirror: 22, leaf: 23, terrazzo: 24, map: 25, cement: 26, saint: 27, ice: 28 };
// a look: the colour, the kind of surface, how much of it
const S = (c, kind = 'paint', much = 0.5) => ({ c: hb(c), i: KIN[kind], m: Math.round(255 * much) });

// the walls of the house, two boxes in its frame [the middle u, v, half of it across u, v]: those of Vienības nams
const WALLS = [[44, 14, 44, 17], [59, 14.2, 29, 31]];
const ROOM = `
// the eye in the street by day has got used to its light: the rooms are dimmer to it than to one who stands in them. 1 indoors, 0 from 6 m before the walls
uniform vec4 uHouse, uWallA, uWallB;
float uIndoors() { vec2 w = cameraPosition.xz - uHouse.xy, p = vec2(dot(w, uHouse.zw), w.y * uHouse.z - w.x * uHouse.w); vec2 a = abs(p - uWallA.xy) - uWallA.zw, b = abs(p - uWallB.xy) - uWallB.zw; return 1.0 - smoothstep(0.0, 6.0, min(length(max(a, 0.0)), length(max(b, 0.0)))); }
float uLine(float x, float w, float fw) { return (1.0 - smoothstep(w, w + fw, x)) * (1.0 - smoothstep(w * 6.0, w * 40.0, fw)); }
// blocks of oak in a herringbone, 0.42 × 0.07 m
vec3 uParquet(vec2 p, float fw, vec3 c) {
  vec2 r = vec2(p.x + p.y, p.y - p.x) * 0.70711 / 0.07; vec2 f = floor(r); float m = mod(f.x - f.y, 12.0); bool across = m < 6.0;
  vec2 id = across ? vec2(f.x - m, f.y) : vec2(f.x, f.y - (11.0 - m)), q = across ? vec2(r.x - id.x, fract(r.y)) : vec2(r.y - id.y, fract(r.x)); q *= 0.07;
  float tone = h12(id + (across ? 3.0 : 71.0)), e = min(min(q.x, 0.42 - q.x), min(q.y, 0.07 - q.y)), near = 1.0 - smoothstep(0.004, 0.02, fw), grain = wvn(vec2(q.x * 6.0, q.y * 130.0) + id);
  return c * mix(across ? 1.06 : 0.94, 0.80 + 0.4 * tone, 1.0 - smoothstep(0.02, 0.12, fw)) * (1.0 + (grain - 0.5) * 0.22 * near) * (1.0 - 0.5 * uLine(e, 0.0008, fw));
}
// the backs of books on a shelf: one row in p.x, their foot at p.y = 0; 0 where the shelf shows dark over them
vec4 uBack(float x, float y, float w0, float h, float sd) {
  float k = floor(x / w0), a = h12(vec2(k, sd)), s = fract(x / w0), top = h * (0.70 + 0.24 * a), e = min(s, 1.0 - s);
  vec3 col = 0.5 + 0.42 * cos(6.2832 * (vec3(0.02, 0.17, 0.30) + h12(vec2(k * 1.7, sd + 5.0)))); col = mix(col, vec3(dot(col, vec3(0.33))), 0.45) * (0.35 + 0.75 * h12(vec2(k, sd + 9.0)));
  float band = step(abs(y - top * 0.72), 0.012) + step(abs(y - top * 0.24), 0.009); col = mix(col, vec3(0.75, 0.66, 0.42), min(1.0, band) * step(0.45, a));
  return vec4(col * (0.55 + 0.45 * smoothstep(0.0, 0.18, e)), step(y, top));
}
// a singer on a banner: the head, the shoulders, a microphone, out of the dark
vec3 uSinger(vec2 q, float sd) {
  float m = h12(vec2(sd, 3.0)) < 0.5 ? 1.0 : -1.0; vec2 c = vec2((q.x - 0.5) * m, q.y * 1.9); float head = length((c - vec2(-0.03, 1.32)) * vec2(1.15, 0.9)), hair = length((c - vec2(-0.07, 1.36)) * vec2(1.0, 0.85));
  float body = max(abs(c.x + 0.02) - 0.13 - 0.25 * smoothstep(1.12, 0.8, c.y), c.y - 1.12), arm = hSeg(c, vec2(0.28, 0.72), vec2(0.13, 1.12)) - 0.045, mic = min(length(c - vec2(0.13, 1.2)) - 0.04, hSeg(c, vec2(0.13, 1.2), vec2(0.17, 1.02)) - 0.014), g = 0.015 + 0.05 * wvn(q * 5.0 + sd * 40.0);
  g = mix(g, 0.10 + 0.22 * wvn(c * 14.0 + sd * 9.0) * smoothstep(-0.3, 0.3, c.x), 1.0 - smoothstep(0.0, 0.01, body)); g = mix(g, 0.05, 1.0 - smoothstep(0.19, 0.2, hair)); g = mix(g, 0.25 + 0.55 * smoothstep(-0.16, 0.1, c.x), 1.0 - smoothstep(0.125, 0.14, head)); g = mix(g, 0.5, 1.0 - smoothstep(0.0, 0.012, arm)); g = mix(g, 0.72, 1.0 - smoothstep(0.0, 0.008, mic));
  g = max(g, 0.7 * step(q.y, 0.075) * step(0.035, q.y) * step(0.12, q.x) * step(q.x, 0.88) * step(0.4, h12(vec2(floor(q.x * 34.0), sd)))); return vec3(g);
}
// the tiles of a church floor, p.y across from the middle of its aisle: a run of stars between red borders, black diamonds on grey beside it
vec3 uCement(vec2 p, float fw, vec3 c) {
  float s = 0.2, a = abs(p.y), far = smoothstep(0.03, 0.14, fw); vec2 t = floor(p / s), f = fract(p / s), e = min(f, 1.0 - f) * s; vec3 red = vec3(0.30, 0.085, 0.07), ink = vec3(0.05, 0.05, 0.056), g = vec3(0.27, 0.26, 0.225), col;
  if (a < 1.4) { vec2 q = abs(fract(p / (2.0 * s)) - 0.5); float d = q.x + q.y; col = mix(vec3(0.20, 0.09, 0.08), g * 0.75, step(d, 0.30)); col = mix(col, ink, step(d, 0.13)); col = mix(col, red * 0.6, step(min(q.x, q.y), 0.035)); col = mix(col, vec3(0.17, 0.12, 0.105), far); if (a > 1.2) col = red * 0.8; }
  else { vec2 k = vec2(mod(t.x, 8.0) - 3.5, abs(t.y + 0.5) - 11.5); float d = abs(k.x) + abs(k.y); col = d < 1.5 ? g * 1.1 : d < 3.5 ? ink : g; float z = abs(mod(t.x + 4.0, 8.0) - 3.5) + abs(k.y); if (z < 2.5 || a < 1.6) col = red; if (a > 3.3) col = mix(g, ink, 0.55 * step(0.5, fract((t.x + t.y) * 0.5))); }
  return col * 1.9 * c * (0.86 + 0.2 * h12(t)) * (0.9 + 0.2 * wvn(p * 5.0)) * (1.0 - 0.5 * uLine(min(e.x, e.y), 0.0015, fw));
}
// the ice of a rink, p from its middle (metres): the red line, the blue lines, the goal lines, the circles, the creases; the tracks of skates
float uMark(float d, float h, float fw) { return 1.0 - smoothstep(h - 0.3 * fw, h + 0.7 * fw + 0.004, abs(d)); }
vec3 uIce(vec2 p, float fw, vec3 c) {
  vec2 a = abs(p), g = vec2(26.0 - a.x, p.y), k = a - vec2(20.0, 7.0), m = a - vec2(6.0, 7.0); float near = 1.0 - smoothstep(0.01, 0.06, fw), q = wvn(p * 0.5 + 3.0) * 6.283, s = wvn(vec2(dot(p, vec2(cos(q), sin(q))) * 1.3, dot(p, vec2(-sin(q), cos(q))) * 34.0));
  vec3 red = vec3(0.50, 0.03, 0.04), blue = vec3(0.03, 0.10, 0.42), col = c * (0.90 + 0.06 * wvn(p * 0.35) + 0.04 * wvn(p * 2.1)); float r = length(g);
  col = mix(col, vec3(0.38, 0.62, 0.82), 0.75 * step(0.0, g.x) * step(r, 1.8)); col = mix(col, red, uMark(r - 1.8, 0.025, fw) * step(0.0, g.x));
  col = mix(col, red, max(uMark(a.x - 26.0, 0.025, fw), max(uMark(length(k) - 4.5, 0.025, fw), max(1.0 - smoothstep(0.28, 0.3 + fw, length(k)), 1.0 - smoothstep(0.28, 0.3 + fw, length(m))))));
  col = mix(col, red, uMark(p.x, 0.15, fw) * (1.0 - 0.9 * uMark(fract(p.y) - 0.5, 0.06, fw) * uMark(p.x, 0.09, fw))); col = mix(col, blue, max(uMark(a.x - 7.5, 0.15, fw), max(uMark(length(p) - 4.5, 0.025, fw), 1.0 - smoothstep(0.14, 0.15 + fw, length(p)))));
  return mix(col, vec3(0.86, 0.90, 0.93), 0.04 + 0.20 * near * smoothstep(0.66, 0.9, s));
}
// a saint on a dark ground, p from 0 to 1: the head in its nimbus, the robe (c) with a mantle over it, a hand
vec3 uSaint(vec2 p, float sd, vec3 c) {
  float m = h12(vec2(sd, 7.0)) < 0.5 ? 1.0 : -1.0; vec2 q = vec2((p.x - 0.5) * m, p.y); vec3 col = mix(vec3(0.10, 0.085, 0.07), vec3(0.20, 0.17, 0.13), wvn(p * 4.0 + sd * 30.0)); vec3 cloak = 0.16 + 0.13 * cos(6.2832 * (vec3(0.0, 0.33, 0.62) + sd * 3.1));
  float head = length((q - vec2(0.0, 0.73)) * vec2(1.25, 1.0)), body = abs(q.x + 0.02) - mix(0.34, 0.12, smoothstep(0.1, 0.62, p.y)), fold = 0.75 + 0.4 * wvn(vec2(q.x * 26.0, p.y * 5.0) + sd * 9.0);
  col = mix(col, vec3(0.55, 0.40, 0.14), 1.0 - smoothstep(0.155, 0.17, head)); col = mix(col, c * fold, (1.0 - smoothstep(0.0, 0.015, body)) * step(p.y, 0.62)); col = mix(col, cloak * fold, (1.0 - smoothstep(0.0, 0.015, body)) * step(p.y, 0.60) * step(0.05 + 0.25 * (0.6 - p.y), q.x + 0.1 * sin(p.y * 9.0)));
  col = mix(col, vec3(0.12, 0.075, 0.045), 1.0 - smoothstep(0.112, 0.122, length((q - vec2(-0.008, 0.745)) * vec2(1.2, 0.95)))); col = mix(col, vec3(0.56, 0.38, 0.27) * (0.8 + 0.5 * smoothstep(0.08, -0.08, q.x)), 1.0 - smoothstep(0.078, 0.088, length((q - vec2(0.0, 0.715)) * vec2(1.3, 0.95)))); col = mix(col, vec3(0.54, 0.37, 0.26), 1.0 - smoothstep(0.03, 0.04, length((q - vec2(-0.06, 0.42)) * vec2(0.8, 1.2)))); return col;
}
`;

// frame, boxes: the house it is for; the program is one
function roomMaterial(frame = F, boxes = WALLS) {
  const m = std({ roughness: 0.9, metalness: 0 }, 'unity-room', s => {
    s.uniforms.uNight = U.night; s.uniforms.uHouse = { value: new THREE.Vector4(...frame) }; s.uniforms.uWallA = { value: new THREE.Vector4(...boxes[0]) }; s.uniforms.uWallB = { value: new THREE.Vector4(...(boxes[1] || boxes[0])) };
    const vary = 'varying vec4 vH0; varying vec3 vTint; varying vec4 vRm;\n';
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint; attribute vec4 aRm;\n' + vary + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvRm = aRm; vH0 = vec4(aUv, aInfo.xy); vec3 tint = pow(aTint, vec3(2.2)); vTint = mix(vec3(dot(tint, vec3(0.3, 0.59, 0.11))), tint, 0.8);');
    s.fragmentShader = '#define RECEIVE_STREET_LAMPS false\nuniform float uNight;\n' + vary + SAMPLE_GLSL + WEAR_GLSL + SURF + ROOM + s.fragmentShader.replace('#include <map_fragment>', `
      float kind = floor(vH0.z + 0.5), much = vH0.w / 255.0, sd = floor(vRm.w + 0.5) / 255.0, hRough = 0.88, hMetal = 0.0, sheen = 0.0;
      vec2 p = vH0.xy; float fw = max(0.0004, max(length(dFdx(p)), length(dFdy(p)))); vec3 col = vTint, glowing = vec3(0.0);
      if (kind < 0.5) col *= 0.96 + 0.05 * wvn(p * 1.3) + 0.03 * wvn(p * 60.0) * (1.0 - smoothstep(0.004, 0.02, fw));
      else if (kind < 1.5) { col = uParquet(p, fw, col); hRough = 0.34; sheen = 1.0; }
      else if (kind < 2.5) { col = hWood(p, 2.2, mix(0.07, 0.2, much), fw, col, 3.0); hRough = 0.36; sheen = 1.0; }
      else if (kind < 3.5) {   // square tiles, much: their side in metres; one in two a shade darker
        vec2 q = p / much, c = floor(q), e = min(fract(q), 1.0 - fract(q)) * much; float cloud = wvn(p * 3.0 + c * 7.0) * 0.6 + wvn(p * 11.0) * 0.4;
        col *= (0.84 + 0.22 * cloud) * mix(1.0, 0.72, mod(c.x + c.y, 2.0) * 0.5) * (1.0 - 0.45 * uLine(min(e.x, e.y), 0.0015, fw)); hRough = 0.28; sheen = 1.0;
      } else if (kind < 4.5) { float fold = sin(p.x * 34.0 + 2.2 * wvn(vec2(p.x * 3.0, p.y * 0.4 + sd * 9.0))); col *= mix(1.0, 0.72 + 0.30 * fold, much) * (0.95 + 0.08 * wvn(p * 300.0)); hRough = 0.95; }
      else if (kind < 5.5) { col = hWood(p, 4.0, 0.9, fw, col, floor(sd * 255.0)); hRough = mix(0.7, 0.25, much); sheen = 0.6 * much; }
      else if (kind < 6.5) { glowing = col * (0.6 + 3.4 * much) * mix(0.75, 1.0, uNight); hRough = 0.5; }
      else if (kind < 7.5) hRough = max(0.08, much);
      else if (kind < 8.5) { hMetal = 0.85; hRough = max(0.12, much); }
      else if (kind < 9.5) {   // shelves of books, 0.34 m one over another
        float r = floor(p.y / 0.34), y = p.y - r * 0.34 - 0.03; vec4 b = uBack(p.x + 0.013 * sin(r * 9.0), y, 0.038, 0.29, r * 7.0 + sd * 91.0); float gone = step(0.86, h12(vec2(floor(p.x / 0.26), r + sd * 40.0)));
        col = y < 0.0 ? col : mix(vec3(0.035, 0.03, 0.026), b.rgb, b.a * (1.0 - gone)); hRough = 0.7;
      } else if (kind < 10.5) { vec2 e = min(p, 1.0 - p); vec3 pic = hCanvas(p, sd); col = min(e.x, e.y) < 0.03 ? vTint : mix(dot(pic, vec3(0.33)) * vec3(1.0, 0.88, 0.70), pic, 0.4); hRough = 0.7; }
      else if (kind < 11.5) { col = hPhoto(p, sd); hRough = 0.4; }
      else if (kind < 12.5) { float n = wvn(p * 38.0 + sd * 30.0); col *= 0.8 + 0.35 * n; col += col * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0) * 0.9; hRough = 1.0; }
      else if (kind < 13.5) {   // goods on shelves, 0.42 m apart
        // the same thing stands in runs of half a metre: boxes or tins, each with its label
        float r = floor(p.y / 0.42), y = p.y - r * 0.42 - 0.03, run = floor(p.x / 0.46), a = h12(vec2(run, r * 3.0 + sd * 57.0)), b = h12(vec2(run + 7.0, r + sd * 31.0)), w = 0.46 / floor(2.0 + 3.99 * b), k = floor(p.x / w), x = abs(fract(p.x / w) - 0.5) * 2.0, top = 0.14 + 0.2 * a - 0.03 * step(0.8, h12(vec2(k, r)));
        vec3 g = 0.5 + 0.42 * cos(6.2832 * (vec3(0.0, 0.13, 0.27) + a * 3.7)); g = mix(g, vec3(dot(g, vec3(0.33))), 0.35) * (0.45 + 0.5 * b); float lab = step(x, 0.72) * step(abs(y - top * 0.52), top * 0.24); g = mix(g, vec3(0.80, 0.77, 0.70), lab * 0.85); g = mix(g, vec3(0.12), lab * step(x, 0.5) * step(abs(y - top * 0.58), 0.009) * (1.0 - smoothstep(0.004, 0.012, fw)));
        g *= a > 0.5 ? 1.0 - 0.55 * x * x : 1.0 - 0.45 * smoothstep(0.86, 0.92, x); col = y < 0.0 ? col : mix(vec3(0.05), g, step(x, 0.92) * step(y, top) * step(h12(vec2(k, r * 5.0 + sd * 11.0)), 0.93)); hRough = 0.45;
      } else if (kind < 14.5) { vec2 g = floor(p * vec2(22.0, 13.0)); float on = step(0.35, h12(g + sd * 77.0)) * step(0.1, p.x) * step(p.x, 0.9) * step(0.12, p.y) * step(p.y, 0.86); glowing = mix(vTint, vTint * 0.35 + 0.05, on * step(0.3, fract(p.y * 13.0))) * 0.8; col = vec3(0.02); hRough = 0.12; }
      else if (kind < 15.5) { float v = abs(wvn(p * 2.3 + sd * 20.0) - 0.5 + 0.35 * (wvn(p * 7.0) - 0.5)); col *= 0.82 + 0.25 * wvn(p * 1.7 + 4.0); col = mix(col, vec3(0.70, 0.66, 0.60), (1.0 - smoothstep(0.0, 0.03, v)) * 0.10 + (1.0 - smoothstep(0.0, 0.2, v)) * 0.16); hRough = 0.16; sheen = 0.8; }
      else if (kind < 16.5) { col *= 0.90 + 0.14 * wvn(p * 90.0) * (1.0 - smoothstep(0.004, 0.03, fw)) + 0.06 * wvn(p * 2.0); hRough = 0.42; sheen = 0.7; }
      else if (kind < 17.5) { float h = p.y; vec3 a = mix(vec3(0.75, 0.42, 0.22), vec3(0.10, 0.20, 0.42), smoothstep(0.1, 0.85, h)); a = mix(a, vec3(0.9, 0.62, 0.42), smoothstep(0.5, 0.75, wvn(p * vec2(3.0, 7.0)) * 0.75 + wvn(p * vec2(7.0, 15.0) + 3.0) * 0.25) * 0.5); col = mix(vec3(0.035, 0.045, 0.05), a, smoothstep(0.0, 0.01, h - 0.2 - 0.07 * wvn(vec2(p.x * 9.0, 1.0)) - 0.03 * wvn(vec2(p.x * 43.0, 5.0)))); hRough = 1.0; }
      else if (kind < 18.5) {   // bottles, 0.4 m between the shelves, the wall behind them lit
        float r = floor(p.y / 0.4), y = p.y - r * 0.4 - 0.025, k = floor(p.x / 0.095), x = (fract(p.x / 0.095) - 0.5) * 0.095, a = h12(vec2(k, r + sd * 60.0)), half1 = y < 0.19 ? 0.036 : mix(0.036, 0.012, smoothstep(0.19, 0.235, y)); float in1 = step(abs(x), half1) * step(y, 0.26 + 0.05 * a) * step(0.0, y);
        vec3 g = mix(vec3(0.05, 0.12, 0.05), mix(vec3(0.42, 0.17, 0.04), vec3(0.7, 0.72, 0.7), step(0.7, a)), step(0.35, a)) * (0.5 + 0.9 * smoothstep(0.03, 0.0, abs(x + 0.012))); g = mix(g, vec3(0.75, 0.70, 0.58), step(abs(y - 0.095), 0.04));
        col = y < 0.0 ? col : mix(vTint * 0.35, g, in1); hRough = 0.2;
      } else if (kind < 19.5) { vec2 e = min(fract(p / 0.6), 1.0 - fract(p / 0.6)) * 0.6; col *= (0.94 + 0.10 * h12(floor(p * 140.0)) * (1.0 - smoothstep(0.003, 0.01, fw))) * (1.0 - 0.18 * uLine(min(e.x, e.y), 0.009, fw)); }
      else if (kind < 20.5) { vec2 q = p / vec2(0.26, 0.077); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 id = floor(q), e = min(fract(q), 1.0 - fract(q)) * vec2(0.26, 0.077); col *= mix(0.88, 0.62 + 0.6 * h12(id), 1.0 - smoothstep(0.03, 0.2, fw)) * (0.85 + 0.25 * wvn(p * 60.0)); col = mix(col, vec3(0.42, 0.39, 0.35), uLine(min(e.x, e.y), 0.006, fw)); }
      else if (kind < 21.5) { col = uSinger(p, sd); hRough = 0.6; }
      else if (kind < 22.5) {   // a mirror: what a room would show in it by the way the eye goes on (its floor, its walls with doors, its ceiling)
        vec3 rd = inverseTransformDirection(reflect(-normalize(vViewPosition), normalize(vNormal)), viewMatrix); float e = rd.y / (length(rd.xz) + 0.001), a = atan(rd.x, rd.z) * 3.2, d = smoothstep(0.30, 0.31, abs(fract(a) - 0.5) + 0.12);
        col = mix(vec3(0.16, 0.10, 0.06), mix(vec3(0.07, 0.045, 0.04), vec3(0.34, 0.31, 0.26), max(d, smoothstep(0.17, 0.18, e))), smoothstep(-0.27, -0.25, e)); col = mix(col, vec3(0.50, 0.49, 0.46), smoothstep(0.46, 0.48, e)); hRough = 0.08; sheen = 0.5;
      }
      else if (kind < 23.5) { col *= 0.6 + 0.7 * wvn(p * 24.0 + sd * 50.0); hRough = 0.75; }
      else if (kind < 24.5) { float a = h12(floor(p * 95.0)), b = h12(floor(p * 57.0 + 7.0)); col *= mix(1.0, a > 0.86 ? 0.62 : b > 0.88 ? 1.25 : 1.0, 1.0 - smoothstep(0.004, 0.016, fw)) * (0.94 + 0.1 * wvn(p * 2.0)); hRough = 0.3; sheen = 0.8; }
      else if (kind > 27.5) { col = uIce(p, fw, col); hRough = 0.14; sheen = 1.0; }
      else if (kind > 25.5) { col = kind < 26.5 ? uCement(p, fw, col) : uSaint(p, sd, col); hRough = kind < 26.5 ? 0.42 : 0.55; sheen = kind < 26.5 ? 0.7 : 0.0; }
      else {   // a map of the town: the streets, the river, a pin
        vec2 q = p * vec2(11.0, 8.0); vec2 e = min(fract(q), 1.0 - fract(q)); float river = abs(p.y - 0.24 - 0.10 * sin(p.x * 5.0)) - 0.055; col = mix(vec3(0.80, 0.78, 0.70), vec3(0.52, 0.66, 0.42), step(0.8, h12(floor(q)))); col = mix(col, vec3(0.93), step(min(e.x, e.y), 0.07)); col = mix(col, vec3(0.30, 0.52, 0.70), 1.0 - smoothstep(0.0, 0.006, river)); col = mix(col, vec3(0.75, 0.08, 0.06), 1.0 - smoothstep(0.018, 0.022, length((p - vec2(0.52, 0.6)) * vec2(1.6, 1.0)))); hRough = 0.35;
      }
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.3;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowing;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      {
        vec2 lit = vRm.xy / 255.0; lit *= lit * 4.0; vec3 ind = reflectedLight.indirectDiffuse, tone = mix(vec3(1.0, 0.97, 0.93), vec3(1.0, 0.76, 0.50), vRm.z / 255.0); ind = mix(ind, vec3(dot(ind, vec3(0.3333))), 0.5);
        float eye = mix(mix(0.5, 1.0, uIndoors()), 1.0, uNight); vec3 E = tone * lit.y * mix(0.68, 0.9, uNight) * eye;
        reflectedLight.indirectDiffuse = ind * (0.05 + 1.25 * lit.x) * eye + material.diffuseColor * vec3(0.05, 0.045, 0.04) * (0.3 + lit.x) * (1.0 - uNight);
        reflectedLight.indirectSpecular *= 0.05 + 0.55 * min(1.0, lit.x) * (1.0 - 0.8 * uNight);
        #if !defined(USE_SHADOWMAP) || NUM_SUN_LIGHT_SHADOWS == 0
          reflectedLight.directDiffuse *= 0.05; reflectedLight.directSpecular *= 0.05;   // nothing keeps the sun out of the rooms
        #endif
        // the lamps: what they throw on the surface; a polished floor, a metal give some of the light of the room back
        float fres = 0.04 + 0.5 * pow(1.0 - max(0.0, dot(normal, normalize(vViewPosition))), 4.0);
        reflectedLight.directDiffuse += E * material.diffuseColor; reflectedLight.directSpecular += (tone * lit.y + 0.6 * ind * lit.x) * (sheen * fres * 0.3 + hMetal * diffuseColor.rgb * 0.75);
      }`);
  });
  m.extensions = { derivatives: true }; return m;
}

export { KIN, S, roomMaterial };
