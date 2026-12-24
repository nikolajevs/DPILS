import { WEAPONS, isDot } from './combat.mjs';
import { rideSpread } from './vehicles.mjs';

const base = [0.002, 0.05, 0.04, 0.001, 0.012, 0.0018, 0.0022, 0.0015, 0.006];
const burst = [0.0045, 0, 0, 0, 0.003, 0.0018, 0.0026, 0.0015, 0.004];
const limit = [0.03, 0, 0, 0, 0.05, 0.03, 0.04, 0.025, 0.02];

// The page aims where its player looks, so the view the states report passes through the direction of every shot. A
// silent aimbot sends a shot aside while the view stands: from the view before the shot to the aim and back to the view
// after it is a detour (bend, radians). Only shots that hit past `near` metres count: `hits` of them in `ms` are a signal.
const SILENT = { bend: 0.25, near: 10, hits: 4, ms: 60000, fresh: 300, wait: 400 };
const viewOf = p => [-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)];
const between = (a, b) => Math.acos(Math.min(1, Math.max(-1, a[0]*b[0] + a[1]*b[1] + a[2]*b[2])));

function tally(p, look, now) {
  const a = p.dac;
  if (!look.hit || !(look.bend > SILENT.bend)) return;
  a.silent = a.silent.filter(s => now - s.at < SILENT.ms);
  a.silent.push({ at: now, bend: look.bend });
  if (a.silent.length < SILENT.hits) return;
  const bend = a.silent.reduce((n, s) => n + s.bend, 0) / a.silent.length;
  a.flag('silent', now, { weapon: WEAPONS[look.w].name, aside: Math.round(bend / 2 * 180 / Math.PI), hits: a.silent.length });
  a.silent = [];
}
// the first state accepted after the shots: the view after them
export function settle(p, now) {
  const a = p.dac;
  if (!a.looks.length) return;
  const to = viewOf(p);
  for (const look of a.looks) {
    if (!look.fresh || now - look.at > SILENT.wait) continue;
    look.bend = between(look.from, look.aim) + between(look.aim, to) - between(look.from, to);
    tally(p, look, now);
  }
  a.looks = [];
}

export function validRay(d) {
  if (!Array.isArray(d) || d.length !== 3 || !d.every(Number.isFinite)) return false;
  return Math.abs(Math.hypot(...d) - 1) < 0.02;
}

// The client supplies a single crosshair direction. The server samples every
// pellet independently, without trusting predicted rays.
export function fire(p, w, d, now, random = Math.random) {
  const a = p.dac, yaw = Math.atan2(-d[0], -d[2]), pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
  const dt = now - (a.shotAt ?? -Infinity);
  const from = viewOf(p), turn = between(from, d);
  const look = { at: now, w, from, aim: d, fresh: now - p.t < SILENT.fresh, hit: false, bend: null };
  a.looks.push(look);
  const bloom = a.weapon === w ? Math.max(0, a.bloom - dt * 0.00003) : 0;
  a.bloom = Math.min(limit[w], bloom + burst[w]);
  a.weapon = w; a.shotAt = now;
  const ride = p.ride;   // a passenger: he sits still, neither crouched nor in the air, but the car shakes his aim
  const moving = !ride && a.speed > 0.5, crouch = !ride && p.eye < 1.35;
  const optic = a.ads && (p.attach[w] === 'optic' || (w === 2 && !p.attach[w]));
  const sight = a.ads && isDot(p.attach[w]);
  let cone = (base[w] + bloom + (moving ? a.speed > 7 ? 0.022 : 0.008 : 0)) * (crouch ? 0.5 : 1) * (sight ? 0.35 : 1);
  if (w === 1) cone = base[w] * (crouch ? 0.8 : 1) * (sight ? 0.75 : 1) + (moving ? 0.01 : 0);
  if (optic) cone = 0.0004 + (moving ? 0.03 : 0);
  if (ride) cone += rideSpread(ride.v); else if (a.air) cone += 0.03;
  a.record(now, 'shot', w);
  // A target may move behind cover during bullet flight.
  const recent = new Set();
  for (const [id, seen] of a.seen) if (now >= seen && now - seen < 100) recent.add(id);
  return { turn, at: now, recent, look, rays: Array.from({ length: WEAPONS[w].pellets }, () => {
    const angle = random() * Math.PI * 2, r = Math.sqrt(random()) * cone;
    // Residual climb from the preceding burst is independent of camera animation.
    const recoil = Math.min(0.006, bloom * 0.4) * (crouch ? 0.5 : 1);
    const y = yaw + Math.cos(angle) * r, t = pitch + recoil + Math.sin(angle) * r;
    return [-Math.sin(y) * Math.cos(t), Math.sin(t), -Math.cos(y) * Math.cos(t)];
  }) };
}

export function observeHit(p, v, shot, head, now) {
  const a = p.dac, { turn, at } = shot.aim;
  const distance = Math.hypot(v.x - shot.o[0], v.z - shot.o[2]);
  const quick = shot.aim.recent?.has(v.id);
  const switched = a.target !== v.id && at > a.hitAt && at - a.hitAt < 400;
  if (at > a.hitAt) { a.target = v.id; a.hitAt = at; }
  a.record(now, head ? 'head' : 'hit', v.id);
  const look = shot.aim.look;
  if (look && !look.hit && distance >= SILENT.near) { look.hit = true; tally(p, look, now); }
  if (distance < 15 || shot.w === 1) return;
  const sample = a.stats[shot.w] ??= [];
  sample.push({ head, snap: turn > 0.65 && (quick || switched), turn: Math.round(turn * 100) });
  if (sample.length < 12) return;
  const snaps = sample.filter(s => s.snap);
  const heads = sample.filter(s => s.head).length;
  if (snaps.length >= 4 && (heads >= 9 || new Set(snaps.map(s => s.turn)).size <= 2)) {
    a.flag('aim', now, { weapon: WEAPONS[shot.w].name, heads, snaps: snaps.length, hits: sample.length });
  }
  sample.length = 0;
}
