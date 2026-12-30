/* ---------- the floor of a car on a kerb: the scrape ----------
   The body of a car goes through what stands higher than its floor (the physics hold its wheels and its bumpers only), and
   it did so without a sound. Here the touch is found and heard: a thud as the floor, a sill or a bumper comes down on the
   edge of a kerb, a step or the crest of a rampart, then the scrape of the metal (sounds/car-scrape.mp3) for as long as it
   is dragged over it, on the earth the rustle of the ground. Every page works it out for each car near by from its pose
   alone, so all hear it: the driver, those with him and those in the street.
   The ground under the car is not asked for again: the contact shade (car-contact.js) has just laid a grid of its heights
   out in the car's own frame, with the exact places of the steps in it. */
import { CAR_SPEC } from '../../server/vehicles.mjs';

/* how high the metal is over the base of a car on its springs, measured from the models: the bumper in front of the
   front wheels, the floor between the axles, the sills, the tail (m). The clearance of CAR_SPEC is the lowest of all */
export const BELLY = {
  car_vaz2107: [0.28, 0.22, 0.24, 0.3], car_gaz24: [0.36, 0.19, 0.26, 0.22], car_uaz469: [0.43, 0.35, 0.46, 0.4],
  car_niva: [0.33, 0.27, 0.32, 0.38], car_niva1600: [0.42, 0.31, 0.33, 0.4],
  car_e39: [0.16, 0.19, 0.19, 0.23], car_e60: [0.15, 0.12, 0.16, 0.21], car_m3: [0.1, 0.13, 0.12, 0.16],
  car_quattro: [0.28, 0.33, 0.27, 0.32], car_impreza: [0.2, 0.24, 0.21, 0.27], car_outlander: [0.34, 0.25, Infinity, 0.32],
};
// the metal over the point x, z of the car's own frame; Infinity: a wheel, or past the body
function floorOver(s, b, x, z) {
  const side = Math.abs(z); if (x < s.x0 + 0.05 || x > s.x1 - 0.05 || side > s.hw) return Infinity;
  const axle = Math.abs(Math.abs(x) - s.wb / 2);
  if (side > s.track / 2 - 0.2 && axle < s.wheelR + 0.05) return Infinity;
  if (x > s.wb / 2) return b[0];
  if (x < -s.wb / 2) return b[3];
  return side > s.hw - 0.3 ? b[2] : b[1];
}
/* the deepest touch of the body: { deep (m), x, z (the car's own frame), y (over the sea), step: an edge, not a slope }, or
   null. g: the grid of the contact shade — h: the heights at its points, across / along: the steps found between them
   ([the share of the way, the height before, the height after, a kerb]), lip: how far a kerb stone stands over its pavement */
export function bellyTouch(c, g) {
  const s = CAR_SPEC[c.kind], b = BELLY[c.kind], pitch = Math.tan(c.pitch || 0), roll = Math.tan(c.roll || 0), nx = g.nx, dx = g.L / nx, dz = g.W / g.nz;
  let deep = 0, tx = 0, tz = 0, ty = 0, step = false;
  const at = (x, z, h, edge) => {
    const over = floorOver(s, b, x, z); if (over === Infinity) return;
    const d = h - (c.y + over + x * pitch + z * roll);
    if (d > deep && d < 0.9) { deep = d; tx = x; tz = z; ty = h; step = edge; }   // deeper: not under the car, a wall beside it or another level
  };
  const top = e => Math.max(e[1], e[2]) + (e[3] ? g.lip : 0);
  for (let j = 0; j <= g.nz; j++) for (let i = 0; i <= nx; i++) {
    const x = g.x0 + i * dx, z = g.z0 + j * dz, k = j * (nx + 1) + i; at(x, z, g.h[k], false);
    const e = i < nx && g.across[j * nx + i], f = j < g.nz && g.along[k];
    if (e) at(x + e[0] * dx, z, top(e), true);
    if (f) at(x, z + f[0] * dz, top(f), true);
  }
  return deep > 0 ? { deep, x: tx, z: tz, y: ty, step } : null;
}

/* how the touch sounds: sp — how fast the metal goes over the stone (m/s), hard — stone or asphalt, not earth. Pressed
   harder it is louder, dragged faster louder, higher and brighter; past 13 km/h the stone grows no louder, or it would
   drown the engine. seal — how closed the cabin round the listener is (vehicle-audio.mjs, 0: outside): there it comes
   through the floor, without its highs */
export const scrapeOf = (deep, sp, hard, seal = 0) => {
  const press = Math.min(1, 0.35 + deep / 0.06);
  return hard
    ? { vol: 0.7 * press * Math.sqrt(Math.min(0.52, sp / 7)), rate: 0.84 + Math.min(0.4, sp / 28), lp: Math.min(14000 - 10800 * seal, 5000 + 1500 * sp) }
    : { vol: 0.45 * press * Math.sqrt(Math.min(1, sp / 7)), rate: 0.6 + Math.min(0.5, sp / 26), lp: Math.min(12000 - 8800 * seal, 500 + 60 * sp) };
};
// the blow of the first touch, no louder past 14 km/h
const blowOf = (deep, sp) => Math.min(0.45, 0.06 + 0.02 * Math.min(4, sp) + 2 * deep);
const HEARD = 70, SLOWEST = 0.25, AGAIN = 0.35;   // m; m/s; s without a touch after which the next one is a new blow

let hooks = null;
export const bellyInit = h => { hooks = h; };

// a frame of a car near by, after its shade is laid. g: its grid, paved(x, z, y): 0 where the ground is earth
export function bellyFx(c, g, paved) {
  let sp = Math.hypot(c.v || 0, c.vl || 0);
  const on = sp > SLOWEST && c.g.visible && !c.tumble && !c.up && Math.abs(c.roll || 0) < 0.9 && !(c.sub > 0.4), T = on ? bellyTouch(c, g) : null;
  let n = c.belly; if (!n && !T) return;
  const A = hooks.audio(); if (!A) return;
  const ctx = A.ctx, t = ctx.currentTime;
  try {
    if (!n) {
      n = c.belly = { hard: null, soft: null, f: ctx.createBiquadFilter(), p: ctx.createStereoPanner(), t: -9 };
      n.f.type = 'lowpass'; n.f.Q.value = 0.5; n.f.connect(n.p); n.p.connect(A.out);
    }
    if (!T) {
      if (t - n.t > 0.8) { endBelly(c); return; }
      for (const l of [n.hard, n.soft]) if (l) l.g.gain.setTargetAtTime(0, t, 0.04);
      return;
    }
    sp = Math.hypot(c.v || 0, (c.vl || 0) + (c.r || 0) * T.x);   // the turning drags the nose and the tail sideways
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), x = c.x + fx * T.x - fz * T.z, z = c.z + fz * T.x + fx * T.z;
    const own = hooks.own(c), s = own ? { d: 0, pan: 0 } : hooks.spot(x, T.y, z), far = Math.max(0, 1 - s.d / HEARD) ** 2;
    const hard = T.step || paved(x, z, T.y) > 0, q = scrapeOf(T.deep, sp, hard, own ? hooks.seal(c) : 0);
    if (t - n.t > AGAIN && sp > 0.8 && far > 0) hooks.thud(blowOf(T.deep, sp) * far, Math.min(3000, 500 + 180 * sp) / (1 + s.d * 0.05), s.pan);
    n.t = t;
    const name = hard ? 'hard' : 'soft', l = n[name] ??= hooks.loop(ctx, hard ? 'car-scrape' : 'car-gravel', n.f), o = n[hard ? 'soft' : 'hard'];
    n.f.frequency.setTargetAtTime(q.lp / (1 + s.d * 0.04), t, 0.03); n.p.pan.setTargetAtTime(s.pan, t, 0.05);
    if (l) { l.s.playbackRate.setTargetAtTime(q.rate, t, 0.05); l.g.gain.setTargetAtTime(q.vol * far, t, 0.02); }
    if (o) o.g.gain.setTargetAtTime(0, t, 0.04);
  } catch (e) { /* no sound then */ }
}
// the car is gone, out of hearing, or its floor is clear again
export function endBelly(c) {
  const n = c.belly; if (!n) return; c.belly = null;
  try { for (const l of [n.hard, n.soft]) if (l) l.s.stop(); n.p.disconnect(); } catch (e) { /* stopped already */ }
}
