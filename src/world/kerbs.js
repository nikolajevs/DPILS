import * as THREE from 'three';
import { letGo } from '../core/let-go.mjs';
import { STATE } from '../core/state.js';
import { SAMPLE_GLSL, std } from '../render/materials.js';

/* ---------- kerb stones ----------
   The kerbs of the city are some 590 km of stone: a mesh of their own, drawn by a material of their own. A stone of
   its own in the geometry would be 590 thousand of them, so the geometry stays one profile swept along each run
   (src/world/streets.js, kerbRun) and the stones are drawn by the material: every vertex carries aK = (s, p), s the
   metres along the run (offset by a whole number of stones for each run), p the metres round the profile from the foot
   of the road face over the top to the back. From these the fragment shader finds the stone (floor of s over its
   length), the joint between two stones (a dark gap of 7 mm with a light rim where the stone ends are chamfered), the
   weathering of each stone (its own tone, now and then a newer, cleaner one or an old, stained one), the grime at the
   foot of the road face and the black rubber where wheels rubbed it, and the grain of the concrete. The joints and the
   grain are filtered by their size on the screen, so they fade into the mean tone with distance instead of shimmering.

   The profile (kerbRun): a road face battered a little, its arris rounded off (smooth normals over three points), a
   flat top, a small chamfer at the back, the back face down into the sidewalk slab. Lowered at the pedestrian
   crossings to a lip of 3 cm (src/world/streets.js, kerbDrop); p stays that of the full profile there. */
const KL = 1.0;   // the length of a stone: the concrete kerb of the city, 1 m

class KerbB {
  constructor() { this.v = 0; this.cap = 0; this.ni = 0; this.idx = new Uint32Array(8192); this.ensure(4096); }
  ensure(n) {
    if (this.v + n <= this.cap) return;
    const cap = Math.max(this.v + n, this.cap * 2), v = this.v;
    const g = (old, Ctor, k) => { const a = new Ctor(cap * k); if (old) { a.set(old.subarray(0, v * k)); letGo(old); } return a; };
    this.pos = g(this.pos, Float32Array, 3); this.nrm = g(this.nrm, Int8Array, 3); this.k = g(this.k, Float32Array, 2);
    this.cap = cap;
  }
  vert(x, y, z, nx, ny, nz, s, p) {
    if (STATE.GBC) y += STATE.GBC(x, y, z);   // a bridge deck or the cutting: as GB.vert
    if (this.v >= this.cap) this.ensure(1);
    const i = this.v, i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    const l = Math.hypot(nx, ny, nz) || 1;
    this.nrm[i3] = Math.round(nx / l * 127); this.nrm[i3 + 1] = Math.round(ny / l * 127); this.nrm[i3 + 2] = Math.round(nz / l * 127);
    this.k[2 * i] = s; this.k[2 * i + 1] = p;
    return this.v++;
  }
  tri(a, b, c) { if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); letGo(this.idx); this.idx = n; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  mesh(mat) {
    if (!this.v || !this.ni) return null;
    const v = this.v, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, v * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, v * 3), 3, true));
    g.setAttribute('aK', new THREE.BufferAttribute(this.k.slice(0, v * 2), 2));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1));
    letGo(this.pos, this.nrm, this.k, this.idx); this.pos = this.nrm = this.k = this.idx = null;
    return new THREE.Mesh(g, mat);
  }
}

/* The profile of a kerb w either side of its line and h high (h: CH, or less where it is lowered), as
   [t across (towards the road negative), y, normal t, normal y] per vertex from the foot of the road face to the foot
   of the back; the arris and the back chamfer share their vertices with the faces, so their normals blend (rounded) */
const PROF_N = 7;
function kerbProfile(w, h, out) {
  const r = Math.min(0.02, h * 0.5), lean = 0.008 * Math.min(1, (h + 0.03) / 0.18), fl = Math.hypot(lean, h - r + 0.03) || 1;
  const nfT = -(h - r + 0.03) / fl, nfY = lean / fl;   // the road face, battered: its normal tips up a little
  out[0] = -w; out[1] = -0.03; out[2] = nfT; out[3] = nfY;                                      // the foot of the road face, under the asphalt
  out[4] = -w + lean; out[5] = h - r; out[6] = nfT; out[7] = nfY;                               // where the rounding of the arris starts
  out[8] = -w + lean + r * 0.29; out[9] = h - r * 0.29; out[10] = -0.707; out[11] = 0.707;      // the middle of the arris
  out[12] = -w + lean + r; out[13] = h; out[14] = 0; out[15] = 1;                               // the top
  out[16] = w - 0.006; out[17] = h; out[18] = 0; out[19] = 1;
  out[20] = w; out[21] = h - 0.006; out[22] = 1; out[23] = 0;                                   // the back chamfer
  out[24] = w; out[25] = -0.03; out[26] = 1; out[27] = 0;                                       // the back, down into the slab
  return out;
}
// p, the metres round the profile at each of its vertices
function profileP(P, out) { out[0] = 0; for (let j = 1; j < PROF_N; j++) out[j] = out[j - 1] + Math.hypot(P[4 * j] - P[4 * j - 4], P[4 * j + 1] - P[4 * j - 3]); return out; }

/* ---------- the material ---------- */
const KERB_GLSL = `
float kn1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h12(vec2(i, 17.0)), h12(vec2(i + 1.0, 17.0)), f); }
float kn2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }
// a line of width w at distance d (both in metres), box-filtered over fw metres of the pixel
float kline(float d, float w, float fw) { return clamp((0.5 * (w + fw) - d) / fw, 0.0, 1.0) * min(1.0, w / fw * 1.5); }
`;
function kerbMaterial() {
  const m = std({ color: 0xffffff, roughness: 0.9, metalness: 0 }, 'kerb', s => {
    s.vertexShader = 'attribute vec2 aK;\nvarying vec2 vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK;');
    s.fragmentShader = 'varying vec2 vK;\n' + SAMPLE_GLSL + KERB_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float kRough = 0.9, kH = 0.0, kBf = 0.0;
      {
        float u = vK.x / ${KL.toFixed(2)}, id = floor(u), f = (u - id) * ${KL.toFixed(2)}, dj = min(f, ${KL.toFixed(2)} - f), pp = vK.y;
        vec2 st = vec2(vK.x, pp);
        float fwS = fwidth(vK.x) + 1e-5, fwP = fwidth(vK.y) + 1e-5, fw = max(fwS, fwP);
        float hs = h12(vec2(id, 3.7)), hs2 = h12(vec2(id, 11.3)), hs3 = h12(vec2(id, 29.1));
        float nr = 1.0 - smoothstep(0.004, 0.02, fw);   // fine detail only where a pixel is under 4-20 mm
        // the concrete of the city, weathered to a mid grey; every stone a little its own, a newer clean one now and then
        vec3 c = vec3(0.285, 0.281, 0.266) * (0.93 + 0.12 * hs);
        if (hs2 > 0.92) c = vec3(0.36, 0.356, 0.34) * (0.96 + 0.08 * hs);         // a replaced stone, still clean
        else if (hs2 < 0.06) c *= vec3(0.8, 0.79, 0.76);                           // an old one, stained dark
        // blotches of weather: along the run, and finer over each face (two octaves)
        c *= 0.88 + 0.24 * kn1(vK.x * 0.7 + hs * 7.0);
        float bl = kn2(st * vec2(4.0, 6.0) + hs * 13.0) * 0.6 + kn2(st * vec2(13.0, 17.0) + 5.0) * 0.4;
        c *= 0.8 + 0.36 * bl;
        // the grain: sand and fine gravel in the cement, a pore or a pebble here and there, faded by its size on the screen
        float g1 = h12(floor(st * 300.0)), g2 = h12(floor(st * 110.0) + 7.0);
        c *= 1.0 + ((g1 - 0.5) * 0.24 + (g2 - 0.5) * 0.14 + step(0.975, g1) * -0.45 + step(0.99, g2) * 0.25) * nr;
        // the road face: grime gathered at the foot, black rubber where the wheels rubbed a stone, in thin scratches along it
        float face = 1.0 - smoothstep(0.15, 0.19, pp);
        c *= mix(1.0, mix(0.5, 1.0, smoothstep(0.0, 0.12, pp)), face);
        float rub = step(0.8, hs3) * smoothstep(0.02, 0.05, pp) * (1.0 - smoothstep(0.07, 0.12, pp)) * smoothstep(0.3, 0.7, kn1(vK.x * 3.0 + hs * 31.0))
          * mix(0.45, smoothstep(0.42, 0.6, kn2(vec2(vK.x * 5.0 + hs * 9.0, pp * 240.0 + vK.x * 3.0))), nr);
        c = mix(c, vec3(0.03, 0.029, 0.028), rub * face * 0.7);
        // the rounded arris worn smooth and a little lighter; the top lighter along the middle where people step
        float arr = smoothstep(0.155, 0.17, pp) * (1.0 - smoothstep(0.185, 0.2, pp));
        float top = smoothstep(0.18, 0.2, pp);
        c *= 1.0 + 0.06 * arr + 0.05 * top * kn1(vK.x * 2.0 + 5.0);
        // a chip off the arris at one end of some stones
        float chip = step(0.8, hs2) * (1.0 - smoothstep(0.03, 0.07, hs > 0.5 ? f : ${KL.toFixed(2)} - f)) * (1.0 - smoothstep(0.012, 0.03, abs(pp - 0.175)));
        c *= 1.0 - 0.28 * chip * nr;
        // the joint: a dark gap of 7 mm, damp and green at its foot
        float gap = kline(dj, 0.007, fwS) * (1.0 - smoothstep(0.05, 0.2, fwS));
        c = mix(c, mix(vec3(0.04, 0.038, 0.034), vec3(0.03, 0.045, 0.02), face * (1.0 - smoothstep(0.0, 0.08, pp))), gap * 0.88);
        kRough = mix(0.86 + 0.08 * bl, 1.0, gap) - 0.05 * top - 0.04 * arr;
        // the relief for the normal: the chamfered stone ends falling into the joint, the chip, the bumps of the grain
        kBf = nr;
        kH = -0.004 * (1.0 - smoothstep(0.0035, 0.012, dj)) - 0.006 * chip + 0.0012 * kn2(st * 70.0) + 0.0006 * kn2(st * 190.0 + 3.0);
        diffuseColor.rgb = c;
      }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (kBf > 0.0) {   // bump from kH (metres) by its screen derivatives (Mikkelsen), near only
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
        float dhx = dFdx(kH) * kBf, dhy = dFdy(kH) * kBf;
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dhx * r1 + dhy * r2));
      }`);
  });
  m.extensions = { derivatives: true }; m.userData.fine = 0.15;   // metres across: not drawn where that is nothing (src/render/batch.js THIN)
  return m;
}

export { KL, KerbB, PROF_N, kerbMaterial, kerbProfile, profileP };
