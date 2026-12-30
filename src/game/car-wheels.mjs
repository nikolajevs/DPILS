import { MathUtils } from 'three';
import { CAR_SPEC, TUMBLE, roadUnder } from '../../server/vehicles.mjs';

const MIN_UP = Math.cos(TUMBLE.at), FULL_UP = Math.cos(0.6);

// The vertical components of the car's three axes. On its side the suspension points
// horizontally, so projecting the road onto it would jump to the opposite stop at 90°.
export function placeWheels(c, dt, forwardY, upY, rightY) {
  const p = c.parts, spec = CAR_SPEC[c.kind], radius = p.wheelR ?? spec.wheelR;
  // Snapshots carry no tumble flag. A fast roll can pass through upright several
  // times, so wait for the body to slow down before letting the tyres follow the road.
  const rolling = c.buf?.length && c.viewRollSpeed > (p.travelScale === 0 ? 0.4 : TUMBLE.w);
  // Ease out as one side goes over a ledge, then restore travel over 150 ms on landing.
  const scale = c.tumble || c.up || rolling ? 0 : MathUtils.smoothstep(upY, MIN_UP, FULL_UP);
  p.travelScale = Math.min(scale, (p.travelScale ?? 1) + dt / 0.15);
  for (let i = 0; i < 4; i++) {
    const w = p.wheels[i]; if (!w) continue;
    let stroke = 0;
    if (p.travelScale && c.wy) {
      const baseY = c.y + w.position.x * forwardY + w.position.z * rightY;
      const axleY = i < 2 ? forwardY * Math.sin(c.steer) + rightY * Math.cos(c.steer) : rightY;
      const radiusY = radius * Math.sqrt(Math.max(0, 1 - axleY * axleY));
      stroke = (roadUnder(c, i) - baseY + radiusY) / upY - radius;
    }
    w.position.y = radius + p.travelScale * MathUtils.clamp(stroke, -spec.droop, spec.bump);
    w.rotation.y = i < 2 ? c.steer : 0; w.rotation.z = -c.wheelSpin[i];
  }
}
