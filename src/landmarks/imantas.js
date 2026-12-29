import { M_PAVE } from '../world/data.js';
import { walkH } from '../world/walkgrid.js';
import { scene } from '../render/renderer.js';
import { GB } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb } from '../core/util.js';
import { CROSS, NORTH, at, outer } from './imantas-street.mjs';

/* ---------- Imantas iela ----------
   Its houses are described in src/landmarks/imantas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/imantas-street.mjs: the two carriageways, the kerbs of the grass
   between them, the walks, the lamps; the trees by src/world/trees.js, the beams at the west end by guard-rails.js; the railing and
   the fences are data (YARDS, tools/school-hand.js). Here is what is laid on the raised walks: the red pavers where one comes
   down to a crossing, and the ribbed yellow strip along the kerb of the stop «Daugavas iela». */
const RED = hb('#8a675c'), YELLOW = hb('#a58a5c'), STEP = 0.35, DEEP = 1.9;
function lmImantas() {
  const b = new GB(false);
  // from s0 to s1, from d0 to d1 off the middle of a carriageway, on the walk as it dips to the crossing
  const patch = (side, s0, s1, d0, d1, col, kind) => {
    const mid = side > 0 ? 0 : NORTH, n = Math.max(1, Math.ceil((s1 - s0) / STEP)), m = Math.max(1, Math.ceil((d1 - d0) / STEP)), id = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const s = s0 + (s1 - s0) * i / n, d = mid + side * (outer(side, s) + d0 + (d1 - d0) * j / m), [x, z] = at(s, d), v = b.vert(x, walkH(x, z) + 0.004, z, 0, 1, 0, col);
      b.laid(v, s, d, kind); id.push(v);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * (m + 1) + j, q = [k, k + 1, k + m + 1, k + m + 2]; if (q.some(e => b.pos[3 * id[e] + 1] < 0.02)) continue; b.triUp(id[q[0]], id[q[1]], id[q[3]]); b.triUp(id[q[0]], id[q[3]], id[q[2]]); }
  };
  for (const [s, hw] of CROSS) for (const side of [1, -1]) patch(side, s - hw, s + hw, 0.22, DEEP, RED, LAY.BRICK);
  patch(-1, 94, 119, 0.3, 0.75, YELLOW, LAY.PLATE);
  const g = b.mesh(M_PAVE); if (g) { g.renderOrder = -34.1; g.receiveShadow = true; g.userData.clear = true; scene.add(g); }
}

export { lmImantas };
