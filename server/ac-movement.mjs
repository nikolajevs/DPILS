// Credits refill by server time only. A burst of packets shares one jitter allowance.
export function movement(p, next, world, now, cap, car) {
  const a = p.dac, prev = a.move;
  const dt = Math.max(0, Math.min(1, (now - (prev?.at ?? p.t)) / 1000));
  const dist = Math.hypot(next.x - p.x, next.z - p.z);
  const rise = next.y - p.y;
  const first = a.spawn;
  const drop = Math.min(80, (prev?.drop ?? 6) + dt * 75);
  const accel = Math.min(44, (prev?.accel ?? 12) + dt * 32);
  const gain = car && prev?.car ? Math.max(0, Math.abs(car.v) - Math.abs(prev.v)) : 0;
  const slack = car ? 6 : 3;
  const credit = Math.min(slack + cap, (prev?.credit ?? slack) + dt * cap);
  const lift = Math.min(13, (prev?.lift ?? 3) + dt * 10);
  const floor = world.floorAt?.(next.x, next.z) ?? world.ground(next.x, next.z);
  if (dist > (first ? 80 : credit)) return dist > 20 ? 'teleport' : 'speed';
  if (first ? Math.abs(next.y - floor - 1.7) > 5 : rise > lift || rise < -drop) return 'height';
  if (gain > accel) return 'acceleration';
  // Test at torso level. Skip the initial spawn search, doors, roof travel and the
  // transition into a car. A player already intersecting a solid can walk out.
  if (!first && !p.free && dist > 0.02 && world.buildingAt) {
    const solid = f => {
      const x = p.x + (next.x - p.x) * f, z = p.z + (next.z - p.z) * f;
      const y = p.y + rise * f - 0.45, b = world.buildingAt(x, z, y);
      return b && y < (b.y ?? b.wh?.top ?? world.ground(x, z) + b.top - 0.5);
    };
    if (!solid(0)) {
      const steps = Math.ceil(dist / 0.25);
      for (let i = 1; i <= steps; i++) if (solid(i / steps)) return 'wall';
    }
  }
  // Bridge decks and stairs aren't fully represented in the terrain grid.
  // Flag sustained unsupported movement for review only.
  const roof = next.y > floor + 5 ? world.roofOver?.(next.x, next.z) : null;
  const high = !car && next.y > Math.max(floor, roof ?? floor) + 5;
  const continuous = !first && prev && now - prev.at < 1000 && !!car === prev.car;
  const climbing = high && world.ladders?.some(l => Math.hypot(l.x - next.x, l.z - next.z) < 3);
  const unsupported = high && !climbing && rise > -0.15;
  const floating = unsupported ? (continuous && prev.floating != null ? prev.floating : now) : null;
  // A bridge deck absent from the terrain must not accumulate points every four seconds.
  let reported = unsupported && prev?.reported;
  if (floating != null && now - floating > 3500 && !reported) {
    a.flag('float', now, { height: round(next.y - floor) });
    reported = true;
  }

  // Estimate running speed over a short window. Two packets received in one
  // tick should not produce an artificial sprint, nor should the spawn search.
  const trail = continuous ? prev.trail : [];
  while (trail.length && now - trail[0].at > 200) trail.shift();
  if (trail.length && trail[0].at < now) {
    a.speed = 1000 * Math.hypot(next.x - trail[0].x, next.z - trail[0].z) / Math.max(50, now - trail[0].at);
  } else a.speed = continuous ? dist / Math.max(0.05, dt) : 0;
  if (trail.at(-1)?.at !== now) trail.push({ at: now, x: next.x, z: next.z });

  // Eye height changes while crouching. Use feet instead and retain a short
  // airborne interval across the apex where vertical displacement is small.
  const feetRise = rise - (next.eye - p.eye);
  const airborneUntil = !continuous || car ? 0 : Math.abs(feetRise) > 0.18 ? now + 240 : prev.airborneUntil;
  a.air = airborneUntil > now;
  a.move = { at: now, trail, airborneUntil, credit: first ? 3 : Math.min(slack, credit - dist),
    lift: first ? 3 : Math.min(3, lift - Math.max(0, rise)), floating, reported, car: !!car, v: car?.v,
    drop: first ? 6 : Math.min(6, drop - Math.max(0, -rise)), accel: Math.min(12, accel - gain) };
  a.spawn = false;
  return null;
}


const round = value => Math.round(value * 100) / 100;
export function correction(p, x, y, z, now) {
  return { distance: round(Math.hypot(x - p.x, z - p.z)), rise: round(y - p.y),
    ms: Math.max(0, now - (p.dac.move?.at ?? p.t)), car: !!p.drive };
}
