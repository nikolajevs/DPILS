/* The blows of a knife (KNIVES in combat.mjs: a weapon in one of the slots). The page shows the swing and sends 'knife'
   at the moment the blade arrives, with the way he looks; here the blow is judged: the living enemy in front, as his page
   drew him then (the same look back as for a shot), nearer than the arm with the blade reaches and with no wall between.
   One body a blow. A blow into the back kills, whatever the health. It makes no noise for the bots. */
import { KNIFE, KNIVES, W_KNIFE, Z_HEAD, Z_TORSO, rayHit } from './combat.mjs';

// the ways the blade is tried, from the middle of the view outwards: [aside, up], radians. A slash sweeps, a stab goes straight
const fan = (aside, up) => aside.flatMap(a => up.map(u => [a, u])).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
const WAYS = { slash: fan([0, 0.14, -0.14, 0.28, -0.28, 0.42, -0.42], [0, -0.22, 0.14, -0.5]), stab: fan([0, 0.1, -0.1], [0, -0.16, 0.1, -0.42]) };

/* the body the blade meets: { v, zone, t, at, back } or null. eye, d: the attacker's eye and look; foes: [{ v, pose }]
   as he saw them; clear(o, d, len): nothing solid on the way */
export function bladeHit(eye, d, blow, foes, clear) {
  const near = foes.filter(({ pose }) => Math.hypot(pose.x - eye[0], pose.z - eye[2]) < blow.reach + 0.6 && Math.abs(pose.y - eye[1]) < 2.4);
  if (!near.length) return null;
  const yaw = Math.atan2(-d[0], -d[2]), pitch = Math.asin(Math.max(-1, Math.min(1, d[1])));
  for (const [a, u] of WAYS[blow.key]) {
    const y = yaw + a, p = Math.max(-1.5, Math.min(1.5, pitch + u)), w = [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
    let best = null;
    for (const { v, pose } of near) { const h = rayHit(eye, w, blow.reach, pose); if (h && (!best || h.t < best.t)) best = { v, pose, zone: h.zone, t: h.t }; }
    if (!best || !clear(eye, w, best.t)) continue;
    // from behind: he looks the way the blow goes
    const l = Math.hypot(d[0], d[2]) || 1, back = (-Math.sin(best.pose.yaw) * d[0] - Math.cos(best.pose.yaw) * d[2]) / l > KNIFE.back;
    return { v: best.v, zone: best.zone === Z_HEAD ? Z_TORSO : best.zone, t: best.t, at: eye.map((e, i) => e + w[i] * best.t), way: w, back };
  }
  return null;
}

/* game: { now, players, foesOf(p), poseOf(v, t, drawn), open(o, d, len): how far nothing solid stands on the way, hurt, send,
   sees(q, p) } of createGame */
export function createMelee({ now, players, foesOf, poseOf, open, hurt, send, sees }) {
  // a blow of p with the knife w: heavy — the stab; dir: his look, a unit vector; lag: how far back his page drew the others
  return function stab(p, w, heavy, dir, lag, drawn) {
    const t = now(), blow = KNIVES[w - W_KNIFE][heavy ? 'stab' : 'slash'];
    if (t < (p.knifeNext || 0) || t - p.lastShot < KNIFE.lockMs) return;   // knifeNext: the arm is still on its way back
    p.knifeAt = t; p.knifeNext = t + blow.gapMs * 0.85;   // the network brings two blows nearer together than they were struck
    const eye = [p.x, p.y, p.z], hit = bladeHit(eye, dir, blow, foesOf(p).map(v => ({ v, pose: poseOf(v, t - lag, drawn) })), (o, d, len) => open(o, d, len) >= len - 0.05);
    const msg = { t: 'knife', id: p.id, w, k: heavy ? 1 : undefined };
    if (hit) { msg.v = hit.v.id; msg.zone = hit.zone; msg.at = hit.at.map(x => +x.toFixed(2)); msg.bd = hit.way.map(x => +x.toFixed(2)); }
    else { const l = open(eye, dir, blow.reach); if (l < blow.reach - 0.02) { msg.at = eye.map((e, i) => +(e + dir[i] * l).toFixed(2)); msg.bd = dir.map(x => +x.toFixed(2)); } }   // a wall, a car or the ground under the blade: every page scratches it
    for (const q of players.values()) if (q.conn && (q === p || (Math.hypot(q.x - p.x, q.z - p.z) < KNIFE.seen && sees(q, p)))) send(q, msg);
    if (hit) hurt(p, hit.v, hit.back ? KNIFE.backDmg : blow.dmg, hit.zone, w, eye, hit.way, 1);
  };
}
