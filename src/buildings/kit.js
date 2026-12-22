import * as THREE from 'three';
import { OPEN_R, ROOM_LIGHT_GLSL, SAMPLE_GLSL, std } from '../render/materials.js';
import { ANISO, U, hook } from '../render/renderer.js';
import { GLASS_GLSL, MU, glassLights } from '../render/mirror.js';
import { PU } from '../render/cityprobe.js';
import { LITE } from '../render/device.js';

/* ---------- the small parts of the houses ----------
   The balconies (balconies.js), the chimneys (chimneys.js), the gates of the garages and the doors of the sheds
   (gates.js) are drawn from one atlas, textures/kit.webp (tools/gen-kit-textures.py), by one material: the railings cut
   out of it, the panes glass that mirrors the street as the windows do, the paint in the colour of the vertices.
   A builder of these parts is a GB(true) (src/core/geometry.js): aUv in pieces of the atlas (x repeats, y 0…1 from the
   foot of the piece to its top), aInfo the piece, its flags and its seed, or PLAIN, a roughness and a metalness: a part
   of one colour (a post, a hinge, a handrail) without the atlas. Pen draws into it. */
const KIT = {
  sheet: 0, flat: 1, boards: 2, bars: 3, rays: 4, forged: 5, pebble: 6, slate: 7, wood7: 8, wood5: 9, pvc4: 10, pvc6: 11,
  brick: 12, under: 13, conc: 14, render: 15, plate: 16, ribbed: 17, planks: 18, old: 19, bdoor: 24, sdoor: 25, section: 26, linen: 27, box: 31
};
const PLAIN = 255;
// the flags of a piece: its glass open near the eye (a home whose inside is drawn), a lamp behind it at night
const OPEN = 1, LAMP = 2;

let matKit = null, matKitDepth = null;
/* where a piece lies in the atlas. The point stays half a texel of the mip level inside its cell: the neighbours do
   not bleed in from afar. Brick, concrete and render repeat up the wall too. */
const KIT_GLSL = `
bool kitCut(float id) { return id > 1.5 && id < 5.5 || id > 26.5 && id < 27.5; }
vec2 kitAt(vec2 uv, float id, vec2 dx, vec2 dy) {
  float row = floor(id * 0.25 + 0.01), col = id - 4.0 * row, tall = id > 15.5 && id < 19.5 || id > 23.5 && id < 26.5 ? 2.0 : 1.0;
  vec2 cell = vec2(512.0, 256.0 * tall), a = dx * cell, b = dy * cell;
  vec2 e = min(vec2(0.5), 0.5 * sqrt(max(min(dot(a, a), dot(b, b)), 1.0)) / cell);
  bool up = id > 11.5 && id < 12.5 || id > 13.5 && id < 15.5;
  vec2 f = clamp(vec2(fract(uv.x), up ? fract(uv.y) : uv.y), e, 1.0 - e);
  return vec2((col + f.x) * 0.25, 1.0 - (row + tall * (1.0 - f.y)) * 0.125);
}
vec2 kitScale(float id) { return vec2(0.25, id > 15.5 && id < 19.5 || id > 23.5 && id < 26.5 ? 0.25 : 0.125); }
`;
const KIT_VERT = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vKit; varying vec3 vKitI; varying vec3 vKitC;\n';

// a texture that is one grey pixel until its picture has come
function kitTex(file, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.fillStyle = '#8080c0'; g.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(c); t.anisotropy = LITE ? Math.min(4, ANISO) : ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return { t, ready: loadPicture(file).then(img => { if (!img) return; t.dispose(); t.image = img; t.needsUpdate = true; }) };
}
// at half its size on a weak device. The colour under a clear pixel counts (it is the colour of paint, of glass): the
// bitmap must not be multiplied by its alpha
async function loadPicture(file) {
  const img = await new Promise(res => new THREE.ImageLoader().load(file, res, undefined, () => res(null)));
  if (!img || !LITE || !window.createImageBitmap) return img;
  try { return await window.createImageBitmap(img, { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' }); } catch (e) { return img; }
}

async function kitMaterials() {
  const col = kitTex('textures/kit.webp', true), nrm = kitTex('textures/kit_n.webp', false);
  await Promise.all([col.ready, nrm.ready]);
  for (const { t } of [col, nrm]) if (window.ImageBitmap && t.image instanceof window.ImageBitmap) t.flipY = false;   // a bitmap is turned over when it is made, not when it is uploaded
  const tex = { uKit: { value: col.t }, uKitN: { value: nrm.t } };
  matKit = std({ roughness: 0.8, metalness: 0 }, 'kit', s => {
    Object.assign(s.uniforms, tex, PU, MU, { uNight: U.night, uLit: U.lit });
    s.vertexShader = KIT_VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = aUv; vKitI = aInfo; vKitC = pow(aTint, vec3(2.2));');
    s.fragmentShader = 'uniform sampler2D uKit; uniform sampler2D uKitN; uniform float uNight; uniform float uLit;\nvarying vec2 vKit; varying vec3 vKitI; varying vec3 vKitC;\n' + SAMPLE_GLSL + ROOM_LIGHT_GLSL + GLASS_GLSL + KIT_GLSL +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec3 ki = floor(vKitI + 0.5);   // interpolated constants drift by an ulp
        vec2 kdx = dFdx(vKit), kdy = dFdy(vKit), kAt = vec2(0.0), kGx = kdx, kGy = kdy;
        float kRough = ki.y / 255.0, kMetal = ki.z / 255.0, kGlass = 0.0, kFar = length(vViewPosition);
        vec3 kN = vec3(0.0);
        diffuseColor.rgb = vKitC;
        if (ki.x < 250.0) {
          vec2 ks = kitScale(ki.x); kGx = kdx * ks; kGy = kdy * ks; kAt = kitAt(vKit, ki.x, kdx, kdy);
          vec4 kt = ATLAS(uKit, kAt, kGx, kGy), kn = ATLAS(uKitN, kAt, kGx, kGy);
          float tint = clamp(kt.a * 2.0 - 1.0, 0.0, 1.0);
          if (kitCut(ki.x)) {   // cut out: sharp while a texel is larger than a pixel, its share of the pixel farther off
            float hi = max(kt.r, max(kt.g, kt.b)), lo = min(kt.r, min(kt.g, kt.b));
            tint = 1.0 - smoothstep(0.34, 0.6, (hi - lo) / (hi + 0.004));   // a grey takes the paint, rust and bare wood do not; the blend at their edge does, or it would be a pale rim
            vec2 tx = vec2(512.0, 256.0); float px = sqrt(min(dot(kdx * tx, kdx * tx), dot(kdy * tx, kdy * tx)));   // texels a pixel
            float near = clamp((kt.a - 0.5) / max(fwidth(kt.a), 1e-3) + 0.5, 0.0, 1.0);
            diffuseColor.a = mix(near, min(1.0, kt.a * 1.1 + 0.05 * step(0.02, kt.a)), smoothstep(0.8, 1.8, px));
            if (diffuseColor.a < 0.06) discard;
          }
          bool pane = ki.x > 7.5 && ki.x < 11.5 || ki.x > 23.5 && ki.x < 24.5 || ki.x > 30.5;
          if (pane) kGlass = 1.0 - smoothstep(0.13, 0.24, kn.b);
          if (mod(ki.y, 2.0) > 0.5 && kGlass > 0.5 && kFar < ${OPEN_R}.0) discard;   // the glass of a home whose inside is drawn (src/buildings/house-draw.js)
          diffuseColor.rgb = kt.rgb * mix(vec3(1.0), vKitC, tint);
          kRough = mix(kn.b, 0.06, kGlass); kMetal = 0.0;
          kN.xy = (kn.rg * 2.0 - 1.0) * (1.0 - kGlass); kN.z = 1.0;
        }
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
        .replace('#include <lights_fragment_maps>', glassLights('kGlass', 'paneTilt(floor(vKit * vec2(4.0, 1.0)) + ki.xz, 0.0)'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (LITE ? '' : `
        if (kN.z > 0.5 && kFar < 90.0) {   // the normals of the atlas on a frame taken from its uv
          vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp), p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 tT = p2 * kdx.x + p1 * kdy.x, tB = p2 * kdx.y + p1 * kdy.y;
          normal = normalize(normal * sqrt(max(0.05, 1.0 - dot(kN.xy, kN.xy))) + (kN.x * tT * inversesqrt(max(dot(tT, tT), 1e-12)) + kN.y * tB * inversesqrt(max(dot(tB, tB), 1e-12))) * (1.0 - smoothstep(30.0, 90.0, kFar)));
        }`))
        .replace('#include <emissivemap_fragment>', `
        if (kGlass > 0.0 && uNight > 0.0 && mod(floor(ki.y * 0.5), 2.0) > 0.5) {   // the lamp of the room behind it; the seed says how late it burns
          float hw = ki.z / 255.0, tone = h12(ki.zx + 17.0), lit = smoothstep(1.0 - uLit, 1.025 - uLit, hw);
          totalEmissiveRadiance += kGlass * uNight * lit * roomLight(h12(ki.zx + 3.0), tone) * (0.25 + 1.6 * diffuseColor.rgb);   // brighter through a curtain, on the wall behind
        }`)
        .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= 1.0 - 0.7 * kGlass;');   // the sun on a pane lights the room, not the glass (as the facades, materials.js)
  });
  matKit.extensions = { derivatives: true };
  matKit.alphaToCoverage = true;      // the edges of the bars; without multisampling it does nothing
  matKit.shadowSide = THREE.DoubleSide;   // a sheet is one face: it throws its shadow lit from either side
  // into the shadow maps: the holes of what is cut out let the light through
  matKitDepth = hook(new THREE.MeshDepthMaterial(), 'kit-depth', s => {
    Object.assign(s.uniforms, { uKit: tex.uKit });
    s.vertexShader = KIT_VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = aUv; vKitI = aInfo; vKitC = aTint;');
    s.fragmentShader = 'uniform sampler2D uKit;\nvarying vec2 vKit; varying vec3 vKitI;\n' + SAMPLE_GLSL + KIT_GLSL + s.fragmentShader.replace('#include <alphatest_fragment>', `
      float kid = floor(vKitI.x + 0.5); vec2 kdx = dFdx(vKit), kdy = dFdy(vKit);
      if (kitCut(kid)) { vec2 ks = kitScale(kid); if (ATLAS(uKit, kitAt(vKit, kid, kdx, kdy), kdx * ks, kdy * ks).a < 0.42) discard; }`);
  });
  matKitDepth.polygonOffset = true; matKitDepth.polygonOffsetFactor = 1.5; matKitDepth.polygonOffsetUnits = 4;   // its lit faces are in the map too: off their own shadow
}
// the mesh of a builder of these parts (null: nothing in it)
function kitMesh(b, shadow = true) {
  const m = b.mesh(matKit); if (!m) return null;
  m.receiveShadow = true; m.castShadow = shadow; if (shadow) m.customDepthMaterial = matKitDepth;
  return m;
}

/* ---------- the pen ----------
   Draws on a wall: (x, z) a point of the wall, (nx, nz) its normal out of the house; a place is (s, d, y): s metres to
   the right as one looks at the wall from outside, d out of it, y up. use(), plain(): what the next faces are made of. */
class Pen {
  constructor(b) { this.b = b; this.off = b.sink === true; this.c = [200, 200, 200]; this.i0 = PLAIN; this.i1 = 204; this.i2 = 0; this.on(0, 0, 0, 1); }
  on(x, z, nx, nz) { this.x = x; this.z = z; this.nx = nx; this.nz = nz; return this; }
  use(piece, c, seed = 0, flags = 0) { this.i0 = piece; this.c = c; this.i1 = flags; this.i2 = seed; return this; }
  plain(c, rough = 0.75, metal = 0) { this.i0 = PLAIN; this.c = c; this.i1 = Math.round(rough * 255); this.i2 = Math.round(metal * 255); return this; }
  v(s, d, y, ns, nd, ny, u, v) {
    const { nx, nz } = this;
    return this.b.vert(this.x + nz * s + nx * d, y, this.z - nx * s + nz * d, nz * ns + nx * nd, ny, nz * nd - nx * ns, this.c, u, v, this.i0, this.i1, this.i2);
  }
  // corners a, b, c, d as [s, d, y], anticlockwise seen from the side the normal n = [ns, nd, ny] looks to; uv: [u0, u1, v0, v1]
  quad(a, b, c, d, n, uv = UV1) {
    if (this.off) return;
    const [u0, u1, v0, v1] = uv, [ns, nd, ny] = n;
    const A = this.v(a[0], a[1], a[2], ns, nd, ny, u0, v0), B = this.v(b[0], b[1], b[2], ns, nd, ny, u1, v0), C = this.v(c[0], c[1], c[2], ns, nd, ny, u1, v1), D = this.v(d[0], d[1], d[2], ns, nd, ny, u0, v1);
    this.b.tri(A, B, C); this.b.tri(A, C, D);
  }
  tri(a, b, c, n) {
    if (this.off) return;
    const [ns, nd, ny] = n; this.b.tri(this.v(a[0], a[1], a[2], ns, nd, ny, 0, 0), this.v(b[0], b[1], b[2], ns, nd, ny, 1, 0), this.v(c[0], c[1], c[2], ns, nd, ny, 0.5, 1));
  }
  // faces square to the wall's axes: out of the wall, back to it, to the left, to the right, up, down. u runs with s
  // (with d on the sides), v with y (with d on the level ones), whichever side they are seen from
  front(s0, s1, y0, y1, d, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s0, d, y0], [s1, d, y0], [s1, d, y1], [s0, d, y1], N_OUT, [u0, u1, v0, v1]); }
  back(s0, s1, y0, y1, d, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s1, d, y0], [s0, d, y0], [s0, d, y1], [s1, d, y1], N_IN, [u1, u0, v0, v1]); }
  left(d0, d1, y0, y1, s, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s, d0, y0], [s, d1, y0], [s, d1, y1], [s, d0, y1], N_L, [u0, u1, v0, v1]); }
  right(d0, d1, y0, y1, s, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s, d1, y0], [s, d0, y0], [s, d0, y1], [s, d1, y1], N_R, [u1, u0, v0, v1]); }
  top(s0, s1, d0, d1, y, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s0, d1, y], [s1, d1, y], [s1, d0, y], [s0, d0, y], N_UP, [u0, u1, v1, v0]); }
  under(s0, s1, d0, d1, y, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([s0, d0, y], [s1, d0, y], [s1, d1, y], [s0, d1, y], N_DN, [u0, u1, v0, v1]); }
  /* a box; faces: F out, B back, L, R, T, D. With a piece of the atlas k: the size of the piece in metres [w, h] and
     where its uv begins: the picture runs on round the corner */
  box(s0, s1, d0, d1, y0, y1, faces = 'FLRT', k = null, u = 0, v = 0) {
    if (this.off) return;
    const w = k ? k[0] : 1, h = k ? k[1] : 1, us = (s1 - s0) / w, ud = (d1 - d0) / w, v1 = v + (y1 - y0) / h, vd = v + (d1 - d0) / h;
    for (const f of faces) {
      if (f === 'F') this.front(s0, s1, y0, y1, d1, u, u + us, v, v1);
      else if (f === 'B') this.back(s0, s1, y0, y1, d0, u, u + us, v, v1);
      else if (f === 'L') this.left(d0, d1, y0, y1, s0, u - ud, u, v, v1);
      else if (f === 'R') this.right(d0, d1, y0, y1, s1, u + us + ud, u + us, v, v1);
      else if (f === 'T') this.top(s0, s1, d0, d1, y1, u, u + us, v, vd);
      else this.under(s0, s1, d0, d1, y0, u, u + us, v, vd);
    }
  }
  // a straight bar of square section w from p to q ([s, d, y]), its ends open
  bar(p, q, w) {
    if (this.off) return;
    const t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l;
    const a = Math.abs(t[2]) > 0.8 ? [1, 0, 0] : [-t[1], t[0], 0], k = a[0] * t[0] + a[1] * t[1] + a[2] * t[2]; for (let i = 0; i < 3; i++) a[i] -= k * t[i];
    const al = Math.hypot(...a) || 1; for (let i = 0; i < 3; i++) a[i] /= al;
    // (s, d, y) is a left-handed frame: b so that a × b looks along the bar in the world
    const b = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]], h = w / 2;
    const at = (o, i, j) => [o[0] + (a[0] * i + b[0] * j) * h, o[1] + (a[1] * i + b[1] * j) * h, o[2] + (a[2] * i + b[2] * j) * h];
    for (const [i, j, n] of [[1, 0, a], [-1, 0, a], [0, 1, b], [0, -1, b]]) {
      const g = i + j, m = [n[0] * g, n[1] * g, n[2] * g], c = i ? [[i, -1], [i, 1]] : [[-1, j], [1, j]];
      let P = [at(p, ...c[0]), at(p, ...c[1]), at(q, ...c[1]), at(q, ...c[0])]; if (!ccw(P, m)) P = P.reverse();
      this.quad(P[0], P[1], P[2], P[3], m);
    }
  }
  // an upright round pipe, r0 wide at its foot and r1 at its top, n sides, shaded round; cap: its top closed
  pipe(s, d, y0, y1, r0, r1 = r0, n = 6, cap = false) {
    if (this.off) return;
    let a0 = -1, b0 = -1, f0 = -1, g0 = -1; const ring = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n * 2 * Math.PI, c = Math.cos(t), e = Math.sin(t);
      const a = this.v(s + c * r0, d + e * r0, y0, c, e, 0, i / n, 0), b = this.v(s + c * r1, d + e * r1, y1, c, e, 0, i / n, 1);
      if (i) { this.b.tri(a0, b, a); this.b.tri(a0, b0, b); }   // (s, d) turn the other way round as seen from above
      a0 = a; b0 = b;
      if (cap && i < n) { const k = this.v(s + c * r1, d + e * r1, y1, 0, 0, 1, 0, 0); if (f0 < 0) f0 = k; else { if (g0 >= 0) ring.push([f0, k, g0]); g0 = k; } }
    }
    for (const [p, q, r] of ring) this.b.tri(p, q, r);
  }
}
const UV1 = [0, 1, 0, 1], N_OUT = [0, 1, 0], N_IN = [0, -1, 0], N_L = [-1, 0, 0], N_R = [1, 0, 0], N_UP = [0, 0, 1], N_DN = [0, 0, -1];
/* Whether the corners P go anticlockwise seen from the side n looks to. (s, d, y) is a frame of the left hand (s to the
   right, d towards the eye, y up: s × d points down), so the sign of the product is turned round. */
function ccw(P, n) {
  const [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0;
}

export { KIT, LAMP, OPEN, Pen, kitMaterials, kitMesh, matKit, matKitDepth };
