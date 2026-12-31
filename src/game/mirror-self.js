import * as THREE from 'three';
import { MP } from './mp.js';
import { dropMaterials, makeAvatar, parseChar } from './avatar.js';
import { wear, wearable } from './wardrobe.js';
import { P } from './player.js';
import { knifeView } from './knife.js';
import { carOutside, carSelf } from './vehicles.js';
import { seatGroup, seatPose } from './car-crew.js';
import { mirrorShow, onMirror } from '../render/mirror.js';
import { onPuddle } from '../render/street-mirror.js';
import { scene } from '../render/renderer.js';
import { STATE } from '../core/state.js';
import { $ } from '../core/env.js';

/* ---------- you, in the glass ----------
   The game is seen from the eyes: the screen shows only the arms and the gun, there is no body under the camera. The
   mirror of the glass (src/render/mirror.js) looks back at you from behind the wall, so for that pass alone your
   character stands where you stand: the model you chose (the select of the game panel, the soldier by default) with
   the same clips the other players see — the steps by your own velocity, the crouch, the jump, the aim of your pitch,
   the gun in hand, its flash at your shot, the throw of a grenade. Shown just before the mirror is drawn and hidden
   just after, so neither the screen nor the shadows ever see it. None while dead (the camera is someone else's then)
   and in the free flight of the view tools. The model is made on the first mirror after the models have come; a
   late character (wardrobe.js) once it is ready, the operator until then.
   In a car it sits in its seat (car-crew.js), and in the view from behind the car it is on the screen too (selfTick, every
   frame before the picture): you see yourself at the wheel, or beside the driver. */
let av = null, key = '', root = null, gunW = -1, last = 0;
// the figure of the character chosen now, its gun in hand; false until the files have come
function figure() {
  const sel = $('mpChar'); let k = parseChar(sel && sel.value) || 'soldier';
  if (!wearable(k)) { wear(k); k = 'soldier'; }
  if (!av || k !== key) {
    const a = makeAvatar(k); if (!a) return false;   // the files have not come yet
    if (root) { scene.remove(root); dropMaterials(root); }
    av = a; key = k; gunW = -1; root = new THREE.Group(); root.add(av.root); root.userData.noProbe = true; scene.add(root); mirrorShow(root);
  }
  if (gunW !== MP.weapon) { gunW = MP.weapon; av.setGun(gunW); }
  return true;
}
function step() { const now = performance.now(), dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now; return dt; }
const gone = () => P.fly || (MP.on && MP.dead);
function sit([c, i]) {
  seatGroup(root, c, i);
  seatPose(av, root, c, i, step(), { yaw: P.yaw, pitch: P.pitch, shotAt: MP.lastShot || 0, throwAt: MP.lastNade || 0, aim: MP.scope });
}
let outside = false;
function selfTick() {
  const at = MP.on && !gone() && carOutside() ? carSelf() : null;
  outside = !!at && at[0].g.visible && figure();
  if (outside) sit(at); else if (root) root.visible = false;
}
const show = on => {
  if (!on) { if (root) root.visible = outside; return; }
  if (outside) return;   // it stands there already
  if (!(STATE.started || STATE.warmView) || gone()) return;   // warmView: made behind the card before the fight (mp.js enterFight)
  if (!figure()) return;
  const at = carSelf();
  if (at) sit(at);
  else {
    root.position.set(P.x, P.y - P.eye, P.z); root.rotation.set(0, P.yaw, 0); root.visible = true;
    av.update(step(), { vx: P.vx, vz: P.vz, yaw: P.yaw, pitch: P.pitch, h: P.eye, air: P.up > 0.02, vy: P.vy, dead: false, knife: knifeView(MP.weapon, performance.now()), shotAt: MP.lastShot || 0, throwAt: MP.lastNade || 0 });
  }
  root.updateMatrixWorld(true);
};
onMirror(show); onPuddle(show, true);   // and in the puddles at your feet (src/render/street-mirror.js)

export { selfTick };
