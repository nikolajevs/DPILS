// Orbit about the eyes, looking a little above them so the feet and the street ahead
// both fit. The player's pitch stays the pitch of the weapon, including when aiming.
const REACH = 4.8, STEP = 0.16;
export function followFoot(state, p, dt, blocked, path) {
  const angle = Math.min(1.48, 0.46 - p.pitch), back = Math.cos(angle);
  const dx = Math.sin(p.yaw) * back, dy = Math.sin(angle), dz = Math.cos(p.yaw) * back;
  const hit = path([p.x, p.y, p.z], [dx, dy, dz], REACH + 0.3);
  let clear = Math.max(0, hit - 0.3);
  for (let t = STEP; t < clear + STEP; t += STEP) {
    const s = Math.min(t, clear);
    if (blocked(p.x + dx * s, p.y + dy * s, p.z + dz * s)) { clear = Math.max(0, t - STEP); break; }
  }
  // Pull straight in at an obstacle. Ease back out, with a little hysteresis at
  // the change to first person so a door jamb cannot flicker through the head.
  const d = state.distance = state.distance < clear ? clear - (clear - state.distance) * Math.exp(-9 * dt) : clear;
  state.outside = d >= (state.outside ? 1.15 : 1.5);
  if (!state.outside) return null;
  state.x = p.x + dx * d; state.y = p.y + dy * d; state.z = p.z + dz * d;
  state.pitch = 0.18 - angle;
  return state;
}
