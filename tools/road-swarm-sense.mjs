/* The senses of a car of the road swarm (tools/road-swarm.mjs): what a driver would call a shake, a launch, a wall that
   is not there, a car that turns by itself. They know nothing of the city — only the car of server/vehicles.mjs and the
   env it drives in — so the test drives them over roads made on purpose (tools/road-swarm-test.mjs).

   How a place is told from the driving itself: each car has a twin. At the start of every window of WINDOW seconds the
   twin is made a copy of the car; it gets the same gas and the same steering, but its road is an even plane laid through
   the ground there and nothing stands on it. What the car did and the twin did not, the city did to it:
     shake   the body went up and down harder than SHAKE (rms of its vertical acceleration over the window, m/s²)
     launch  the wheels left the road, or the body was thrown up faster than UP
     swerve  the car turned (TURN, rad) or went aside (ASIDE, m) from the way of its twin
     brake   it lost more than BRAKE m/s to nothing
     jolt    it was moved within one step farther than it drove (JUMP, m)
   and on every step: wall (pushed out of an obstacle on the asphalt), house (not let in by a building), step (a tyre
   strikes an edge). Only a car that is clean is judged: for CLEAN seconds all its wheels were on the asphalt and
   nothing was hit — after a kerb of its own it still swings, and that is no fault of the road. */
import { CAR_SPEC, driveStep, wheelSpots } from '../server/vehicles.mjs';

export const SENSE = { WINDOW: 0.5, CLEAN: 0.8, SHAKE: 3, UP: 1.3, AIR: 0.12, TURN: 0.07, ASIDE: 0.3, BRAKE: 1.5, JUMP: 0.25, THUD: 0.03, PUSH: 0.03 };

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// a car as it is now, its lists too
export const copyCar = c => { const t = { ...c }; for (const k in t) if (Array.isArray(t[k])) { t[k] = t[k].slice(); if (c[k].off) t[k].off = c[k].off.slice(); } return t; };

/* the even plane through the ground round the car: its height, its slope along the nose and across, from places a car's
   length away, so a bump under the wheels is not in it */
function planeUnder(c, env) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx, at = (l, s) => env.ground(c.x + fx * l + rx * s, c.z + fz * l + rz * s, c.y + clamp(l * Math.tan(c.pitch || 0), -1, 1));
  const ahead = 4 + Math.abs(c.v || 0) * SENSE.WINDOW, f = at(ahead, 0), b = at(-4, 0), r = at(0, 1), l = at(0, -1), my = at(0, 0);
  const gl = (f - b) / (ahead + 4), gs = clamp((r - l) / 2, -0.12, 0.12), ox = c.x, oz = c.z;
  return (x, z) => { const dx = x - ox, dz = z - oz; return my + gl * (dx * fx + dz * fz) + gs * (dx * rx + dz * rz); };
}

/* The senses of one car. env: the env of driveStep (its road: 1 the asphalt); note(kind, x, z, value, info).
   step(c, inp, dt) drives the car one step and notes what it felt. */
export class Sense {
  constructor(env, note) { this.env = env; this.note = note; this.reset(); }
  reset() { this.clean = 0; this.t = 0; this.twin = null; this.airT = 0; this.wy = null; this.say = {}; this.now = 0; this.hits = 0; }

  step(c, inp, dt) {
    const S = CAR_SPEC[c.kind], env = this.env, x0 = c.x, z0 = c.z, vy0 = c.vy || 0, sp0 = Math.hypot(c.v || 0, c.vl || 0);
    this.now += dt;
    let push = null, house = false, road = true;
    const heard = { ...env, bumps: false,   // the made-up waves of every road (roadAt in server/vehicles.mjs) would hide the city's own
      collide: k => { const p = env.collide ? env.collide(k) : null; if (p && Math.hypot(p[0], p[1]) > SENSE.PUSH && (!push || Math.hypot(p[0], p[1]) > Math.hypot(push[0], push[1]))) push = [...p]; return p; },
      road: (x, z, y) => { const k = env.road ? env.road(x, z, y) : 1; if (k !== 1) road = false; return k; },
      blocked: k => { const b = env.blocked ? env.blocked(k) : false; if (b) house = true; return b; } };
    if (!this.twin && this.clean >= SENSE.CLEAN) this.begin(c);
    const knock = driveStep(c, inp, dt, heard);
    c.hit = null; c.land = 0; c.strike = null;   // the page reads and clears these after each frame: the dents, the torn tyres
    if (c.tumble) { if (this.clean > 0) this.tell('roll', c.x, c.z, sp0, `перевернулась на ${kmh(sp0)}`); return this.soil(knock); }

    const at = wheelSpots(c), moved = Math.hypot(c.x - x0, c.z - z0);
    const clean = this.clean > 0 && road;
    // an obstacle on the asphalt: where the body met it, a hand inside the edge of the road
    if (push) { const [dx, dz, px = c.x, pz = c.z] = push, m = Math.hypot(dx, dz); if (road && (!env.road || env.road(px, pz, c.y) === 1)) { this.tell('wall', px, pz, m, `толкает на ${(100 * m).toFixed(0)} см, ехала ${kmh(sp0)}`); } }
    if (house && road) this.tell('house', c.x, c.z, 1, `здание не пускает, ехала ${kmh(sp0)}`);
    if (push || house) { this.hits++; return this.soil(knock); }
    if (!road) return this.soil(knock);
    // stopped dead with nothing to push it: the ground before a wheel rises more than the car can climb (S.step)
    const sp1 = Math.hypot(c.v, c.vl || 0); if (clean && sp0 - sp1 > SENSE.BRAKE && moved < 0.3 * sp0 * dt) { this.tell('brake', c.x, c.z, sp0, `упёрлась в ступень выше колеса, ехала ${kmh(sp0)}`); return this.soil(knock); }

    // the tyre's own thud (kerbStrike in server/vehicles.mjs): an edge of 5 cm and more under it, up or down, not a slope
    if (clean && c.kerb > SENSE.THUD) { let k = 0; if (c.wy && this.wy) for (let i = 1; i < 4; i++) if (Math.abs(c.wy[i] - this.wy[i]) > Math.abs(c.wy[k] - this.wy[k])) k = i; this.tell('step', at[k][0], at[k][1], c.kerb, `удар колеса ${c.kerb.toFixed(2)} на ${kmh(sp0)}`); }
    this.wy = c.wy ? c.wy.slice() : null;
    if (clean && moved > sp0 * dt + SENSE.JUMP) this.tell('jolt', c.x, c.z, moved, `перенесло на ${moved.toFixed(2)} м за шаг`);
    // in the air, thrown up
    if (c.air) { this.airT += dt; if (clean && this.airT > SENSE.AIR) this.tell('launch', c.x, c.z, this.airT, `в воздухе ${this.airT.toFixed(2)} с на ${kmh(sp0)}`, true); } else this.airT = 0;
    if (clean && vy0 < SENSE.UP && c.vy >= SENSE.UP && c.vy - Math.max(0, Math.tan(c.pitch)) * sp0 > SENSE.UP) this.tell('launch', c.x, c.z, c.vy, `подбросило вверх на ${c.vy.toFixed(1)} м/с, ехала ${kmh(sp0)}`);

    this.clean += dt;
    if (this.twin) this.follow(c, inp, dt, vy0);
    return knock;
  }

  begin(c) {
    this.twin = copyCar(c); this.ideal = { ground: planeUnder(c, this.env), road: () => 1, bumps: false }; this.t = 0; this.acc = 0; this.n = 0; this.mean = 0; this.peak = 0; this.px = c.x; this.pz = c.z;
    const g = this.ideal.ground; if (this.twin.wy) this.twin.wy = wheelSpots(c).map(([x, z]) => g(x, z)); this.twin.y += g(c.x, c.z) - this.env.ground(c.x, c.z, c.y);
  }
  follow(c, inp, dt, vy0) {
    const t = this.twin; driveStep(t, inp, dt, this.ideal); this.t += dt;
    const a = (c.vy - vy0) / dt; this.acc += a * a; this.mean += a; this.n++; if (Math.abs(a) > Math.abs(this.peak)) { this.peak = a; this.px = c.x; this.pz = c.z; }
    if (this.t < SENSE.WINDOW - 1e-9) return;
    const sp = Math.hypot(c.v, c.vl || 0), rms = Math.sqrt(Math.max(0, this.acc / this.n - (this.mean / this.n) ** 2));
    const lx = -Math.cos(t.yaw), lz = Math.sin(t.yaw), aside = (c.x - t.x) * lx + (c.z - t.z) * lz, turn = wrap(c.yaw - t.yaw), lost = Math.hypot(t.v, t.vl || 0) - sp;
    if (rms > SENSE.SHAKE) this.tell('shake', this.px, this.pz, rms, `тряска ${rms.toFixed(1)} м/с² (пик ${Math.abs(this.peak).toFixed(0)}) на ${kmh(sp)}`);
    if (Math.abs(turn) > SENSE.TURN || Math.abs(aside) > SENSE.ASIDE) this.tell('swerve', c.x, c.z, Math.max(Math.abs(turn) / SENSE.TURN, Math.abs(aside) / SENSE.ASIDE), `уводит ${turn > 0 ? 'влево' : 'вправо'}: ${(Math.abs(turn) * 57.3).toFixed(1)}° и ${Math.abs(aside).toFixed(2)} м за ${SENSE.WINDOW} с на ${kmh(sp)}`);
    if (lost > SENSE.BRAKE) this.tell('brake', c.x, c.z, lost, `теряет ${kmh(lost)} ни обо что, ехала ${kmh(sp + lost)}`);
    this.twin = null; this.begin(c);
  }
  soil(knock) { this.clean = 0; this.twin = null; this.wy = null; this.airT = 0; return knock; }
  // one place felt for a while is one finding: the same kind again only after half a second, unless it grows (a flight)
  tell(kind, x, z, v, info, grows = false) { if (!grows && this.now - (this.say[kind] ?? -9) < 0.5) return; this.say[kind] = this.now; this.note(kind, x, z, v, info); }
}
const kmh = v => `${Math.round(Math.abs(v) * 3.6)} км/ч`;

/* The hands: keeps the car on a path (a list of points [x, z]) as a driver does — looks ahead by its speed, turns the
   wheel for the circle through that point, slows for the bends before it comes to them. a: { c, path, i }; top: the
   speed it wants (m/s). Returns the input of driveStep. */
const SIDE = 3.4, SLOWING = 3.5;   // m/s² it takes a bend with, and brakes before it with
export function steerAlong(a, top) {
  const c = a.c, S = CAR_SPEC[c.kind], P = a.path, v = Math.max(0, c.v || 0), look = clamp(0.55 * v, 4.5, 20);
  // the nearest piece of the path ahead of the last one, then the point `look` metres on
  const foot = i => { const [x1, z1] = P[i], [x2, z2] = P[i + 1], dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz, t = l2 ? clamp(((c.x - x1) * dx + (c.z - z1) * dz) / l2, 0, 1) : 0; return [x1 + dx * t, z1 + dz * t, t, Math.sqrt(l2)]; };
  let best = Infinity, bi = a.i;
  for (let i = a.i; i < Math.min(P.length - 1, a.i + 12); i++) { const [x, z] = foot(i), d = Math.hypot(x - c.x, z - c.z); if (d < best - 1e-6) { best = d; bi = i; } else if (d > best + 15) break; }
  a.i = bi; a.off = best;
  let [x, z, t, len] = foot(bi), left = look, i = bi, s = len * (1 - t), gx = x, gz = z;
  a.over = bi === P.length - 2 && t >= 1;   // past the end of its path
  while (i < P.length - 1) { const [x1, z1] = P[i + 1]; const l = Math.hypot(x1 - gx, z1 - gz); if (l >= left) { gx += (x1 - gx) * left / l; gz += (z1 - gz) * left / l; break; } left -= l; gx = x1; gz = z1; i++; }
  // the speed the bends ahead allow
  let want = top;
  for (let k = bi + 1; k < P.length - 1 && s < 90; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], [dx, dz] = P[k + 1], l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(dx - bx, dz - bz), bend = Math.abs(wrap(Math.atan2(dx - bx, dz - bz) - Math.atan2(bx - ax, bz - az)));
    if (bend > 0.02) { const R = Math.max(4.5, Math.min(l1, l2, 14) / 2 / Math.tan(Math.min(bend, 3) / 2)); want = Math.min(want, Math.sqrt(SIDE * R + 2 * SLOWING * Math.max(0, s - 2))); }
    s += l2;
  }
  const err = wrap(Math.atan2(-(gx - c.x), -(gz - c.z)) - c.yaw), d = Math.max(2, Math.hypot(gx - c.x, gz - c.z));
  const delta = Math.atan(2 * Math.sin(clamp(err, -1.5, 1.5)) / d * S.wb), most = Math.atan(1 / (1 / Math.tan(S.steer) + v * v / (S.wb * 9.8 * S.mu * 1.12 * 1.15)));
  const over = v - want;
  return { thr: over > 1 ? -clamp(over / 3, 0.25, 1) : over > 0 ? 0 : clamp(-over / 2, 0.15, 1), str: clamp(delta / most, -1, 1), hand: false };
}
