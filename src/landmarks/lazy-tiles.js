import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { cover } from '../render/culling.js';
import { releaseOnUpload } from '../render/release.js';
import { scene } from '../render/renderer.js';
import { shadowsChanged } from '../render/sun-cascades.js';
import { LMB } from './core.js';

/* ---------- tiles of small things built only near the eye ----------
   The yards and the fences of the private houses (gardens.js, fences.js), the hedges (hedges.js), the fences of the works
   (industry.js), the details of the houses (src/buildings/buildings.js), their smallest parts (src/buildings/near-parts.js) and
   what is inside them (src/buildings/house-draw.js) are many small pieces over the whole city: drawn at the load they held tens of millions of
   vertices that only the tiles round the player ever show. Here a tile keeps only the list of what it holds; lazyLod (with
   the LOD, every 0.3 s) shows the built tiles nearer than the distance r they are shown at, frees those past r + keep, and
   queues the tiles to build nearer than r + margin, nearest first. lazyTick (every frame) builds from the queue for a few
   milliseconds, a tile over as many frames as it takes.

   No frame waits for a tile, so a tile is built in small steps: build(t) is a generator. It gives way (yield) after every
   piece of work, a fraction of a millisecond, and hands over (yield mesh) each mesh as it has it, of some PIECE vertices:
   to copy the buffers, to box the parts (cover, src/render/culling.js) and to send them to the video card takes a
   millisecond or two a piece, and tens of them for a tile in one mesh. The walk (COL) is not its business: the load sets it
   up for the whole city. A step must leave the globals it has set as it found them (STATE.GBC, the builder of fences.js):
   other tiles, and all the game, run between two steps.

   The arrays of a mesh are let go once the video card has them: a fight had 250 MB of them (measured 2026-12-25). What is
   changed after it is drawn (a fence a car breaks, a hedge it treads down) says so before it is handed over: userData.edited.

   How much of a frame: AHEAD while all that should be seen stands and the tiles ahead of the eye are being built (a drive
   of 40 m/s through the city asks for 0.6 ms a frame on average); LATE while something nearer than its r is missing;
   RUSH while something is missing nearer than soon, after a jump across the city (a respawn): a few frames then, unnoticed,
   against a stall of a tenth of a second and more. Only what stands right at the eye (now) is built at once then, all of
   it together for no longer than STALL; and behind the card of a fight that is about to begin (STATE.warmView,
   src/game/mp.js) nobody sees the frames wait. */
const MARGIN = 300, NOW = 30, SOON = 150, PIECE = 24000;   // metres, metres, metres, vertices
const AHEAD = 2, LATE = 4, RUSH = 10, STALL = 25, HIDDEN = 20;   // milliseconds
let QUEUE = [], stall = STALL;   // stall: what is left of it in this frame

/* The tiles of one kind { x0, z0, s: the size, … } about the eye at (x, z), h above the ground (counted half).
   now, soon, margin, keep: metres, as above; reach: how far the shadows of what is in a tile go (-Infinity: it throws none) */
function lazyLod(tiles, x, z, h, r, build, { now = NOW, soon = SOON, margin = MARGIN, keep = 2 * MARGIN, reach } = {}) {
  QUEUE = QUEUE.filter(q => q.tiles !== tiles);
  for (const t of tiles) {
    const dx = Math.max(t.x0 - x, 0, x - t.x0 - t.s), dz = Math.max(t.z0 - z, 0, z - t.z0 - t.s), d = Math.hypot(dx, dz, h * 0.5);
    if (d > r + keep) { if (t.m || t.it) free(t); continue; }
    if (t.m) { const on = d < r; if (on !== t.m.visible) { t.m.visible = on; shadowsChanged(d, reach); } }
    if (t.whole || d > r + margin) continue;
    const q = { t, d, r, soon, reach, build, tiles };
    if (d < Math.min(now, r * 0.5) && stall > 0) { const t0 = performance.now(), done = work(q, t0 + stall); stall -= performance.now() - t0; if (done) continue; }
    QUEUE.push(q);
  }
  QUEUE.sort((p, q) => p.d - q.d);
}
function free(t) {
  if (t.m) { scene.remove(t.m); t.m.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
  t.m = t.it = null; t.whole = false;
}
// goes on with a tile until performance.now() passes until; → whether it is done (t.whole)
function work({ t, d, r, reach, build }, until) {
  const gbc = STATE.GBC; STATE.GBC = null;
  try {
    t.it ||= build(t);
    do {
      const { done, value } = t.it.next();
      if (value) add(t, value, d, r, reach);
      if (done) { t.it = null; t.whole = true; return true; }
    } while (performance.now() < until);
    return false;
  } finally { STATE.GBC = gbc; }
}
function add(t, m, d, r, reach) {
  if (!t.m) { t.m = new THREE.Group(); t.m.name = 'lazy tile'; t.m.matrixAutoUpdate = false; t.m.visible = d < r; scene.add(t.m); }
  t.m.add(m); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; cover(m);   // it stands still: its matrix once (as src/render/static-world.js), and the boxes of its parts (src/render/culling.js)
  if (!m.userData.edited) for (const o of m.isMesh ? [m] : m.children) if (o.isMesh) releaseOnUpload(o.geometry);   // its arrays go once the video card has them (src/render/release.js)
  if (t.m.visible) shadowsChanged(d, reach);
}
function lazyTick() {
  stall = STALL; if (!QUEUE.length) return;
  const ms = STATE.warmView ? HIDDEN : QUEUE.some(q => q.d < q.soon) ? RUSH : QUEUE.some(q => q.d < q.r) ? LATE : AHEAD, until = performance.now() + ms;
  while (QUEUE.length && performance.now() < until && work(QUEUE[0], until)) QUEUE.shift();
}

// for the tools (tools/quick.mjs): how many tiles wait to be built round the eye
const lazyLeft = () => QUEUE.length;

/* A material that only such tiles use: the scene holds a speck of it from the load on, deep under the ground, so that its
   programs — of its shadow too — are compiled with those of the city (src/render/programs.js), not when the first tile of
   its kind comes near in the middle of a game: with Direct3D that stops the page for tens to hundreds of milliseconds. It is
   drawn for the first frames too (its pictures go to the video card then, and Direct3D builds a variant of the program at
   its first draw), then hidden. mesh: a mesh of the material with the same buffers as the tiles have. */
function speck(mesh) {
  let n = 0; mesh.name = 'speck'; mesh.frustumCulled = false;
  mesh.userData.moves = mesh.userData.noProbe = true;   // not for a batch, a box or a city cube (src/render/batch.js, culling.js, cityprobe.js)
  mesh.onAfterRender = () => { if (++n > 20) mesh.visible = false; };
  scene.add(mesh); return mesh;
}
const SPECK = [[0, -400, 0], [0.001, -400, 0], [0.001, -400, 0.001], [0, -400, 0.001]];   // its corners
// one drawn as the landmarks are (core.js LMB)
function lmSpeck(mat) { const b = new LMB(); b.q(...SPECK, [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [255, 255, 255]); return speck(b.mesh(mat)); }

export { PIECE, SPECK, lazyLeft, lazyLod, lazyTick, lmSpeck, speck };
