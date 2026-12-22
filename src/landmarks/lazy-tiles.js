import { STATE } from '../core/state.js';
import { cover } from '../render/culling.js';
import { scene } from '../render/renderer.js';
import { shadowsChanged } from '../render/sun-cascades.js';

/* ---------- tiles of small things built only near the eye ----------
   The yards and the fences of the private houses (gardens.js, fences.js) are many small pieces over the whole city:
   drawn into tiles at the load they held millions of vertices that only the tiles round the player ever show. Here a
   tile keeps only the list of what it holds; lazyLod (with the LOD, every 0.3 s) shows the built tiles nearer than
   the distance r they are shown at, frees those past r + 2·MARGIN, and queues the tiles to build nearer than
   r + MARGIN, nearest first. lazyTick (every frame) builds from the queue for BUDGET milliseconds, a tile over as many
   frames as it takes (build(t, until) goes on where it stopped and gives the mesh once done): no frame stalls. A tile
   nearer than FORCE is built at once, whatever the time (after a jump, a respawn), so what is close never shows
   missing; the rest follows in the next frames (a second or so after a jump across the city), well before anyone
   gets near it.
   A kind of tiles too heavy to build at once (the details of the houses, src/buildings/buildings.js) passes force 0:
   none is forced, but while one nearer than URGENT waits the queue gets RUSH milliseconds a frame (a few frames after
   a jump, unnoticed, against a stall of a tenth of a second).
   A tile marked unshaded throws no shadow (src/buildings/near-parts.js): the shadow maps are not drawn anew for it. ahead: how
   far past r a tile is built before it is shown, and twice as far past it freed.
   build(t, until) draws records of tile t until performance.now() passes until; it returns undefined while not done,
   then the mesh (or a group of meshes) it added to the scene, or null: nothing in it. The walk (COL) is not its business: the load sets it
   up for the whole city. */
const MARGIN = 300, BUDGET = 3, FORCE = 120, URGENT = 150, RUSH = 10;   // metres, milliseconds a frame, metres, metres, ms
let QUEUE = [];

function lazyLod(tiles, x, z, h, r, build, force = FORCE, ahead = MARGIN) {
  QUEUE = QUEUE.filter(q => q.tiles !== tiles);
  for (const t of tiles) {
    const dx = Math.max(t.x0 - x, 0, x - t.x0 - t.s), dz = Math.max(t.z0 - z, 0, z - t.z0 - t.s), d = Math.hypot(dx, dz, h * 0.5);
    if (t.m && d > r + 2 * ahead) { scene.remove(t.m); for (const m of t.m.isGroup ? t.m.children : [t.m]) m.geometry.dispose(); t.m = null; continue; }
    if (t.m) { const on = d < r; if (on !== t.m.visible) { t.m.visible = on; if (!t.unshaded) shadowsChanged(d); } }
    else if (!t.none && d < r + ahead) {
      if (d < Math.min(force, r * 0.5)) make(t, build, Infinity, true, d);   // near: at once
      else QUEUE.push({ t, d, r, build, tiles });
    }
  }
  QUEUE.sort((p, q) => p.d - q.d);
}
function make(t, build, until, on, d) {
  const gbc = STATE.GBC; STATE.GBC = null; let m;
  try { m = build(t, until); } finally { STATE.GBC = gbc; }
  if (m === undefined) return false;
  t.m = m; if (!m) t.none = true; else { m.updateMatrixWorld(true); m.traverse(o => { o.matrixAutoUpdate = false; if (o.isMesh) cover(o); }); m.visible = on; if (on && !t.unshaded) shadowsChanged(d); }   // it stands still: its matrices once (as src/render/static-world.js), and the boxes of its parts (src/render/culling.js)
  return true;
}
function lazyTick() {
  const until = performance.now() + (QUEUE.length && QUEUE[0].d < URGENT ? RUSH : BUDGET);
  while (QUEUE.length && performance.now() < until) {
    const q = QUEUE[0]; if (q.t.m || q.t.none) { QUEUE.shift(); continue; }
    if (!make(q.t, q.build, until, q.d < q.r, q.d)) break;
    QUEUE.shift();
  }
}

export { lazyLod, lazyTick };
