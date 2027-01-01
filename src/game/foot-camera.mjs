// Orbit about the eyes, looking a little above them so the feet and the street ahead
// both fit. The player's pitch stays the pitch of the weapon, including when aiming.
const STEP = 0.16, MARGIN = 0.3;
export function followFoot(state, p, dt, settings, blocked, path) {
  const { camDistance, camElevation, camSide, camReturn } = settings;
  const angle = Math.min(1.48, camElevation * Math.PI / 180 - p.pitch);
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
  // Sweep the entire offset, including the shoulder shift, along a unit ray.
  const side = camSide / camDistance, centre = Math.sqrt(1 - side * side), back = Math.cos(angle) * centre;
  const dx = sy * back + cy * side, dy = Math.sin(angle) * centre, dz = cy * back - sy * side;
  const hit = path([p.x, p.y, p.z], [dx, dy, dz], camDistance + MARGIN);
  let clear = Math.max(0, hit - MARGIN);
  const stops = s => blocked(p.x + dx * s, p.y + dy * s, p.z + dz * s);
  for (let t = 0; t < clear; t += STEP) {
    let end = Math.min(t + STEP, clear);
    if (!stops(end)) continue;
    clear = t;
    for (let i = 0; i < 4; i++) {
      const mid = (clear + end) / 2;
      if (stops(mid)) end = mid; else clear = mid;
    }
    break;
  }
  // Pull straight in at an obstacle. Ease back out, with a little hysteresis at
  // the change to first person so a door jamb cannot flicker through the head.
  // camReturn is the time to cover 95% of the way, independent of frame rate.
  const d = state.distance = camReturn && state.distance < clear ? clear - (clear - state.distance) * Math.exp(-3 * dt / camReturn) : clear;
  state.outside = d >= (state.outside ? 1.15 : 1.5);
  if (!state.outside) return null;
  state.x = p.x + dx * d; state.y = p.y + dy * d; state.z = p.z + dz * d;
  state.pitch = 0.18 - angle;
  return state;
}
