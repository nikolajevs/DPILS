import { CAR_SPEC, TUMBLE, roadUnder } from '../../server/vehicles.mjs';

const MIN_UP = Math.cos(TUMBLE.at);

// The vertical components of the car's three axes. On its side the suspension points
// horizontally, so projecting the road onto it would jump to the opposite stop at 90°.
export function placeWheels(c, dt, forwardY, upY, rightY) {
  const p = c.parts, spec = CAR_SPEC[c.kind], radius = p.wheelR ?? spec.wheelR;
  // Snapshots only carry the pose. Keep the hubs fixed through the upright part of
  // consecutive rolls too, until the car slows to tumbleStep's landing rate.
  const rolling = c.buf?.length && Math.abs(c.roll - (p.lastRoll ?? c.roll)) > dt * (p.travel < 1 ? 1.5 : TUMBLE.w);
  p.lastRoll = c.roll;
  const over = c.tumble || c.up || upY <= MIN_UP || rolling;
  p.travel = over ? 0 : Math.min(1, (p.travel ?? 1) + dt / 0.15);
  for (let i = 0; i < 4; i++) {
    const w = p.wheels[i]; if (!w) continue;
    let stroke = 0;
    if (p.travel && c.wy) {
      const baseY = c.y + w.position.x * forwardY + w.position.z * rightY;
      const axleY = i < 2 ? forwardY * Math.sin(c.steer) + rightY * Math.cos(c.steer) : rightY;
      const radiusY = radius * Math.sqrt(Math.max(0, 1 - axleY * axleY));
      stroke = (roadUnder(c, i) - baseY + radiusY) / upY - radius;
    }
    w.position.y = radius + p.travel * Math.min(spec.bump, Math.max(-spec.droop, stroke));
    w.rotation.y = i < 2 ? c.steer : 0; w.rotation.z = -c.wheelSpin[i];
  }
}
