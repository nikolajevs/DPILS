/* ---------- the cars of the players: the shapes, the seat, the metal and the drive ----------
   The car of the garage (CARS of combat.mjs, the models/car_*.glb of tools/car.mjs) goes into the fight with its
   owner (p.car, game.mjs): it waits beside him at his spawn, E puts him behind the wheel and takes him out again.
   This module is shared by the server and the page:
   - the shapes of the three cars, measured from the models (the extras tools/car.mjs writes into each file): the body
     from the rear bumper to the front one along the car's own x (nose +x), the half-width of the body without the
     mirrors, the roof, the beltline — the metal below it stops a bullet, the glass above lets it through — the hubs,
     the radius of the wheels and the driver's eye (the driver sits on the left, −z);
   - the frame of a car: yaw as the players' own (the look of yaw 0 goes to −z: forward (−sin, −cos), right
     (cos, −sin)), the base at the ground under the middle of the wheelbase;
   - the bullet stopped by the metal (bodyRay), the body that pushes a walker out (pushOut), the body met by a walker
     (inBody) — the server and the page judge the same box;
   - the drive itself (driveStep): an arcade car on four wheels that the page runs for the one at the wheel — the
     engine and the brakes, the steering by the bicycle model, the ground under each wheel (the walk's own ground:
     sidewalks, bridge decks, ramparts), a kerb climbed and a wall stopped, the flight off a ledge. The server does not
     run it: it checks the speed of the car the driver reports and judges the run-over and the bullets against it.
   The numbers are a game's, not a test bench's: the "семёрка" quick and nimble, the Volga long, heavy and the fastest
   on a straight, the UAZ slower on the asphalt but the one that keeps its speed on the grass and climbs a high kerb. */
export const CAR_SPEC = {
  car_vaz2107: { x0: -2.28, x1: 1.857, hw: 0.81, h: 1.41, belt: 0.95, clear: 0.2, wb: 2.424, track: 1.39, wheelR: 0.285, seat: [-0.18, 1.1, -0.33],
    maxV: 32, accel: 8, brake: 17, rev: 9, steer: 0.64, off: 0.55, step: 0.32, cam: 6.2 },
  car_gaz24: { x0: -2.609, x1: 2.188, hw: 0.94, h: 1.51, belt: 1.0, clear: 0.2, wb: 2.8, track: 1.48, wheelR: 0.33, seat: [-0.2, 1.18, -0.42],
    maxV: 35, accel: 6.5, brake: 15, rev: 9, steer: 0.56, off: 0.5, step: 0.32, cam: 6.8 },
  car_uaz469: { x0: -2.177, x1: 1.845, hw: 0.89, h: 1.93, belt: 1.18, clear: 0.32, wb: 2.38, track: 1.498, wheelR: 0.371, seat: [-0.3, 1.5, -0.42],
    maxV: 27, accel: 7, brake: 15, rev: 8, steer: 0.6, off: 0.92, step: 0.48, cam: 6.6 },
};
export const CAR_KINDS = Object.keys(CAR_SPEC);
export const isCarKind = k => Object.prototype.hasOwnProperty.call(CAR_SPEC, k);
const GRIP = 14;
export const ENTER_R = 4.5;   // how near the driver's door a player must stand to get in (m, from the middle of the car)
export const RUN = { minV: 4, k: 7, max: 200, gapMs: 900 };   // the run-over: from 4 m/s, (v − 3)·7 hp, the same body once in 0.9 s

const ax = c => [-Math.sin(c.yaw), -Math.cos(c.yaw), Math.cos(c.yaw), -Math.sin(c.yaw)];   // forward x, z, right x, z
// a point of the car's own frame (lx forward, lz right) on the map
export function toWorld(c, lx, lz) { const [fx, fz, rx, rz] = ax(c); return [c.x + fx * lx + rx * lz, c.z + fz * lx + rz * lz]; }
// a point of the map in the car's own frame
export function toLocal(c, x, z) { const [fx, fz, rx, rz] = ax(c), dx = x - c.x, dz = z - c.z; return [dx * fx + dz * fz, dx * rx + dz * rz]; }
// the driver's eye on the map: x, y, z
export function seatOf(c) { const S = CAR_SPEC[c.kind], [x, z] = toWorld(c, S.seat[0], S.seat[2]); return [x, c.y + S.seat[1], z]; }
// where the driver stands after getting out: beside his door, then the other side, behind, before — the first spot ok(x, z) takes
export function exitSpots(c) {
  const S = CAR_SPEC[c.kind], out = S.hw + 0.65;
  return [[S.seat[0], -out], [S.seat[0], out], [S.x0 - 0.7, -0.4], [S.x1 + 0.7, -0.4], [S.seat[0] + 1.2, -out], [S.seat[0] - 1.2, -out]].map(([lx, lz]) => toWorld(c, lx, lz));
}
// a point in the body (its whole height, pad metres around it): the walker met by the car, the probe of the page
export function inBody(c, x, y, z, pad = 0) {
  const S = CAR_SPEC[c.kind]; if (y < c.y - 0.4 - pad || y > c.y + S.h + pad) return false;
  const [lx, lz] = toLocal(c, x, z); return lx > S.x0 - pad && lx < S.x1 + pad && Math.abs(lz) < S.hw + pad;
}
// a point in the metal of the body: below the beltline, above the ground clearance (the bullet's probe on the page)
export function inMetal(c, x, y, z) {
  const S = CAR_SPEC[c.kind]; if (y < c.y + S.clear || y > c.y + S.belt) return false;
  const [lx, lz] = toLocal(c, x, z); return lx > S.x0 && lx < S.x1 && Math.abs(lz) < S.hw;
}
/* the bullet from o along d (unit) against the metal of the body: the distance to it, or Infinity. A slab test in the
   car's own frame (the yaw only: a car on a slope tilts a few degrees, the box does not) */
export function bodyRay(c, o, d, len = Infinity) {
  const S = CAR_SPEC[c.kind], [fx, fz, rx, rz] = ax(c), dx = o[0] - c.x, dz = o[2] - c.z;
  const p = [dx * fx + dz * fz, o[1] - c.y, dx * rx + dz * rz], v = [d[0] * fx + d[2] * fz, d[1], d[0] * rx + d[2] * rz];
  const lo = [S.x0, S.clear, -S.hw], hi = [S.x1, S.belt, S.hw];
  let t0 = 0, t1 = len;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(v[i]) < 1e-9) { if (p[i] < lo[i] || p[i] > hi[i]) return Infinity; continue; }
    let a = (lo[i] - p[i]) / v[i], b = (hi[i] - p[i]) / v[i]; if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity;
  }
  return t0;
}
/* a walker of radius r at (x, z) in the body: out along the shallowest side; null if not in it. feet: his height —
   the body pushes only from under its roof (a man on the roof of a car stands on it, he is not pushed) */
export function pushOut(c, x, z, r, feet = null) {
  const S = CAR_SPEC[c.kind]; if (feet != null && (feet > c.y + S.h - 0.15 || feet < c.y - 1)) return null;
  const [lx, lz] = toLocal(c, x, z), a = lx - (S.x0 - r), b = (S.x1 + r) - lx, s = S.hw + r - Math.abs(lz);
  if (a <= 0 || b <= 0 || s <= 0) return null;
  let nx = lx, nz = lz;
  if (s < a && s < b) nz = Math.sign(lz || 1) * (S.hw + r); else if (a < b) nx = S.x0 - r; else nx = S.x1 + r;
  return toWorld(c, nx, nz);
}
// the four contacts of the wheels: front left, front right, rear left, rear right — x, z on the map
export function wheelSpots(c) { const S = CAR_SPEC[c.kind], h = S.wb / 2, t = S.track / 2; return [toWorld(c, h, -t), toWorld(c, h, t), toWorld(c, -h, -t), toWorld(c, -h, t)]; }

/* ---------- the drive ----------
   c: the car { kind, x, y, z, yaw, v (m/s along its nose, negative in reverse), steer (rad, + to the left), vy, pitch,
   roll (+ the right side up), air, wy (the ground under each wheel), spin (the wheels' roll angle) }.
   inp: { thr (−1 … 1: the gas, the brake and the reverse), str (−1 … 1, + to the left), hand (the handbrake) }.
   env: { ground(x, z, prev) — the height of the ground (prev: the height the wheel stood at, for the bridges and the
   ramparts), collide(c) — moves the car out of the walls, returns the push [dx, dz] or null, blocked(c) — the body
   in a house all the same (the move is undone), road(x, z) — asphalt under the car (else the field slows a sedan) }.
   Returns the hardest knock of the step (m/s into a wall, a landing), for the sound and the camera's own jolt. */
const G = 20;   // the players' own gravity (JUMP.g 21 in src/game/player.js): a car off a ledge falls as a man does
export function driveStep(c, inp, dt, env) {
  const S = CAR_SPEC[c.kind]; if (!S || !(dt > 0)) return 0;
  let knock = 0;
  c.v = c.v || 0; c.steer = c.steer || 0; c.pitch = c.pitch || 0; c.roll = c.roll || 0; c.vy = c.vy || 0;
  if (!c.wy) c.wy = [c.y, c.y, c.y, c.y];
  // the steering: less of it the faster the car goes (no flip at a twitch of the wheel), turned at the speed of the hands
  const sMax = S.steer / (1 + Math.abs(c.v) / 13), want = Math.max(-1, Math.min(1, inp.str || 0)) * sMax;
  c.steer += Math.max(-2.6 * dt, Math.min(2.6 * dt, want - c.steer));
  // the engine and the brakes
  const top = S.maxV * (!env.road || env.road(c.x, c.z) ? 1 : S.off), thr = Math.max(-1, Math.min(1, inp.thr || 0));
  let a;
  if (c.air) a = 0;   // no grip in the air
  else if (inp.hand) a = -Math.sign(c.v) * Math.min(Math.abs(c.v) / dt, 11);
  else if (thr > 0.05) a = c.v < -0.3 ? S.brake * thr : S.accel * thr * Math.max(0, 1 - (c.v / top) ** 2);
  else if (thr < -0.05) a = c.v > 0.3 ? S.brake * thr : -S.accel * 0.7 * -thr * Math.max(0, 1 - (c.v / S.rev) ** 2);
  else a = -Math.sign(c.v) * Math.min(Math.abs(c.v) / dt, 1.2 + 0.012 * c.v * c.v);   // the rolling and the air
  if (!c.air) {
    if (c.v > top + 0.5) a = Math.min(a, -4);   // off the asphalt the field brakes a sedan to its pace
    a -= 9.8 * Math.sin(c.pitch || 0) * 0.9;   // a hill slows the climb and speeds the descent: a rampart's flank is climbed at a crawl, if at all
  }
  c.v += a * dt;
  if (Math.abs(c.v) < 0.04 && Math.abs(thr) < 0.05) c.v = 0;
  // the turn: the bicycle model, softened at speed (an arcade car understeers rather than spins)
  // and held by the grip of the tyres: at most GRIP m/s² sideways (about 1.4 g), so a fast car takes a wide turn
  if (!c.air) { const w = c.v * Math.tan(c.steer) / S.wb / (1 + (c.v / 30) ** 2), wMax = GRIP / Math.max(1, Math.abs(c.v)); c.yaw += Math.max(-wMax, Math.min(wMax, w)) * dt; }
  // the move, in steps of at most 0.25 m: a wall stops it, a rise above the car's step is a wall too
  const n = Math.min(10, Math.max(1, Math.ceil(Math.abs(c.v) * dt / 0.25))), h = dt / n;
  for (let i = 0; i < n; i++) {
    const ox = c.x, oz = c.z, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    c.x += fx * c.v * h; c.z += fz * c.v * h;
    const push = env.collide ? env.collide(c) : null;
    if (push) {
      const pl = Math.hypot(push[0], push[1]);
      if (pl > 1e-6) {
        const into = (fx * push[0] + fz * push[1]) / pl * Math.sign(c.v || 1);   // −1: head on, 0: along the wall
        if (into < -0.05) { knock = Math.max(knock, Math.abs(c.v) * -into); c.v *= Math.max(0, 1 + into) * 0.92; }
      }
    }
    if (env.blocked && env.blocked(c)) { c.x = ox; c.z = oz; knock = Math.max(knock, Math.abs(c.v)); c.v *= -0.15; break; }   // a corner in a house all the same: back out
    const W = wheelSpots(c), hs = W.map(([x, z], k) => env.ground(x, z, c.air ? c.y : c.wy[k]));
    // a rise under a wheel all at once (a kerb, a step, a platform's edge) above what the wheels climb: a wall. A slope
    // rises little in a step and is left to the engine against the hill; in the air the ground is met by the bottom
    if (hs.some((g, k) => g - (c.air ? c.y : c.wy[k]) > S.step)) {
      c.x = ox; c.z = oz; knock = Math.max(knock, Math.abs(c.v)); c.v *= -0.15; break;
    }
    c.wy = hs;
  }
  // the body over the four wheels: the height, the pitch and the roll of the plane they touch
  const [h0, h1, h2, h3] = c.wy, gy = (h0 + h1 + h2 + h3) / 4;
  const pitchT = Math.atan2((h0 + h1) / 2 - (h2 + h3) / 2, S.wb), rollT = Math.atan2((h1 + h3) / 2 - (h0 + h2) / 2, S.track);
  const y0 = c.y;
  if (c.air || c.y - gy > 0.4) {   // in the air: off a ledge, over a ramp's lip
    if (!c.air) { c.air = true; c.vy = Math.max(0, c.gv || 0); }
    c.vy -= G * dt; c.y += c.vy * dt;
    if (c.y <= gy) { knock = Math.max(knock, -c.vy * 0.6); c.y = gy; c.vy = 0; c.air = false; }
  } else c.y = gy;   // on the ground: kerbs and slopes followed (a rise in one step, a slope down as it comes)
  c.gv = c.air ? 0 : (c.y - y0) / dt;   // the climbing speed: driven off the top of a ramp it carries the car up
  const k = Math.min(1, dt * (c.air ? 1.5 : 12));
  c.pitch = (c.pitch || 0) + ((c.air ? Math.min(c.pitch || 0, 0.25) - 0.05 : pitchT) - (c.pitch || 0)) * k;
  c.roll = (c.roll || 0) + ((c.air ? 0 : rollT) - (c.roll || 0)) * k;
  c.spin = ((c.spin || 0) + c.v * dt / S.wheelR) % (Math.PI * 2);
  return knock;
}
