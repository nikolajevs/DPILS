const LATE = { gap: 0.2, burst: 250 };   // a gap of the packets, s; how long the packets it held may come, ms
// The short credit (cap) forgives jitter: a second of packets may arrive at once. It is 1.6 times the sprint, so alone
// it let a speed hack run at that pace for ever. The stride is the second account: over any span nobody covers more
// ground than STRIDE.over times the honest sprint (pace, m/s) plus STRIDE.bank metres for a stall of the network.
const STRIDE = { over: 1.08, bank: 24 };
// A body rising by more than CLIMB.rise in CLIMB.ms with hardly any way over the ground (CLIMB.slope of the rise) flies:
// a stair or a rampart is walked, a vault gives 1.9 m (a fence 3.1 m, src/game/player.js VAULT), a blast is told by game.mjs (pushedAt), and a ladder is climbed at
// 3.4 m/s at most (player.js), slower than this: one the server does not know (ladders.js is a file) puts nobody back.
const CLIMB = { ms: 1300, rise: 5, slope: 0.6 };
// the speed a car may gain at once, m/s: rammed by a heavier car or a tram it is thrown ahead at up to their speed
const KNOCK = 26;
// The page reports the landings above 3 m (FALL in combat.mjs) and so its own damage: a free fall of FELL.min metres the
// server saw end on dry ground must come with a report of a like height.
const FELL = { min: 6, g: 21, share: 0.6, waitMs: 1500 };

// Credits refill by server time only. A burst of packets shares one jitter allowance.
export function movement(p, next, world, now, cap, car, pace = Infinity) {
  const reason = judge(p, next, world, now, cap, car, pace);
  if (reason) p.dac.drop = null;   // put back in mid-air: that flight is over
  return reason;
}
// Where the page's model and the server's outline of a house differ, an honest player meets the same wall again and
// again: every house gives its points once in a session. Who walks through walls goes through many houses
export function repeated(p, reason) {
  const a = p.dac;
  if (reason !== 'wall' || !a.wall) return false;
  if (a.walls.has(a.wall)) return true;
  a.walls.add(a.wall); return false;
}
// the page reported a landing from h metres
export function fell(p, h, now) {
  const a = p.dac;
  a.fallSaid = { at: now, h };
  if (a.fall && h >= a.fall.h * FELL.share) a.fall = null;
}
// the descent: from the first step down to the first that is not. Only a free fall counts: quick for its height, well
// over the floor and the roofs, more down than along (a sprint down a slope is no fall), not into water or onto a ladder
function landing(p, next, world, now, floor, roof, path) {
  const a = p.dac, feet = next.y - next.eye, was = p.y - p.eye;
  if (a.fall && now - a.fall.at > FELL.waitMs) { a.flag('fall', now, { drop: round(a.fall.h) }); a.fall = null; }
  if (feet < was - 0.05) {
    a.drop ??= { at: a.move.at, feet: was, path: a.move.path, high: false };
    a.drop.at1 = now; a.drop.path1 = path;
    if (feet > Math.max(floor, roof ?? floor) + 2.5) a.drop.high = true;
    return;
  }
  const d = a.drop; a.drop = null;
  if (!d || !d.high) return;
  const h = d.feet - was;
  if (h < FELL.min || d.path1 - d.path > h * 0.9 || d.at1 - d.at > 1250 * Math.sqrt(2 * h / FELL.g) + 250) return;
  if (Math.abs(was - floor) > 1 && Math.abs(was - (roof ?? Infinity)) > 1) return;
  if (nearLadder(world, next)) return;
  for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (world.waterAt?.(next.x + dx, next.z + dz)) return;
  if (a.fallSaid && now - a.fallSaid.at < FELL.waitMs && a.fallSaid.h >= h * FELL.share) return;
  a.fall = { at: now, h };
}
const nearLadder = (world, at) => !!world.ladders?.some(l => Math.hypot(l.x - at.x, l.z - at.z) < 3);

function judge(p, next, world, now, cap, car, pace) {
  const a = p.dac, prev = a.move;
  const dt = Math.max(0, Math.min(1, (now - (prev?.at ?? p.t)) / 1000));
  // A stall of the network delivers its packets at once: what the first of them did not spend is left to the rest for
  // LATE.burst ms. One packet could take it all before, so a page gains nothing; an honest one is no longer put back
  const late = dt > LATE.gap ? now : prev?.late ?? -Infinity, keep = now - late < LATE.burst;
  const dist = Math.hypot(next.x - p.x, next.z - p.z);
  const rise = next.y - p.y;
  const first = a.spawn;
  const drop = Math.min(80, (prev?.drop ?? 6) + dt * 75);
  const accel = Math.min(44, (prev?.accel ?? KNOCK) + dt * 32);
  const gain = car && prev?.car ? Math.max(0, Math.abs(car.v) - Math.abs(prev.v)) : 0;
  const slack = car ? 6 : 3;
  const credit = Math.min(slack + cap, (prev?.credit ?? slack) + dt * cap);
  const lift = Math.min(13, (prev?.lift ?? 3) + dt * 10);
  const floor = world.floorAt?.(next.x, next.z, next.y - next.eye) ?? world.ground(next.x, next.z, next.y - next.eye);
  const walking = !first && !car && prev && !prev.car;
  const stride = walking ? Math.min(STRIDE.bank, prev.stride + (now - prev.at) / 1000 * pace * STRIDE.over) : STRIDE.bank;
  if (dist > (first ? 80 : credit)) return dist > 20 ? 'teleport' : 'speed';
  if (walking && dist > stride) return 'speed';
  if (first ? Math.abs(next.y - floor - 1.7) > 5 : rise > lift || rise < -drop) return 'height';
  if (gain > accel) return 'acceleration';
  // A wall stands both at the torso and at the shins: a body climbing in at a window (vaultTry in player.js) has the
  // lintel at its chest and the opening at its feet, one on a stair the edge of a slab at one of them. A canopy on posts
  // (base) is open below. Skip the initial spawn search, doors, roof travel and the transition into a car. A player
  // already intersecting a solid can walk out.
  if (!first && !p.free && dist > 0.02 && world.buildingAt) {
    const solid = f => {
      const x = p.x + (next.x - p.x) * f, z = p.z + (next.z - p.z) * f, eye = p.eye + (next.eye - p.eye) * f;
      const y = p.y + rise * f, at = h => {
        const b = world.buildingAt(x, z, h);
        return b && !(b.base > 0) && h < (b.y ?? b.wh?.top ?? world.ground(x, z, h) + b.top - 0.5) ? b.ring || b : null;
      };
      const b = at(y - 0.45);
      return b && at(y - eye + 0.35) ? a.wall = b : null;
    };
    if (!solid(0)) {
      const steps = Math.ceil(dist / 0.25);
      for (let i = 1; i <= steps; i++) if (solid(i / steps)) return 'wall';
    }
  }
  const feet = next.y - next.eye, path = walking ? prev.path + dist : 0;
  let rises = walking ? prev.rises : [];
  if (car || now - a.pushedAt < 2500) rises = [];
  while (rises.length && now - rises[0].at > CLIMB.ms) rises.shift();
  for (const s of rises) {
    const up = feet - s.feet - Math.max(0, floor - s.floor);
    if (up > CLIMB.rise && path - s.path < up * CLIMB.slope && !nearLadder(world, next)) return 'climb';
  }
  if (!rises.length || now - rises.at(-1).at >= 100) rises.push({ at: now, feet, floor, path });
  // Bridge decks and stairs aren't fully represented in the terrain grid.
  // Flag sustained unsupported movement for review only.
  const roof = next.y > floor + 5 ? world.roofOver?.(next.x, next.z) : null;
  const high = !car && next.y > Math.max(floor, roof ?? floor) + 5;
  const continuous = !first && prev && now - prev.at < 1000 && !!car === prev.car;
  const climbing = high && nearLadder(world, next);
  const unsupported = high && !climbing && rise > -0.15;
  const floating = unsupported ? (continuous && prev.floating != null ? prev.floating : now) : null;
  // A bridge deck absent from the terrain must not accumulate points every four seconds.
  let reported = unsupported && prev?.reported;
  if (floating != null && now - floating > 3500 && !reported) {
    a.flag('float', now, { height: round(next.y - floor) });
    reported = true;
  }

  if (walking) landing(p, next, world, now, floor, feet > floor + 1 ? world.roofOver?.(next.x, next.z) : null, path);
  else a.drop = null;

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
  a.move = { at: now, trail, airborneUntil, stride: stride - (walking ? dist : 0), path, rises, late, credit: first ? 3 : Math.min(keep ? Infinity : slack, credit - dist),
    lift: first ? 3 : Math.min(keep ? Infinity : 3, lift - Math.max(0, rise)), floating, reported, car: !!car, v: car?.v,
    drop: first ? 6 : Math.min(keep ? Infinity : 6, drop - Math.max(0, -rise)), accel: Math.min(keep ? Infinity : KNOCK, accel - gain) };
  a.spawn = false;
  return null;
}


const round = value => Math.round(value * 100) / 100;
export function correction(p, x, y, z, now) {
  return { distance: round(Math.hypot(x - p.x, z - p.z)), rise: round(y - p.y),
    ms: Math.max(0, now - (p.dac.move?.at ?? p.t)), car: !!p.drive };
}
