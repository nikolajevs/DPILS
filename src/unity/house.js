import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { OPEN_R } from '../render/materials.js';
import { SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { lmW } from '../landmarks/frame.mjs';
import { F, FRONT, stops, treads, world } from './plan.mjs';

/* ---------- Vienības nams open on the page ----------
   Its plan (plan.mjs) taken by the walk, the shots and the drawing: b its record in BLD (src/landmarks/open-hand.js) */
function openUnity(plan, b) {
  b.wh = plan.wh(); b.top = plan.h;
  for (const s of stops()) wallSegment(...s);
  // the stairs of the portico and the steps before the doors
  const r = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => lmW(F, u, v));
  for (let k = 0; k < FRONT.n; k++) topSet(r(FRONT.u0 + FRONT.run * k, 0.02, FRONT.v0, FRONT.v1), FRONT.rise * (k + 1));
  for (const t of treads) topSet(world(t.ring), t.y);
}
export { openUnity };
