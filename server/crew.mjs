/* What reaches the people in a car (server/vehicles.mjs, game.mjs): the crash, the bullet through the door, the blast.
   No state of the game here: the shapes and the numbers alone, so tools/crew-test.mjs drives them by themselves.
   How the car itself wears is another matter (c.dmg, src/game/car-damage.js).

   The crash is read from the car's own motion, not from a word of the page: between two states of a car (20 a second) its
   tyres change its speed by a metre a second at most, a wall by all of it. What the tyres cannot do (CRASH.tyres, least)
   is a jolt; the jolts of CRASH.ms add up as vectors (a wall and the bounce off it, a landing over its springs), and the
   whole change of the speed is what hurts — so a glancing scrape is nothing, a wall met flat is everything, a car rammed
   by a heavier one hurts its people more, and the pole that breaks off takes only its own share. */
import { CAR_SPEC, carRay, carVel } from './vehicles.mjs';

/* hp = k·(Δv − safe)²: 50 km/h into a wall takes ~12, 70 ~35, 90 ~70, from 105 it kills. rise: how much more a blow from
   below counts (no crumpling metal under the seat). ram: from this speed towards the car it met the other driver is the
   one who struck. open: the rider of a quad bike has no body round him. side: the seat at the struck door, the far one;
   front, rear: who sits nearer the crushed end; back: struck from behind, the seat holds the whole back */
export const CRASH = { safe: 7, k: 0.15, tyres: 14, least: 1.5, ms: 300, gapMs: 500, calmMs: 1500, rise: 1.2, ram: 4, open: 1.6, near: 1.3, far: 0.8, front: 1.1, rear: 0.85, back: 0.7 };
export const crashLaw = dv => (dv > CRASH.safe ? CRASH.k * (dv - CRASH.safe) ** 2 : 0);

/* the car c has told its motion at t (ms): the jolt it is in the middle of — { t0, from, d, done }: when it began, the
   speed before it, the whole change so far [x, up, z] and what each of the crew has already taken — or null. c.rise: its
   vertical speed. c.calm: put back by the server until then, its speed cut by no wall */
export function jolt(c, t) {
  const [x, z] = carVel(c), v = [x, (c.rise || 0) * CRASH.rise, z], was = c.motion;
  c.motion = { t, v };
  if (!was || t - was.t > CRASH.gapMs || t < (c.calm || 0)) { c.jolt = null; return null; }
  const d = v.map((q, i) => q - was.v[i]);
  if (Math.hypot(...d) <= CRASH.least + CRASH.tyres * (t - was.t) / 1000) return null;
  if (!c.jolt || t - c.jolt.t0 > CRASH.ms) c.jolt = { t0: t, from: was.v, d: [0, 0, 0], done: {} };
  c.jolt.d = c.jolt.d.map((q, i) => q + d[i]);
  return c.jolt;
}
// nobody knows how the car went before: it was placed, let stand, put back (calm: its page has yet to hear of it)
export function forgetMotion(c, calm = 0) { c.motion = c.jolt = null; c.calm = calm; }

// what the change of the speed d [x, up, z] does to the one in seat i (0 the wheel, 1… the passengers), hp
export function crashHurt(c, d, i) {
  const S = CAR_SPEC[c.kind], hp = crashLaw(Math.hypot(...d));
  if (S.saddle) return Math.round(hp * CRASH.open);
  const [x, , lz] = i ? S.pass[i - 1] : S.seat, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  const ahead = -d[0] * sin - d[2] * cos, right = d[0] * cos - d[2] * sin, up = Math.abs(d[1]);
  let k = 1;
  if (Math.abs(right) > Math.max(Math.abs(ahead), up)) { const s = -Math.sign(right) * lz; k = s > 0.1 ? CRASH.near : s < -0.1 ? CRASH.far : 1; }   // pushed to the right: struck on the left
  else if (Math.abs(ahead) > up) k = ahead > 0 ? CRASH.back : x > S.seat[0] - 0.3 ? CRASH.front : CRASH.rear;
  return Math.round(hp * k);
}
/* who rammed the car c into its jolt J: the driver's car among `cars` that stood close (they are told apart by up to a
   few packets, so with a reach), came at c at CRASH.ram or faster and pushed it the way it went; the fastest of them. A car
   that ran into another by itself has only itself to blame */
export function rammer(c, J, cars, t) {
  const S = CAR_SPEC[c.kind], push = Math.hypot(...J.d); let best = null, most = CRASH.ram;
  for (const o of cars) {
    if (o === c || !(o.driver || o.by) || Math.abs(o.y - c.y) > 3) continue;
    const O = CAR_SPEC[o.kind], dx = c.x - o.x, dz = c.z - o.z, l = Math.hypot(dx, dz); if (l < 0.1 || l > (S.x1 - S.x0 + O.x1 - O.x0) / 2 + 2.5) continue;
    const v = o.jolt && t - o.jolt.t0 < 600 ? o.jolt.from : o.motion?.v; if (!v) continue;   // its speed before the blow
    const at = (v[0] * dx + v[2] * dz) / l;
    if (at >= most && (J.d[0] * dx + J.d[2] * dz) / l > 0.3 * push) { most = at; best = o; }
  }
  return best;
}

/* ---------- the metal ----------
   The body below the beltline is no wall: a door is two thin sheets, and a bullet goes through it as through a thin wall,
   slower (PLATE: metres of ordinary wall for the weapon's budget, WEAPONS.pen). A rifle keeps half of its damage behind a
   door, the pistol a sixth, the shotgun nothing. The ends (the boot and the back of the seats; the wing and the bulkhead)
   take more, the engine stops everything. The glass above the beltline is open, and so is the way down through it into
   the cabin */
export const PLATE = { door: 0.12, end: 0.2 };
const engineOf = S => (S.saddle ? [[-0.25, 0.3, -0.2], [0.35, 0.75, 0.2]] : [[S.x1 - 1.15, S.clear + 0.1, -0.38], [S.x1 - 0.35, S.belt - 0.12, 0.38]]);
const cabinOf = S => (S.saddle ? [-0.8, 0.3] : [Math.min(S.seat[0], ...S.pass.map(p => p[0])) - 0.45, S.seat[0] + 0.95]);
// the ray p + t·v against a box lo…hi: [in, out, the axis it goes in by, out by] (in 0: it starts inside), or null
function slab(p, v, lo, hi, len) {
  let t0 = 0, t1 = len, a0 = -1, a1 = -1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(v[i]) < 1e-9) { if (p[i] < lo[i] || p[i] > hi[i]) return null; continue; }
    let a = (lo[i] - p[i]) / v[i], b = (hi[i] - p[i]) / v[i]; if (a > b) [a, b] = [b, a];
    if (a > t0) { t0 = a; a0 = i; } if (b < t1) { t1 = b; a1 = i; } if (t0 > t1) return null;
  }
  return [t0, t1, a0, a1];
}
/* the ray from o along d (unit) through the metal of c within len: the plates it meets, near to far, [{ at, cost }] — the
   engine's cost is Infinity — or null when it meets none */
export function platesOn(c, o, d, len = Infinity) {
  const S = CAR_SPEC[c.kind], { p, v } = carRay(c, o, d), hit = slab(p, v, [S.x0, S.clear, -S.hw], [S.x1, S.belt, S.hw], len); if (!hit) return null;
  const [t0, t1, a0, a1] = hit, [xa, xb] = cabinOf(S), out = [];
  const face = (t, a) => {   // the way through the plane of the beltline into the cabin is glass and air
    if (a < 0) return; const x = p[0] + v[0] * t, up = p[1] + v[1] * t;
    if (a === 1 && up > S.belt - 0.01 && x > xa && x < xb) return;
    out.push({ at: t, cost: a === 0 ? PLATE.end : PLATE.door });
  };
  face(t0, a0);
  const e = slab(p, v, ...engineOf(S), len); if (e) out.push({ at: e[0], cost: Infinity }); else face(t1, a1);
  return out.length ? out : null;
}
/* the flight of a bullet with the cars on its way: walls — the faces the city has let it through [{ at, f }] (physics.mjs
   shotFlight: f the share of the speed left after each), plates — of all the cars, pen — the weapon's budget, end — where
   the city stops it. Both draw on the one budget. Returns { end, walls, k }: where it stops now, the faces with the plates
   among them (car: 1) and how much slower than without the cars it comes to the end (for its ricochet) */
export function throughMetal(walls, plates, pen, end) {
  let was = 1, spent = 0;
  const ev = walls.map(w => { const cost = (was - w.f) * pen; was = w.f; return { at: w.at, cost }; }).concat(plates.map(p => ({ ...p, car: 1 }))).sort((a, b) => a.at - b.at), out = [];
  let f0 = 1; for (const w of walls) if (w.at < end) f0 = w.f;
  for (const e of ev) {
    if (e.at >= end) break;
    if (!(spent + e.cost < pen - 1e-6)) return { end: e.at, walls: out, k: 0 };
    spent += e.cost; out.push({ at: e.at, f: 1 - spent / pen, car: e.car });
  }
  return { end, walls: out, k: out.length ? out[out.length - 1].f / f0 : 1 };
}

/* the blast: the splinters are held by the metal between it and the one in the car — SHIELD of the blow gets through (to
   the chest and to the head apart, as the corners of the houses count). A quad bike shields nobody */
export const SHIELD = 0.4;
export function blastThrough(c, o, pt) {
  if (!c || CAR_SPEC[c.kind].saddle) return 1;
  const d = [pt[0] - o[0], pt[1] - o[1], pt[2] - o[2]], l = Math.hypot(...d); if (l < 0.05) return 1;
  return platesOn(c, o, d.map(q => q / l), l) ? SHIELD : 1;
}
// the napalm under a closed car: the floor keeps this share of the heat out of the cabin, and nothing sticks to those in it
export const FIRE_IN = 0.4;
