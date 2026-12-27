import { ribbon } from '../world/streets.js';
import { LINES, M_PAVE } from '../world/data.js';
import { scene } from '../render/renderer.js';
import { GB } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb } from '../core/util.js';
import { NAMES } from '../core/env.js';

/* ---------- Rīgas iela ----------
   Its houses are described in src/landmarks/rigas-data.mjs and built with the houses of the city (src/buildings/buildings.js, the walls:
   src/fortress/town.js and town-street.js); here is the paving of its pedestrian part. */
// the pedestrian street: red concrete pavers with a granite line down the middle, granite slabs along the houses
function lmRigas() {
  const rigas = NAMES.indexOf('Rīgas iela'), b = new GB(false), lines = LINES.filter(l => l.name === rigas && l.cls === 5 && l.pts.length >= 4 && Math.hypot(l.pts[0] + 1438, l.pts[1] - 1260) > 30);
  const RED = hb('#8f5d4a'), GRAN = hb('#a7a49e'), MID = hb('#7f7d79');
  for (const l of lines) { b.paves = LAY.HERRING; ribbon(b, l.pts, 0, 4.2, RED); b.paves = LAY.SLAB; ribbon(b, l.pts, 6.6, 2.4, GRAN); ribbon(b, l.pts, -6.6, 2.4, GRAN); }
  const m = b.mesh(M_PAVE); if (m) { m.renderOrder = -36.8; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
  const c = new GB(false); c.paves = LAY.SLAB; for (const l of lines) ribbon(c, l.pts, 0, 0.18, MID);
  const cm = c.mesh(M_PAVE); if (cm) { cm.renderOrder = -36.7; cm.frustumCulled = false; cm.receiveShadow = true; scene.add(cm); }
}

export { lmRigas };
