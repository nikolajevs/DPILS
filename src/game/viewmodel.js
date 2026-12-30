import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NO_LIFT, worldSpace } from '../render/world-space.js';
import { metalSky } from '../render/metal.js';
import { modelTextures } from '../render/shrink.js';
import { makeFlash } from './muzzle.js';
import { at, reach, relMatrix, setFrame, turnBy, turnOf } from './ik.js';
import { prop, onProps, splitNade } from './props.js';
import { KP, bladePose, poseOut } from './knife-pose.js';
import { joinParts, oneSkeleton } from './join-parts.js';

/* ---------- the AK-47 (models/fp_ak47.glb, CC BY 4.0, see models/README.md; built by tools/fp-ak.mjs) ----------
   One file, two uses. The arms of a soldier in gloves holding the rifle, rigged, with the clips idle, walk, run, fire,
   reload and equip: the view from your own eyes. And "AK47_static", the rifle alone in its rest pose with a third of
   the triangles: the players seen from the side (avatar.js). The file is in metres and looks along +z; the eyes of the
   arms are at EYE. The rest pose of the arms holds the rifle: where its hands and right shoulder are in it is what the
   players seen from the side copy (ak.hands, ak.palm, ak.shoulder).
   The same arms hold the other weapons of the game (models/fp_*.glb, avatar.js loads them): the AK is hidden, the
   weapon rides the bone of the rifle with its grip in the right palm, and the left hand is moved onto its handguard
   (HOLD below; the pistol is held out in front, the left hand under the right). The clips stay those of the AK.
   The arms hang on the camera and are drawn over everything: their vertices keep their place on the screen but their
   depth is squeezed into the first thousandth of the depth range, ordered among themselves by distance. So the rifle
   never goes into a wall you stand at, and the near plane of the city (0.09–0.3 m, src/game/loop.js) does not cut the hands. */
const FILE = 'models/fp_ak47.glb';
const EYE = new THREE.Vector3(0, 1.598, 0.022);
// where a picked-up red dot (the 510C and the MRO alike) sits on each weapon (the optic: OPTIC_MOUNT below), in the frame of its file (metres, lens +z, mount bottom y=0):
// the AK in the coordinates of its own file (the arms' bone carries it), the others from their grip (HOLD).
// The top of the receiver was measured off the models (tools/sights.mjs builds the sights to the same convention).
// The pistol's is on the top of its slide once avatar.js has levelled it.
const SIGHT_MOUNT = [
  [-0.122, 1.5035, 0.3],   // AK: on the receiver cover
  [0, 0.081, 0.165],   // Remington 870: on the receiver, ahead of the knob of its own sight
  [0.0038, 0.0425, 0.05],   // SVD
  [0.0092, 0.065, -0.06],   // Makarov: the back of the slide
  [0, 0.1125, 0.032],   // Minimi: the rail of the top cover, over the rear sight
  [0.0006, 0.104, 0.065],   // M4A1: the flat top, ahead of the folded rear sight; its EOTech goes (OWN_SIGHT)
  [0, 0.084, 0.105],   // SCAR-L: the rail ahead of its rear aperture; both its sights go (OWN_SIGHT)
  [0.001, 0.074, 0.15],   // AR-15: the flat top in place of its ACOG (OWN_SIGHT)
  [0, 0.082, 0.02],   // RG-6: the flat top of the frame, behind the drum
];
/* Looking through a red dot: eye — the middle of its window in its own file, d — how far ahead of the eye the window
   comes (metres). The models are at their true size, so the window (2.5–3.5 cm) is brought close, the same on every gun,
   and takes about a fifth of the height of the screen, the picture round it left free. */
const DOT_VIEW = { sight: { eye: [0, 0.0415, 0.02], d: 0.17 }, mro: { eye: [0.00155, 0.0495, -0.03], d: 0.13 }, optic: { eye: [-0.0076, 0.0365, -0.17], d: 0.1 } };
/* Looking over the sights the gun comes with, in the frame of its file: rear — the notch, the ring or the window the eye
   looks through, front — the top of the post; the line from one to the other is laid along the view, so the post stands
   in the notch at the middle of the screen, where the bullet goes. d: how far ahead of the eye the rear one comes; up:
   which way is up for the sights (the AK of the file is held tilted). Measured off the models (an orthographic view of
   each along and across the bore, by millimetres). The СВД has none here: its scope and the ACOG fill the screen. */
const OWN_AIM = [
  { rear: [-0.1174, 1.5169, 0.434], front: [-0.1161, 1.5159, 0.785], d: 0.17, up: [0.14, 0.99, 0] },   // АК: the notch of the leaf, the post between its ears
  { rear: [0, 0.0905, 0.101], front: [0, 0.0747, 0.74], d: 0.12 },   // Remington: the ring, the bead at the end of the barrel
  null,
  { rear: [0.0092, 0.0763, 0.008], front: [0.0092, 0.0763, 0.2], d: 0.19 },   // Makarov: the window of its micro dot
  { rear: [0, 0.1285, -0.02], front: [0, 0.1285, 0.43], d: 0.12 },   // Minimi: the aperture, the post in its ring
  { rear: [0.001, 0.1455, 0.03], front: [0.001, 0.1455, 0.3], d: 0.16 },   // M4A1: the window of its EOTech
  { rear: [0, 0.1265, 0.015], front: [0, 0.126, 0.42], d: 0.065 },   // SCAR-L: the aperture, the post
  { rear: [0, 0.117, 0], front: [0, 0.117, 0.2], d: 0.1 },   // AR-15: the eyepiece of its ACOG
  null,
];
/* The 8× optic (item_optic.glb) is 36 cm long: its rings stand 7.5 cm apart (their feet 5.5 cm behind and 2 cm ahead of
   the origin of the file, at y=0), and its tube is not in the middle of the box — the side turret pushes the box out, so
   the tube's axis is 7.6 mm to the right of the origin (x −0.0076) and 3.65 cm above the feet. Where the red dot's spot
   is would leave it hanging: the rings off the back of the receiver and the eyepiece over the stock (the AK), the
   rings in the air (the shotgun, the Minimi), the tube through the gun's own sight (the M4's EOTech, the AR-15's ACOG,
   the SCAR's rear aperture). So it has its own spots, measured off the models (the top of each gun cast down along the
   bore, the underside of the optic cast up): both rings' feet on the rail or the receiver top, the tube over the bore,
   the eyepiece about at the back of the receiver as on a real rifle, and nothing of the gun inside it — the AK's rear
   sight leaf passes 3 mm under the tube, the SCAR's tube sits between its rear aperture and its front sight post, the
   Minimi's over the aperture of its rear sight. */
const OPTIC_X = 0.0076;   // from the origin of the optic's file to the axis of its tube
const OPTIC_MOUNT = [
  [-0.122 + OPTIC_X, 1.503, 0.395],   // AK: the rings on the receiver cover, the eyepiece at its back end, over the rear sight to the handguard
  [OPTIC_X, 0.080, 0.18],   // Remington 870: on the top of the receiver
  [0.0038 + OPTIC_X, 0.041, -0.015],   // SVD: on the receiver, the objective short of the handguard
  [0.0092 + OPTIC_X, 0.064, 0],   // Makarov: on the slide (it is longer than the pistol both ways)
  [OPTIC_X, 0.116, 0.06],   // Minimi: on the rail of the top cover, over the rear sight
  [0.0006 + OPTIC_X, 0.104, 0.085],   // M4A1: on the flat top, over the folded rear sight; its EOTech goes (OWN_SIGHT)
  [OPTIC_X, 0.084, 0.21],   // SCAR-L: on the rail between the rear aperture and the front sight post
  [0.001 + OPTIC_X, 0.074, 0.13],   // AR-15: on the flat top in place of its ACOG (OWN_SIGHT)
  [OPTIC_X, 0.084, 0.06],   // RG-6: on the flat top of the frame, the objective short of the bracket over the drum
];
// where a sight of this kind sits on weapon i (the frame of its file, as SIGHT_MOUNT)
const mountOf = (kind, i) => (kind === 'optic' ? OPTIC_MOUNT : SIGHT_MOUNT)[i];
// the sight a gun file comes with, taken off while a picked-up one is mounted in its place: the M4's EOTech and
// the AR-15's ACOG stand where any sight goes, the SCAR's rear aperture right between the eye and a
// red dot, its front post in the middle of the window
const OWN_SIGHT = { 5: /^Spart_/, 6: /^(Circle001|Cube022|Cylinder011|Front_Sight)_/, 7: /^acog/ };
// the meshes of a gun's own sight (a clone keeps the names of its file), and showing them for the mounted kind
const ownSight = (i, model) => { const o = OWN_SIGHT[i], list = []; if (o) model.traverse(m => { if (m.isMesh && o.test(m.name)) list.push(m); }); return list; };
const showOwn = (i, list, kind) => { const off = !!kind && !!OWN_SIGHT[i]; for (const m of list) m.visible = !off; };
let loading = null, ak = null, settled = false;
function loadAK() {
  if (!loading) loading = new Promise(res => import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) => {   // the decoder of the packed geometry comes only with the game
    const L = modelTextures(new GLTFLoader(), { looks: true }); L.setMeshoptDecoder(MeshoptDecoder);   // smaller pictures on a touch screen (src/render/shrink.js)
    L.load(FILE, g => {
      const gun = g.scene.getObjectByName('AK47_static'); if (gun) { gun.removeFromParent(); joinParts(gun); }
      joinParts(oneSkeleton(g.scene));
      g.scene.updateMatrixWorld(true);
      const bone = re => { let f = null; g.scene.traverse(o => { if (!f && o.isBone && re.test(o.name)) f = o; }); return f; };
      const at = o => o ? o.getWorldPosition(new THREE.Vector3()) : null;
      // each hand as the soldier of the file holds the rifle: the wrist and the knuckles of the middle, index and little
      // fingers, and the palm between the wrist and the knuckles
      const hand = side => { const h = { w: at(bone(new RegExp('^DEF-hand' + side))), m: at(bone(new RegExp('^DEF-f_middle01' + side))), i: at(bone(new RegExp('^DEF-f_index01' + side))), k: at(bone(new RegExp('^DEF-f_pinky01' + side))) }; return h.w && h.m && h.i && h.k ? h : null; };
      const hands = { R: hand('R'), L: hand('L') }, palm = h => h && h.w.clone().lerp(h.m, 0.5);
      ak = { gltf: g, gun, muzzle: gun ? muzzleOf(gun) : new THREE.Vector3(), hands, palm: { R: palm(hands.R), L: palm(hands.L) }, shoulder: at(bone(/^DEF-upper_armR/)), root: bone(/^Grip_01/) };
      settled = true; res(ak);
    }, undefined, () => { settled = true; res(null); });
  }, () => { settled = true; res(null); }));
  return loading;
}
const akReady = () => ak, akSettled = () => settled;   // settled: the file has come or failed
// the muzzle of a gun: the middle of its front end, in the frame it stands in (a packed model keeps the scale of its
// geometry in its node: the points go through the world matrix)
function muzzleOf(obj) {
  obj.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(obj, true), m = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;   // the exact box: a turned model's rough one reaches past its muzzle
  obj.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.z > box.max.z - 0.012) { m.x += v.x; m.y += v.y; n++; } } });
  return m.set(m.x / Math.max(1, n), m.y / Math.max(1, n), box.max.z);
}
/* How the arms hold each weapon of the game, in the order of WEAPONS (mp.js), in the frame of its model: metres, the
   muzzle along +z, the top +y, +x its left side, the origin at its grip (tools/fp-weapons.mjs; avatar.js levels a
   tilted file). grip: where the right palm is on it; fore: where the left palm is; shift: how far it is held from
   where the AK's grip is in the rest pose of the arms (their frame: +z forward, +y up, +x to the left); draw: more of
   that for the view from the eyes only (the players seen from the side would push the stock out of their back).
   A palm is the point between the wrist and the middle knuckle, inside the hand, and it is put where the arms of the
   file have it on the AK: the right one 3.4 cm to the right of the pistol grip, just behind its back edge and three
   fifths of the way down it (so the trigger is 9 cm ahead of it); the left one 2 cm under the handguard and 1 cm out
   from its left side, the fingers wrapped round it. A palm on the middle of a gun would sink the hand into it and set
   the whole gun 5 cm to the right of where the AK is. The long guns are held where the AK is; the shotgun's pump is
   far out, so in the view from the eyes it is drawn 7 cm back and the left shoulder comes forward the rest of the way,
   6 cm (reach in ik.js; the shoulder is out of sight). The
   pistol is held out in front, the left hand cupped under the base of its grip. The players seen from the side hold
   them the same way (avatar.js). */
const HOLD = [null,
  { grip: [-0.034, -0.025, -0.06], fore: [0.034, -0.027, 0.43], shift: [0, 0, 0], draw: [0, 0, -0.07] },   // Remington 870: round the wrist of the stock, the left hand under the pump
  { grip: [-0.031, -0.053, -0.105], fore: [0.027, -0.025, 0.24], shift: [0, 0, 0] },   // SVD: the grip of the thumbhole stock, the left hand under the wooden handguard
  { grip: [-0.023, -0.021, -0.098], fore: [0.036, -0.073, -0.077], shift: [0.025, 0.05, 0.17] },   // Makarov: held out, the left hand under the base of the grip
  { grip: [-0.034, -0.033, -0.097], fore: [0.035, -0.021, 0.25], shift: [0, 0, 0] },   // Minimi: the pistol grip, the left hand under the handguard before the box
  { grip: [-0.034, -0.034, -0.03], fore: [0.034, 0.028, 0.3], shift: [0, 0, 0] },   // M4A1: the pistol grip, the left hand under the railed handguard (origin at the grip top, below the bore)
  { grip: [-0.034, -0.066, -0.025], fore: [0.034, -0.02, 0.33], shift: [0, 0, 0] },   // SCAR-L: the pistol grip, the left hand under the handguard
  { grip: [-0.034, -0.07, -0.015], fore: [0.034, -0.02, 0.29], shift: [0, 0, 0] },   // AR-15: the pistol grip, the left hand under the handguard ahead of the ACOG
  { grip: [-0.034, -0.045, -0.03], fore: [0.034, -0.065, 0.44], shift: [0, 0, 0], draw: [0, 0, -0.07] },   // RG-6: its short pistol grip; the left hand round the vertical fore grip ahead of the drum, far out as the shotgun's pump
  { grip: [-0.034, -0.03, -0.03], fore: [0.028, -0.03, 0.36], shift: [0, 0, 0.02] },   // the musket of the fortress guard (avatar.js only): round the wrist of the stock, the left hand under the barrel
];
const GIVE = 0.1;   // how far the left shoulder may come forward after the hand (metres)
const V3 = a => new THREE.Vector3(...a);

// over everything: the depth of each vertex squeezed into the near end, by its distance (up to 4 m)
const OVER = 'gl_Position.z = (-1.0 + 0.0015 * clamp(-mvPosition.z / 4.0, 0.0, 1.0)) * gl_Position.w;';
function drawOver(m) {
  metalSky(m);   // the steel of the gun in the shade: the sky in it, not a black cut-out (src/render/metal.js)
  const base = m.onBeforeCompile;   // the page's own patch (world/terrain.js) stays
  m.onBeforeCompile = function (s, r) { base.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + OVER); };
  m.customProgramCacheKey = () => 'over' + NO_LIFT;   // all of them are worldSpace: no terrain lift in the program
  return m;
}

/* The view from the eyes. update(dt, s) every frame with s = { show, nade (the grenade in hand, see nadePose, or null), knife (the knife, see knife-pose.js, or null), speed (m/s), reload (0…1, or −1), yaw, pitch, kick, climb (1 over a fence) };
   fire() at each shot, equip() when the rifle is taken. The clips are chosen by state: reload over equip over fire
   over the steps (idle, walk, run); each fades in and out, and the steps get what the others leave. The reload is
   driven by its progress, so the magazine goes in when the game's reload ends whatever its length. */
const OFFSET = new THREE.Vector3(0, 0.035, -0.015);   // the rifle a touch higher and farther than the file holds it: more of it in sight
function makeViewmodel(parent) {
  if (!ak) return null;
  const g = ak.gltf, rig = g.scene, jolt = new THREE.Group(), holder = new THREE.Group(), sway = new THREE.Group();   // jolt: the push of a shot, over everything the arms do
  rig.rotation.y = Math.PI; rig.position.set(-EYE.x, -EYE.y, EYE.z).add(OFFSET);   // the eyes on the camera, +z of the file along −z of the camera
  rig.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true;
    o.material = drawOver(worldSpace(o.material.clone()));
    if (o.material.map) o.material.map.anisotropy = 4;
  });
  const akMeshes = []; rig.traverse(o => { if (o.isMesh && /^Material\.00[07]/.test(o.material.name)) akMeshes.push(o); });   // the rifle itself, hidden under the other weapons
  sway.add(rig); holder.add(sway); holder.visible = false; jolt.add(holder); parent.add(jolt);
  // the bones of the arms (the twist bones between them follow) and the middle knuckles, that tell where a palm is
  const B = re => { let f = null; rig.traverse(o => { if (!f && o.isBone && re.test(o.name)) f = o; }); return f; };
  const arm = s => [B(new RegExp('^DEF-upper_arm' + s + '_')), B(new RegExp('^DEF-forearm' + s + '_')), B(new RegExp('^DEF-hand' + s + '_'))];
  const ARM = { R: arm('R'), L: arm('L') }, KN = { L: B(/^DEF-f_middle01L/) }, ikOk = !!(ak.root && ARM.R.every(Boolean) && ARM.L.every(Boolean) && KN.L && ak.palm.R && ak.palm.L);
  const shoulderL = ikOk ? ARM.L[0].position.clone() : null;   // where the left shoulder is put back before each clip (reach may draw it forward)
  // the rifle's bone at rest, in the frame of the arms: the other weapons ride it, from where the AK's grip is
  setFrame(rig); const restInv = ak.root ? relMatrix(ak.root, new THREE.Matrix4()).invert() : new THREE.Matrix4();
  const mixer = new THREE.AnimationMixer(rig), act = {};
  for (const c of g.animations) { const a = mixer.clipAction(c); a.play(); a.weight = 0; act[c.name] = a; }
  if (act.idle) act.idle.weight = 1;
  for (const k of ['fire', 'reload', 'equip']) if (act[k]) act[k].timeScale = 0;   // driven by hand: their time is set every frame
  const akFile = new THREE.Object3D();   // a point of the AK's own file rides the rifle's bone under this (its sights)
  if (ak.root) { restInv.decompose(akFile.position, akFile.quaternion, akFile.scale); ak.root.add(akFile); }
  const muzzle = new THREE.Object3D(), flash = makeFlash({ wrap: drawOver });
  if (ak.root) {   // the muzzle rides the bone of the rifle; its flash points along the barrel (+z of the file) in metres
    rig.updateMatrixWorld(true); muzzle.position.copy(ak.root.worldToLocal(rig.localToWorld(ak.muzzle.clone()))); ak.root.add(muzzle);
    const dir = ak.root.worldToLocal(rig.localToWorld(ak.muzzle.clone().add(new THREE.Vector3(0, 0, 0.1)))).sub(muzzle.position).normalize();
    muzzle.add(flash.group); flash.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); muzzle.updateMatrixWorld(true);
    flash.group.scale.setScalar(1 / (muzzle.getWorldScale(new THREE.Vector3()).x || 1));
  }
  const FL = new Map([[muzzle, { q: flash.group.quaternion.clone(), s: flash.group.scale.x }]]);   // how the flash sits under each muzzle
  const guns = []; let cur = 0, adsT = 0;   // the other weapons: { box (the holder on the rifle's bone), muzzle, shift, dL }
  function addWeapon(i, src) {
    const sp = HOLD[i]; if (!sp || !src || guns[i] || !ikOk) return false;
    const box = new THREE.Group(), inner = new THREE.Group(), model = src.clone(true), mz = new THREE.Object3D(), shift = V3(sp.shift).add(V3(sp.draw || [0, 0, 0]));
    model.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; o.material = drawOver(worldSpace(o.material.clone())); });
    // the holder: the frame of the arms at rest, moved to the AK's grip (and out, for the pistol), carried by the rifle's bone
    restInv.clone().multiply(new THREE.Matrix4().makeTranslation(ak.palm.R.clone().add(shift))).decompose(box.position, box.quaternion, box.scale);
    inner.position.copy(V3(sp.grip)).negate(); inner.add(model); box.add(inner); mz.position.copy(muzzleOf(src)).sub(V3(sp.grip)); box.add(mz); ak.root.add(box);
    FL.set(mz, { q: new THREE.Quaternion(), s: 1 });
    guns[i] = { box, muzzle: mz, shift, own: ownSight(i, model), dL: ak.palm.R.clone().add(shift).add(V3(sp.fore)).sub(V3(sp.grip)).sub(ak.palm.L) };
    if (attachK[i] || i === 2) placeScope(i);   // a sight mounted before the model came
    setWeapon(cur); return true;
  }
  function setWeapon(i) {
    cur = i; for (const m of akMeshes) m.visible = !guns[i];
    guns.forEach((g, k) => { if (g) g.box.visible = k === i; });
    const mz = guns[i] ? guns[i].muzzle : muzzle, p = FL.get(mz);
    mz.add(flash.group); flash.group.position.set(0, 0, 0); flash.group.quaternion.copy(p.q); flash.group.scale.setScalar(p.s);
    scopes.forEach((n, k) => { if (n) n.visible = k === i; });
    if (nadeOn || knifeOn) bare();   // a model that came while no gun is in the hands
  }
  // the picked-up sights (props.js): one per weapon, on the receiver (SIGHT_MOUNT, OPTIC_MOUNT). The AK's rides the
  // rifle's bone like the flash; the others ride their holder, from the grip of the file, and take the gun's own sight
  // off where it stands in the way (OWN_SIGHT). attach(i, kind|null) swaps it; the models may come later.
  const scopes = HOLD.map(() => null), attachK = HOLD.map(() => null);
  const keep = o => o.traverse(c => { if (c.isMesh) { c.frustumCulled = false; c.castShadow = false; c.receiveShadow = true; c.material = drawOver(worldSpace(c.material.clone())); } });
  function placeScope(i) {
    if (scopes[i]) { scopes[i].removeFromParent(); scopes[i].traverse(o => { if (o.isMesh) o.material.dispose(); }); scopes[i] = null; }
    const kind = attachK[i] || (i === 2 ? 'optic' : null);   // the СВД's own scope: its model has none, so it wears the same tube
    if (guns[i]) showOwn(i, guns[i].own, kind);
    if (!kind) return;
    const n = prop(kind); if (!n) return;
    n.userData.sight = kind; keep(n);
    if (i === 0) {
      if (!ak.root) return;
      // the spot is in the rest pose of the arms: a sight picked up in the middle of a clip must not take the pose of
      // that moment, or it hangs beside the receiver, tilted (as the holders of the other guns, addWeapon)
      restInv.clone().multiply(new THREE.Matrix4().makeTranslation(V3(mountOf(kind, 0)))).decompose(n.position, n.quaternion, n.scale);
      ak.root.add(n);
    } else {
      const g = guns[i]; if (!g) return;
      n.position.copy(V3(mountOf(kind, i))).sub(V3(HOLD[i].grip));
      g.box.add(n);
    }
    scopes[i] = n; n.visible = cur === i && !nadeOn && !knifeOn;
  }
  // every weapon of the game (WEAPONS, mp.js) has its own: the M4, the SCAR and the AR-15 were once folded onto the Minimi
  function attach(i, kind) { i = Math.max(0, Math.min(HOLD.length - 1, i | 0)); kind = kind || null; if (attachK[i] === kind && (!kind || scopes[i])) return; attachK[i] = kind; placeScope(i); }
  onProps(() => { for (let i = 0; i < HOLD.length; i++) if (attachK[i] || i === 2) placeScope(i); });
  // after the clip: the right wrist out with the pistol, the left onto the handguard of the weapon in hand while the
  // clip has it on the rifle's (not while it fetches a magazine); each hand keeps the turn the clip gave it
  const G = new THREE.Matrix4(), G3 = new THREE.Matrix3(), T = new THREE.Vector3(), D = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), Qh = new THREE.Quaternion(), Qa = new THREE.Quaternion();
  function moveHand(a, d, give) { at(a[2], T).add(d); turnOf(a[2], Qh); reach(a, T, null, give); turnOf(a[2], Qa); turnBy(a[2], Qa.invert().premultiply(Qh)); }
  function grip(gw) {
    setFrame(rig); relMatrix(ak.root, G).multiply(restInv); G3.setFromMatrix4(G);   // how the rifle's bone has moved from its rest
    if (gw.shift.lengthSq() > 0) moveHand(ARM.R, D.copy(gw.shift).applyMatrix3(G3));
    P1.copy(ak.palm.L).applyMatrix4(G); at(ARM.L[2], P2).lerp(at(KN.L, T), 0.5);
    const on = Math.min(1, Math.max(0, (0.2 - P1.distanceTo(P2)) / 0.12));
    if (on > 0) moveHand(ARM.L, D.copy(gw.dL).applyMatrix3(G3).multiplyScalar(on), GIVE);
  }
  /* The grenade in hand (mp.js, G): the same arms, the weapon gone. The right hand holds an M67 at its true size where
     the pistol grip was, its ring turned out to the left; the left hand comes in, hooks the ring and pulls the pin out,
     and drops out of sight with it. The held left button winds the throw up: the grenade goes back over the right shoulder, the
     left arm comes out ahead toward the target. The release whips it forward, the hand lets go and follows through down
     and across, and the weapon comes back up (mp.js plays the equip clip). Poses are where the middle of the grenade
     is, from the eye (metres in the frame of the arms: +x left, +y up, +z ahead); the wrist is put so that it lands
     there (reach, ik.js), the hand turned from the clip by the tilt of the moment. */
  const NADE_S = 0.5, NADE_C = 0.066;   // the in-hand M67 at its true size (the map prop is twice as big); the middle of its body above its base
  const nadeBox = new THREE.Group(), nadeIn = new THREE.Group(), pinBox = new THREE.Group(), ringMark = new THREE.Object3D();
  nadeIn.position.y = -NADE_C; nadeBox.add(nadeIn); nadeIn.add(pinBox); nadeBox.visible = false;
  let nadeFill = 0, nadeKind = '';   // 0 nothing yet, 1 the stand-in, 2 the model; of which kind
  /* The grenade of each kind in the hand, made once and kept: its materials are cloned once (drawn over the city,
     drawOver) and their programs are compiled with the samples of the warm-up (handSamples, mp.js loadModels). It was
     made anew at each change of kind, and the smoke and the napalm in the hand were not in the warm-up: the first
     smoke taken stopped the game for 0.6–0.7 s while the browser compiled their two programs (measured 2026-11-29,
     RTX 3050). held(kind): { body, pin, ring } — the pin and its ring (where the left hand hooks it) only on the frag —
     or null while the model has not come. */
  const heldK = {};
  function held(kind) {
    if (heldK[kind]) return heldK[kind];
    if (kind !== 'nade') {   // the smoke and the napalm: the whole canister in the palm, no pin to pull
      const m = prop(kind); if (!m) return null;
      const h = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).y;
      m.position.y = -NADE_C - (h - 0.2) / 2; keep(m);
      return (heldK[kind] = { body: m, pin: null, ring: null });
    }
    const parts = splitNade(); if (!parts) return null;
    keep(parts.body);
    let ring = null;
    if (parts.pin) { keep(parts.pin); const b = new THREE.Box3().setFromObject(parts.pin, true); ring = b.getCenter(new THREE.Vector3()); ring.x = b.max.x - 0.012; }   // measured loose: in the frame of pinBox, its parent to be
    return (heldK.nade = { body: parts.body, pin: parts.pin, ring });
  }
  // the stand-ins until the models come: a ball for the frag, a tube for the others (made once each too)
  const standK = {};
  function standIn(kind) {
    if (standK[kind]) return standK[kind];
    const mat = drawOver(worldSpace(new THREE.MeshLambertMaterial({ color: kind === 'napalm' ? 0x8a2a22 : kind === 'smoke' ? 0x6a7a5a : 0x3d5a2a })));
    const m = new THREE.Mesh(kind === 'nade' ? new THREE.SphereGeometry(0.066, 16, 12) : new THREE.CylinderGeometry(0.045, 0.045, 0.2, 12), mat);
    m.position.y = NADE_C; m.frustumCulled = false;
    return (standK[kind] = m);
  }
  function fillNade(kind = 'nade') {
    const h = held(kind);
    if (kind === nadeKind && nadeFill === (h ? 2 : 1)) return;
    nadeKind = kind;
    nadeIn.clear(); pinBox.clear(); nadeIn.add(pinBox);
    if (!h) { nadeIn.add(standIn(kind)); nadeFill = 1; return; }
    nadeIn.add(h.body);
    if (h.pin) { pinBox.add(h.pin); ringMark.position.copy(h.ring); pinBox.add(ringMark); }
    nadeFill = 2;
  }
  onProps(() => fillNade(nadeKind || 'nade'));
  const NP = {   // the poses: the grenade (g…) and the left wrist (l…); the turn of the right hand from the clip's (tilt: fingers down +, roll: palm up +)
    gDown: V3([-0.16, -0.40, 0.22]), gReady: V3([-0.125, -0.115, 0.33]), gBack: V3([-0.15, 0.045, 0.16]), gFwd: V3([-0.05, -0.04, 0.43]), gFollow: V3([0.09, -0.34, 0.30]),
    lDown: V3([0.22, -0.44, 0.24]), lFwd: V3([0.17, -0.165, 0.40]),
    tReady: -0.2, rReady: 0.8, tBack: -1.05, rBack: 0.25, tFwd: 0.5, tFollow: 1.1, rFollow: -0.3,
  };
  const cam0 = new THREE.Vector3(), nadeOff = new THREE.Vector3(), poleR = new THREE.Vector3(), poleL = V3([0.6, -1, -0.25]).normalize(), PR0 = V3([-0.6, -1, -0.15]).normalize(), PR1 = V3([-1, -0.35, -0.1]).normalize();
  const NV = new THREE.Vector3(), gCur = new THREE.Vector3(), lCur = new THREE.Vector3(), gT = new THREE.Vector3(), lT = new THREE.Vector3(), lRel = new THREE.Vector3(), grabAt = new THREE.Vector3(), Qt = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0), ZA = new THREE.Vector3(0, 0, 1);
  const gripL = ikOk ? ak.hands.L.w.clone().sub(ak.palm.L) : new THREE.Vector3();   // from the left palm to its wrist: the palm goes to the ring
  let nadeOn = false, pulled = false, grab = false, lAtRel = new THREE.Vector3(), clk = 0;
  if (ikOk) {   // the grenade in the right palm, from the rest pose of the file: its top along the knuckles (to the index), the ring out to the far side, where the left hand comes for it
    setFrame(rig); rig.updateMatrix(); cam0.set(0, 0, 0).applyMatrix4(rig.matrix.clone().invert());   // the eye in the frame of the arms
    const h = ak.hands.R, up = h.i.clone().sub(h.k).normalize(), fw = h.m.clone().sub(h.w).normalize(), n = new THREE.Vector3().crossVectors(up, fw).normalize();
    const x = n.clone().addScaledVector(up, -n.dot(up)).normalize(), z = new THREE.Vector3().crossVectors(x, up), c = ak.palm.R.clone().addScaledVector(n, 0.03);
    const M = new THREE.Matrix4().makeBasis(x, up, z).scale(new THREE.Vector3(NADE_S, NADE_S, NADE_S)).setPosition(c);
    relMatrix(ARM.R[2], new THREE.Matrix4()).invert().multiply(M).decompose(nadeBox.position, nadeBox.quaternion, nadeBox.scale);
    ARM.R[2].add(nadeBox);
    turnOf(ARM.R[2], Qt); nadeOff.copy(c).sub(at(ARM.R[2], T)).applyQuaternion(Qt.invert());   // the middle of the grenade from the wrist, in the turn of the hand
  }
  const cl = k => k < 0 ? 0 : k > 1 ? 1 : k, ease = k => k * k * (3 - 2 * k), eOut = k => 1 - (1 - k) ** 3, eIn = k => k * k * k;
  function nadeReset() {
    pulled = false; nadeIn.add(pinBox); pinBox.position.set(0, 0, 0); pinBox.quaternion.identity(); pinBox.scale.set(1, 1, 1); pinBox.visible = true;
    gCur.copy(NP.gDown).add(cam0); lCur.copy(NP.lDown).add(cam0);
  }
  // st = { t: seconds since the grenade was taken, pw: the charge now (0…1), rel: seconds since the release (−1 before), pwRel: the charge it went with, gone: the grenade is in the air }
  function nadePose(dt, st, speed) {
    clk += dt; setFrame(rig);
    const back = pw => ease(pw), held = st.rel < 0;
    let tilt, roll = 0;
    // the right hand: up from below, held, wound back; then the whip forward and the follow-through
    if (held) {
      const d = eOut(cl(st.t / 0.32)), b = back(st.pw);
      gT.copy(NP.gReady).lerp(NP.gBack, b); gT.lerp(NP.gDown, 1 - d);
      gT.y += Math.sin(clk * 2.1) * 0.003 + Math.sin(clk * 8.5) * 0.007 * Math.min(1, speed / 5); gT.x += Math.sin(clk * 4.25) * 0.005 * Math.min(1, speed / 5);
      tilt = NP.tReady + (NP.tBack - NP.tReady) * b + 0.3 * (1 - d); roll = (NP.rReady + (NP.rBack - NP.rReady) * b) * d;
      poleR.copy(PR0).lerp(PR1, b).normalize();
    } else {
      const r = st.rel, b0 = back(st.pwRel), from = NV.copy(NP.gReady).lerp(NP.gBack, b0), t0 = NP.tReady + (NP.tBack - NP.tReady) * b0, r0 = NP.rReady + (NP.rBack - NP.rReady) * b0;
      if (r < 0.09) { const k = eIn(cl(r / 0.09)); gT.copy(from).lerp(NP.gFwd, k); tilt = t0 + (NP.tFwd - t0) * k; roll = r0 * (1 - k); }
      else { const k = eOut(cl((r - 0.09) / 0.3)); gT.copy(NP.gFwd).lerp(NP.gFollow, k); tilt = NP.tFwd + (NP.tFollow - NP.tFwd) * k; roll = NP.rFollow * k; }
      poleR.copy(PR0);
    }
    gT.add(cam0); gCur.lerp(gT, held ? Math.min(1, dt * 26) : 1);
    turnOf(ARM.R[2], Qh); Qt.setFromAxisAngle(XA, tilt).multiply(Qa.setFromAxisAngle(ZA, roll)); Qh.premultiply(Qt);
    reach(ARM.R, T.copy(nadeOff).applyQuaternion(Qh).negate().add(gCur), poleR, 0.06);
    turnOf(ARM.R[2], Qa); turnBy(ARM.R[2], Qa.invert().premultiply(Qh));
    nadeBox.visible = held || (st.rel < 0.08 && !st.gone);   // it leaves the hand at the end of the whip, or when its flying copy comes
    // the left hand: to the ring, the pin out, away and down; then out ahead while the throw winds up, back at the release
    if (held) {
      lT.copy(NP.lDown).lerp(NP.lFwd, eOut(cl(st.pw * 1.6))).add(cam0);
      if (nadeFill === 2 && pinBox.children.length) {
        const tl = st.t;
        if (!pulled && tl > 0.12) {
          at(ringMark, grabAt).add(gripL);
          if (tl < 0.34) lT.copy(NP.lDown).add(cam0).lerp(grabAt, eOut(cl((tl - 0.12) / 0.22)));
          else { pulled = true; grab = true; lRel.copy(grabAt); }
        }
        if (pulled && tl < 0.8) {
          const k = (tl - 0.34) / 0.46, yank = NV.set(0.11, -0.015, -0.035).multiplyScalar(eOut(cl(k * 3.2)));
          lT.lerp(T.copy(lRel).add(yank), 1 - ease(cl((k - 0.3) / 0.7)));
        }
        if (pulled && tl >= 0.8) pinBox.visible = false;
      }
      lAtRel.copy(lCur);
      lCur.lerp(lT, Math.min(1, dt * 22));
    } else {
      if (pinBox.parent !== nadeIn) pinBox.visible = false;
      lCur.copy(lAtRel).lerp(T.copy(NP.lDown).add(cam0), eOut(cl(st.rel / 0.25)));
    }
    turnOf(ARM.L[2], Qh); reach(ARM.L, lCur, poleL, 0.04); turnOf(ARM.L[2], Qa); turnBy(ARM.L[2], Qa.invert().premultiply(Qh));   // the left hand keeps the turn of the clip
    if (grab) { grab = false; ARM.L[2].attach(pinBox); }   // the ring goes with the left hand from where it is now
  }
  /* The knife in hand (src/game/knife.js): the same arms, the weapon gone, the grip in the right fist as the pistol grip
     is, the blade out over the index finger, its edge to the knuckles; the left hand a loose guard. Where the hand goes
     in a blow: knife-pose.js. */
  const knifeBox = new THREE.Group(), kIn = new THREE.Quaternion(), kOff = new THREE.Vector3(), kCur = new THREE.Vector3(), klCur = new THREE.Vector3(), KO = poseOut();
  const curl = ['01', '02', '03'].map(n => [B(new RegExp('^DEF-f_index' + n + 'R')), B(new RegExp('^DEF-f_middle' + n + 'R'))]).filter(([a, b]) => a && b);   // the finger off the trigger: it lies as the next one does
  let knifeOn = false, knifeK = -1; const knives = []; knifeBox.visible = false;
  if (ikOk) {
    setFrame(rig);
    const h = ak.hands.R, up = h.i.clone().sub(h.k).normalize(), fw = h.m.clone().sub(h.w).normalize(), y = fw.clone().addScaledVector(up, -fw.dot(up)).normalize().negate(), x = new THREE.Vector3().crossVectors(y, up);
    const c = ak.palm.R.clone().addScaledVector(x, -0.03).addScaledVector(y, -0.012), M = new THREE.Matrix4().makeBasis(x, y, up).setPosition(c);
    turnOf(ARM.R[2], Qt).invert(); kOff.copy(at(ARM.R[2], T)).sub(c); kIn.setFromRotationMatrix(M).invert(); kOff.applyQuaternion(kIn); kIn.copy(Qt.multiply(kIn.invert())).invert();   // the wrist from the middle of the grip, in the turn of the knife; from that turn to the hand's
    relMatrix(ARM.R[2], new THREE.Matrix4()).invert().multiply(M).decompose(knifeBox.position, knifeBox.quaternion, knifeBox.scale);
    ARM.R[2].add(knifeBox);
  }
  function fillKnife(k) {   // the chosen one of the four (KNIFE.kinds) in the fist, each made once
    knifeK = k; if (!knives[k]) { const m = prop('knife' + k); if (m) { keep(m); knifeBox.add(knives[k] = m); } }
    knives.forEach((m, i) => { if (m) m.visible = i === k; });
  }
  onProps(() => { if (knifeK >= 0) fillKnife(knifeK); });
  function knifePose(dt, st, speed) {
    clk += dt; setFrame(rig); bladePose(st, KO);
    const run = Math.min(1, speed / 6), still = KO.fast ? 0.3 : 1;
    T.copy(KO.p).add(cam0); T.y += (Math.sin(clk * 2) * 0.003 + Math.sin(clk * 10) * 0.012 * run) * still; T.x += Math.sin(clk * 5) * 0.012 * run * still;
    kCur.lerp(T, KO.fast ? 1 : Math.min(1, dt * 24));
    for (const [a, b] of curl) a.quaternion.copy(b.quaternion);
    reach(ARM.R, T.copy(kOff).applyQuaternion(KO.q).add(kCur), PR0, 0.1);
    turnOf(ARM.R[2], Qa); turnBy(ARM.R[2], Qa.invert().premultiply(Qh.copy(KO.q).multiply(kIn)));
    const L = KP.left; T.copy(L.down).lerp(L.ready, eOut(cl(st.t / 0.32))).lerp(L.blow, KO.blow).add(cam0); T.y += Math.sin(clk * 10 + 1.6) * 0.012 * run;
    klCur.lerp(T, Math.min(1, dt * 16));
    turnOf(ARM.L[2], Qh); reach(ARM.L, klCur, poleL, 0.04); turnOf(ARM.L[2], Qa); turnBy(ARM.L[2], Qa.invert().premultiply(Qh));
  }
  const bare = () => { for (const m of akMeshes) m.visible = false; guns.forEach(g => { if (g) g.box.visible = false; }); scopes.forEach(n => { if (n) n.visible = false; }); };   // no gun in the hands
  const w = { idle: 1, walk: 0, run: 0, fire: 0, reload: 0, equip: 0 };
  let fireT = 9, equipT = 9, lastYaw = null, lastPitch = 0, swX = 0, swY = 0, glow = 0, climbT = 0;
  const dur = k => act[k] ? act[k].getClip().duration : 1;
  function update(dt, s) {
    glow = flash.tick(dt);
    // the grenade in hand: the weapon hidden, the arms posed for it; out of it, the weapon back
    const nd = s.nade && ikOk ? s.nade : null, kn = !nd && s.knife && ikOk ? s.knife : null;
    holder.visible = !!s.show || !!nd || !!kn;
    if (kn && knifeK !== kn.kind) fillKnife(kn.kind);
    if (kn && !knifeOn) { knifeOn = true; knifeBox.visible = true; bare(); kCur.copy(KP.down.p).add(cam0); klCur.copy(KP.left.down).add(cam0); }
    else if (!kn && knifeOn) { knifeOn = false; knifeBox.visible = false; if (!nd) setWeapon(cur); }
    if (nd && !nadeOn) { nadeOn = true; fillNade(nd.kind || 'nade'); nadeReset(); bare(); }
    else if (nd && (nd.kind || 'nade') !== nadeKind) { fillNade(nd.kind || 'nade'); nadeReset(); }   // another kind taken straight from the one in hand (G, then B): the hand swaps it
    else if (!nd && nadeOn) { nadeOn = false; nadeBox.visible = false; nadeIn.add(pinBox); pinBox.visible = false; if (kn) bare(); else setWeapon(cur); }
    if (!holder.visible) { lastYaw = null; return; }
    fireT += dt; equipT += dt * 1.8;
    const empty = !!(nd || kn), reloading = !empty && s.reload >= 0, equipping = !empty && !reloading && equipT < dur('equip'), firing = !empty && !reloading && !equipping && fireT < dur('fire');
    const loco = s.speed > 5 ? 'run' : s.speed > 0.6 ? 'walk' : 'idle';   // the same threshold as the body (avatar.js): the arms jog when the legs jog
    const want = { reload: reloading, equip: equipping, fire: firing };
    for (const k in want) w[k] += ((want[k] ? 1 : 0) - w[k]) * Math.min(1, dt * (want[k] ? 22 : 9));
    for (const k of ['idle', 'walk', 'run']) w[k] += ((k === loco ? 1 : 0) - w[k]) * Math.min(1, dt * 7);
    let over = w.reload + w.equip + w.fire; const k1 = over > 1 ? 1 / over : 1; over = Math.min(1, over);
    const ls = w.idle + w.walk + w.run || 1;
    for (const k of ['idle', 'walk', 'run']) if (act[k]) act[k].weight = w[k] / ls * (1 - over);
    for (const k of ['reload', 'equip', 'fire']) if (act[k]) act[k].weight = w[k] * k1;
    if (act.reload) act.reload.time = Math.max(0, Math.min(1, s.reload)) * dur('reload');
    if (act.equip) act.equip.time = Math.min(equipT, dur('equip') - 1e-3);
    if (act.fire) act.fire.time = Math.min(fireT, dur('fire') - 1e-3);
    if (act.walk) act.walk.timeScale = Math.max(0.6, Math.min(1.5, s.speed / 3.3));
    if (act.run) act.run.timeScale = Math.max(0.8, Math.min(1.3, s.speed / 9));
    if (shoulderL) ARM.L[0].position.copy(shoulderL);
    mixer.update(dt);
    if (nd) nadePose(dt, nd, s.speed); else if (kn) knifePose(dt, kn, s.speed); else if (guns[cur]) grip(guns[cur]);
    // the rifle lags a little behind a turn of the view and settles back
    if (lastYaw !== null) {
      let dy = s.yaw - lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      swX += (Math.max(-0.05, Math.min(0.05, dy * 0.6)) - swX) * Math.min(1, dt * 10); swY += (Math.max(-0.04, Math.min(0.04, (s.pitch - lastPitch) * 0.6)) - swY) * Math.min(1, dt * 10);
    }
    swX *= Math.max(0, 1 - dt * 6); swY *= Math.max(0, 1 - dt * 6);
    // aiming: the sway dies away and the sights come to the eye — the line from the rear one to the front one along the
    // view, whatever the clip does with the bone in this frame; the long scopes then hide the arms entirely (mp.js)
    adsT = s.ads || 0;
    const calm = 1 - 0.85 * adsT;
    climbT += ((s.climb || 0) - climbT) * Math.min(1, dt * (s.climb ? 14 : 8));   // over a fence (player.js vaultTry): the gun goes down and aside, the hands busy
    sway.rotation.set((-swY + (s.kick || 0) * 0.014) * calm - 0.55 * climbT, -swX * calm + 0.25 * climbT, 0.45 * climbT); sway.position.z = (s.kick || 0) * 0.01 * calm; sway.position.y = -0.12 * climbT; lastYaw = s.yaw; lastPitch = s.pitch;   // and kicks back at a shot (kick 1 → 0, mp.js)
    holder.quaternion.identity(); holder.position.set(0, 0, 0);
    const d = !empty && adsT > 0.001 ? sightLine() : 0;
    if (d) {
      const e = adsT * adsT * (3 - 2 * adsT);
      AZ.copy(AR).sub(AF).normalize(); AX.crossVectors(AU.sub(AR), AZ).normalize(); AY.crossVectors(AZ, AX);
      AQ.setFromRotationMatrix(AM.makeBasis(AX, AY, AZ)).invert(); holder.quaternion.slerp(AQ, e);
      holder.position.set(0, 0, -d * e).addScaledVector(AR.applyQuaternion(holder.quaternion), -e);
      holder.position.y -= 0.03 * Math.sin(Math.PI * e);   // on the way it comes up from below, not across the view
    }
    pushTick(dt, adsT);
  }
  // the rear sight, the front one and a point over the rear one in the frame of the holder (AR, AF, AU): of the mounted
  // sight, or the gun's own; gives how far ahead of the eye the rear one belongs, 0: nothing to aim by
  const AR = new THREE.Vector3(), AF = new THREE.Vector3(), AU = new THREE.Vector3(), AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), AM = new THREE.Matrix4(), AQ = new THREE.Quaternion();
  function sightLine() {
    const sc = scopes[cur], dv = sc && DOT_VIEW[sc.userData.sight], own = OWN_AIM[cur];
    let node, d;
    if (dv) { node = sc; AR.fromArray(dv.eye); AF.copy(AR); AF.z += 0.2; AU.copy(AR); AU.y += 0.05; d = dv.d; }
    else if (own && (cur === 0 ? ak.root : guns[cur])) {
      node = cur === 0 ? akFile : guns[cur].box; AR.fromArray(own.rear); AF.fromArray(own.front); AU.fromArray(own.up || [0, 1, 0]).multiplyScalar(0.05).add(AR); d = own.d;
      if (cur) { T.fromArray(HOLD[cur].grip); AR.sub(T); AF.sub(T); AU.sub(T); }
    } else return 0;
    node.updateWorldMatrix(true, false); holder.updateWorldMatrix(true, false); AM.copy(holder.matrixWorld).invert().multiply(node.matrixWorld);
    AR.applyMatrix4(AM); AF.applyMatrix4(AM); AU.applyMatrix4(AM); return d;
  }
  // the push of a shot: the gun goes back into the shoulder, its muzzle up and a little aside, and comes back as a
  // damped spring — turned about the shoulder, behind and under the eye. Over the sights it is held tighter.
  const PIVOT = V3([0.05, -0.16, 0.08]), PK = { z: 0, vz: 0, r: 0, vr: 0, y: 0, vy: 0 };
  function pushTick(dt, aimed) {
    for (let left = Math.min(dt, 0.1); left > 1e-5;) {   // short steps: a stiff spring at a low frame rate would ring
      const h = Math.min(left, 0.008); left -= h;
      for (const [x, v, k, c] of [['z', 'vz', 420, 30], ['r', 'vr', 340, 25], ['y', 'vy', 260, 22]]) { PK[v] += (-k * PK[x] - c * PK[v]) * h; PK[x] += PK[v] * h; }
    }
    const a = 1 - 0.55 * aimed;
    jolt.rotation.set(PK.r * a, PK.y * a, -PK.y * 0.6 * a);
    jolt.position.copy(PIVOT).applyEuler(jolt.rotation).negate().add(PIVOT); jolt.position.z += PK.z * (1 - 0.3 * aimed);
  }
  return {
    group: holder, update, act,
    fire(scale, push = 1) { fireT = 0; flash.fire(1, scale); PK.vz += 0.95 * push; PK.vr += 1.25 * push; PK.vy += (Math.random() - 0.5) * 0.9 * push; },   // push: how hard this gun kicks (gunplay.mjs GUN)
    get glow() { return glow; },   // the brightness of the flash now, for its light (mp.js)
    equip() { equipT = 0; },
    muzzle(v) { return (guns[cur] ? guns[cur].muzzle : muzzle).getWorldPosition(v); },
    addWeapon, setWeapon, attach,
    has: i => i === 0 || !!guns[i],   // the arms hold this weapon (its model has come)
    knifePoses: KP,   // as nadePoses
    canNade: ikOk,   // the arms can hold the grenade (update with s.nade)
    nadeAt(v) { return nadeBox.getWorldPosition(v); },   // where the grenade in hand is now (the arc of the aim starts there)
    nadePoses: NP,   // the poses of the throw, for tuning them in a running page
    // The first-person materials use drawOver even when the item also has a world model. The kit from the
    // server arrives after the warm-up, so include both possible attachments before the first spawn.
    handSamples() {
      const g = new THREE.Group();
      for (const k of ['nade', 'smoke', 'napalm']) { const h = held(k) || standIn(k); for (const o of [h.body || h, h.pin]) if (o) g.add(o.clone()); }
      for (let i = 0; i < 4; i++) { const m = prop('knife' + i); if (m) { keep(m); g.add(m); } }
      for (const k of ['sight', 'mro', 'optic']) { const o = prop(k); if (o) { keep(o); o.visible = false; g.add(o); } }
      return g;
    },
  };
}

export { HOLD, OPTIC_MOUNT, SIGHT_MOUNT, akReady, akSettled, drawOver, loadAK, makeViewmodel, mountOf, muzzleOf, ownSight, showOwn };
