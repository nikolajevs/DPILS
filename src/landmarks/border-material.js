import { SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { U } from '../render/renderer.js';
import { OWN_Y } from '../render/world-space.js';

/* ---- the materials of the quarantine posts (border-kit.js, border-cars.js) ----
   One pattern shader for all that stands at the edge of the map: things that have been out in the rain for a year. aUv:
   metres (of a sign its place in the picture of border-signs.js), aTint: the colour, aInfo: [the kind, how much of it, how
   far it glows]. Every kind gathers mud at its foot, the more the nearer to the ground (vUp). The second one, moves: for
   what turns or slides (the booms, the marksmen, the gates): it knows no height over the ground, so no mud. */
const BK = { paint: 0, conc: 1, rib: 2, cloth: 3, bag: 4, camo: 5, net: 6, metal: 7, rust: 8, wood: 9, sign: 10, lamp: 11, glass: 12, rubber: 13, earth: 14, mesh: 15, blue: 16, fire: 17, stripe: 18, pattern: 19 };

const SURF = `
uniform sampler2D tSign; uniform float uNight; uniform float uTime;
float bLine(float x, float w, float fw) { return (1.0 - smoothstep(w, w + 0.7 * fw + 0.0004, abs(x))) * (1.0 - smoothstep(w * 8.0, w * 40.0, fw)); }
float bFbm(vec2 p) { return wvn(p) * 0.55 + wvn(p * 2.3 + 7.1) * 0.3 + wvn(p * 5.1 + 3.7) * 0.15; }
// woodland: four colours in blotches that run into each other
vec3 bCamo(vec2 p, vec3 c) {
  float a = bFbm(p * vec2(1.1, 1.7)), b = bFbm(p * vec2(1.3, 2.1) + 19.0), d = bFbm(p * vec2(2.0, 2.9) + 41.0);
  vec3 r = c; r = mix(r, c * vec3(0.52, 0.60, 0.50), smoothstep(0.50, 0.53, a)); r = mix(r, vec3(0.115, 0.068, 0.036), smoothstep(0.55, 0.58, b)); return mix(r, vec3(0.017, 0.018, 0.016), smoothstep(0.63, 0.66, d));
}
`;
const KINDS = `
      #ifndef BD_MOVES
        if (vUp < -0.04) discard;   // the ground writes no depth: what reaches down into it ends here
        float up = vUp;
      #else
        float up = 9.0;
      #endif
      float kind = floor(vF0.z + 0.5), much = vF0.w / 255.0, lit0 = vF1.w / 255.0, fRough = 0.7, fMetal = 0.0; vec2 bump = vec2(0.0);
      vec2 p = vF0.xy; float fw = max(0.0003, max(length(dFdx(p)), length(dFdy(p)))), nearF = 1.0 - smoothstep(0.01, 0.05, fw); vec3 col = vF1.rgb, glowing = vec3(0.0); float mud = 1.0;
      if (kind < 0.5 || (kind > 4.5 && kind < 5.5)) {   // sheet under paint, or under the blotches of the army: chips down to the primer, much: how old it is
        if (kind > 4.5) col = bCamo(p, col);
        float n = wvn(p * 3.1) * 0.5 + wvn(p * 11.0) * 0.3 + wvn(p * 37.0) * 0.2, chip = smoothstep(0.80 - 0.24 * much, 0.83 - 0.24 * much, n) * nearF;
        col *= 0.9 + 0.16 * wvn(p * 0.9); col = mix(col, vec3(0.13, 0.060, 0.030) * (0.7 + 0.6 * wvn(p * 60.0)), chip); fRough = mix(kind > 4.5 ? 0.72 : 0.38 + 0.3 * much, 0.9, chip);
      } else if (kind < 1.5) {   // cast concrete: pores, the marks of the boards, stains running down
        float n = wvn(p * 1.3) * 0.5 + wvn(p * 7.0) * 0.3 + wvn(p * 41.0) * 0.2, pore = smoothstep(0.80, 0.88, wvn(p * 58.0)) * nearF, run = smoothstep(0.55, 0.95, wvn(vec2(p.x * 5.0, p.y * 0.5 + 3.0)));
        col *= (0.72 + 0.5 * n) * (1.0 - 0.45 * pore) * (1.0 - 0.22 * run) * (1.0 - 0.18 * bLine(abs(fract(p.y / 0.42) - 0.5) - 0.5, 0.01, fw)); fRough = 0.93; bump = nearF * 0.5 * (vec2(wvn(p * 52.0), wvn(p * 52.0 + 9.0)) - 0.5);
      } else if (kind < 2.5) {   // the ribbed wall of a freight container: 0.28 m from rib to rib, scratches, rust along the edges
        float x = fract(p.x / 0.28), k = 1.0 - smoothstep(0.04, 0.16, fw), f = smoothstep(0.08, 0.20, x) - smoothstep(0.56, 0.68, x);
        bump.x = k * 1.5 * (smoothstep(0.06, 0.1, x) * (1.0 - smoothstep(0.18, 0.22, x)) - smoothstep(0.54, 0.58, x) * (1.0 - smoothstep(0.66, 0.70, x)));
        float n = wvn(p * 1.7) * 0.55 + wvn(p * 9.0) * 0.3 + wvn(p * 31.0) * 0.15, r = smoothstep(0.69 - 0.2 * much, 0.79 - 0.2 * much, n), run = smoothstep(0.6, 0.95, wvn(vec2(p.x * 7.0, p.y * 0.35))) * 0.35;
        col *= mix(0.92, mix(0.74, 1.04, f), k) * (0.86 + 0.2 * wvn(p * 0.6)); col = mix(col, vec3(0.17, 0.066, 0.026) * (0.6 + 0.8 * wvn(p * 23.0)), clamp(r + run * (0.4 + much), 0.0, 1.0)); fRough = mix(0.52, 0.93, r);
      } else if (kind < 3.5) {   // canvas on a frame: weave, folds that hang between the hoops, water stains
        float fold = sin(p.x * 5.2 + 2.0 * wvn(p * vec2(0.8, 0.5))) * 0.5 + 0.5, n = wvn(p * 1.3), w = (0.5 + 0.5 * sin(p.x * 1400.0)) * (0.5 + 0.5 * sin(p.y * 1400.0));
        col *= (0.78 + 0.24 * fold) * (0.86 + 0.22 * n) * mix(1.0, 0.86 + 0.28 * w, (1.0 - smoothstep(0.0008, 0.002, fw))); bump = vec2(0.35 * cos(p.x * 5.2 + 2.0 * wvn(p * vec2(0.8, 0.5))), 0.12 * (n - 0.5)); fRough = 0.94;
      } else if (kind < 4.5) {   // a sack of jute
        float a = abs(fract(p.x / 0.0075) - 0.5), b = abs(fract(p.y / 0.0075) - 0.5), k = 1.0 - smoothstep(0.002, 0.006, fw), n = wvn(p * 9.0);
        col *= (0.78 + 0.36 * n) * mix(0.9, 0.66 + 0.7 * min(a + b, 0.6), k); bump = nearF * 0.8 * (vec2(wvn(p * 19.0), wvn(p * 19.0 + 5.0)) - 0.5); fRough = 0.97; mud = 1.4;
      } else if (kind < 6.5) {   // a net hung with rags
        vec2 q = p / 0.16, c = floor(q), f = fract(q) - 0.5; float h = h12(c), cut = wvn(p * 9.0 + h * 3.0) * 0.7 + 0.3 * wvn(p * 27.0); if (cut < 0.44 && fw < 0.12) discard;
        col = mix(col, h < 0.4 ? col * vec3(0.55, 0.66, 0.5) : h < 0.6 ? vec3(0.16, 0.11, 0.055) : col, 0.85) * (0.7 + 0.5 * cut); bump = 1.1 * f * nearF; fRough = 0.98;
      } else if (kind < 7.5) { float n = wvn(p * 4.0) * 0.6 + wvn(p * 19.0) * 0.4; col *= 0.78 + 0.34 * n; fMetal = 0.55; fRough = 0.34 + 0.3 * n + 0.3 * much; }   // zinc
      else if (kind < 8.5) { float n = bFbm(p * 9.0), m = wvn(p * 44.0); col *= mix(vec3(0.55, 0.5, 0.48), vec3(1.35, 1.12, 0.95), n) * (0.75 + 0.5 * m); fRough = 0.95; bump = nearF * 0.5 * (vec2(wvn(p * 60.0), wvn(p * 60.0 + 9.0)) - 0.5); }
      else if (kind < 9.5) {   // boards along p.x: the grain, the grey of the weather, knots; much: how wide, tenths of 2.55 m
        float w = max(0.02, much * 2.55), row = floor(p.y / w), id = h12(vec2(row, 4.0)), n = wvn(vec2(p.x * 2.2 + id * 9.0, p.y * 60.0)) * 0.6 + wvn(vec2(p.x * 9.0, p.y * 170.0)) * 0.4, j = much > 0.0 ? bLine(abs(fract(p.y / w) - 0.5) * w - 0.5 * w, 0.004, fw) : 0.0;
        col *= (0.78 + 0.36 * id) * (0.68 + 0.55 * mix(0.5, n, nearF)) * (1.0 - 0.7 * j); col = mix(col, vec3(dot(col, vec3(0.3333))) * vec3(1.06, 1.02, 0.96), 0.35 * wvn(p * vec2(0.7, 3.0))); fRough = 0.86; bump.y = nearF * (n - 0.5) * 0.7;
      } else if (kind < 10.5) {   // a sign
        vec4 s = texture2D(tSign, p); if (s.a < 0.5) discard; col *= s.rgb / s.a; fRough = 0.55; mud = 0.5; if (lit0 > 0.995) glowing = col * 2.4;
      } else if (kind < 11.5) { glowing = col * mix(0.12, 5.5, uNight) * much; col = vec3(0.36, 0.37, 0.37) * (0.75 + 0.5 * step(0.5, fract(p.x / 0.03))); fRough = 0.18; mud = 0.0; }   // the glass of a lamp
      else if (kind < 12.5) { col *= 0.8 + 0.3 * wvn(p * 2.0); fRough = 0.07 + 0.5 * much * wvn(p * 3.0); mud = 0.6; }   // a pane, much: how dirty
      else if (kind < 13.5) { col *= 0.75 + 0.5 * wvn(p * 21.0); col *= 1.0 - 0.45 * much * step(0.5, fract(p.y / 0.055 + 0.5 * step(0.5, fract(p.x / 0.12)))) * nearF; fRough = 0.92; mud = 1.7; }   // rubber, much: the tread
      else if (kind < 14.5) {   // dug earth, grass on it where it lies flat
        float n = bFbm(p * 1.9), m = wvn(p * 13.0) * 0.6 + wvn(p * 39.0) * 0.4, g = smoothstep(0.52, 0.66, bFbm(p * 0.9 + 11.0) * 0.7 + 0.3 * m);
        col *= (0.55 + 0.7 * n) * (0.6 + 0.8 * m); col = mix(col, vec3(0.085, 0.115, 0.035) * (0.5 + m), g * much); fRough = 0.98; bump = nearF * 1.6 * (vec2(wvn(p * 15.0), wvn(p * 15.0 + 9.0)) - 0.5); mud = 0.0;
      } else if (kind < 15.5) {   // welded mesh, much: its pitch, tenths of 2.55 m; gone where a pixel is wider than a gap
        vec2 s = vec2(max(0.03, much * 2.55)), e = abs(fract(p / s) - 0.5) * s; if (max(e.x, e.y) < s.x * 0.5 - 0.004 - 0.5 * fw || fw > s.x * 0.45) discard; fMetal = 0.4; fRough = 0.5; mud = 0.0;
      } else if (kind < 16.5) {   // a beacon: two flashes and a pause, much: whether it is the one that answers
        float t = fract(uTime * 1.35 + 0.5 * step(0.5, much)), on = step(t, 0.09) + step(0.16, t) * step(t, 0.25); glowing = col * (0.25 + on * mix(9.0, 26.0, uNight)); col *= 0.5; fRough = 0.1; mud = 0.0;
      } else if (kind < 17.5) {   // flames in a sheet 1 m high, p.x from −0.5 to 0.5 over the width; much: a seed
        float n = bFbm(vec2(p.x * 3.4 + much * 31.0, p.y * 2.4 - uTime * 2.1)), w = (0.44 - 0.40 * p.y) * (0.65 + 0.7 * n), a = 1.0 - smoothstep(w * 0.45, w, abs(p.x)); a *= 1.0 - smoothstep(0.35, 1.0, p.y + 0.35 * (0.5 - n)); if (a < 0.22) discard;
        glowing = mix(vec3(1.9, 0.34, 0.03), vec3(3.4, 1.75, 0.45), smoothstep(0.3, 0.85, a)) * mix(1.6, 1.0, uNight); col = vec3(0.0); mud = 0.0;
      } else if (kind < 18.5) {   // red and white in turn along p.x, much: how long a field is, tenths of 2.55 m; aslant where it glows
        float w = max(0.02, much * 2.55), f = fract((p.x + (lit0 > 0.0 ? p.y : 0.0)) / (2.0 * w)); vec3 c = f < 0.5 ? vec3(0.50, 0.022, 0.016) : vec3(0.72, 0.71, 0.67); float n = wvn(p * 5.0) * 0.5 + wvn(p * 17.0) * 0.3 + wvn(p * 47.0) * 0.2, chip = smoothstep(0.62, 0.68, n) * nearF;
        col = mix(c * (0.86 + 0.18 * wvn(p * 1.4)), col * (0.7 + 0.5 * n), chip); fRough = mix(0.55, 0.92, chip);
      } else { col = mod(floor(p.x / 0.1) + floor(p.y / 0.1), 2.0) < 0.5 ? col : vec3(0.02); fRough = 0.5; }
      if (lit0 > 0.0 && lit0 < 0.995 && (kind < 17.5 || kind > 18.5)) glowing += col * lit0 * mix(0.16, 1.6, uNight);
      { float d = mud * (smoothstep(0.75, 0.0, up) * 0.75 * (0.35 + 0.9 * wvn(p * vec2(3.0, 2.0) + 5.0)) + smoothstep(0.11, 0.0, up) * 0.35); col = mix(col, vec3(0.085, 0.066, 0.045) * (0.7 + 0.5 * wvn(p * 25.0)), clamp(d, 0.0, 0.92)); fRough = mix(fRough, 0.95, clamp(d, 0.0, 1.0)); fMetal *= 1.0 - clamp(d, 0.0, 1.0); }
      diffuseColor.rgb = col;`;
const BUMP = `#include <normal_fragment_maps>
      if (dot(bump, bump) > 1e-5) {
        vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(p), du2 = dFdy(p);
        vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1), tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
        normal = normalize(normal - (bump.x * tT + bump.y * tB) * inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12)));
      }`;

function borderMaterial(sign, moves = false) {
  const m = std({ roughness: 0.7, metalness: 0, side: moves ? 2 : 0 }, moves ? 'border-moves' : 'border', s => {
    s.uniforms.tSign = { value: sign }; s.uniforms.uNight = U.night; s.uniforms.uTime = U.time;
    const vary = 'varying vec4 vF0; varying vec4 vF1; varying float vUp;\n';
    s.vertexShader = OWN_Y + 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\n' + vary + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvF0 = vec4(aUv, aInfo.xy); vF1 = vec4(pow(aTint, vec3(2.2)), aInfo.z); vUp = OWN_Y(position.y);');
    s.fragmentShader = (moves ? '#define BD_MOVES\n' : '') + vary + SAMPLE_GLSL + WEAR_GLSL + SURF + s.fragmentShader.replace('#include <map_fragment>', KINDS)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>', BUMP).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowing;');
  });
  if (!moves) m.userData.overGround = true;   // OWN_Y (src/render/world-space.js)
  m.extensions = { derivatives: true }; return m;
}

export { BK, borderMaterial };
