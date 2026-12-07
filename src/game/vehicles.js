import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HX, HY } from '../core/env.js';
import { scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { modelTextures } from '../render/shrink.js';
import { CARS } from '../../server/combat.mjs';
import { CAR_SPEC, ENTER_R, driveStep, exitSpots, isCarKind, pushOut, seatOf, toWorld, wheelSpots } from '../../server/vehicles.mjs';
import { COL, ROAD, inBuilding, inWater, onRoad, shorePush } from '../world/data.js';
import { terrainH, walkLift } from '../world/terrain.js';
import { upLow } from '../world/underpass.js';
import { rbLow } from '../world/bridge-railway.js';
import { wallTop } from '../buildings/roofs.js';
import { P, keys, touch } from './player.js';
import { SET, keyName } from './settings.js';
import { VEH } from './veh-col.js';

/* ---------- the cars of the players: driving the car of the garage (server/vehicles.mjs, game.mjs) ----------
   The car chosen in the garage (the kit's car, hello.car) waits beside its owner when he comes into the fight: the page
   finds it a place by the kerb of the nearest street in front of him (or on open ground) and asks the server to park
   it there ('park'). It does so again at a respawn more than 120 m from it — the car comes along to the new spot.
   E (SET.keys.use) by the car puts the player behind the wheel; the server confirms ('car' with him as the driver).
   At the wheel:
   - W / S (and the arrows, and the left thumb's joystick) — the gas, the brake and the reverse; A / D — the steering;
     Space — the handbrake; T (SET.keys.carView) — the view from behind the car or from the driver's seat;
   - the page drives the car itself (driveStep: the ground under each wheel, the kerbs, the walls, the flight off a
     ledge) and reports it in its state (c); the server checks its speed, seats the driver in it, judges the run-over
     (a body met at speed is hurt and thrown) and stops the bullets at its metal below the beltline — the glass above
     lets them through, so the driver can be shot through the windows;
   - no gun in the hands, no grenade, no sight; the camera is the player's own (the mouse turns the look around the
     car, the look follows the car's turns and drifts back behind it a second after the mouse rests);
   - E again gets out at the driver's door (or the first free side), once the car is slower than 6 m/s.
   The others see the car standing ('car') or moving (the snapshots' c, drawn 120 ms in the past like the bodies), with
   its wheels turning and steering and the driver's figure hidden inside; their engines are heard within 70 m.
   The car never leaves the garage: it is the owner's alone, it stays where it stood when he dies and goes with him
   when he leaves the fight. */
const H = { send: () => {}, me: () => 0, alive: () => false, arena: () => null, audio: () => null, spot: () => ({ d: 1e9, pan: 0 }), onEnter: () => {} };
function carInit(hooks) { Object.assign(H, hooks); }
const CAR = { kind: '', me: null, view: 0, wantIn: 0, lookT: 0, lastYaw: 0, lastPitch: 0, camD: 0, crashAt: 0, tipT: 0, eng: null, sayT: 0 };
try { CAR.view = localStorage.getItem('dpils.carView') === '1' ? 1 : 0; } catch (e) {}
const cars = new Map();   // the owner's id → { id, kind, x, y, z, yaw, pitch, roll, v, steer, spin, driver, buf, g, parts, eng }
const drivers = new Set();   // the ids of the players at a wheel: their figures are not drawn (they sit in the car)

/* ---------- the models (models/car_*.glb, tools/car.mjs): loaded once a car of that kind is on the field ---------- */
const FILES = Object.fromEntries(CARS.map(c => [c.key, c.file]));
const tpl = new Map();
let loaderP = null;
function loader() {
  return loaderP || (loaderP = import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) => {
    const L = modelTextures(new GLTFLoader()); L.setMeshoptDecoder(MeshoptDecoder); return L;   // smaller pictures on a touch screen (src/render/shrink.js)
  }));
}
function model(kind) {
  if (!tpl.has(kind)) tpl.set(kind, loader().then(L => new Promise(res => L.load(FILES[kind], g => {
    g.scene.traverse(o => { if (o.isMesh) { worldSpace(o.material); o.castShadow = true; o.receiveShadow = true; o.userData.shared = true; } });   // the clones share it: nothing is disposed with a car
    res(g.scene);
  }, undefined, () => res(null)))).catch(() => null));
  return tpl.get(kind);
}
function partsOf(m) {   // the nodes tools/car.mjs leaves apart: the four wheels at their hubs and the steering wheel
  let root = null; m.traverse(o => { if (!root && o.userData && o.userData.hubs) root = o; });
  const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => m.getObjectByName(n) || null);
  for (const w of wheels) if (w) w.rotation.order = 'YZX';   // rolled about the axle, then steered
  const steer = m.getObjectByName('steer'), ax = root && root.userData.steerAxis ? new THREE.Vector3(...root.userData.steerAxis).normalize() : null;
  return { wheels, steer: steer && ax ? steer : null, ax };
}
function carOf(id, kind) {
  let c = cars.get(id);
  if (c && c.kind !== kind) { removeCar(id); c = null; }
  if (!c) {
    c = { id, kind, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, v: 0, steer: 0, spin: 0, vy: 0, air: false, wy: null, driver: 0, buf: [], g: new THREE.Group(), parts: null, eng: null };
    c.g.visible = false; c.g.name = 'car-' + kind; scene.add(c.g); cars.set(id, c);
    model(kind).then(t => { if (!t || cars.get(id) !== c) return; const m = t.clone(true); c.g.add(m); c.parts = partsOf(m); });
  }
  return c;
}
function removeCar(id) {
  const c = cars.get(id); if (!c) return;
  if (CAR.me === c) leaveSeat();
  scene.remove(c.g); engineStop(c.eng); c.eng = null; cars.delete(id); rebuildDrivers();
}
function rebuildDrivers() { drivers.clear(); for (const c of cars.values()) if (c.driver) drivers.add(c.driver); }

// the body on the ground: the nose (+x of the model) along the yaw, tilted by the pitch and the roll the wheels found
const MB = new THREE.Matrix4(), VX = new THREE.Vector3(), VY = new THREE.Vector3(), VZ = new THREE.Vector3();
function place(c) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), cp = Math.cos(c.pitch), cr = Math.cos(c.roll);
  VX.set(fx * cp, Math.sin(c.pitch), fz * cp);
  VZ.set(Math.cos(c.yaw) * cr, Math.sin(c.roll), -Math.sin(c.yaw) * cr);
  VY.crossVectors(VZ, VX).normalize(); VZ.crossVectors(VX, VY).normalize();
  c.g.quaternion.setFromRotationMatrix(MB.makeBasis(VX, VY, VZ)); c.g.position.set(c.x, c.y, c.z); c.g.visible = true;
  const p = c.parts; if (!p) return;
  for (let i = 0; i < 4; i++) { const w = p.wheels[i]; if (!w) continue; w.rotation.y = i < 2 ? c.steer : 0; w.rotation.z = -c.spin; }
  if (p.steer) p.steer.quaternion.setFromAxisAngle(p.ax, -c.steer * 6);   // the steering wheel: six turns of it to the wheels' one
}

/* ---------- the messages of the server ---------- */
function carHello(m) {
  carClear();
  CAR.kind = isCarKind(m.car) ? m.car : '';
  if (CAR.kind) model(CAR.kind);   // fetched while the player is still at the spawn
  for (const a of m.cars || []) carMsg(a);
}
// a car placed, taken or let go: [id, kind, x, y, z, yaw, pitch, roll, driver]
function carMsg(a) {
  if (!Array.isArray(a) || !isCarKind(a[1])) return;
  const [id, kind, x, y, z, yaw, pitch, roll, d] = a, c = carOf(id, kind), me = H.me();
  c.driver = d || 0; rebuildDrivers();
  if (CAR.me === c) { if (c.driver === me) return; leaveSeat(); }   // the server let go of me (a death, a respawn): out of the seat
  Object.assign(c, { x, y, z, yaw, pitch, roll, v: 0, steer: 0 }); c.buf.length = 0;
  if (c.driver && c.driver === me && CAR.wantIn) takeSeat(c);   // the server put me behind the wheel
}
function carGone(id) { removeCar(id); }
// the cars on the move in a snapshot: [id, x, y, z, yaw, pitch, roll, v, steer]
function carSnap(list) {
  const t = performance.now();
  for (const a of list || []) { const c = cars.get(a[0]); if (!c || c === CAR.me) continue; c.buf.push({ t, x: a[1], y: a[2], z: a[3], yaw: a[4], pitch: a[5], roll: a[6], v: a[7], steer: a[8] }); if (c.buf.length > 12) c.buf.shift(); }
}
// the server put the driver back (too fast, the edge of the arena, the dome): the car goes back whole
function carCorrect(m) {
  const c = CAR.me; if (!c) return false;
  if (Array.isArray(m.c)) { const [, , x, y, z, yaw, pitch, roll] = m.c; Object.assign(c, { x, y, z, yaw, pitch, roll }); }
  else { const [sx, , sz] = seatOf(c); c.x += m.x - sx; c.z += m.z - sz; }
  c.v = 0; c.vy = 0; c.air = false; c.wy = null; seat(c);
  return true;
}
function carDied() { if (CAR.me) leaveSeat(); }
function carClear() {
  for (const id of [...cars.keys()]) removeCar(id);
  CAR.kind = ''; CAR.me = null; CAR.wantIn = 0; VEH.length = 0; drivers.clear();
  engineStop(CAR.eng); CAR.eng = null;
  hud.hidden = true; tip.hidden = true; document.body.classList.remove('driving', 'carnear');
}
// the player came up (the first spawn or a respawn): the car waits beside him, unless it already stands near
function carSpawned() {
  if (CAR.me) leaveSeat();
  if (!CAR.kind) return;
  const own = cars.get(H.me());
  if (own && (own.driver || Math.hypot(own.x - P.x, own.z - P.z) < 120)) return;
  const s = parkSpot(CAR.kind);
  if (s) H.send({ t: 'park', x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(3) });
}

/* ---------- where the car can stand ---------- */
// the body clear of the houses, the deep water, the walls and the other cars, the wheels on ground level enough; sets c.y
function fits(c) {
  const S = CAR_SPEC[c.kind];
  for (const lx of [S.x0 + 0.1, (S.x0 + S.x1) / 2, S.x1 - 0.1]) for (const lz of [-S.hw, 0, S.hw]) {
    const [x, z] = toWorld(c, lx, lz); if (inBuilding(x, z) || (inWater(x, z) && !onRoad(x, z, 1))) return false;
  }
  let wall = false;
  for (const lx of [S.x1 - S.hw, (S.x0 + S.x1) / 2, S.x0 + S.hw]) {
    const [x, z] = toWorld(c, lx, 0);
    COL.near(x, z, S.hw + 0.8, (id, d) => { if (!wall && d < S.hw + 0.25 + COL.s[id * 6 + 4] && c.y + S.clear < wallTop(id)) wall = true; });
  }
  if (wall) return false;
  const hs = wheelSpots(c).map(([x, z]) => walkLift(x, z, c.y));
  if (Math.max(...hs) - Math.min(...hs) > 0.45) return false;
  for (const o of cars.values()) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 5.5) return false;
  if (Math.hypot(P.x - c.x, P.z - c.z) < 2.6) return false;   // not on the player himself
  c.y = (hs[0] + hs[1] + hs[2] + hs[3]) / 4; return true;
}
// by the kerb of the street nearest a point: the right-hand side, along the street (the nearest segment of ROAD)
function kerbside(t) {
  let best = null; ROAD.near(t.x, t.z, 14, (id, d, px, pz) => { if (!best || d < best.d) best = { id, d, px, pz }; });
  if (!best) return false;
  const s = ROAD.s, k = best.id * 6, dx = s[k + 2] - s[k], dz = s[k + 3] - s[k + 1], l = Math.hypot(dx, dz), hw = s[k + 4];
  if (l < 1e-3 || hw < 2.2) return false;
  let nx = -dz / l, nz = dx / l; if ((t.x - best.px) * nx + (t.z - best.pz) * nz < 0) { nx = -nx; nz = -nz; }   // the side of the street the point is on
  const off = hw - CAR_SPEC[t.kind].hw - 0.45;
  t.x = best.px + nx * off; t.z = best.pz + nz * off; t.yaw = Math.atan2(-nz, nx);   // the street's side on the car's right
  return true;
}
function parkSpot(kind) {
  const A = H.arena(), feet = P.y - P.eye, t = { kind, x: 0, y: feet, z: 0, yaw: 0 };
  for (const road of [true, false]) for (let r = 5; r <= 26; r += 3) for (let k = 0; k < 16; k++) {
    const a = P.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;   // in front of the player first, then round to the sides
    const x = P.x - Math.sin(a) * r, z = P.z - Math.cos(a) * r;
    if (road && !onRoad(x, z, 0.5)) continue;
    const yaws = [];
    t.x = x; t.z = z; if (road && kerbside(t)) yaws.push(t.yaw, t.yaw + Math.PI);
    if (!road) yaws.push(a + Math.PI / 2, a - Math.PI / 2, a);
    for (const yaw of yaws) {
      if (A && Math.hypot(t.x - A.cx, t.z - A.cz) > A.r - 6) continue;
      t.yaw = yaw; t.y = walkLift(t.x, t.z, feet);
      if (Math.abs(t.y - feet) > 3) continue;
      if (fits(t)) return t;
    }
  }
  return null;
}
// a spot to step out onto: no house, no deep water, no wall, no car, the ground near the car's own
function freeAt(x, z, c) {
  if (inBuilding(x, z) || (inWater(x, z) && !onRoad(x, z, 1))) return false;
  if (Math.abs(walkLift(x, z, c.y) - c.y) > 1.2) return false;
  let wall = false; COL.near(x, z, 1, (id, d) => { if (d < 0.5 + COL.s[id * 6 + 4] && c.y + 0.3 < wallTop(id)) wall = true; }); if (wall) return false;
  for (const o of cars.values()) if (pushOut(o, x, z, 0.4)) return false;
  return true;
}

/* ---------- at the wheel ---------- */
function takeSeat(c) {
  CAR.me = c; CAR.wantIn = 0; c.v = 0; c.vy = 0; c.air = false; c.wy = null; c.steer = 0; c.gv = 0; c.buf.length = 0;
  P.yaw = c.yaw; P.pitch = CAR.view ? 0 : -0.15; CAR.lastYaw = P.yaw; CAR.lastPitch = P.pitch; CAR.lookT = 0; CAR.camD = 0; CAR.tipT = performance.now();
  seat(c); document.body.classList.add('driving'); document.body.classList.remove('carnear'); H.onEnter();
}
function leaveSeat() {
  const c = CAR.me; CAR.me = null; document.body.classList.remove('driving');
  if (c) { c.v = 0; c.steer = 0; }
  engineStop(CAR.eng); CAR.eng = null; hud.hidden = true;
  P.eye = 1.7;
}
function seat(c) {   // the player is where the driver's eyes are: the server takes the same from the car (seatOf)
  const [x, y, z] = seatOf(c); P.x = x; P.y = y; P.z = z;
  P.eye = 1.1; P.up = 0; P.vy = 0; P.vx = P.vz = 0; P.kx = P.kz = 0; P.fallTop = 0; P.landH = 0; P.land = 0; P.crouch = false; P.lad = null; P.mantle = null;
}
function say(text) { tip.textContent = text; tip.hidden = false; CAR.sayT = performance.now() + 1600; }
// E: in at the door of the own car, or out of it
function carUse() {
  if (!H.alive()) return;
  const c = CAR.me;
  if (c) {
    if (Math.abs(c.v) > 6) { say('Сначала сбросьте скорость'); return; }
    const spot = exitSpots(c).find(([x, z]) => freeAt(x, z, c));
    if (!spot) { say('Выйти негде: двери упираются'); return; }
    const [x, z] = spot, g = walkLift(x, z, c.y);
    leaveSeat(); c.driver = 0; rebuildDrivers();
    P.x = x; P.z = z; P.eye = 1.7; P.y = g + 1.7; P.pitch = Math.max(-0.4, Math.min(0.4, P.pitch));
    H.send({ t: 'exit', x: +x.toFixed(2), y: +P.y.toFixed(2), z: +z.toFixed(2) });
    return;
  }
  const own = cars.get(H.me()); if (!own || own.driver) return;
  const d = Math.hypot(own.x - P.x, own.z - P.z);
  if (d > ENTER_R) { say('Ваша машина в ' + Math.round(d) + ' м'); return; }
  CAR.wantIn = performance.now(); H.send({ t: 'enter' });
}
function carView() {
  if (!CAR.me) return;
  CAR.view = CAR.view ? 0 : 1; try { localStorage.setItem('dpils.carView', String(CAR.view)); } catch (e) {}
  P.pitch = CAR.view ? 0 : -0.15; CAR.lastPitch = P.pitch; CAR.camD = 0;
}

// the city for the car: the walk's own ground, the walls of the houses and the fences, the banks, the other cars, the arena
function carCollide(c) {
  const S = CAR_SPEC[c.kind], r = S.hw, x0 = c.x, z0 = c.z, feet = c.y, low = upLow(c.x, c.z, feet), rlow = rbLow(c.x, c.z, feet);
  const L = [S.x1 - r, (S.x0 + S.x1) / 2, S.x0 + r];   // three circles along the body
  for (let it = 0; it < 2; it++) for (const lx of L) {
    const [cx, cz] = toWorld(c, lx, 0); let px = 0, pz = 0;
    COL.near(cx, cz, r + 0.6, (id, d, qx, qz) => {
      const tg = COL.s[id * 6 + 5]; if (tg === 1 && low || tg === 2 && !low || tg === 3 && !rlow) return;   // under the deck of Vienības only its walls, on it only its own
      if (feet + S.clear >= wallTop(id)) return;   // a wall lower than the bottom of the car
      const R = r + COL.s[id * 6 + 4]; if (d >= R || d < 1e-5) return;
      const k = (R - d) / d; px += (cx - qx) * k; pz += (cz - qz) * k;
    });
    const pl = Math.hypot(px, pz); if (pl > r) { px *= r / pl; pz *= r / pl; }   // a wall counted twice (it lies in two cells of the grid) pushes once
    const [sx, sz] = shorePush(cx + px, cz + pz, r);
    c.x += sx - cx; c.z += sz - cz;
  }
  for (const o of VEH) {   // the other cars: the circles of the two bodies apart
    if (Math.abs(o.x - c.x) > 10 || Math.abs(o.z - c.z) > 10) continue;
    const So = CAR_SPEC[o.kind];
    for (const lx of L) for (const ox of [So.x1 - So.hw, (So.x0 + So.x1) / 2, So.x0 + So.hw]) {
      const [cx, cz] = toWorld(c, lx, 0), [qx, qz] = toWorld(o, ox, 0), d = Math.hypot(cx - qx, cz - qz), R = r + So.hw;
      if (d < R && d > 1e-5) { const k = (R - d) / d; c.x += (cx - qx) * k; c.z += (cz - qz) * k; }
    }
  }
  const A = H.arena();
  if (A) { const dx = c.x - A.cx, dz = c.z - A.cz, d = Math.hypot(dx, dz), R = A.r - 3; if (d > R) { c.x = A.cx + dx / d * R; c.z = A.cz + dz / d * R; } }
  c.x = Math.max(-HX, Math.min(HX, c.x)); c.z = Math.max(-HY, Math.min(HY, c.z));
  const dx = c.x - x0, dz = c.z - z0; return dx || dz ? [dx, dz] : null;
}
function inHouse(c) {
  const S = CAR_SPEC[c.kind];
  for (const [lx, lz] of [[S.x1 - 0.15, -S.hw * 0.85], [S.x1 - 0.15, S.hw * 0.85], [S.x0 + 0.15, -S.hw * 0.85], [S.x0 + 0.15, S.hw * 0.85], [S.x1 - 0.1, 0], [S.x0 + 0.1, 0]]) {
    const [x, z] = toWorld(c, lx, lz); if (inBuilding(x, z)) return true;
  }
  return false;
}
const ENV = { ground: (x, z, prev) => walkLift(x, z, prev), road: (x, z) => onRoad(x, z, 1.5), collide: carCollide, blocked: inHouse };
const clamp1 = v => Math.max(-1, Math.min(1, v));
// the frame of the driver (instead of the walk, src/game/loop.js)
function carDrive(dt) {
  const c = CAR.me; if (!c) return;
  const now = performance.now();
  if (Math.abs(P.yaw - CAR.lastYaw) > 1e-5 || Math.abs(P.pitch - CAR.lastPitch) > 1e-5) CAR.lookT = now;   // the mouse (or the finger) turned the look
  const f = (keys.has(SET.keys.forward) || keys.has('ArrowUp') ? 1 : 0) - (keys.has(SET.keys.back) || keys.has('ArrowDown') ? 1 : 0) + touch.mz;
  const s = (keys.has(SET.keys.left) || keys.has('ArrowLeft') ? 1 : 0) - (keys.has(SET.keys.right) || keys.has('ArrowRight') ? 1 : 0) - touch.mx;
  const yaw0 = c.yaw, knock = driveStep(c, { thr: clamp1(f), str: clamp1(s), hand: keys.has(SET.keys.jump) }, dt, ENV);
  P.yaw += c.yaw - yaw0;   // the look turns with the car
  if (!CAR.view && now - CAR.lookT > 1100 && Math.abs(c.v) > 2) {   // the mouse at rest: the camera drifts back behind the car
    const off = Math.atan2(Math.sin(P.yaw - c.yaw), Math.cos(P.yaw - c.yaw)); P.yaw -= off * Math.min(1, dt * 1.6);
    P.pitch += (-0.15 - P.pitch) * Math.min(1, dt * 1.2);
  }
  P.pitch = CAR.view ? Math.max(-1.1, Math.min(0.9, P.pitch)) : Math.max(-0.8, Math.min(0.3, P.pitch));
  CAR.lastYaw = P.yaw; CAR.lastPitch = P.pitch;
  if (knock > 3) crash(knock);
  seat(c);
}
/* the camera at the wheel (src/game/loop.js): behind and above the car, pulled in before a house, or the driver's eyes.
   It is the player's own view of his drive, turned by his mouse; it is not moved for an effect */
function carCam(cam, dt) {
  const c = CAR.me; if (!c) return false;
  const S = CAR_SPEC[c.kind];
  if (CAR.view) {
    const [x, y, z] = seatOf(c); cam.position.set(x, y, z);
    cam.rotation.set(P.pitch + c.pitch * Math.cos(P.yaw - c.yaw), P.yaw, -c.roll * Math.cos(P.yaw - c.yaw)); return true;
  }
  const pitch = P.pitch, tx = c.x, ty = c.y + S.h + 0.45, tz = c.z;
  const dist = S.cam + Math.min(2.5, Math.abs(c.v) * 0.06), dx = Math.sin(P.yaw) * Math.cos(pitch), dy = -Math.sin(pitch), dz = Math.cos(P.yaw) * Math.cos(pitch);
  let d = dist;
  for (let s = 1; s <= dist; s += 0.5) { const x = tx + dx * s, z = tz + dz * s; if (inBuilding(x, z) || ty + dy * s < terrainH(x, z) + 0.25) { d = Math.max(1.2, s - 0.6); break; } }
  CAR.camD = !CAR.camD || d < CAR.camD ? d : CAR.camD + (d - CAR.camD) * Math.min(1, dt * 2.5);   // in at once before a wall, out again smoothly
  const x = tx + dx * CAR.camD, z = tz + dz * CAR.camD; let y = ty + dy * CAR.camD; y = Math.max(y, terrainH(x, z) + 0.35);
  cam.position.set(x, y, z); cam.rotation.set(pitch, P.yaw, 0);
  return true;
}
// what the state message carries for the driver: the car's pose and motion
const r2 = v => +v.toFixed(2), r3 = v => +v.toFixed(3);
function carState() { const c = CAR.me; return c ? [r2(c.x), r2(c.y), r2(c.z), r3(c.yaw), r3(c.pitch), r3(c.roll), r2(c.v), r3(c.steer)] : undefined; }
const driving = () => !!CAR.me;
const carHidden = id => drivers.has(id);

/* ---------- the sound: the engine of the own car, the engines of the others within 70 m, the crash ---------- */
function engineMake() {
  const A = H.audio(); if (!A) return null;
  try {
    const ctx = A.ctx, o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.Q.value = 3; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); if (p) { g.connect(p); p.connect(A.out); } else g.connect(A.out);
    o1.start(); o2.start();
    return { ctx, o1, o2, f, g, p };
  } catch (e) { return null; }
}
// four gears over the car's top speed: the revs climb in each, drop at the change; the load opens the filter
function engineSet(e, c, load, vol, pan) {
  if (!e) return;
  const S = CAR_SPEC[c.kind], sp = Math.abs(c.v), gw = S.maxV / 4.2, gear = Math.min(4, Math.floor(sp / gw)), frac = Math.min(1, (sp - gear * gw) / gw);
  const rpm = gear === 0 ? 0.16 + frac * 0.6 : 0.42 + frac * 0.48, fq = 26 + rpm * 105, t = e.ctx.currentTime;
  e.o1.frequency.setTargetAtTime(fq, t, 0.04); e.o2.frequency.setTargetAtTime(fq * 0.5, t, 0.04);
  e.f.frequency.setTargetAtTime(220 + rpm * 800 + load * 600, t, 0.05);
  e.g.gain.setTargetAtTime(vol * (0.55 + 0.3 * load + 0.25 * rpm), t, 0.08);
  if (e.p) e.p.pan.setTargetAtTime(pan, t, 0.05);
}
function engineStop(e) {
  if (!e) return;
  try { e.g.gain.setTargetAtTime(0, e.ctx.currentTime, 0.12); } catch (err) {}
  setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.g.disconnect(); } catch (err) {} }, 700);
}
let noise = null;
function crash(k) {
  const now = performance.now(); if (now - CAR.crashAt < 300) return; CAR.crashAt = now;
  const A = H.audio(); if (!A) return;
  try {
    const ctx = A.ctx;
    if (!noise) { const n = ctx.sampleRate * 0.35 | 0; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.16)); }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = 500 + Math.min(1500, k * 60); g.gain.value = Math.min(0.7, 0.06 * k);
    s.connect(f); f.connect(g); g.connect(A.out); s.start();
  } catch (e) {}
}

/* ---------- the HUD: the speed at the wheel, the hint by the car ---------- */
const hud = document.createElement('div'); hud.className = 'car-hud'; hud.hidden = true; hud.innerHTML = '<b>0</b><small>км/ч</small>';
const tip = document.createElement('div'); tip.className = 'car-tip'; tip.hidden = true; tip.setAttribute('role', 'status');
document.body.append(hud, tip);
const kmh = hud.querySelector('b');

// every frame of a fight (mp.js mpTick): the cars drawn where they are, their wheels, the engines, the hints
function carTick(dt) {
  const now = performance.now(), t = now - 120;
  if (CAR.wantIn && now - CAR.wantIn > 2000) CAR.wantIn = 0;   // the server said no (the car taken, too far): forget the ask
  VEH.length = 0;
  for (const c of cars.values()) {
    if (c !== CAR.me) {
      if (c.driver && c.buf.length) {
        const b = c.buf; let p = b[b.length - 1];
        for (let i = b.length - 2; i >= 0; i--) if (b[i].t <= t) {
          const a = b[i], n = b[i + 1], k = Math.min(1, (t - a.t) / Math.max(1, n.t - a.t)), wy = Math.atan2(Math.sin(n.yaw - a.yaw), Math.cos(n.yaw - a.yaw));
          p = { x: a.x + (n.x - a.x) * k, y: a.y + (n.y - a.y) * k, z: a.z + (n.z - a.z) * k, yaw: a.yaw + wy * k, pitch: a.pitch + (n.pitch - a.pitch) * k, roll: a.roll + (n.roll - a.roll) * k, v: a.v + (n.v - a.v) * k, steer: a.steer + (n.steer - a.steer) * k };
          break;
        }
        if (b[0].t > t) p = b[0];
        Object.assign(c, p);
      }
      c.spin = (c.spin + c.v * dt / CAR_SPEC[c.kind].wheelR) % (Math.PI * 2);
      VEH.push(c);
      // the engine of another's car on the move, heard within 70 m
      const s = c.driver ? H.spot(c.x, c.y + 0.6, c.z) : null;
      if (s && s.d < 70) { if (!c.eng) c.eng = engineMake(); engineSet(c.eng, c, Math.min(1, Math.abs(c.v) / 10), 0.07 * (1 - s.d / 70) ** 2, s.pan); }
      else if (c.eng) { engineStop(c.eng); c.eng = null; }
    }
    place(c);
  }
  const c = CAR.me;
  if (c) {
    if (!CAR.eng) CAR.eng = engineMake();
    const thr = Math.abs((keys.has(SET.keys.forward) || keys.has('ArrowUp') ? 1 : 0) - (keys.has(SET.keys.back) || keys.has('ArrowDown') ? 1 : 0) + touch.mz);
    engineSet(CAR.eng, c, Math.min(1, thr), 0.075, 0);
    hud.hidden = false; const v = String(Math.round(Math.abs(c.v) * 3.6)); if (kmh.textContent !== v) kmh.textContent = v;
    if (now > CAR.sayT) {
      const show = now - CAR.tipT < 6000;
      if (show) { const txt = keyName(SET.keys.use) + ' — выйти · ' + keyName(SET.keys.carView) + ' — вид · ' + keyName(SET.keys.jump) + ' — ручник'; if (tip.textContent !== txt) tip.textContent = txt; }
      tip.hidden = !show;
    }
    return;
  }
  // on foot: the hint by the own car
  const own = cars.get(H.me()), near = !!own && !own.driver && H.alive() && Math.hypot(own.x - P.x, own.z - P.z) <= ENTER_R;
  document.body.classList.toggle('carnear', near);
  if (now > CAR.sayT) {
    if (near) { const txt = keyName(SET.keys.use) + ' — сесть в машину'; if (tip.textContent !== txt) tip.textContent = txt; }
    tip.hidden = !near;
  }
}

export { carInit, carHello, carMsg, carGone, carSnap, carCorrect, carDied, carClear, carSpawned, carUse, carView, carDrive, carCam, carState, carTick, driving, carHidden };
