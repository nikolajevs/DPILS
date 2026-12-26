import { OPEN_R, SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { U } from '../render/renderer.js';
import { OWN_Y } from '../render/world-space.js';
import { SHOP } from './fuel-plan.mjs';

/* ---- the materials of the filling stations (fuel.js, fuel-shop.js) ----
   One pattern shader for the sheets, the bricks, the panels, the signs and all that stands there: aUv metres (of a sign:
   its place in the picture of fuel-signs.js), aTint the colour, aInfo [the kind, how much of it (of roughness, a seed),
   how far the thing is lit from inside: it glows in its own colour, a little by day and in full at night; LED: always].
   The shops have a program of their own (inside): their light is worked out from the panels in the ceiling and from the
   glass of the front. Every vertex carries the frame of its shop: aLamp the corner of the front at the level of the floor;
   aRm: the length and the depth in tenths of a metre, the direction of the front, two bytes; aRm2: the glass of the front
   from and to, in tenths, 1 if the house lies to the right of the front, how much of the panels' light the room gets.
   The panels are one tile in 4 × 4 of the ceiling, 0.6 m; a gloss mirrors them, and the day where the mirrored ray leaves
   through the glass. */
const FK = { paint: 0, rib: 1, brick: 2, panel: 3, plaster: 4, sign: 5, lamp: 6, conc: 7, roof: 8, far: 9, tile: 10, metal: 11, pave: 12, floor: 13, ceil: 14, goods: 15, drinks: 16, wood: 17, mesh: 18, brush: 19, lid: 20, soffit: 21 };
const LED = 1;   // K(…, glow): a sign that glows by day too

const SURF = `
uniform sampler2D tSign; uniform float uNight;
float fLine(float x, float w, float fw) { return (1.0 - smoothstep(w, w + 0.7 * fw + 0.0004, abs(x))) * (1.0 - smoothstep(w * 8.0, w * 40.0, fw)); }
vec3 fPal(float h) { return h < 0.14 ? vec3(0.62, 0.03, 0.03) : h < 0.27 ? vec3(0.80, 0.52, 0.03) : h < 0.40 ? vec3(0.03, 0.15, 0.48) : h < 0.52 ? vec3(0.05, 0.32, 0.09) : h < 0.64 ? vec3(0.76, 0.75, 0.70) : h < 0.75 ? vec3(0.78, 0.20, 0.03) : h < 0.85 ? vec3(0.17, 0.05, 0.02) : h < 0.93 ? vec3(0.42, 0.06, 0.25) : vec3(0.03, 0.32, 0.42); }
`;
const KINDS = `
      #ifndef FUEL_INSIDE
        if (vUp < -0.03) discard;   // the ground writes no depth: what reaches down into it ends here
      #endif
      float kind = floor(vF0.z + 0.5), much = vF0.w / 255.0, lit0 = vF1.w / 255.0, fRough = 0.6, fMetal = 0.0; vec2 bump = vec2(0.0);
      vec2 p = vF0.xy; float fw = max(0.0003, max(length(dFdx(p)), length(dFdy(p)))), nearF = 1.0 - smoothstep(0.01, 0.05, fw); vec3 col = vF1.rgb, glowing = vec3(0.0);
      if (kind < 0.5) { fRough = max(0.06, much); col *= 0.96 + 0.07 * wvn(p * 2.3); }
      else if (kind < 1.5) {   // ribbed sheet, 12 cm from rib to rib
        float x = fract(p.x / 0.12), up = smoothstep(0.08, 0.2, x) - smoothstep(0.52, 0.64, x), k = 1.0 - smoothstep(0.02, 0.07, fw);
        bump.x = k * 1.1 * (smoothstep(0.06, 0.1, x) * (1.0 - smoothstep(0.18, 0.22, x)) - smoothstep(0.5, 0.54, x) * (1.0 - smoothstep(0.62, 0.66, x)));
        col *= mix(0.9, mix(0.72, 1.03, up), k) * (0.95 + 0.08 * wvn(p * vec2(0.9, 0.5))); fRough = 0.42;
      } else if (kind < 2.5) {   // split bricks in long courses
        float row = floor(p.y / 0.095); vec2 q = vec2(p.x / 0.29 + 0.5 * mod(row, 2.0) + 0.17 * h12(vec2(row, 3.0)), p.y / 0.095), c = floor(q), f = fract(q); vec2 e = min(f, 1.0 - f) * vec2(0.29, 0.095);
        float j = 1.0 - smoothstep(0.003, 0.008 + fw, min(e.x, e.y)), id = h12(c), rough = wvn(p * vec2(34.0, 60.0)) * 0.6 + wvn(p * vec2(90.0, 130.0)) * 0.4;
        col *= (0.72 + 0.5 * id) * mix(1.0, 0.7 + 0.6 * rough, nearF) * (1.0 - 0.45 * j * nearF);
        if (nearF > 0.0) { float a = wvn(p * vec2(34.0, 60.0) + vec2(0.12, 0.0)), b = wvn(p * vec2(34.0, 60.0) + vec2(0.0, 0.12)), o = wvn(p * vec2(34.0, 60.0)); bump = nearF * (vec2(o - a, o - b) * 5.0 + vec2(0.0, (id - 0.5) * 0.5) + vec2(0.0, smoothstep(0.3, 0.5, f.y) - 0.5) * 0.35); }
        fRough = 0.85;
      } else if (kind < 3.5) {   // panels of sheet or board, much: how wide, tenths of 2.55 m
        vec2 s = vec2(max(0.1, much * 2.55), 1.11), q = p / s, c = floor(q), e = min(fract(q), 1.0 - fract(q)) * s; float j = fLine(min(e.x, e.y), 0.006, fw);
        col *= (0.96 + 0.06 * h12(c)) * (0.96 + 0.06 * wvn(p * 0.8)) * (1.0 - 0.55 * j); fRough = 0.36;
      } else if (kind < 4.5) { col = wallWear(col, p, 0.37 + much, fw) * (0.95 + 0.1 * wvn(p * 38.0)); fRough = 0.9; bump = nearF * 0.25 * (vec2(wvn(p * 60.0), wvn(p * 60.0 + 9.0)) - 0.5); }
      else if (kind < 5.5) {
        vec4 s = texture2D(tSign, p); if (s.a < 0.5) discard; col *= s.rgb / s.a; fRough = max(0.08, much);
        if (lit0 > 0.995) glowing = col * 2.4;
      } else if (kind < 6.5) { glowing = col * mix(much * 0.6, 3.2, uNight); fRough = 0.4; }
      else if (kind < 7.5) { float n = wvn(p * 1.1) * 0.5 + wvn(p * 6.0) * 0.3 + wvn(p * 47.0) * 0.2; col *= 0.74 + 0.46 * n; if (much > 0.0) col *= 1.0 - 0.5 * fLine(abs(fract(p.x / (much * 2.55)) - 0.5) - 0.5, 0.004, fw); fRough = 0.9; }
      else if (kind < 8.5) { float n = wvn(p * 0.4) * 0.6 + wvn(p * 3.0) * 0.4; col *= (0.75 + 0.45 * n) * (1.0 - 0.25 * fLine(abs(fract(p.x) - 0.5) - 0.5, 0.012, fw)); fRough = 0.95; }
      else if (kind < 9.5) {   // the glass and the open doorways from afar, where the inside is not there yet
        if (distance(vWf, cameraPosition) < OPEN_FAR) discard;
        float a = 0.55 + 0.45 * h12(floor(vec2(p.x / 1.1, p.y / 0.5)) + 3.0); col = vec3(0.022, 0.026, 0.03) * a; glowing = vec3(1.0, 0.93, 0.80) * a * uNight * 0.75 * (0.4 + 0.6 * smoothstep(0.2, 2.4, p.y)); fRough = 0.07;
      } else if (kind < 10.5) {   // sheets pressed as roof tiles
        float x = p.x / 0.2 * 6.2832, y = fract(p.y / 0.35), k = 1.0 - smoothstep(0.03, 0.12, fw); bump = k * vec2(-0.55 * cos(x), 0.6 * smoothstep(0.86, 0.98, y)); col *= (0.86 + 0.14 * k * sin(x)) * (1.0 - 0.5 * k * smoothstep(0.88, 1.0, y)) * (0.9 + 0.16 * wvn(p * 0.7)); fRough = 0.45;
      } else if (kind < 11.5) { fMetal = 0.85; fRough = max(0.12, much); }
      else if (kind < 12.5) {   // pavers, 20 × 10 cm
        float row = floor(p.y / 0.1); vec2 q = vec2(p.x / 0.2 + 0.5 * mod(row, 2.0), p.y / 0.1), c = floor(q), e = min(fract(q), 1.0 - fract(q)) * vec2(0.2, 0.1); float j = fLine(min(e.x, e.y), 0.004, fw);
        col *= (0.82 + 0.3 * h12(c)) * (0.82 + 0.3 * wvn(p * 1.7)) * (1.0 - 0.5 * j); fRough = 0.92;
      } else if (kind < 13.5) {   // porcelain tiles, 0.6 m
        vec2 q = p / 0.6, c = floor(q), e = min(fract(q), 1.0 - fract(q)) * 0.6; float j = fLine(min(e.x, e.y), 0.0016, fw), n = wvn(p * 2.4 + h12(c) * 30.0) * 0.6 + wvn(p * 11.0) * 0.4; col *= (0.88 + 0.16 * n) * (0.96 + 0.07 * h12(c)) * (1.0 - 0.4 * j); fRough = mix(0.16 + 0.14 * n, 0.8, j) + much;
      } else if (kind < 14.5) {   // the ceiling: tiles of 0.6 m in a white grid, one in sixteen a panel of light
        vec2 q = p / 0.6, c = floor(q), e = min(fract(q), 1.0 - fract(q)) * 0.6; float j = 1.0 - smoothstep(0.011, 0.012 + fw, min(e.x, e.y)), on = step(max(mod(c.x, 4.0), mod(c.y, 4.0)), 0.5) * step(0.5, much);
        col *= mix(0.95 + 0.08 * wvn(p * 90.0) * nearF, 1.05, j); fRough = 0.9; if (on > 0.5) { col = mix(vec3(0.9), col, j); glowing = vec3(1.0, 0.96, 0.90) * 2.7 * (1.0 - j); }
      } else if (kind < 15.5) {   // goods side by side on a shelf, their feet at p.y = 0; much: what shelf
        float sd = floor(much * 255.0 + 0.5), w = 0.06 + 0.035 * floor(4.0 * h12(vec2(sd, 1.7))), id = floor(p.x / w), g = floor(id / (2.0 + floor(3.0 * h12(vec2(sd, 5.1))))), h = 0.13 + 0.15 * h12(vec2(g, sd)), x = fract(p.x / w), y = p.y / h, k = h12(vec2(g + 7.0, sd * 1.3)); vec3 a = fPal(k), b = fPal(h12(vec2(g, sd + 31.0)));
        float gap = step(0.03, x) * step(x, 0.97), on = step(y, 1.0) * gap, lab = step(0.28, y) * step(y, 0.72), txt = step(0.44, y) * step(y, 0.56) * step(0.18, x) * step(x, 0.18 + 0.64 * h12(vec2(g, 9.0)));
        col = mix(vec3(0.20, 0.19, 0.18) * (0.35 + 0.65 * smoothstep(0.0, 0.3, p.y)), mix(a, mix(b * 0.6 + 0.35, a * 0.3, txt), lab) * (0.7 + 0.5 * smoothstep(0.0, 0.3, x) * smoothstep(1.0, 0.7, x)), on); if (p.y < -0.001) { float tk = step(abs(fract(p.x / 0.31) - 0.5), 0.11); col = mix(vec3(0.72), vec3(0.9, 0.78, 0.1), tk); } fRough = 0.4;
      } else if (kind < 16.5) {   // a refrigerator through its glass: bottles and cans on five lit shelves
        float sd = floor(much * 255.0 + 0.5), S = 0.335, s = floor(p.y / S), y = mod(p.y, S), w = h12(vec2(s, sd)) < 0.4 ? 0.066 : 0.082, id = floor(p.x / w), g = floor(id / 3.0) + s * 17.0 + sd, x = (fract(p.x / w) - 0.5) * w, can = step(h12(vec2(s, sd)), 0.4), top = can > 0.5 ? 0.165 : 0.27, r = w * 0.43 * (can > 0.5 ? 1.0 : 1.0 - 0.62 * smoothstep(0.17, 0.235, y));
        vec3 a = fPal(h12(vec2(g, 2.0))), b = fPal(h12(vec2(g, 8.0))); float on = step(abs(x), r) * step(y, top) * step(0.016, y), sh = 1.0 - 0.75 * pow(abs(x) / r, 3.0), lab = step(0.06, y) * step(y, 0.135);
        col = vec3(0.50, 0.55, 0.58) * (0.45 + 0.55 * y / S); col = mix(col, mix(mix(a, vec3(0.75, 0.8, 0.78), 0.25 * (1.0 - can)), mix(b, vec3(0.8), 0.5), lab * (1.0 - can)) * sh, on); if (y > top - 0.02 && on > 0.5 && can < 0.5) col = b; if (y < 0.016) col = vec3(0.7); glowing = col * 0.85; fRough = 0.06;
      } else if (kind < 17.5) { float n = wvn(vec2(p.x * 2.6, p.y * 46.0)) * 0.6 + wvn(vec2(p.x * 9.0, p.y * 150.0)) * 0.4; col *= 0.78 + 0.4 * mix(0.5, n, nearF); fRough = 0.45; }
      else if (kind < 18.5) {   // welded mesh, much: its pitch, tenths of 2.55 m; gone where a pixel is wider than a gap
        vec2 s = vec2(max(0.04, much * 2.55)), e = abs(fract(p / s) - 0.5) * s; if (max(e.x, e.y) < s.x * 0.5 - 0.004 - 0.5 * fw || fw > s.x * 0.45) discard; fMetal = 0.4; fRough = 0.5;
      } else if (kind < 19.5) { float n = h12(floor(p * vec2(210.0, 6.0))); col *= 0.45 + 0.75 * n; bump.x = nearF * (n - 0.5) * 2.0; fRough = 0.95; }
      else if (kind < 20.5) { vec2 e = abs(fract(p / 0.05) - 0.5); col *= 1.0 - 0.45 * step(0.3, max(e.x, e.y)) * nearF; fMetal = 0.5; fRough = 0.6; }
      else {   // the underside of a canopy: planks of sheet, 0.2 m
        float x = fract(p.x / 0.2), j = fLine(min(x, 1.0 - x) * 0.2, 0.007, fw), seam = fLine((abs(fract(p.y / 6.0) - 0.5) - 0.5) * 6.0, 0.006, fw); col *= (0.96 + 0.05 * h12(vec2(floor(p.x / 0.2), 1.0))) * (0.93 + 0.1 * wvn(p * 0.6)) * (1.0 - 0.42 * max(j, seam * 0.6)); fRough = 0.5;
      }
      if (lit0 > 0.0 && lit0 < 0.995) glowing += col * lit0 * mix(0.16, 1.5, uNight);
      diffuseColor.rgb = col;`;
const BUMP = `#include <normal_fragment_maps>
      vec3 fFlat = normal;
      if (dot(bump, bump) > 1e-5) {
        vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(p), du2 = dFdy(p);
        vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1), tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
        normal = normalize(normal - (bump.x * tT + bump.y * tB) * inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12)));
      }`;
// the light forecourt throws the day back up: the underside of a canopy and what stands in its shade are not black
const OUTSIDE = `#include <aomap_fragment>
      { float up = inverseTransformDirection(normal, viewMatrix).y; reflectedLight.indirectDiffuse += material.diffuseColor * vec3(0.12, 0.114, 0.104) * (0.62 - 0.38 * up) * (1.0 - uNight); }`;
const INSIDE = `#include <aomap_fragment>
      {
        vec4 ra = floor(vRm + 0.5), rb = floor(vRm2 + 0.5); float ang = (ra.z * 256.0 + ra.w) / 65536.0 * 6.2831853, L = ra.x * 0.1, D = ra.y * 0.1, H = ${SHOP.ceil.toFixed(2)}, share = rb.w / 255.0;
        vec2 fu = vec2(cos(ang), sin(ang)), fv = rb.z > 0.5 ? vec2(-fu.y, fu.x) : vec2(fu.y, -fu.x);   // s along the front, v into the house
        #define SHOP_DIR(q) vec3(dot((q).xz, fu), (q).y, dot((q).xz, fv))
        vec3 P = SHOP_DIR(vWf - vLamp), N = SHOP_DIR(inverseTransformDirection(normal, viewMatrix)), N0 = SHOP_DIR(inverseTransformDirection(fFlat, viewMatrix)), V = SHOP_DIR(normalize(cameraPosition - vWf)), R = reflect(-V, N);
        float g0 = rb.x * 0.1, g1 = rb.y * 0.1, day = 1.0 - uNight;
        // the day through the glass of the front
        vec3 W = vec3(clamp(P.x, g0, max(g0, g1)), clamp(P.y, 0.5, 2.6), 0.0) - P; float d2 = dot(W, W); W *= inversesqrt(d2 + 1e-3); float open = step(0.05, g1 - g0) * (0.25 + 0.75 * max(dot(N, W), 0.0)) * 9.0 / (d2 + 9.0);
        // the panels: the four nearest one by one, the rest as one soft light from above
        vec3 E = vec3(0.0); vec2 k0 = floor((P.xz - 0.3) / 2.4), hi = floor((vec2(L, D) - 0.9) / 2.4);
        for (int i = 0; i < 4; i++) { vec2 k = clamp(k0 + vec2(mod(float(i), 2.0), floor(float(i) * 0.5)), vec2(0.0), max(hi, 0.0)); vec3 l = vec3(k.x * 2.4 + 0.3, H - 0.02, k.y * 2.4 + 0.3) - P; float q = dot(l, l) + 0.12; l *= inversesqrt(q); E += max(dot(N, l), 0.0) * max(l.y, 0.0) / (q + 0.35); }
        float ao = (1.0 - 0.38 * exp(-max(P.y, 0.0) / 0.16) * (1.0 - abs(N0.y))) * (1.0 - 0.22 * exp(-max(H - P.y, 0.0) / 0.2) * (1.0 - abs(N0.y)));
        vec3 tone = vec3(1.0, 0.95, 0.88), lampE = tone * (E * 1.9 + 0.62 + 0.16 * N.y) * share * ao;
        // what a gloss mirrors: a panel in the ceiling, the day in the glass, the pale room
        float t = R.y > 0.02 ? (H - P.y) / R.y : 1e3; vec2 h = P.xz + R.xz * t; float rq = fRough * fRough, w = 0.02 + 0.9 * rq * min(t, 8.0), on = 0.0;
        if (t < 30.0) { vec2 m = abs(mod(h - 0.3 + 1.2, 2.4) - 1.2); on = (1.0 - smoothstep(0.3 - w, 0.3 + w, m.x)) * (1.0 - smoothstep(0.3 - w, 0.3 + w, m.y)) * 0.36 / ((0.3 + 0.6 * w) * (0.3 + 0.6 * w) * 4.0 + 1e-3) * step(-0.2, min(h.x, h.y)) * step(h.x, L + 0.2) * step(h.y, D + 0.2); on = min(on, 1.0); }
        float tw = R.z < -0.02 ? -P.z / R.z : 1e3; vec2 hw = P.xy + R.xy * tw; float ww = 0.05 + 0.6 * rq * min(tw, 8.0), out1 = tw < 60.0 && tw < t ? smoothstep(g0 - ww, g0 + ww, hw.x) * (1.0 - smoothstep(g1 - ww, g1 + ww, hw.x)) * smoothstep(-ww, 0.3 + ww, hw.y) * (1.0 - smoothstep(2.7 - ww, 2.7 + ww, hw.y)) : 0.0;
        float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0); vec3 F = mix(vec3(0.04), diffuseColor.rgb, fMetal); F += (max(vec3(1.0 - fRough), F) - F) * fr;
        vec3 ind = reflectedLight.indirectDiffuse; reflectedLight.indirectDiffuse = mix(ind, vec3(dot(ind, vec3(0.3333))), 0.5) * (0.10 + 1.5 * open) * ao;
        reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * mix(0.05, 1.3, out1) + F * tone * share * (on * 2.6 + 0.20) * (1.0 - 0.8 * out1 * day);
        #if !defined(USE_SHADOWMAP) || NUM_SUN_LIGHT_SHADOWS == 0
          reflectedLight.directDiffuse *= 0.05; reflectedLight.directSpecular *= 0.05;   // nothing keeps the sun out of the room
        #endif
        reflectedLight.directDiffuse += lampE * mix(LAMP_DAY, LAMP_NIGHT, uNight) * material.diffuseColor;
      }`;

// sign: the picture of fuelSigns(); inside: the program of the shops
function fuelMaterial(sign, inside) {
  const m = std({ roughness: 0.6, metalness: 0 }, inside ? 'fuel-in' : 'fuel', s => {
    s.uniforms.tSign = { value: sign }; s.uniforms.uNight = U.night;
    const vary = 'varying vec4 vF0; varying vec4 vF1; varying vec3 vWf;\n' + (inside ? 'varying vec3 vLamp; varying vec4 vRm; varying vec4 vRm2;\n' : 'varying float vUp;\n');
    s.vertexShader = (inside ? '' : OWN_Y) + 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\n' + (inside ? 'attribute vec3 aLamp; attribute vec4 aRm; attribute vec4 aRm2;\n' : '') + vary +
      s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWf = terrWorld.xyz; vF0 = vec4(aUv, aInfo.xy); vF1 = vec4(pow(aTint, vec3(2.2)), aInfo.z);' + (inside ? ' vLamp = aLamp; vRm = aRm; vRm2 = aRm2;' : ' vUp = OWN_Y(position.y);'));
    s.fragmentShader = `#define OPEN_FAR ${OPEN_R.toFixed(1)}\n#define LAMP_DAY 1.0\n#define LAMP_NIGHT 0.8\n` + (inside ? '#define RECEIVE_STREET_LAMPS false\n#define FUEL_INSIDE\n' : '') + vary + SAMPLE_GLSL + WEAR_GLSL + SURF + s.fragmentShader.replace('#include <map_fragment>', KINDS)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>', BUMP).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowing;');
    if (inside) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.3;').replace('#include <aomap_fragment>', INSIDE); else s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', OUTSIDE);
  });
  if (!inside) m.userData.overGround = true;   // OWN_Y (src/render/world-space.js)
  m.extensions = { derivatives: true }; return m;
}

export { FK, LED, fuelMaterial };
