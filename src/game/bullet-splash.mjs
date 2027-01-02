/* Shallow water over a hard street. The particles use the same lit atlas and
   ballistic step as a splash off a tyre or a boot (nades.js). Distances in m. */
const G = 9.8, LIFT = 0.016, WATER = [0.56, 0.65, 0.74], GLINT = [0.97, 1.07, 1.18];
const unit = x => Math.min(1, Math.max(0, x)), rnd = (lo, hi) => lo + Math.random() * (hi - lo);

// Follow a few of the heavy drops back to the surface. Never throw a ring
// across a kerb, or leave a spot suspended over a different level.
function fall(H, p, k) {
  const t = (p.vy + Math.sqrt(p.vy * p.vy + 2 * G * LIFT)) / G;
  const x = p.x + p.vx * t, z = p.z + p.vz * t, y = H.ground(x, z, p.floor);
  if (Math.abs(y - p.floor) > 0.08) return;
  if (H.pool(x, z, y)) H.stir(x, z, x, z, 0.082, 0.16 + 0.18 * k, 0, t);
  else if (H.paved(x, z, y)) {
    const speed = Math.hypot(p.vx, p.vz) || 1;
    H.blot(x, y + 0.012, z, rnd(0.028, 0.055), p.vx / speed, p.vz / speed, rnd(1, 1.55), rnd(0.3, 0.55), t);
  }
}

// A glancing impact rakes a short furrow and fans the water forward. A steep
// one throws a taller, nearly symmetric crown. The middle springs back last.
export function bulletSplash(H, hit, dir, speed, pellet, distance) {
  const { x, y, z, n } = hit;
  if (distance > H.reach || n[1] < 0.9) return 0;
  const depth = H.pool(x, z, y);
  if (depth < 0.015) return 0;
  const floor = H.ground(x, z, y);
  if (y - floor > 0.085 || floor - y > 0.2) return 0;
  const [dx, dy, dz] = dir, down = unit(-dx * n[0] - dy * n[1] - dz * n[2]);
  if (!down) return 0;
  const k = Math.sqrt(depth) * (pellet ? 0.33 : 1) * (0.42 + 0.58 * unit(speed / 820)) * (0.69 + 0.31 * Math.sqrt(down));
  const rake = (1 - down) * 0.135 * k, push = H.calm ? 0.5 * k : k;
  H.stir(x, z, x + dx * rake, z + dz * rake, 0.09 + 0.04 * k, 1.8 * push, 0.84 * push);
  H.shotRipple(x, z, push);
  if (H.calm) return k;

  const near = distance < 18, count = pellet ? 3 : Math.round((near ? 5 : 3) + (near ? 7 : 3) * k);
  const size = 0.45 + 0.7 * k, drift = (1 - down) * (0.55 + 1.25 * k), angle = rnd(0, 2 * Math.PI);
  const base = { x, y: floor + LIFT, z, floor, drop: true, grav: -G, c0: GLINT, c1: WATER };
  for (let i = 0; i < count; i++) {
    const a = angle + (i + rnd(-0.3, 0.3)) * (2 * Math.PI / count);
    const reach = (0.75 + 1.46 * k) * rnd(0.53, 1.04);
    const up = (0.8 + (1.76 + 0.94 * down) * k) * rnd(0.63, 1.15);
    const p = { ...base, vx: dx * drift + reach * Math.cos(a), vz: dz * drift + reach * Math.sin(a), vy: up };
    H.spray({ ...p, frame: i & 1, c0: WATER, vy: up * 0.85, w: rnd(0.072, 0.125) * size, len: rnd(0.11, 0.18) * size,
      life: 0.09 + 0.1 * k, s0: 0.16, s1: 1.24, op: rnd(0.48, 0.74), fin: 0.012, fout: 0.4 });
    if (!near && i % 2) continue;
    const life = 2 * up / G + 0.04;
    H.spray({ ...p, frame: 4, len: 0.014 * size, w: rnd(0.01, 0.021) * size,
      life, s0: 1.18, s1: 0.74, op: rnd(0.72, 0.95), fout: 0.87 });
    if (near && i % 2 === 0) H.spray({ ...p, frame: 5 + (i / 2) % 4, roll: a, spin: rnd(-2, 2),
      vy: up * 0.91, life, s0: 0.04, s1: rnd(0.22, 0.4) * size, grow: 1.35, op: 0.78, fout: 0.52 });
    if (near && i % 4 === 0) fall(H, p, k);
  }
  if (!pellet) {
    // A dense jet, then the fine spray that hangs over it as the sheets fall.
    const lift = 1.16 + (1.86 + 1.3 * down) * k;
    H.spray({ ...base, vx: dx * drift, vz: dz * drift, vy: lift, frame: 1, w: 0.13 * size, len: 0.28 * size,
      life: 0.17 + 0.09 * k, fin: 0.055, fout: 0.28, s0: 0.18, s1: 1.34, op: 0.74 });
    H.spray({ ...base, vx: dx * drift, vz: dz * drift, vy: lift * 0.76, frame: 3, roll: angle,
      life: lift * 1.52 / G + 0.02, fin: 0.04, fout: 0.46, s0: 0.12, s1: 0.46 * size, op: 0.8 });
    H.spray({ ...base, vx: dx * drift, vz: dz * drift, vy: lift * 0.45, frame: 2, drag: 3,
      life: 0.24 + 0.16 * k, fin: 0.025, fout: 0.1, s0: 0.18, s1: 0.9 * size, op: 0.42 });
  }
  return k;
}
