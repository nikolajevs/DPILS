import * as THREE from 'three';
import { GRAIN, GRAIN_GLSL, HASH_GLSL, LAYER, loadGrain } from './grain.js';
import { STUFF } from '../core/stuff.mjs';

/* ---------- the walls near the eye ----------
   What a wall is made of at its true size, and the depth of its windows: for the shaders of the bays (facadeMaterial,
   src/render/materials.js) and of the standard blocks (seriesMaterial, src/buildings/series.js). The atlas they read has a
   bay of 3.4 m in 256 texels: it says where the windows, the trims and the wall are, but a texel of it is as wide as a
   finger, its bricks were twice their size, and the windows lay in one plane with the wall.

   wallAxes  the axes of the wall at this point of it, in the space of the eye, and the size of the pixel on it: all the
             rest is reckoned in metres along the wall (x) and up it (y).
   recess    a window stands back in the wall. The look goes on from the face of the wall into the opening until it meets
             the frame (the plane at the depth D) or a jamb, the head or the sill on its way. The sun does the same the
             other way round, so the edge of the opening throws its shadow on the frame, the glass and the jamb.
   bricks    masonry, brick by brick: no picture, so no repeat and sharp edges at any distance. The joints lie deeper than
             the bricks: they are in the shade when the sun stands high or aside.
   plaster, pebbles, fibres  the skin of a plastered wall, the crushed stone on a panel and the grain of a board, from
             the array of src/render/grain.js. */
const WALL_GLSL = GRAIN_GLSL + `
vec3 wT, wB, wN, wE, wL; vec2 wDx, wDy; float wPx;   // along the wall, up, out of it; the look and the way to the sun in these axes; the pixel, metres
void wallAxes(vec3 N, vec3 P, vec3 sunL) {
  wN = N; wB = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; wT = cross(wN, wB); wT = dot(wT, wT) > 1e-3 ? normalize(wT) : vec3(1.0, 0.0, 0.0); mat3 M = mat3(wT, wB, wN);
  wDx = (dFdx(P) * M).xy; wDy = (dFdy(P) * M).xy; wPx = max(length(wDx), length(wDy)); wE = normalize(P) * M; wL = sunL * M;
}
// a coordinate over the wall (cells of the atlas) that changes by dX, dY from pixel to pixel: metres to its unit; negative: it runs the other way
vec2 unitOf(vec2 dX, vec2 dY) {
  vec2 u = vec2(dX.x, dY.x), v = vec2(dX.y, dY.y);
  return vec2(dot(u, vec2(wDx.x, wDy.x)) / max(dot(u, u), 1e-14), dot(v, vec2(wDx.y, wDy.y)) / max(dot(v, v), 1e-14));
}

float rJamb = 0.0, rSun = 1.0, rSky = 1.0, rIn = 0.0; vec2 rN = vec2(0.0);   // how much of the pixel is a jamb and which way it faces; the sun and the sky that reach this point; how far back it lies
/* p: the point of the wall in metres, r: the opening (left, bottom, right, top), arch: its head is half a circle, D: how
   deep it is. → the point of the window seen through p */
vec2 recess(vec2 p, vec4 r, bool arch, float D) {
  float R = 0.5 * (r.z - r.x), cx = r.x + R, cy = r.w - R;
  vec2 a = p - r.xy, b = r.zw - p; float inside = min(min(a.x, b.x), min(a.y, b.y));
  if (arch && p.y > cy) inside = min(inside, R - length(p - vec2(cx, cy)));
  if (inside <= 0.0) return p;
  vec2 o = wE.xy / max(-wE.z, 0.08), ao = max(abs(o), 1e-4), t = vec2(o.x > 0.0 ? b.x : a.x, o.y > 0.0 ? b.y : a.y) / ao;   // aside for a metre of depth; the depth at which a side is met
  bool up = t.y < t.x; float s = up ? t.y : t.x, k = up ? ao.y : ao.x; rN = up ? vec2(0.0, -sign(o.y)) : vec2(-sign(o.x), 0.0);
  if (arch) {
    vec2 q = p - vec2(cx, cy); float A = dot(o, o) + 1e-8, B = dot(q, o), h = B * B - A * (dot(q, q) - R * R);
    if (h > 0.0) { float w = (sqrt(h) - B) / A; vec2 e = q + o * w; if (e.y > 0.0) { s = w; k = abs(dot(o, normalize(e))); rN = -normalize(e); } }
  }
  rJamb = clamp((D - s) * k / wPx + 0.5, 0.0, 1.0);
  s = min(s, D) * smoothstep(0.0, 1.5 * wPx, inside); rIn = s;   // the edge that hides the frame stays as soft as the picture of it
  p += o * s; a = p - r.xy; b = r.zw - p; float top = arch && p.y > cy ? R - length(p - vec2(cx, cy)) : b.y;
  if (wL.z > 0.02) {   // back to the face of the wall towards the sun: is it within the opening there
    vec2 q = p + wL.xy / wL.z * s; float m = min(min(q.x - r.x, r.z - q.x), min(q.y - r.y, r.w - q.y));
    if (arch && q.y > cy) m = min(m, R - length(q - vec2(cx, cy)));
    rSun = smoothstep(-1.0, 1.0, m / (0.7 * wPx + 0.002 + 0.006 * s / wL.z));
  }
  // the sky: less of it in the corners, least of all under the head
  rSky = mix(1.0, (1.0 - 0.4 * exp(-max(min(a.x, b.x), 0.0) / (0.45 * D))) * (1.0 - 0.5 * exp(-max(top, 0.0) / (0.8 * D))) * (1.0 - 0.2 * exp(-max(a.y, 0.0) / (0.4 * D))), clamp(s / D, 0.0, 1.0));
  return p;
}

// the colour of the bricks of a house painted c on the map: the red of the palette is that of a drawing, fired clay is greyer
vec3 brickTone(vec3 c, float white) { return mix(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.74) * 0.68, c * 0.74, white); }
vec2 wSlope = vec2(0.0);   // the relief of the wall at this point, in its axes: added to the normal (wallNormal)
/* One brick: hs its half size with the joint, r the point from its middle, id its number, q the point on the wall. c comes
   in as the colour of the masonry and goes out as that of the point; white: silicate brick, 0: red. */
void brickAt(inout vec3 c, vec2 id, vec2 r, vec2 hs, vec2 q, vec2 dx, vec2 dy, float white) {
  vec2 fw = abs(dx) + abs(dy) + 1e-5, z = fw / (2.0 * hs); float wide = max(fw.x, fw.y);
  float h1 = h12(id + 3.7), h2 = h12(id * 1.9 + 17.0), h3 = h12(id * 2.7 + 5.1), each = 1.0 / (1.0 + dot(z, z)), arris = 1.0 - smoothstep(0.003, 0.014, wide), near = 1.0 - smoothstep(0.003, 0.012, pixelOf(dx, dy));
  vec2 g = hs - abs(r) - vec2(h2, h3) * vec2(0.004, 0.0022) * arris;   // each a little off its place
  white = smoothstep(0.0, 0.5, white);
  vec3 red = c * mix(1.0, 0.74 + 0.52 * h1, each) * (1.0 + vec3(0.14, -0.03, -0.16) * (h2 - 0.5) * each); red = mix(red, red * vec3(0.56, 0.52, 0.58), step(0.92, h3) * each);   // burnt darker, now and then nearly black
  vec3 b = mix(red, c * mix(1.0, 0.93 + 0.14 * h1, each) * (1.0 + vec3(0.03, 0.0, -0.04) * (h2 - 0.5) * each), white);
  vec2 n = (vec2(h2, h3) - 0.5) * 0.06 * each;
  if (near > 0.0) {
    vec4 t = grainOf(textureGrad(uGrain, vec3((q + vec2(h1, h2)) / 0.8, ${LAYER.concrete}.0), dx / 0.8, dy / 0.8));
    b *= mix(1.0, t.z, near * mix(0.55, 0.4, white)); n += t.xy * near * mix(1.0, 0.7, white);
  }
  float jw = 0.0052, jx = seamOf(g.x, jw, 2.0 * hs.x, fw.x), jy = seamOf(g.y, jw, 2.0 * hs.y, fw.y), j = jx + jy - jx * jy;
  j = max(j, clamp((length(max(0.0095 - g, 0.0)) - 0.0043) / wide + 0.5, 0.0, 1.0) * arris);   // the corners knocked off
  n += sign(r) * (1.0 - smoothstep(vec2(jw), vec2(jw + 0.007), g)) * 0.7 * arris * (1.0 - j);
  vec3 m = mix(vec3(0.285, 0.255, 0.22), vec3(0.4, 0.385, 0.36), white) * (0.86 + 0.28 * h12(floor(q * vec2(9.0, 26.0))) * arris);
  c = mix(b, m, j); wSlope += n;
  rSun *= 1.0 - 0.8 * j * clamp(max(abs(wL.x) * 0.7, wL.y) / max(wL.z, 0.05), 0.0, 1.0);   // the joint lies in the shade of the brick beside it
}
/* A wall of it. white 0: the old red brick, 27 × 7.7 cm with its joint, a course of stretchers and one of headers in turn
   (0.4: laid so, but as even as the silicate one: the buff brick of the 1970s); 1: the silicate brick of the Soviet blocks, 26 × 10 cm, every sixth course of headers. */
void bricks(inout vec3 c, vec2 q, vec2 dx, vec2 dy, float white) {
  vec2 s = white > 0.5 ? vec2(0.26, 0.1) : vec2(0.27, 0.0775); float row = floor(q.y / s.y);
  bool head = white > 0.5 ? mod(row, 6.0) > 4.5 : mod(row, 2.0) > 0.5; float len = head ? 0.5 * s.x : s.x;
  float x = (q.x + s.x * (head ? 0.25 : white > 0.5 ? 0.5 * mod(row, 2.0) : 0.5 * mod(floor(row * 0.5), 2.0))) / len, i = floor(x);
  brickAt(c, vec2(i, row), vec2(x - i - 0.5, q.y / s.y - row - 0.5) * vec2(len, s.y), 0.5 * vec2(len, s.y), q, dx, dy, white);
}
// the head of a window in a red wall: bricks on end, fanned out from its middle. l: the point from the middle of the edge, hw: half the width; → false: past it
bool fan(inout vec3 c, vec2 l, float hw, vec2 q, vec2 dx, vec2 dy) {
  float k = 1.0 + l.y * 0.45 / hw; const float H = 0.26;
  if (l.y < 0.0 || l.y > H || abs(l.x) > (hw + 0.02) * k) return false;
  float w = 2.0 * (hw + 0.02) / (2.0 * floor((hw + 0.02) / 0.0775) + 1.0), i = floor(l.x / k / w + 0.5);
  brickAt(c, vec2(i, floor(q.y / 0.5) + 700.0), vec2((l.x / k / w - i) * w * k, l.y - 0.5 * H), 0.5 * vec2(w * k, H), q, dx, dy, 0.0);
  return true;
}
// → how bright, how warm. The picture is laid twice, the second time four times as large and turned: no repeat shows
vec2 plaster(vec2 q, vec2 dx, vec2 dy, float relief) {
  float near = 1.0 - smoothstep(0.006, 0.03, pixelOf(dx, dy)); if (near <= 0.0) return vec2(1.0, 0.0);
  const vec2 S = vec2(0.3846, 0.7692); const vec2 S2 = S * 0.27;
  vec4 a = grainOf(textureGrad(uGrain, vec3(q * S, ${LAYER.plaster}.0), dx * S, dy * S)), b = grainOf(textureGrad(uGrain, vec3(vec2(q.y, -q.x) * S2 + 0.37, ${LAYER.plaster}.0), vec2(dx.y, -dx.x) * S2, vec2(dy.y, -dy.x) * S2));
  wSlope += (a.xy + 0.35 * vec2(-b.y, b.x)) * near * relief;
  return vec2(mix(1.0, a.z * mix(1.0, b.z, 0.5), near), (a.w + b.w) * near);
}
// the crushed stone a panel was faced with. → how bright
float pebbles(vec2 q, vec2 dx, vec2 dy) {
  float near = 1.0 - smoothstep(0.004, 0.012, pixelOf(dx, dy)); if (near <= 0.0) return 1.0;
  vec4 a = grainOf(textureGrad(uGrain, vec3(q * 1.25, ${LAYER.asphalt}.0), dx * 1.25, dy * 1.25)); wSlope += a.xy * 1.2 * near;
  return mix(1.0, a.z, near * 0.8);
}
// boards: q.x along the grain
vec2 fibres(vec2 q, vec2 dx, vec2 dy, float relief, bool upright) {
  float near = 1.0 - smoothstep(0.004, 0.02, pixelOf(dx, dy)); if (near <= 0.0) return vec2(1.0, 0.0);
  vec4 a = grainOf(textureGrad(uGrain, vec3(q * vec2(0.8, 1.25), ${LAYER.wood}.0), dx * vec2(0.8, 1.25), dy * vec2(0.8, 1.25)));
  wSlope += (upright ? vec2(-a.y, a.x) : a.xy) * near * relief;
  return vec2(mix(1.0, a.z, near), a.w * near);
}
`;
/* What has no picture of its own — the steps and the canopy of an entrance, posts, boxes, the plain walls and cornices of
   the landmarks — was one flat colour near the eye, as if of plastic. skin() gives it the unevenness of a cast or painted
   thing: the grey ones that of concrete (or of the layer of the grain named), the coloured ones a third of it, and over it
   stains a hand wide. The grain lies on the object (vSkin: its own axes, so it stays on a tram that moves), seen along the
   axis the face looks to.
   stuffs: the vertices say what the thing is made of (src/core/stuff.mjs), and so it shines, or does not:
   paint    smooth, a little uneven as a brush or a spray leaves it, duller where the weather got at it; scuffed through to the
            rust in places
   zinc     bare galvanised steel: a metal in dull and bright flakes
   wood     the fibres along the board, varnished where they stand out
   granite  polished: its speckles without relief
   Far off only the gloss of it stays. */
const STUFF_GLSL = `
#define IS(m) (abs(vStuff - m) < 0.5)
void stuff(inout vec3 c, vec2 q, vec2 qx, vec2 qy, float near, out vec2 s) {
  s = vec2(0.0); skinR = IS(${STUFF.paint}.0) ? 0.40 : IS(${STUFF.zinc}.0) ? 0.50 : IS(${STUFF.plastic}.0) ? 0.46 : IS(${STUFF.granite}.0) ? 0.36 : IS(${STUFF.gloss}.0) ? 0.16 : 0.70; if (IS(${STUFF.zinc}.0)) skinM = 0.55;
  if (near <= 0.0) return;
  float b = grainOf(textureLod(uGrain, vec3(q * 0.31 + 0.37, ${LAYER.concrete}.0), 4.0)).z, old = clamp((b - 0.75) * 1.3, 0.0, 1.0);   // where it is weathered, a hand wide
  if (IS(${STUFF.paint}.0) || IS(${STUFF.plastic}.0) || IS(${STUFF.gloss}.0)) {
    bool paint = IS(${STUFF.paint}.0); vec4 a = grainOf(textureGrad(uGrain, vec3(q * 2.3, ${LAYER.plaster}.0), qx * 2.3, qy * 2.3)), w = textureGrad(uGrain, vec3(q.yx * 1.1 + 0.2, ${LAYER.wear}.0), qx.yx * 1.1, qy.yx * 1.1);
    float chip = paint ? near * smoothstep(0.80, 0.60, w.w) * smoothstep(0.95, 1.25, b) : 0.0;
    c *= mix(1.0, mix(1.0, b, 0.22) * mix(1.0, a.z, 0.12), near); c = mix(c, vec3(0.075, 0.042, 0.026), 0.8 * chip);
    skinR = mix(skinR + (paint ? 0.24 : 0.10) * (old - 0.3) * near, 0.92, chip); s = a.xy * near * (paint ? 0.11 : 0.05);
  } else if (IS(${STUFF.zinc}.0)) {
    vec2 g = q * 55.0; float f = h12(floor(g + 0.9 * sin(g.yx * 1.7))), far = clamp(pixelOf(qx, qy) * 90.0, 0.0, 1.0); f = mix(f, 0.5, far);
    c *= (0.88 + 0.24 * f) * mix(1.0, b, 0.25 * near); skinR = 0.36 + 0.2 * f + 0.2 * old;
  } else if (IS(${STUFF.granite}.0)) {
    vec4 a = grainOf(textureGrad(uGrain, vec3(q * 2.2, ${LAYER.asphalt}.0), qx * 2.2, qy * 2.2)); c *= mix(1.0, a.z, 0.55 * near) * mix(1.0, b, 0.2 * near); skinR = 0.32 + 0.22 * old;
  } else {   // a board
    bool up = IS(${STUFF.wood}.0); vec2 m = vec2(0.8, 1.6); vec4 a = grainOf(textureGrad(uGrain, vec3((up ? q.yx : q) * m + floor(q.x * 0.7) * 0.31, ${LAYER.wood}.0), (up ? qx.yx : qx) * m, (up ? qy.yx : qy) * m));
    c *= mix(1.0, a.z, 0.85 * near) * mix(1.0, b, 0.25 * near); s = (up ? a.yx : a.xy) * near * 0.6; skinR = 0.62 + 0.25 * old;
  }
}`;
const SKIN_GLSL = (layer, size, k, stuffs) => (stuffs ? HASH_GLSL : '') + GRAIN_GLSL + `
varying vec3 vSkin; ${stuffs ? 'varying float vStuff; ' : ''}vec3 skinN = vec3(0.0); float skinR = -1.0, skinM = 0.0;${stuffs ? STUFF_GLSL : ''}
void skin(inout vec3 c) {
  vec3 dx = dFdx(vSkin), dy = dFdy(vSkin), n = abs(cross(dx, dy)); bool lv = n.y > max(n.x, n.z), ex = n.x > n.z;
  vec2 q = lv ? vSkin.xz : ex ? vSkin.zy : vSkin.xy, qx = lv ? dx.xz : ex ? dx.zy : dx.xy, qy = lv ? dy.xz : ex ? dy.zy : dy.xy;
  float near = 1.0 - smoothstep(0.012, 0.045, pixelOf(qx, qy));${stuffs ? `
  if (vStuff > 0.5) { vec2 s; stuff(c, q, qx, qy, near, s); skinN = lv ? vec3(s.x, 0.0, s.y) : ex ? vec3(0.0, s.y, s.x) : vec3(s, 0.0); return; }` : ''}
  if (near <= 0.0) return;
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), k = near * mix(1.0, 0.33, smoothstep(0.25, 0.55, (hi - lo) / max(hi, 0.01))) * smoothstep(0.02, 0.1, hi);
  const float S = ${(1 / size).toFixed(4)}, S2 = 0.23;
  vec4 a = grainOf(textureGrad(uGrain, vec3(q * S, ${layer}.0), qx * S, qy * S)); float b = grainOf(textureLod(uGrain, vec3(q * S2 + 0.37, ${layer}.0), 4.5)).z;
  c *= mix(1.0, mix(1.0, a.z, ${k.toFixed(2)}) * mix(1.0, b, 0.8), k); vec2 s = a.xy * k * ${k.toFixed(2)};
  skinN = lv ? vec3(s.x, 0.0, s.y) : ex ? vec3(0.0, s.y, s.x) : vec3(s, 0.0);
}
`;
/* into the shader s of a material without a grain of its own; layer: whose grain, size: the metres its tile covers, k: how strong;
   stuffs: its meshes come from the builders GB(false) alone, whose colours say what a thing is made of */
function skinned(s, layer = LAYER.concrete, size = 1.1, k = 0.6, stuffs = false) {
  loadGrain(); Object.assign(s.uniforms, GRAIN);
  s.vertexShader = 'varying vec3 vSkin;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = position;');
  if (stuffs) s.vertexShader = 'varying float vStuff;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = dot(mod(floor(color.rgb * 255.0 + 0.5), 2.0), vec3(1.0, 2.0, 4.0));');
  if (stuffs) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (skinR >= 0.0) roughnessFactor = skinR;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = skinM;');
  s.fragmentShader = SKIN_GLSL(layer, size, k, stuffs) + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nskin(diffuseColor.rgb);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(skinN, 0.0)).xyz);');
}
/* into the shader s of a landmark's wall of bricks, in place of its map (its uv runs along the wall and up it, size metres
   to a tile): rgb the colour of the bricks, white as in bricks() */
function bricked(s, rgb, white, size) {
  loadGrain(); Object.assign(s.uniforms, GRAIN);
  s.fragmentShader = HASH_GLSL + WALL_GLSL + s.fragmentShader.replace('#include <map_fragment>', `
    ${SUN_DIR} wallAxes(normalize(vNormal), -vViewPosition, sunV);
    vec2 bQ = vMapUv * ${size.toFixed(1)}, bX = dFdx(bQ), bY = dFdy(bQ); vec3 bC = vec3(${rgb.map(v => Math.pow(v / 255, 2.2).toFixed(4)).join(', ')});
    bricks(bC, bQ, bX, bY, ${white.toFixed(1)}); diffuseColor.rgb *= bC; if (bX.x * wDx.x + bY.x * wDy.x < 0.0) wSlope.x = -wSlope.x;`)
    .replace('#include <lights_fragment_begin>', () => wallSun(THREE.ShaderChunk.lights_fragment_begin))
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + wT * wSlope.x + wB * wSlope.y);');
}
// after the normal of the material is known: the relief of the wall, and the jamb turned its own way
const WALL_NORMAL = 'normal = normalize(mix(normal + wT * wSlope.x + wB * wSlope.y, wT * rN.x + wB * rN.y, rJamb));';
// the sun of this pixel, as src/render/lamp-shadows.js leaves it: in the shade of the opening and of the joints there is none
const SUN_LINE = 'directLight.color *= receiveShadow ? sunMoving() : 1.0;';
const wallSun = src => { if (!src.includes(SUN_LINE)) throw new Error('wall-grain: the line of the sun in lights_fragment_begin changed (src/render/lamp-shadows.js)'); return src.replaceAll(SUN_LINE, SUN_LINE + ' directLight.color *= rSun;'); };
// the way to the sun in the space of the eye, for wallAxes
const SUN_DIR = '\n#if NUM_DIR_LIGHTS > 0\nvec3 sunV = directionalLights[ 0 ].direction;\n#else\nvec3 sunV = vec3(0.0);\n#endif\n';

// after begin_vertex: the metres along the wall, the way recess and the bricks count them (its normal turned a quarter)
const WALL_X = '\nvWx = dot((modelMatrix * vec4(transformed, 1.0)).xz, normalize(vec2(-normal.z, normal.x) + vec2(1e-6, 0.0)));';
const linGrey = hex => Math.pow(parseInt(hex.slice(1, 3), 16) / 255, 2.2).toFixed(4);   // a grey of the atlas as the shader reads it

export { SUN_DIR, SUN_LINE, WALL_GLSL, WALL_NORMAL, WALL_X, bricked, linGrey, skinned, wallSun };
