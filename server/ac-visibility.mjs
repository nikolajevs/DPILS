import { SMOKE, smokeDepth, bulletDrop } from './combat.mjs';

// Cache each pair briefly. The city's buildingAt already uses a spatial grid.
// Check both shoulders near cover to reveal an opponent before a corner.
export function visible(p, v, world, smoke, now, ally) {
  const a = p.dac;
  if (v === p || ally(p, v) || v.markUntil > now) return true;
  const dx = v.x - p.x, dz = v.z - p.z, dy = v.y - p.y, dist = Math.hypot(dx, dz);
  if (dist > 550) return false;
  if (smoke.length && smokeDepth(smoke, [p.x,p.y,p.z], [v.x,v.y,v.z]) >= SMOKE.hide) return false;
  if (dist < 5 || !world.buildingAt) return true;
  const cache = a.los.get(v.id);
  if (cache && now < cache.until) return cache.ok;
  const steps = Math.ceil(dist / (dist < 80 ? 0.75 : 2));
  let ok = true;
  for (let i = 1; i < steps; i++) {
    const f = i / steps, x = p.x + f * dx, z = p.z + f * dz, y = p.y + f * dy;
    const ground = world.ground(x, z, y);
    if (ground > y + 1.5) { ok = false; break; }
    const blocked = (x, z) => {
      const b = world.buildingAt(x, z, y);
      return b && !(b.base > 0) && y < (b.y ?? b.wh?.top ?? ground + b.top - 1);   // base: a canopy on posts hides nobody under it
    };
    if (!blocked(x, z)) continue;
    const off = dist < 80 ? 1.6 : 0.9, sx = off * dz / dist, sz = off * dx / dist;
    if (blocked(x + sx, z - sz) && blocked(x - sx, z + sz)) { ok = false; break; }
  }
  a.los.set(v.id, { ok, until: now + (dist < 80 ? 90 : 230) });
  return ok;
}

// Index the same decimetre positions and centimetre radii as trunks.js.
export function trunkIndex(data, ground) {
  const grid = new Map(), key = (x,z) => Math.floor(x/12)*65536 + Math.floor(z/12);
  for (let i = 0; i + 2 < (data?.length || 0); i += 3) {
    const x = data[i]/10, z = data[i+1]/10, k = key(x,z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([x,z,data[i+2]/100]);
  }
  return (o, d, length, velocity, drag) => {
    const h = Math.hypot(d[0], d[2]);
    if (h < 0.0001) return length;
    const ux = d[0]/h, uz = d[2]/h, seen = new Set();
    for (let s = 0; s <= length*h + 6; s += 6) {
      const k = key(o[0]+s*ux, o[2]+s*uz);
      for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
        const cell = k + j*65536 + l;
        if (seen.has(cell)) continue;
        seen.add(cell);
        for (const [x,z,r] of grid.get(cell) || []) {
          const ax = x-o[0], az = z-o[2], side = ax*uz-az*ux;
          if (Math.abs(side) >= r) continue;
          const t = (ax*ux + az*uz - Math.sqrt(r*r-side*side))/h;
          if (t <= 0 || t >= length) continue;
          const y = o[1]+d[1]*t-bulletDrop(t,velocity,drag)-ground(x,z);
          if (y > 0 && y < 3) length = t;
        }
      }
    }
    return length;
  };
}
