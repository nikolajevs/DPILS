import * as THREE from 'three';
import { ANISO, U } from './renderer.js';
import { LITE } from './device.js';
import { macroTex } from './textures.js';

/* ---------- a tended lawn that is not flat ----------
   The lawn of a park seen along a low sun was an even sheet with a few blades on it: the ground had the normal of the
   terrain and a photograph, and nothing on it stood in the way of the light. Its lie is a picture now (uTurf), made once
   from the noise of the ground (macroTex): the height of the turf and its slopes, tufts of 4–60 cm. It is read twice, the
   second time turned and three times as large, for the humps. By it the ground and the blades on it (src/world/grass.js)
   take the sun: a side turned to it is lit, the one behind lies in the shade, a tuft throws its own over the hollow behind.
   And the edge of the lawn along the paving is not a line: here the grass creeps over the stones, there it is worn back
   to the earth (turfEdge). The lawn of Dubrovin park (src/landmarks/parks.js) is the one ground that has it. */
const FINE = 1 / 5.3, COARSE = 1 / 17.3, HIGH = [0.036, 0.075];   // the share of the picture a metre takes; metres from its lowest to its highest
const TURF = { uTurf: { value: null }, uTurfSun: U.sunDir };
const SPAN = 34;   // the steepest slope the picture holds: its whole height over 1/34 of its side
function turfTex() {
  if (TURF.uTurf.value) return TURF.uTurf.value;
  const { data: m, width: S } = macroTex().image, H = new Float32Array(S * S), d = new Uint8Array(4 * S * S);
  for (let k = 0; k < H.length; k++) H[k] = (0.3 * m[4 * k + 1] + 0.42 * m[4 * k + 2] + 0.28 * m[4 * k + 3]) / 255;
  const byte = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k++) {
    const e = j * S + (i + 1) % S, w = j * S + (i + S - 1) % S, s = ((j + 1) % S) * S + i, n = ((j + S - 1) % S) * S + i;
    d[4 * k] = byte(127.5 + 127.5 * (H[e] - H[w]) * S / 2 / SPAN); d[4 * k + 1] = byte(127.5 + 127.5 * (H[s] - H[n]) * S / 2 / SPAN);
    d[4 * k + 2] = byte(255 * (0.5 + (H[k] - 0.5) * 1.35)); d[4 * k + 3] = m[4 * k + 3];
  }
  const t = TURF.uTurf.value = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO; t.needsUpdate = true;
  return t;
}
const f = v => v.toFixed(5);
const TURF_GLSL = `
uniform sampler2D uTurf; uniform vec3 uTurfSun;
const mat2 TURF_R = mat2(0.829, 0.559, -0.559, 0.829);
vec2 turfFine(vec2 w) { return w * ${f(FINE)}; }
vec2 turfCoarse(vec2 w) { return TURF_R * w * ${f(COARSE)} + 0.37; }
// a, b: the picture there, fine and coarse. The slope of the turf, x and z
vec2 turfSlope(vec4 a, vec4 b) { return (a.xy * 2.0 - 1.0) * ${f(SPAN * FINE * HIGH[0])} + (b.xy * 2.0 - 1.0) * TURF_R * ${f(SPAN * COARSE * HIGH[1])}; }
float turfTint(vec4 a, vec4 b) { return mix(0.79, 1.28, a.z) * mix(0.9, 1.14, b.z); }   // a tuft is lighter, a hollow darker
float turfLow() { return 1.0 - smoothstep(0.12, 0.62, uTurfSun.y); }   // how low the sun stands
`;
/* The edge, after the photographs of the park: a flush stone a hand's breadth wide runs along the paving, grey-brown with earth, and the grass
   comes up to it. Where it begins at w, metres from the paving (less than 0: over the stone), how dry it is there, and a
   noise of crumbs. dx, dy: what a pixel spans there */
const EDGE = `
vec3 turfEdge(vec2 w, vec2 dx, vec2 dy) {
  vec4 a = textureGrad(uMacro, w * 0.11, dx * 0.11, dy * 0.11), b = textureGrad(uMacro, w.yx * 0.37 + 0.2, dx.yx * 0.37, dy.yx * 0.37);
  float g = mix(-0.05, 0.04, mStr(a.g, a.b, 0.45)) + (a.r - 0.5) * 0.05 + (b.b - 0.5) * 0.045 + (b.a - 0.5) * 0.02 - 0.08 * smoothstep(0.8, 0.95, a.g);
  return vec3(g, smoothstep(0.3, 0.9, a.r), b.a);
}
`;
const RIM = 0.22;   // the sheet of the edge reaches this far over the paving, metres
/* The ground: after its colour is known. tfN — the slope of the turf, tfSun — how much of the sun comes there, tfTip — the
   light through the blades. vTurf: metres from the paving (aTurf of the mesh) */
const TURF_PARS = `${TURF_GLSL}${EDGE}vec2 tfN = vec2(0.0); float tfSun = 1.0, tfTip = 0.0;
`;
const turfGround = part => `
      {
        vec2 fx = gdx * ${f(FINE)}, fy = gdy * ${f(FINE)}, q = turfFine(vWxz); vec4 ta = textureGrad(uTurf, q, fx, fy), tb = textureGrad(uTurf, turfCoarse(vWxz), TURF_R * gdx * ${f(COARSE)}, TURF_R * gdy * ${f(COARSE)});
        float low = turfLow(); tfN = turfSlope(ta, tb) * mix(0.7, 1.0, low);
        // near the eye the roots and the dead blades between the green ones: the grain of the earth, at its true size
        vec4 gr = earthGrain(vWxz, gdx, gdy); float px = max(length(gdx), length(gdy)), near = 1.0 - smoothstep(0.004, 0.025, px);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(turfTint(ta, tb)), 1.0 - 0.4 * near) * mix(1.0, gr.z, 0.7); dN += gr.xy * 0.6;
        ${LITE ? '' : `float flat0 = max(length(uTurfSun.xz), 1e-3), rise = uTurfSun.y / flat0;
        if (rise < 0.8) {   // what stands between the sun and this point: three steps towards it
          vec2 s = uTurfSun.xz / flat0; float over = 0.0;
          for (int i = 0; i < 3; i++) { float t = i == 0 ? 0.07 : i == 1 ? 0.16 : 0.34; over = max(over, (textureGrad(uTurf, q + s * t * ${f(FINE)}, fx, fy).z - ta.z) * ${f(HIGH[0])} * 1.6 - t * rise); }
          tfSun = 1.0 - 0.7 * smoothstep(0.0, 0.012, over);
        }`}
        tfTip = low * smoothstep(0.35, 0.95, ta.z) * 0.15;
${part === 'base' ? '' : `        // in a corner of lawn narrower than the mesh vTurf hardly changes and is no distance: grass there, no stone
        vec2 dv = vec2(dFdx(vTurf), dFdy(vTurf)); float area = gdx.x * gdy.y - gdx.y * gdy.x;
        float sure = smoothstep(0.45, 0.8, length(vec2(dv.x * gdy.y - dv.y * gdx.y, dv.y * gdx.x - dv.x * gdy.x)) / max(abs(area), 1e-9));
        if (vTurf < 0.4) {
          vec3 e = turfEdge(vWxz, gdx, gdy); float d = vTurf + (gr.z - 1.0) * 0.03, grass = mix(1.0, smoothstep(e.x - 0.014 - px, e.x + 0.024 + px, d), sure);
          vec3 dry = vec3(0.17, 0.135, 0.075) * (0.45 + 0.55 * gr.z), dirt = vec3(0.066, 0.056, 0.045) * gr.z * (1.0 + gr.w * vec3(0.4, 0.0, -0.4));
          vec3 litter = mix(dirt, dry, 0.25 + 0.6 * smoothstep(0.3, 0.8, e.z + 0.5 * (gr.z - 1.0)));
          diffuseColor.rgb = mix(litter, mix(diffuseColor.rgb, dry, sure * (0.25 + 0.45 * e.y) * (1.0 - smoothstep(e.x, e.x + 0.12, d))), grass); tfTip *= grass;
          ${part === 'rim' ? `// the stone, the seams on both its sides, and what lies on it
          float on = max(grass, smoothstep(-0.02 - px, -0.008 + px, d - 0.05 * e.y * e.z)), seam = max(1.0 - smoothstep(0.003, 0.006 + px, abs(vTurf + 0.092)), 0.0) * (1.0 - smoothstep(0.004, 0.02, px));
          vec4 sg = asphaltGrain(vWxz, gdx, gdy); dN = mix(sg.xy * 0.7, dN, on);
          vec3 stone = vec3(0.148, 0.132, 0.11) * sg.z * mix(1.0, gr.z, 0.4) * (0.82 + 0.36 * e.z);
          diffuseColor.rgb = mix(mix(stone, dirt, seam), diffuseColor.rgb, on);
          diffuseColor.a = sure * max(on, smoothstep(-0.097 - px, -0.092 + px, vTurf)) * smoothstep(${f(-RIM)}, ${f(-RIM + 0.03)}, vTurf);` : ''}
        }`}
      }`;
/* The photograph of grass (textures/ground_grass.webp) has a blade to a pixel. Over six metres, as the parks take it, a pixel of it
   is 6 mm, and by the feet it swam in worms: near the eye it is laid at its true size */
const TURF_PHOTO = `{ vec2 q = TURF_R * vWxz * 0.6; float wide = smoothstep(0.003, 0.009, max(length(gdx), length(gdy)));
        diffuseColor.rgb *= mix(textureGrad(uDetail, q, TURF_R * gdx * 0.6, TURF_R * gdy * 0.6).rgb, texture2D(uDetail, vWxz * 0.1667).rgb, wide) * 1.7; }`;
const TURF_NORMAL = `
      normal = normalize(normal - mat3(viewMatrix) * vec3(tfN.x, 0.0, tfN.y));`;
// after the line that tells the shade of the sun here (src/render/lamp-shadows.js)
const TURF_SUN = `
        directLight.color *= tfSun;
        reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.0, 1.15, 0.45) * (tfTip * (0.6 + 1.4 * pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 3.0)));   // through the blades`;
// the parts of the lawn by the key of their material: the turf, its edge over the paving, the sheet under them, which knows no paving
const PARTS = { 'dubrovin-lawn': 'turf', 'dubrovin-lawn-rim': 'rim', 'dubrovin-lawn-base': 'base' };
function turfOf(key) {
  const part = PARTS[key]; if (!part) return null; turfTex();
  const v = part === 'base' ? '' : 'varying float vTurf;\n';
  return { attrs: v && 'attribute float aTurf; ' + v, vert: v && '\nvTurf = aTurf;', pars: v + TURF_PARS, ground: turfGround(part) };
}

export { EDGE as TURF_EDGE, RIM, TURF, TURF_GLSL, TURF_NORMAL, TURF_PHOTO, TURF_SUN, turfOf, turfTex };
