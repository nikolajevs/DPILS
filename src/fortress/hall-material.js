import { SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { U } from '../render/renderer.js';
import { fortPhoto } from './textures.js';

/* ---- the material of the halls (halls.js, exhibits.js) ----
   One for the masonry, the floors and all that stands there: aUv metres, aTint the colour, aInfo [the kind, how much of it
   (of bare brick, of roughness, a seed), light of a lamp close by].
   The light is worked out here from the shape of the hall, which every vertex carries (aLamp: the middle of its floor; aRm:
   half its width from wall to wall and half its length from window to window, in twentieths of a metre, and which way the
   windows lie, two bytes; aRm2: the crown and the springing of the vault in fortieths, how much window stands at either
   end, a nibble each, and the lamps: 32 × their kind + 8 × the metres between them). The day comes in at the two ends
   and falls off between them, a gloss on the tiles or on a car mirrors the sky only where the mirrored ray leaves
   through a window; under the crown runs a track of spots that light both walls, or bare bulbs hang there. The sun itself
   comes in by the shadow map. */
const HALL = { lime: 0, brick: 1, plaster: 2, tiles: 3, oak: 4, earth: 5, lamp: 6, paint: 7, wood: 8, canvas: 9, gap: 10, wheel: 11, photo: 12, metal: 13 };
const LAMPS = { none: 0, spots: 1, wash: 2, bulbs: 3 };

const SURF = `
vec3 hWood(vec2 q, float len, float wide, float fw, vec3 c, float sd) {
  float row = floor(q.y / wide), u = q.x / len + h12(vec2(row, sd)), id = floor(u) + row * 7.3; vec2 e = vec2(min(fract(u), 1.0 - fract(u)) * len, min(fract(q.y / wide), 1.0 - fract(q.y / wide)) * wide);
  float near = 1.0 - smoothstep(0.004, 0.02, fw), grain = wvn(vec2(q.x * 3.0, q.y * 60.0) + id) + 0.5 * wvn(vec2(q.x * 9.0, q.y * 170.0) + id * 3.0);
  return c * mix(1.0, 0.82 + 0.34 * h12(vec2(id, sd * 91.0)), 1.0 - smoothstep(wide * 0.4, wide * 1.6, fw)) * (1.0 + (grain - 0.75) * 0.3 * near) * (1.0 - 0.45 * (1.0 - smoothstep(0.0008, 0.0022 + 0.8 * fw, min(e.x, e.y))) * (1.0 - smoothstep(0.006, 0.05, fw)));
}
// a picture of nobody's: arcs, slanted fields or strokes in four colours of its seed; q from 0 to 1
vec3 hCanvas(vec2 q, float sd) {
  vec3 bg = mix(vec3(0.80, 0.76, 0.68), vec3(0.10, 0.12, 0.16), step(0.72, fract(sd * 5.3))), A = 0.5 + 0.42 * cos(6.2832 * (vec3(0.02, 0.36, 0.62) + sd * 3.7)), Bc = 0.45 + 0.4 * cos(6.2832 * (vec3(0.1, 0.3, 0.52) + sd * 8.9 + 0.33)), col = bg;
  A *= A; Bc *= Bc; float st = floor(fract(sd * 11.7) * 3.0);
  if (st < 0.5) { for (int i = 0; i < 4; i++) { float k = float(i); vec2 c = vec2(h12(vec2(k, sd * 71.0)), h12(vec2(k + 9.0, sd * 37.0))); float r = 0.16 + 0.34 * h12(vec2(k + 3.0, sd * 53.0)), d = length((q - c) * vec2(1.0, 0.8)); col = mix(col, mod(k, 2.0) < 0.5 ? A * (0.6 + 0.25 * k) : Bc, (1.0 - smoothstep(r, r + 0.008, d)) * smoothstep(r * 0.55, r * 0.55 + 0.008, d + (k > 1.5 ? 1.0 : 0.0))); } }
  else if (st < 1.5) { for (int i = 0; i < 5; i++) { float k = float(i), a = (h12(vec2(k, sd * 41.0)) - 0.5) * 2.4, d = dot(q - vec2(h12(vec2(k, sd * 13.0)), h12(vec2(k, sd * 29.0))), vec2(cos(a), sin(a))), w = 0.03 + 0.12 * h12(vec2(k, sd * 67.0)); col = mix(col, mix(A, Bc, fract(k * 0.37 + sd)) * (0.7 + 0.12 * k), 1.0 - smoothstep(w, w + 0.006, abs(d))); } }
  else { for (int i = 0; i < 5; i++) { float k = float(i), y = h12(vec2(k, sd * 19.0)), w = 0.03 + 0.07 * h12(vec2(k, sd * 23.0)), wave = 0.09 * sin(q.x * (3.0 + 5.0 * h12(vec2(k, sd))) + k * 2.0) + 0.05 * wvn(vec2(q.x * 9.0, k + sd * 90.0)), hair = wvn(vec2(q.x * 5.0 + k, q.y * 160.0)); col = mix(col, mod(k, 2.0) < 0.5 ? A : Bc, (1.0 - smoothstep(w, w + 0.012, abs(q.y - y - wave))) * (0.72 + 0.28 * hair)); } }
  return col * (0.94 + 0.08 * wvn(q * 170.0));
}
float hLine(float d, float w) { return 1.0 - smoothstep(w, w + 0.006, abs(d)); }
float hSeg(vec2 q, vec2 a, vec2 b) { vec2 e = b - a; return length(q - a - e * clamp(dot(q - a, e) / dot(e, e), 0.0, 1.0)); }
/* a sheet in a white border, four kinds of them: a photograph of a town, black and white; one of a motorcycle, dark on the
   light; a drawing of a flywheel with its measures; the plan of a fortress of eight bastions by a river */
vec3 hPhoto(vec2 q, float sd) {
  vec2 e = min(q, 1.0 - q); if (min(e.x, e.y) < 0.045) return vec3(0.74, 0.73, 0.70);
  float kd = floor(fract(sd * 13.3) * 4.0); vec2 c = (q - 0.5) * vec2(1.43, 1.0); vec3 paper = vec3(0.62, 0.57, 0.46) * (0.86 + 0.2 * wvn(q * 9.0 + sd * 50.0));
  if (kd > 2.5) {
    float a = atan(c.y, c.x) + sd, r = length(c), t = abs(fract(a * 8.0 / 6.2832) - 0.5) * 2.0, R = 0.23 + 0.09 * smoothstep(0.45, 0.95, t), ink = max(hLine(r - R, 0.006), 0.7 * hLine(r - R - 0.03, 0.002)); ink = max(ink, 0.5 * hLine(r - R - 0.055, 0.002));
    vec2 g = abs(fract(c * 13.0) - 0.5); ink = max(ink, step(r, 0.17) * step(max(g.x, g.y), 0.33) * 0.55 * step(0.25, h12(floor(c * 13.0) + sd * 9.0))); float wave = c.y + 0.41 + 0.03 * sin(c.x * 6.0 + sd * 20.0);
    return mix(mix(paper, vec3(0.30, 0.38, 0.40), 1.0 - smoothstep(-0.004, 0.004, wave)), vec3(0.10, 0.07, 0.05), ink);
  }
  if (kd > 1.5) {
    vec2 o = c - vec2(-0.22, 0.0); float r = length(o), ink = max(max(hLine(r - 0.31, 0.005), hLine(r - 0.26, 0.003)), max(hLine(r - 0.06, 0.004), hLine(r - 0.03, 0.003))), a = abs(fract(atan(o.y, o.x) * 6.0 / 6.2832 + sd) - 0.5) * 6.2832 / 6.0 * r;
    ink = max(ink, step(0.06, r) * step(r, 0.26) * hLine(a - 0.022, 0.002)); ink = max(ink, 0.5 * max(hLine(o.x, 0.0012), hLine(o.y, 0.0012)) * step(max(abs(o.x), abs(o.y)), 0.38)); vec2 s = c - vec2(0.38, 0.0); ink = max(ink, step(abs(s.y), 0.31) * max(hLine(abs(s.x) - 0.07, 0.004), hLine(abs(s.x) - 0.02, 0.003))); ink = max(ink, step(abs(s.x), 0.07) * hLine(abs(s.y) - 0.31, 0.004));
    return mix(paper * vec3(1.02, 1.05, 1.1), vec3(0.07, 0.09, 0.14), ink * 0.85);
  }
  if (kd > 0.5) {
    vec2 m = vec2(c.x * (fract(sd * 31.0) < 0.5 ? 1.0 : -1.0), c.y); float w = min(abs(length(m - vec2(0.31, -0.17)) - 0.145), abs(length(m - vec2(-0.31, -0.17)) - 0.145)), b = min(hSeg(m, vec2(0.31, -0.17), vec2(0.2, 0.17)), min(hSeg(m, vec2(-0.02, -0.12), vec2(0.03, 0.02)) - 0.04, min(hSeg(m, vec2(0.0, 0.07), vec2(0.16, 0.1)) - 0.03, hSeg(m, vec2(-0.31, 0.03), vec2(-0.08, 0.05)) - 0.012))); b = min(b, min(hSeg(m, vec2(0.2, 0.17), vec2(0.1, 0.19)), min(hSeg(m, vec2(-0.31, -0.17), vec2(-0.05, -0.15)), hSeg(m, vec2(-0.31, -0.17), vec2(-0.2, 0.03)))));
    float body = max(1.0 - smoothstep(0.018, 0.024, w), 1.0 - smoothstep(0.014, 0.02, b)), back = 0.46 + 0.2 * q.y + 0.12 * wvn(q * 3.0 + sd * 40.0) - 0.16 * (1.0 - smoothstep(0.16, 0.2, q.y)); float g = mix(back, 0.05 + 0.1 * wvn(q * 60.0), body);
    return vec3(g, g * 0.95, g * 0.85) * (0.92 + 0.12 * wvn(q * 90.0));
  }
  float sky = 0.42 + 0.3 * q.y + 0.1 * wvn(q * vec2(4.0, 7.0) + sd * 30.0), top = 0.36 + 0.22 * floor(4.0 * h12(vec2(floor(q.x * 7.0), sd * 17.0))) / 4.0, g = q.y > top ? sky : 0.1 + 0.24 * h12(floor(q * vec2(26.0, 18.0)) + sd * 60.0);
  if (q.y < 0.24) g = 0.3 - 0.18 * smoothstep(0.1, 0.0, abs(q.x - 0.5 - (q.y - 0.1) * (sd - 0.5) * 3.0)) + 0.08 * wvn(q * 40.0);
  return vec3(g, g * 0.97, g * 0.9) * (0.92 + 0.12 * wvn(q * 90.0));
}
float hBand(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
`;

function hallMaterial() {
  const pl = fortPhoto('fort_plaster', false), br = fortPhoto('fort_brick', false);
  const m = std({ roughness: 0.9, metalness: 0 }, 'fort-hall', s => {
    Object.assign(s.uniforms, { tPl: { value: pl.map }, tPlN: { value: pl.normalMap }, tBr: { value: br.map }, tBrN: { value: br.normalMap }, uNight: U.night });
    const vary = 'varying vec4 vH0; varying vec4 vH1; varying vec3 vLamp; varying vec4 vRm; varying vec4 vRm2; varying vec3 vWp;\n';
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint; attribute vec3 aLamp; attribute vec4 aRm; attribute vec4 aRm2;\n' + vary +
      s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp = terrWorld.xyz; vLamp = aLamp; vRm = aRm; vRm2 = aRm2; vH0 = vec4(aUv, aInfo.xy); vH1 = vec4(pow(aTint, vec3(2.2)), aInfo.z);');
    s.fragmentShader = '#define RECEIVE_STREET_LAMPS false\nuniform sampler2D tPl, tPlN, tBr, tBrN; uniform float uNight;\n' + vary + SAMPLE_GLSL + WEAR_GLSL + SURF + s.fragmentShader.replace('#include <map_fragment>', `
      float kind = floor(vH0.z + 0.5), much = vH0.w / 255.0, near0 = vH1.w / 255.0, hRough = 0.92, hMetal = 0.0, brick = 0.0, plas = 0.0;
      vec2 p = vH0.xy; float fw = max(0.0004, max(length(dFdx(p)), length(dFdy(p)))); vec3 col = vH1.rgb, glowing = vec3(0.0);
      if (kind < 2.5) {
        vec3 a = texture2D(tPl, p / 3.2).rgb, b = texture2D(tPl, p / vec2(9.7, 8.3) + 0.21).rgb;
        if (kind > 1.5) { col *= (0.72 + 0.52 * a.r) * mix(0.93, 1.05, b.b); plas = 0.5; }
        else {
          vec3 k = texture2D(tBr, p / 2.9).rgb * vec3(2.42, 6.15, 9.3); float joint = dot(k, vec3(0.3, 0.4, 0.3)); brick = 1.0;
          if (kind > 0.5) col *= mix(k, vec3(joint), 0.45) * mix(0.72, 1.16, b.b) * mix(1.0, 0.8 + 0.4 * a.g, much);
          else {   // lime over the bricks: worn through on the edges, whole patches of it gone
            float bare = smoothstep(0.02 + fw, -0.05 - fw, 0.62 * b.b + 0.38 * a.g - 0.16 - 0.5 * much), thin = smoothstep(0.75, 0.2, a.r);
            vec3 raw = vec3(0.36, 0.19, 0.135) * mix(k, vec3(joint), 0.4); col *= (0.62 + 0.42 * joint) * (0.78 + 0.4 * a.r) * mix(vec3(0.94, 0.88, 0.78), vec3(1.0), b.g);
            col = mix(col, raw * 1.15, 0.75 * bare + 0.2 * thin * (1.0 - bare));
          }
        }
      } else if (kind < 3.5) {   // porcelain tiles, 1.2 × 0.6 m
        vec2 q = p / vec2(1.2, 0.6), c = floor(q), e = min(fract(q), 1.0 - fract(q)) * vec2(1.2, 0.6); float j = (1.0 - smoothstep(0.0015, 0.0035 + fw, min(e.x, e.y))) * (1.0 - smoothstep(0.02, 0.09, fw)), id = h12(c);
        float cloud = wvn(p * 2.1 + id * 40.0) * 0.6 + wvn(p * 7.0 + id * 9.0) * 0.4; col *= (0.8 + 0.3 * cloud) * (0.93 + 0.14 * id) * (1.0 - 0.5 * j); hRough = mix(0.30 + 0.2 * cloud, 0.8, j);
      } else if (kind < 4.5) { col = hWood(p, 2.2, 0.16, fw, col, 3.0); hRough = 0.42; }
      else if (kind < 5.5) { float n = 0.5 * wvn(p * 1.3) + 0.3 * wvn(p * 5.0) + 0.2 * wvn(p * 21.0); col *= 0.55 + 0.85 * n; col = mix(col, vec3(0.21, 0.09, 0.05), 0.24 * smoothstep(0.55, 0.8, 0.7 * wvn(p * 2.7 + 7.0) + 0.3 * wvn(p * 13.0))); }
      else if (kind < 6.5) { glowing = col * (1.5 + 2.2 * much); hRough = 0.6; }
      else if (kind < 7.5) hRough = max(0.08, much);
      else if (kind < 8.5) { col = hWood(p, 3.1, 0.19, fw, col, floor(much * 255.0)); hRough = 0.72; }
      else if (kind < 9.5) { col = hCanvas(p, much); hRough = 0.8; }
      else if (kind < 10.5) glowing = mix(vec3(0.75, 0.85, 1.0), vec3(0.012, 0.016, 0.028), uNight) * (0.6 + 0.8 * wvn(p * vec2(3.0, 40.0)));
      else if (kind < 11.5) {   // a wheel seen from its side: the tyre, the rim, the hub, the spokes, crossed; much: how thick the tyre, a tenth step: how many spokes
        float r = length(p), tw = 0.05 + 0.2 * much, w = fw * 1.2, n = much > 0.3 ? 9.0 : 14.0, ang = atan(p.y, p.x) / 6.2832; if (r > 1.0) discard;
        float tyre = step(1.0 - tw, r), rim = step(1.0 - tw - 0.07, r), hub = step(r, 0.09), sp = 0.0;
        for (int i = 0; i < 2; i++) { float t = fract((ang + (i == 0 ? 0.045 : -0.045) * (1.0 - r)) * n + 0.5 * float(i)) - 0.5; sp = max(sp, 1.0 - smoothstep(0.004, 0.005 + w, abs(t) * 6.2832 * r / n)); }
        if (max(max(rim, hub), sp) < 0.45) discard;
        col = tyre > 0.5 ? vec3(0.018) : rim > 0.5 ? col : vec3(0.42, 0.43, 0.44); hMetal = tyre > 0.5 ? 0.0 : 0.6; hRough = tyre > 0.5 ? 0.85 : 0.3;
      } else if (kind < 12.5) { col = hPhoto(p, much); hRough = 0.35; }
      else { hMetal = 0.85; hRough = max(0.12, much); }
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 hFlat = normal;
      if (brick + plas > 0.0) {
        vec3 nm = (brick > 0.5 ? texture2D(tBrN, p / 2.9).rgb * 2.0 - 1.0 : (texture2D(tPlN, p / 3.2).rgb * 2.0 - 1.0) * vec3(0.7, 0.7, 1.0)) * vec3(kind < 0.5 ? 0.75 : 1.15, kind < 0.5 ? 0.75 : 1.15, 1.0);
        vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(p), du2 = dFdy(p);
        vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1), tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
        float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12)); normal = normalize(normal + (nm.x * tT + nm.y * tB) * im * (1.0 - smoothstep(12.0, 45.0, length(vViewPosition))));
      }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.3;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowing;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      {
        vec4 ra = floor(vRm + 0.5), rb = floor(vRm2 + 0.5); vec2 q2 = ra.xy * 0.05; float ang = (ra.z * 256.0 + ra.w) / 65536.0 * 6.2831853, crown = rb.x / 40.0, spring = rb.y / 40.0, mode = floor(rb.w / 32.0), pitch = max(0.5, mod(rb.w, 32.0) / 8.0);
        vec2 share = vec2(floor(rb.z / 16.0), mod(rb.z, 16.0)) / 15.0, nb = vec2(cos(ang), sin(ang)), na = vec2(-nb.y, nb.x);   // (a, height, b) in the hall: a from wall to wall, b from window to window
        #define HALL_DIR(v) vec3(dot((v).xz, na), (v).y, dot((v).xz, nb))
        vec3 P = HALL_DIR(vWp - vLamp), N = HALL_DIR(inverseTransformDirection(normal, viewMatrix)), N0 = HALL_DIR(inverseTransformDirection(hFlat, viewMatrix)), V = HALL_DIR(normalize(cameraPosition - vWp)), R = reflect(-V, N);
        float day = 0.0, out1 = 0.0;
        for (int i = 0; i < 2; i++) {
          float sd = i == 0 ? -1.0 : 1.0, sh = i == 0 ? share.x : share.y; if (sh < 0.02) continue;
          vec3 L = vec3(clamp(P.x, -1.8, 1.8), clamp(P.y, 0.8, 2.6), sd * q2.y) - P; float d2 = dot(L, L); L *= inversesqrt(d2 + 1e-3);
          day += sh * (0.22 + 0.78 * max(dot(N, L), 0.0)) * smoothstep(0.0, 0.5, abs(L.z)) * 8.0 / (d2 + 8.0);
          float t = (sd * q2.y - P.z) / R.z;
          if (t > 0.0) { vec2 h = P.xy + R.xy * t; float w = 0.03 + (0.03 + 0.22 * hRough) * min(t, 6.0) * 0.5; out1 += sh * hBand(h.y, 0.8, 2.6, w) * max(hBand(h.x, -0.45, 0.45, w), hBand(abs(h.x), 1.2, 1.75, w)); }
        }
        // the corners: under the springing, over the floor, along the walls
        float ao = (1.0 - 0.30 * exp(-max(P.y, 0.0) / 0.22) * (1.0 - abs(N0.y))) * (1.0 - 0.22 * exp(-max(q2.x - abs(P.x), 0.0) / 0.3) * abs(N0.y)) * (1.0 - 0.25 * exp(-max(q2.y - abs(P.z), 0.0) / 0.35) * (1.0 - abs(N0.z)));
        vec3 ind = reflectedLight.indirectDiffuse; ind = mix(ind, vec3(dot(ind, vec3(0.3333))), 0.45) * (1.0 + 0.6 * max(-N.y, 0.0));
        reflectedLight.indirectDiffuse = ind * (0.26 + 0.06 * (share.x + share.y) + 1.35 * day) * ao + material.diffuseColor * vec3(0.11, 0.095, 0.08) * (1.0 - uNight) * ao;
        reflectedLight.indirectSpecular *= mix(0.07, 1.5, min(out1, 1.0));
        // the map of the sun's shadows leaks along the foot of a wall and where two walls meet
        { vec3 gap = vec3(q2.x - abs(P.x), P.y, q2.y - abs(P.z)); gap = mix(gap, vec3(9.0), step(vec3(0.7), abs(N0))); if (gap.z > -0.02 && gap.x > -0.02) reflectedLight.directDiffuse *= smoothstep(0.02, 0.14, min(gap.x, min(gap.y, gap.z))); }
        #if !defined(USE_SHADOWMAP) || NUM_SUN_LIGHT_SHADOWS == 0
          reflectedLight.directDiffuse *= 0.05; reflectedLight.directSpecular *= 0.05;   // nothing keeps the sun out of the hall
        #endif
        vec3 tone = mode > 2.5 ? vec3(1.0, 0.70, 0.42) : mode > 1.5 ? vec3(1.0, 0.92, 0.82) : vec3(1.0, 0.86, 0.70), E = tone * near0 * near0 * 5.0; float gloss = 0.0;
        if (mode > 0.5) {
          float k0 = floor(P.z / pitch + 0.5), shine = exp2(10.0 * (1.0 - hRough)) + 1.0;
          for (int i = -1; i <= 1; i++) {
            float z = (k0 + float(i)) * pitch; if (abs(z) > q2.y - 1.2) continue;
            vec3 L = vec3(0.0, crown - (mode > 2.5 ? 1.05 : 0.5), z) - P; float d2 = dot(L, L); L *= inversesqrt(d2 + 1e-3); float nl = max(dot(N, L), 0.0), sg = P.x < 0.0 ? -1.0 : 1.0;
            vec3 aim = normalize(vec3(sg * q2.x, 1.35 - crown + 0.5, 0.0)); float cone = mode > 2.5 ? 1.0 : mode > 1.5 ? smoothstep(0.62, 0.93, dot(-L, aim)) : smoothstep(0.80, 0.965, dot(-L, aim));
            E += tone * nl * cone * (mode > 2.5 ? 6.5 : mode > 1.5 ? 17.0 : 24.0) / (d2 + 1.0);
            gloss += nl * pow(max(dot(N, normalize(L + V)), 0.0), shine) * shine * (0.15 + 0.85 * cone) / (d2 + 1.0);
          }
          E += tone * (mode > 2.5 ? 0.22 : mode > 1.5 ? 0.62 : 0.34) * (0.75 + 0.25 * N.y * (P.y > 2.0 ? -1.0 : 1.0)) * ao;
          reflectedLight.directSpecular += tone * gloss * 0.7 * mix(vec3(0.04), diffuseColor.rgb, hMetal);
        }
        reflectedLight.directDiffuse += E * mix(1.15, 0.8, uNight) * material.diffuseColor * mix(1.0, ao, 0.5);
      }`);
  });
  m.extensions = { derivatives: true }; return m;
}

export { HALL, LAMPS, SURF, hallMaterial };
