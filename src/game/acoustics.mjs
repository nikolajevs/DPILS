import { CAGE_W } from '../buildings/houses.mjs';
import { storeyOf } from '../buildings/warehouses.mjs';

// The same eight rays drive the outside mix and the reflections of the sounds in the street.
// A roof over a platform is not a closed room. A small room returns sound early and dies away
// faster than a courtyard; a wide hall keeps some of the long roll.
const unit = x => Math.max(0, Math.min(1, x));
function roomProfile(walls, roof) {
  let close = 0, facades = 0, tight = 0;
  for (const { d } of walls) {
    close += unit((32 - d) / 18);
    tight += unit((12 - d) / 9);
    facades += unit((65 - d) / 30);
  }
  const inside = roof ? 0.18 + 0.82 * unit(close / 6) : 0;
  const compact = inside * unit(tight / 5);
  return {
    inside, compact,
    outside: 1 - inside * 0.72,
    cutoff: 17500 * Math.pow(0.055, inside),
    early: 0.9 - compact * 0.34,
    short: 0.06 * close / 8 + inside * 0.33,
    late: (0.075 + 0.31 * facades / 8 + 0.055 * inside) * (1 - 0.92 * compact),
  };
}

// A source on the right of the camera has positive pan. A broad source around the listener
// (or a road directly underfoot) stays central instead of jumping from one side to the other.
function bearing(dx, dz, rightX, rightZ, width = 1) {
  return (dx * rightX + dz * rightZ) / Math.max(width, Math.hypot(dx, dz));
}

// Sample the actual water outlines, including ponds above sea level. The weighted centre of
// the wet directions points to the bank. Streets have a continuous falloff from the kerb.
function neighbourhood(x, z, buildingAt, waterAt, roads) {
  let buildings = 0, water = 0, wx = 0, wz = 0;
  for (const r of [6, 18, 38]) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + r, dx = Math.cos(a), dz = Math.sin(a);
    const px = x + dx * r, pz = z + dz * r;
    if (buildingAt(px, pz)) buildings++;
    if (waterAt(px, pz)) {
      const w = 1 - r / 46;
      water += w; wx += w * dx; wz += w * dz;
    }
  }
  let road = 0, rx = 0, rz = 0;
  roads.near(x, z, 46, (id, d, px, pz) => {
    const hw = roads.s[id * 6 + 4];
    if (hw < 2.4) return;
    const level = unit(1 - (d - hw) / 36) ** 2;
    if (level > road) { road = level; rx = px - x; rz = pz - z; }
  });
  return { open: 1 - unit(buildings / 8), bld: buildings / 24, water: waterAt(x, z) ? 1 : unit(water / 4), wx, wz, road, rx, rz };
}

// At most one bus and one rail vehicle. Resolve the closest point of the body rather than
// jumping from centre to centre as the sections of a long train pass the ear.
function transitNear(boxes, x, y, z, rightX, rightZ) {
  const best = [null, null];
  for (const b of boxes) {
    const bus = b.k === 1, slot = bus ? 1 : 0, range = b.k === 2 ? 145 : bus ? 58 : 88;
    const speed = Math.min(40, Math.abs(b.v));
    if (speed < 0.4) continue;
    const ax = b.x - x, az = b.z - z;
    if (Math.abs(ax) > range + b.hl || Math.abs(az) > range + b.hl) continue;
    const offset = Math.max(-b.hl, Math.min(b.hl, -ax * b.fx - az * b.fz));
    const dx = ax + offset * b.fx, dz = az + offset * b.fz;
    const d = Math.hypot(dx, dz, b.y + 1 - y);
    if (d >= range) continue;
    const level = (1 - d / range) / (1 + d / 16) * unit(speed / 5) * (b.k === 2 ? 1.25 : 1);
    if (best[slot] && best[slot].level >= level) continue;
    const radial = (dx * b.fx + dz * b.fz) / Math.max(2, d) * speed;
    best[slot] = { level, speed, d, pan: 0.84 * bearing(dx, dz, rightX, rightZ, 4), doppler: 340 / (340 + radial), train: b.k === 2 };
  }
  return best;
}

// Match the room classes in house-rooms.js without building its lighting/geometry tables.
// An unlabelled hall, porch or roof still has a hard floor.
function floorSurface(w, x, y, z) {
  const plan = w?.plan;
  if (!plan?.o || !plan.rooms || plan.indus || y >= w.ceil) return 'concrete';
  const o = plan.o, f = storeyOf(w, y - w.floor, plan.floors);
  const u = (x - o.cx) * o.ux + (z - o.cz) * o.uz, v = (z - o.cz) * o.ux - (x - o.cx) * o.uz;
  const inRect = q => q && u >= q[0] && u <= q[2] && v >= q[1] && v <= q[3];
  for (const c of plan.cages || []) {
    if (f >= c.f0 && (c.q ? inRect(c.q) : Math.abs(u - c.du) <= CAGE_W + 0.06 && v >= c.v0 && v <= c.v1)) return 'tile';
  }
  if (plan.cor && v > plan.cor[0] && v < plan.cor[1]) return 'concrete';
  for (const r of plan.rooms) {
    if (f < r.f0 || f >= (r.f1 || plan.floors) || !inRect(r.q)) continue;
    if (inRect(r.bath) || r.use === 'kitchen' || r.use === 'hall') return 'tile';
    const kind = r.kd?.[f] || r.use;
    if (kind === 'kitchen') return 'tile';
    if (['flat', 'home', 'living', 'bed', 'study', 'one', 'hall'].includes(kind)) return 'wood';
  }
  return 'concrete';
}

export { bearing, floorSurface, neighbourhood, roomProfile, transitNear };
