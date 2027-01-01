import { STATE } from '../core/state.js';
import { frustumOf } from './culling.js';
import { camera } from './renderer.js';

/* ---------- the first draw of what was built unseen ----------
   The place a dead player comes back to is built while he lies there (lookAhead, src/landmarks/lazy-tiles.js), but three sends a
   mesh to the video card at its first draw: all of the place went in the one frame of the respawn. 37 to 73 MB in 900 to
   1700 buffers, and the process of the video card then stood, waiting for the driver, 0.5 s for the small one and 1.3 s for
   the large (RTX 3050 laptop, the Chrome of a player, tools/play.mjs death, 2027-01-01). So did the way to the fortress of the siege and back.

   Now a mesh built unseen waits here (hold), hidden, and sendSome, every frame, lets some of them go: those of a tile that is
   to be seen already come first; those of one that is still hidden are drawn once with the city, out of its sight (going,
   renderCity in src/render/post.js), by their own programs: only that makes the driver take the buffers. COVERED bytes a frame
   behind the dark screen of a spawn, which waits for them (waiting); ASIDE in the middle of the game, DEAD while the player lies dead. */
const COVERED = 5e6, DEAD = 1.2e6, ASIDE = 6e5, FAR = 800;   // FAR, metres: nobody sees one frame of a fence from there
const wait = new Map(), going = [], uncut = [];   // wait: a mesh (or a group of them) → { tile: the group it hangs in, bytes, shown }
const meshes = (o, f) => o.traverse(c => { if (c.isMesh) f(c); });
function bytesOf(o) { let n = 0; meshes(o, m => { const g = m.geometry; for (const k in g.attributes) n += g.attributes[k].array?.byteLength || 0; n += g.index?.array.byteLength || 0; }); return n; }
// shown(): called when it joins what is seen (the shadows are drawn anew)
function hold(o, tile, shown) { wait.set(o, { tile, bytes: bytesOf(o), shown }); o.visible = false; }
const forget = o => { wait.delete(o); };
const waiting = () => { let n = 0; for (const w of wait.values()) if (w.tile.visible) n++; return n; };   // what should be seen and is not there yet
function inSight(o, f) {
  let yes = false; meshes(o, m => { const s = m.geometry.boundingSphere; if (!yes && s && f.intersectsSphere(s) && s.center.distanceTo(camera.position) - s.radius < FAR) yes = true; }); return yes;
}
function sendSome() {
  going.length = 0; if (!wait.size) return;
  let left = STATE.warmView ? COVERED : STATE.mpDead ? DEAD : ASIDE;
  for (const [o, w] of wait) { if (left <= 0) return; if (!w.tile.visible) continue; wait.delete(o); o.visible = true; left -= w.bytes; w.shown(); }
  const f = frustumOf(camera);
  for (const [o, w] of wait) { if (left <= 0) return; if (inSight(o, f)) continue; wait.delete(o); o.visible = true; left -= w.bytes; going.push(o); }
}
/* Into the list of what this picture draws. What has boxes of its own (cover, src/render/culling.js) goes out whole the first time by itself; the rest is not
   cut by the view for this once; sent(): the picture is drawn */
function goNow(list) { for (const o of going) { list.push(o); meshes(o, m => { if (m.frustumCulled && !Object.hasOwn(m, 'intersectsFrustum')) { m.frustumCulled = false; uncut.push(m); } }); } }
function sent() { for (const m of uncut) m.frustumCulled = true; uncut.length = going.length = 0; }

export { forget, goNow, hold, sendSome, sent, waiting };
