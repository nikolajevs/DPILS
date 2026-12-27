import { camera } from './renderer.js';
import { frustumOf } from './culling.js';
import { GFX } from './lighting.js';
import { moverReach } from './lamp-shadows.js';
import { OCC, hiddenBox } from './occlusion.js';

/* ---------- what moves and shows nowhere ----------
   three goes down into every shown group and composes the matrix of each node in it before it asks whether the meshes are
   in view; behind a house it draws them all. A fighter is some 110 nodes, a car 21 draws, an altar of the hill 17 (drawn
   from three kilometres away), an item on the ground five nodes that turn all the time, and most of them stand beside the
   eye, behind it or behind the houses. A group that says how far it reaches is left out whole then (renderCity,
   src/render/post.js), and a fighter who does not show takes a new pose five times a second only (src/game/avatar.js).
   userData.round: metres round a point userData.rise (1) metres over its place; userData.tall: its top over its place, when
   that is lower than the ball; userData.placed: its matrices are read by others (the hits on a car) and stay right.
   Where there are shadows and mirrors, only what is farther than any shadow of a mover reaches (moverReach,
   src/render/lamp-shadows.js; the glass ends nearer): what does not show may still throw its shadow into the view, or stand in
   the glass. In the open city that is most of the 63 bots all the same: a computer walked 7463 nodes a frame for the 83 movers
   of the whole city, to draw a dozen of them (2026-12-27). */
const P = new Float64Array(24); let on = false, near = 0, ex = 0, ez = 0;   // near: what stands closer to the eye (ex, ez) is never left out
// before the city is drawn: the view of this frame
function look() {
  on = true; ex = camera.position.x; ez = camera.position.z; near = GFX.shadow || GFX.mirror ? moverReach() : 0;
  camera.updateWorldMatrix(false, false); const f = frustumOf(camera).planes;
  for (let i = 0; i < 6; i++) { const n = f[i].normal; P[4 * i] = n.x; P[4 * i + 1] = n.y; P[4 * i + 2] = n.z; P[4 * i + 3] = f[i].constant; }
}
// whether nothing of a ball of r metres is in the view drawn last
function outside(x, y, z, r) {
  for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return true;
  return false;
}
/* Whether nothing of o shows: out of the view, or behind the houses (src/render/occlusion.js). What the houses answer about
   a thing that stands is kept while their answer is the same one. */
const kept = new WeakMap();
function unseen(o) {
  const u = o.userData, r = u.round; if (r === undefined || !on) return false;
  const { x, z } = o.position; return !(near && Math.hypot(x - ex, z - ez) < near + r) && offScreen(o);
}
// the same of a thing near enough to throw a shadow into the view: its matrices are worked out for the shadow, but three does not look through it for things to draw
function offScreen(o) {
  const u = o.userData, r = u.round; if (r === undefined || !on) return false;
  const { x, y, z } = o.position, rise = u.rise ?? 1; if (outside(x, y + rise, z, r)) return true;
  if (!OCC.on) return false;
  let k = kept.get(o); if (!k) kept.set(o, k = { stamp: -1, x: 0, y: 0, z: 0, hid: false });
  if (k.stamp !== OCC.stamp || k.x !== x || k.z !== z || k.hid && y > k.y) { k.stamp = OCC.stamp; k.x = x; k.y = y; k.z = z; k.hid = hiddenBox(x - r, z - r, x + r, z + r, y + (u.tall ?? rise + r)); }
  return k.hid;
}

export { look, offScreen, unseen };
