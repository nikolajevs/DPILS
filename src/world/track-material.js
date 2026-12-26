import * as THREE from 'three';
import { LITE } from '../render/device.js';
import { MACRO_GLSL, SAMPLE_GLSL, std } from '../render/materials.js';
import { metalSky } from '../render/metal.js';
import { noCity } from '../render/renderer.js';
import { loadInto, macroTex, mkCanvas, toTex } from '../render/textures.js';
import { wetGround, wetUniforms } from '../render/wet.js';
import { NO_LIFT, SLOPE_ATTR } from '../render/world-space.js';

/* ---------- the materials of the tracks (src/world/tracks.js) ----------
   bed      the stone of the railway and the pavers of the tram beds: a layer of the ground, opaque
   strip    what lies along a track on top of it: the sleepers as they look from afar, earth and stone between the grass,
            rust and oil, the grooves in asphalt; a transparent layer over the ground and the asphalt
   rail     the rails
   sleeper  the sleepers near the eye with their plates and the loose stones round them (src/world/track-models.js) */
const PITCH = 0.6;    // from one sleeper to the next, metres
const TRACK_U = { uSleepR: { value: 0 } };   // how far from the eye the sleepers stand as models; the painted ones take over there
let stone = null;
function stoneTex() {
  if (stone) return stone;
  const flat = (r, g, b) => { const cv = mkCanvas(4, 4), c = cv.getContext('2d'); c.fillStyle = `rgb(${r},${g},${b})`; c.fillRect(0, 0, 4, 4); return cv; };
  stone = { map: loadInto('textures/ballast.webp', toTex(flat(100, 96, 92), true, true)), nrm: loadInto('textures/ballast_n.webp', toTex(flat(128, 128, 163), false, true)) };
  return stone;
}
const uniforms = s => { const t = stoneTex(); Object.assign(s.uniforms, TRACK_U, { uStone: { value: t.map }, uStoneN: { value: t.nrm }, uMacro: { value: macroTex() } }); };

/* The crushed stone at p (metres): its colour, its slope and height. Two turned copies of the picture, one or the other by
   the noise, so that it does not repeat; near the eye the gaps between the stones shift with the view. */
const STONE_GLSL = `
uniform sampler2D uStone; uniform sampler2D uStoneN;
struct Stone { vec3 c; vec2 n; float h; };
Stone stoneAt(vec2 p, vec3 ray, float d, float pick) {
  vec2 qa = p * 0.625, qb = mat2(0.788, 0.616, -0.616, 0.788) * p * 0.625 + 0.37;
  vec2 ax = dFdx(qa), ay = dFdy(qa), bx = dFdx(qb), by = dFdy(qb); Stone s;
  float m = smoothstep(0.42, 0.58, pick);
#if ${LITE ? 0 : 1}
  if (d < 14.0) {   // one step towards the eye by the height of the stone
    float h0 = mix(ATLAS(uStoneN, qa, ax, ay).b, ATLAS(uStoneN, qb, bx, by).b, m); vec2 sh = ray.xz / max(-ray.y, 0.3) * (h0 - 0.75) * 0.045 * (1.0 - smoothstep(8.0, 14.0, d));
    qa -= sh * 0.625; qb -= mat2(0.788, 0.616, -0.616, 0.788) * sh * 0.625;
  }
#endif
  s.c = mix(ATLAS(uStone, qa, ax, ay).rgb, ATLAS(uStone, qb, bx, by).rgb, m); s.h = 0.64; s.n = vec2(0.0);
  if (d < 90.0) {
    vec3 na = ATLAS(uStoneN, qa, ax, ay).rgb, nb = ATLAS(uStoneN, qb, bx, by).rgb; na.xy = na.xy * 2.0 - 1.0; nb.xy = (nb.xy * 2.0 - 1.0) * mat2(0.788, 0.616, -0.616, 0.788);
    vec3 n = mix(na, nb, m); s.n = n.xy * (1.0 - smoothstep(25.0, 90.0, d)); s.h = n.b;
  }
  return s;
}
// the share of a pixel fw wide covered by a band of half width w at the distance x from its middle
float band(float x, float w, float fw) { return clamp((w - abs(x)) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / fw); }
`;
const RAY = 'float dEye = length(vViewPosition);\n#ifdef USE_FOG\n vec3 ray = vFogRay / max(length(vFogRay), 1e-3);\n#else\n vec3 ray = vec3(0.0, -1.0, 0.0);\n#endif\n';
// the ground lies flat in its geometry: its normal is the smooth slope of the terrain
const SLOPE = `
#ifdef TERR_BAKED
vec3 objectNormal = vec3(aSlope.x, sqrt(max(0.0, 1.0 - dot(aSlope, aSlope))), aSlope.y);   // worked out once: src/world/bake.js
#else
vec2 tS = -terrSlope((modelMatrix * vec4(position, 1.0)).xz); vec3 objectNormal = normalize(vec3(tS.x, 1.0, tS.y));
#endif
`;

/* aT: metres along the track, metres across it (the right rail at +0.76), metres in from the edge of the bed, its kind:
   0 a main line, 1 a yard, 2 a spur (between two tracks it runs from the one to the other), 3 pavers. What grows in the stone, the blades of src/world/grass.js ask too. */
const WEED = `
float weedAt(vec2 p, float kind, float e) {   // 0 bare stone … 1 overgrown
  vec4 a = texture2D(uMacro, p * 0.021 + 0.13), b = texture2D(uMacro, p * 0.13);
  float n = mStr(a.g, b.r, 0.5) + 0.16 * (texture2D(uMacro, p * 0.71).g - 0.5), old = min(0.55 * kind, 0.1 + 0.45 * kind);
  return smoothstep(0.96 - 0.42 * old, 1.18 - 0.36 * old, n + 0.35 * (1.0 - smoothstep(0.1, 0.9, e)) * (0.4 + 0.6 * old));
}
`;
function bedMaterial() {
  const wet = wetGround('ballast');
  const m = std({ roughness: 0.95, metalness: 0, depthWrite: false }, 'ground-track-bed', s => {
    uniforms(s); wetUniforms(s);
    s.vertexShader = SLOPE_ATTR + 'attribute vec4 aT; varying vec4 vT; varying vec2 vWxz;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', SLOPE)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vWxz = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = 'varying vec4 vT; varying vec2 vWxz;\n' + SAMPLE_GLSL + MACRO_GLSL + STONE_GLSL + WEED + wet.pars + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${RAY} vec2 dN = vec2(0.0); float bRough = 0.95;
      vec4 mA = texture2D(uMacro, vWxz * 0.0103 + 0.31), mB = texture2D(uMacro, vWxz * 0.083);
      if (vT.w < 2.5) {
        Stone st = stoneAt(vWxz, ray, dEye, mB.r);
        // the edge: the stones thin out into the grass, one by one near the eye
        float thin = 1.0 - smoothstep(0.05, 0.6, vT.z);
        if (st.h * 0.62 + mB.b * 0.38 < thin * 1.05 - 0.02) discard;
        float yard = smoothstep(0.0, 1.0, vT.w);
        vec3 c = st.c * mix(vec3(1.9, 1.8, 1.66), vec3(1.22, 1.08, 0.93), yard);
        c *= mix(vec3(1.08, 1.02, 0.94), vec3(0.88, 0.86, 0.85), mA.g) * (0.84 + 0.32 * mB.g);
        float w = clamp(weedAt(vWxz, vT.w, vT.z) * (1.0 + 1.1 * (0.62 - st.h) * step(dEye, 90.0)), 0.0, 1.0), lum = dot(st.c, vec3(0.33));
        c = mix(c, vec3(0.085, 0.066, 0.043) * (0.6 + 2.0 * lum), smoothstep(0.0, 0.5, w) * 0.75);   // earth has gathered where it grows
        c = mix(c, vec3(0.095, 0.12, 0.042) * (0.7 + 1.6 * lum), smoothstep(0.35, 0.9, w) * 0.8);
        diffuseColor.rgb = c; dN = st.n * (1.0 - 0.6 * w);
      } else {   // the pavers: rows across the track, 10 x 20 cm, the row next to it half a stone aside; two red courses along the edge
        float edge = 1.0 - step(0.24, vT.z); vec2 q = mix(vec2(vT.y, vT.x), vec2(vT.x, vT.z + 0.04), edge) / vec2(0.2, 0.1);
        vec2 fw = fwidth(vec2(vT.y, vT.x)); float f = max(fw.x, fw.y) + 1e-5;
        q.x += 0.5 * mod(floor(q.y), 2.0); vec2 id = floor(q), r = (fract(q) - 0.5) * vec2(0.2, 0.1), g = vec2(0.1, 0.05) - abs(r);
        float h1 = h12(id + 3.1), h2 = h12(id * 1.7 + 11.0), near1 = 1.0 - smoothstep(0.03, 0.12, f);
        vec3 c = mix(vec3(0.34, 0.305, 0.243), vec3(0.27, 0.255, 0.23), h1 * near1 + 0.4 * (1.0 - near1));
        float red = mix(step(0.955, h2), 0.045, 1.0 - near1); c = mix(c, vec3(0.3, 0.135, 0.09), max(red, edge * 0.92) * 0.85);
        c *= mix(1.0, 0.84 + 0.3 * h12(id + 7.7), near1);
        c *= 0.8 + 0.36 * mB.g; c = mix(c, c * vec3(0.72, 0.7, 0.66), smoothstep(0.55, 0.95, mStr(mA.r, mB.r, 0.4)) * 0.8);
        float grain = h12(floor(vWxz * 260.0)); c *= 1.0 + (grain - 0.5) * 0.22 * (1.0 - smoothstep(0.002, 0.012, f));
        float joint = 1.0 - smoothstep(0.0015, 0.0045, min(g.x, g.y)), jf = 1.0 - smoothstep(0.012, 0.06, f), moss = smoothstep(0.6, 0.85, mStr(mB.b, mA.b, 0.4));
        c = mix(c, mix(vec3(0.075, 0.066, 0.05), vec3(0.06, 0.08, 0.026), moss), joint * jf * 0.85); c *= 1.0 - 0.09 * (1.0 - jf);
        c = mix(c, vec3(0.075, 0.095, 0.03), smoothstep(0.9, 1.0, mStr(mB.a, mB.b, 0.5)) * moss * 0.6);   // a tuft in the joints
        diffuseColor.rgb = c; dN = -sign(r) * (1.0 - smoothstep(0.0, 0.009, g)) * jf * 0.35; if (edge > 0.5) dN = dN.yx * 0.0; bRough = 0.88;
      }${wet.color}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = bRough;${wet.rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix) * vec3(dN.x, 0.0, dN.y) * 1.35);${wet.normal}`);
  });
  // for the grass (src/world/grass.js): a few weeds in the stone of the yards, none on the pavers
  m.userData.grows = { attrs: 'attribute vec4 aT;\n', vars: 'varying vec4 vT;\n', vert: '\nvT = aT;', uniforms: {}, pars: '', inOrder: true, late: WEED, look: [0.2, 0.55, 1, 0],
    colour: '\nif (vT.w < 2.5 && vT.z < 0.25) discard; green = vT.w < 2.5 ? smoothstep(0.45, 0.95, weedAt(vP.xz, vT.w, vT.z)) : 0.0; c = vec3(0.1, 0.125, 0.045);' };
  m.userData.slope = 'grid'; return m;
}

/* aT: metres along the track, metres across, how far the sleepers reach to the left and to the right (0: none here).
   aQ (bytes): how much of the ground is bare stone and earth, how well the sleepers show, wood 0 … concrete 1 (in asphalt
   1: the slabs of a level crossing), open 0 … pavers 0.5 … asphalt 1. aO: oil and rust */
const BARE = `
float bareAt(vec2 p, float u, float cov) {   // 1 bare earth and stone … 0 grass
  vec4 a = texture2D(uMacro, p * 0.047 + 0.4), b = texture2D(uMacro, p * 0.21);
  float rail = 1.0 - smoothstep(0.05, 0.24, abs(abs(u) - 0.76)), n = mStr(a.b, b.g, 0.5);
  return smoothstep(0.0, 0.22, n - 1.02 + cov * 1.1 + rail * 0.3) * (1.0 - smoothstep(1.05 + 0.3 * cov, 1.62, abs(u) + (b.r - 0.5) * 0.5));
}
`;
function stripMaterial() {
  const wet = wetGround('ballast');
  const m = std({ roughness: 0.92, metalness: 0, transparent: true, depthWrite: false }, 'track-strip', s => {
    uniforms(s); wetUniforms(s);
    s.vertexShader = SLOPE_ATTR + 'attribute vec4 aT; attribute vec4 aQ; attribute float aO; varying vec4 vT; varying vec4 vQ; varying float vO; varying vec2 vWxz;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', SLOPE)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vQ = aQ; vO = aO; vWxz = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = 'varying vec4 vT; varying vec4 vQ; varying float vO; varying vec2 vWxz; uniform float uSleepR;\n' + SAMPLE_GLSL + MACRO_GLSL + STONE_GLSL + BARE + `
      vec4 over(vec4 a, vec3 c, float k) { float o = k + a.a * (1.0 - k); return vec4(o > 0.0 ? (c * k + a.rgb * a.a * (1.0 - k)) / o : c, o); }   // c laid over a, straight alpha
      ` + wet.pars + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${RAY} vec2 dN = vec2(0.0); vec4 o = vec4(0.05, 0.045, 0.04, 0.0);
      float sM = vT.x, u = vT.y, au = abs(u), fs = fwidth(sM) + 1e-5, fu = fwidth(u) + 1e-5, side = abs(au - 0.76);
      vec4 mB = texture2D(uMacro, vWxz * 0.17), mC = texture2D(uMacro, vWxz * vec2(0.9, 0.9));
      float open = 1.0 - smoothstep(0.0, 0.35, vQ.w);
      if (vQ.x > 0.01 && open > 0.0) {   // earth and stone between the grass
        float k = bareAt(vWxz, u, vQ.x) * open; Stone st = stoneAt(vWxz, ray, dEye, mB.g); float lum = dot(st.c, vec3(0.33));
        vec3 soil = vec3(0.088, 0.067, 0.045) * (0.75 + 0.5 * mB.b + 0.9 * lum), gr = st.c * vec3(1.24, 1.12, 0.94);
        float g = smoothstep(0.38, 0.62, mStr(mB.r, mC.g, 0.35) + (vQ.x - 0.6) * 0.9);
        o = over(o, mix(soil, gr, g), smoothstep(0.25, 0.6, k * (0.55 + 0.7 * mix(0.6, st.h, g)))); dN = st.n * mix(0.35, 1.0, g) * k;
      }
      // rust falls beside the rails, grease and brake dust between them
      float rust = exp(-side * side * 55.0) * vO; o = over(o, vec3(0.105, 0.058, 0.032) * (0.7 + 0.6 * mB.g), rust * (0.3 + 0.45 * mB.r) * open);
      o = over(o, vec3(0.022, 0.02, 0.018), vO * open * (1.0 - smoothstep(0.1, 0.62, au)) * smoothstep(0.35, 0.8, mB.g) * 0.55);
      // the sleepers
      float len = vT.z + vT.w;
      if (vQ.y > 0.02 && len > 1.0) {
        float k = floor(sM / ${PITCH.toFixed(2)}), f = sM - (k + 0.5) * ${PITCH.toFixed(2)}, h = h12(vec2(k, 5.3)), con = smoothstep(0.4, 0.6, vQ.z), far = smoothstep(0.12, 0.42, fs);
        float hw = mix(0.124, 0.13 - 0.02 * smoothstep(0.5, 0.2, au), con), across = clamp((min(u + vT.z, vT.w - u)) / fu + 0.5, 0.0, 1.0);
        float shade = 1.0 - smoothstep(hw - 0.01, hw + 0.07, abs(f)), lies = across * open * vQ.y;
        o = over(o, vec3(0.012), lies * shade * (1.0 - far) * 0.6);
        float cover = mix(band(f, hw, fs), 2.0 * hw / ${PITCH.toFixed(2)}, far);
        vec3 c;
        if (con > 0.5) c = vec3(0.33, 0.322, 0.3) * (0.86 + 0.2 * h) * (0.84 + 0.3 * mB.b);
        else { float gr = wvn1(vec2(f * 70.0 + h * 90.0, u * 2.2)); c = mix(vec3(0.115, 0.09, 0.068), vec3(0.2, 0.172, 0.14), h * 0.65 + 0.35 * gr) * (0.72 + 0.5 * gr); }
        c = mix(c, vec3(0.13, 0.072, 0.04), exp(-side * side * 90.0) * 0.55);
        o = over(o, c, lies * cover * smoothstep(uSleepR - 9.0, uSleepR - 2.0, dEye));
        dN *= 1.0 - lies * cover;
      }
      // in asphalt and pavers: the groove for the flange inside of each rail, the dark seam that seals it
      float shut = smoothstep(0.3, 0.45, vQ.w);
      if (shut > 0.0) {
        float asp = smoothstep(0.6, 0.9, vQ.w), in1 = 0.76 - au, wob = (mC.r - 0.5) * 0.05 + (mB.b - 0.5) * 0.05, slab = shut * asp * smoothstep(0.4, 0.6, vQ.z);
        float sl = abs(fract(sM / 1.2) - 0.5) * 1.2, seam = max(clamp((sl - 0.594) / fs + 0.5, 0.0, 1.0) * min(1.0, 0.012 / fs), 0.0);   // slabs of 1.2 m between the rails and on both sides of them
        o = over(o, vec3(0.15, 0.148, 0.142) * (0.78 + 0.3 * mB.b + 0.2 * h12(vec2(floor(sM / 1.2 + 0.5), step(0.0, u) + 2.0 * step(0.76, au)))) * (1.0 - 0.75 * seam), slab * clamp((1.42 - au) / fu + 0.5, 0.0, 1.0));
        asp *= 1.0 - slab;
        o = over(o, vec3(0.02, 0.019, 0.018), shut * asp * (1.0 - smoothstep(0.075, 0.125, side + wob)) * 0.75);
        o = over(o, vec3(0.018, 0.017, 0.016), shut * asp * band(au - 1.28 - wob * 2.0, 0.012, fu) * 0.6);
        o = over(o, vec3(0.1, 0.06, 0.036), shut * (1.0 - asp) * (1.0 - smoothstep(0.04, 0.11, side)) * 0.6);
        o = over(o, vec3(0.008), shut * band(in1 - 0.06, 0.022, fu) * 0.92);
      }
      if (o.a < 0.004) discard;
      diffuseColor = o;${wet.color}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;${wet.rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix) * vec3(dN.x, 0.0, dN.y) * 1.35);${wet.normal}`)
      .replace('void main() {', 'float wvn1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }\nvoid main() {');
  });
  // the grass is thinner between the rails and gone where the ground is bare
  m.userData.grows = { attrs: 'attribute vec4 aT; attribute vec4 aQ;\n', vars: 'varying vec4 vT; varying vec4 vQ;\n', vert: '\nvT = aT; vQ = aQ;', uniforms: {}, pars: '', inOrder: true, late: BARE, look: [0, 0, 0, 0], colour: '',
    mow: `vQ.w > 0.2 ? smoothstep(1.3, 1.42, abs(vT.y)) : (1.0 - bareAt(vP.xz, vT.y, vQ.x)) * mix(0.42, 1.0, smoothstep(0.95, 1.6, abs(vT.y))) * smoothstep(0.045, 0.1, abs(abs(vT.y) - 0.76))
      * (1.0 - vQ.y * step(-vT.z, vT.y) * step(vT.y, vT.w) * (1.0 - smoothstep(0.1, 0.2, abs(fract(vT.x / ${PITCH.toFixed(2)}) - 0.5) * ${PITCH.toFixed(2)})))` };
  m.userData.slope = 'grid'; return m;
}

/* The rails. aR: metres along, the point of the profile (1 … 10, src/world/tracks.js PROFILE), how bright trains keep the
   head; the normal of a vertex is the way across the track. The faces of the profile get their normals here: ten
   points are enough for a foot, a web and a head with a rounded top. */
function railMaterial() {
  const m = std({ roughness: 0.6, metalness: 0 }, 'rail', s => {
    s.uniforms.uMacro = { value: macroTex() };
    s.vertexShader = 'attribute vec3 aR; varying vec3 vR; varying vec3 vAcross; varying vec2 vWxz;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aR; vAcross = normal; vWxz = transformed.xz;');
    s.fragmentShader = 'varying vec3 vR; varying vec3 vAcross; varying vec2 vWxz; uniform sampler2D uMacro;\n' + SAMPLE_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float rF = clamp(vR.y, 0.0, 10.999), rI = floor(rF), rT = fract(rF), rS = rI < 5.0 ? -1.0 : 1.0, rK = rI < 5.0 ? rI : 10.0 - rI; vec2 rN = rK < 0.5 ? vec2(1.0, 0.0) : rK < 1.5 ? vec2(0.35, 0.94) : rK < 2.5 ? vec2(1.0, 0.05) : rK < 3.5 ? vec2(0.5, -0.86) : vec2(0.98, 0.12);
      rN.x *= rS; float top = step(4.5, rK), x = rT * 2.0 - 1.0; if (top > 0.5) rN = normalize(vec2(x * x * x * 0.75, 1.0));
      vec4 mA = texture2D(uMacro, vWxz * 0.31), mB = texture2D(uMacro, vec2(vR.x * 0.8, vR.y * 0.09));
      float worn = top * (1.0 - smoothstep(0.55, 0.92, abs(x) + (mB.g - 0.5) * 0.16)) * vR.z;
      vec3 old = mix(vec3(0.092, 0.05, 0.03), vec3(0.16, 0.085, 0.045), mA.g) * (0.7 + 0.55 * mB.b); if (rK > 1.5 && rK < 3.5) old *= 0.62;
      // a joint every 25 m: the gap, the plates over the web and their bolts
      float jt = abs(mod(vR.x, 25.0) - 12.5), fj = fwidth(vR.x) + 1e-5, plate = step(1.5, rK) * step(rK, 2.5) * (1.0 - step(0.4, jt));
      old *= 1.0 + 0.5 * plate * (step(0.3, abs(fract(jt * 7.0) - 0.5)) - 0.35);
      float gap = clamp((0.006 - jt) / fj + 0.5, 0.0, 1.0) * min(1.0, 0.012 / fj); old *= 1.0 - 0.8 * gap; worn *= 1.0 - gap;
      diffuseColor.rgb = mix(old, vec3(0.55, 0.535, 0.51) * (0.86 + 0.2 * mB.r), worn);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.3 + 0.12 * mA.r, worn);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(0.0, 0.85, worn);')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize(mat3(viewMatrix) * vec3(vAcross.x * rN.x, rN.y, vAcross.z * rN.x));`);
  });
  m.userData.fine = 0.1;   // the thickness of a rail, metres: not drawn where that is nothing (src/render/batch.js THIN)
  return metalSky(m);
}

/* A sleeper with what lies on it. aS: how much of the height of the sleeper a vertex takes, its stuff (0 concrete, 1 wood,
   2 iron, 3 stone). An instance: iA — the middle x, z and the way across (unit); iB — the height of the ground at −1.5 and
   +1.5 m across, its slope along, a random number; iC — the reach to the left and to the right, the height of its top */
function sleeperMaterial() {
  return std({ vertexColors: true, roughness: 0.9, metalness: 0 }, 'sleeper' + NO_LIFT, s => {
    s.vertexShader = 'attribute vec2 aS; attribute vec4 iA; attribute vec4 iB; attribute vec3 iC; varying vec2 vS; varying vec4 vL;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `float turn = iB.w < 0.5 ? -1.0 : 1.0; vec2 iN = iA.zw, iT = vec2(-iN.y, iN.x);
        vec3 objectNormal = vec3(iN.x * normal.x * turn + iT.x * normal.z * turn, normal.y, iN.y * normal.x * turn + iT.y * normal.z * turn);`)
      .replace('#include <begin_vertex>', `vec3 lp = position; lp.xz *= turn; if (aS.y < 1.5) { if (lp.x > 1.0) lp.x += iC.y - 1.35; else if (lp.x < -1.0) lp.x -= iC.x - 1.35; }
        lp.y += aS.x * iC.z; vS = vec2(aS.y, iB.w); vL = vec4(lp, normal.y);
        vec3 transformed = vec3(iA.x + iN.x * lp.x + iT.x * lp.z, mix(iB.x, iB.y, (lp.x + 1.5) / 3.0) + iB.z * lp.z + lp.y, iA.y + iN.y * lp.x + iT.y * lp.z);`);
    noCity(s, 'NO_TERRAIN');   // the instances stand on the drawn ground, not on the heights under it
    s.fragmentShader = 'varying vec2 vS; varying vec4 vL;\n' + SAMPLE_GLSL + `float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float sR = 0.9, side = abs(abs(vL.x) - 0.76), px = length(fwidth(vL.xz)) + 1e-5, fine = 1.0 - smoothstep(0.004, 0.03, px);
      if (vS.x < 0.5) {   // concrete: pores, rain-washed edges, rust under the plates
        vec2 q = vL.xz + vL.y * 0.7; float n = sn(q * vec2(9.0, 14.0) + vS.y * 50.0) * 0.6 + sn(q * 41.0) * 0.4;
        diffuseColor.rgb = vec3(0.33, 0.322, 0.3) * (0.86 + 0.2 * vS.y) * (0.78 + 0.4 * n); diffuseColor.rgb *= 1.0 - 0.5 * step(0.9, sn(q * 130.0)) * fine;
      } else if (vS.x < 1.5) {   // wood: grain and long cracks, blacker where it was soaked in creosote, frayed at the ends
        float g = sn(vec2(vL.z * 70.0 + vS.y * 90.0, vL.x * 2.2)), g2 = sn(vec2(vL.z * 210.0 + vS.y * 40.0, vL.x * 5.0)), cr = smoothstep(0.8, 0.9, sn(vec2(vL.z * 46.0 + vS.y * 700.0, vL.x * 1.1 + vS.y * 9.0)));
        diffuseColor.rgb = mix(vec3(0.115, 0.09, 0.068), vec3(0.2, 0.172, 0.14), vS.y * 0.65 + 0.35 * g) * (0.72 + 0.5 * g) * mix(1.0, 0.75 + 0.5 * g2, fine); diffuseColor.rgb *= 1.0 - 0.75 * cr * fine;
        diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(-0.2, 0.5, vL.w);
      } else if (vS.x < 2.5) { diffuseColor.rgb = vColor.rgb * mix(vec3(0.6, 0.57, 0.53), vec3(1.25, 1.0, 0.82), sn(vL.xz * 60.0 + vS.y * 30.0)); sR = 0.75; }
      else diffuseColor.rgb = vColor.rgb * (0.38 + 0.36 * sn(vL.xz * 90.0 + vL.y * 70.0));
      if (vS.x < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.072, 0.04), exp(-side * side * 90.0) * 0.55);
      if (vS.x < 1.5) diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(-0.012, 0.02, vL.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sR;');
  });
}

export { PITCH, TRACK_U, bedMaterial, railMaterial, sleeperMaterial, stripMaterial };
