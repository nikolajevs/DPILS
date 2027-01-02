import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { COL, M_ASPH, M_MARK, M_PAVE } from '../world/data.js';
import { WH, walkSlab as walkRing } from '../world/walkgrid.js';
import { TERR, subTris } from '../world/terrain.js';
import { scene } from '../render/renderer.js';
import { GB, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { area2, hb, reversed, sh, triangulate } from '../core/util.js';
import { lmBar, lmBoxL, lmLathe } from './helpers.js';
import { lmBench } from './heat-plant.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { std } from '../render/materials.js';
import { addLight } from '../world/lamp-light.js';
import { ARC_E, CC, CR, FOOT, HN, HW, KERB, KN, NODE, PLAT_K, P_RING, T1, T2, TRK_A, TRK_B, at, cornerArc, dF, dN, dW, eF, eN, meet, nW, side, unit, wN } from './vienibas-paving.js';
import { A as VN } from './vienibas-street.mjs';
import { standPost } from '../world/street-posts.js';

/* ---- Vienības iela × Rīgas iela and Vienības iela in front of the Unity House ----
   Drawn after the Mapillary panoramas of July 2021 (the newest of the place); the shapes are in
   src/landmarks/vienibas-paving.js. The tram runs in paving from the north end of Vienības laukums through the node
   and down Vienības iela to Saules iela; Vienības iela there is a shared street paved from the house fronts to the
   garden of the Unity House. This module lays that floor of concrete pavers (the street layer draws the rails flush
   in it and leaves out its own kerbs and sidewalks there) with a flush granite kerb where it meets the asphalt of the
   node, the rounded corner between Vienības iela from the north and Rīgas iela to the west (raised sidewalk, kerb
   arc, asphalt filled to it), the raised platforms of the two "Vienības nams" stops with a yellow tactile edge, the
   black guard railing at the back of the platform along the square, the zebras of both crossings with blister pads
   and crossing signs, the street-name sign on the corner, and benches and tall lamps along the garden. The trees by the garden are
   src/world/trees.js's (VR_TREES). Frame: metres, x east, z south. */
const CH = 0.15;   // the kerb's top above the road, as the street layer's (src/world/streets.js)

function lmVienibasRigas(K0) {
  const G = K0.plain, PAVE = hb('#a19584'), GRANITE = hb('#b1aca3'), CURB = hb('#a9a69e'), ASPH = hb('#525355'), IRON = hb('#1d2023'), STEEL = hb('#5b6064');
  const floor = new GB(false), slab = new GB(false), band = new GB(false), asph = new GB(false), mark = new GB(false), WHITE = hb('#e8e6df');
  // a flat polygon (pairs x, z) into builder b at height y, split to follow the terrain where it is on
  const flat = (b, pts, y, col, fine = true, kind = 0) => {
    let r = new Float32Array(pts.flat()); if (area2(r) < 0) r = reversed(r);
    const t0 = triangulate([r]), { flat: f, tris } = TERR.on && fine ? subTris(t0.flat, t0.tris, 0.2) : t0; b.ensure(f.length / 2); const v0 = b.v;
    for (let i = 0; i < f.length; i += 2) { const k = b.vert(f[i], y, f[i + 1], 0, 1, 0, col); if (kind) { const [s, d] = VN.along(f[i], f[i + 1]); b.laid(k, s, d, kind); } }
    for (let i = 0; i < tris.length; i += 3) b.triUp(v0 + tris[i], v0 + tris[i + 1], v0 + tris[i + 2]);
    return r;
  };
  // a strip of half width w along the polyline L at height y
  const strip = (b, L, w, y, col) => { for (let i = 0; i < L.length - 1; i++) { const d = unit(L[i], L[i + 1]), n = [-d[1] * w, d[0] * w];
    const k = [[L[i][0] + n[0], L[i][1] + n[1]], [L[i + 1][0] + n[0], L[i + 1][1] + n[1]], [L[i + 1][0] - n[0], L[i + 1][1] - n[1]], [L[i][0] - n[0], L[i][1] - n[1]]].map(([x, z]) => b.vert(x, y, z, 0, 1, 0, col));
    b.triUp(k[0], k[1], k[2]); b.triUp(k[0], k[2], k[3]); } };
  // a vertical face along the polyline L from y0 to y1, facing the side of normal ref
  const face = (L, y0, y1, col, ref) => { for (let i = 0; i < L.length - 1; i++) { const n = side(unit(L[i], L[i + 1]), ref);
    polyA(G, [[L[i][0], y0, L[i][1]], [L[i + 1][0], y0, L[i + 1][1]], [L[i + 1][0], y1, L[i + 1][1]], [L[i][0], y1, L[i][1]]], col, n[0], 0, n[1]); } };

  // the paved floor, and the flush granite kerb where it meets the asphalt of the node (P_RING 5 … 15), the asphalt filled out to it
  flat(floor, P_RING, 0, PAVE);
  strip(band, P_RING.slice(5, 16), 0.09, 0.004, GRANITE); flat(asph, [NODE, ...ARC_E], 0, ASPH, false);

  // the west corner: raised sidewalk, kerb arc of radius CR, the asphalt filled out to it
  { const T1o = at(T1, dN, 0, wN, 5.3), T2o = at(T2, dW, 0, nW, 2.62), Ko = meet(T1o, dN, T2o, dW);
    const inner = cornerArc(CR - 0.02), ring = flat(slab, [T1o, ...inner, T2o, Ko], WH + 0.003, hb('#aca598'), false, LAY.BRICK); walkRing(ring, WH);   // of the pavers of the walks that go on from it
    // the asphalt out to the kerb, from the edges of the two carriageways (HN, HW) round the arc
    const Kin = meet(at(NODE, dN, 0, wN, HN - 0.1), dN, at(NODE, dW, 0, nW, HW - 0.1), dW);
    flat(asph, [Kin, at(T1, wN, 0, wN, -(KERB - HW + 0.1)), ...cornerArc(CR + 0.05), at(T2, nW, 0, nW, -(KERB - HW + 0.1))], 0, ASPH, false);
    const out = cornerArc(CR + 0.06), mid = cornerArc(CR + 0.03), back = cornerArc(CR - 0.06);
    for (let i = 0; i < out.length - 1; i++) {
      const o = [(out[i][0] + out[i + 1][0]) / 2 - CC[0], (out[i][1] + out[i + 1][1]) / 2 - CC[1]], l = Math.hypot(o[0], o[1]), nx = o[0] / l, nz = o[1] / l, f = 0.95 + (i % 3) * 0.04;
      polyA(G, [[out[i][0], 0, out[i][1]], [out[i + 1][0], 0, out[i + 1][1]], [mid[i + 1][0], CH, mid[i + 1][1]], [mid[i][0], CH, mid[i][1]]], sh(CURB, 0.88 * f), nx, 0.2, nz);
      polyA(G, [[mid[i][0], CH, mid[i][1]], [mid[i + 1][0], CH, mid[i + 1][1]], [back[i + 1][0], CH, back[i + 1][1]], [back[i][0], CH, back[i][1]]], sh(CURB, 1.06 * f), 0, 1, 0);
      polyA(G, [[back[i][0], WH, back[i][1]], [back[i + 1][0], WH, back[i + 1][1]], [back[i + 1][0], CH, back[i + 1][1]], [back[i][0], CH, back[i][1]]], sh(CURB, 0.8), -nx, 0, -nz);
    }
    // the street-name sign on the corner: a pole with a plate for each street
    const b = at(Ko, unit(Ko, CC), 0.9, [0, 0], 0);
    standPost(b[0], b[1], { kind: 'plate', h: 3.1, by: WH }, ({ plain: G }) => {
      lmBar(G, [b[0], WH, b[1]], [b[0], WH + 3.1, b[1]], 0.07, STEEL);
      for (const [d, y] of [[dN, 2.75], [dW, 2.35]]) for (const s of [1, -1]) polyA(G, [[b[0] - d[0] * 0.8, WH + y, b[1] - d[1] * 0.8], [b[0] + d[0] * 0.8, WH + y, b[1] + d[1] * 0.8], [b[0] + d[0] * 0.8, WH + y + 0.34, b[1] + d[1] * 0.8], [b[0] - d[0] * 0.8, WH + y + 0.34, b[1] - d[1] * 0.8]].map(([x, yy, z]) => [x - d[1] * s * 0.015, yy, z + d[0] * s * 0.015]), hb('#2b4a7b'), -d[1] * s, 0, d[0] * s);
    });
  }

  // yellow blister paving (a canvas of dots), one material for the crossing pads and the platform edges
  const cv = mkCanvas(64, 64), g2 = cv.getContext('2d', { willReadFrequently: true });
  g2.fillStyle = '#9c8436'; g2.fillRect(0, 0, 64, 64); g2.fillStyle = '#d6b44c'; g2.fillRect(1, 1, 62, 62); g2.fillStyle = '#b8952f';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g2.beginPath(); g2.arc(8 + x * 16, 8 + y * 16, 4.5, 0, 7); g2.fill(); }
  const tp = [], tu = [], ti = [];
  const tact = (A, B, w, y) => {   // a band of half width w from A to B, in tiles of 0.3 m
    const d = unit(A, B), n = [-d[1] * w, d[0] * w], L = Math.hypot(B[0] - A[0], B[1] - A[1]), k = tp.length / 3;
    for (const [p, u, v] of [[[A[0] + n[0], A[1] + n[1]], 0, 0], [[B[0] + n[0], B[1] + n[1]], L / 0.3, 0], [[B[0] - n[0], B[1] - n[1]], L / 0.3, 2 * w / 0.3], [[A[0] - n[0], A[1] - n[1]], 0, 2 * w / 0.3]]) { tp.push(p[0], y, p[1]); tu.push(u, v); }
    ti.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };

  /* the zebras where OSM's footways cross the two asphalt legs (the street layer guesses zebras on main streets only):
     stripes 0.5 m wide and 4 m long along the street as there, a blister pad where each meets the kerb and a crossing
     sign at each end */
  // a crossing sign at p = [x, z, y]; toward: where the plate looks
  const sign = (p, toward) => standPost(p[0], p[1], { kind: 'plate', h: 2.75, by: p[2] }, ({ plain: G }) => { const y0 = p[2]; lmBar(G, [p[0], y0, p[1]], [p[0], y0 + 2.75, p[1]], 0.06, STEEL);
    const s = [-toward[1], toward[0]], c = [p[0] - toward[0] * 0.05, p[1] - toward[1] * 0.05], P = (a, h) => [c[0] + s[0] * a, y0 + h, c[1] + s[1] * a];
    polyA(G, [P(-0.3, 2.15), P(0.3, 2.15), P(0.3, 2.75), P(-0.3, 2.75)], hb('#1f56a8'), toward[0], 0, toward[1]); polyA(G, [P(-0.3, 2.15), P(0.3, 2.15), P(0.3, 2.75), P(-0.3, 2.75)], hb('#8c9196'), -toward[0], 0, -toward[1]);
    const c2 = [c[0] + toward[0] * 0.01, c[1] + toward[1] * 0.01], Q = (a, h) => [c2[0] + s[0] * a, y0 + h, c2[1] + s[1] * a];
    polyA(G, [Q(-0.24, 2.21), Q(0.24, 2.21), Q(0, 2.66)], hb('#f1f1ee'), toward[0], 0, toward[1]); });
  for (const [Z, d, nA, nB, yA, yB, HK] of [[[-1543.6, 1323.5], dN, wN, eN, WH, 0, KN], [[-1546.9, 1335.2], dW, nW, [-nW[0], -nW[1]], WH, 0, KERB]]) {
    const s = (Z[0] - NODE[0]) * d[0] + (Z[1] - NODE[1]) * d[1], n = [-d[1], d[0]];
    for (let j = HK > KERB ? -2 : 0; j < (HK > KERB ? 7 : 5); j++) { const c = -2.2 + j * 1.1, v = mark.v;
      for (const [a, b] of [[-2, -0.25], [-2, 0.25], [2, -0.25], [2, 0.25]]) { const p = at(NODE, d, s + a, n, c + b); mark.vert(p[0], 0, p[1], 0, 1, 0, WHITE); }
      mark.triUp(v, v + 1, v + 3); mark.triUp(v, v + 3, v + 2); }
    for (const [n, y] of [[nA, yA], [nB, yB]]) {
      tact(at(NODE, d, s - 1.5, n, HK + 0.45), at(NODE, d, s + 1.5, n, HK + 0.45), 0.3, y + 0.012);
      // traffic keeps right: on this side it comes from out the leg (d) when n is right of its heading −d
      const fromOut = n[0] * d[1] - n[1] * d[0] > 0, p = at(NODE, d, fromOut ? s + 2.6 : s - 2.6, n, HK + 0.55);
      sign([p[0], p[1], y], fromOut ? d : [-d[0], -d[1]]);
    }
  }

  // a raised platform: ring (pairs), its edge towards the track (A → B) with the kerb face and the tactile band
  const platform = (ring, A, B, toward) => {
    const r = flat(slab, ring, WH + 0.003, PAVE, false); walkRing(r, WH);
    const n = side(unit(A, B), toward);
    face([A, B], 0, WH, sh(GRANITE, 0.85), n); strip(slab, [at(A, n, 0, [0, 0], 0), at(B, n, 0, [0, 0], 0)].map(p => [p[0] - n[0] * 0.09, p[1] - n[1] * 0.09]), 0.09, WH + 0.006, GRANITE);
    const a = [A[0] - n[0] * 0.55, A[1] - n[1] * 0.55], b = [B[0] - n[0] * 0.55, B[1] - n[1] * 0.55], d = unit(a, b);
    tact([a[0] + d[0] * 0.6, a[1] + d[1] * 0.6], [b[0] - d[0] * 0.6, b[1] - d[1] * 0.6], 0.2, WH + 0.009);
  };
  // along the square, between the kerb of Vienības iela and the western track, as far as the walk of the northbound carriageway
  { const dB = unit(TRK_B[0], TRK_B[1]), wB = side(dB, [-1, 0.6]), e0 = at(TRK_B[0], dB, 0, wB, 1.45);
    const [Ws, , Wn] = PLAT_K, En = meet(Wn, eN, e0, dB), Es = meet(Ws, eN, e0, dB);
    platform([...PLAT_K, En, Es], Es, En, [-wB[0], -wB[1]]);
    face([Es, Ws], 0, WH, sh(PAVE, 0.72), dN.map(v => -v)); face([Wn, En], 0, WH, sh(PAVE, 0.72), dB.map(v => -v));
    // the guard railing at its back, behind the kerb of the carriageway, from the crossing on along the walk to Parādes iela
    const rl = [[550, 5.35], [588, 5.35], [600, 5.25], [609, 5.5], [612, 5.9], [615, 6.9], [618.4, 8]].map(p => VN.at(...p));
    for (let i = 0; i < rl.length - 1; i++) {
      const A = rl[i], B = rl[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), d = unit(A, B), P = (s, y) => [A[0] + d[0] * s, WH + y, A[1] + d[1] * s];
      lmBar(G, P(0, 0.98), P(L, 0.98), 0.05, IRON); lmBar(G, P(0, 0.16), P(L, 0.16), 0.04, IRON);
      for (let s = 0; s <= L; s += 2.5) lmBar(G, P(s, 0), P(s, 1.0), 0.06, IRON);
      for (let s = 0.2; s < L; s += 0.2) lmBar(G, P(s, 0.16), P(s, 0.98), 0.018, IRON);
      COL.add(A[0], A[1], B[0], B[1], 0.04, 0);
    }
  }
  // in front of the Unity House, east of the eastern track, out to the footway by the garden
  { const dA = unit(TRK_A[0], TRK_A[1]), eA = side(dA, [1, -0.6]), a0 = at(TRK_A[0], dA, 0, eA, 1.45);
    const onW = p => { const dd = eF[0] * dA[1] - eF[1] * dA[0], t = ((a0[0] - p[0]) * dA[1] - (a0[1] - p[1]) * dA[0]) / dd; return [p[0] + eF[0] * t, p[1] + eF[1] * t]; };
    const En = at(FOOT[0], dF, 6.5, eF, 1.05), Es = at(FOOT[0], dF, 46, eF, 1.05), Wn = onW(En), Ws = onW(Es);
    platform([Wn, Ws, Es, En], Wn, Ws, [-eA[0], -eA[1]]);
    face([Es, En], 0, WH, sh(PAVE, 0.72), eF); face([Wn, En], 0, WH, sh(PAVE, 0.72), dF.map(v => -v)); face([Ws, Es], 0, WH, sh(PAVE, 0.72), dF);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute(tp.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); tg.setIndex(ti);

  // benches along the garden (on the platform facing the tracks, further south on the floor) and tall lamps
  const fB = t => { const p = at(FOOT[0], dF, t, eF, 0.35); return [p[0], p[1], eF[0], eF[1]]; };
  const gbc = STATE.GBC;
  for (const [t, y] of [[15, WH], [26, WH], [37, WH], [53, 0], [64, 0]]) { STATE.GBC = () => y; lmBench(G, fB(t), 0, 0, -1); }
  STATE.GBC = gbc;
  for (const [t, y] of [[11.5, WH], [41, WH], [70, 0]]) {
    const p = at(FOOT[0], dF, t, eF, 0.55), arm = [-eF[0], -eF[1]], h = [p[0] + arm[0] * 1.4, p[1] + arm[1] * 1.4];
    standPost(p[0], p[1], { kind: 'steel', h: 9.6, r: 0.13, by: y }, ({ plain: G, globe }) => {
      lmLathe(G, p[0], p[1], y, [[0.15, 0], [0.11, 0.6], [0.075, 9.0], [0.06, 9.6]], 10, STEEL);
      lmBar(G, [p[0], y + 9.3, p[1]], [h[0], y + 9.55, h[1]], 0.07, STEEL);
      lmBoxL(globe, [h[0], h[1], arm[0], arm[1]], -0.3, 0.3, -0.14, 0.14, y + 9.38, y + 9.56, hb('#f2efe6'));
      addLight(h[0], y + 9.35, h[1], 0, Math.atan2(arm[1], arm[0]));
    });
  }

  const add = (b, mat, order) => { const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); } return m; };
  add(floor, M_PAVE, -33.95); add(band, M_PAVE, -33.9); add(asph, M_ASPH, -34.3); add(mark, M_MARK, -32.9);
  // the slabs, then their copy in the depth buffer: the sides of the walks that join them are drawn later and stay hidden behind them
  { const m = add(slab, M_PAVE, -33.8), d = m && new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ colorWrite: false })); if (d) { d.renderOrder = -30; d.frustumCulled = false; scene.add(d); } }
  const tm = new THREE.Mesh(tg, std({ map: toTex(cv, true, true), roughness: 0.9, metalness: 0 }, 'lm-vr-tact'));
  tm.renderOrder = -32.8; tm.frustumCulled = false; tm.receiveShadow = true; scene.add(tm);
}

export { lmVienibasRigas };
