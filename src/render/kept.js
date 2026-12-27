import * as THREE from 'three';
import { BATCH } from './batch.js';
import { frustumOf, planes } from './culling.js';
import { LITE } from './device.js';
import { OCC } from './occlusion.js';
import { ORDER } from './order.js';
import { camera } from './renderer.js';

/* ---------- what of the still city is in view, kept from frame to frame ----------
   Every frame three walked some 700 meshes and batches of the city that never move, worked out the matrix of each, asked
   each whether it is in view (45 thousand boxes of the runs, src/render/batch.js) and made its list of the draws anew: 2.5 ms
   of the 7.5 a frame took the processor by Unity Square, and the list was nearly always the one of the frame before
   (an RTX 3050 laptop, 1920 × 912, 2026-12-27).

   Here that is asked of a view a little wider than the eye's (TURN each way and more where the look is turning to, from anywhere within GO of the eye), and
   the answer is good until the eye looks out of that view, until the houses hide something else (OCC.stamp,
   src/render/occlusion.js), or until something of the city comes, goes, or is shown or hidden (the same things offered in the
   same order; BATCH.turned: the pieces of the batches). A player who stands asks next to never, one who runs and looks round some fifteen
   times a second. What it holds goes straight into three's list of draws, once three has put there what moves (orderFrame,
   src/render/order.js), and three never walks it. In the band round the edge a few calls more go out than are seen.

   Which: what src/render/culling.js (cover) and src/render/batch.js have given a property `still`: fits() — it is as it was
   when its boxes were made, has been to the video card once, and is opaque (what is transparent three sorts by its
   distance each frame) —, seen() — whether some of it is in the view that planes() has loaded —, and ways(GO) — its triangles
   that face an eye within GO of this one, where that is worth asking.
   A phone and the built-in graphics (LITE) go without: the card is what holds them, and the wider view costs it.
   KEPT.off = true (window.__city.KEPT): all of it through three again, to compare. */
const KEPT = { able: ORDER.able && !LITE, off: false, frames: 0, asked: 0, things: 0 };
/* The view is wider still on the side the look is turning to: by where it will be in LEAD seconds, or a turn would leave a
   view of a fixed width behind every other frame */
const TURN = 2 * Math.PI / 180, GO = 0.75, LEAD = 0.15, MOST = 14 * Math.PI / 180;   // GO: metres
const offered = [], before = [], pool = [];
let items = [];
const seenAs = { stamp: -1, on: false, turned: -1, fov: 0, aspect: 0, far: 0 };
const WIDE = new THREE.Frustum(), E0 = new THREE.Vector3(1e9, 0, 0), E = new THREE.Vector3(), F = new THREE.Vector3(), V = new THREE.Vector3(), PM = new THREE.Matrix4();

const F1 = new THREE.Vector3(), DF = new THREE.Vector3(); let at = 0;   // where the look was the frame before; how fast it turns, a second
function turning() {
  const now = performance.now(), dt = Math.max(0.004, (now - at) / 1000); at = now; F.set(0, 0, -1).transformDirection(camera.matrixWorld);
  V.copy(F).sub(F1).divideScalar(dt); DF.lerp(V, Math.min(1, dt / 0.03)); F1.copy(F);
}
// the frustum f of the eye, wider: its sides leant outwards, all of it GO metres farther out
function widen(f) {
  for (let i = 0; i < 6; i++) {
    const p = f.planes[i], q = WIDE.planes[i]; q.copy(p);
    if (i < 4) { V.copy(F).addScaledVector(p.normal, -F.dot(p.normal)).normalize(); const lean = Math.min(MOST, TURN + LEAD * Math.max(0, -DF.dot(p.normal))); q.normal.multiplyScalar(Math.cos(lean)).addScaledVector(V, Math.sin(lean)); q.constant = -q.normal.dot(E); }
    q.constant += GO;
  }
}
// whether all the eye sees now lies in the wide view of the last time: the eye near its place, the corners of the look inside its sides
function inside() {
  if (E.distanceToSquared(E0) > GO * GO) return false;
  const t = Math.tan(camera.fov * Math.PI / 360), w = t * camera.aspect, m = camera.matrixWorld.elements;
  for (let k = 0; k < 4; k++) {
    const a = k & 1 ? w : -w, b = k & 2 ? t : -t; V.set(m[0] * a + m[4] * b - m[8], m[1] * a + m[5] * b - m[9], m[2] * a + m[6] * b - m[10]);
    for (let i = 0; i < 4; i++) if (WIDE.planes[i].normal.dot(V) < 0) return false;
  }
  return true;
}
// a thing of the city that is shown → whether it is ours to draw; else three does
const start = () => { offered.length = 0; };
function offer(o) { const s = o.still; if (!s || !s.fits() || o.children.length) return false; offered.push(o); return true; }
// all of them have been offered: what of them is in view → items, as three lists them
function settle() {
  E.setFromMatrixPosition(camera.matrixWorld); const f = frustumOf(camera), s = seenAs; KEPT.frames++; turning();
  let same = s.stamp === OCC.stamp && s.on === OCC.on && s.turned === BATCH.turned && s.fov === camera.fov && s.aspect === camera.aspect && Math.abs(s.far - camera.far) < 1 && offered.length === before.length && inside();
  for (let i = 0; same && i < offered.length; i++) same = offered[i] === before[i];
  if (!same) {
    KEPT.asked++; s.stamp = OCC.stamp; s.on = OCC.on; s.turned = BATCH.turned; s.fov = camera.fov; s.aspect = camera.aspect; s.far = camera.far; E0.copy(E);
    widen(f); planes(WIDE); PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); items = [];
    for (let i = 0; i < offered.length; i++) {
      const o = before[i] = offered[i]; if (!o.still.seen() || o.still.ways && !o.still.ways(GO)) continue;
      const it = pool[items.length] ||= { id: 0, object: null, geometry: null, material: null, materialVariant: 0, groupOrder: 0, renderOrder: 0, z: 0, group: null };
      V.copy((o.boundingSphere || o.geometry.boundingSphere).center).applyMatrix4(o.matrixWorld).applyMatrix4(PM);
      it.id = o.id; it.object = o; it.geometry = o.geometry; it.material = o.material; it.materialVariant = o.isInstancedMesh ? 2 : 0; it.renderOrder = o.renderOrder; it.z = V.z;
      items.push(it);
    }
    before.length = offered.length; for (let i = items.length; i < pool.length && pool[i].object; i++) pool[i].object = pool[i].geometry = pool[i].material = null;
    KEPT.things = items.length;
  }
}
// into three's list of what is opaque, before it is sorted
function into(opaque) { for (const it of items) opaque.push(it); }

export { KEPT, into, offer, settle, start };
