import { BATCH } from './batch.js';
import { STATIC_WORLD } from './static-world.js';

/* ---------- what of the scene a frame has to look at ----------
   The meshes of the built city stay in the scene when a batch draws them (src/render/batch.js), and so does a mesh cut
   into tiles, with its tiles hanging on it (src/render/chunks.js): 2.3 thousand of the scene's 2.8 thousand children and
   3 thousand nodes under them. Nothing of them is drawn and nothing of them moves, but three walked every one of them
   twice a frame, for the matrices and for the list of draws. On a phone (Mali-G76, 2026-12-26) a frame with nothing of
   the city in it still took the processor 15 ms.

   awake(all) → those of the children that may draw something. A child sleeps while its whole tree is on no layer and
   keeps its matrices (freezeWorld). It wakes when it is moved or gets its geometry back (thawed, given), which starts the
   list anew; as a safety net that happens once a second too. In between only what has come or gone is looked at: new
   children are put at the end, so the list is right up to the first place that differs. */
const AGAIN = 1000;   // ms
const asleep = o => o.isMesh === true && !o.matrixAutoUpdate && !o.matrixWorldNeedsUpdate && o.layers.mask === 0 && o.children.every(asleep);
let was = [], list = [], at = [], stamp = -1, next = 0;   // at: the place of each of list among the children
function awake(all, now = performance.now()) {
  const s = STATIC_WORLD.thawed + BATCH.given; let i = 0;
  if (s === stamp && now < next) { const n = Math.min(all.length, was.length); while (i < n && all[i] === was[i]) i++; }
  else { stamp = s; next = now + AGAIN; }
  if (i === all.length && i === was.length) return list;
  let k = list.length; while (k && at[k - 1] >= i) k--;
  list.length = at.length = k; was.length = i;
  for (; i < all.length; i++) { const o = all[i]; was.push(o); if (!asleep(o)) { list.push(o); at.push(i); } }
  return list;
}

export { awake };
