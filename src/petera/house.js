import { topSet, wallSegment } from '../buildings/roofs.js';
import { record } from '../landmarks/fuel.js';
import { lmW } from '../landmarks/frame.mjs';
import { peteraOpen } from './inside.js';
import { F, SOLID, TERRACE, boxRing, stops, treads, world } from './plan.mjs';

/* ---------- the church of St Peter open on the page ----------
   Its plan (plan.mjs) taken by the walk and the shots: b its record in BLD (src/landmarks/open-hand.js). */
function openPetera(plan, b) {
  b.wh = plan.wh(); b.top = plan.h; peteraOpen();
  for (const s of stops()) wallSegment(...s);
  for (const [u0, u1, v0, v1, y] of TERRACE) topSet(world(boxRing(u0, u1, v0, v1)), y); for (const t of treads) topSet(world(t.ring), t.y);
}
// what stands before it: the columns of the colonnades, the bell tower (with the landmarks, church.js)
function peteraBeside() {
  for (const o of SOLID) {
    record({ ring: Float32Array.from(o.ring), kind: 1, top: o.y, y: o.y, base: 0, prop: true });
    if (o.round) { const [x, z] = lmW(F, o.round[0], o.round[1]); wallSegment(x, z, x, z, o.round[2], o.y); } else for (let i = 0, n = o.ring.length; i < n; i += 2) wallSegment(o.ring[i], o.ring[i + 1], o.ring[(i + 2) % n], o.ring[(i + 3) % n], 0, o.y);
  }
}

export { openPetera, peteraBeside };
