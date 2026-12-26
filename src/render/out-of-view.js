import { camera } from './renderer.js';
import { frustumOf } from './culling.js';
import { LITE } from './device.js';
import { GFX } from './lighting.js';

/* ---------- what moves and stands out of the view ----------
   three goes down into every shown group and composes the matrix of each node in it before it asks whether the meshes are
   in view. A fighter is some 110 nodes, an item on the ground five that turn all the time, and most of them stand beside
   the eye or behind it. A group that says how far it reaches (userData.round, metres round a point one metre over its
   place) is left out whole when it is out of the view (renderCity, src/render/post.js), and a fighter out of the view
   takes a new pose five times a second only (src/game/avatar.js).
   On the light page without shadows only: what is out of the view may still throw its shadow into it. */
const P = new Float64Array(24); let on = false;
// before the city is drawn: the view of this frame
function look() {
  on = LITE && !GFX.shadow; if (!on) return;
  camera.updateWorldMatrix(false, false); const f = frustumOf(camera).planes;
  for (let i = 0; i < 6; i++) { const n = f[i].normal; P[4 * i] = n.x; P[4 * i + 1] = n.y; P[4 * i + 2] = n.z; P[4 * i + 3] = f[i].constant; }
}
// whether nothing of a ball of r metres is in the view drawn last
function outside(x, y, z, r) {
  if (on) for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return true;
  return false;
}
const unseen = o => { const r = o.userData.round, p = o.position; return r !== undefined && outside(p.x, p.y + 1, p.z, r); };

export { look, unseen };
