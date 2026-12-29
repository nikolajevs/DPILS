// The chase camera follows the road while the driver swings the body across it.
// Yaw and rate are in radians and radians/s. Keep a continuous heading even when
// passenger snapshots wrap at ±π. Mouse and touch orbit are applied separately.
const limit = (x, max) => Math.max(-max, Math.min(max, x));
const unit = x => Math.max(0, Math.min(1, x));
const smooth = x => x * x * (3 - 2 * x);
export const angleDelta = a => Math.atan2(Math.sin(a), Math.cos(a));

export function updateChase(state, c, dt, reduced = false) {
  const side = c.vl || 0, speed = Math.hypot(c.v, side);
  // Fade out near a stop and when reversing. A hard threshold on forward
  // speed can cut out half a radian of steering in the middle of a donut.
  const weight = smooth(unit((speed - 1) / 4)) * smooth(unit((c.v + 2) / 4));
  const target = c.yaw + 0.64 * weight * Math.atan2(side, Math.max(0, c.v));
  const yaw = state.yaw ?? c.yaw, rate = state.rate || 0;
  // Limit how quickly the camera turns, not how far the body can get ahead
  // of it. Hitting an angle stop suddenly gave the camera the full yaw rate.
  const wanted = limit(angleDelta(target - yaw) * 5.4, 1.85);
  state.rate = rate + limit((wanted - rate) * (1 - Math.exp(-19 * dt)), 5 * dt);
  const turn = (rate + state.rate) * dt * 0.5;
  state.yaw = yaw + turn;
  // Let the eye trail the sight line slightly, so the bend opens up ahead.
  // Integrate over the turn, so one long frame doesn't swing the eye sideways.
  const decay = Math.exp(-dt / 0.065);
  state.lag = reduced ? 0 : (state.lag || 0) * decay + (rate + state.rate) * 0.5 * 0.065 * (1 - decay);

  // In a slide the force along the bonnet mostly turns the car. Project it
  // onto the path for the weight transfer and let the loaded driveline pull
  // the car a little away from the lens even while its tyres are spinning.
  const forward = ((c.ax || 0) * Math.abs(c.v) + (c.ay || 0) * side * limit(c.v / 2, 1)) / Math.max(2, speed);
  const drive = reduced || c.air || c.tumble || c.miss ? 0 : unit((c.shaft || 0) / 10) * unit(speed / 3);
  state.power = drive;
  const pull = reduced ? 0 : limit(forward * (0.075 - 0.045 * drive) + drive * 0.51, 0.85);
  const distance = Math.min(2.5, speed * 0.06);
  state.extra ??= distance;
  state.extra += (distance + pull - state.extra) * (1 - Math.exp(-5 * dt));
  return turn;
}
