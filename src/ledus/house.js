import { topSet, wallSegment } from '../buildings/roofs.js';
import { record } from '../landmarks/fuel.js';
import { ledusOpen } from './inside.js';
import { PLAN, stops, treads, world } from './plan.mjs';

/* ---------- the ice hall open on the page ----------
   Its plan (plan.mjs) taken by the walk and the shots: b its record in BLD (src/landmarks/open-hand.js). */
function openLedus(plan, b) {
  b.wh = plan.wh(); b.top = plan.h; ledusOpen();
  for (const s of stops()) wallSegment(...s);
  for (const t of treads) topSet(world(t.ring), t.y);
}
// what stands round it: the fence of the yard, its cabins, the flower tubs of the square (with the landmarks, hall.js)
function ledusBeside() {
  for (const { ring: r, y } of PLAN.solids) {
    record({ ring: Float32Array.from(r), kind: 1, top: y, y, base: 0, prop: true });
    for (let i = 0, n = r.length; i < n; i += 2) wallSegment(r[i], r[i + 1], r[(i + 2) % n], r[(i + 3) % n], 0, y);
  }
}

export { ledusBeside, openLedus };
