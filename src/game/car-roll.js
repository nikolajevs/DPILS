/* ---------- a car over on its side or its roof: what is seen and heard of it ----------
   The motion is tumbleStep's (server/vehicles.mjs). Here: the sparks off the metal on the asphalt and the earth it tears up
   beside it, the scream of the sheet along the road for as long as the car slides, and the blows of the roof and
   of the doors as it goes over — each a dent of its own (car-damage.js) that cracks the glass by it. Every page shows the
   sliding of every car near by its pose alone; the blows are the page's that moves the car, the others get their dents */
import { CAR_SPEC, outlineOf, toWorld } from '../../server/vehicles.mjs';
import { ejectSpark } from './impacts.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const EARTH = [[0.5, 0.42, 0.31], [0.42, 0.36, 0.27]];
const over = c => Math.abs(c.roll || 0) > 0.9;
let hooks = null;
export const rollInit = h => { hooks = h; };

// the edge of the body that is down on the ground: [to the right of the base, above it] with the car's roll
function lowest(c) {
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll); let low = Infinity, at = null;
  for (const [z, y, wheel] of outlineOf(CAR_SPEC[c.kind])) {
    const up = y * cr + z * sr; if (!wheel && up < low) { low = up; at = [z * cr - y * sr, up]; }
  }
  return at;
}

/* the blow of the frame (c.slam: [across, up, the slide along the ground, into it], m/s) as a knock of the body, for
   hurtCar: [along, to its left, the normal into the body along and to the left, how hard, the height]; null: a soft one */
export function slamHit(c) {
  const s = c.slam; if (!s) return null; c.slam = null;
  const [z, y, , into] = s; if (into < 2.2) return null;
  const S = CAR_SPEC[c.kind], roof = y > S.belt, q = Math.abs(Math.sin(c.x * 7.1 + c.z * 5.3 + c.roll));   // where along it: another place each time
  return [roof ? S.x0 * 0.45 + q * (S.x1 * 0.2 - S.x0 * 0.45) : S.x0 * 0.7 + q * (S.x1 - S.x0) * 0.7, -z, 0, Math.sign(z) * (roof ? 0.45 : 0.9), Math.min(18, 2.5 + 2 * into), y];
}

// a frame of a car near by: puff — the dust (nades.js), dt — the frame
export function rollFx(c, dt, puff) {
  const sp = Math.hypot(c.v || 0, c.vl || 0), down = c.g.visible && over(c) && !c.up && sp > 1.2 && lowest(c);
  // off the ground between two blows: the base is higher than the lowest edge reaches
  const [x0, z0] = down ? toWorld(c, 0, down[0]) : [0, 0], floor = down ? hooks.ground(x0, z0, c.y + down[1] + 0.5) : 0, on = down && c.y + down[1] - floor < 0.12;
  scream(c, on ? sp : 0, x0, z0);
  if (!on) return;
  const S = CAR_SPEC[c.kind], paved = c.paved ?? 1, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), vx = fx * c.v + fz * (c.vl || 0), vz = fz * c.v - fx * (c.vl || 0);
  c.rub = (c.rub || 0) + dt * Math.min(1, sp / 14) * (paved > 0.5 ? 130 : 26);
  while (c.rub >= 1) {
    c.rub--;
    const [x, z] = toWorld(c, rnd(S.x0 * 0.6, S.x1 * 0.5), down[0] + rnd(-0.08, 0.08)), y = floor + 0.04;
    if (paved > 0.5) ejectSpark(x, y, z, vx * rnd(0.2, 0.75) + rnd(-1.2, 1.2), rnd(0.4, 2.6), vz * rnd(0.2, 0.75) + rnd(-1.2, 1.2), rnd(1.2, 2.8));
    else puff({ x, y: y + 0.1, z, vx: vx * 0.35 + rnd(-1, 1), vy: rnd(0.5, 1.8), vz: vz * 0.35 + rnd(-1, 1), drag: 1.8, rise: -0.1, wind: 0.9, life: rnd(0.9, 1.9), s0: 0.35, s1: rnd(1.4, 2.4), grow: 2.5,
      roll: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c0: EARTH[0], c1: EARTH[1], op: 0.32, fin: 0.05, fout: 0.4, frame: (Math.random() * 3) | 0, floor: y - 0.1 });
  }
}

/* the sheet along the road: noise through two narrow bands that wander with the speed, rougher on the asphalt, a dull
   rustle on the grass. Made when the metal first touches, let go a moment after the last touch */
let noise = null;
function scream(c, sp, x, z) {
  let n = c.scream; if (!n && !sp) return;
  const A = hooks.audio(); if (!A) return;
  const ctx = A.ctx, t = ctx.currentTime;
  try {
    if (!n) {
      if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      n = c.scream = { s: ctx.createBufferSource(), a: ctx.createBiquadFilter(), b: ctx.createBiquadFilter(), g: ctx.createGain(), p: ctx.createStereoPanner(), t };
      n.s.buffer = noise; n.s.loop = true; n.a.type = n.b.type = 'bandpass'; n.a.Q.value = 2.5; n.b.Q.value = 5; n.g.gain.value = 0;
      n.s.connect(n.a); n.s.connect(n.b); n.a.connect(n.g); n.b.connect(n.g); n.g.connect(n.p); n.p.connect(A.out); n.s.start();
    }
    if (sp) n.t = t;
    else if (t - n.t > 0.6) { endRoll(c); return; }
    const own = hooks.own(c), s = own ? { d: 0, pan: 0 } : hooks.spot(x || c.x, c.y + 0.4, z || c.z), far = Math.max(0, 1 - s.d / 90) ** 2, paved = c.paved ?? 1;
    n.a.frequency.setTargetAtTime((paved > 0.5 ? 1100 : 420) + 40 * sp + 160 * Math.sin(t * 11), t, 0.04);
    n.b.frequency.setTargetAtTime((paved > 0.5 ? 2700 : 900) + 70 * sp + 420 * Math.sin(t * 7.3 + 1), t, 0.04);
    n.g.gain.setTargetAtTime(sp ? Math.min(1, sp / 16) * (paved > 0.5 ? 0.5 : 0.28) * far : 0, t, sp ? 0.02 : 0.05); n.p.pan.setTargetAtTime(s.pan, t, 0.05);
  } catch (e) {}
}
// the car is gone, or stands on its wheels again
export function endRoll(c) { const n = c.scream; if (!n) return; c.scream = null; try { n.s.stop(); n.p.disconnect(); } catch (e) {} }
