import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { U, hook } from './renderer.js';
import { PU } from './cityprobe.js';
import { GLASS_GLSL, MU, glassLights } from './mirror.js';
import { wetGround, wetUniforms } from './wet.js';
import { TOUCH } from './device.js';
import { macroTex } from './textures.js';

/* ---------- materials ---------- */
// vertex colours are given in sRGB: they are made linear as they are read. Since three.js r15x vColor is a vec4 and
// three-component colours take the 'vColor.rgb *= color' branch; a chunk that no longer matches is reported.
const SRGB_COLOR_VERTEX = (() => {
  const src = THREE.ShaderChunk.color_vertex, out = src
    .replace('vColor.rgb *= color;', 'vColor.rgb *= pow( color, vec3( 2.2 ) );')
    .replace('vColor *= color;', 'vColor *= vec4( pow( color.rgb, vec3( 2.2 ) ), color.a );');
  if (!out.includes('vColor.rgb *= pow( color')) console.warn('color_vertex changed: vertex colours are not made linear');
  return out;
})();
const SAMPLE_GLSL = `
#if __VERSION__ >= 300
#define ATLAS(t, uv, dx, dy) textureGrad(t, uv, dx, dy)
#else
#define ATLAS(t, uv, dx, dy) texture2D(t, uv)
#endif
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;
/* The weathering of walls and roofs: a smooth value noise of the hash above (no texture unit: the facades use all 16).
   wallWear: big faded and dirtier patches a few storeys across, and rain streaks — narrow across, long down — that fade
   out where a pixel grows wider than a streak (pxm: the size of a pixel in metres along the wall). m: metres along the
   wall and up it; sd: the seed of the building, so every house is weathered its own way. */
const WEAR_GLSL = `
float wvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 wallWear(vec3 col, vec2 m, float sd, float pxm) {
  float b = wvn(m * vec2(0.08, 0.11) + sd * 37.0) * 0.65 + wvn(m * vec2(0.25, 0.3) + sd * 11.0 + 5.0) * 0.35;
  col *= mix(vec3(1.04, 1.03, 1.02), vec3(0.85, 0.83, 0.79), smoothstep(0.35, 0.8, b));
  float amp = clamp(1.6 - pxm * 4.0, 0.0, 1.0);
  if (amp > 0.0) col *= 1.0 - 0.15 * smoothstep(0.6, 0.95, wvn(vec2(m.x * 2.2 + sd * 53.0, m.y * 0.16 + sd * 3.0))) * amp;
  return col;
}
`;
const allMats = [];
function std(opts, key, patch) {
  const m = hook(new THREE.MeshStandardMaterial(opts), key, s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', SRGB_COLOR_VERTEX); if (patch) patch(s); });
  allMats.push(m); return m;
}

function facadeMaterial() {
  const m = std({ roughness: 0.9, metalness: 0 }, 'facade', s => {
    s.uniforms.uAtlas = { value: STATE.facTex }; s.uniforms.uMask = { value: STATE.facMask }; s.uniforms.uPbr = { value: STATE.facPbr }; s.uniforms.uNrm = { value: STATE.facNrm }; s.uniforms.uNight = U.night; s.uniforms.uLit = U.lit; s.uniforms.uTime = U.time;
    Object.assign(s.uniforms, PU, MU);   // the city cubes and the mirror of the wall in view: the glass mirrors the street, not the filtered sky
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint; varying float vWy;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCellUv = aUv; vInfo = aInfo; vTint = pow(aTint, vec3(2.2)); vWy = (modelMatrix * vec4(transformed, 1.0)).y;');
    s.fragmentShader = 'uniform sampler2D uAtlas; uniform sampler2D uMask; uniform sampler2D uPbr; uniform sampler2D uNrm; uniform float uNight; uniform float uLit; uniform float uTime;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint; varying float vWy;\n' + SAMPLE_GLSL + WEAR_GLSL + GLASS_GLSL +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec2 dX = dFdx(vCellUv), dY = dFdy(vCellUv);
        // interpolated constants drift by an ulp, and the hashes below (the window cell, the lit column, the stairwell,
        // the bright fifth, the television) would turn that into speckle: whole columns of panes flickered pixel by pixel
        // like TV static where a hash sat on its threshold (the series round them the same way)
        vec3 inf = floor(vInfo + 0.5);
        float row = inf.x, sd = inf.y / 255.0, fl = inf.z;
        bool shopF = mod(fl, 2.0) > 0.5, blank = fl > 1.5;
        vec2 cell = floor(vCellUv), f = fract(vCellUv);
        float hc = h12(cell + sd * 97.0);
        float col = 0.0;
        if (row < 1.5) col = floor(sd * 2.999);
        else if (row < 3.5) { col = hc < 0.2 + sd * 0.55 ? 2.0 : 0.0; if (row > 2.5 && sd < 0.3 && col < 1.0) col = 1.0; if (row < 2.5 && hc > 0.9) col = 1.0; }
        else if (row < 4.5) col = sd < 0.55 ? 0.0 : (sd < 0.85 ? 1.0 : 2.0);
        else if (row < 5.5) col = hc < 0.25 ? 2.0 : (sd < 0.5 ? 0.0 : 1.0);
        else if (row < 6.5) col = sd < 0.45 ? 0.0 : (sd < 0.75 ? 2.0 : 1.0);
        else col = hc < 0.15 ? 1.0 : 0.0;
        if (cell.y < 0.5) {
          if (shopF && row < 4.5) col = 3.0;
          else if (row > 4.5 && row < 5.5 && hc > 0.86) col = 3.0;
          else if (row > 5.5 && row < 6.5 && hc > 0.8) col = 3.0;
          else if (row > 6.5) col = sd > 0.6 ? 2.0 : (hc > 0.82 ? 3.0 : col);
        }
        vec2 sc = vec2(1.0);
        if (blank) { col = (row > 4.5 && row < 5.5) ? 2.0 : 0.0; f.x = 0.04 + fract(vCellUv.x * 4.0) * 0.12; sc.x = 0.48; }
        if (row > 5.5 && row < 6.5 && blank) col = 1.0;
        vec2 auv = (vec2(col, 7.0 - row) + clamp(f, 0.003, 0.997)) * vec2(0.25, 0.125);
        vec2 gx = dX * sc * vec2(0.25, 0.125), gy = dY * sc * vec2(0.25, 0.125);
        vec3 tcol = pow(ATLAS(uAtlas, auv, gx, gy).rgb, vec3(2.2));
        vec4 fm = ATLAS(uMask, auv, gx, gy);
        vec4 pb = ATLAS(uPbr, auv, gx, gy);   // R roughness, G metalness, B height, A occlusion (src/render/textures.js)
        float hc2 = h12(cell * 1.7 + sd * 31.0 + 3.0);
        tcol = mix(tcol, tcol * (0.7 + 0.6 * hc2) + vec3(0.02, 0.015, 0.0) * step(0.7, hc2), fm.g);
        diffuseColor.rgb = tcol * mix(vec3(1.0), vTint, fm.r);
        // weathered patches and rain streaks on the wall (bays ≈ 3.4 m, storeys ≈ 3 m), not on the glass
        diffuseColor.rgb = mix(diffuseColor.rgb, wallWear(diffuseColor.rgb, vCellUv * vec2(3.4, 3.0), sd, length(vec2(dX.x, dY.x)) * 3.4), fm.r * (1.0 - fm.g));
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 2.4, vWy));
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(pb.r, 0.06, fm.g);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pb.g * (1.0 - fm.g);')
        // the glass: the sky, the city cubes where they reach, the houses round the eye, the mirror of the wall in view;
        // each sash of a window turned its own way, a shop window never open (src/render/mirror.js)
        .replace('#include <lights_fragment_maps>', glassLights('fm.g', 'paneTilt(cell + sd * 97.0 + vec2(step(0.5, f.x) * 0.5, 0.0), col > 2.5 ? 0.0 : 1.0)'))
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {   // the baked tangent-space normal map (Sobel of the PBR height + the micro-grain of the material, see
            // bakeNormals): one fetch, laid on a tangent frame taken from the wall's uv; none on glass, fading out
            // with distance (the mip chain flattens the grain on its own as well)
          vec3 nm = ATLAS(uNrm, auv, gx, gy).rgb * 2.0 - 1.0;
          vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(vCellUv), du2 = dFdy(vCellUv);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
          float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12));
          float bw = (1.0 - step(0.1, fm.g)) * (blank ? 0.0 : 1.0) * (1.0 - smoothstep(15.0, 80.0, length(vViewPosition)));
          normal = normalize(normal + (nm.x * tT + nm.y * tB) * im * bw);
        }`).replace('#include <emissivemap_fragment>', `
        // the evening reads in columns and floors, not random cells: a column with the curtains drawn stays dark,
        // a floor gone to bed dims, the stairwell column of some houses is lit whole; uLit is the share of lit windows
        // of the time of day (it was set but never used).
        float hcol = h12(vec2(cell.x, 0.0) + sd * 57.0 + 11.0);
        float hfl = h12(vec2(0.0, cell.y) + sd * 71.0 + 23.0);
        float hw = h12(cell + sd * 13.1 + 5.0);
        float p = uLit * (hcol < 0.18 ? 0.12 : 1.0) * (hfl < 0.14 ? 0.25 : 1.0);
        float stair = step(0.86, hcol);
        float lit = max(step(1.0 - p, hw), stair);
        vec3 lc = mix(vec3(1.0, 0.68, 0.36), vec3(0.74, 0.83, 1.0), stair * 0.6);
        // only the brightest fifth of the lit windows crosses the bloom threshold of the evening: the halo sits on
        // single windows, not on the whole facade (the rest stays below it, see TIMES.thresh in lighting.js)
        float bright = 1.0 + hc2 * 0.5 + step(0.78, hc2) * 2.2;
        vec3 emit = lc * bright * lit;
        emit += lc * 0.25 * smoothstep(1.0 - p - 0.1, 1.0 - p, hw) * (1.0 - lit);   // a dim glow behind a drawn curtain
        // a rare television behind the curtain of a dark room: a faint cold glow breathing slowly and smoothly, each
        // window on its own phase. (the old hard 2.5 Hz hash steps on 6% of ALL cells, lit or dark, peaked above the
        // bloom threshold and read as TV static with pulsing halos across whole facades)
        float tv = step(0.985, hc2) * (1.0 - lit);
        float ft = uTime * 0.5 + cell.x * 1.7 + cell.y * 2.3;
        float f0 = h12(vec2(floor(ft), cell.x * 3.1 + cell.y * 7.7) + sd);
        float f1 = h12(vec2(floor(ft) + 1.0, cell.x * 3.1 + cell.y * 7.7) + sd);
        float flick = 0.8 + 0.25 * mix(f0, f1, smoothstep(0.0, 1.0, fract(ft)));
        emit += vec3(0.5, 0.66, 0.95) * tv * flick * 0.6;   // peaks at 0.6: under the night bloom threshold of 1.1
        totalEmissiveRadiance += fm.g * uNight * emit;
      `).replace('#include <aomap_fragment>', `
        float aoF = mix(1.0, pb.a, 0.9);   // the crevices baked from the height take less indirect light
        reflectedLight.indirectDiffuse *= aoF;
        // the sun on a pane lights the room behind it, not the glass: a sunlit window is hardly lighter than one in the
        // shade, and what it mirrors reads over the room (the colour of the glass in the atlas is that room)
        reflectedLight.directDiffuse *= 1.0 - 0.7 * fm.g;
#if defined( USE_ENVMAP ) && defined( STANDARD )
        float dotNVao = saturate( dot( geometryNormal, geometryViewDir ) );
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVao, aoF, material.roughness );
#endif
      `);
  });
  m.extensions = { derivatives: true }; return m;
}
function roofMaterial() {
  const m = std({ roughness: 0.85, metalness: 0 }, 'roof', s => {
    s.uniforms.uAtlas = { value: STATE.roofTex };
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCellUv = aUv; vInfo = aInfo; vTint = pow(aTint, vec3(2.2));');
    s.fragmentShader = 'uniform sampler2D uAtlas;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint;\n' + SAMPLE_GLSL + WEAR_GLSL +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec2 dX = dFdx(vCellUv), dY = dFdy(vCellUv);
        vec3 inf = floor(vInfo + 0.5);   // interpolated constants drift by an ulp: 3.9999 would take another tile
        float mt = inf.x; vec2 f = fract(vCellUv);
        vec2 auv = (vec2(mod(mt, 4.0), 1.0 - floor(mt / 4.0)) + clamp(f, 0.003, 0.997)) * vec2(0.25, 0.5);
        vec3 tcol = pow(ATLAS(uAtlas, auv, dX * vec2(0.25, 0.5), dY * vec2(0.25, 0.5)).rgb, vec3(2.2));
        // smooth stains instead of 6 m squares of brightness: big patches, darker water marks, and moss on the old
        // slate, clay and wooden roofs (the tiles are 3 m: rm in metres)
        vec2 rm = vCellUv * 3.0;
        float rb = wvn(rm * 0.06 + inf.y * 0.37) * 0.6 + wvn(rm * 0.19 + inf.y * 0.11 + 7.0) * 0.4;
        float stn = smoothstep(0.58, 0.88, wvn(rm * 0.33 + inf.y * 0.53 + 3.0));
        diffuseColor.rgb = tcol * vTint * (0.86 + 0.26 * rb) * (1.0 - 0.16 * stn);
        float moss = (abs(mt - 1.0) < 0.5 || abs(mt - 3.0) < 0.5 || abs(mt - 7.0) < 0.5) ? smoothstep(0.62, 0.9, wvn(rm * 0.21 + inf.y * 0.71 + 11.0)) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.07, 0.03) * (0.8 + 0.4 * rb), moss * 0.45);
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vInfo.z / 255.0;');
  });
  m.extensions = { derivatives: true }; return m;
}
const RELIEF = 0.05;   // depth of the ground relief in metres at colour amount 1
const NRM_K = 2.0;    // how strongly the scanned normal map of a detail photograph (the asphalt) tilts the light
/* Hex tiling (Mikkelsen, «Practical Real-Time Hex-Tiling», JCGT 2022, after Heitz & Neyret 2018): the plane is cut into
   hexagons, each shows the photograph shifted and turned at random, and the three hexagons round a point blend at their
   rims, weighted toward the brighter grain so the seams keep their contrast. A photograph of a few metres then never
   shows a grid of repeats. Three reads instead of one, with the derivatives of the turned coordinates (no seams of the
   mipmaps). The normal map is read through the same hexagons and turned back into the world. One arithmetic hash per
   hexagon gives its shift and its angle (no sine hashes), the falloff power is multiplied out. */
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
float hexGrey(sampler2D t, HexT h, vec2 dx, vec2 dy, out vec3 W) {
  vec3 g = vec3(ATLAS(t, h.uv1, h.r1 * dx, h.r1 * dy).r, ATLAS(t, h.uv2, h.r2 * dx, h.r2 * dy).r, ATLAS(t, h.uv3, h.r3 * dx, h.r3 * dy).r);
  vec3 w2 = h.w * h.w; W = mix(vec3(1.0), g, 0.6) * w2 * w2 * w2 * h.w; W /= W.x + W.y + W.z;   // falloff power 7
  return dot(W, g);
}
vec2 hexNormal(sampler2D t, HexT h, vec2 dx, vec2 dy, vec3 W) {   // the slope of the normal map along the plane's own axes
  return W.x * (transpose(h.r1) * (ATLAS(t, h.uv1, h.r1 * dx, h.r1 * dy).xy * 2.0 - 1.0))
       + W.y * (transpose(h.r2) * (ATLAS(t, h.uv2, h.r2 * dx, h.r2 * dy).xy * 2.0 - 1.0))
       + W.z * (transpose(h.r3) * (ATLAS(t, h.uv3, h.r3 * dx, h.r3 * dy).xy * 2.0 - 1.0));
}
`;
/* The macro field of the ground: one colour per area and a photograph of a few metres made every lawn, yard and forest
   one even green, the same from the eye and from the air. A field of tileable noise in world metres (macroTex, src/render/textures.js:
   four even-spread channels, read at three scales turned against each other so nothing repeats within a kilometre)
   now varies the ground the way each kind of it varies (grp):
   0 grass — dry straw-coloured stretches over tens of metres, deep green damp ones, brighter and darker clumps, a few
     bare spots of earth; 3 a yard — the same, drier, with more trodden earth; 1 forest floor — needles and leaves over
     moss; 2 fields and allotments — crops, stubble and ploughed earth in big patches; 4 industrial ground — gravel,
     oily earth, weeds; 5 sand — damp hollows; 6 a pitch — hardly anything; 7 asphalt — older lighter and newer darker
     stretches; 8 paving — weathered patches; 9 earth and gravel.
   The earth that shows through takes the luminance of the colour it replaces, so the time of day and the tint of the
   area hold. The field is smooth and organic (no grid, no tiles); a touch screen skips the widest scale (2 reads, not 3).
   The land of the city brings its kind per vertex (aGrp, src/world/ground.js); other materials by their key (macroOf). */
const MACRO_GLSL = `
uniform sampler2D uMacro;
// two even-spread noises mixed (w: the share of b), stretched back to about the spread of one: a mix of two is narrower
// and its thresholds would rarely be crossed
float mStr(float a, float b, float w) { return clamp((mix(a, b, w) - 0.5) * inversesqrt(w * w + (1.0 - w) * (1.0 - w)) + 0.5, 0.0, 1.0); }
vec3 groundMacro(vec3 c, vec2 w, float grp, float dt) {
  vec4 s1 = texture2D(uMacro, w * 0.00288);
  vec4 s2 = texture2D(uMacro, mat2(0.866, 0.5, -0.5, 0.866) * w * 0.0103 + 0.31);
#if ${TOUCH ? 0 : 1}
  vec4 s3 = texture2D(uMacro, mat2(0.342, 0.94, -0.94, 0.342) * w * 0.00076 + 0.7);
  float big = mStr(s1.r, s3.g, 0.45);
#else
  float big = s1.r;
#endif
  float mid = mStr(s1.g, s2.r, 0.5), small = mStr(s1.b, s2.g, 0.6), fine = mStr(s2.b, s2.a, 0.4);
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 soil = vec3(1.45, 0.97, 0.52) * L * mix(1.0, dt, 0.7);
  if (grp < 0.5 || (grp > 2.5 && grp < 3.5)) {
    float yard = step(2.5, grp);
    float dry = max(smoothstep(0.5, 0.9, mStr(big, small, 0.25)), 0.6 * smoothstep(0.62, 0.9, small));
    float lush = smoothstep(0.55, 0.92, 1.0 - mStr(big, mid, 0.4));
    c *= mix(vec3(1.0), vec3(1.36, 1.14, 0.56), dry * (0.8 + 0.2 * yard));
    c *= mix(vec3(1.0), vec3(0.74, 0.96, 0.66), lush * 0.85);
    c *= mix(vec3(1.06, 1.03, 0.86), vec3(0.94, 0.98, 1.1), mid);   // yellower and bluer greens, clump by clump
    c *= (0.8 + 0.4 * mid) * (0.86 + 0.28 * fine);
    float bare = smoothstep(0.85 - 0.1 * yard, 0.95 - 0.08 * yard, mStr(small, fine, 0.45));
    c = mix(c, soil, bare * (0.6 + 0.3 * yard));
  } else if (grp < 1.5) {
    float litter = smoothstep(0.35, 0.8, mStr(mid, fine, 0.4));
    c = mix(c * vec3(0.82, 1.03, 0.76), vec3(1.5, 1.05, 0.6) * L * mix(1.0, dt, 0.6), litter * 0.8);
    c *= 0.78 + 0.4 * big;
  } else if (grp < 2.5) {
    float st = smoothstep(0.35, 0.7, big), pl = smoothstep(0.6, 0.8, mid);
    c = mix(c * vec3(0.78, 1.06, 0.66), c * vec3(1.28, 1.1, 0.72), st);
    c = mix(c, soil * 0.85, pl * 0.75);
    c *= 0.86 + 0.28 * small;
  } else if (grp < 4.5) {
    float weed = smoothstep(0.55, 0.85, mStr(mid, small, 0.4)), oil = smoothstep(0.78, 0.94, mStr(small, fine, 0.5));
    c *= 0.84 + 0.32 * big;
    c = mix(c, vec3(0.72, 1.18, 0.46) * L, weed * 0.65);
    c *= 1.0 - 0.35 * oil;
  } else if (grp < 5.5) {
    c *= (0.86 + 0.26 * mid) * (1.0 - 0.18 * smoothstep(0.75, 0.92, small));
  } else if (grp < 6.5) {
    c *= 0.95 + 0.1 * small;
  } else if (grp < 7.5) {
    c *= (0.88 + 0.24 * mStr(big, mid, 0.5)) * (0.96 + 0.08 * fine);
  } else if (grp < 8.5) {
    c *= (0.88 + 0.22 * mid) * (1.0 - 0.12 * smoothstep(0.7, 0.92, small));
  } else {
    c *= (0.84 + 0.32 * mid) * (0.94 + 0.12 * fine);
  }
  return c;
}
`;
// the kind of ground of a material key (the land of the city: per vertex, vGrp); -1: no macro field (the markings)
const macroOf = key => key === 'land' ? 'vGrp' : /pitch/.test(key) ? 6 : /lawn|base/.test(key) ? 0 : /asph|deck/.test(key) ? 7
  : /pave|esplanade/.test(key) ? 8 : /sand/.test(key) ? 5 : /dirt|ground|track|ballast/.test(key) ? 9 : -1;
/* The ground is dry and matte: the grain of the detail varies the roughness slightly, nothing more. The damp asphalt
   patches that mirrored the lamps and the sky are gone — at eye level their sheen shimmered and hid the far players.
   Wet it is only beyond the wall of the storm, where it rains (src/render/wet.js).
   A detail photograph with a scanned normal map (tex.userData.nrm: the asphalt, src/render/textures.js detailTex) tilts
   the light by it instead of the bump guessed from the grey; with tex.userData.hex it is laid in hexagons (HEX_GLSL) — on
   a computer only: a touch screen reads it once, as before. */
function groundMaterial(tex, scale, amt, key, extra = '') {   // extra: GLSL that may change diffuseColor at the world point vWxz
  const wet = wetGround(key), nrm = amt > 0 && tex.userData.nrm, hex = !!(nrm && tex.userData.hex && !TOUCH), sc = scale.toFixed(4);
  const grp = macroOf(key), mac = grp === -1 ? '' : `\n      diffuseColor.rgb = groundMacro(diffuseColor.rgb, vWxz, ${typeof grp === 'number' ? grp.toFixed(1) : grp}, dt);`;
  // the land of the city brings its kind per vertex (0…9, normalised bytes); a mesh of it without one reads 0, grass —
  // and whatever else a stray generic attribute value says is taken for grass as well
  const grpV = grp === 'vGrp' ? ['attribute float aGrp; varying float vGrp;\n', '\nvGrp = floor(aGrp * 255.0 + 0.5); if (vGrp > 9.5) vGrp = 0.0;', 'varying float vGrp;\n'] : ['', '', ''];
  // the normal map is read only where it still tilts the light (it fades out from 20 to 90 m)
  const detail = hex ? `
      vec2 hq = vWxz * ${sc}, hdx = dFdx(hq), hdy = dFdy(hq); HexT ht = hexTiles(hq); vec3 hW;
      float dt = hexGrey(uDetail, ht, hdx, hdy, hW) * 2.0;
      float nFade = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition)); vec2 dN = vec2(0.0);
      if (nFade > 0.0) dN = hexNormal(uDetailN, ht, hdx, hdy, hW) * nFade;` : nrm ? `
      vec2 nq = vWxz * ${sc}, ndx = dFdx(nq), ndy = dFdy(nq);   // derivatives outside the branch below
      float dt = texture2D(uDetail, nq).r * 2.0;
      float nFade = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition)); vec2 dN = vec2(0.0);
      if (nFade > 0.0) dN = (ATLAS(uDetailN, nq, ndx, ndy).xy * 2.0 - 1.0) * nFade;` : `
      float dt = texture2D(uDetail, vWxz * ${sc}).r * 2.0;`;
  return std({ vertexColors: true, roughness: 0.96, metalness: 0, depthWrite: false }, 'ground-' + key + (hex ? '-hex' : ''), s => {
    s.uniforms.uDetail = { value: tex }; if (nrm) s.uniforms.uDetailN = { value: nrm }; if (mac) s.uniforms.uMacro = { value: macroTex() }; wetUniforms(s);
    s.vertexShader = 'varying vec2 vWxz;\n' + grpV[0] + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxz = (modelMatrix * vec4(transformed, 1.0)).xz;' + grpV[1])
      .replace('#include <beginnormal_vertex>', `vec2 tW = (modelMatrix * vec4(position, 1.0)).xz;   // ground lies flat in its geometry: its normal is that of the terrain
        // the smooth slope of the height grid (terrSlope: its bilinear cells would light in facets), that of the 1 m
        // detail and the fine patches over 1.5 m: ditches, banks and embankments light as slopes (src/world/terrain.js)
        vec2 e1 = vec2(0.75, 0.0), sl = terrSlope(tW);
        float gX = -sl.x + (terrFine(tW - e1) - terrFine(tW + e1)) / 1.5;
        float gZ = -sl.y + (terrFine(tW - e1.yx) - terrFine(tW + e1.yx)) / 1.5;
        vec3 objectNormal = normalize(vec3(gX, 1.0, gZ));`);
    s.fragmentShader = 'uniform sampler2D uDetail; varying vec2 vWxz;\n' + grpV[2] + (nrm ? 'uniform sampler2D uDetailN;\n' : '') + SAMPLE_GLSL + (hex ? HEX_GLSL : '') + (mac ? MACRO_GLSL : '') + wet.pars +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>${detail}
      float dt2 = texture2D(uDetail, vWxz * ${(scale * 0.137).toFixed(4)} + 0.37).r * 2.0;
      diffuseColor.rgb *= mix(1.0, dt, ${amt.toFixed(3)}) * mix(1.0, dt2, ${(amt * 0.6).toFixed(3)});${extra}${mac}${wet.color}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * (0.9 + 0.1 * dt);${wet.rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #if ${nrm ? 1 : 0}
      {   // the scanned normal map (OpenGL, green up): its u runs along world x and its v along world z, so its slope tilts
          // the normal in the world plane; dN has already faded out with distance (nFade), like the bump below
        normal = normalize(normal + mat3(viewMatrix) * vec3(dN.x, 0.0, dN.y) * ${NRM_K.toFixed(3)});
      }
      #elif ${amt > 0 ? 1 : 0}
      {   // bump from the detail photograph: its grey is the height (relief ${(RELIEF).toFixed(2)} m × colour amount). The slope comes from texture
          // differences along the world axes (the ground is flat), not from screen derivatives, so it is smooth; it fades out with distance
        float e = 1.5 / 512.0, k = ${(RELIEF * amt * 512 * scale / 3).toFixed(4)};
        vec2 q = vWxz * ${scale.toFixed(4)};
        float gx = texture2D(uDetail, q + vec2(e, 0.0)).r - texture2D(uDetail, q - vec2(e, 0.0)).r;
        float gz = texture2D(uDetail, q + vec2(0.0, e)).r - texture2D(uDetail, q - vec2(0.0, e)).r;
        vec3 slope = mat3(viewMatrix) * vec3(-gx, 0.0, -gz) * k * (1.0 - smoothstep(20.0, 90.0, length(vViewPosition)));
        normal = normalize(normal + slope);
      }
      #endif${wet.normal}`);
  });
}

export { SAMPLE_GLSL, WEAR_GLSL, allMats, facadeMaterial, groundMaterial, roofMaterial, std };
