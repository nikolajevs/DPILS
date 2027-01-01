import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BODY as LOOKS, SHEER } from './car-looks.mjs';
import { HX, HY, hide, reduceMotion } from '../core/env.js';
import { LITE, TOUCH } from '../render/device.js';
import { PAD, ctl, padKey } from './pad-hint.js';
import { CAR_SPEED, POST, U, camera, renderer, scene } from '../render/renderer.js';
import { onePass, worldSpace } from '../render/world-space.js';
import { carBody } from '../render/metal.js';
import { modelTextures } from '../render/shrink.js';
import { normalFormat, packing } from '../render/pack.js';
import { sendAhead } from '../render/send-ahead.js';
import { addMover } from '../render/lamp-shadows.js';
import { CARS } from '../../server/combat.mjs';
import { CAR_SPEC, CITY_ID, SLOW, WATER_CAR as AQUA, applyImpulse, bodyBox, carDrowned, carImpulse, carsMeet, carsOverlapY, carVel, driveStep, exitSpots, flatSag, freeSeats, gearRpm, groundPose, hitBodyOnce, hitPoint, inBody, isCarKind, nearDoor, ladenMass, newRiders, occupied, pushOut, roadUnder, seatOf, settleParkedCar, standUp, toLocal, toWorld, waterStep, wheelSpots, wheelStroke } from '../../server/vehicles.mjs';
import { railTop } from '../world/tracks.js';
import { AREAS, CARROAD, COL, POLE_DOWN, POLE_TAG, buildingAt, inWater, onCarriage, onRoad } from '../world/data.js';
import { WB, wet, wetGround } from '../world/water-body.js';
import { pip } from '../core/util.js';
import { parkingPaved } from '../landmarks/parking.js';
import { hitPole, knockByKey, poleBump, poleFx, polesDown, raisePoles, tickPoles } from '../world/poles.js';
import { hedgeUnder, pressHedge, raiseHedges } from '../landmarks/hedges.js';
import { HEDGE_TAG } from '../world/climb-tags.mjs';
import { SKIN } from '../world/fence-break.mjs';
import { breakBay, breakable, hitFence, mendBay, mendFences, tickFences } from '../world/fence-fall.js';
import { terrainH, walkLift } from '../world/terrain.js';
import { roadHeightAt, wheelGround } from '../world/road-surface.js';
import { walkH } from '../world/walkgrid.js';
import { archWallBlocks } from '../world/rigas-arch-profile.mjs';
import { upLow } from '../world/underpass.js';
import { rbLow } from '../world/bridge-railway.js';
import { wallBottom, wallTop } from '../buildings/roofs.js';
import { P, keys, touch } from './player.js';
import { SET, keyName } from './settings.js';
import { VEH } from './veh-col.js';
import { inSolid, solidPush } from './solids.js';
import { makeCarContact, placeCarContact } from './car-contact.js';
import { placeWheels } from './car-wheels.mjs';
import { STATE } from '../core/state.js';
import { glassCars, glassSample, glassTemplate, tickCarGlass } from './car-glass.js';
import { dentCar, dentModel, dropDents, hurtCar, readyDents, syncDamage } from './car-damage.js';
import { packWear } from '../../server/breakdown.mjs';
import { breakdownInit, engineDead, flats, repairing, tellWear, tornTyres, wearFx, wearMsg, wearSync, wearTick } from './breakdown.js';
import { beamOff, carLights, disposeCarLights, lensSample } from './car-lights.js';
import { dry, filling, fuelMsg, gaugeTick, tellFuel } from './petrol.js';
import { BASE, NET } from './net-clock.mjs';
import { steerTurn } from './car-crew.js';
import { farCar, farCarSample, farKind } from './car-far.js';
import { paintModel } from './car-paint.js';
import { paintOf } from './car-paints.mjs';
import { endRoll, rollFx, rollInit, slamHit } from './car-roll.js';
import { bellyFx, bellyInit, endBelly } from './car-belly.mjs';
import { splashFx, splashInit } from './car-splash.mjs';
import { wetBlot, wetClear, wetTick, wetTrack } from './wet-tracks.js';
import { puddleAt, stir, stormWet } from '../render/puddles.js';
import { tyrePuff, waterSplash, wheelSpray } from './nades.js';
import { fenceCrash, nadeBounce, playSound, puddleSound, soundBuf, splashSound } from './sfx.js';
import { ENGINES, engineFails, engineNode, engineReady } from './engine-sound.js';
import { cabinSeal, doppler, roadNoise, tyreMix } from './vehicle-audio.mjs';
import { angleDelta, updateChase } from './vehicle-camera.mjs';
import { groundH } from '../fortress/ground-height.js';
import { onBridge } from '../fortress/works.mjs';

/* ---------- the cars of the players: driving the car of the garage (server/vehicles.mjs, game.mjs) ----------
   The car chosen in the garage (the kit's car, hello.car) waits beside its owner when he comes into the fight: the page
   finds it a place by the kerb of the nearest street in front of him (or on open ground) and asks the server to park
   it there ('park'). It does so again at a respawn more than 120 m from it — the car comes along to the new spot.
   E (SET.keys.use) by a car — his own or anybody's, all are open to all — puts the player behind the wheel, or, when
   somebody sits there, into the free passenger's seat nearest to him; the server confirms ('car' with him as the driver,
   'riders' with him in a seat). SET.keys.carSeat moves him over to the next free seat, at the wheel the keys of the
   weapons 1–5 to the seat of that number (1 — the wheel).
   At the wheel:
   - W / S (and the arrows, and the left thumb's joystick) — the gas, the brake and the reverse; A / D — the steering;
     Space — the handbrake; T (SET.keys.carView) — the view from behind the car or from the driver's seat;
     X (SET.keys.dsc) — the electronics: on, the car grips and goes where it is steered; off, it drifts (carDsc);
     R (SET.keys.reload) — a stuck or overturned car set free (carRescue);
     G (SET.keys.grenade) — the horn while it is held (carHorn);
   - the page drives the car itself (driveStep: the ground under each wheel, the kerbs, the walls, the flight off a
     ledge) and reports it in its state (c); the server checks its speed, seats the driver in it, judges the run-over
     (a body met at speed is hurt and thrown) and stops the bullets at its metal below the beltline — the glass above
     lets them through, so the driver can be shot through the windows;
   - no gun in the hands, no grenade, no sight; the camera is the player's own (the mouse turns the look around the
     car, the look follows the car's turns and drifts back behind it a second after the mouse rests);
   - E again gets out at the driver's door (or the first free side), once the car is slower than 6 m/s.
   A passenger (CAR.ride, his seat CAR.seat) goes where the car goes, drawn from the driver's snapshots (rideStep): he
   looks around, has the same two views — from the seat his gun is in his hands (armed, rideAim), he shoots and throws
   grenades out of the windows, his own car and those in it do not stop them — and gets out at his own door at any speed.
   The others see the car standing ('car') or moving (the snapshots' c, drawn a little in the past like the bodies: net-clock.mjs), with
   its wheels turning and steering and the figures of those in it sitting inside (car-crew.js); their engines are heard within 70 m.
   The car never leaves the garage, whoever drives it in the fight: it stays where it stood when its driver dies and goes
   with its owner when he leaves the fight (with others in it — once they are out).
   The poles by the streets are steel and concrete (src/world/poles.js, pole-fall.mjs): the energy of the knock goes into
   the foot of the lamp, the traffic light or the sign. A weaker one bends it and stops the car, a stronger one breaks it
   off, and the car goes on with what is left; the page tells the server ('knock'), which tells the others. A tram pole
   stands whatever hits it. */
const H = { send: () => {}, me: () => 0, alive: () => false, arena: () => null, audio: () => null, spot: () => ({ d: 1e9, pan: 0 }), onEnter: () => {} };
function carInit(hooks) {
  Object.assign(H, hooks); breakdownInit(H);
  const near = { audio: () => H.audio(), spot: (x, y, z) => H.spot(x, y, z), own: c => c === CAR.me || c === CAR.ride };
  rollInit({ ...near, ground: carGround });
  bellyInit({ ...near, seal: c => cabinSeal(c, CAR.view && !CAR_SPEC[c.kind].saddle), loop: loopOf,
    thud: (vol, lp, pan) => { const A = H.audio(); if (A) playSound(A.ctx, A.out, 'car-thud', { vol, lp, pan, rate: 0.85 + Math.random() * 0.25 }); } });
}
const CAR = { kind: '', me: null, ride: null, seat: 0, rode: false, outAt: -1e9, view: 0, wantIn: 0, lookT: 0, lastYaw: 0, lastPitch: 0, camD: 0, camY: null, chase: {}, shake: 0, jolt: null, crashAt: 0, tipT: 0, eng: null, startAt: 0, sayT: 0, fov: 0, stalled: false, wetSaid: false, under: 0, dsc: true, free: false, stuck: 0, home: null };   // stalled: the engine drowned (carWater)
let speedFx = null;
function speedFxSet(k) {
  CAR_SPEED.value = k;
  if (!speedFx) return;
  const opacity = (Math.round(Math.sqrt(k) * 50) / 50).toFixed(2), blur = (k * 32).toFixed(1) + 'px';
  if (speedFx.style.getPropertyValue('--car-speed-k') !== opacity) speedFx.style.setProperty('--car-speed-k', opacity);
  if (speedFx.style.getPropertyValue('--car-speed-blur') !== blur) speedFx.style.setProperty('--car-speed-blur', blur);
}
try { CAR.dsc = localStorage.getItem('dpils.carDsc') !== '0'; } catch (e) {}
const cars = new Map(); glassCars(() => cars.values());   // the owner's id → { id, kind, x, y, z, yaw, pitch, roll, v, steer, spin, driver, riders, buf, g, parts, eng }
const crew = new Map();   // the id of a player in a car, at the wheel or not → [the car, his seat]: his figure sits in it (car-crew.js)

/* ---------- the models (models/car_*.glb, tools/car.mjs): loaded once a car of that kind is on the field ---------- */
const FILES = Object.fromEntries(CARS.map(c => [c.key, c.file]));
// Only the material features of the GLBs are needed by renderer.compile (car-looks.mjs). Keep the models themselves
// on demand: the server tells us which cars are on the field only after the player joins.
export function carSample() {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(), map = new THREE.Texture(), tint = new THREE.PlaneGeometry();
  tint.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(12).fill(255), 3, true));   // shadeBody
  const map1 = new THREE.Texture(), normalMap = new THREE.Texture(); map1.channel = 1; if (packing()) normalMap.format = normalFormat();   // a packed one is another program (src/render/pack.js)
  tint.setAttribute('uv1', tint.attributes.uv);
  const says = { map: { map }, map1: { map: map1 }, mr: { metalnessMap: map, roughnessMap: map }, mr1: { metalnessMap: map1, roughnessMap: map1 }, nrm: { normalMap }, ao: { aoMap: map }, em: { emissiveMap: map }, one: { side: THREE.FrontSide } };
  for (const [looks, transparent] of [[LOOKS, false], [SHEER, true]]) for (const look of looks) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ transparent, side: THREE.DoubleSide, vertexColors: !transparent }, ...look.split(' ').map(k => says[k])));
    g.add(new THREE.Mesh(transparent ? geo : tint, carBody(onePass(worldSpace(m)))));
    if (transparent) g.add(glassSample(geo, m));
  }
  g.add(makeCarContact(CAR_SPEC[CARS[0].key])); g.add(lensSample()); const far = farCarSample(); if (far) g.add(far);
  return g;
}
const tpl = new Map();
let loaderP = null;
function loader() {
  return loaderP || (loaderP = import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) => {
    const L = modelTextures(new GLTFLoader(), { looks: LITE, once: true }); L.setMeshoptDecoder(MeshoptDecoder); return L;   // smaller pictures on a touch screen (src/render/shrink.js), packed ones where the card can (pack.js); looks: the far models read them (car-far.js)
  }));
}
/* The car of the garage stands by its owner from the first second of a fight: its file, the packing of its ten pictures and their
   way to the video card fell into that second. A computer fetches the kind of the last fight while the player is in the lobby. */
/* A model that comes in the middle of a fight is made ready a few milliseconds in a frame: in one go it held the game for 60 ms
   (an E60, RTX 3050, 2026-12-30). breathe(most): the next frame, once this turn has taken more than most ms */
let spell = 0;
function breathe(most = 4) { return STATE.mp && performance.now() - spell > most ? new Promise(r => requestAnimationFrame(() => setTimeout(() => { spell = performance.now(); r(); }))) : undefined; }
const LAST_KIND = 'dpils.carKind';
export function carSoon() { try { const k = localStorage.getItem(LAST_KIND); if (isCarKind(k)) model(k); } catch (e) { /* at the join then */ } }
function model(kind) {
  if (!tpl.has(kind)) tpl.set(kind, loader().then(L => new Promise(res => L.load(FILES[kind], async g => {
    spell = performance.now();   // the loader has had its share of this turn: what follows goes on in turns of its own (breathe)
    g.scene.traverse(o => { if (o.isMesh) { carBody(onePass(worldSpace(o.material))); o.castShadow = true; o.receiveShadow = true; o.userData.shared = true; } });   // the clones share it: nothing is disposed with a car
    try { await breathe(0); shadowParts(g.scene); await shadeBody(g.scene, CAR_SPEC[kind]); await breathe(0); await glassTemplate(kind, g.scene, breathe); } catch (e) { console.error(e); res(null); return; }
    sendAhead(g.scene).then(() => res(g.scene));   // its pictures first, one a frame (src/render/send-ahead.js)
  }, undefined, () => res(null)))).catch(() => null));
  return tpl.get(kind);
}
/* What of a car casts its shadow: the body and the tyres. The shadow of what moves is drawn anew every frame, for the
   sun and for each street lamp near, and a parked car took part with every opaque piece of its model — the seats, the
   brake discs, the badges, all inside the outline of the body: 19 pieces of a VAZ, each in three or four maps, 78 draw
   calls a frame; the rims of a BMW alone are 90 000 triangles. So of the body and of each wheel only the largest piece
   casts, and a spare wheel (a piece of the body in the material of the tyres) */
function shadowParts(m) {
  m.updateMatrixWorld(true);
  const wheels = partsOf(m).wheels, at = new Map(), box = new THREE.Box3(), size = new THREE.Vector3();
  m.traverse(o => {
    if (!o.isMesh || o.material.transparent) return;
    let w = null; for (let p = o; p; p = p.parent) if (wheels.includes(p)) { w = p; break; }
    const l = box.setFromObject(o).getSize(size).length(); let g = at.get(w); if (!g) at.set(w, g = []); g.push({ o, l });
  });
  const cast = new Set(), tyres = new Set();
  for (const [w, g] of at) { const o = g.reduce((a, b) => (b.l > a.l ? b : a)).o; cast.add(o); if (w) tyres.add(o.material); }
  for (const { o } of at.get(null) || []) if (tyres.has(o.material) && !cast.has(o) && wheels.every(Boolean) && box.setFromObject(o).getSize(size).length() < 1.3) cast.add(o);
  m.traverse(o => { if (o.isMesh && !cast.has(o)) o.userData.noCast = true; });   // src/render/lamp-shadows.js prep
}
/* The light that does not reach the car's own low and hidden places, laid into the colours of its vertices once (the
   clones share them): the sills darken towards the road, the floor, the wheel arches and the inner sides of the wheels
   are dark, the rubber is darker than its picture. The model alone was lit evenly down to the road, the arches as bright
   as the wings, and the car looked cut out and laid over the city */
const low = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
async function shadeBody(m, S) {
  m.updateMatrixWorld(true);
  const wheels = partsOf(m).wheels, v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), hub = new THREE.Vector3(), done = new Map(), all = [];
  m.traverse(o => { if (o.isMesh && !o.material.transparent) all.push(o); });
  for (const o of all) {
    let w = null; for (let p = o; p; p = p.parent) if (wheels.includes(p)) { w = p; break; }
    if (done.has(o.geometry)) o.geometry = o.geometry.clone();   // one geometry in two places: each has its own shade
    done.set(o.geometry, o);
    const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal, c = new Uint8Array(pos.count * 3); nm.getNormalMatrix(o.matrixWorld); if (w) w.getWorldPosition(hub);
    for (let i = 0; i < pos.count; i++) {
      if (!(i & 1023)) await breathe();
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (nor) n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); else n.set(0, 0, 0);
      let k;
      if (w) {
        const r = Math.hypot(v.x - hub.x, v.y - hub.y) / S.wheelR, out = (v.z - hub.z) * Math.sign(hub.z);
        k = (0.25 + 0.75 * low(-0.12, 0.02, out)) * (r > 0.66 ? 0.3 : 0.8);
      } else {
        k = 0.34 + 0.66 * low(0.12, 0.72, v.y);
        if (v.y < 0.55) k *= 1 - 0.7 * low(0.3, 0.9, -n.y);   // the floor
        for (const x of [S.wb / 2, -S.wb / 2]) {   // an arch: what is under the wing, not the wing itself, which narrows to the nose
          const r = Math.hypot(v.x - x, v.y - S.wheelR), z = Math.abs(v.z); if (r > S.wheelR * 1.5) continue;
          const skin = z > S.hw - 0.35 ? Math.max((n.x * (v.x - x) + n.y * (v.y - S.wheelR)) / r, n.z * Math.sign(v.z)) : 0;
          k *= 0.18 + 0.82 * Math.max(low(S.hw - 0.1, S.hw - 0.04, z), low(0.15, 0.5, skin));
        }
      }
      c[3 * i] = c[3 * i + 1] = c[3 * i + 2] = Math.round(255 * k);
    }
    o.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); o.material.vertexColors = true;
  }
}
function partsOf(m) {   // the nodes tools/car.mjs leaves apart: the four wheels at their hubs and the steering wheel
  let root = null; m.traverse(o => { if (!root && o.userData && o.userData.hubs) root = o; });
  const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => m.getObjectByName(n) || null);
  for (const w of wheels) if (w) w.rotation.order = 'YZX';   // rolled about the axle, then steered
  const steer = m.getObjectByName('steer'), ax = root && root.userData.steerAxis ? new THREE.Vector3(...root.userData.steerAxis).normalize() : null;
  return { wheels, wheelR: root?.userData.wheelR, steer: steer && ax ? steer : null, ax };
}
function carOf(id, kind) {
  let c = cars.get(id);
  if (c && c.kind !== kind) { removeCar(id); c = null; }
  if (!c) {
    c = { id, kind, paint: paintOf(id, kind), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, v: 0, vl: 0, steer: 0, spin: 0, spinR: 0, slip: 0, vy: 0, air: false, wy: null, driver: 0, riders: newRiders(kind), buf: [], g: new THREE.Group(), parts: null, eng: null,
      pitchRate: 0, rollRate: 0, loads: null, settled: false, pyaw: 0, ax: 0, ay: 0,
      wheelSpin: [0, 0, 0, 0], brakeSlip: null, trk: Array.from({ length: 4 }, () => ({ on: false, puffs: 0 })) };
    const spec = CAR_SPEC[kind];
    c.contact = makeCarContact(spec);
    c.g.visible = false; c.g.name = 'car-' + kind; c.g.userData.noProbe = true;
    const reach = Math.hypot(-spec.x0, spec.hw, spec.h); c.g.userData.round = reach + 1.5; c.g.userData.placed = true;   // behind the houses it is not drawn (src/render/out-of-view.js)
    scene.add(c.g, c.contact); addMover(c.g, reach); cars.set(id, c);
    model(kind).then(t => { if (!t || cars.get(id) !== c) return; const m = t.clone(true); paintModel(m, kind, c.paint); c.g.add(m); c.parts = partsOf(m); dentModel(c, m); farKind(kind, t, partsOf(t).wheels); });
  }
  return c;
}
function removeCar(id) {
  const c = cars.get(id); if (!c) return;
  if (CAR.me === c) leaveSeat();
  if (CAR.ride === c) leaveRide();
  disposeCarLights(c); dropDents(c); hornOff(c); if (CAR.horn === c) CAR.horn = null;
  scene.remove(c.g, c.contact); c.contact.geometry.dispose(); c.contact.material.dispose();
  engineStop(c.eng); c.eng = null; endRoll(c); endBelly(c); cars.delete(id); rebuildCrew();
}
function rebuildCrew() { crew.clear(); for (const c of cars.values()) { if (c.driver) crew.set(c.driver, [c, 0]); c.riders.forEach((id, k) => { if (id) crew.set(id, [c, k + 1]); }); } }
function resetBrakes(c) {
  c.kerbDrop = null;
  c.gas = c.rev = c.held = c.shaft = c.shaftV = c.boost = 0; c.stood = undefined; c.load = undefined; c.slam = c.strike = null; c.scrape = 0;   // the engine and its shafts at rest, nothing left of a knock
  c.brakePedal = 0; c.brakeRim = c.brakeSlip = null;
  for (const t of c.trk) { t.on = false; t.puffs = 0; }
}

// The same sprung chassis frame used for the driver's seat and transmitted to observers.
const MB = new THREE.Matrix4(), VX = new THREE.Vector3(), VY = new THREE.Vector3(), VZ = new THREE.Vector3();
function place(c, dt) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  VX.set(fx * cp, sp, fz * cp);
  VZ.set(-fz * cr - fx * sp * sr, cp * sr, fx * cr - fz * sp * sr);
  VY.crossVectors(VZ, VX);
  c.g.quaternion.setFromRotationMatrix(MB.makeBasis(VX, VY, VZ)); c.g.position.set(c.x, c.y, c.z); c.g.visible = true;
  const p = c.parts; if (!p) return;
  placeWheels(c, dt, VX.y, VY.y, VZ.y);
  if (p.steer) p.steer.quaternion.setFromAxisAngle(p.ax, -c.steer * steerTurn(c.kind));
}

/* ---------- the messages of the server ---------- */
function carHello(m) {
  carClear();
  CAR.kind = isCarKind(m.car) ? m.car : '';
  if (CAR.kind) model(CAR.kind);   // fetched while the player is still at the spawn, if the lobby has not yet (carSoon)
  try { localStorage.setItem(LAST_KIND, CAR.kind); } catch (e) { /* asked for at the next join then */ }
  for (const a of m.cars || []) carMsg(a);
}
// who sits in the passengers' seats: the own player is put into his, or let out of it
function setRiders(c, r) {
  c.riders = Array.isArray(r) ? r : newRiders(c.kind); rebuildCrew();
  const me = H.me(), i = me ? c.riders.indexOf(me) + 1 : 0;
  // a message sent before the server heard that he got out does not pull him back in
  if (i) { if (CAR.ride === c || CAR.me === c || CAR.wantIn || performance.now() - CAR.outAt > 1000) takeRide(c, i); }
  else if (CAR.ride === c) leaveRide();
}
// 'riders' of the server: a passenger got in, out or over to another seat
function carRiders(m) {
  const c = carNamed(m.id); if (!c) return;
  const was = c.riders.filter(Boolean).length, mine = CAR.ride === c; setRiders(c, m.r);
  if (mine === (CAR.ride === c) && was !== c.riders.filter(Boolean).length && c.g.visible) doors(c, false);
}
// a car placed, taken or let go: [id, kind, x, y, z, yaw, pitch, roll, driver, damage, dents, riders, v, vl, r, by, petrol, wear]
function carMsg(a, up = false) {   // up: one of the city's that wakes (wakeCar)
  if (!Array.isArray(a) || !isCarKind(a[1])) return;
  if (!up && sleeps(a)) { asleep.set(a[0], a); return; } asleep.delete(a[0]);
  const [id, kind, x, y, z, yaw, pitch, roll, d] = a, c = carOf(id, kind), me = H.me();
  syncDamage(c, a[9], a[10]);
  const localPark = !c.driver && c.wy && d === me && CAR.wantIn && Math.hypot(c.x - x, c.z - z) < 0.03 && Math.abs(c.yaw - yaw) < 0.002;
  if (!!c.driver !== !!d && c.driver !== me && d !== me && c.g.visible) {   // another got in (his engine starts) or out (it dies)
    doors(c, false);
    if (d) c.startAt = performance.now(); else { engineStop(c.eng, true); c.eng = null; }
  }
  c.driver = d || 0; setRiders(c, a[11]); wearSync(c, a[17], CAR.me === c && d === me);
  if (CAR.me === c) { if (c.driver === me) return; leaveSeat(true); }   // the server let go of me (a death, a respawn): out of the seat
  c.fuel = Number.isFinite(a[16]) ? a[16] : undefined;
  if (localPark) { takeSeat(c); return; }   // retain the parked suspension pose the driver is looking at
  if (d) { c.shove = 0; c.coast = 0; }
  const cv = a[12], cvl = a[13], cr = a[14], by = a[15] || 0;
  if (!d && c.shove) { if (by === me) return; c.shove = 0; }   // this page takes it to its stop; another's knock has taken it over
  // let go on the move, or shoved: another's page takes it to its stop, it is drawn by the snapshots till then
  if (!d && by && c.g.visible) { Object.assign(c, { v: cv || 0, vl: cvl || 0, r: cr || 0, coast: 1, settled: false }); return; }
  // where it stopped: it glides to the place reported, not jumps
  if (!c.driver && c.g.visible && Math.hypot(x - c.x, z - c.z) < 5) { c.glide = { x, y, z, yaw, pitch, roll }; Object.assign(c, { v: 0, vl: 0, r: 0, slip: 0, rearSlip: null, coast: 0 }); c.buf.length = 0; resetBrakes(c); return; }
  Object.assign(c, { x, y, z, yaw, pitch, roll, v: c.driver ? c.v : 0, vl: c.driver ? c.vl : 0, r: c.driver ? c.r : 0, steer: 0, slip: 0, rearSlip: null, wy: null, loads: null, air: false, settled: false, vy: 0, pitchRate: 0, rollRate: 0, ax: 0, ay: 0, pyaw: yaw, tumble: false, up: null, rollW: 0, coast: 0 }); c.buf.length = 0;
  resetBrakes(c);
  if (c.driver && c.driver === me && CAR.wantIn) takeSeat(c);   // the server put me behind the wheel
}
function carGone(id) { asleep.delete(id); removeCar(id); }
/* ---------- the cars of the city (server/city-cars.mjs) ----------
   Some hundreds of them stand about the city, each a model of 20 draws and up to 270 thousand vertices. So a standing one
   with nobody in it is a car of the page only near the player: from WAKE metres on it is asleep, nothing but the message of
   the server that told where it stands. It wakes when he comes near or when something happens to it (somebody gets in,
   it is hit), and falls asleep again past DOZE. */
const asleep = new Map(), WAKE = LITE ? 220 : 350, DOZE = WAKE * 1.12; let dozeAt = 0;   // the id → the message (carMsg)
const farOff = (x, z, r) => Math.hypot(x - P.x, z - P.z) > r && Math.hypot(x - camera.position.x, z - camera.position.z) > r;   // the free camera of the dead too
const sleeps = a => a[0] >= CITY_ID && !cars.has(a[0]) && !a[8] && !a[15] && !a[11]?.some(Boolean) && farOff(a[2], a[4], WAKE);
function wakeCar(id) { const a = asleep.get(id); if (a) { asleep.delete(id); carMsg(a, true); } return cars.get(id); }
const carNamed = id => cars.get(id) || wakeCar(id);
function dozeCars(now, all = false) {   // all: at once, whatever is near (a place is looked for)
  if (!all && now < dozeAt) return; dozeAt = now + 400;
  for (const c of [...cars.values()]) {
    if (c.id < CITY_ID || occupied(c) || c.shove || c.coast || c.glide || c.horn || c === CAR.me || c === CAR.ride || !farOff(c.x, c.z, DOZE)) continue;
    asleep.set(c.id, [c.id, c.kind, c.x, c.y, c.z, c.yaw, c.pitch, c.roll, 0, c.dmg || 0, c.dents || [], c.riders, 0, 0, 0, 0, c.fuel, packWear(c)]);
    removeCar(c.id);
  }
  let next = 0, nd = Infinity;
  for (const [id, a] of asleep) if (!farOff(a[2], a[4], WAKE)) { if (all) { wakeCar(id); continue; } const d = Math.hypot(a[2] - P.x, a[4] - P.z); if (d < nd) { nd = d; next = id; } }
  if (next) { wakeCar(next); dozeAt = now + 80; }   // one at a time, the nearest first: each is a model to copy
}
// another's page dented a car (its own, or one its car met)
function carDent(m) { const c = carNamed(m.id); if (!c || !Array.isArray(m.d) || m.d.length < 5) return; c.dmg = Math.max(c.dmg || 0, +m.dmg || 0); dentCar(c, m.d); if (m.w !== undefined) wearMsg(c, { w: m.w }, c === CAR.me, performance.now()); }
// Moving cars optionally carry four brake slip ratios in one integer, from the front left to the rear right, and the
// slip of the two driven rear tyres in another (the left one in the low four bits). The yaw rate between two snapshots
// turns the inner wheels slower than the outer ones.
function carSnap(list, t) {   // t: the moment of the snapshot by the server's clock
  for (const a of list || []) {
    const c = carNamed(a[0]); if (!c || c === CAR.me || c.shove) continue;
    if (!c.driver) { c.coast = 1; c.glide = null; }   // let go on the move or shoved, held by another's page
    const brakeSlip = a[10] == null ? null : Array.from({ length: 4 }, (_, i) => ((a[10] >>> (4 * i)) & 15) / 15);
    const rearSlip = a[11] == null ? null : [(a[11] & 15) / 15, ((a[11] >>> 4) & 15) / 15];
    const last = c.buf[c.buf.length - 1], r = a[13] != null ? a[13] : last ? Math.atan2(Math.sin(a[4] - last.yaw), Math.cos(a[4] - last.yaw)) / Math.max(0.03, (t - last.t) / 1000) : 0;
    c.buf.push({ t, x: a[1], y: a[2], z: a[3], yaw: a[4], pitch: a[5], roll: a[6], v: a[7], steer: a[8], slip: a[9] || 0, brakeSlip, rearSlip, r, vl: a[12] || 0 });
    if (c.buf.length > 12) c.buf.shift();
  }
}
// the server put the driver back (too fast, the edge of the arena, the dome): the car goes back whole
function carCorrect(m) {
  if (CAR.ride) return true;   // a passenger is where the car is
  const c = CAR.me; if (!c) return false;
  if (Array.isArray(m.c)) { const [, , x, y, z, yaw, pitch, roll] = m.c; Object.assign(c, { x, y, z, yaw, pitch, roll }); }
  else { const [sx, , sz] = seatOf(c); c.x += m.x - sx; c.z += m.z - sz; }
  c.v = 0; c.vl = 0; c.r = 0; c.ws = 0; c.wd = 0; c.clutch = 0; c.key = 0; c.esc = 0; c.bc = 0; c.tumble = false; c.up = null; c.vy = c.pitchRate = c.rollRate = c.ax = c.ay = 0; c.air = false; c.wy = c.loads = null; seat(c);
  resetBrakes(c);
  return true;
}
/* the server saw this car meet another driven one ('bump': the other's id, the change of the speed and the turn, the point
   and the normal of the knock). The page may have taken the same knock by itself (carMeet), or be about to: once is enough */
// a bay of a fence of `mat` gives way at (x, z) to a car going into it at k m/s
function fenceBang(x, z, mat, k, own) {
  const A = H.audio(); if (!A) return; const s = own ? { d: 0, pan: 0 } : H.spot(x, 1, z); if (s.d > 90) return;
  try { fenceCrash(A.ctx, A.out, mat, { vol: Math.min(0.75, 0.25 + k * 0.03) * (1 - s.d / 90) ** 2, pan: s.pan, lp: Math.max(900, 14000 - 150 * s.d) }); } catch (e) {}
}
/* 'fence' of the server: another's car went through a bay (k: its name), or bays stand again (up) */
function carFence(m) {
  if (Array.isArray(m.up)) { for (const k of m.up) mendBay(k); return; }
  const b = breakBay(m.k, +m.dx || 0, +m.dz || 0, Math.max(0, +m.v || 0), +m.at || 0); if (b) fenceBang(b.x, b.z, b.mat, 4 + (+m.v || 0), false);
}

const metMs = () => 330 + (NET.delay || BASE);
function carBump(m) {
  const c = CAR.me, now = performance.now(); if (!c || !Array.isArray(m.d) || !Array.isArray(m.h) || c.tumble) return;
  const o = cars.get(m.id); if (!o || now - (o.metAt || -1e9) < metMs()) return;
  o.metAt = now; o.metBy = 1; applyImpulse(c, m.d); markHit(c, ...m.h);
}
function carDied() { if (CAR.me) leaveSeat(true); if (CAR.ride) leaveRide(); }
function carClear() {
  asleep.clear(); for (const id of [...cars.keys()]) removeCar(id);
  beamOff();   // the last cars may all have been other players' when the match ended
  raisePoles(); mendFences(); raiseHedges();   // the poles, the fences and the hedges broken in the fight stand again
  wetClear(); CAR.kind = ''; CAR.me = null; CAR.wantIn = 0; VEH.length = 0; crew.clear();
  engineStop(CAR.eng); CAR.eng = null;
  hud.hidden = true; tip.hidden = true; document.body.classList.remove('driving', 'carnear', 'carstuck');
}
const carOwned = () => !!CAR.kind;   // a car of the garage waits by him at his spawn (spawn-spot.js: he comes up on the asphalt)
// the player came up (the first spawn or a respawn): the car waits beside him, unless it already stands near
function carSpawned() {
  carDied();
  if (!CAR.kind) return;
  const own = cars.get(H.me());
  if (own && (occupied(own) || (Math.hypot(own.x - P.x, own.z - P.z) < 120 && !drowned(own)))) return;   // a drowned one is not waited for
  dozeCars(performance.now(), true);   // the cars that stand by this spawn are in the way of his own
  const s = parkSpot(CAR.kind);
  if (s) H.send({ t: 'park', x: r2(s.x), y: r2(s.y), z: r2(s.z), yaw: r3(s.yaw), pitch: r3(s.pitch), roll: r3(s.roll) });
}

/* ---------- where the car can stand ---------- */
// the body clear of the houses, the deep water, the walls and the other cars (own: the car it is a place for)
function clearAt(c, own = c) {
  const S = CAR_SPEC[c.kind];
  for (const lx of [S.x0 + 0.1, (S.x0 + S.x1) / 2, S.x1 - 0.1]) for (const lz of [-S.hw, 0, S.hw]) {
    const [x, z] = toWorld(c, lx, lz); if (buildingAt(x, z) || (inWater(x, z) && !onRoad(x, z, 1))) return false;
  }
  let wall = false;
  for (const lx of [S.x1 - S.hw, (S.x0 + S.x1) / 2, S.x0 + S.hw]) {
    const [x, z] = toWorld(c, lx, 0);
    COL.near(x, z, S.hw + 0.8, (id, d) => { if (!wall && d < S.hw + 0.25 + COL.s[id * 6 + 4] && c.y + S.clear < wallTop(id) && c.y + S.h > wallBottom(id)) wall = true; });
  }
  if (wall) return false;
  for (const o of cars.values()) if (o !== c && o !== own && Math.hypot(o.x - c.x, o.z - c.z) < 5.5 && carsOverlapY(c, o)) return false;
  return true;
}
// clear, and the wheels on ground level enough; sets c.y
function fits(c) {
  if (!clearAt(c)) return false;
  const S = CAR_SPEC[c.kind], hs = wheelSpots(c).map(([x, z]) => carGround(x, z, c.y));
  if (Math.max(...hs) - Math.min(...hs) > 0.45) return false;
  if (Math.hypot(P.x - c.x, P.z - c.z) < 2.6) return false;   // not on the player himself
  Object.assign(c, groundPose(S, hs)); return true;
}
// CARROAD holds the carriageway width. The pedestrian ROAD grid includes the sidewalks in that width.
function kerbside(t) {
  let best = null; CARROAD.near(t.x, t.z, 14, (id, d, px, pz) => { if (!best || d < best.d) best = { id, d, px, pz }; });
  if (!best) return false;
  const s = CARROAD.s, k = best.id * 6, dx = s[k + 2] - s[k], dz = s[k + 3] - s[k + 1], l = Math.hypot(dx, dz), hw = s[k + 4];
  if (l < 1e-3 || hw < CAR_SPEC[t.kind].hw + 0.6) return false;
  let nx = -dz / l, nz = dx / l; if ((t.x - best.px) * nx + (t.z - best.pz) * nz < 0) { nx = -nx; nz = -nz; }   // the side of the street the point is on
  const off = hw - CAR_SPEC[t.kind].hw - 0.45;
  t.x = best.px + nx * off; t.z = best.pz + nz * off; t.yaw = Math.atan2(-nz, nx);   // the street's side on the car's right
  return true;
}
function parkSpot(kind) {
  const A = H.arena(), feet = P.y - P.eye, t = { kind, x: 0, y: feet, z: 0, yaw: 0 };
  let parked = null;
  for (const road of [true, false]) for (let r = 5; r <= 26; r += 3) for (let k = 0; k < 16; k++) {
    const a = P.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;   // in front of the player first, then round to the sides
    const x = P.x - Math.sin(a) * r, z = P.z - Math.cos(a) * r;
    if (road && !onRoad(x, z, 0.5)) continue;
    const yaws = [];
    t.x = x; t.z = z; if (road && kerbside(t)) yaws.push(t.yaw, t.yaw + Math.PI);
    if (!road) yaws.push(a + Math.PI / 2, a - Math.PI / 2, a);
    if (Math.hypot(t.x - P.x, t.z - P.z) > 29.9) continue;   // the server accepts parking within 30 m of the player
    for (const yaw of yaws) {
      if (A && Math.hypot(t.x - A.cx, t.z - A.cz) > A.r - 6) continue;
      t.yaw = yaw; t.y = walkLift(t.x, t.z, feet);
      if (Math.abs(t.y - feet) > 3) continue;
      if (!fits(t)) continue;
      parked ??= { ...t };
      const probe = { ...t };
      const roomAhead = [1.5, 3].every(d => {
        [probe.x, probe.z] = toWorld(t, d, 0);
        return fits(probe);
      });
      if (roomAhead) return t;
    }
  }
  return parked;   // in a confined yard keep a valid parking space even if the driver must reverse
}
// a spot to step out onto: no house, no deep water, no wall, no car, the ground near the car's own
function freeAt(x, z, c) {
  const swim = (c.sub || 0) > 0 && wet(x, z);   // a car in the water: out into it, swimming
  if (buildingAt(x, z) || (!swim && inWater(x, z) && !onRoad(x, z, 1))) return false;
  if (!swim && Math.abs(walkLift(x, z, c.y) - c.y) > 1.2) return false;
  let wall = false; COL.near(x, z, 1, (id, d) => { if (d < 0.5 + COL.s[id * 6 + 4] && c.y + 0.3 < wallTop(id) && c.y + 1.8 > wallBottom(id)) wall = true; }); if (wall) return false;
  for (const o of cars.values()) if (pushOut(o, x, z, 0.4, c.y)) return false;
  return true;
}

/* ---------- in the car: at the wheel, in a passenger's seat ---------- */
// the view: behind the car (0) or from the seat (1). The choice at the wheel and that of a passenger are kept apart: he
// starts in his seat, where his gun is
const VIEW_KEY = () => (CAR.ride ? 'dpils.rideView' : 'dpils.carView');
function setView(v) {
  CAR.view = v; CAR.chase = {}; CAR.camD = 0; CAR.camY = null;
  document.body.classList.toggle('ridegun', !!CAR.ride && !!v);
}
function keptView() { let v = null; try { v = localStorage.getItem(VIEW_KEY()); } catch (e) {} setView(v == null ? +!!CAR.ride : +(v === '1')); }
// the look of who has just got in: along the car
function lookAhead(c) { P.yaw = c.yaw; P.pitch = CAR.view ? 0 : CAM.rest; CAR.lastYaw = P.yaw; CAR.lastPitch = P.pitch; CAR.lookT = 0; CAR.tipT = performance.now(); }
function takeRide(c, i) {
  const over = CAR.me === c || CAR.ride === c;   // moved over inside: no door, the look stays
  if (over && CAR.seat === i) return;
  if (CAR.me) leaveSeat();
  const was = !!CAR.ride; CAR.ride = c; CAR.seat = i; CAR.wantIn = 0; CAR.shake = 0; CAR.under = 0; if (!was) keptView();
  document.body.classList.add('driving', 'riding'); document.body.classList.remove('carnear');
  if (!over) { lookAhead(c); H.onEnter(); doors(c, true); }
  CAR.tipT = performance.now(); seat(c);
}
function leaveRide() {
  CAR.ride = null; CAR.seat = 0; CAR.outAt = performance.now(); document.body.classList.remove('driving', 'riding', 'ridegun');
  CAR.fov = 0; speedFxSet(0); P.eye = 1.7;
}
function takeSeat(c) {
  CAR.me = c; CAR.wantIn = 0; CAR.free = false; CAR.stuck = 0; CAR.home = null; document.body.classList.toggle('cardrift', !CAR.dsc); CAR.shake = 0; CAR.jolt = null; c.shove = 0; c.glide = null; c.v = 0; c.vl = 0; c.r = 0; c.ws = 0; c.wd = 0; c.clutch = 0; c.key = 0; c.esc = 0; c.bc = 0; c.gear = 0; c.slip = 0; c.rearSlip = null; c.rpm = 0; c.steer = 0; c.buf.length = 0;
  resetBrakes(c);
  if (!c.wy) {
    c.wy = wheelSpots(c).map(([x, z]) => carGround(x, z, c.y));
    Object.assign(c, groundPose(CAR_SPEC[c.kind], c.wy));
  }
  keptView(); lookAhead(c);
  seat(c); document.body.classList.add('driving'); document.body.classList.remove('carnear'); H.onEnter();
  doors(c, true); const A = H.audio(); CAR.startAt = A ? A.ctx.currentTime + 0.75 : 0;   // the door, then the starter
}
function leaveSeat(killed = false) {
  const c = CAR.me; CAR.me = null; document.body.classList.remove('driving', 'carstuck');
  if (c) {
    c.steer = 0; c.slip = 0; c.rearSlip = null; c.rpm = 0; c.cut = false; c.ax = c.ay = 0; c.settled = false; resetBrakes(c);
    // let go on the move: this page takes it to its stop (shoveStep) — on its handbrake, or rolling free when its driver was killed
    if (Math.hypot(c.v, c.vl || 0) > 0.3 || c.air || c.tumble) { c.shove = performance.now(); c.still = 0; c.free = killed; }
    if (c.driver === H.me()) c.driver = 0;
  }
  beamOff(); CAR.fov = 0; speedFxSet(0); engineStop(CAR.eng, true); CAR.eng = null; CAR.startAt = 0; CAR.stalled = false; CAR.wetSaid = false; hud.hidden = true;
  P.eye = 1.7;
}
function seat(c) {   // the player is where the eyes of his seat are: the server takes the same from the car (seatOf)
  const [x, y, z] = seatOf(c, CAR.seat); P.x = x; P.y = y; P.z = z;
  P.eye = 1.1; P.up = 0; P.vy = 0; P.vx = P.vz = 0; P.kx = P.kz = 0; P.fallTop = 0; P.landH = 0; P.land = 0; P.crouch = false; P.lad = null; P.mantle = null; P.vault = null;
}
function say(text) { tip.textContent = text; tip.hidden = false; CAR.sayT = performance.now() + 1600; }
// the car whose door the player stands at: the nearest one, one with a free seat first
function carAtDoor() {
  const feet = P.y - P.eye; let best = null, near = Infinity;
  for (const c of cars.values()) {
    if (!nearDoor(c, P.x, feet, P.z)) continue;
    const d = Math.hypot(c.x - P.x, c.z - P.z) + (freeSeats(c).length ? 0 : 100); if (d < near) { near = d; best = c; }
  }
  return best;
}
// the seat E gives: the wheel while it is free, then the free place nearest to the door he stands at (-1: the car is full)
function seatFor(c) {
  const free = freeSeats(c); if (!free.length || !free[0]) return free[0] ?? -1;
  const far = i => { const [x, , z] = seatOf(c, i); return Math.hypot(x - P.x, z - P.z); };
  return free.reduce((a, b) => (far(b) < far(a) ? b : a));
}
// out of the car onto (x, z), told to the server; the car goes on without him
function stepOut(c, x, z, y) {
  if (CAR.me) { tellFuel(c, H.send, performance.now(), true); tellWear(c, H.send, performance.now(), true); leaveSeat(); c.driver = 0; } else { c.riders = c.riders.map(id => id === H.me() ? 0 : id); leaveRide(); }
  CAR.outAt = performance.now(); rebuildCrew();
  P.x = x; P.z = z; P.eye = 1.7; P.y = y + 1.7; P.pitch = Math.max(-0.4, Math.min(0.4, P.pitch));
  H.send({ t: 'exit', x: +x.toFixed(2), y: +P.y.toFixed(2), z: +z.toFixed(2) });
}
// E: in at the door of a car, or out of it
function carUse() {
  if (!H.alive()) return;
  const c = CAR.me || CAR.ride;
  if (c) {
    if (CAR.me && Math.abs(c.v) > SLOW) { say('Сначала сбросьте скорость'); return; }
    if (CAR.me && c.tumble) { say('Машина перевёрнута — ' + (PAD.on || !TOUCH ? ctl('reload') : '↻') + ' поставит на колёса'); return; }
    const spot = exitSpots(c, CAR.seat).find(([x, z]) => freeAt(x, z, c));
    if (!spot) { say('Выйти негде: двери упираются'); return; }
    const [x, z] = spot;
    stepOut(c, x, z, c.sub > 0 ? Math.max(c.y, wetGround(x, z, walkLift(x, z, c.y), c.y)) : walkLift(x, z, c.y)); doors(c, true);   // into the water: from the sill, the swim takes it from there
    return;
  }
  const own = cars.get(H.me()), at = carAtDoor(), feet = P.y - P.eye;
  if (at && !(at === own && drowned(own) && !occupied(own))) {
    if ((at.sub || 0) > AQUA.stall) { say('Машина залита водой'); return; }
    if (Math.abs(at.v) > SLOW) { say('Машина едет слишком быстро'); return; }
    const i = seatFor(at); if (i < 0) { say('В машине нет мест'); return; }
    CAR.wantIn = performance.now(); H.send({ t: 'enter', id: at.id, s: i }); return;
  }
  if (!own) return;
  const far = Math.round(Math.hypot(own.x - P.x, own.y - feet, own.z - P.z)) + ' м';
  if (occupied(own)) { say('В вашей машине другой игрок, до неё ' + far); return; }
  if (drowned(own)) {   // under the water: a new one from the garage, by the bank
    if (P.swim || P.wade > 0.5) { say('Машина утонула. Выберитесь на берег — E вызовет новую'); return; }
    const s = parkSpot(CAR.kind); if (!s) { say('Здесь машину не поставить'); return; }
    H.send({ t: 'park', x: r2(s.x), y: r2(s.y), z: r2(s.z), yaw: r3(s.yaw), pitch: r3(s.pitch), roll: r3(s.roll) }); say('Новая машина из гаража'); return;
  }
  say('Ваша машина в ' + far);
}
// over to seat i of the same car (0: the wheel); without i — to the next free one round the car
function carSeat(i) {
  const c = CAR.me || CAR.ride; if (!c || !H.alive()) return;
  const free = freeSeats(c), n = c.riders.length + 1;
  if (i == null) i = free.length ? free.reduce((a, b) => ((b - CAR.seat + n) % n < (a - CAR.seat + n) % n ? b : a)) : -1;
  if (i === CAR.seat || i >= n) return;
  if (!free.includes(i)) { say(i < 0 ? 'Свободных мест нет' : 'Место ' + (i + 1) + ' занято'); return; }
  if (CAR.me && Math.abs(c.v) > SLOW) { say('Сначала сбросьте скорость'); return; }
  CAR.wantIn = performance.now(); H.send({ t: 'seat', s: i });
}
function carView() {
  if (!CAR.me && !CAR.ride) return;
  // Into the driver's seat take only the manual orbit. Otherwise a mid-drift
  // switch leaves the driver looking out of a side window even on the straight.
  if (CAR.me && !CAR.view && CAR.chase.yaw != null) {
    P.yaw += angleDelta(CAR.me.yaw - CAR.chase.yaw);
    CAR.lastYaw = P.yaw;
  }
  setView(CAR.view ? 0 : 1); try { localStorage.setItem(VIEW_KEY(), String(CAR.view)); } catch (e) {}
  P.pitch = CAR.view ? 0 : CAM.rest; CAR.lastPitch = P.pitch;
}

// X: the electronics on (the car grips, server/vehicles.mjs DSC) or off (the drift, DRIFT); the choice is kept
/* the horn: held at the wheel (the key of the grenades, idle there), heard by all 200 m round; the bots before the car jump
   aside (server/bots.mjs carDodge). A car of its own kind has its own pair of notes (Hz), the quad one */
const HORN = { car_vaz2107: [405, 490], car_gaz24: [350, 440], car_uaz469: [330, 415], car_niva: [395, 480], car_niva1600: [395, 480], car_outlander: [470] }, HORN_D = [420, 525], HORN_R = 200, HORN_MS = 6000;
function carHorn(on) {
  const c = CAR.horn || CAR.me; if (!c || on === !!CAR.horn || (on && drowned(c))) return;
  CAR.horn = on ? c : null; if (on) hornOn(c); else hornOff(c);
  H.send({ t: 'horn', on: on ? 1 : 0 });
}
function hornOn(c) {
  hornOff(c); const A = H.audio(); if (!A) return;
  try {
    const ctx = A.ctx, t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), osc = [];
    g.gain.setValueAtTime(0, t); f.type = 'lowpass'; f.frequency.value = 2600; body.type = 'peaking'; body.frequency.value = 1500; body.Q.value = 1.2; body.gain.value = 9;
    for (const hz of HORN[c.kind] || HORN_D) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 0.94, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.05); o.connect(body); o.start(t); osc.push(o); }   // the membrane runs up to its note
    body.connect(f); f.connect(g); g.connect(pan); pan.connect(A.out); c.horn = { g, f, pan, osc, ctx, at: performance.now() }; hornStep(c);
  } catch (e) { c.horn = null; }
}
// each frame: as loud as it is far; let go by itself if its end was lost
function hornStep(c, dt) {
  const h = c.horn; if (!h) return; if (performance.now() - h.at > HORN_MS) { if (CAR.horn === c) carHorn(false); else hornOff(c); return; }
  const local = c === CAR.me || c === CAR.ride, seal = cabinSeal(c, local && CAR.view && !CAR_SPEC[c.kind].saddle);
  const s = local ? { d: 0, pan: 0 } : H.spot(c.x, c.y + 0.8, c.z), t = h.ctx.currentTime, k = Math.max(0, 1 - s.d / HORN_R);
  h.g.gain.setTargetAtTime(0.16 / Math.sqrt(h.osc.length) * k * k * (local ? 0.8 - 0.17 * seal : 1), t, 0.012);
  h.pan.pan.setTargetAtTime(s.pan, t, 0.03);
  h.f.frequency.setTargetAtTime((700 + 2200 * k * k) * (1 - 0.53 * seal), t, 0.05);
  const cents = 1200 * Math.log2(doppler(h, local ? null : s.d, dt));
  for (const o of h.osc) o.detune.setTargetAtTime(cents, t, 0.035);
}
function hornOff(c) {
  const h = c.horn; if (!h) return; c.horn = null; const t = h.ctx.currentTime, end = Math.max(t, t + 0.14 - (performance.now() - h.at) / 1000);   // the shortest tap still sounds
  try { h.g.gain.setTargetAtTime(0, end, 0.02); for (const o of h.osc) o.stop(end + 0.15); } catch (e) {}
}
// 'horn' of the server: another driver's
function carHorned(m) { const c = cars.get(m.id); if (!c || c === CAR.me) return; if (m.on) hornOn(c); else hornOff(c); }

function carDsc() {
  if (!CAR.me) return;
  CAR.dsc = !CAR.dsc; try { localStorage.setItem('dpils.carDsc', CAR.dsc ? '1' : '0'); } catch (e) {}
  document.body.classList.toggle('cardrift', !CAR.dsc);
  if (CAR.dsc) say('DSC включена — машина держит дорогу');
  else say(PAD.on ? 'Дрифт — ' + padKey('fire') + ' и левый стик в сторону · Бурнаут на месте — ' + padKey('fire') + ' + ' + padKey('aim')
    : TOUCH ? 'Дрифт — ведите джойстик по диагонали вперёд'
    : 'Дрифт — ' + keyName(SET.keys.forward) + ' и ' + keyName(SET.keys.left) + ' / ' + keyName(SET.keys.right)
      + ' · Бурнаут на месте — ' + keyName(SET.keys.forward) + ' + ' + keyName(SET.keys.back));
}
/* R: a car lying over is turned onto its wheels at once; one that has stood STUCK seconds under the gas (wedged between
   walls, hung on a ledge) is moved to the nearest free place, a street first. Not a way to travel: a car that can drive is not moved */
const STUCK = 2.5;
const carRescue = () => { CAR.free = !!CAR.me; };   // taken up by the next frame of the drive
function setFree(c) {
  CAR.free = false; if (c.up) return;
  if (c.tumble) { if (Math.hypot(c.v, c.vl || 0) < 3) standUp(c, carEnv()); return; }
  if (CAR.stuck < STUCK || (c.sub || 0) > 0) return;
  const to = freePlace(c); if (!to) { say('Рядом нет свободного места'); return; }
  standUp(c, carEnv(), to); CAR.stuck = 0; CAR.home = null;
}
// a place for the stuck car 1.5–15 m off: on the asphalt, along its street; else any level ground
function freePlace(c) {
  for (const road of [true, false]) for (let r = 1.5; r <= 15; r += 1.5) for (let k = 0; k < 16; k++) {
    const a = c.yaw + k * Math.PI / 8, p = { kind: c.kind, x: c.x + Math.sin(a) * r, y: c.y, z: c.z + Math.cos(a) * r, yaw: c.yaw, pitch: 0, roll: 0 };
    if (road) {
      if (tyrePaved(p.x, p.z, p.y) !== 1) continue;
      let best = null; CARROAD.near(p.x, p.z, 14, (id, d) => { if (!best || d < best.d) best = { id, d }; });
      if (best) { const s = CARROAD.s, i = best.id * 6, w = Math.atan2(s[i] - s[i + 2], s[i + 1] - s[i + 3]); p.yaw = Math.cos(w - c.yaw) < 0 ? w + Math.PI : w; }
    }
    p.wy = wheelSpots(p).map(([x, z]) => carGround(x, z, c.y));
    if (Math.max(...p.wy) - Math.min(...p.wy) > 0.5) continue;
    Object.assign(p, groundPose(CAR_SPEC[c.kind], p.wy));
    if (Math.abs(p.y - c.y) < 3 && carFree(p, c)) return p;
  }
  return null;
}

/* ---------- a car in the water ----------
   The banks no longer hold a car off the water: driven into a river or a pond it goes in. The wheels stand on the bed
   of src/world/water-body.js (carGround), so the shallows by the bank are driven through, slowed by the water, and past
   the shelf the car drops off it. Afloat it is buoyed up, fills and sinks nose first onto the bed, the water dragging
   at it, the engine dead once the water stands over the intake (server/vehicles.mjs waterStep: the same physics the
   server lets a car left in the water settle by). When the water has stood over the driver's eyes for a while, or the
   cabin is full, he gets out (drownOut) and swims up; the car goes on down — on every page, as a parked car settles:
   each page lets it down onto the same bed (carTick), the server too, and sends the pose it came to rest in. A car that
   lies under the water there (the server's judge: game.mjs drowned, the bed of src/world/water-depth.mjs) is lost:
   E on the bank, or the next spawn, brings a new one from the garage. */
const carGround = (x, z, y) => {
  const g = wetGround(x, z, wheelGround(x, z, y), y), rail = railAt(x, z, g);
  return rail > 0.02 ? Math.max(g, g + rail) : g;
};
const railAt = (x, z, level) => Math.max(railTop(x, z, 8, level), railTop(x, z, 9, level));   // the rails on this level only: a bridge over the tracks has none
// how much of the body is under the water (0 dry, 1 under to the roof): sets c.sub and returns it
function carSub(c) {
  const S = CAR_SPEC[c.kind];
  c.sub = wet(c.x, c.z) ? Math.max(0, Math.min(1, (WB.surf - (c.y + S.clear)) / Math.max(0.5, S.h - S.clear))) : 0;
  return c.sub;
}
// one frame of the water on a car (own: the driver's), the splash when it meets it
function carWater(c, dt, own) {
  const was = c.sub || 0, sub = waterStep(c, dt, wet(c.x, c.z) ? WB.surf : null, own);
  if (sub && !was) waterEntry(c);
  return sub;
}
/* a car in a hedge (src/landmarks/hedges.js): the branches brake it, the more the higher the hedge and the faster it goes, but
   never hold it — in first gear it creeps out; it leaves the hedge pressed down. own: this page drives or shoves it */
function carHedge(c, dt, own) {
  const now = performance.now(), sp = Math.hypot(c.v || 0, c.vl || 0); if (sp < 0.15 && !c.inHedge) return;
  const B = bodyBox(c), h = hedgeUnder(c, B, c.y + B.lo - terrainH(c.x, c.z)); c.inHedge = h > 0; if (!h) return;
  if (own && sp > 0.05) { const k = Math.max(0, 1 - HEDGE_DRAG[0] * Math.min(1.7, h) * (1 + HEDGE_DRAG[1] * sp) * dt / sp); c.v *= k; c.vl = (c.vl || 0) * k; c.r = (c.r || 0) * (0.5 + 0.5 * k); }
  if (sp < 0.4 || now - (c.hedgeAt || 0) < 70) return; c.hedgeAt = now;
  const S = CAR_SPEC[c.kind]; if (!pressHedge(c, B, S)) return;
  const [vx, vz] = carVel(c), n = Math.min(6, 1 + sp / 3);
  for (let i = 0; i < n; i++) { const [x, z] = toWorld(c, rnd(0.2, S.x1), rnd(-S.hw, S.hw)); leaves(x, c.y + rnd(0.3, Math.min(1.3, h)), z, vx * rnd(0.1, 0.6), vz * rnd(0.1, 0.6)); }
  if (now - (c.rustleAt || 0) < 160) return; c.rustleAt = now;
  const A = H.audio(), s = c === CAR.me || c === CAR.ride ? { d: 0, pan: 0 } : H.spot(c.x, 1, c.z);
  if (A && s.d < 60) try { nadeBounce(A.ctx, A.out, 'fence', Math.min(1.2, 0.35 + sp * 0.06) * (1 - s.d / 60) ** 2, s.d, s.pan, 'hedge'); } catch (e) {}
}
const HEDGE_DRAG = [1.6, 0.28];   // m/s² a metre of its height, and how much more of it a m/s
// a leaf or two torn off a hedge
function leaves(x, y, z, vx, vz) {
  tyrePuff({ x, y, z, vx: vx + rnd(-1.2, 1.2), vy: rnd(0.4, 2.2), vz: vz + rnd(-1.2, 1.2), drag: 1.6, rise: -1.6, wind: 0.6, life: rnd(0.7, 1.3), s0: 0.1, s1: rnd(0.2, 0.4), grow: 2,
    roll: rnd(0, 6.28), spin: rnd(-4, 4), c0: LEAF[0], c1: LEAF[1], op: 0.75, fin: 0.02, fout: 0.5, frame: (Math.random() * 3) | 0, floor: y - 1.2 });
}
// the car meets the water: a splash round the body as hard as it came in, heard 80 m off
function waterEntry(c) {
  const sp = Math.hypot(c.v || 0, c.vl || 0, (c.vy || 0) * 1.5); if (sp < 1.5) return;
  const S = CAR_SPEC[c.kind];
  for (const lx of [S.x1 - 0.4, (S.x0 + S.x1) / 2, S.x0 + 0.4]) { const [x, z] = toWorld(c, lx, 0); waterSplash(x, WB.surf, z, Math.min(30, sp * 1.6)); }
  const s = H.spot(c.x, WB.surf, c.z), A = H.audio();
  if (A && s.d < 80) { try { splashSound(A.ctx, A.out, Math.min(1, 0.4 + sp / 14) * (1 - s.d / 80), s.d, s.pan); } catch (e) {} }
}
// a car lost to the water: it lies under it, too deep to drive out of (the server judges the same: game.mjs drowned)
const drowned = c => c && wet(c.x, c.z) && carDrowned(c, WB.surf, WB.depth);
// somebody out of a car the water has filled: through the door or the window, on the side the water lets him
function drownOut(c) {
  const [x, z] = exitSpots(c, CAR.seat).find(([x, z]) => freeAt(x, z, c)) || [c.x, c.z];
  stepOut(c, x, z, Math.max(c.y, wetGround(x, z, walkLift(x, z, c.y), c.y)));
  say('Машина утонула — выплывайте');
}

// the city for the car: the walk's own ground, the walls of the houses and the fences, the banks, the other cars, the arena
function carCollide(c) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c), r = B.hw, x0 = c.x, z0 = c.z, feet = c.y, low = upLow(c.x, c.z, feet), rlow = rbLow(c.x, c.z, feet);
  const L = [S.x1 - r, (S.x0 + S.x1) / 2, S.x0 + r];   // three circles along the body, as it stands or lies on its side (bodyBox)
  const box = [[S.x1, B.off - B.hw], [S.x1, B.off + B.hw], [S.x0, B.off - B.hw], [S.x0, B.off + B.hw], [S.x1, B.off], [S.x0, B.off], [(S.x0 + S.x1) / 2, B.off - B.hw], [(S.x0 + S.x1) / 2, B.off + B.hw]];
  // where the body met the walls (the car's own frame), each point weighted by its push: driveStep knocks the car there
  let mw = 0, hx = 0, hz = 0;
  const met = (lx, dx, dz) => { const m = Math.hypot(dx, dz); if (m < 1e-6) return; const [px, pz] = hitPoint(c, lx, -dx, -dz); hx += px * m; hz += pz * m; mw += m; };
  // the poles and the light fences near: the fences first, so that one the car goes through is no wall to it (src/world/fence-fall.js)
  const poles = [], light = [];
  COL.near(c.x, c.z, Math.max(S.x1, -S.x0) + 1, id => { const l = COL.s[id * 6 + 5] === POLE_TAG ? poles : breakable(id) ? light : null; if (l && !l.includes(id)) l.push(id); });
  for (const id of light) {
    if (feet + B.lo >= wallTop(id)) continue;
    const h = hitFence(id, c, B); if (!h) continue;
    markHit(c, h.px, h.pz, -h.dx, -h.dz, Math.min(h.k, 0.7 * Math.sqrt(2000 * h.e / ladenMass(c))));
    fenceBang(h.px, h.pz, h.mat, h.k, true);
    H.send({ t: 'fence', k: h.key, dx: r2(h.dx), dz: r2(h.dz), v: +h.v.toFixed(1), at: +h.at.toFixed(1) });
  }
  for (let it = 0; it < 2; it++) for (const lx of L) {
    const [cx, cz] = toWorld(c, lx, B.off); let px = 0, pz = 0;
    COL.near(cx, cz, r + 0.6, (id, d, qx, qz) => {
      const tg = COL.s[id * 6 + 5]; if (tg === 1 && (low || (c.sub || 0) > 0) || tg === 2 && !low || tg === 3 && !rlow || tg === POLE_DOWN || tg === POLE_TAG || tg === HEDGE_TAG) return;   // under the deck of Vienības only its walls, on it only its own; the poles: below
      if (!archWallBlocks(tg, qx, qz, feet + B.lo)) return;
      if (feet + B.lo >= wallTop(id)) return;   // a wall lower than the bottom of the car
      if (feet + B.hi <= wallBottom(id)) return;   // the parapet of a bridge over the car
      const R = r + COL.s[id * 6 + 4]; if (d >= R || d < 1e-5) return;
      const k = (R - d) / d; px += (cx - qx) * k; pz += (cz - qz) * k;
    });
    const pl = Math.hypot(px, pz); if (pl > r) { px *= r / pl; pz *= r / pl; }   // a wall counted twice (it lies in two cells of the grid) pushes once
    met(lx, px, pz);
    c.x += px; c.z += pz;   // the banks hold no car back: it goes into the water (carWater)
  }
  // the box of the body: its corners and the middles of its sides meet a wall the three circles can miss
  for (const [lx, lz] of box) {
    const [cx, cz] = toWorld(c, lx, lz); let px = 0, pz = 0;
    COL.near(cx, cz, 0.28, (id, d, qx, qz) => {
      const tg = COL.s[id * 6 + 5]; if (tg === 1 && (low || (c.sub || 0) > 0) || tg === 2 && !low || tg === 3 && !rlow || tg === POLE_DOWN || tg === POLE_TAG || tg === HEDGE_TAG) return;
      if (!archWallBlocks(tg, qx, qz, feet + B.lo)) return;
      if (feet + B.lo >= wallTop(id) || feet + B.hi <= wallBottom(id)) return;
      const R = SKIN + COL.s[id * 6 + 4]; if (d >= R || d < 1e-5) return;
      const k = (R - d) / d; px += (cx - qx) * k; pz += (cz - qz) * k;
    });
    if (px || pz) { met(lx, px, pz); c.x += px; c.z += pz; }
  }
  /* the poles and the other cars: the car is moved out of them, and the knock — of a pole that bends or breaks (hitPole),
     of two bodies that share it by their masses (carMeet) — is no wall's: rx, rz, their push, is left out of what
     driveStep knocks the car by. Two driven cars are settled again by the server, so both pages take the same knock */
  let rx = 0, rz = 0;
  for (const id of poles) {
    if (feet + B.lo >= wallTop(id) || feet + B.hi <= wallBottom(id)) continue;
    const got = hitPole(id, c); if (!got) continue;
    if (got.push) { c.x += got.push[0]; c.z += got.push[1]; rx += got.push[0]; rz += got.push[1]; }
    const h = got.hit; if (!h || h.k < 0.8) continue;
    markHit(c, got.px, got.pz, -got.dx, -got.dz, h.torn ? h.k - 0.6 * h.v : h.k);
    poleClang(got.px, got.pz, h.k, true, h.torn); if (h.torn) poleDust(got.px, c.y, got.pz, got.dx * h.v, got.dz * h.v, h.e);
    if (got.key) H.send({ t: 'knock', k: got.key, dx: r2(got.dx), dz: r2(got.dz), v: h.torn ? +h.v.toFixed(1) : -1, e: +h.e.toFixed(1) });
  }
  for (const o of VEH) {
    if (o === c || Math.abs(o.x - c.x) > 10 || Math.abs(o.z - c.z) > 10) continue;
    const hit = carsMeet(c, o); if (!hit) continue;
    c.x += hit.nx * hit.gap; c.z += hit.nz * hit.gap; rx += hit.nx * hit.gap; rz += hit.nz * hit.gap;
    carMeet(c, o, [hit.nx, hit.nz, hit.px, hit.pz]);
  }
  // the buses, the trams, the trains and the tree trunks: the box of the body out of them (src/game/solids.js)
  solidPush(c, (lx, lz, m) => { hx += lx * m; hz += lz * m; mw += m; });
  const A = H.arena();
  if (A) { const dx = c.x - A.cx, dz = c.z - A.cz, d = Math.hypot(dx, dz), R = A.r - 3; if (d > R) { c.x = A.cx + dx / d * R; c.z = A.cz + dz / d * R; } }
  c.x = Math.max(-HX, Math.min(HX, c.x)); c.z = Math.max(-HY, Math.min(HY, c.z));
  const dx = c.x - x0 - rx, dz = c.z - z0 - rz; if (Math.hypot(dx, dz) < 1e-7) return null;
  return mw ? [dx, dz, ...toWorld(c, hx / mw, hz / mw)] : [dx, dz];
}
/* two cars met at the point (px, pz), the normal (nx, nz) from o to c: each takes its share of the knock by its mass
   (carImpulse). Another's driven car is moved by its own page (it meets this one there too): here only c takes it.
   An empty one is shoved by this page (c.shove: shoveStep drives it till it stops and tells the server) */
function carMeet(c, o, [nx, nz, px, pz]) {
  const now = performance.now(), driven = o.driver && !o.shove;
  if (driven && o.metBy && now - o.metAt < metMs()) return;   // the server has told this knock already
  /* the other's car is seen a little in the past (net-clock.mjs): after the knock it is drawn going on as before it. Its speed since
     the knock is kept here till the snapshots show it (o.knocked), or it would strike again at every step, as a wall of
     endless weight — two equal cars met head-on flew apart as fast as they had come */
  const ov = driven && o.knocked && now - o.metAt < metMs() ? o.knocked : o.driver || o.shove || Math.hypot(o.v || 0, o.vl || 0) > 0.2 ? carVel(o) : [0, 0, 0];
  const J = carImpulse(c, carVel(c), o, ov, px, pz, nx, nz); if (!J) return;
  applyImpulse(c, J.c); markHit(c, px, pz, nx, nz, J.k);
  if (driven) { o.knocked = ov.map((v, i) => v + J.o[i]); o.metAt = now; o.metBy = 0; }
  if (!o.driver) { applyImpulse(o, J.o); markHit(o, px, pz, -nx, -nz, J.k); if (!o.shove) { o.shove = now; o.take = true; o.free = false; o.still = 0; o.glide = null; o.coast = 0; } }
}
// the hardest knock of the frame on a car (as driveStep leaves it): the point and the normal into the body in its own frame (along, to the left)
function markHit(c, px, pz, nx, nz, k) {
  if (k <= (c.hit?.[4] || 0)) return;
  const [lx, lz] = toLocal(c, px, pz), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), lx0 = -Math.cos(c.yaw), lz0 = Math.sin(c.yaw), S = CAR_SPEC[c.kind];
  c.hit = [Math.max(S.x0, Math.min(S.x1, lx)), -Math.max(-S.hw, Math.min(S.hw, lz)), nx * fx + nz * fz, nx * lx0 + nz * lz0, k];
}
// the damage of a knock on a car this page moves, told to the others
function carHurt(c, now) {
  const h = c.hit || slamHit(c); if (!h) return; c.hit = null;
  const was = flats(c), d = hurtCar(c, h, now); if (!d) return;
  H.send({ t: 'dent', id: c.id, d, dmg: +c.dmg.toFixed(3) }); tornTyres(c, was);
}
/* an empty car this page takes to its stop: one it shoved, or its own let go on the move. Its handbrake on (c.free: rolling,
   its driver killed), it slides on its tyres till it stops; the server is told where it is and how it goes ten times a
   second (the others see it by the snapshots) and once more where it stopped */
function shoveStep(c, dt, now) {
  driveStep(c, { thr: 0, hand: !c.free }, dt, carEnv());
  carWater(c, dt, false); carHedge(c, dt, true);
  carHurt(c, now);
  if (Math.hypot(c.v, c.vl || 0) + Math.abs(c.r || 0) > 0.08 || c.air || c.tumble) c.still = now;   // over: till it stands on its wheels again
  if (c.free && now - c.shove > 6000) c.free = false;   // not away down a long hill
  const end = now - (c.still || now) > 500 || now - c.shove > (c.tumble ? 20000 : 14000);
  if (end) c.v = c.vl = c.r = 0;
  if (end || now - (c.shoveSent || 0) > 100) {
    const pose = [r2(c.x), r2(c.y), r2(c.z), r3(Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw))), r3(c.pitch), r3(c.roll), r2(c.v), r2(c.vl || 0), r3(c.r || 0), wheelsY(c), r2(c.vy || 0)];
    H.send({ t: 'shove', n: Math.round(now), id: c.id, c: pose, take: c.take || undefined }); c.shoveSent = now; c.take = false;
  }
  if (end) { c.shove = 0; c.still = 0; c.settled = false; }
}
// the place another's page shoved an empty car to: there in a few frames
function glideStep(c, dt) {
  const g = c.glide, k = Math.min(1, dt * 10), dy = Math.atan2(Math.sin(g.yaw - c.yaw), Math.cos(g.yaw - c.yaw));
  c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k; c.z += (g.z - c.z) * k; c.yaw += dy * k; c.pitch += (g.pitch - c.pitch) * k; c.roll += (g.roll - c.roll) * k;
  if (Math.hypot(g.x - c.x, g.z - c.z) < 0.01 && Math.abs(dy) < 0.002) { Object.assign(c, g); c.glide = null; c.wy = null; c.loads = null; c.settled = false; }
}
// a corner of the body in a house, a trunk or a bus (driveStep undoes that step, the turn too)
function inHouse(c) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c), l = B.off - B.hw * 0.85, r = B.off + B.hw * 0.85;
  const pts = [[S.x1 - 0.15, l], [S.x1 - 0.15, r], [S.x0 + 0.15, l], [S.x0 + 0.15, r], [S.x1 - 0.1, B.off], [S.x0 + 0.1, B.off]].map(([lx, lz]) => toWorld(c, lx, lz));
  return pts.some(([x, z]) => buildingAt(x, z)) || inSolid(c, pts);
}
/* a place p for the car c put back onto its wheels (server/vehicles.mjs standUp): clear, inside the arena, with no house and
   no wall as high as the car between it and the car — nobody is carried through a fence or a house by it. A car already
   in a house comes out of it by the nearest side */
function carFree(p, c) {
  const A = H.arena(); if (A && Math.hypot(p.x - A.cx, p.z - A.cz) > A.r - 4) return false;
  if (Math.abs(p.x) > HX - 3 || Math.abs(p.z) > HY - 3 || !clearAt(p, c) || solidPush({ ...p }, () => {})) return false;   // solidPush: a trunk, a bus
  const B = bodyBox(c), [x, z] = toWorld(c, 0, B.off), dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz), y = Math.max(c.y + B.lo, p.y) + 0.9;
  if (l < 0.3 || buildingAt(x, z)) return true;
  for (let s = 0.4; s < l; s += 0.4) if (buildingAt(x + dx / l * s, z + dz / l * s)) return false;
  let cut = false;
  COL.near(x + dx / 2, z + dz / 2, l / 2 + 0.5, id => {
    if (cut || y >= wallTop(id) || y <= wallBottom(id)) return;
    const k = id * 6, ax = COL.s[k] - x, az = COL.s[k + 1] - z, bx = COL.s[k + 2] - x, bz = COL.s[k + 3] - z;
    const sa = dx * az - dz * ax, sb = dx * bz - dz * bx, ex = bx - ax, ez = bz - az, t0 = ex * -az - ez * -ax, t1 = ex * (dz - az) - ez * (dx - ax);
    if (sa * sb < 0 && t0 * t1 < 0) cut = true;
  });
  return !cut;
}
let squares;
// the surface under a tyre (driveStep's env.road): 1 asphalt (the streets, the car parks, the decks), 2 setts and pavers
// (the sidewalks, the paved squares), 0 off the road
function tyrePaved(x, z, y) {
  if (roadHeightAt(x, z, y) !== null || onBridge(x, z, y)) return 1;
  if (walkH(x, z) > 0) return 2;
  const lot = parkingPaved(x, z); if (lot !== null) return lot ? 1 : 0;
  squares ??= AREAS.filter(a => a.cls === 12);
  for (const a of squares) {
    const [x0, z0, x1, z1] = a.bb;
    if (x >= x0 && z >= z0 && x <= x1 && z <= z1 && pip(x, z, a.rings[0]) && !a.rings.slice(1).some(h => pip(x, z, h))) return 2;
  }
  // Landmark bridges draw their own decks, outside the street mesh (that of the Nicholas gate: onBridge).
  return onCarriage(x, z) ? 1 : 0;
}
// how wet the ground is under a tyre: the rain beyond the storm's wall (src/render/wet.js), as the ground is drawn
function tyreWet(x, z) { const w = U.uWet?.value; return w && w.w > 0 && (x - w.x) ** 2 + (z - w.y) ** 2 > w.z * w.z ? w.w : 0; }
/* the puddle under a tyre, 0…1, as the ground is drawn (src/render/puddles.js): first whether the noise has one there, which is quick, then
   whether the ground is hard and level. The drive does not feel it: on the plain levels of the graphics the streets have no puddles */
function puddleUnder(x, z, y) {
  if (!puddleAt(x, z)) return 0;
  const s = tyrePaved(x, z, y); if (!s) return 0;
  if (Math.abs(y - terrainH(x, z)) > 0.5) return puddleAt(x, z, 0, 0, s === 2);   // the deck of a bridge is level, whatever lies under it
  return puddleAt(x, z, (terrainH(x + 0.75, z) - terrainH(x - 0.75, z)) / 1.5, (terrainH(x, z + 0.75) - terrainH(x, z - 0.75)) / 1.5, s === 2);
}
const streetFilm = (x, z) => Math.max(0.55 * (U.uDamp?.value.x || 0), stormWet(x, z));   // the film of water on the whole street: the night's, the storm's
const clamp1 = v => Math.max(-1, Math.min(1, v)), clampG = v => Math.max(-9, Math.min(9, v || 0));
// Carry free look on the smooth heading. Mouse and touch respond immediately,
// including while the car is changing sides. In the seat the look stays with the body.
function lookBack(c, yaw0, dt, now) {
  if (CAR.view) P.yaw += angleDelta(c.yaw - yaw0);
  else {
    CAR.chase.yaw ??= yaw0;
    P.yaw += updateChase(CAR.chase, c, dt, reduceMotion);
    if (now - CAR.lookT > 1100 && Math.hypot(c.v, c.vl || 0) > 2) {
      const ease = Math.min(1, (now - CAR.lookT - 1100) / 300);
      P.yaw -= clamp1(angleDelta(P.yaw - CAR.chase.yaw)) * (1 - Math.exp(-dt * 2.2 * ease));
      P.pitch += (CAM.rest - P.pitch) * (1 - Math.exp(-dt * 1.2 * ease));
    }
  }
  P.pitch = CAR.view ? Math.max(-1.1, Math.min(0.9, P.pitch)) : Math.max(-0.8, Math.min(0.3, P.pitch));
  CAR.lastYaw = P.yaw; CAR.lastPitch = P.pitch;
}
const turnedLook = now => { if (Math.abs(P.yaw - CAR.lastYaw) > 1e-5 || Math.abs(P.pitch - CAR.lastPitch) > 1e-5) CAR.lookT = now; };   // the mouse (or the finger) turned the look
/* the frame of a passenger: the car taken along its snapshots before the camera is set (carTick, later in the frame,
   leaves it there), his eyes and his look carried with it */
function rideStep(dt) {
  const c = CAR.ride, now = performance.now(), yaw0 = c.yaw; CAR.rode = true;
  turnedLook(now);
  if ((c.driver || c.coast) && !c.shove && c.buf.length) follow(c, NET.view(now), dt);
  CAR.shake *= Math.exp(-dt * 6);   // a crash shakes him too (carShake): the car is not his, only the server's word tells him of it
  lookBack(c, yaw0, dt, now); seat(c);
  if (carSub(c) > 0 && P.y < WB.surf + 0.05) { if ((CAR.under += dt) > 1.2) drownOut(c); } else CAR.under = 0;
}
// the frame of the one in a car (instead of the walk, src/game/loop.js)
function carDrive(dt) {
  if (CAR.ride) { rideStep(dt); return; }
  const c = CAR.me; if (!c) return;
  const now = performance.now();
  readyDents(c);
  turnedLook(now);
  // The round stick normally gives only 71% gas and steering on the diagonal. In drift, let the forward
  // diagonal reach both end stops together, keeping the distance from the centre for fine control.
  const scale = !CAR.dsc && !touch.pedals && touch.mz > 0 ? Math.hypot(touch.mx, touch.mz) / Math.max(Math.abs(touch.mx), touch.mz) : 1;
  const forward = keys.has(SET.keys.forward) || keys.has('ArrowUp'), back = keys.has(SET.keys.back) || keys.has('ArrowDown');
  const f = Number(forward) - Number(back) + touch.mz * scale;
  const s = (keys.has(SET.keys.left) || keys.has('ArrowLeft') ? 1 : 0) - (keys.has(SET.keys.right) || keys.has('ArrowRight') ? 1 : 0) - touch.mx * scale;
  const input = { thr: clamp1(f), str: clamp1(s), hand: keys.has(SET.keys.jump), dsc: CAR.dsc,
    burnout: (forward && back || touch.both) && !(c.sub > AQUA.stall) };
  if ((c.sub || 0) > AQUA.stall) { input.thr = 0; input.hand = false; }   // the water over the intake: the engine is dead
  if (CAR.free) setFree(c);
  // stuck: the pedals pressed, and no way made (1.2 m) for a while
  if (!CAR.home || c.tumble || Math.hypot(c.x - CAR.home[0], c.z - CAR.home[1]) > 1.2) { CAR.home = [c.x, c.z]; CAR.stuck = 0; }
  else if (Math.abs(input.thr) > 0.4 && !input.hand) CAR.stuck += dt;
  c.crew = 1 + (c.riders ? c.riders.filter(Boolean).length : 0);
  const yaw0 = c.yaw, off0 = c.wy?.off; let knock = driveStep(c, input, dt, carEnv());
  if (c.kerb) wheelThud(c.kerb, now, true);
  else if (off0 && c.wy?.off) wheelThud(Math.max(...c.wy.off.map((y, i) => Math.abs(y - off0[i]))) / dt, now);
  tellFuel(c, H.send, now); tellWear(c, H.send, now);
  carWater(c, dt, true); carHedge(c, dt, true);
  for (const b of H.bodies?.() || []) if (b && inBody(c, b.x, b.y, b.z, 0.3)) hitBodyOnce(c, b.id, b.x, b.z, now);
  knock = Math.max(knock, c.hit?.[4] || 0);   // another car met (carMeet) is not in driveStep's own knock
  carHurt(c, now);
  /* the camera feels the knock (up to a whole shake at 12 m/s), the landing and the kerbs (the sudden change of the body's
     sway on its springs, the jolt) */
  const jolt = CAR.jolt ? Math.abs(c.vy - CAR.jolt[0]) + 0.6 * (Math.abs(c.pitchRate - CAR.jolt[1]) + Math.abs(c.rollRate - CAR.jolt[2])) : 0;
  CAR.jolt = [c.vy, c.pitchRate, c.rollRate];
  // and the surface: the setts' joints and the bumps off the road, as the speed grows
  const sp = Math.hypot(c.v, c.vl || 0), paved = pavedShare(c), rough = c.tumble ? 0 : (0.07 * (c.setts || 0) + 0.08 * (1 - paved)) * Math.min(1, sp / 14);
  CAR.shake = Math.max(CAR.shake * Math.exp(-dt * 6), knock > 1.5 ? Math.min(1, knock / 12) : 0, Math.min(0.4, Math.max(0, (jolt - 0.08) * 0.5)), c.kerb * 0.38, rough);
  lookBack(c, yaw0, dt, now);
  if (knock > 3) crash(knock);
  seat(c);
  if (c.sub > 0) {
    if (!CAR.wetSaid) { CAR.wetSaid = true; say('Машина в воде!'); }
    CAR.under = wet(c.x, c.z) && P.y < WB.surf + 0.05 ? CAR.under + dt : 0;   // the water over the driver's eyes
    if (CAR.under > 1.2 || (CAR.under > 0 && c.flood > 0.6)) drownOut(c);   // a plunge that bobs up again is lived through; a cabin full of water is not: out through the window, up to the surface
  } else { CAR.wetSaid = false; CAR.under = 0; }
}
/* the camera at the wheel (src/game/loop.js): behind and above the car, pulled in before a house, or the eyes of his seat.
   The chase heading and the pull under power come from updateChase. In the seat the head goes with the weight (CAM.head).
   It stands low and far with a longer lens (rest, up, tilt; fov: the share of the player's own): from 2.8 m up through a
   wide one the bumper hid the tyres, a body with no wheels hung over the road, and near to the lens it looked a toy */
const CAM = { rest: -0.09, up: 0.2, tilt: 0.045, fov: 0.85, head: 0.007 };
function carCam(cam, dt) {
  const c = CAR.me || CAR.ride; if (!c) return false;
  const S = CAR_SPEC[c.kind];
  // the speed widens the view (the street rushes past at the edges); the mp.js zoom sets the fov back each frame, this comes after it
  const sp = Math.hypot(c.v, c.vl || 0), widen = Math.max(0, (sp - 8) * 0.38) + 2.4 * (CAR.chase.power || 0);
  const fovT = SET.fov * (CAR.view ? 1 : CAM.fov) + (reduceMotion ? 0 : Math.min(13, widen)) * (CAR.view ? 0.6 : 1);
  CAR.fov = CAR.fov ? CAR.fov + (fovT - CAR.fov) * Math.min(1, dt * 3) : fovT;
  if (armed()) CAR.fov = 0;   // a passenger with his gun: the zoom of his sight rules (mp.js)
  else if (Math.abs(cam.fov - CAR.fov) > 0.05) { cam.fov = CAR.fov; cam.updateProjectionMatrix(); }
  // the shake: a few unrelated waves (no two frames alike, no pattern), as strong as CAR.shake
  const a = reduceMotion ? 0 : CAR.shake, w = performance.now() / 1000;
  const sx = a * 0.12 * (Math.sin(w * 41.3) + Math.sin(w * 23.9 + 1.3)) / 2, sy = a * 0.12 * (Math.sin(w * 37.7 + 2.1) + Math.sin(w * 19.1)) / 2;
  const sp0 = a * 0.02 * Math.sin(w * 33.1 + 0.7), sr0 = a * 0.02 * Math.sin(w * 29.3 + 2.9);
  if (CAR.view) {
    const [x, y, z] = seatOf(c, CAR.seat), look = P.yaw - c.yaw, q = Math.cos(look), t = Math.sin(look); cam.position.set(x, y + sy * 0.3, z);
    if (!CAR.ride && !reduceMotion) { const f = -CAM.head * clampG(c.ax), l = -CAM.head * clampG(c.ay), s = Math.sin(c.yaw), k = Math.cos(c.yaw); cam.position.x += -s * f - k * l; cam.position.z += -k * f + s * l; }
    if (CAR.ride) { cam.rotation.set(P.pitch, P.yaw, (c.roll * q + c.pitch * t) * 0.5); return true; }   // the middle of the screen is where his shots go: the body sways round him
    cam.rotation.set(P.pitch + c.pitch * q - c.roll * t + sp0 * 0.7, P.yaw, c.roll * q + c.pitch * t + sr0 * 0.7); return true;
  }
  // the camera follows the car up and down with a little lag: a landing sinks the car under it, the camera catches up
  // (a car rolling over turns about its middle, not about its wheels: the camera goes with the middle)
  const lie = S.hcg * Math.sin(c.roll || 0), up = c.y - S.hcg * (1 - Math.cos(c.roll || 0)) + S.h + (S.camUp ?? CAM.up); CAR.camY = CAR.camY == null || Math.abs(up - CAR.camY) > 3 ? up : CAR.camY + (up - CAR.camY) * Math.min(1, dt * 7);
  const pitch = P.pitch, tx = c.x - Math.cos(c.yaw) * lie, ty = CAR.camY, tz = c.z + Math.sin(c.yaw) * lie;
  const aim = P.yaw, from = aim - (CAR.chase.lag || 0);
  const dist = S.cam + (CAR.chase.extra || 0), dx = Math.sin(from) * Math.cos(pitch), dy = -Math.sin(pitch), dz = Math.cos(from) * Math.cos(pitch);
  let d = dist;
  for (let s = 1; s <= dist; s += 0.5) {
    const x = tx + dx * s, z = tz + dz * s, y = ty + dy * s, floor = groundH(x, z, y);
    // Sample the upper surface as well as the road. The chase camera can reach the girders
    // even when the car itself fits comfortably (Smilšu over Varšavas, 1.7 m deep).
    const deck = walkLift(x, z);
    const beam = deck > floor + 2.5 && deck > ty + 0.6 && y > deck - 1.85;
    if (buildingAt(x, z, y) || y < floor + 0.25 || beam) { d = Math.max(1.2, s - 0.6); break; }
  }
  // Only delay the return from an obstruction. The throttle response is already damped.
  if (CAR.camD && d > CAR.camD) d = CAR.camD + (d - CAR.camD) * (1 - Math.exp(-2.5 * dt));
  CAR.camD = d < dist - 0.01 ? d : 0;
  const x = tx + dx * d, z = tz + dz * d; let y = ty + dy * d; y = Math.max(y, groundH(x, z, y) + 0.35);
  cam.position.set(x + sx * Math.cos(aim), y + sy, z - sx * Math.sin(aim)); cam.rotation.set(pitch + CAM.tilt + sp0, aim, sr0);
  return true;
}
// what the state message carries for the driver: the car's pose and motion
const r2 = v => +v.toFixed(2), r3 = v => +v.toFixed(3), wheelsY = c => c.wy?.map((y, i) => r2(roadUnder(c, i)));
function carState() {
  const c = CAR.me; if (!c) return;
  const pose = [r2(c.x), r2(c.y), r2(c.z), r3(Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw))), r3(c.pitch), r3(c.roll), r2(c.v), r3(c.steer), r2(c.slip || 0), wheelsY(c)];
  const brake = c.brakeSlip ? c.brakeSlip.reduce((bits, ratio, i) => bits | (Math.round(ratio * 15) << (4 * i)), 0) : null;
  const spin = c.rearSlip ? Math.round(c.rearSlip[0] * 15) | Math.round(c.rearSlip[1] * 15) << 4 : null;
  const rise = Math.abs(c.vy || 0) > 0.5, side = c.vl || c.r || rise;   // rise: in flight or landing, the server judges what it does to those inside (server/crew.mjs)
  if (brake !== null || spin !== null || side) pose.push(brake);
  if (spin !== null || side) pose.push(spin);
  if (side) { pose.push(r2(c.vl || 0)); pose.push(r3(c.r || 0)); }
  if (rise) pose.push(r2(c.vy));
  return pose;
}
// the crash hurt the one inside (mp.js): the camera takes it, k 0…1
const carShake = k => { if (CAR.me || CAR.ride) CAR.shake = Math.max(CAR.shake, Math.min(1, k)); };
const driving = () => !!(CAR.me || CAR.ride);   // in a car, at the wheel or not: no walk
const atWheel = () => !!CAR.me;   // the hands are on the wheel: no gun, no grenade, no sight
const armed = () => !CAR.me && !(CAR.ride && !CAR.view);   // the gun is in the hands: on foot, or in a passenger's seat seen from it
// a passenger takes to his gun (the trigger, the sight, a grenade): from the view behind the car back into the seat, the
// look stays. false: at the wheel, no gun for him
function rideAim() {
  if (CAR.me) return false;
  if (CAR.ride && !CAR.view) setView(1);
  return true;
}
const rideSpeed = () => (CAR.ride ? CAR.ride.v : null);   // of a passenger's car: it spoils his aim (rideSpread); null — not a passenger
const carSeatOf = id => crew.get(id) || null;   // [the car, the seat: 0 — the wheel] of a player in a car
const carSelf = () => (CAR.me ? [CAR.me, 0] : CAR.ride ? [CAR.ride, CAR.seat] : null);   // your own
function carSeal() {
  const c = CAR.me || CAR.ride;
  return c && CAR.view ? cabinSeal(c, !CAR_SPEC[c.kind].saddle) : 0;
}
const carOutside = () => driving() && !CAR.view;   // the view from behind the car: you see yourself in it (mirror-self.js)

/* ---------- the sound: the engines, the tyres, the wind; the doors, the knocks ----------
   The engine is its exhaust, cylinder by cylinder, in its own firing order (src/game/engine-sound.js): the revs follow
   the gearbox of driveStep (they climb in a gear, drop at the change, stutter at the limiter), the gas sets the charge
   of each pulse, the driver's seat (T) hears it through the body, the gearbox and the axle whine by their own teeth.
   Getting in, the door opens and shuts and the starter turns the engine over until it catches; getting out, the
   engine dies and the door goes again. Another's car is heard within 70 m: its revs guessed from its speed (the
   snapshots carry no gearbox), its gas from its acceleration, its pitch raised as it comes and lowered as it goes
   (Doppler), its highs eaten by the air. The two BMWs idle on their own engines, recorded, and the E60's V10 is its
   own recording above 4500 rpm too, pulling at full gas or running with the gas shut (REC): the recordings follow the
   revs and leave the rest to the model. Where the browser has no AudioWorklet, three oscillators play the engine as
   before. The tyres: a recorded squeal (sounds/car-squeal.mp3) on the asphalt as hard as they slide, the crunch of
   gravel (car-gravel) under the wheels off it as fast as they roll and scrub, the roar of the asphalt at speed; the
   wind at the windows, the spray in rain, the turbo under boost and on lift (vehicle-audio.mjs).
   A knock: the thud of the springs, the clank of the body, a real crash heard inside or outside.
   The floor dragged over a kerb: car-belly.mjs. */
const LOOPS = { 'car-squeal': 5, 'car-gravel': 6, 'car-scrape': 3.2, 'car-idle-e39': 1.36005, 'car-idle-e60': 5.89349,   // s: one period of each loop (tools/car-sounds.py writes it twice)
  'car-e60-on-5200': 0.59927, 'car-e60-on-6000': 0.84506, 'car-e60-on-6800': 2.43177, 'car-e60-on-7500': 2.41683, 'car-e60-on-8100': 2.41964,
  'car-e60-off-5400': 1.18125, 'car-e60-off-6200': 2.43068, 'car-e60-off-7000': 0.57537 };
/* the recorded engines (sounds/README.md, CC BY 3.0), each loop at steady revs: [its name, its revs, its level against
   the model at those revs (K-weighted), its layer: 'idle', 'on' (a pull at full gas), 'off' (the gas shut)]. A loop
   plays at the car's revs; between two loops of a layer close by (up to 1.3 times apart) the sound passes from one to
   the other, across a wider gap each fades out (an idle over 1.2–1.75 times its revs, a loop under way over 1.1–1.35,
   for its pitch shifts its timbre) and the model fills in. The gas weighs the
   two layers; under gas an idle gives way to the model (an idle carries no load). Ordered by the revs */
const REC = {
  car_e39: [['car-idle-e39', 883, 0.1, 'idle']],
  car_e60: [['car-idle-e60', 1001, 0.09, 'idle'], ['car-e60-on-5200', 5200, 0.457, 'on'], ['car-e60-off-5400', 5400, 0.151, 'off'], ['car-e60-on-6000', 6000, 0.462, 'on'],
    ['car-e60-off-6200', 6200, 0.163, 'off'], ['car-e60-on-6800', 6800, 0.473, 'on'], ['car-e60-off-7000', 7000, 0.17, 'off'], ['car-e60-on-7500', 7500, 0.49, 'on'], ['car-e60-on-8100', 8100, 0.501, 'on']],
};
const fadeOut = (q, z) => z[3] === 'idle' ? 1 - Math.max(0, Math.min(1, (q - 1.2) / 0.55)) : 1 - Math.max(0, Math.min(1, (q - 1.1) / 0.25));
// the recorded share of an engine this frame (0…1): the gains of its loops set, a loop started when it is wanted and stopped a while after
function recMix(e, Z, rpm, load, on, cut, dop, t) {
  const L = Math.max(0, Math.min(1, (load - 0.15) / 0.5)), w = new Map(); let cov = 0;
  if (on > 0) for (const [layer, k] of [['on', L], ['off', 1 - L]]) {
    if (k <= 0) continue;
    let a = null, b = null;
    for (const z of Z) if ((z[3] === layer || z[3] === 'idle') && soundBuf(z[0])) { if (z[1] <= rpm) a = z; else if (!b) b = z; }
    let wa = 0, wb = 0;
    if (a && b && b[1] / a[1] <= 1.3) { wb = Math.log(rpm / a[1]) / Math.log(b[1] / a[1]); wa = 1 - wb; }
    else if (!a && b && b[3] === 'idle') wb = 1;   // under the idle's own revs: the idle, slowed
    else { if (a) wa = fadeOut(rpm / a[1], a); if (b) wb = fadeOut(b[1] / rpm, b); const n = wa + wb; if (n > 1) { wa /= n; wb /= n; } }
    for (const [z, v0] of [[a, wa], [b, wb]]) {
      const v = z && v0 * k * on * (z[3] === 'idle' && layer === 'on' ? 0.3 : 1);
      if (v > 0) { w.set(z, (w.get(z) || 0) + v); cov += v; }
    }
  }
  const gate = cut ? (Math.random() < 0.5 ? 0.15 : 1) : 1;   // the limiter's stutter
  for (const z of Z) {
    const v = w.get(z) || 0; let r = e.rec.get(z[0]);
    if (!r && v > 0) { r = loopOf(e.ctx, z[0], e.cf); if (!r) continue; e.rec.set(z[0], r); }
    if (!r) continue;
    r.s.playbackRate.setTargetAtTime(Math.max(0.3, Math.min(2.5, rpm / z[1] * dop)), t, 0.025);
    r.g.gain.setTargetAtTime(z[2] * Math.sqrt(v) * gate, t, cut ? 0.01 : 0.05);
    if (v > 0) r.t = t; else if (t - (r.t ?? t) > 1.5) { try { r.s.stop(); r.g.disconnect(); } catch (err) {} e.rec.delete(z[0]); }
  }
  return Math.min(1, cov);
}
const ENG_VOL = 0.86;   // leave room for the contact patches, wind and combat even at full load
let noise = null;
function noiseBuf(ctx) {
  if (!noise) { const n = ctx.sampleRate * 0.35 | 0; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.16)); }
  return noise;
}
let hiss = null;   // a second of plain noise for the fallback squeal
function hissBuf(ctx) { if (!hiss) { const n = ctx.sampleRate | 0; hiss = ctx.createBuffer(1, n, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return hiss; }
// a recorded loop into dest, silent until its gain is raised; null while the recording has not come
function loopOf(ctx, name, dest) {
  const b = soundBuf(name); if (!b) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain(), L = LOOPS[name];
  s.buffer = b; s.loop = true; s.loopStart = b.duration * 0.25; s.loopEnd = s.loopStart + L;   // any stretch one period long loops without a seam
  g.gain.value = 0; s.connect(g); g.connect(dest); s.start(0, s.loopStart + Math.random() * L);
  return { s, g };
}
// the old squeal (no recording yet, or none decoded): a narrow band of noise
function hissBand(ctx, dest) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = hissBuf(ctx); s.loop = true; f.type = 'bandpass'; f.Q.value = 9; f.frequency.value = 1000; g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(dest); s.start(); return { s, g, f };
}
function engineMake(own, c) {
  const A = H.audio(); if (!A) return null;
  try {
    const ctx = A.ctx, bus = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null, eg = ctx.createGain();
    bus.type = 'lowpass'; bus.frequency.value = 18000; g.gain.value = 0; eg.gain.value = 0;   // the bus: the air's dullness (another's car), the level, the side
    const out = p || A.out; if (p) p.connect(A.out);
    bus.connect(g); g.connect(out);
    const mg = ctx.createGain(), cf = ctx.createBiquadFilter(); mg.connect(eg); cf.type = 'lowpass'; cf.frequency.value = 20000; cf.connect(eg);   // the model's share; the recordings' way in (dulled in the cabin)
    const e = { ctx, own, kind: c.kind, bus, g, p, eg, mg, cf, node: null, prm: null, osc: null, rec: new Map(), seed: 1 + Math.floor(Math.random() * 1e6), start: 0, gone: false };
    if (own) {
      e.thrust = ctx.createBiquadFilter(); e.thrust.type = 'peaking'; e.thrust.Q.value = 0.75;
      e.pull = 0; e.pullAt = ctx.currentTime;
      eg.connect(e.thrust); e.thrust.connect(bus);
    } else eg.connect(bus);
    engineReady(ctx);   // the processor loads in a few milliseconds: the node is made by engineSet once it is there
    // At the wheel one side can be on the verge while the other skids on the asphalt.
    // From outside the whole car moves together. The shell shades the upper tyre noise.
    e.tyres = ctx.createBiquadFilter(); e.tyres.type = 'lowpass'; e.tyres.frequency.value = 18000; e.tyres.connect(bus);
    if (own && p) {
      e.skidPan = ctx.createStereoPanner(); e.gritPan = ctx.createStereoPanner();
      e.skidPan.connect(e.tyres); e.gritPan.connect(e.tyres);
    }
    e.sq = loopOf(ctx, 'car-squeal', e.skidPan || e.tyres) || hissBand(ctx, e.skidPan || e.tyres);
    e.gr = loopOf(ctx, 'car-gravel', e.gritPan || e.tyres);
    e.road = roadNoise(ctx, bus);
    return e;
  } catch (err) { return null; }
}
// the old engine, where there is no AudioWorklet: three oscillators at the firing of four cylinders (rpm / 30 Hz) and
// an octave round it through a low-pass; the gas opens the filter and brings up the harsh upper one
function oscMake(e) {
  const ctx = e.ctx, o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator(), g3 = ctx.createGain(), f = ctx.createBiquadFilter();
  o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sawtooth'; f.type = 'lowpass'; f.Q.value = 2.5; g3.gain.value = 0;
  o1.connect(f); o2.connect(f); o3.connect(g3); g3.connect(f); f.connect(e.eg);
  for (const o of [o1, o2, o3]) o.start();
  return { o1, o2, o3, g3, f };
}
// the revs of a car heard from outside (the snapshots carry no gearbox): the lowest gear under 80 % of the red line
function revsOf(c) {
  const S = CAR_SPEC[c.kind]; let g = 0;
  while (g < S.gears.length - 1 && gearRpm(S, c.v, g) > S.red * 0.8) g++;
  c.revG = c.v < -0.3 ? -1 : g;
  if (c.brakeSlip) {
    const rim = Math.abs(c.v) * (1 - (c.brakeSlip[2] + c.brakeSlip[3]) / 2);
    return Math.max(S.idle, Math.min(S.red, gearRpm(S, rim, g)));
  }
  return Math.min(S.red, Math.max(S.idle, gearRpm(S, c.v, g)) + (c.slip || 0) * 1800);
}
/* one frame of a car's sound. load: the gas (0…1); vol: the level of the whole (1 at the wheel); pan: the side;
   d: the distance (the air dulls it); dop: the Doppler factor of its pitch */
function engineSet(e, c, load, vol, pan, d = 0, dop = 1) {
  if (!e || e.gone) return;
  const S = CAR_SPEC[c.kind], E = ENGINES[c.kind], t = e.ctx.currentTime, sp = Math.hypot(c.v, c.vl || 0);
  const local = e.own || c === CAR.ride, seal = cabinSeal(c, local && CAR.view && !S.saddle);
  if (!e.node && !e.osc) {
    const n = engineNode(e.ctx, e.kind, e.seed);
    if (n) { n.connect(e.mg); e.node = n; e.prm = {}; n.parameters.forEach((v, k) => { e.prm[k] = v; }); }
    else if (engineFails(e.ctx)) e.osc = oscMake(e);
  }
  let rpm = c.rpm || revsOf(c), ign = 1, starter = 0, caught = 1;
  /* the start (e.start: when the starter engages): it turns the crank against the compressions until the engine
     catches, flares up and settles to its idle. A driver in a hurry (the gas at once) cuts it short */
  if (e.start) {
    if (e.own && load > 0.1 && t - e.start < E.crank) e.start = t - E.crank;
    const a = t - e.start;
    if (a < 0) { rpm = 0; ign = 0; load = 0; }   // the door first
    else if (a < E.crank) { rpm = 170 + 90 * a / E.crank; ign = 0; starter = 1; load = 0; }
    else if (a < E.crank + 1.8) { const k = a - E.crank; rpm = Math.max(rpm, S.idle * (1 + 0.9 * Math.min(1, k / 0.12) * Math.exp(-k * 2.4))); caught = Math.max(0, Math.min(1, (k - 0.4) / 0.6)); }
    else e.start = 0;
  }
  const cut = e.own ? !!c.cut : rpm >= S.red - 1 && load > 0.5;
  // Emphasise the pulse of each exhaust bank when the clutch bites or the driver
  // gets back on the gas. Both the recordings and the model pass through here.
  const pull = e.own && ign && !c.air && !c.tumble ? load * THREE.MathUtils.clamp((c.shaft || 0) / 9, 0, 1) : 0;
  if (e.thrust) {
    const attack = Math.max(0, pull - e.pull);
    e.pull += (pull - e.pull) * (1 - Math.exp(-(t - e.pullAt) / (attack ? 0.25 : 0.08))); e.pullAt = t;
    e.thrust.frequency.setTargetAtTime(THREE.MathUtils.clamp(rpm * E.cyl / (120 * E.pipe.length), 95, 320), t, 0.045);
    e.thrust.gain.setTargetAtTime(2.2 * pull + 3 * attack, t, 0.035);
  }
  if (e.node) {
    const P = e.prm, gear = e.own ? c.gear : c.revG ?? 0, top = S.gears.length - 1;
    P.rpm.setTargetAtTime(rpm * dop, t, ign ? 0.025 : 0.01); P.load.setTargetAtTime(load, t, 0.04);
    P.ign.setValueAtTime(ign, t); P.cut.setValueAtTime(cut ? 1 : 0, t); P.starter.setTargetAtTime(starter, t, starter ? 0.01 : 0.04);
    P.cabin.setValueAtTime(seal, t);   // the processor glides between the two
    // the axle sings by its crown wheel's teeth, the gearbox by its mesh outside the direct gear (the reverse's straight teeth the loudest)
    P.axle.setTargetAtTime(Math.abs(c.v) / (2 * Math.PI * S.wheelR) * E.axleT * dop, t, 0.05);
    P.axleAmp.setTargetAtTime(E.axleW * Math.min(1, sp / 25) * (0.4 + 0.6 * load), t, 0.1);
    const gw = gear < 0 ? Math.max(E.gearW, 0.4) * 1.6 : gear < top ? E.gearW : E.gearW * 0.2;
    P.gearAmp.setTargetAtTime(ign ? gw * (0.3 + 0.7 * load) * Math.min(1, rpm / 2500) : 0, t, 0.1);
    e.eg.gain.setTargetAtTime(ENG_VOL * E.gain, t, 0.05);
    const Z = REC[c.kind];
    if (Z) {   // the recordings where there are some (the starter and the catch of a start are the model's), the model the rest
      const cov = recMix(e, Z, rpm, load, ign && !starter ? caught : 0, cut, dop, t);
      e.mg.gain.setTargetAtTime(Math.sqrt(1 - cov), t, 0.05); e.cf.frequency.setTargetAtTime(20000 * 0.045 ** seal, t, 0.07);
    }
  } else if (e.osc) {
    const o = e.osc, x = Math.min(1.05, rpm / S.red), fq = rpm * dop / 30, lim = cut ? 0.55 + 0.45 * Math.random() : 1;   // the limiter's stutter
    o.o1.frequency.setTargetAtTime(fq, t, 0.03); o.o2.frequency.setTargetAtTime(fq * 0.5, t, 0.03); o.o3.frequency.setTargetAtTime(fq * 2.01, t, 0.03);
    o.g3.gain.setTargetAtTime(0.12 + 0.4 * load * x, t, 0.06);
    o.f.frequency.setTargetAtTime(220 + x * 1500 * (0.5 + 0.5 * load) * (1 - 0.45 * seal), t, 0.05);
    e.eg.gain.setTargetAtTime(ign ? 0.075 * lim * (0.5 + 0.3 * load + 0.35 * x) : 0, t, 0.05);
  }
  // The driver feels the clutch take up the load again. Snapshots carry no actual shift,
  // so never invent this transient when the estimated gear of a passing car changes.
  if (e.own && e.changing && !c.shiftT && !c.air && !c.tumble && sp > 2) {
    const strength = (0.045 + 0.07 * load + 0.035 * S.slack) * (0.55 + 0.45 * seal);
    playSound(e.ctx, e.bus, 'car-thud', { vol: strength, rate: 1.35 - 0.35 * S.slack, lp: 390, cut: 0.16 });
    playSound(e.ctx, e.bus, 'car-knock', { vol: 0.24 * strength, rate: 1.6, lp: 1600, cut: 0.055 });
  }
  e.changing = c.shiftT > 0;
  pavedShare(c);
  const mix = tyreMix(c, e.own), wet = c.wetK || 0, spin = e.own ? Math.max(0, c.ws || 0) : 0;
  const skid = mix.skid * Math.min(1, (sp + spin) / 4) * (1 - 0.46 * wet) * (1 - 0.34 * seal);
  if (e.skidPan) {
    const side = Math.cos(P.yaw - c.yaw) * (0.28 + 0.36 * seal);
    e.skidPan.pan.setTargetAtTime(side * mix.skidSide, t, 0.055); e.gritPan.pan.setTargetAtTime(side * mix.gritSide, t, 0.08);
  }
  e.tyres.frequency.setTargetAtTime(17000 * 0.095 ** seal, t, 0.075);
  if (e.sq.f && soundBuf('car-squeal')) { try { e.sq.s.stop(); e.sq.g.disconnect(); } catch (err) {} e.sq = loopOf(e.ctx, 'car-squeal', e.skidPan || e.tyres); }
  if (!e.gr) e.gr = loopOf(e.ctx, 'car-gravel', e.gritPan || e.tyres);
  if (e.sq.f) e.sq.f.frequency.setTargetAtTime((850 + 350 * mix.skid + 90 * Math.sin(t * 9)) * dop, t, 0.05);
  else e.sq.s.playbackRate.setTargetAtTime((0.9 + 0.22 * Math.sqrt(mix.skid) + 0.004 * sp) * dop, t, 0.08);
  e.sq.g.gain.setTargetAtTime((e.sq.f ? 0.12 : 0.5) * skid * (1 - 0.18 * pull), t, 0.045);
  if (e.gr) {
    e.gr.s.playbackRate.setTargetAtTime((0.7 + Math.min(0.7, sp / 37) + 0.35 * mix.stones) * dop, t, 0.09);
    e.gr.g.gain.setTargetAtTime(0.31 * Math.min(1, (sp + spin) / 15) * (0.7 + 0.6 * (c.slip || 0)) * mix.grit, t, 0.06);
  }
  e.road.update(mix, sp, wet, local, seal, dop, e.own && S.turbo ? c.boost || 0 : 0, load);
  e.g.gain.setTargetAtTime(vol, t, 0.05);
  e.bus.frequency.setTargetAtTime(d ? 16000 / (1 + d * 0.06) : 18000, t, 0.1);
  if (e.p) e.p.pan.setTargetAtTime(pan, t, 0.05);
}
// the share of the wheels on a paved ground (c.setts: on the setts and pavers, c.wetK: how wet), looked at every 150 ms
function pavedShare(c) {
  const now = performance.now(); if (now - (c.pavT || 0) < 150) return c.paved ?? 1;
  c.pavT = now; const W = wheelSpots(c); let n = 0, st = 0, w = 0;
  c.tyreSurface ??= [];
  for (let k = 0; k < 4; k++) { const s = tyrePaved(W[k][0], W[k][1], c.wy?.[k] ?? c.y); c.tyreSurface[k] = s; if (s) n++; if (s === 2) st++; w += tyreWet(W[k][0], W[k][1]); }
  c.setts = st / 4; c.wetK = Math.max(w / 4, c.wetFeet || 0, n ? 0.5 * streetFilm(c.x, c.z) : 0);
  return (c.paved = n / 4);
}
// silence a car: at once (out of hearing), or the key turned (shut): no spark, the crank runs down against its compressions
function engineStop(e, shut = false) {
  if (!e || e.gone) return;
  e.gone = true;
  const t = e.ctx.currentTime;
  try {
    for (const l of [e.sq, e.gr]) if (l) l.g.gain.setTargetAtTime(0, t, 0.08);
    e.road.stop();
    if (shut && e.node && !e.start) {
      const P = e.prm; P.ign.setValueAtTime(0, t); P.load.setValueAtTime(0, t); P.starter.setValueAtTime(0, t); P.gearAmp.setValueAtTime(0, t); P.axleAmp.setValueAtTime(0, t);
      P.rpm.cancelScheduledValues(t); P.rpm.setValueAtTime(Math.max(300, P.rpm.value), t); P.rpm.linearRampToValueAtTime(0, t + 0.75);
      for (const r of e.rec.values()) { r.g.gain.setTargetAtTime(0, t, 0.06); r.s.playbackRate.setTargetAtTime(r.s.playbackRate.value * 0.6, t, 0.2); }
      e.mg.gain.setTargetAtTime(1, t, 0.02);   // the model runs it down
      e.g.gain.setTargetAtTime(0, t + 0.85, 0.08);
    } else e.g.gain.setTargetAtTime(0, t, 0.12);
  } catch (err) {}
  setTimeout(() => {
    try {
      for (const l of [e.sq, e.gr, ...e.rec.values()]) if (l) l.s.stop();
      if (e.osc) for (const o of [e.osc.o1, e.osc.o2, e.osc.o3]) o.stop();
      if (e.node) { e.node.port.postMessage('end'); e.node.disconnect(); }
      e.g.disconnect();
    } catch (err) {}
  }, shut ? 1400 : 700);
}
// a door of a car: opened, then shut; the own one at full, another's within 30 m. A quad has none
function doors(c, own) {
  const A = H.audio(); if (!A || CAR_SPEC[c.kind].saddle) return;
  const s = own ? { d: 0, pan: 0 } : H.spot(c.x, c.y + 1, c.z); if (s.d > 30) return;
  const vol = own ? 0.3 : 0.3 * (1 - s.d / 30) ** 2, lp = own ? 0 : 16000 / (1 + s.d * 0.06);
  try {
    playSound(A.ctx, A.out, 'car-door-open', { vol: vol * 0.8, pan: s.pan, lp });
    playSound(A.ctx, A.out, 'car-door-close', { vol, pan: s.pan, lp, delay: 0.5 + Math.random() * 0.15 });
  } catch (err) {}
}

/* ---------- the tyres on the road: the smoke, the dust and the marks ----------
   Each sliding tyre lays rubber on the asphalt and throws dust on loose ground. A power slide smokes the rear wheels,
   each as hard as it spins (through an open differential the one on the grass alone), while under braking the slip is
   available for all four wheels. The marks are one mesh of quads written in a ring:
   the oldest give their place to the new ones. */
const SKID_MAX = 3000;
const skidGeo = new THREE.BufferGeometry();
{
  const idx = new Uint32Array(SKID_MAX * 6);
  for (let i = 0; i < SKID_MAX; i++) {
    const j = i * 4;
    idx.set([j, j + 2, j + 1, j + 2, j + 3, j + 1], i * 6);   // skidQuad's strip faces up towards the driver
  }
  skidGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  skidGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SKID_MAX * 12), 3).setUsage(THREE.DynamicDrawUsage));
  skidGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SKID_MAX * 16), 4).setUsage(THREE.DynamicDrawUsage));
}
const skidMesh = new THREE.Mesh(skidGeo, worldSpace(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
skidMesh.frustumCulled = false; skidMesh.userData.noProbe = true; skidMesh.name = 'skid-marks'; scene.add(skidMesh);   // in the scene from the start: its shader is compiled with the city's
let skidN = 0;
function skidQuad(t, x, y, z, a, hw) {
  const dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * hw, nz = dx / l * hw, i = skidN++ % SKID_MAX;
  const P = skidGeo.attributes.position, C = skidGeo.attributes.color;
  P.array.set([t.x + nx, t.y, t.z + nz, t.x - nx, t.y, t.z - nz, x + nx, y, z + nz, x - nx, y, z - nz], i * 12);
  C.array.set([0.04, 0.04, 0.04, t.a, 0.04, 0.04, 0.04, t.a, 0.04, 0.04, 0.04, a, 0.04, 0.04, 0.04, a], i * 16);
  P.addUpdateRange(i * 12, 12); C.addUpdateRange(i * 16, 16); P.needsUpdate = true; C.needsUpdate = true;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const SMK = [[0.86, 0.86, 0.85], [0.76, 0.76, 0.76]], DUST = [[0.6, 0.53, 0.42], [0.52, 0.47, 0.39]], LEAF = [[0.24, 0.34, 0.12], [0.3, 0.38, 0.16]];
function wheelFx(c, dt) {
  const sp = Math.hypot(c.v, c.vl || 0);
  const spinning = c.rearSlip && (c.rearSlip[0] > 0.2 || c.rearSlip[1] > 0.2);
  if (!c.g.visible || c.air || (sp < 1.5 && !spinning) || Math.abs(c.x - P.x) > 150 || Math.abs(c.z - P.z) > 150) { for (const t of c.trk) t.on = false; return; }
  const S = CAR_SPEC[c.kind];
  const W = wheelSpots(c), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), lx = -Math.cos(c.yaw), lz = Math.sin(c.yaw);
  const vx = fx * c.v + lx * (c.vl || 0), vz = fz * c.v + lz * (c.vl || 0);
  for (let k = 0; k < 4; k++) {
    const t = c.trk[k], sl = c.brakeSlip ? THREE.MathUtils.clamp((c.brakeSlip[k] - 0.13) / 0.65, 0, 1) : c.rearSlip && k > 1 ? c.rearSlip[k - 2] : (c.slip || 0);
    if (k < 2 && (!c.brakeSlip || sl <= 0.2)) { t.on = false; continue; }
    const [x, z] = W[k], y = c.wy ? roadUnder(c, k) : carGround(x, z, c.y);
    if (c.loads ? c.loads[k] <= 0 : wheelStroke(c, S, k, y) <= -S.droop) { t.on = false; continue; }
    const road = tyrePaved(x, z, y);
    if (road && sl > 0.22) {
      const a = Math.min(0.6, sl * 0.75), markY = y + 0.015;
      if (!t.on) Object.assign(t, { on: true, x, y: markY, z, a });
      else if (Math.hypot(x - t.x, z - t.z) > 0.4) { skidQuad(t, x, markY, z, a, S.wheelR * 0.33); Object.assign(t, { x, y: markY, z, a }); }
    } else t.on = false;
    const amt = road ? (sl > 0.2 ? sl : 0) : (sp > 4 ? Math.min(1, sp / 18) * 0.6 + sl * 0.4 : 0);
    t.puffs += dt * (road ? 17 : 9) * amt;
    while (t.puffs >= 1) {
      t.puffs--;
      const col = road ? SMK : DUST;
      tyrePuff({ x: x + rnd(-0.2, 0.2), y: y + 0.25, z: z + rnd(-0.2, 0.2), vx: vx * 0.25 + rnd(-0.6, 0.6), vy: rnd(0.3, 0.9), vz: vz * 0.25 + rnd(-0.6, 0.6), drag: 1.3, rise: 0.35, wind: 1,
        life: rnd(1.6, 2.8) * (road ? 1 : 0.8), s0: 0.5, s1: rnd(2.4, 3.6) * (road ? 1 : 0.8), grow: 2.5, roll: rnd(0, 6.28), spin: rnd(-0.4, 0.4), c0: col[0], c1: col[1],
        op: (road ? 0.2 + 0.3 * amt : 0.16 + 0.2 * amt), fin: 0.08, fout: 0.35, frame: (Math.random() * 3) | 0, floor: y });
    }
  }
}

/* a pole met by a car: the clang of hollow steel (a few partials of its ringing, the higher ones dying first, over a
   short knock of noise), loud for the driver (own), as far as 80 m for the others; and the thud of a pole that falls
   onto the ground (poleFx.land: src/world/poles.js) */
function poleClang(x, z, v, own, torn = false) {
  const A = H.audio(); if (!A) return;
  const s = own ? { d: 0, pan: 0 } : H.spot(x, 1, z); if (s.d > 80) return;
  try {
    const ctx = A.ctx, t = ctx.currentTime, vol = Math.min(0.55, 0.15 + v * 0.025) * (own ? 1 : (1 - s.d / 80) ** 2), pan = ctx.createStereoPanner(); pan.pan.value = s.pan; pan.connect(A.out);
    for (const [f, a, dec] of [[211, 1, 1.1], [557, 0.6, 0.7], [1093, 0.35, 0.45], [1870, 0.2, 0.25]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * (0.96 + Math.random() * 0.08);
      g.gain.setValueAtTime(vol * a * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dec); o.connect(g); g.connect(pan); o.start(t); o.stop(t + dec + 0.05);
    }
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuf(ctx); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol * 0.9, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.18); n.connect(f); f.connect(g); g.connect(pan); n.start(t); n.stop(t + 0.2);
    if (torn) {   // the foot breaks: a deep crack under the ring
      const b = ctx.createBufferSource(), bf = ctx.createBiquadFilter(), bg = ctx.createGain(); b.buffer = noiseBuf(ctx); b.playbackRate.value = 0.5; bf.type = 'lowpass'; bf.frequency.value = 420;
      bg.gain.setValueAtTime(vol * 1.6, t); bg.gain.exponentialRampToValueAtTime(0.0005, t + 0.45); b.connect(bf); bf.connect(bg); bg.connect(pan); b.start(t); b.stop(t + 0.5);
    }
  } catch (e) {}
}
// dust and crumbs of earth at (x, y, z), thrown along (vx, vz)
function crumbs(x, y, z, vx, vz, up, size, op) {
  tyrePuff({ x, y, z, vx: vx + rnd(-1.1, 1.1), vy: rnd(0.3, 1) * up, vz: vz + rnd(-1.1, 1.1), drag: 2, rise: -0.1, wind: 0.8, life: rnd(0.8, 1.6), s0: 0.25, s1: size * rnd(0.7, 1.3), grow: 2.5,
    roll: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c0: DUST[0], c1: DUST[1], op, fin: 0.04, fout: 0.4, frame: (Math.random() * 3) | 0, floor: y - 0.1 });
}
// the foot of a pole broken off at (x, y, z) by a car going on at (vx, vz); e: the energy it took (kJ)
function poleDust(x, y, z, vx, vz, e) { for (let i = 0, n = 4 + Math.min(8, e / 20); i < n; i++) { const k = rnd(0.1, 0.5); crumbs(x + rnd(-0.2, 0.2), y + rnd(0.1, 0.5), z + rnd(-0.2, 0.2), vx * k, vz * k, 2, 1.4, 0.4); } }
poleFx.cars = () => VEH.map(c => { const [vx, vz] = carVel(c); return { c, vx, vz }; });
// a pole came down on the roof of a car: the clank of its sheet
poleFx.roof = (p, k) => poleClang(p.x + p.fall.ox, p.z + p.fall.oz, Math.min(12, k), false);
poleFx.land = (p, blow) => {   // it struck the ground at `blow` m/s: the dust along it and the thud
  const f = p.fall, L = p.h * Math.sin(f.th), k = Math.min(1, blow / 9 * (p.h > 5 ? 1 : 0.5)), at = q => [p.x + f.ox + f.fx * L * q, p.z + f.oz + f.fz * L * q], [x, z] = at(0.6);
  for (let i = 0, n = k * 7 | 0; i < n; i++) { const [px, pz] = at(rnd(0.1, 1)); crumbs(px, carGround(px, pz, P.y) + 0.1, pz, 0, 0, 0.6, 1.5, 0.22); }
  const A = H.audio(); if (!A) return;
  const s = H.spot(x, 0.5, z); if (s.d > 70) return;
  try {
    const ctx = A.ctx, t = ctx.currentTime, vol = (0.12 + 0.3 * k) * (1 - s.d / 70) ** 2, pan = ctx.createStereoPanner(); pan.pan.value = s.pan; pan.connect(A.out);
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuf(ctx); f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
    n.connect(f); f.connect(g); g.connect(pan); n.start(t); n.stop(t + 0.4);
    const o = ctx.createOscillator(), go = ctx.createGain(); o.frequency.value = 140 + Math.random() * 30;
    go.gain.setValueAtTime(vol * 0.5, t); go.gain.exponentialRampToValueAtTime(0.0005, t + 0.6); o.connect(go); go.connect(pan); o.start(t); o.stop(t + 0.65);
  } catch (e) {}
};
// another driver struck a pole ('knock' of the server)
function carKnock(m) { const p = knockByKey(m.k, +m.dx || 0, +m.dz || 0, +m.v || 0, m.e); if (p) poleClang(p.x, p.z, Math.min(25, 3 + Math.sqrt((m.e || 50) * 1.4)), false, m.v >= 0); }

// Patches (k in m/s) must not mask a kerb (k in 0…1). Group tyres hitting together, keep the two axles distinct.
let thudAt = 0, kerbAt = 0;
function wheelThud(k, now, kerb = false) {
  if (kerb ? k < 0.08 || now - kerbAt < 60 : k < 0.35 || now - thudAt < 110) return;
  const A = H.audio(); if (!A) return;
  thudAt = now; if (kerb) kerbAt = now;
  const vol = kerb ? 0.08 + 0.28 * k : Math.min(0.16, 0.03 + k * 0.06);
  const lp = kerb ? 550 + k * 1000 : 320 + Math.min(500, k * 200);
  playSound(A.ctx, A.out, 'car-thud', { vol: vol * (CAR.view ? 1 : 0.7), rate: 0.8 + Math.random() * 0.25, lp });
}
// a knock of the own car (k: m/s into a wall, or of a landing): a thud of the springs, the clank of the body, a crash
function crash(k) {
  const now = performance.now(); if (now - CAR.crashAt < 300) return; CAR.crashAt = now;
  const A = H.audio(); if (!A) return;
  try {
    const ctx = A.ctx;
    const cabin = CAR.view && CAR.me && !CAR_SPEC[CAR.me.kind].saddle;
    if (k > 11 && playSound(ctx, A.out, cabin ? 'car-crash-in' : 'car-crash', { vol: Math.min(0.9, 0.35 + (k - 11) * 0.04) * (cabin ? 1 : 0.66), rate: 0.95 + Math.random() * 0.1 })) return;
    const hard = k > 6;   // a soft one is the dull thud of the body, a hard one its clank over the thud
    const thud = playSound(ctx, A.out, 'car-thud', { vol: Math.min(0.5, 0.06 + k * 0.045) * (hard ? 0.6 : 1), rate: 0.9 + Math.random() * 0.2, lp: hard ? 0 : 900 + k * 150 });
    if (hard ? playSound(ctx, A.out, 'car-knock', { vol: Math.min(0.55, 0.05 + k * 0.035), rate: 0.92 + Math.random() * 0.16 }) : thud) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf(ctx); f.type = 'lowpass'; f.frequency.value = 500 + Math.min(1500, k * 60); g.gain.value = Math.min(0.7, 0.06 * k);
    s.connect(f); f.connect(g); g.connect(A.out); s.start();
  } catch (e) {}
}

/* ---------- the HUD: the speed at the wheel, the hint by the car ---------- */
const hud = document.createElement('div'); hud.className = 'car-hud'; hud.hidden = true; hud.innerHTML = '<span class="car-dsc">DSC</span><b>0</b><small>км/ч</small><span class="car-gear">1</span><i class="car-rpm"><u></u></i>';
const tip = document.createElement('div'); tip.className = 'car-tip'; tip.hidden = true; tip.setAttribute('role', 'status');
function speedFxRing(rx, ry) {
  const c = 0.55228475, dx = rx * c, dy = ry * c, n = v => (0.5 + v).toFixed(4);   // rounded only when written: a rounded number is a string
  return `M0 0H1V1H0Z M.5 ${n(-ry)} C${n(dx)} ${n(-ry)} ${n(rx)} ${n(-dy)} ${n(rx)} .5 C${n(rx)} ${n(dy)} ${n(dx)} ${n(ry)} .5 ${n(ry)} C${n(-dx)} ${n(ry)} ${n(-rx)} ${n(dy)} ${n(-rx)} .5 C${n(-rx)} ${n(-dy)} ${n(-dx)} ${n(-ry)} .5 ${n(-ry)}Z`;
}
if (!POST) {
  const speedFxDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  speedFxDefs.setAttribute('aria-hidden', 'true'); speedFxDefs.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none';
  speedFxDefs.innerHTML = `<defs><clipPath id="car-speed-ring-fallback" clipPathUnits="objectBoundingBox"><path clip-rule="evenodd" d="${speedFxRing(0.28, 0.36)}"/></clipPath></defs>`;
  speedFx = document.createElement('div'); speedFx.className = 'car-speed-fx'; speedFx.setAttribute('aria-hidden', 'true');
  document.body.append(speedFxDefs, speedFx);
}
document.body.append(hud, tip); speedFxSet(0);
const kmh = hud.querySelector('b'), gearEl = hud.querySelector('.car-gear'), dscEl = hud.querySelector('.car-dsc'), rpmEl = hud.querySelector('.car-rpm'), rpmFill = rpmEl.querySelector('u');

// a car driven on another's page: where its snapshots had it at the time t
function follow(c, t, dt) {
  const b = c.buf; let p = b[b.length - 1];
  c.viewRollSpeed = 0;
  for (let i = b.length - 2; i >= 0; i--) if (b[i].t <= t) {
    const a = b[i], n = b[i + 1], span = Math.max(1, n.t - a.t), k = Math.min(1, (t - a.t) / span), roll = angleDelta(n.roll - a.roll);
    c.viewRollSpeed = Math.abs(roll) * 1000 / span;
    p = { x: a.x + (n.x - a.x) * k, y: a.y + (n.y - a.y) * k, z: a.z + (n.z - a.z) * k, yaw: a.yaw + angleDelta(n.yaw - a.yaw) * k, pitch: a.pitch + (n.pitch - a.pitch) * k, roll: a.roll + roll * k, v: a.v + (n.v - a.v) * k, steer: a.steer + (n.steer - a.steer) * k, slip: a.slip + (n.slip - a.slip) * k,
      r: a.r + (n.r - a.r) * k, vl: (a.vl || 0) + ((n.vl || 0) - (a.vl || 0)) * k, brakeSlip: k < 0.5 ? a.brakeSlip : n.brakeSlip, rearSlip: k < 0.5 ? a.rearSlip : n.rearSlip };
    break;
  }
  if (b[0].t > t) p = b[0];
  Object.assign(c, p);
  // its speed on the map as seen here (carMeet shares a knock by it): how fast the drawn car moves, smoothed
  if (dt > 0 && c.ox != null) { const k = Math.min(1, dt * 12); c.wvx += ((c.x - c.ox) / dt - c.wvx) * k; c.wvz += ((c.z - c.oz) / dt - c.wvz) * k; }
  else c.wvx = c.wvz = 0;
  c.ox = c.x; c.oz = c.z;
}
// what the wheels in the water need of the page (car-splash.mjs); by the first frame, for the city is not yet there when carInit is called
let splashSet = false;
function splashHooks() {
  splashSet = true;
  splashInit({ pool: puddleUnder, film: streetFilm, paved: tyrePaved, ground: carGround, river: (x, z) => (wet(x, z) ? WB.surf : null), spray: wheelSpray, stir, track: wetTrack, blot: wetBlot, calm: reduceMotion, lean: LITE || TOUCH,
    sound: (c, k, own) => {
      const A = H.audio(), s = own ? { d: 0, pan: 0 } : H.spot(c.x, c.y, c.z); if (!A || s.d > 70) return;
      const seal = own ? cabinSeal(c, CAR.view && !CAR_SPEC[c.kind].saddle) : 0; puddleSound(A.ctx, A.out, (0.16 + 0.34 * k) * (1 - 0.4 * seal) * (1 - s.d / 70) ** 2, k, s.d, s.pan, seal);
    } });
}
// every frame of a fight (mp.js mpTick): the cars drawn where they are, their wheels, the engines, the hints
function carTick(dt) {
  const now = performance.now(), t = NET.view(now);
  wetTick(dt); if (!splashSet) splashHooks();
  tickFences(dt); tickPoles(dt, P.x, P.z);   // the knocked poles fall, lie and stand up again (src/world/poles.js)
  if (CAR.wantIn && now - CAR.wantIn > 2000) CAR.wantIn = 0;   // the server said no (the car taken, too far): forget the ask
  if (CAR.ride && !CAR.rode) rideStep(dt);   // the map open over the fight: the ride goes on
  CAR.rode = false;
  VEH.length = 0;
  const eye = camera.position, sharp = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));   // the pixels a metre takes a metre away (mp.js)
  if (CAR.horn && CAR.horn !== CAR.me) carHorn(false);   // he has left the wheel
  dozeCars(now);
  for (const c of cars.values()) {
    if (c.horn) hornStep(c, dt);
    const near = Math.abs(c.x - P.x) < 80 && Math.abs(c.z - P.z) < 80;
    if (c !== CAR.me) {
      if ((c.driver || c.coast) && !c.shove && c.buf.length) {
        if (c !== CAR.ride) follow(c, t, dt);   // the passenger's own has been taken along already (rideStep)
      } else c.ox = null;
      if (near && c.driver && !c.shove) carHedge(c, dt, false);
      // each wheel rolls its own path (the inner ones slower in a turn); a driven rear one spins on as hard as it slips
      const R = CAR_SPEC[c.kind].wheelR, t2 = CAR_SPEC[c.kind].track / 2;
      for (let i = 0; i < 4; i++) {
        const roll = c.v + (i % 2 ? t2 : -t2) * (c.r || 0);
        const rim = c.brakeSlip ? roll * (1 - c.brakeSlip[i]) : roll + (i < 2 ? 0 : Math.sign(c.v || 1) * (c.rearSlip ? c.rearSlip[i - 2] : c.slip) * 6);
        c.wheelSpin[i] = (c.wheelSpin[i] + rim * dt / R) % (Math.PI * 2);
      }
      if (c.shove && !c.driver) shoveStep(c, dt, now);
      else if (c.glide && !c.driver) glideStep(c, dt);
      else if (!near) c.wy = null;
      else if (!c.wy || c.x !== c.g.position.x || (c.driver && c.y !== c.g.position.y) || c.z !== c.g.position.z || c.yaw !== c.pyaw) {
        const sag = flatSag(c); c.wy = wheelSpots(c).map(([x, z], i) => carGround(x, z, c.y) - (sag ? sag[i] : 0));
      }
      if (c.wy && !c.shove && !c.glide) {
        const spec = CAR_SPEC[c.kind];
        if (c.driver) c.air = c.wy.every((y, i) => wheelStroke(c, spec, i, y) <= -spec.droop);
        else if (!c.settled) {   // a parked car settles on its springs; one in the water sinks onto the bed (carWater)
          const rest = settleParkedCar(c, dt);
          c.settled = carWater(c, dt, false) ? !c.air && Math.abs(c.vy) + Math.abs(c.pitchRate) + Math.abs(c.rollRate) < 0.003 : rest;
        }
      }
      c.pyaw = c.yaw;
      VEH.push(c);
      /* the engine of another's car, heard within 70 m: its gas guessed from how it gathers speed (a spinning tyre:
         full), its pitch shifted by how fast it comes or goes (Doppler) */
      if (c.driver && near) { const was = c.sub || 0; if (carSub(c) && !was) waterEntry(c); }   // another's car driven into the water
      const s = c.driver && !(c.sub > AQUA.stall) && !engineDead(c) && now - (c.fixAt || -1e9) > 700 ? c === CAR.ride ? { d: 0.5, pan: 0 } : H.spot(c.x, c.y + 0.6, c.z) : null;   // drowned, broken or in the bay of a car service, its engine is dead
      if (s && s.d < 70) {
        if (!c.eng) {
          c.eng = engineMake(false, c);
          const ago = (now - (c.startAt || -1e9)) / 1000;
          if (c.eng && ago < 1.5) c.eng.start = c.eng.ctx.currentTime + 0.75 - ago;   // he just got in: the door, then the starter
          c.pv = c.v; c.acc = 0;
        }
        const k = Math.min(1, dt * 3), acc = dt > 0 ? (c.v - c.pv) / dt : 0; c.pv = c.v; c.acc += (acc - c.acc) * k;
        const load = c.brakeSlip ? 0 : Math.abs(c.v) < 0.5 && !c.slip ? 0 : Math.max(0, Math.min(1, 0.2 + c.acc * Math.sign(c.v || 1) / 2.5 + (c.slip || 0)));
        if (c.eng) engineSet(c.eng, c, load, 0.93 * (1 - s.d / 70) ** 2, s.pan, s.d, doppler(c.eng, c === CAR.ride ? null : s.d, dt));
      } else if (c.eng) { engineStop(c.eng); c.eng = null; }
    }
    wheelFx(c, dt); splashFx(c, dt, c === CAR.me || c === CAR.ride, P.x, P.z);
    tickCarGlass(c, dt); if (near) { wearFx(c, dt, tyrePuff, now); rollFx(c, dt, tyrePuff); } else endRoll(c);
    place(c, dt);
    const contact = near && c.parts?.travelScale > 0;
    placeCarContact(c.contact, c, contact);
    if (contact) bellyFx(c, c.contact.userData.grid, tyrePaved); else endBelly(c);
    farCar(c, sharp / Math.max(1, Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z)), c === CAR.me || c === CAR.ride);
  }
  carLights(cars, CAR.me);
  const c = CAR.me, inside = c || CAR.ride;
  if (inside) {
    const sp = Math.hypot(inside.v, inside.vl || 0), k = reduceMotion ? 0 : Math.min(1, Math.max(0, (sp - 11) / 30) + Math.min(0.12, Math.abs(inside.vl || 0) * 0.008));
    speedFxSet(k);
  }
  if (c) {
    c.shut = c.sub > AQUA.stall || dry(c) || filling(now) || repairing(now);
    if (c.shut || engineDead(c)) { if (CAR.eng) { engineStop(CAR.eng, true); CAR.eng = null; } CAR.stalled = true; }   // the water in the engine: it dies; so it does with the tank dry or broken, and by the pump and in the bay it is shut off
    else if (!CAR.eng) {
      CAR.eng = engineMake(true, c);
      if (CAR.stalled && CAR.eng) CAR.eng.start = CAR.eng.ctx.currentTime + 0.2;   // out of the water: the starter turns it over again
      else if (CAR.eng && CAR.startAt) CAR.eng.start = CAR.startAt;
      CAR.startAt = 0; CAR.stalled = false;
    }
    const pedal = (keys.has(SET.keys.forward) || keys.has('ArrowUp') ? 1 : 0) - (keys.has(SET.keys.back) || keys.has('ArrowDown') ? 1 : 0) + touch.mz;
    const throttle = c.brakePedal || c.tumble ? 0 : c.load ?? THREE.MathUtils.clamp(c.gear < 0 ? -pedal : pedal, 0, 1);
    engineSet(CAR.eng, c, c.miss ? 0 : throttle, 1, 0);
    hud.hidden = false; const v = String(Math.round(Math.hypot(c.v, c.vl || 0) * 3.6)); if (kmh.textContent !== v) kmh.textContent = v;
    const S = CAR_SPEC[c.kind], gt = c.gear < 0 ? 'R' : String((c.gear || 0) + 1), rx = Math.max(0, Math.min(1, ((c.rpm || S.idle) - S.idle) / (S.red - S.idle)));
    if (gearEl.textContent !== gt) gearEl.textContent = gt; rpmFill.style.transform = 'scaleX(' + rx.toFixed(3) + ')'; rpmEl.classList.toggle('red', rx > 0.9);
    const lamp = CAR.dsc ? 'DSC' : 'ДРИФТ'; if (dscEl.textContent !== lamp) { dscEl.textContent = lamp; dscEl.classList.toggle('off', !CAR.dsc); }
    dscEl.classList.toggle('work', CAR.dsc && c.esc > 0.5 && now % 260 < 150);
    const held = !c.up && (c.tumble ? c.over > 1.5 && Math.hypot(c.v, c.vl || 0) < 3 : CAR.stuck >= STUCK && !(c.sub > 0));
    document.body.classList.toggle('carstuck', held);
    const petrol = gaugeTick(hud, c, now), wear = wearTick(hud, c, now), word = repairing(now) || !petrol ? wear || petrol : petrol;
    if (now > CAR.sayT) {
      const show = held || word || now - CAR.tipT < 6000;
      if (show) {
        const txt = !held && !word && TOUCH && !PAD.on ? '' : !held && word ? word : held ? (PAD.on || !TOUCH ? ctl('reload') : '↻') + (c.tumble ? ' — поставить на колёса' : ' — вытащить машину')
          : PAD.on ? padKey('weapon') + ' — выйти · ' + padKey('knife') + ' — вид · ' + padKey('jump') + ' — ручник · ' + padKey('crouch') + ' — сигнал · ' + padKey('smoke') + ' — DSC / дрифт · ' + padKey('grenade') + ' — пересесть'
          : keyName(SET.keys.use) + ' — выйти · ' + keyName(SET.keys.carView) + ' — вид · ' + keyName(SET.keys.jump) + ' — ручник · ' + keyName(SET.keys.grenade) + ' — сигнал · ' + keyName(SET.keys.dsc) + ' — DSC / дрифт' + SEAT_KEYS();
        if (tip.textContent !== txt) tip.textContent = txt;
      }
      hide(tip, !show || !tip.textContent);   // a touch screen has the buttons, no keys to tell
    }
    return;
  }
  const hint = (txt, show) => {
    if (now <= CAR.sayT) return;
    if (show && tip.textContent !== txt) tip.textContent = txt;
    hide(tip, !show);
  };
  if (CAR.ride && PAD.on) { hint(padKey('fire') + ' — огонь · держать ' + padKey('reload') + ' — выйти · ' + padKey('knife') + ' — вид · ' + padKey('jump') + ' — пересесть', now - CAR.tipT < 6000); return; }
  if (CAR.ride) { hint('ЛКМ — огонь · ' + keyName(SET.keys.use) + ' — выйти · ' + keyName(SET.keys.carView) + ' — вид · ' + keyName(SET.keys.carSeat) + ' — пересесть', !TOUCH && now - CAR.tipT < 6000); return; }
  // on foot: the hint by a car
  const at = H.alive() ? carAtDoor() : null, i = at && Math.abs(at.v) <= SLOW ? seatFor(at) : -1;
  document.body.classList.toggle('carnear', i >= 0);
  const what = i > 0 ? 'сесть пассажиром · свободно мест: ' + freeSeats(at).length : 'сесть за руль';
  hint(PAD.on ? 'Держать ' + padKey('reload') + ' — ' + what : TOUCH ? what[0].toUpperCase() + what.slice(1) : keyName(SET.keys.use) + ' — ' + what, i >= 0);   // a touch screen: the button with the steering wheel stands by it
}
const SEAT_KEYS = () => ' · ' + keyName(SET.keys.w1) + '–' + keyName(SET.keys['w' + (CAR_SPEC[CAR.me.kind].pass.length + 1)]) + ' — пересесть';   // as many as the car has seats

// the ground, the asphalt, the walls and the houses exactly as the driver's car meets them, for the road swarm of the
// tools (tools/road-swarm-page.mjs), which drives many cars over the city with this very physics
const overPole = (x, z, y) => carGround(x, z, y) + poleBump(x, z, y, 0.32);   // the wheels roll over the poles that lie there
const carEnv = () => ({ ground: polesDown() ? overPole : carGround, road: tyrePaved, wet: tyreWet, rail: railAt, bumps: true, collide: carCollide, blocked: inHouse, free: carFree });
const carNow = () => CAR.me;   // the driven car, for the tools
// 'gas' of the server: the petrol in a car (petrol.js)
function carWear(m) { const c = carNamed(m.id); if (c) wearMsg(c, m, c === CAR.me, performance.now()); }   // 'wear': what the bullets and the blasts broke, the repair (breakdown.js)
function carGas(m) { const c = carNamed(m.id); if (c) fuelMsg(c, m, c === CAR.me, performance.now()); }
export { carEnv, carGas, carWear, carNow, carInit, carHello, carKnock, carBump, carMsg, carRiders, carGone, carDent, carFence, carHorn, carHorned, carSnap, carCorrect, carDied, carClear, carSpawned, carOwned, carUse, carSeat, carView, carDsc, carRescue, carDrive, carCam, carState, carTick, driving, atWheel, armed, rideAim, rideSpeed, carSeatOf, carSelf, carShake, carOutside, carSeal };
