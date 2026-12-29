import * as THREE from 'three';
import { COL, M_PAVE } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { walkH, walkSlab } from '../world/walkgrid.js';
import { wallTopSet } from '../buildings/roofs.js';
import { scene } from '../render/renderer.js';
import { GB, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, sh } from '../core/util.js';
import { lmBoxW, lmWF } from './helpers.js';
import { PIT, PITS, RED, TABLE, WALLS, at, mid, saSolids } from './saules-street.mjs';

/* ---------- Saules iela ----------
   Its houses are described in src/landmarks/saules-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/saules-street.mjs: its walks go from the kerb to the walls. Here is what
   lies and stands on them: the red pavers where cars stand, the crossing of red pavers by Muzeja iela, the squares of earth round
   the trees, the low walls. */
const UP = 0.012, STEP = 1.5;   // how far a layer lies over the pavers of the walk; its pieces along the street, so that it bends with the ground
const RED_COL = '#8f5c50', EARTH = '#5a5044', RIM = '#8d8a84';
const GRANITE = hb('#8f9293'), CONCRETE = hb('#97958f'), WHITE = hb('#d9d8d4'), PANEL = hb('#a89c9c'), FOOT = hb('#77736e');

// the wall with blind arches: a base, pilasters every bay, an arched panel in each, a cap
function arches(G, F, h, half) {
  const n = Math.max(1, Math.round(F.L / 4.6)), w = F.L / n, top = h - 0.16;
  lmBoxW(G, F, 0, F.L, -0.4, 0.45, -0.06, 2 * half + 0.06, FOOT); lmBoxW(G, F, 0, F.L, 0.45, top, 0, 2 * half, WHITE); lmBoxW(G, F, -0.05, F.L + 0.05, top, h, -0.1, 2 * half + 0.1, sh(WHITE, 0.94));
  for (let i = 0; i <= n; i++) { const c = Math.max(0.2, Math.min(F.L - 0.2, i * w)); lmBoxW(G, F, c - 0.2, c + 0.2, 0.45, top, -0.06, 0, sh(WHITE, 1.02)); }
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * w, r = w / 2 - 0.55, y0 = 0.62, ys = top - 0.3 - r * 0.62, A = Array.from({ length: 13 }, (_, k) => { const a = Math.PI * k / 12; return [c + r * Math.cos(a), ys + r * 0.62 * Math.sin(a)]; });
    const pane = (s0, s1, a, b, q0, q1) => polyA(G, [F.at(s0, a, -0.014), F.at(s1, b, -0.014), F.at(s1, q1, -0.014), F.at(s0, q0, -0.014)], PANEL, F.nx, 0, F.nz);
    pane(c - r, c + r, y0, y0, ys, ys); for (let k = 0; k < 12; k++) pane(A[k + 1][0], A[k][0], ys, ys, A[k + 1][1], A[k][1]);
    for (let k = 0; k < 12; k++) { const [s0, q0] = A[k], [s1, q1] = A[k + 1], g = 1.09, o = ([s, y]) => [c + (s - c) * g, ys + (y - ys) * g + 0.02]; const a = o([s0, q0]), b = o([s1, q1]);   // the moulding round the arch
      polyA(G, [F.at(s0, q0, -0.045), F.at(s1, q1, -0.045), F.at(b[0], b[1], -0.045), F.at(a[0], a[1], -0.045)], sh(WHITE, 1.03), F.nx, 0, F.nz); polyA(G, [F.at(s0, q0, -0.045), F.at(s1, q1, -0.045), F.at(s1, q1, 0), F.at(s0, q0, 0)], sh(WHITE, 0.7), 0, -1, 0); }
  }
}
function lmSaules(K) {
  const flat = new GB(false), deep = new GB(false), lids = new GB(false);
  /* a patch from s0 to s1 between the offsets d0 and d1; h: how high it lies, or none: on the walk, and nothing where there is no walk
     (a mouth, a corner cut back). What is raised over the road goes into the depth too, and what has a lid */
  const patch = (p, s0, s1, d0, d1, col, kind, h, up = UP, lid = false) => {
    const n = Math.max(1, Math.round((s1 - s0) / STEP));
    for (let i = 0; i < n; i++) {
      const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, Q = [[a, d0], [b, d0], [b, d1], [a, d1]].map(([s, d]) => [s, d, ...at(p, s, d)]);
      const Y = Q.map(q => h ?? walkH(q[2], q[3])); if (h === undefined && Math.min(...Y) < 0.05) continue;
      for (const g of h ? [flat, deep] : lid ? [flat, lids] : [flat]) { const v = Q.map(([s, d, x, z], k) => { const j = g.vert(x, Y[k] + up, z, 0, 1, 0, hb(col)); if (g === flat) g.laid(j, s, d, kind); return j; }); g.triUp(v[0], v[1], v[2]); g.triUp(v[0], v[2], v[3]); }
    }
  };
  for (const [p, s0, s1, d0, d1] of RED) patch(p, s0, s1, d0, d1, RED_COL, LAY.HERRING);
  for (const [p, s, d] of PITS) { patch(p, s - PIT - 0.08, s + PIT + 0.08, d - PIT - 0.08, d + PIT + 0.08, RIM, LAY.FLAT, undefined, UP, true); patch(p, s - PIT, s + PIT, d - PIT, d + PIT, EARTH, LAY.FLAT, undefined, UP + 0.008); }
  {   // the raised crossing: red pavers between borders of light stone, a slope of asphalt colour up to it on both sides
    const [p, s0, s1, w] = TABLE, H = 0.07, ramp = (a, b) => {
      for (const g of [flat, deep]) { const v = [[a, -w, 0], [b, -w, H], [b, w, H], [a, w, 0]].map(([s, d, y]) => { const q = at(p, s, d), j = g.vert(q[0], y + UP, q[1], 0, 1, 0, hb('#77736c')); if (g === flat) g.laid(j, s, d, LAY.FLAT); return j; }); g.triUp(v[0], v[1], v[2]); g.triUp(v[0], v[2], v[3]); } };
    patch(p, s0, s1, -w, w, '#a39b8d', LAY.FLAT, H); patch(p, s0 + 0.45, s1 - 0.45, -w + 0.3, w - 0.3, '#84594f', LAY.HERRING, H, UP + 0.008); ramp(s0 - 0.9, s0); ramp(s1 + 0.9, s1);
    walkSlab([...at(p, s0 - 0.5, -w), ...at(p, s0 - 0.5, w), ...at(p, s1 + 0.5, w), ...at(p, s1 + 0.5, -w)], () => H);
  }
  {
    const m = flat.mesh(M_PAVE); if (m) { m.renderOrder = -33.4; m.receiveShadow = true; m.userData.clear = true; scene.add(m); }
    // the depth: of the raised crossing under what is painted after it; of the squares after the last street, where it takes away what it hides, the foot of the trunk under the ground (SHUT, src/render/order.js)
    for (const [g, order] of [[deep, -33.3], [lids, -30]]) { const o = g.mesh(new THREE.MeshBasicMaterial({ colorWrite: false })); if (o) { o.renderOrder = order; o.frustumCulled = false; scene.add(o); } }
  }
  for (const { of, p, line, half, h } of WALLS) for (let i = 0; i + 1 < line.length; i++) {
    // in pieces of some 5 m, each on its own ground; the face to the street first
    const [s0, d0] = line[i], [s1, d1] = line[i + 1], L = Math.hypot(s1 - s0, d1 - d0), n = of === 'arches' ? Math.max(1, Math.round(L / 9.2)) : Math.max(1, Math.round(L / 5));
    for (let k = 0; k < n; k++) {
      const a = at(p, s0 + (s1 - s0) * k / n, d0 + (d1 - d0) * k / n), b = at(p, s0 + (s1 - s0) * (k + 1) / n, d0 + (d1 - d0) * (k + 1) / n), m = mid(p, (s0 + s1) / 2), F0 = lmWF(a, b), away = d0 === d1 ? F0.nx * m[3] - F0.nz * m[2] > 0 : true;   // its normal looks to the street (−d)
      const F1 = away ? F0 : lmWF(b, a), F = { ...F1, P: [F1.P[0] + F1.nx * half, F1.P[1] + F1.nz * half] }; F.at = (s, y, d) => [F.P[0] + F.tx * s - F.nx * d, y, F.P[1] + F.tz * s - F.nz * d];
      const G = K.plain;
      if (of === 'arches') arches(G, F, h, half);
      else { const c = of === 'granite' ? GRANITE : CONCRETE, cap = of === 'granite' ? 0.1 : 0.07; lmBoxW(G, F, 0, F.L, -0.3, h - cap, 0, 2 * half, c); lmBoxW(G, F, 0, F.L, h - cap, h, -0.04, 2 * half + 0.04, sh(c, 1.12)); }
    }
  }
  for (const [ax, az, bx, bz, r, h] of saSolids()) { const k = COL.s.length / 6; COL.add(ax, az, bx, bz, r, 0); wallTopSet(k, k + 1, terrainH((ax + bx) / 2, (az + bz) / 2) + h); }
}

export { lmSaules };
