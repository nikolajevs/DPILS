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
function townGlass() {
  return std({ roughness: 0.8, metalness: 0 }, 'town-glass', s => {
    Object.assign(s.uniforms, PU, MU, { uNight: U.night, uLit: U.lit });
    VERT(s);
    s.fragmentShader = 'uniform float uNight; uniform float uLit;\n' + VARY + SAMPLE_GLSL + ROOM_LIGHT_GLSL + GLASS_GLSL + s.fragmentShader.replace('#include <map_fragment>', `
      float code = floor(vTi.x + 0.5), n = max(1.0, mod(code, 8.0)), what = floor(mod(code, 128.0) / 16.0), arch = floor(vTi.y + 0.5), sz = floor(vTi.z + 0.5), seed = (mod(sz, 32.0) + 0.5) / 32.0;
      if (mod(floor(code / 8.0), 2.0) > 0.5 && distance(vBrkP, cameraPosition) < ${OPEN_R}.0) discard;
      vec2 p = vPane.xy, hs = vPane.zw; float fw = max(0.0008, max(length(dFdx(p)), length(dFdy(p))));
      float edge = min(hs.x - abs(p.x), p.y + hs.y), gl = 0.0, rail = 1.0;
      if (arch > 0.5) {
        float ys = hs.y * (2.0 * (arch - 1.0) / 30.0 - 1.0), H = max(0.05, hs.y - ys);
        if (p.y > ys) edge = min(edge, (1.0 - length(vec2(p.x / hs.x, (p.y - ys) / H))) * min(hs.x, H));
      } else edge = min(edge, hs.y - p.y);
      vec3 col = vTc;
      if (what > 5.5) {   // the glass of a shop front, of a glazed door: a frame, posts, over a door a rail and its transom
        float w = 2.0 * hs.x / n, x = mod(p.x + hs.x, w), leaf = step(6.5, what), e = min(edge, min(x, w - x)) - mix(0.055, 0.1, leaf), y = p.y + hs.y;
        if (leaf > 0.5) { if (hs.y > 1.22) e = min(e, abs(y - 2.2) - 0.06); e = min(e, y - 0.28); }
        rail = 1.0 - smoothstep(-fw, fw, e); gl = 1.0 - rail;
        // a lit hall behind: goods on low shelves by the glass, darker to the back
        vec2 g = vec2(p.x / 0.62 + seed * 9.0, y / 0.55); float goods = step(y, 1.15 + 0.35 * h12(vec2(floor(g.x), seed * 7.0))) * step(leaf, 0.5);
        vec3 room = mix(vec3(0.030, 0.031, 0.032), vec3(0.075, 0.066, 0.055) * (0.35 + 1.3 * h12(floor(g) + seed * 31.0)), goods * 0.8);
        col = mix(col * (0.75 + 0.25 * smoothstep(0.0, 0.02, abs(e + 0.03))), room, gl);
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
      { float share = floor(sz / 32.0) / 7.0, pl = uLit * share;
        totalEmissiveRadiance += gl * uNight * smoothstep(1.0 - pl, 1.025 - pl, seed) * (step(what, 0.5) + step(5.5, what)) * roomLight(fract(seed * 7.3), fract(seed * 3.7)) * roomShade(p.x, 0.5 + 0.5 * p.y / hs.y, fw, seed); }`);
  });
}

/* The name boards (town-street.js): aTint the board, aInfo the letters, aUv in the picture of coverage tText; + 2 along: letters
   alone, without a board. They shine a little at night. */
function townSign(text) {
  return std({ roughness: 0.6, metalness: 0 }, 'town-sign', s => {
    Object.assign(s.uniforms, { tText: { value: text }, uNight: U.night });
    VERT(s);
    s.fragmentShader = 'uniform sampler2D tText; uniform float uNight;\n' + VARY + s.fragmentShader.replace('#include <map_fragment>', `
      float lone = step(1.5, vTu.x), ink = texture2D(tText, vec2(vTu.x - 2.0 * lone, vTu.y)).r;
      if (lone > 0.5 && ink < 0.4) discard;
      diffuseColor.rgb = mix(vTc, pow(vTi / 255.0, vec3(2.2)), max(lone, smoothstep(0.2, 0.8, ink)));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.45;');
  });
}

export { KIND, PATCH, SHUT, VARIANT, townGlass, townSign, townWall };
