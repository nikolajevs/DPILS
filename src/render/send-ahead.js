import { STATE } from '../core/state.js';
import { renderer } from './renderer.js';

/* ---------- the pictures of a model that comes in the middle of a fight, sent to the video card before it is seen ----------
   three sends a picture at the first draw of what wears it, and a car wears a dozen of them, up to 2048 × 2048: the first
   one in view — often in the very frame of a spawn, its owner's car beside him — sent them all in that one frame, 20 ms
   for each of the whole ones. Here they go one a frame; behind the cover of a spawn (STATE.warmView) as many as fit into
   COVERED ms. The promise comes true when the last has gone: only then is the model put into the scene. */
const COVERED = 12;
const wait = [];   // [texture, what to call after it]
let on = false;
function tick() {
  const until = performance.now() + (STATE.warmView ? COVERED : 0);
  do { const [t, then] = wait.shift(); try { if (t) renderer.initTexture(t); } catch (e) { console.warn('send-ahead: ' + e.message); } if (then) then(); } while (wait.length && performance.now() < until);
  if (wait.length) requestAnimationFrame(tick); else on = false;
}
function sendAhead(root) {
  const all = new Set();
  root.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) for (const v of Object.values(m)) if (v && v.isTexture && v.image && !renderer.properties.get(v).__webglTexture) all.add(v); });
  return new Promise(res => {
    for (const t of all) wait.push([t, null]);
    wait.push([null, res]); if (!on) { on = true; requestAnimationFrame(tick); }
  });
}

export { sendAhead };
