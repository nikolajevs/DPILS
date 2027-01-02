import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fitStock, swatGrip, swatKnee, swatMotion } from '../src/game/swat-motion.mjs';

// Use the shipped rig and animations. No images or WebGL are needed to measure bones.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'noImages', loadMaterial: async () => new MeshBasicMaterial() }));
const file = readFileSync(new URL('../models/Soldier.glb', import.meta.url));
const { scene, animations } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
scene.scale.setScalar(0.981);
const bone = n => scene.getObjectByName(n), position = n => bone(n).getWorldPosition(new Vector3());
const chain = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map(bone);
const body = { chain, legs: true, S: bone('Hips').parent.getWorldScale(new Vector3()).x };
const rig = () => swatMotion(body, bone, [bone('ball_l'), bone('ball_r')]);
const mixer = new AnimationMixer(scene), gun = new Object3D();
const hands = { L: { w: new Vector3(0.131, 0.01, 0.505) }, R: { w: new Vector3(0, -0.047, 0.171) } };
const world = o => o.getWorldQuaternion(new Quaternion());
const forward = q => new Vector3(0, 0, 1).applyQuaternion(q);

function pose(clip, speed, right, pitch = 0, phase = 0, motion = rig(), drive = 0) {
  mixer.stopAllAction();
  const action = mixer.clipAction(animations.find(a => a.name === clip)).play();
  action.time = phase * action.getClip().duration;
  mixer.update(0);
  const moving = +(speed !== 0 || right !== 0), air = +(clip === 'Jump');
  motion.step(1 / 60, speed + drive, right, speed, right, phase, moving, air, -1);
  const turns = [bone('Hips'), ...chain].map(world);
  motion.pose(turns, { pitch, moving, crouch: +clip.startsWith('Crouch'), kick: 0 });
  const shoulder = { R: position('UpperArmR'), L: position('UpperArmL') };
  assert.ok(shoulder.L.z > shoulder.R.z, clip + ' leads with the left shoulder');
  gun.position.copy(shoulder.R).add(new Vector3(motion.side, motion.rise, motion.fore));
  gun.rotation.set(-pitch, 0, motion.roll, 'YXZ');
  for (const k of ['L', 'R']) fitStock(gun, hands[k].w, shoulder[k], motion.grip.reach);
  for (const k of ['L', 'R']) {
    const wrist = gun.localToWorld(hands[k].w.clone());
    assert.ok(wrist.distanceTo(shoulder[k]) <= motion.grip.reach + 1e-6, clip + ' grip ' + k);
  }
  assert.ok(forward(gun.quaternion).distanceTo(new Vector3(0, Math.sin(pitch), Math.cos(pitch))) < 1e-6);
  assert.ok(forward(world(bone('Head'))).angleTo(forward(gun.quaternion)) < 0.09, clip + ' looks along the barrel');
  return forward(world(bone('Spine2')));
}

for (const [clip, f, r] of [['Idle', 0, 0], ['Walk', 2, 0], ['Run', 11, 0], ['RunR', 0, 6], ['RunL', 0, -6],
  ['RunB', -6, 0], ['Crouch', 0, 0], ['CrouchF', 1.8, 0], ['Jump', 0, 0]]) {
  for (const pitch of [-0.9, 0, 0.9]) for (const phase of [0, 0.25, 0.5, 0.75]) pose(clip, f, r, pitch, phase);
}
const run = rig(), stop = rig();
pose('Run', 11, 0, 0, 0, run);
pose('Idle', 0, 0, 0, 0, stop);
assert.ok(run.rise < stop.rise - 0.1, 'sprint tucks the rifle down');
const start = pose('Run', 3, 0, 0, 0, run, 3), brake = pose('Run', 3, 0, 0, 0, stop, -3);
assert.ok(start.y < brake.y, 'leans into acceleration and rocks back when braking');

const long = { L: { w: new Vector3(0, 0, 0.69), m: new Vector3(0, 0, 0.75) } };
const grip = swatGrip(long);
assert.ok(grip.L.w.z < long.L.w.z && long.L.w.z === 0.69, 'preserve the original grip for a passenger');
assert.ok(Math.abs(grip.L.m.z - grip.L.w.z - 0.06) < 1e-6, 'preserve hand orientation');
for (const side of [0, 1]) {
  const knee = swatKnee(side, 0, 0.26, new Vector3(0, 0.8, 0), new Vector3(0, 0.4, 0.1), new Vector3(0, 0.12, 0.3));
  assert.ok(knee.z > 0 && (side ? knee.x < 0 : knee.x > 0), 'crouch bends forward and out');
}
console.log('SWAT on Soldier.glb: grip, gaze, acceleration, sprint and crouch OK');
