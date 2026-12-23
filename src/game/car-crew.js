import * as THREE from 'three';
import { CAR_SPEC } from '../../server/vehicles.mjs';
import { SEAT_EYE } from './seated.js';

/* ---------- the people in the cars, seen from outside ----------
   The figure of a player in a car (another's in mp.js, your own in mirror-self.js) stands with its group in the frame of
   the car, under the eyes of his seat, and tilts with the body; seated.js lays it into the seat.
   WHEEL: the steering wheels of the models in the car's own frame (x to the nose, y up, z to the right): the hub, the
   axis of the column (away from the driver) and the radius of the rim — from the node `steer` where the file has one, for
   the UAZ and the E60 measured on the model. */
const WHEEL = {
  car_vaz2107: { at: [0.356, 0.826, -0.319], ax: [0.92, -0.39, 0], r: 0.185 },
  car_gaz24: { at: [0.377, 0.962, -0.419], ax: [0.865, -0.5, 0], r: 0.205 },
  car_uaz469: { at: [0.2, 1.36, -0.42], ax: [0.84, -0.54, 0], r: 0.2 },
  car_e39: { at: [0.299, 0.902, -0.376], ax: [0.91, -0.415, 0], r: 0.175 },
  car_e60: { at: [0.33, 0.93, -0.37], ax: [0.93, -0.37, 0], r: 0.18 },
};
const AIM_MS = 2500;   // the gun stays up so long after a shot
const ALONG = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);   // the −z of a figure's group onto the +x of a car
const D = new THREE.Vector3(), QI = new THREE.Quaternion(), wheel = { at: [0, 0, 0], ax: [0, 0, 0], r: 0, turn: 0 }, seat = { wheel: null, front: false, room: [0, 0], yaw: 0, pitch: 0, aim: false };
const pose = { yaw: 0, pitch: 0, dead: false, shotAt: 0, throwAt: 0, flinch: null, seat };

// the group g of a figure into seat i (0: the wheel) of the car c, which is in its place already (vehicles.js place)
function seatGroup(g, c, i) {
  const S = CAR_SPEC[c.kind], [f, up, r] = i ? S.pass[i - 1] : S.seat;
  g.position.set(f, up - SEAT_EYE, r).applyQuaternion(c.g.quaternion).add(c.g.position);
  g.quaternion.copy(c.g.quaternion).multiply(ALONG); g.scale.setScalar(1); g.visible = true;
}
/* its pose. s: { yaw, pitch — the look on the map, shotAt, throwAt, flinch, aim — the gun is up without a shot too } */
function seatPose(av, g, c, i, dt, s) {
  const S = CAR_SPEC[c.kind], [f, up, r] = i ? S.pass[i - 1] : S.seat, cp = Math.cos(s.pitch);
  D.set(-Math.sin(s.yaw) * cp, Math.sin(s.pitch), -Math.cos(s.yaw) * cp).applyQuaternion(QI.copy(g.quaternion).invert());   // the look in the frame of the seat
  seat.yaw = Math.atan2(-D.x, -D.z); seat.pitch = Math.asin(Math.max(-1, Math.min(1, D.y)));
  seat.front = i < 2; seat.room[0] = S.hw + r - 0.2; seat.room[1] = S.hw - r - 0.2; seat.aim = !!i && (!!s.aim || (!!s.shotAt && performance.now() - s.shotAt < AIM_MS));
  seat.wheel = null;
  if (!i) {   // the rim in the figure's frame: +z the nose, +x the left side
    const W = WHEEL[c.kind];
    wheel.at[0] = r - W.at[2]; wheel.at[1] = W.at[1] - up + SEAT_EYE; wheel.at[2] = W.at[0] - f;
    wheel.ax[0] = -W.ax[2]; wheel.ax[1] = W.ax[1]; wheel.ax[2] = W.ax[0]; wheel.r = W.r; wheel.turn = -(c.steer || 0) * 6;
    seat.wheel = wheel;
  }
  pose.yaw = s.yaw; pose.pitch = s.pitch; pose.shotAt = s.shotAt || 0; pose.throwAt = s.throwAt || 0; pose.flinch = s.flinch || null;
  av.update(dt, pose);
}

export { seatGroup, seatPose };
