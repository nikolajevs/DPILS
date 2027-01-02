import * as THREE from 'three';
import { MP } from './mp.js';
import { dropMaterials, makeAvatar, parseChar } from './avatar.js';
import { wear, wearable } from './wardrobe.js';
import { P } from './player.js';
import { knifeView } from './knife.js';
import { carOutside, carSelf } from './vehicles.js';
import { seatGroup, seatPose } from './car-crew.js';
import { mirrorShow, onMirror } from '../render/mirror.js';
import { puddleFigure } from '../render/puddle-self.js';
import { scene } from '../render/renderer.js';
import { STATE } from '../core/state.js';
import { $ } from '../core/env.js';

/* One figure for the mirror and both outside cameras, on foot and in a car.
   In first person it is visible only during the reflection pass. In an outside
   view the mirror uses the pose already set for this frame by selfTick. */
let av = null, key = '', root = null, gunW = -1, sight = null, last = 0;
// the figure of the character chosen now, its gun in hand; false until the files have come
function figure() {
  const sel = $('mpChar'); let k = parseChar(sel && sel.value) || 'soldier';
  if (!wearable(k)) { wear(k); k = 'soldier'; }
  if (!av || k !== key) {
    const a = makeAvatar(k); if (!a) return false;   // the files have not come yet
    if (root) { scene.remove(root); dropMaterials(root); }
    av = a; key = k; gunW = -1; root = new THREE.Group(); root.add(av.root); root.userData.noProbe = true; scene.add(root); mirrorShow(root);
  }
  if (gunW !== MP.weapon || sight !== MP.attach[MP.weapon]) {
    gunW = MP.weapon; sight = MP.attach[gunW]; av.setGun(gunW);
    if (sight !== undefined) av.setAttach(gunW, sight);
  }
  return true;
}
function step() { const now = performance.now(), dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now; return dt; }
const gone = () => P.fly || (MP.on && MP.dead);
function sit([c, i]) {
  seatGroup(root, c, i);
  seatPose(av, root, c, i, step(), { yaw: P.yaw, pitch: P.pitch, shotAt: MP.lastShot || 0, throwAt: MP.lastNade || 0, aim: MP.scope });
}
let outside = false, posed = false;
function stand() {
  posed = true; root.userData.inPuddle = true; root.userData.puddleSeat = null;
  const { yaw, pitch } = MP.footCam?.aim ?? P;
  root.position.set(P.x, P.y - P.eye, P.z); root.rotation.set(0, yaw, 0); root.visible = true;
  av.update(step(), { vx: P.vx, vz: P.vz, yaw, pitch, h: P.eye, air: P.up > 0.02, vy: P.vy, dead: false, knife: knifeView(MP.weapon, performance.now()), shotAt: MP.lastShot || 0, throwAt: MP.lastNade || 0 });
}
function selfTick() {
  posed = false;
  if (MP.footCam && figure()) {
    outside = true; stand(); MP.footCam.gun = av.gun;
    return av;
  }
  const at = MP.on && !gone() && carOutside() ? carSelf() : null;
  outside = !!at && at[0].g.visible && figure();
  if (outside) { root.userData.inPuddle = false; root.userData.puddleSeat = at[0].g; sit(at); } else if (root) root.visible = false;
}
function show() {
  if (outside) return root;   // it stands there already
  if (!(STATE.started || STATE.warmView) || gone()) return;   // warmView: made behind the card before the fight (mp.js enterFight)
  if (posed) { root.visible = true; return root; }   // glass and water in the same frame
  if (!figure()) return;
  const at = carSelf();
  if (at) sit(at); else stand();
  root.updateMatrixWorld(true);
  return root;
}
function hide() { if (root) root.visible = outside; }
onMirror(on => on ? show() : hide());
puddleFigure({ get player() { return P; }, onFoot: () => !gone() && !P.swim && !(P.wade > 0.15) && !P.lad && !carSelf(), show, hide });

export { selfTick };
