import { topSet, wallSegment } from '../buildings/roofs.js';
import { record } from '../landmarks/fuel.js';
import { lmW } from '../landmarks/frame.mjs';
import { COL } from '../world/data.js';
import { spwOpen } from './rooms.js';
import { F, PLAN_A } from './plan.mjs';
import { POSTS, spwPlates } from './yard-plan.mjs';

/* ---------- the stadium open on the page ----------
   The plans of its stands and of its four small houses taken by the walk and the shots: b the record in BLD
   (src/landmarks/open-hand.js). */
function openSpw(plan, b) { b.wh = plan.wh(); b.top = plan.h; spwOpen(); for (const s of plan.stops()) wallSegment(...s); }
// what stands round the track: the pits, the cabins, the leaves of the gates, the canopies, the posts
function spwBeside() {
  for (const { ring: r, y } of PLAN_A.solids) {
    record({ ring: Float32Array.from(r), kind: 1, top: y, y, base: 0, prop: true });
    for (let i = 0, n = r.length; i < n; i += 2) wallSegment(r[i], r[i + 1], r[(i + 2) % n], r[(i + 3) % n], 0, y);
  }
  for (const p of spwPlates()) { const ring = Float32Array.from(p.ring); record({ ...p, ring, kind: 12 }); topSet(ring, p.y, p.y0); }
  for (const [u, v, r] of POSTS) { const [x, z] = lmW(F, u, v); COL.add(x, z, x + 0.01, z, r, 0); }
}

export { openSpw, spwBeside };
