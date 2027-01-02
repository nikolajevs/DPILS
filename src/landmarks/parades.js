import * as THREE from 'three';
import { LINES, M_ASPH, M_PAVE } from '../world/data.js';
import { standPost } from '../world/street-posts.js';
import { walkH, walkSlab } from '../world/walkgrid.js';
import { scene } from '../render/renderer.js';
import { GB, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb } from '../core/util.js';
import { lmLathe } from './helpers.js';
import { FLAGPOLES, TABLE, TACTILE, W_COL, W_KIND, along, at } from './parades-street.mjs';

/* ---------- Parādes iela ----------
   Its houses are described in src/landmarks/parades-data.mjs and built with the houses of the city (src/fortress/town.js), the school 7 in
   src/landmarks/saskana.js. The street is laid by src/world/streets.js after the plan of src/landmarks/parades-street.mjs: the
   carriageway between kerbs, the walks of pavers, the grass between; the fences are data (YARDS, tools/school-hand.js).
   Here is what is left: the red crossing before the school, the ribbed yellow strips at the crossings, the flagpoles, and the
   slopes of pavers from the walks, level with the grass, up to the raised walks of the streets across. */
const SLOPE = 1.5, LANE = 0.45, BEYOND = 1.5;
function slopes(b, deep, G) {
  const COL = hb(W_COL), SIDE = hb('#7d7a73');
  for (const { cls, pts, w } of LINES) {
    if (cls !== 6 || w < 2.5 || Math.abs(along(pts[0], pts[1])[1]) > 16 || pts[0] < -2030 || pts[0] > -1370) continue;
    const hw = w / 2 - 0.02;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], L = Math.hypot(pts[i + 2] - ax, pts[i + 3] - az), ux = (pts[i + 2] - ax) / L, uz = (pts[i + 3] - az) / L, P = (s, d) => [ax + ux * s - uz * d, az + uz * s + ux * d];
      // both ways along the piece: where the raised walk begins on each lane
      for (const way of [1, -1]) {
        const S = s => way > 0 ? s : L - s, H = (s, d) => walkH(...P(S(s), d)), last = way > 0 ? i + 4 > pts.length - 1 : i === 0, n0 = Math.ceil(2 * hw / LANE), off = q => Math.abs(along(...P(0, q))[1]), road = off(hw) < off(-hw) ? 1 : -1;
        for (let s = 0.2; s < L + (last ? BEYOND : 0); s += 0.2) {
          if (H(s, 0) < 0.06 || H(s - 0.2, 0) > 0.03) continue;
          const D = [...Array(n0 + 1)].map((_, k) => -hw + 2 * hw * k / n0), edge = d => { let e = s - 1.8; while (e < s + 1.8 && H(e, d) < 0.06) e += 0.05; return e < s + 1.8 ? e : null; };
          for (let d = hw + LANE; d < hw + 4 && edge(road * d) !== null && H(edge(road * d) - 0.6, road * d) < 0.03; d += LANE) road > 0 ? D.push(d) : D.unshift(-d);   // as far as the kerb of the corner
          const LANES = D.length - 1, mid = Math.round(LANES / 2), E = D.map(d => edge(d) ?? s), top = D.map((d, k) => (H(E[k] + 0.1, d) || H(s + 0.1, 0)) + 0.004);
          const foot = E.map(e => Math.max(e - SLOPE, -0.3)), row = (b, T, h) => D.map((d, k) => { const p = P(S(T[k]), d), v = b.vert(p[0], h[k], p[1], 0, 1, 0, COL); if (b !== deep) b.laid(v, S(T[k]), d + hw, W_KIND); return v; });
          for (const g of [b, deep]) {
            const lo = row(g, foot, D.map(() => 0.004)), hi = row(g, E.map(e => e + 0.03), top);
            for (let k = 0; k < LANES; k++) { g.triUp(lo[k], lo[k + 1], hi[k + 1]); g.triUp(lo[k], hi[k + 1], hi[k]); }
          }
          for (const k of [0, LANES]) { const a = P(S(foot[k]), D[k]), c = P(S(E[k] + 0.03), D[k]), g = Math.sign(D[k]); polyA(G, [[a[0], 0, a[1]], [c[0], 0, c[1]], [c[0], top[k], c[1]]], SIDE, -uz * g, 0, ux * g); }
          const o = P(S(E[mid]), D[mid]), rise = (x, z) => Math.max(0, Math.min(1, 1 + ((x - o[0]) * ux + (z - o[1]) * uz) * way / SLOPE)) * top[mid];
          walkSlab([...P(S(foot[0]), D[0]), ...P(S(foot[LANES]), D[LANES]), ...P(S(E[LANES] + 0.03), D[LANES]), ...P(S(E[0] + 0.03), D[0])], rise);
          s += 1;
        }
      }
    }
  }
}
function lmParades(K) {
  // a patch from s0 to s1 between the offsets d0 and d1, its courses along the street
  const patch = (b, s0, s1, d0, d1, col, kind) => {
    const v = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(([s, d]) => { const p = at(s, d), k = b.vert(p[0], 0, p[1], 0, 1, 0, col); b.laid(k, s, d, kind); return k; });
    b.triUp(v[0], v[1], v[2]); b.triUp(v[0], v[2], v[3]);
  };
  const lay = (b, mat, order) => { const m = b.mesh(mat); if (m) { m.renderOrder = order; m.receiveShadow = true; m.userData.clear = true; scene.add(m); } };
  const red = new GB(false), tact = new GB(false), deep = new GB(false), RED = hb('#8a5247'), YELLOW = hb('#c39a4e');
  { const [s0, s1, d] = TABLE; for (let s = s0; s < s1; s += 1) patch(red, s, Math.min(s + 1, s1), -d, d, RED, LAY.FLAT); }
  slopes(tact, deep, K.plain);
  for (const [s0, s1, d0, d1] of TACTILE) patch(tact, s0, s1, d0, d1, YELLOW, LAY.PLATE);
  lay(red, M_ASPH, -33.5); lay(tact, M_PAVE, -33.9);
  // the layers of the ground write no depth: without this copy the side of the raised walk shows through its slope
  { const m = deep.mesh(new THREE.MeshBasicMaterial({ colorWrite: false })); if (m) { m.renderOrder = -33.8; m.frustumCulled = false; scene.add(m); } }
  for (const [x, z] of FLAGPOLES) standPost(x, z, { kind: 'flag', h: 9.55, r: 0.12 }, ({ plain: G }) => lmLathe(G, x, z, 0, [[0.16, 0], [0.16, 0.25], [0.075, 0.3], [0.045, 9.4], [0.07, 9.45], [0, 9.55]], 10, hb('#e9e9e6')));
}

export { lmParades };
