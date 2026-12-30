import * as THREE from 'three';
import { OPEN_R, ROOM_LIGHT_GLSL, SAMPLE_GLSL, std } from '../render/materials.js';
import { BRK_VERT } from '../render/broken-glass.js';
import { GLASS_GLSL, MU, glassLights } from '../render/mirror.js';
import { PU } from '../render/cityprobe.js';
import { U } from '../render/renderer.js';
import { fortPhoto } from './textures.js';

/* ---- the materials of the houses inside the fortress (src/fortress/town.js) ----
   Both take the vertices of a textured GB: aTint the colour, aUv metres, aInfo three bytes.
   The wall: aUv along it and over its foot; aInfo.x the kind × 32 + the wear 0–31, y the height of its eaves in tenths of a
   metre, z the colour under the render (uPatch), + 64 for a house of a street, painted anew: an even coat, + 128 where bricks show there. The render is the colour of the house over
   the tone, the streaks and the patches of fort_plaster.webp (tools/gen-fort-textures.py), the brick and the stone are
   photographs. */
const KIND = { render: 0, scored: 1, stone: 2, brick: 3, plain: 4, boards: 5, lined: 6, old: 7, siding: 8, silic: 9, ribs: 10, timber: 11 };   // scored: a render cut into blocks, lined: into courses only; old: what is left of a render over brick (arsenal-walls.js)
/* From 8 on: variants of a kind, told by the bit 128 of aInfo.z: siding, timber: boards that lie (of vinyl, of painted planks), silic: white silicate brick in the colour
   of the wall, ribs: profiled steel sheet */
const VARIANT = { 8: 5, 9: 3, 10: 4, 11: 5 };
const PATCH = Array.from({ length: 48 }, () => new THREE.Vector3(0.36, 0.33, 0.28));   // linear; filled by town.js patchOf
const VERT = s => { s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vTu; varying vec4 vPane; varying vec3 vTi; varying vec3 vTc; varying vec3 vBrkP;\n' +
  s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTu = aUv; vPane = vec4(aUv, abs(aUv)); vTi = aInfo; vTc = pow(aTint, vec3(2.2));').replace('#include <project_vertex>', '#include <project_vertex>' + BRK_VERT); };
const VARY = 'varying vec2 vTu; varying vec4 vPane; varying vec3 vTi; varying vec3 vTc; varying vec3 vBrkP;\n';

function townWall() {
  const pl = fortPhoto('fort_plaster', false), br = fortPhoto('fort_brick', false), as = fortPhoto('fort_ashlar');
  return std({ roughness: 0.92, metalness: 0 }, 'town-wall', s => {
    Object.assign(s.uniforms, { tPl: { value: pl.map }, tPlN: { value: pl.normalMap }, tBr: { value: br.map }, tBrN: { value: br.normalMap }, tAs: { value: as.map }, uPatch: { value: PATCH } });
    VERT(s);
    s.fragmentShader = `uniform sampler2D tPl, tPlN, tBr, tBrN, tAs; uniform vec3 uPatch[${PATCH.length}];\n` + VARY + s.fragmentShader.replace('#include <map_fragment>', `
      float code = floor(vTi.x + 0.5), kind = floor(code / 32.0), wear = (code - kind * 32.0) / 31.0, pal = floor(vTi.z + 0.5);
      vec2 p = vTu; float up = floor(vTi.y + 0.5) * 0.1 - p.y, fw = max(length(dFdx(p)), length(dFdy(p))), bare = 0.0, brick = 0.0;
      vec3 a = texture2D(tPl, p / 3.2).rgb, col = vTc;
      if (kind > 6.5) {   // aTint the render, uPatch the brick, the wear the share of the wall that has lost its render
        vec3 b = texture2D(tPl, p / vec2(13.7, 11.9) + 0.37).rgb, c = texture2D(tPl, p / vec2(47.0, 31.0) + 0.61).rgb, under = uPatch[int(mod(pal, 64.0))];
        float field = 0.76 * b.b + 0.24 * a.g - wear;
        vec3 bricks = texture2D(tBr, p / 2.6).rgb * vec3(2.42, 6.15, 9.3) * under * mix(0.8, 1.14, c.g);
        bricks = mix(bricks, vTc * (0.62 + 0.5 * a.r), 0.4 * smoothstep(0.42, 0.85, 0.65 * c.b + 0.35 * a.b));   // a film of whitewash
        brick = smoothstep(0.01 + fw, -0.012 - fw, field);
        col = mix(vTc * (0.56 + 0.88 * a.r) * mix(0.84, 1.1, c.b), bricks, brick);
        col *= 1.0 - 0.45 * smoothstep(0.035, 0.0, abs(field + 0.004)) * step(0.04, wear) * (1.0 - smoothstep(0.01, 0.05, fw));   // the broken edge of the render
        col *= mix(vec3(0.66, 0.64, 0.58), vec3(1.0), smoothstep(-0.45, 0.7, p.y + 0.8 * (b.g - 0.4))) * mix(0.86, 1.0, smoothstep(0.0, 0.8, up + 0.5 * (a.g - 0.5)));
      } else if (kind < 1.5 || kind > 5.5) {
        vec3 b = texture2D(tPl, p / vec2(13.7, 11.9) + 0.37).rgb, c = texture2D(tPl, p / vec2(47.0, 31.0) + 0.61).rgb, under = uPatch[int(mod(pal, 64.0))];
        float coat = step(63.5, mod(pal, 128.0)) * (1.0 - 0.6 * smoothstep(0.1, 0.5, wear));
        float tone = mix(0.52 + 0.96 * a.r, 0.9 + 0.2 * a.r, coat);
        col *= tone * mix(mix(0.86, 1.1, c.b), 1.0, 0.6 * coat);
        // paint washed off in streaks, and whole patches of render gone: more of both near the ground and under the eaves
        float soak = smoothstep(2.2, 0.0, p.y + 1.6 * (c.g - 0.5)), drip = smoothstep(1.7, 0.0, up + 1.6 * (b.g - 0.5));
        float w = wear * (0.7 + 0.7 * soak + 0.5 * drip);
        float thin = smoothstep(0.62, 0.12, a.g * 0.6 + b.g * 0.4 + 0.25 - 0.55 * w);
        col = mix(col, mix(under, vTc, 0.35) * tone, thin * (0.2 + 0.55 * w));
        float field = 0.76 * b.b + 0.24 * a.g - 0.68 * w + 0.07;
        bare = smoothstep(0.02 + fw, -0.012 - fw, field) * step(0.02, wear);
        if (bare > 0.003) {
          vec3 raw = under * (0.45 + 0.95 * a.r);
          if (pal > 127.5) { brick = smoothstep(0.0, -0.05, field); raw = mix(raw, texture2D(tBr, p / 3.0).rgb * vec3(0.86, 0.94, 0.98), brick); }
          col = mix(col, raw, bare);
        }
        col *= 1.0 - 0.38 * smoothstep(0.05, 0.0, abs(field - 0.012)) * step(0.02, wear) * (1.0 - smoothstep(0.01, 0.05, fw));   // the broken edge of the coat
        if (kind > 0.5) {   // scored into blocks
          float H = kind > 5.5 ? 0.6 : 0.43, row = floor(p.y / H); vec2 q = vec2(kind > 5.5 ? 0.49 : fract(p.x / 0.98 + 0.5 * mod(row, 2.0)) * 0.98, fract(p.y / H) * H), e = min(q, vec2(0.98, H) - q);
          float j = 1.0 - smoothstep(0.006, 0.024 + fw, min(e.x, e.y));
          col *= 1.0 - (0.5 * j + 0.16 * smoothstep(0.05, 0.0, q.y) ) * (1.0 - smoothstep(0.06, 0.3, fw)) * (1.0 - 0.6 * bare);
        }
        col *= mix(mix(vec3(0.60, 0.585, 0.53), vec3(0.86, 0.85, 0.83), coat), vec3(1.0), smoothstep(-0.05, 0.85, p.y + 0.7 * (b.g - 0.4)));   // splashed by the rain
        col *= mix(mix(0.84, 0.95, coat), 1.0, smoothstep(0.0, 0.7, up + 0.5 * (a.g - 0.5)));
      } else if (kind < 2.5) { col *= texture2D(tAs, p / vec2(4.0, 2.0)).rgb * vec3(3.5, 3.8, 4.25); brick = -1.0; }
      else if (kind < 3.5 && pal > 127.5) {   // silicate brick
        float l = dot(texture2D(tBr, p / 3.0).rgb * vec3(2.42, 6.15, 9.3), vec3(0.34)), g = texture2D(tPl, p / 9.0).b;
        col *= mix(1.0, l, 0.42) * mix(0.9, 1.06, g) * mix(vec3(0.8, 0.78, 0.74), vec3(1.0), smoothstep(-0.1, 0.7, p.y + 0.4 * (a.g - 0.5))); brick = 0.6;
      } else if (kind < 3.5) { col *= texture2D(tBr, p / 3.0).rgb * vec3(2.42, 6.15, 9.3) * mix(0.86, 1.1, texture2D(tPl, p / 17.0).b); col *= mix(0.7, 1.0, smoothstep(0.0, 0.8, p.y)); brick = 1.0; }
      else if (kind < 4.5 && pal > 127.5) { float k = fract(p.x / 0.25); col *= (0.94 + 0.12 * a.r) * (1.0 - 0.26 * (1.0 - smoothstep(0.1, 0.24, abs(k - 0.5))) * (1.0 - smoothstep(0.03, 0.14, fw))); }   // profiled sheet
      else if (kind < 4.5) col *= pal > 63.5 ? 0.92 + 0.16 * a.r : 0.82 + 0.36 * a.r;
      else if (pal > 127.5) {   // boards that lie, each over the one below: smooth siding, or painted planks where they are worn
        float n = floor(p.y / 0.19), k = fract(p.y / 0.19), old = smoothstep(0.1, 0.3, wear), h = fract(sin(n * 12.9898 + floor(p.x / 4.3 + fract(n * 0.37)) * 7.7) * 437.58);
        col *= mix(0.97 + 0.06 * a.r, (0.72 + 0.5 * a.r) * (0.88 + 0.24 * h), old) * (1.0 - mix(0.3, 0.5, old) * smoothstep(0.86 - fw * 3.0, 0.97, k) * (1.0 - smoothstep(0.015, 0.05, fw))) * mix(0.86, 1.0, smoothstep(0.0, 0.6, p.y));
      } else { float k = fract(p.x / 0.17); col *= (0.7 + 0.5 * a.r) * (0.85 + 0.3 * fract(floor(p.x / 0.17) * 0.618)) * (1.0 - 0.6 * (1.0 - smoothstep(0.02, 0.07 + fw * 6.0, min(k, 1.0 - k)))); }
      diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 nm = (texture2D(tPlN, p / 3.2).rgb * 2.0 - 1.0) * vec3(1.5, 1.5, 1.0);
        if (brick > 0.01) nm = mix(nm, texture2D(tBrN, p / (kind > 6.5 ? 2.6 : 3.0)).rgb * 2.0 - 1.0, brick * max(bare, step(2.5, kind)));
        vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(p), du2 = dFdy(p);
        vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1), tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
        float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12));
        normal = normalize(normal + (nm.x * tT + nm.y * tB) * im * (kind > 1.5 && kind < 2.5 ? 0.0 : 1.0) * (1.0 - smoothstep(15.0, 80.0, length(vViewPosition))));
      }`);
  });
}

/* What closes the openings: aUv centred on the opening, metres; aInfo.x the panes across + 8 for a home open near the eye
   (house-windows.js draws its sashes there) + 16 × what it is + 128 with a bar across the lower sashes, y the arch of its top (0 none, else 1 + 30 × the height of
   the springing), z a seed 0–31 + 32 × the share of lit rooms 0–7. The rails are those of sash() there. */
const SHUT = { window: 0, door: 1, bars: 2, cellar: 3, boards: 4, mesh: 5, shop: 6, glassDoor: 7 };   // bars with 5 panes: the railing of a balcony (town-street.js)
/* The hall behind the front of a shop that has no room there, found by the ray through the glass: a box a little wider than the
   window, goods on show behind the glass, a low stand in the middle, shelves along the back, tubes of light under the ceiling.
   p, y: the point of the glass, metres from its middle and over the sill; way: from the eye to it; n: out of the wall.
   → how light each thing is under the lamps, and the lamps themselves */
const HALL_GLSL = `
// the colours of packages: most of them white, cream, brown or grey, some red, blue, green
vec3 shopHue(vec2 c) { float k = h12(c), g = h12(c + 41.0); vec3 hue = 0.36 + 0.2 * cos(6.2832 * (g + vec3(0.0, 0.33, 0.67))); return mix(mix(vec3(0.74, 0.71, 0.65), vec3(0.42, 0.33, 0.25), smoothstep(0.35, 0.65, g)), hue, smoothstep(0.42, 0.62, k)); }
vec3 shopGoods(vec2 q, float s, vec2 size, float fw) {
  float row = floor(q.y / size.y), w = size.x * (0.8 + 0.7 * h12(vec2(row, s * 53.0))), c = floor(q.x / w), k = h12(vec2(c, row) + s * 31.0), up = fract(q.y / size.y);
  vec3 hue = shopHue(vec2(floor(c / 3.0), row) + s * 17.0);
  float item = step(up, 0.5 + 0.38 * k) * step(0.07, fract(q.x / w)); vec3 one = mix(vec3(0.10, 0.095, 0.09), hue * (0.55 + 0.6 * k), item);
  one = mix(one, vec3(0.7), step(0.94, up));
  return mix(one, mix(vec3(0.34), hue, 0.3) * 0.9, smoothstep(0.25, 0.9, fw / size.x));
}
vec4 shopHall(vec2 p, float y, vec2 hs, float s, float door, float fw, vec3 way, vec3 n) {
  vec3 N = normalize(vec3(n.x, 0.0, n.z) + 1e-5), d = normalize(way); vec2 T = vec2(-N.z, N.x);
  if (dot(vec2(dFdx(p.x), dFdy(p.x)), vec2(dot(dFdx(vBrkP.xz), T), dot(dFdy(vBrkP.xz), T))) < 0.0) T = -T;
  vec3 v = vec3(dot(d.xz, T), d.y, max(-dot(d, N), 0.03)); float low = mix(-0.45, 0.0, door), H = max(2.0 * hs.y + 0.3, 2.5), far = 3.6 + 1.6 * h12(vec2(s, 3.0)), W = hs.x + 0.7;
  float tz = far / v.z, tx = (v.x > 0.0 ? W - p.x : W + p.x) / max(abs(v.x), 1e-4), ty = (v.y > 0.0 ? H - y : y - low) / max(abs(v.y), 1e-4);
  vec3 paint = mix(vec3(0.72, 0.70, 0.64), 0.55 + 0.3 * cos(6.2832 * (s * 5.3 + vec3(0.0, 0.33, 0.67))), 0.35), c; float t = min(tz, min(tx, ty)), lamp = 0.0; vec3 h = vec3(p.x, y, 0.0) + v * t;
  if (t == ty) {
    if (v.y > 0.0) { c = vec3(0.74); vec2 g = vec2(abs(fract(h.x / 1.4 + 0.5) - 0.5) * 1.4, abs(fract(h.z / 1.7) - 0.5) * 1.7); lamp = 2.6 * (1.0 - smoothstep(0.52, 0.55 + fw, g.x)) * (1.0 - smoothstep(0.07, 0.09 + fw, g.y)); }
    else { vec2 g = fract(h.xz / 0.45); c = vec3(0.36, 0.34, 0.31) * (0.9 + 0.2 * h12(floor(h.xz / 0.45))) * (1.0 - 0.3 * step(0.95, max(g.x, g.y)) * (1.0 - smoothstep(0.01, 0.04, fw))); }
  } else if (t == tx) c = paint * 0.92;
  else c = h.y - low < 1.95 ? shopGoods(vec2(h.x, h.y - low), s, vec2(0.13, 0.38), fw) : paint;
  c *= 0.62 + 0.38 * smoothstep(low, H, h.y) + 0.12 * lamp;
  // the stand in the middle, then what is on show behind the glass
  vec3 m = vec3(p.x, y, 0.0) + v * (far * 0.5 / v.z); if (far * 0.5 / v.z < t && m.y - low < 1.25 && abs(m.x - W * (0.6 * h12(vec2(s, 9.0)) - 0.3)) < W * 0.5) { c = shopGoods(vec2(m.x, m.y - low), s + 0.37, vec2(0.17, 0.31), fw) * 0.8; lamp = 0.0; }
  m = vec3(p.x, y, 0.0) + v * (0.4 / v.z); float place = floor(m.x / 0.46 + s * 7.0), tall = h12(vec2(place, s * 91.0));
  if (door < 0.5 && abs(m.x) < hs.x && tall > 0.3 && m.y < 0.75 * tall && fract(m.x / 0.46 + s * 7.0) < 0.72) { c = mix(shopHue(vec2(place, 5.0)), vec3(0.72), 0.6 * step(abs(m.y - 0.45 * tall), 0.09 * tall)) * (0.55 + 0.45 * smoothstep(-0.1, 0.6, m.y)); lamp = 0.0; }
  return vec4(c, lamp);
}
`;
function townGlass() {
  return std({ roughness: 0.8, metalness: 0 }, 'town-glass', s => {
    Object.assign(s.uniforms, PU, MU, { uNight: U.night, uLit: U.lit });
    VERT(s);
    s.fragmentShader = 'uniform float uNight; uniform float uLit;\n' + VARY + SAMPLE_GLSL + ROOM_LIGHT_GLSL + GLASS_GLSL + HALL_GLSL + s.fragmentShader.replace('#include <map_fragment>', `
      float code = floor(vTi.x + 0.5), n = max(1.0, mod(code, 8.0)), what = floor(mod(code, 128.0) / 16.0), arch = floor(vTi.y + 0.5), sz = floor(vTi.z + 0.5), seed = (mod(sz, 32.0) + 0.5) / 32.0;
      if (mod(floor(code / 8.0), 2.0) > 0.5 && distance(vBrkP, cameraPosition) < ${OPEN_R}.0) discard;
      vec2 p = vPane.xy, hs = vPane.zw; float fw = max(0.0008, max(length(dFdx(p)), length(dFdy(p))));
      float edge = min(hs.x - abs(p.x), p.y + hs.y), gl = 0.0, rail = 1.0;
      if (arch > 0.5) {
        float ys = hs.y * (2.0 * (arch - 1.0) / 30.0 - 1.0), H = max(0.05, hs.y - ys);
        if (p.y > ys) edge = min(edge, (1.0 - length(vec2(p.x / hs.x, (p.y - ys) / H))) * min(hs.x, H));
      } else edge = min(edge, hs.y - p.y);
      vec3 col = vTc; vec4 hall = vec4(0.0);
      if (what > 5.5) {   // the glass of a shop front, of a glazed door: a frame, posts, over a door a rail and its transom
        float w = 2.0 * hs.x / n, x = mod(p.x + hs.x, w), leaf = step(6.5, what), e = min(edge, min(x, w - x)) - mix(0.055, 0.1, leaf), y = p.y + hs.y;
        if (leaf > 0.5) { if (hs.y > 1.22) e = min(e, abs(y - 2.2) - 0.06); e = min(e, y - 0.28); }
        rail = 1.0 - smoothstep(-fw, fw, e); gl = 1.0 - rail;
        hall = shopHall(p, y, hs, seed, leaf, fw, vBrkP - cameraPosition, inverseTransformDirection(normalize(vNormal), viewMatrix));
        col = mix(col * (0.75 + 0.25 * smoothstep(0.0, 0.02, abs(e + 0.03))), hall.rgb * 0.11, gl);
      } else if (what < 0.5 || (what > 2.5 && what < 3.5)) {
        float e = edge - 0.095, pitch = (2.0 * hs.x - 0.095) / n;
        if (n > 1.5) { e = min(e, abs(mod(hs.x - abs(p.x) - 0.0475 + pitch * 0.5, pitch) - pitch * 0.5) - 0.0475); }
        if (arch < 0.5 || arch > 2.5) if (hs.y > 0.55) e = min(e, abs(p.y - hs.y * 0.4) - 0.0475);
        if (code > 127.5) e = min(e, abs(p.y + hs.y * 0.3) - 0.016);
        rail = 1.0 - smoothstep(-fw, fw, e); gl = 1.0 - rail;
        float dust = 0.5 + 0.5 * p.y / hs.y;
        vec3 room = mix(vec3(0.014, 0.016, 0.018), vec3(0.20, 0.19, 0.165), step(0.8, seed) * step(0.2, dust) * 0.6);
        col = mix(col * (0.72 + 0.28 * smoothstep(0.0, 0.02, abs(e + 0.03))), room, gl);
      } else if (what < 1.5) {   // a door of planks in a frame, its leaves panelled
        float w = 2.0 * hs.x / n, x = mod(p.x + hs.x, w), y = p.y + hs.y;
        vec2 q = vec2(min(x, w - x), 0.0); float H = 2.0 * hs.y, r = floor(y / H * 3.0), yy = y - r * H / 3.0; q.y = min(yy, H / 3.0 - yy);
        float in1 = min(q.x - 0.11, q.y - 0.09);
        col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.018 + fw, abs(in1))) - 0.75 * (1.0 - smoothstep(0.006, 0.014 + fw, q.x)) - 0.25 * smoothstep(0.02, 0.0, edge);
        col *= 0.88 + 0.24 * h12(vec2(floor(p.x / 0.11), seed * 91.0));
      } else if (what < 2.5) {   // iron bars over a window
        if (n > 4.5) {   // the railing of a balcony: thin bars, a row of rings; far off a haze of points
          vec2 r = vec2((fract(p.x / 0.24) - 0.5) * 0.24, p.y - hs.y * 0.45); float iron = min(abs((fract(p.x / 0.12 + 0.5) - 0.5) * 0.12) - 0.008, abs(length(r) - 0.095) - 0.009);
          if (fw > 0.02 ? mod(floor(gl_FragCoord.x) + 2.0 * floor(gl_FragCoord.y), 4.0) > 0.5 : iron > 0.0) discard;
        } else {
        vec2 g = abs(fract(p / vec2(0.15, 0.48) + 0.5) - 0.5) * vec2(0.15, 0.48);
        if (min(g.x - 0.009, g.y - 0.013) > 0.0 || fw > 0.035) discard;
        }
      } else if (what > 4.5) {   // expanded metal in a frame of steel before a dark hall
        float pitch = (2.0 * hs.x - 0.07) / n, e = edge - 0.07; if (n > 1.5) e = min(e, abs(mod(hs.x - abs(p.x) - 0.035 + pitch * 0.5, pitch) - pitch * 0.5) - 0.04);
        vec2 g = p / vec2(0.075, 0.032); g = abs(fract(vec2(g.x + g.y, g.x - g.y) * 0.5) - 0.5);
        float wire = mix(1.0 - smoothstep(0.05, 0.11, min(g.x, g.y)), 0.27, smoothstep(0.006, 0.02, fw));
        col = mix(mix(vec3(0.007, 0.0075, 0.008), vec3(0.045, 0.046, 0.048), wire), col * (0.75 + 0.25 * smoothstep(0.0, 0.02, abs(e + 0.03))), 1.0 - smoothstep(-fw, fw, e));
      } else {   // boarded up
        float k = fract(p.y / 0.16 + seed); col *= (0.75 + 0.45 * h12(vec2(floor(p.y / 0.16 + seed), seed * 53.0))) * (1.0 - 0.6 * (1.0 - smoothstep(0.02, 0.09, min(k, 1.0 - k))));
      }
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.72, 0.07, gl);')
      .replace('#include <lights_fragment_maps>', glassLights('gl', 'paneTilt(vec2(sz, floor((p.x + hs.x) / (2.0 * hs.x) * n)), 1.0)'))
      .replace('#include <emissivemap_fragment>', `
      { float share = floor(sz / 32.0) / 7.0, shop = step(5.5, what), pl = mix(uLit * share, 0.62, shop), up = 0.5 + 0.5 * p.y / hs.y;   // in a shop the lamps over the goods burn all night (shopLit, town-houses.mjs)
        vec3 room = shop < 0.5 ? roomLight(fract(seed * 7.3), fract(seed * 3.7)) * roomShade(p.x, up, fw, seed)
          : mix(vec3(1.0, 0.79, 0.54), vec3(0.92, 0.97, 1.0), step(0.62, fract(seed * 3.7))) * (hall.rgb * 1.15 + hall.a);
        totalEmissiveRadiance += gl * uNight * smoothstep(1.0 - pl, 1.025 - pl, seed) * max(step(what, 0.5), shop) * room; }`);
  });
}

/* The name boards (town-street.js): aTint the board, aInfo the letters, aUv in the picture of coverage tText; + 2 along: letters
   alone, without a board; + 4 along: lit at night. A lit board is a box of coloured film with lamps in it: where the board is
   lighter than its letters it shines white with dark letters, else the letters shine and the film round them glows in its own
   colour; letters alone are tubes, the brightest. They shine over the threshold of the glow (post.js), so each has its halo. */
function townSign(text) {
  return std({ roughness: 0.6, metalness: 0 }, 'town-sign', s => {
    Object.assign(s.uniforms, { tText: { value: text }, uNight: U.night });
    VERT(s);
    s.fragmentShader = 'uniform sampler2D tText; uniform float uNight;\n' + VARY + s.fragmentShader.replace('#include <map_fragment>', `
      float on = step(3.5, vTu.x), lone = step(1.5, vTu.x - 4.0 * on), ink = texture2D(tText, vec2(vTu.x - 4.0 * on - 2.0 * lone, vTu.y)).r;
      if (lone > 0.5 && ink < 0.4) discard;
      vec3 letters = pow(vTi / 255.0, vec3(2.2)); ink = max(lone, smoothstep(0.2, 0.8, ink)); diffuseColor.rgb = mix(vTc, letters, ink);`)
      .replace('#include <emissivemap_fragment>', `
      { const vec3 Y = vec3(0.2126, 0.7152, 0.0722); float white = step(dot(letters, Y), dot(vTc, Y)) * (1.0 - lone);
        totalEmissiveRadiance += diffuseColor.rgb * uNight * mix(0.12, mix(mix(0.6, 1.1, white), mix(mix(2.2, 3.2, lone), 0.0, white), ink), on); }`);
  });
}

export { KIND, PATCH, SHUT, VARIANT, townGlass, townSign, townWall };
