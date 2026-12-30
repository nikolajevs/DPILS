import * as THREE from 'three';
import { M_PAVE } from '../world/data.js';
import { walkH } from '../world/walkgrid.js';
import { scene } from '../render/renderer.js';
import { GB } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb } from '../core/util.js';

/* ---------- what is laid into the pavers of a walk ----------
   Saules iela (src/landmarks/saules.js) and Cietokšņa iela (src/landmarks/cietoksna.js): squares of earth round the trees, pavers of
   another colour, a raised crossing. at(s, d): the place s metres along the street and d metres off it. */
const UP = 0.012, STEP = 1.5;   // how far a layer lies over the pavers of the walk; its pieces along the street, so that it bends with the ground
const EARTH = '#5a5044', RIM = '#8d8a84';
function streetPatches() {
  const flat = new GB(false), deep = new GB(false), lids = new GB(false);
  /* a patch between the corners [s, d] of Q, in their order round it; h: how high it lies, or none: on the walk, and nothing where there
     is no walk (a mouth, a corner cut back). What is raised over the road goes into the depth too, and what has a lid */
  function quad(at, Q0, col, kind, h, up = UP, lid = false) {
    const Q = Q0.map(([s, d]) => [s, d, ...at(s, d)]), Y = Q.map(q => h ?? walkH(q[2], q[3])); if (h === undefined && Math.min(...Y) < 0.05) return;
    for (const g of h ? [flat, deep] : lid ? [flat, lids] : [flat]) { const v = Q.map(([s, d, x, z], k) => { const j = g.vert(x, Y[k] + up, z, 0, 1, 0, hb(col)); if (g === flat) g.laid(j, s, d, kind); return j; }); g.triUp(v[0], v[1], v[2]); g.triUp(v[0], v[2], v[3]); }
  }
  // the same from s0 to s1 between the offsets d0 and d1 (those at its far end e0 and e1), in pieces
  function patch(at, s0, s1, d0, d1, col, kind, h, up = UP, lid = false, e0 = d0, e1 = d1) {
    const n = Math.max(1, Math.round((s1 - s0) / STEP)), m = (a, b, t) => a + (b - a) * t;
    for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, a = m(s0, s1, t), b = m(s0, s1, u); quad(at, [[a, m(d0, e0, t)], [b, m(d0, e0, u)], [b, m(d1, e1, u)], [a, m(d1, e1, t)]], col, kind, h, up, lid); }
  }
  // a square of earth round a tree with a rim: half of it along the street and across. Its lid hides the foot of the trunk under the pavers
  function pit(at, s, d, a, b = a) { patch(at, s - a - 0.08, s + a + 0.08, d - b - 0.08, d + b + 0.08, RIM, LAY.FLAT, undefined, UP, true); patch(at, s - a, s + a, d - b, d + b, EARTH, LAY.FLAT, undefined, UP + 0.008); }
  function done() {
    const m = flat.mesh(M_PAVE); if (m) { m.renderOrder = -33.4; m.receiveShadow = true; m.userData.clear = true; scene.add(m); }
    // the depth: of a raised crossing under what is painted after it; of the squares after the last street, where it takes away what it hides, the foot of the trunk under the ground (SHUT, src/render/order.js)
    for (const [g, order] of [[deep, -33.3], [lids, -30]]) { const o = g.mesh(new THREE.MeshBasicMaterial({ colorWrite: false })); if (o) { o.renderOrder = order; o.frustumCulled = false; scene.add(o); } }
  }
  return { flat, deep, patch, pit, done };
}

export { UP, streetPatches };
