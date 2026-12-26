import * as THREE from 'three';
import { POST, renderer, scene, camera } from '../render/renderer.js';
import { whenReady } from '../render/programs.js';
import { rest } from '../core/pause.js';
import { closeHelpers, helpers, openHelpers } from '../core/helpers.js';
import { STATE } from '../core/state.js';
import { TOUCH } from '../render/device.js';
import { CHARS, CHAR_KEYS, loadChar, loadFarChar, makeAvatar } from './avatar.js';

/* ---------- the characters that come on demand ----------
   Nine characters are to choose from, and the files of all of them with their pictures would only make the entrance
   longer: in a fight there are seldom more than a few. Only the operator comes with the city (avatar.js loadAvatar), and the
   one chosen on an earlier visit, which is warmed with it and needs nothing more (worn: mp.js warmSamples); the late
   ones (late: true in CHARS) when somebody wears them: the lobby asks for the file of the one chosen, a fight for those on
   its board and for your own in the glass (mirror-self.js). Until such a figure is ready the operator stands in.
   Ready is more than its file: its shaders are compiled beside the page and read once they are done (whenReady: left to
   the first draw, one of the gunslinger's took 0.12 s of it), its pictures sent to the video card one a frame, and its far
   models worked out by a helper, so putting it on does not stop the fight.
   One figure at a time. A computer gets some of them (soon) while the player is still in the lobby, so nobody stands in for
   them in a fight; a phone, its line and its memory do without until somebody wears them. */
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const done = new Set(), wait = new Map(); let line = Promise.resolve(), probe = null;
const wearable = key => !(CHARS[key] && CHARS[key].late) || done.has(key);
// → true once the figure can be worn; false if its file did not come: the operator stays
function wear(key) {
  if (wearable(key)) return Promise.resolve(true);
  let p = wait.get(key);
  if (!p) {
    const file = loadChar(key);
    wait.set(key, p = line = line.then(() => file).then(async a => { if (!a) return false; await fit(key); done.add(key); return true; }).catch(e => { console.warn('wardrobe: ' + e.message); return false; }));
  }
  return p;
}
async function fit(key) {
  const mine = !helpers(); if (mine) openHelpers(1);   // those of the build are gone by now (helpers.js)
  try { await loadFarChar(key); } finally { if (mine) closeHelpers(); }
  await rest(); const root = makeAvatar(key, { fight: true }).root;
  if (POST && !probe) probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });   // a target like the one the scene is drawn into: it is a part of a program
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(POST ? probe : null);
  try { renderer.compile(root, camera, scene); } finally { renderer.setRenderTarget(was); }
  await whenReady(null, frame, 15000);
  const pics = new Set(); root.traverse(o => { if (o.isMesh) for (const v of Object.values(o.material)) if (v && v.isTexture) pics.add(v); });
  for (const t of pics) { await frame(); renderer.initTexture(t); }
}

// the late ones that came with the city: ready as they are
const worn = keys => { for (const k of keys) done.add(k); };
async function wearSoon() {
  if (!TOUCH) for (const k of CHAR_KEYS) if (CHARS[k].soon && !STATE.mp && !STATE.warmView) await wear(k);   // a fight has begun: only what it asks for
}

export { wear, wearSoon, wearable, worn };
