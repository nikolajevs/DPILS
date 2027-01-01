import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { TURNS, taken, turn } from '../core/turns.mjs';
import { cover } from '../render/culling.js';
import { forget, hold, sendSome, waiting } from '../render/first-draw.js';
import { releaseOnUpload } from '../render/release.js';
import { camera, scene } from '../render/renderer.js';
import { shadowsChanged } from '../render/sun-cascades.js';
import { BAKED } from '../render/world-space.js';
import { bakeTile, bakes, drawBaked } from '../world/bake.js';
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
   RUSH while something is missing nearer than soon, within CLOSE of the eye
   and what it covers in three seconds; WALK while it is farther. In a frame that has a large work already (src/core/turns.mjs) no more than BESIDE. While the place of a spawn is covered (STATE.warmView, src/game/mp.js)
   nobody sees the frames wait: HIDDEN; so it is while the check of the video card waits for the houses (hurry,
   src/game/gpu-test.js). No frame gives more: what stood right at the eye used to be built at once, for up to
   25 ms, with every LOD — and beside a big house (Vienības nams, 1–2 s of work) the picture jerked three times a second
   for as long as it was being built.

   lookAhead(x, z): the place the player is about to come to — chosen while he lies dead or stands in the lobby. Its tiles
   are built then, from the same queue, unseen, and are there when he comes; without it a respawn began with seconds of
   building at RUSH a frame. lookAhead() forgets it. */
const MARGIN = 300, SOON = 150, PIECE = 24000;   // metres, metres, vertices
const AHEAD = 2, LATE = 4, WALK = 5, RUSH = 8, BESIDE = 2, NEXT = 6, HIDDEN = 20, CLOSE = 45;   // milliseconds; NEXT: for the place looked ahead to
let speed = 0, px = 0, pz = 0, pt = 0;   // of the eye, m/s: a car is at the next house in no time
function pace() { const { x, z } = camera.position, t = performance.now(), dt = (t - pt) / 1000, v = Math.hypot(x - px, z - pz) / Math.max(dt, 1e-3); px = x; pz = z; pt = t; if (v < 90) speed += (v - speed) * Math.min(1, dt * 2); }
let QUEUE = [], next = null, asked = false, haste = false;   // the place looked ahead to, [x, z]; asked: no LOD has seen it yet
const lookAhead = (x, z) => { next = x === undefined ? null : [x, z]; asked = !!next; STATE.lodTimer = 0; };

/* The tiles of one kind { x0, z0, s: the size, … } about the eye at (x, z), h above the ground (counted half).
   soon, margin, keep: metres, as above; reach: how far the shadows of what is in a tile go (-Infinity: it throws none) */
function lazyLod(tiles, x, z, h, r, build, { soon = SOON, margin = MARGIN, keep = 2 * MARGIN, reach } = {}) {
  QUEUE = QUEUE.filter(q => q.tiles !== tiles);
  for (const t of tiles) {
    const d = Math.hypot(off(t, x, z), h * 0.5), e = next ? off(t, ...next) : Infinity;   // e: from the place looked ahead to
    if (d > r + keep && e > r + keep) { if (t.m || t.it) free(t); continue; }
    if (t.m) { const on = d < r; if (on !== t.m.visible) { t.m.visible = on; shadowsChanged(d, reach); } }
    if (t.whole || (d > r + margin && e > r)) continue;
    QUEUE.push({ t, d, e, r, soon, reach, build, tiles });
  }
  QUEUE.sort((p, q) => Math.min(p.d, p.e) - Math.min(q.d, q.e));
}
// metres from (x, z) to the square of a tile
const off = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - t.s), Math.max(t.z0 - z, 0, z - t.z0 - t.s));
function free(t) {
  if (t.m) { scene.remove(t.m); for (const m of t.m.children) forget(m); t.m.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
  t.m = t.it = null; t.whole = false;
}
// goes on with a tile until performance.now() passes until; → whether it is done (t.whole)
function work({ t, d, r, reach, build }, until) {
  const gbc = STATE.GBC; STATE.GBC = null;
  try {
    t.it ||= BAKED ? bakeTile(build(t)) : build(t);   // the heights of the ground into its vertices (src/world/bake.js)
    do {
      const { done, value } = t.it.next();
      if (value) add(t, value, d, r, reach);
      if (done) { t.it = null; t.whole = true; return true; }
    } while (performance.now() < until);
    return false;
  } finally { STATE.GBC = gbc; }
}
function add(t, m, d, r, reach) {
  if (!t.m) { t.m = new THREE.Group(); t.m.name = 'lazy tile'; t.m.matrixAutoUpdate = false; t.m.userData.spread = true;   // its meshes are drawn as if they stood in the scene themselves (renderCity, src/render/post.js)
    t.m.visible = d < r; scene.add(t.m); }
  t.m.add(m); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; cover(m);   // it stands still: its matrix once (as src/render/static-world.js), and the boxes of its parts (src/render/culling.js)
  if (!t.m.visible || STATE.warmView) hold(m, t.m, () => shadowsChanged(0, reach));   // nobody sees it yet: to the video card in its turn (src/render/first-draw.js)
  if (!m.userData.edited) for (const o of m.isMesh ? [m] : m.children) if (o.isMesh) releaseOnUpload(o.geometry);   // its arrays go once the video card has them (src/render/release.js)
  if (t.m.visible && m.visible) shadowsChanged(d, reach);
}
const hurry = on => { haste = on; };   // every frame gives HIDDEN until hurry(false)
function lazyTick() {
  pace(); const near = CLOSE + 3 * speed, calm = !TURNS.off && !QUEUE.some(q => q.d < Math.min(q.soon, near)); let ms = STATE.warmView || haste ? HIDDEN : QUEUE.some(q => q.d < q.soon) ? calm ? WALK : RUSH : QUEUE.some(q => q.e < q.r) ? NEXT : QUEUE.some(q => q.d < q.r) ? LATE : AHEAD;
  if (ms < HIDDEN && QUEUE.length) { if (taken()) ms = Math.min(ms, calm ? BESIDE : LATE); else if (ms > BESIDE) turn('build'); }
  const until = performance.now() + ms;
  asked = false;
  while (QUEUE.length && performance.now() < until && work(QUEUE[0], until)) QUEUE.shift();
  if (!STATE.cityHidden) sendSome();
}

// how many tiles wait to be built round the eye: all of them (tools/quick.mjs), or those that should be seen near it by now; and the built ones that have not gone to the video card
const lazyLeft = (near = false) => waiting() + (near ? QUEUE.filter(q => q.d < Math.min(q.r, q.soon)).length : QUEUE.length);
// whether the place looked ahead to still waits for some of its tiles
const aheadLeft = () => !!next && (asked || QUEUE.some(q => q.e < q.r));

/* A material that only such tiles use: the scene holds a speck of it from the load on, deep under the ground, so that its
   programs — of its shadow too — are compiled with those of the city (src/render/programs.js), not when the first tile of
   its kind comes near in the middle of a game: with Direct3D that stops the page for tens to hundreds of milliseconds. It is
   drawn for the first frames too (its pictures go to the video card then, and Direct3D builds a variant of the program at
   its first draw), then hidden. mesh: a mesh of the material with the same buffers as the tiles have. */
function speck(mesh) {
  let n = 0; mesh.name = 'speck'; mesh.frustumCulled = false; if (bakes(mesh)) drawBaked(mesh);   // the programs of the tiles, that do not lift
  mesh.userData.moves = mesh.userData.noProbe = true;   // not for a batch, a box or a city cube (src/render/batch.js, culling.js, cityprobe.js)
  mesh.onAfterRender = () => { if (++n > 20) mesh.visible = false; };
  scene.add(mesh); return mesh;
}
const SPECK = [[0, -400, 0], [0.001, -400, 0], [0.001, -400, 0.001], [0, -400, 0.001]];   // its corners
/* one drawn as the landmarks are (core.js LMB). lifted: the meshes of this material are changed after they are drawn, by
   heights over the ground, so its shader goes on lifting them (src/world/bake.js) */
function lmSpeck(mat, lifted = false) { mat.userData.lifted = lifted; const b = new LMB(); b.q(...SPECK, [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [255, 255, 255]); return speck(b.mesh(mat)); }

export { PIECE, SPECK, aheadLeft, hurry, lazyLeft, lazyLod, lazyTick, lmSpeck, lookAhead, speck };
