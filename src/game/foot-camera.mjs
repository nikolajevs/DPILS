// Orbit about the eyes, looking a little above them so the feet and the street ahead
// both fit. Only the look controls steer the orbit, never the depth under the reticle.
const STEP = 0.16, MARGIN = 0.3;
export function followFoot(state, p, dt, settings, blocked, path) {
  const { camDistance, camElevation, camSide, camReturn } = settings;
  // Test clearance along the original orbit even while the player is looking
  // down the weapon. Otherwise switching views can itself reopen the camera.
  const pitch = p.pitch - (state.shift?.pitch ?? 0), yaw = p.yaw - (state.shift?.yaw ?? 0);
  const angle = Math.min(1.48, camElevation * Math.PI / 180 - pitch);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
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

// Trace the centre of the picture from the plane through the eyes. Anything
// between the camera and that plane is behind the shooter. The shot itself
// starts at the eyes, so cover in front of the player can still stop it.
export function footAim(p, camera, d, trace) {
  const ahead = (p.x - camera.x) * d[0] + (p.y - camera.y) * d[1] + (p.z - camera.z) * d[2];
  const o = [camera.x + ahead * d[0], camera.y + ahead * d[1], camera.z + ahead * d[2]];
  const t = Math.max(0.3, trace(o, d));
  const x = o[0] + t * d[0] - p.x, y = o[1] + t * d[1] - p.y, z = o[2] + t * d[2] - p.z;
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

// Switch once at a sight or a tight wall. Keep mouse movement made in first
// person and undo only the actual (possibly pitch-limited) correction.
export function alignFoot(state, p, outside) {
  const limit = a => Math.max(-1.5, Math.min(1.5, a));
  if (!outside && state.aim) {
    const pitch = limit(p.pitch + state.deltaPitch);
    state.shift = { yaw: state.deltaYaw, pitch: pitch - p.pitch };
    p.yaw += state.shift.yaw; p.pitch = pitch;
    state.aim = null;
  } else if (outside && state.shift) {
    p.yaw -= state.shift.yaw; p.pitch = limit(p.pitch - state.shift.pitch);
    state.shift = null;
  } else return false;
  return true;
}
