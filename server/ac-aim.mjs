import { WEAPONS } from './combat.mjs';

const base = [0.002, 0.05, 0.04, 0.001, 0.012, 0.0018, 0.0022, 0.0015, 0.006];
const burst = [0.0045, 0, 0, 0, 0.003, 0.0018, 0.0026, 0.0015, 0.004];
const limit = [0.03, 0, 0, 0, 0.05, 0.03, 0.04, 0.025, 0.02];

export function validRay(d) {
  if (!Array.isArray(d) || d.length !== 3 || !d.every(Number.isFinite)) return false;
  return Math.abs(Math.hypot(...d) - 1) < 0.02;
}

// The client supplies a single crosshair direction. The server samples every
// pellet independently, without trusting predicted rays.
export function fire(p, w, d, now, random = Math.random) {
  const a = p.dac, yaw = Math.atan2(-d[0], -d[2]), pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
  const dt = now - (a.shotAt ?? -Infinity);
  const turn = Math.acos(Math.min(1, Math.max(-1, d[0] * -Math.sin(p.yaw) * Math.cos(p.pitch)
    + d[1] * Math.sin(p.pitch) - d[2] * Math.cos(p.yaw) * Math.cos(p.pitch))));
  const bloom = a.weapon === w ? Math.max(0, a.bloom - dt * 0.00003) : 0;
  a.bloom = Math.min(limit[w], bloom + burst[w]);
  a.weapon = w; a.shotAt = now;
  const moving = a.speed > 0.5, crouch = p.eye < 1.35;
  const optic = a.ads && (p.attach[w] === 'optic' || (w === 2 && !p.attach[w]));
  const sight = a.ads && p.attach[w] === 'sight';
  let cone = (base[w] + bloom + (moving ? a.speed > 7 ? 0.022 : 0.008 : 0)) * (crouch ? 0.5 : 1) * (sight ? 0.35 : 1);
  if (w === 1) cone = base[w] * (crouch ? 0.8 : 1) * (sight ? 0.75 : 1) + (moving ? 0.01 : 0);
  if (optic) cone = 0.0004 + (moving ? 0.03 : 0);
  if (a.air) cone += 0.03;
  a.record(now, 'shot', w);
  // A target may move behind cover during bullet flight.
  const recent = new Set();
  for (const [id, seen] of a.seen) if (now >= seen && now - seen < 100) recent.add(id);
  return { turn, at: now, recent, rays: Array.from({ length: WEAPONS[w].pellets }, () => {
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
