import * as THREE from 'three';
import { at, frameAt, moveBy, reach, turnBy, turnOf } from './ik.js';

/* ---------- a figure in a car ----------
   The driver and the passengers are the same rigged figures that walk the street (avatar.js), laid into a seat after
   the standing clip has posed the bones. Everything is counted in the frame of the figure's inner group, which in a car
   stands along the car (src/game/car-crew.js): +z the nose of the car, +y its roof, the right of the car −x, and the
   eyes of the seat (seatOf, server/vehicles.mjs) over the origin, EYE metres up.
   - The figure is hung by its head: the eyes come where the server has them (the hitboxes follow), the back leans on the
     seat, the hips are HIP under the eyes. A character too tall for that is drawn a little smaller (fit): nobody's head
     goes through the roof.
   - The legs reach the floor (two-bone IK): stretched to the pedals in front, drawn up behind the front seats.
   - The driver's hands lie on the rim and turn with it; his head looks where he looks.
   - A passenger rests with the gun lowered to his knees; from a shot of his (and AIM_MS after it) he shoulders it and
     turns after the aim: the chest first, and past TWIST the hips on the seat too, so he can fire out of any window.
   - Astride a quad bike (saddle) the driver leans to the handlebar, the soles lie on the running boards and the knees
     hold the tank; the passenger's gun points past the driver at rest, and one who turns after his aim draws the far
     leg over the saddle, as sitting on it sideways. */
const EYE = 1.1, HIP = 0.66, FLOOR = [0.73, 0.68];   // the eyes over the origin of the figure; the hips and the ankles (in front, behind) under the eyes, metres
const FIT = [0.8, 1];
const TWIST = 1.2;   // the chest turns this far on hips that sit still (rad)
const REST = { lean: 0.26, pitch: -0.98, yaw: 0.3, drop: 0.1 };   // at rest: the back on the seat; the gun over the knees, its muzzle in the footwell
const AIM_LEAN = 0.08, WHEEL_LEAN = 0.14, CHEEK = { rise: 0.05, side: 0.05, fore: 0.16 };   // CHEEK: a gun aimed out of the window is drawn up to the face and to the nose of the car: the window lies ahead of the seat, behind it is a pillar
const RIDE = { lean: -0.2, back: 0.02, yaw: 1.05, pitch: -0.7, ankle: 0.09, side: 0.1, far: 0.36 };   // astride: the lean of the driver and of the passenger, the passenger's gun at rest, the ankles over the soles; where the feet go from the hips when they have turned
const GRIP = 1.35, FOLLOW = 0.9;   // the hands on the rim, from its top; how far they go round with it before they slide
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), KNEE = new THREE.Vector3(), ELBOW = { R: new THREE.Vector3(-0.55, -1, -0.1).normalize(), L: new THREE.Vector3(0.55, -1, -0.1).normalize() };
const Q = new THREE.Quaternion(), QT = new THREE.Quaternion(), QF = [new THREE.Quaternion(), new THREE.Quaternion()], V = new THREE.Vector3(), HP = new THREE.Vector3(), FT = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3();
const RAD = new THREE.Vector3(), RIM = new THREE.Vector3(), TAN = new THREE.Vector3();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/* the figure's part (makeAvatar): inner, bones (bones.js), hips, head, bend — the spine bones, legs — two limbs
   [thigh, shin, foot] or null, arms — { R, L } or null, headStand — the head bone over the soles, standing.
   sit(dt, s): s = { wheel: { at, ax, r, turn, bars } | null (the rim in the frame, metres; turn — clockwise, rad; bars —
   a handlebar, r to the palms), saddle — astride: [x, y, z] the left sole in the frame, or null, front — a
   seat of the front row, room — from the eyes to the left and the right door, yaw, pitch — the look in the frame of the car (+ to the left, + up), aim — the gun is up,
   fired — a shot this very frame }; it returns { yaw, pitch, rise, side, fore } of the gun for the arms (hold of avatar.js) */
function makeSeated({ inner, bones, hips, head, bend, legs, arms, headStand }) {
  let fit = 0, up = 0, look = 0, nod = 0, fresh = true;
  const under = clamp(1.7 - headStand, 0.08, 0.2);   // the head bone under the eyes, as it is standing
  const gun = { yaw: 0, pitch: 0, rise: 0, side: 0, fore: 0 }, joints = arms ? [arms.R[0], arms.L[0]].map(o => [o, o.position.clone()]) : [];   // the shoulders, drawn after the hands to the rim (steer) and put back
  function sit(dt, s) {
    if (!hips || !head) return gun;
    up = s.wheel ? 0 : s.fired ? 1 : up + ((s.aim ? 1 : 0) - up) * ease(9, dt);
    const k = fresh ? 1 : ease(10, dt), yaw = s.yaw; fresh = false;
    look += (clamp(yaw, -1.25, 1.25) - look) * k; nod += (clamp(s.pitch, -0.8, 0.6) - nod) * k;
    for (const [o, p] of joints) o.position.copy(p);
    bones.pose(); frameAt(inner);
    if (!fit) { fit = clamp(HIP / (at(head, V).distanceTo(at(hips, HP)) * Math.cos(REST.lean) + under), ...FIT); inner.scale.setScalar(fit); bones.pose(); frameAt(inner); }
    // the hips and the spine: back on the seat; over the gun when it is up, turned after the aim
    const turn = up * Math.sign(yaw) * Math.max(0, Math.abs(yaw) - TWIST), chest = up * yaw + (1 - up) * (s.wheel ? 0 : look * 0.15), lean = s.saddle ? (s.wheel ? RIDE.lean : RIDE.back) : s.wheel ? WHEEL_LEAN : REST.lean + (AIM_LEAN - REST.lean) * up, n = bend.length || 1;
    // the clip stands with the left shoulder forward, as one shoulders a rifle: at the wheel and at rest the chest is square
    const square = arms ? (1 - up) * Math.atan2(at(arms.L[0], V).z - at(arms.R[0], HP).z, V.x - HP.x) : 0;
    turnBy(hips, Q.setFromAxisAngle(AY, turn).multiply(QT.setFromAxisAngle(AX, -lean)));
    Q.setFromAxisAngle(AY, (chest + square - turn) / n);
    for (const b of bend) { V.copy(AX).applyAxisAngle(AY, turn); turnBy(b, QT.setFromAxisAngle(V, (lean * 0.45 - 0.35 * up * s.pitch) / n).premultiply(Q)); }
    // the head: level again over the leaning back, then the look
    const h = up * yaw + (1 - up) * look; V.copy(AX).applyAxisAngle(AY, h);
    turnBy(head, QT.setFromAxisAngle(V, lean * 0.55 + 0.35 * up * s.pitch - nod).multiply(Q.setFromAxisAngle(AY, h - chest - square)));
    moveBy(hips, V.set(0, EYE / fit - under, -0.06).sub(at(head, HP)));
    // the legs: the knees up, the soles on the floor
    if (legs && s.saddle) {
      at(hips, HP); const [fx, fy, fz] = s.saddle, q = Math.min(1, Math.abs(turn));
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1, foot = legs[i][2]; turnOf(foot, QF[i]);
        FT.set(side * (fx + (RIDE.side - fx) * q) / fit, 0, (fz / fit - HP.z) * (1 - q) + RIDE.far / fit * q).applyAxisAngle(AY, turn);
        FT.x += HP.x; FT.z += HP.z; FT.y = (fy + RIDE.ankle) / fit;
        KNEE.set(side * (0.75 - 0.6 * q), 0.6, 0.7).applyAxisAngle(AY, turn).normalize();
        reach(legs[i], FT, KNEE);
        QF[i].premultiply(Q.setFromAxisAngle(AY, turn)); turnBy(foot, QT.copy(QF[i]).multiply(turnOf(foot, Q).invert()));
      }
    } else if (legs) {
      at(hips, HP); const fy = (EYE - FLOOR[s.front ? 0 : 1]) / fit, far = (s.front ? s.wheel ? 0.62 : 0.56 : 0.36) * (1 - 0.45 * Math.min(1, Math.abs(turn))) / fit;
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1, foot = legs[i][2]; turnOf(foot, QF[i]);   // [the left leg, the right one]: the left is +x
        FT.set(side * (s.front ? 0.1 : 0.13), 0, far).applyAxisAngle(AY, turn); FT.x = clamp(FT.x + HP.x, -s.room[1] / fit, s.room[0] / fit); FT.z += HP.z; FT.y = fy;
        KNEE.set(side * 0.22, 1, 0.25).applyAxisAngle(AY, turn).normalize();
        reach(legs[i], FT, KNEE);
        // the foot as the clip had it, turned with the hips, the toes up on the pedals
        QF[i].premultiply(Q.setFromAxisAngle(AX, s.front ? -0.35 : -0.05)); QF[i].premultiply(Q.setFromAxisAngle(AY, turn));
        turnBy(foot, QT.copy(QF[i]).multiply(turnOf(foot, Q).invert()));
      }
    }
    const rest = s.saddle ? RIDE : REST;
    gun.yaw = up * yaw + (1 - up) * rest.yaw; gun.pitch = up * s.pitch + (1 - up) * rest.pitch; gun.rise = up * CHEEK.rise - (1 - up) * REST.drop; gun.side = up * CHEEK.side; gun.fore = up * CHEEK.fore * Math.abs(Math.sin(yaw));
    return gun;
  }
  // the driver's hands on the rim, each on its side of it, going round with it a part of the way
  function steer({ at: C, ax, r, turn, bars }) {
    if (!arms) return;
    bones.pose(); frameAt(inner);
    N.set(...ax).normalize(); U.copy(AY).addScaledVector(N, -N.y).normalize(); R.crossVectors(N, U);   // forward along the column; the top of the rim; its right
    const go = clamp(turn * 0.5, -FOLLOW, FOLLOW), m = 1 / fit;
    for (const side of ['R', 'L']) {
      const sg = side === 'R' ? 1 : -1, a = bars ? sg * Math.PI / 2 + turn : sg * GRIP + go, limb = arms[side];
      RAD.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(R, Math.sin(a));
      if (bars) { TAN.copy(U).multiplyScalar(-Math.cos(turn)).addScaledVector(R, -Math.sin(turn)); RIM.set(...C).addScaledVector(RAD, r).addScaledVector(TAN, 0.07).addScaledVector(N, -0.05).multiplyScalar(m); }   // the wrist: behind the grip and a little over it
      else RIM.set(...C).addScaledVector(RAD, r + 0.03).addScaledVector(N, -0.07).multiplyScalar(m);   // the wrist: behind the rim and a little outside it
      reach(limb, RIM, ELBOW[side], 0.12 / fit);
      limb.tip();
    }
  }
  // out of the seat: the figure whole again
  function stand() { if (!fresh) { for (const [o, p] of joints) o.position.copy(p); inner.scale.setScalar(1); fit = 0; up = look = nod = 0; fresh = true; } }
  return { sit, steer, stand };
}

export { EYE as SEAT_EYE, makeSeated };
