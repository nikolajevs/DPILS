/* A boot in a street puddle. The page supplies the street, the water and the drawing
   (mp.js), so this can also run against a small test street. Distances are metres. */
const unit = x => Math.min(1, Math.max(0, x)), rnd = (lo, hi) => lo + Math.random() * (hi - lo);
const WATER = [0.83, 0.9, 0.97], CLEAR = [0.65, 0.73, 0.8], G = 9.8;
const GLINT = [1.15, 1.27, 1.42];

export function boots() {
  return { stride: 0, side: 1, left: 0, right: 0, then: 0, beat: false, wet: 0 };
}

// A visible figure tells us which boot came down. In first person, or with the pose
// skipped off screen, keep the game's distance cadence. Never fire both clocks.
export function stepSide(b, moved, run, low, plant) {
  b.beat = false;
  if (moved < 0.0001) return 0;
  if (b.wet && plant != null) return plant;   // in the water the boot and the splash sound together
  const stride = low ? 1.05 : run ? 3 : 2.1;
  b.stride += moved;
  // On dry ground preserve the same cadence for everyone.
  if (b.stride >= stride) { b.stride = 0; b.beat = true; b.side = -b.side; }
  return plant ?? (b.beat ? b.side : 0);
}

// In first person no skeleton is posed. Lead the body along its travel, but
// keep the boots facing with it, even walking backwards or sideways.
export function soleAt(p, side, vx, vz, fall, avatar) {
  const y = p.y - (p.eye ?? p.h ?? 1.7);
  const posed = avatar?.sole(side);
  if (posed) return { ...posed, y };
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), yaw = p.yaw - side * 0.09;
  const lead = fall ? 0 : 0.42 / (4 + Math.hypot(vx, vz)), across = side * (fall ? 0.18 : 0.116);
  return { x: p.x + cy * across - sy * 0.06 + vx * lead, z: p.z - sy * across - cy * 0.06 + vz * lead,
    y, dx: -Math.sin(yaw), dz: -Math.cos(yaw) };
}

// A low fan from the two edges of the sole. More water can escape on the
// outside. The high tips separate into drops and the short sheets collapse first.
function fan(H, x, y, z, dx, dz, side, vx, vz, k) {
  const n = Math.round(2 + 6 * k);
  for (let i = 0; i < n; i++) {
    const out = i % 3 === 1 ? -side : side, toe = rnd(-1, 1);
    const px = x + dx * toe * 0.11 - dz * out * 0.052, pz = z + dz * toe * 0.11 + dx * out * 0.052;
    const lateral = out * (out === side ? 1 : 0.68) * (0.25 + 1.55 * k) * rnd(0.55, 1.25);
    const along = toe * (0.5 + 0.65 * k), up = (0.62 + 1.85 * k) * rnd(0.62, 1.13);
    const p = { x: px, y: y + 0.017, z: pz, vx: dx * along - dz * lateral + 0.085 * vx,
      vz: dz * along + dx * lateral + 0.085 * vz, vy: up, grav: -G, floor: y, drop: true, c0: WATER, c1: CLEAR };
    const size = 0.58 + 0.64 * k;
    H.spray({ ...p, vy: up * 0.82, frame: i & 1, w: rnd(0.11, 0.21) * size, len: rnd(0.1, 0.2) * size,
      life: 0.12 + 0.13 * k, s0: 0.44, s1: 1.36, op: rnd(0.54, 0.88), fin: 0.018, fout: 0.33 });
    const t = (up + Math.sqrt(up * up + 2 * G * 0.017)) / G;
    H.spray({ ...p, frame: 4, len: 0.009 * size, w: rnd(0.009, 0.018) * size, life: t + 0.03,
      c0: GLINT, c1: GLINT, s0: 1.16, s1: 0.8, op: rnd(0.65, 0.9), fout: 0.84 });
    H.spray({ ...p, vy: up * rnd(0.83, 1.12), frame: 5 + i % 4, roll: rnd(0, 6.28), spin: rnd(-1.6, 1.6),
      c0: GLINT, c1: WATER, life: t + 0.045, s0: 0.06, s1: rnd(0.16, 0.27) * size, grow: 1.3, op: rnd(0.5, 0.86), fout: 0.66 });
    if (i % 2) continue;
    // Where a tip lands, a second little ring, or dark flecks on the dry side.
    const bx = px + p.vx * t, bz = pz + p.vz * t, g = H.ground(bx, bz, y);
    if (Math.abs(g - y) > 0.08) continue;
    if (H.pool(bx, bz, g)) H.stir(bx, bz, bx, bz, 0.085, 0.12 + 0.2 * k, 0, t);
    else if (H.paved(bx, bz, g)) H.blot(bx, g + 0.012, bz, rnd(0.035, 0.078), dx, dz, rnd(1, 1.55), rnd(0.28, 0.62), t);
  }
}

function press(H, b, step, side) {
  const { x, y, z, dx, dz } = step.sole(side), foot = side < 0 ? 'left' : 'right';
  const w = b[foot]; b[foot] = w * 0.54;
  // Sample the length of the boot. A toe just inside the rim can make a small
  // splash without soaking the whole foot or disturbing a dry neighbour.
  const hx = dx * 0.098, hz = dz * 0.098;
  const heel = H.pool(x - hx, z - hz, y), mid = H.pool(x, z, y), toe = H.pool(x + hx, z + hz, y);
  const depth = (heel + 2 * mid + toe) * 0.25;
  if (depth < 0.015 && w < 0.14) return 0;
  const g = H.ground(x, z, y);
  if (Math.abs(g - y) > 0.1) return 0;   // a floor, a roof, or the street below a jumping player
  if (depth < 0.015) {
    if (H.paved(x, z, g) && Math.abs(H.ground(x + hx, z + hz, g) - H.ground(x - hx, z - hz, g)) < 0.04)
      H.print(x, g + 0.014, z, dx, dz, side, w);
    return 0;
  }
  b[foot] = Math.max(w, Math.sqrt(depth));
  const { vx, vz, fall, low } = step, pace = unit(Math.hypot(vx, vz) / 11);
  const force = fall ? 0.55 + 0.45 * unit(Math.sqrt(fall / 1.8)) : low ? 0.13 : 0.2 + 0.61 * pace;
  const k = force * Math.sqrt(depth), shift = (toe - heel) / (heel + 2 * mid + toe);
  const cx = x + shift * hx, cz = z + shift * hz;
  H.stir(cx - hx * heel, cz - hz * heel, cx + hx * toe, cz + hz * toe, 0.105 + 0.045 * k, 1.5 * k, 0.86 * k);
  H.ripple(cx, cz, dx, dz, k);
  if (!H.calm && k > 0.16) fan(H, cx, g, cz, dx, dz, side, vx, vz, k);
  return k;
}

// Each sole carries its own water. Time dries a stationary boot too. A landing
// displaces water at both feet, but only makes one sound.
export function footSplash(H, b, step, now) {
  const dry = Math.exp(-Math.max(0, now - b.then) / 6000);
  b.left *= dry; b.right *= dry; b.then = now;
  if (step.fall) {
    b.stride = 0; b.beat = false;
    b.wet = Math.max(press(H, b, step, -1), press(H, b, step, 1));
  } else {
    const k = press(H, b, step, step.side);
    if (k || b.wet) {
      // Include the first dry footfall on the way out. On entry, if the
      // distance clock just played the heel, add only the water to it.
      b.beat = b.wet > 0 || b.beat || b.stride > 0.65;
      b.side = step.side; b.stride = 0;
    }
    b.wet = k;
  }
  return b.wet;
}
