/* ---------- the wheels of a car in the water of a street ----------
   What a wheel does to a puddle (src/render/street-mirror.js says where they lie), worked out for each wheel over the way it has
   gone since the last frame, so that the water thrown up does not depend on the frame rate:
   - in the puddle it presses the water aside: a wave (src/render/puddles.js), froth behind it, and from some 8 km/h on a sheet of water to
     its sides — low and short at a walk, over the height of the roof at 60 km/h. The wheel behind, in the same track, finds less of it left;
     a wheel that slides throws the water where it slides to, one that spins throws it back;
   - the drops of the sheet come down: on the puddle as rings, on the dry street as blots (src/game/wet-tracks.js);
   - out of the puddle it goes on wet: its tread prints on the asphalt, fainter with every metre;
   - on a street that is wet all over (the night's film of water, the rain of the storm) a fast wheel draws a low mist after it;
   - in the shallows of a river the same sheet stands over the surface of the river.
   Every page works it out for every car near by, from its pose and its speed alone; nothing of it changes the drive.
   No browser here: the page hands in where the water is and what to draw (splashInit), tools/splash-test.mjs its own. */
import { CAR_SPEC, carVel, wheelSpots, wheelStroke, roadUnder } from '../../server/vehicles.mjs';

const rnd = (a, b) => a + Math.random() * (b - a), unit = v => Math.max(0, Math.min(1, v));
export const SPLASH = { from: 1.2, full: 17, reach: 75, step: 0.55, carry: 9, lay: 0.45 };   // m/s: the first drops, the full sheet; m: how far off a car is looked at, a step of the way, how far a tyre carries its water (to a third), a piece of the track
const WATER = [0.84, 0.89, 0.93], MUD = [0.66, 0.69, 0.7], G = 9.8;

/* h: pool(x, z, y) how deep the puddle is there, 0…1 (0 off the hard ground); film(x, z) how wet the street is without one; paved(x, z, y);
   river(x, z) the height of the surface of a river or a pond there, null on land; ground(x, z, y); spray(o) a particle; stir(x0, z0, x1, z1, r, push, froth, after);
   track(a, b, half), blot(x, y, z, r, dx, dz, long, w, after); sound(c, how hard, own); calm: no flying water; lean: less of it */
let H = null;
export const splashInit = h => { H = h; };

// how hard the water is thrown at this speed, 0…1
export const force = sp => unit((sp - SPLASH.from) / (SPLASH.full - SPLASH.from)) ** 0.75;

/* the sheet of one wheel over `ds` metres of water: (dx, dz) its way, side −1 left … 1 right: the outer side; sp its speed, k how much
   water it meets, slide 0…1 how far it goes sideways, wide half the width of its tyre, surf the surface */
function sheet(x, y, z, dx, dz, side, sp, k, slide, wide, ds, lean) {
  const f = force(sp) * (0.45 + 0.55 * k), nx = -dz, nz = dx, s = Math.min(sp, 22);
  let owed = ds * lean;
  for (const [out, share] of [[side, 1], [-side, 0.3 + 0.4 * slide]]) {   // what flies in under the car is soon stopped by it
    const launch = () => {
      const q = Math.random(), at = rnd(-ds, 0), across = s * (0.08 + 0.26 * q) * (0.7 + 0.5 * k) * rnd(0.8, 1.2), along = s * (rnd(0.15, 0.45) + 0.5 * slide), up = (0.6 + s * rnd(0.1, 0.24)) * (1 - 0.3 * q) * (share < 1 ? 0.5 : 1);
      return { x: x + dx * at + nx * out * wide, y: y + 0.04, z: z + dz * at + nz * out * wide, vx: dx * along + nx * out * across, vy: up * (0.5 + 0.5 * f), vz: dz * along + nz * out * across };
    };
    const count = n => { const v = n * owed * share * f; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); };
    for (let i = count(7); i > 0; i--)   // the sheet itself, its foot at the wheel, torn at the edge that flies ahead
      H.spray({ ...launch(), grav: -G, drag: 0.5, life: rnd(0.3, 0.5) + 0.35 * f, len: rnd(0.3, 0.6) * (0.35 + f), w: rnd(0.3, 0.5) * (0.3 + 0.9 * f), s0: 0.5, s1: 2, c0: WATER, c1: MUD, op: rnd(0.4, 0.7), fin: 0.03, fout: 0.25, floor: y, frame: Math.random() < 0.5 ? 0 : 1, drop: true });
    for (let i = count(6); i > 0; i--) {   // handfuls of drops; some of them leave a ring or a blot where they fall
      const p = launch(), b = 0.55; p.vy *= 1.15;
      H.spray({ ...p, grav: -G, drag: b, life: 1.6, s0: 0.1 + 0.1 * f, s1: 0.45 + 0.75 * f, grow: 1.4, roll: rnd(0, 6.28), spin: rnd(-2, 2), c0: WATER, c1: WATER, op: 0.8, fout: 0.6, floor: y - 0.05, frame: 3, drop: true });
      if (Math.random() < 0.34) {
        const T = (p.vy + Math.sqrt(p.vy * p.vy + 0.08 * G)) / G, e = (1 - Math.exp(-b * T)) / b; land(p.x + p.vx * e, p.z + p.vz * e, y, p.vx, p.vz, T, f);
      }
    }
    for (let i = count(2.6); i > 0; i--) {   // the mist that hangs in the air a moment longer
      const p = launch();
      H.spray({ ...p, vx: p.vx * 0.7, vy: p.vy * 0.8, vz: p.vz * 0.7, drag: 2.4, rise: -0.35, wind: 0.8, life: rnd(0.6, 1.2), s0: 0.25, s1: rnd(0.8, 1.5) * (0.5 + 0.7 * f), grow: 2.5, roll: rnd(0, 6.28), spin: rnd(-0.7, 0.7), c0: WATER, c1: WATER, op: 0.2 + 0.2 * f, fin: 0.05, fout: 0.2, floor: y, frame: 2 });
    }
  }
}
function land(x, z, y, vx, vz, T, f) {
  const g = H.ground(x, z, y + 0.3); if (Math.abs(g - y) > 0.3) return;
  if (H.pool(x, z, g) > 0) { H.stir(x, z, x, z, rnd(0.07, 0.11), rnd(0.25, 0.55), 0, T); return; }
  if (!H.paved(x, z, g)) return;
  const l = Math.hypot(vx, vz) || 1, r = rnd(0.1, 0.24) * (0.7 + 0.8 * f), dx = vx / l, dz = vz / l;
  const step = (a, b) => Math.abs(H.ground(x + a, z + b, g) - H.ground(x - a, z - b, g)) > 0.05; if (step(dx * r, dz * r) || step(-dz * r, dx * r)) return;   // over a kerb, along the blot or across it
  H.blot(x, g + 0.014, z, r, dx, dz, rnd(1, 1.9), rnd(0.35, 0.8), T);
}
const dropWheels = c => { if (c.splash) for (const t of c.splash) t.on = false; };

/* a frame of a car near by; own: the driver's or the passenger's. Returns what the wheels stand in, 0…1 (the hiss of the tyres) */
export function splashFx(c, dt, own, ex, ez) {
  if (!c.g?.visible || c.tumble || Math.abs(c.roll || 0) > 0.9 || Math.abs(c.x - ex) > SPLASH.reach || Math.abs(c.z - ez) > SPLASH.reach) { dropWheels(c); c.wetFeet = 0; return 0; }
  const S = CAR_SPEC[c.kind], [vx, vz] = carVel(c), sp = Math.hypot(vx, vz);
  c.splash ??= Array.from({ length: 4 }, () => ({ on: false, x: 0, z: 0, water: 0, u: 0, from: null, pool: 0, mist: 0 }));
  const half = S.wheelR * 0.3, lean = H.lean ? 0.45 : 1; if (sp < 0.15 && c.splash[0].on && !c.rearSlip) return c.wetFeet || 0;
  const W = wheelSpots(c), river = H.river(c.x, c.z), slide = sp > 1 ? unit(Math.abs(c.vl || 0) / sp * 1.4) : 0; let feet = 0, hit = 0;
  for (let k = 0; k < 4; k++) {
    const t = c.splash[k], [x, z] = W[k], y = c.wy ? roadUnder(c, k) : H.ground(x, z, c.y);
    if (c.air || (c.loads ? c.loads[k] <= 0 : c.wy && wheelStroke(c, S, k, y) <= -S.droop)) { t.on = false; t.from = null; continue; }
    const way = Math.hypot(x - t.x, z - t.z);
    if (!t.on || way > 6) { Object.assign(t, { on: true, x, z, from: null, pool: 0 }); continue; }   // set down, or put somewhere else
    if (way < 1e-3) { feet += t.pool; continue; }
    const dx = (x - t.x) / way, dz = (z - t.z) / way, n = Math.min(8, Math.ceil(way / SPLASH.step)), ds = way / n, side = k % 2 ? 1 : -1, v = way / Math.max(dt, 1e-3), real = Math.min(v, sp + 2), spin = k > 1 ? unit(c.rearSlip ? c.rearSlip[k - 2] : 0) : 0;
    for (let i = 1; i <= n; i++) {
      const px = t.x + dx * ds * i, pz = t.z + dz * ds * i, deep = river != null && river > y + 0.03, pool = deep ? (river < y + 1.6 * S.wheelR ? 1 : 0) : H.pool(px, pz, y);
      if (pool > 0.02) {
        const top = deep ? river : y, left = k > 1 && slide < 0.3 ? 0.55 : 1;   // the front wheel has driven half of it out
        if (t.pool <= 0.02 && real > 1.5) hit = Math.max(hit, force(real) * (0.5 + 0.5 * pool) * left);
        t.water = Math.min(1, t.water + 1.6 * ds); t.u += ds; t.from = null;
        if (!deep) H.stir(px - dx * ds, pz - dz * ds, px, pz, half + 0.07, (0.35 + 0.95 * force(real)) * Math.min(1, ds / 0.2) * left, unit((real - 2.5) / 9) * (0.55 + 0.45 * pool));
        if (!H.calm && real > SPLASH.from) sheet(px, top, pz, dx, dz, side * (dx * -Math.sin(c.yaw) + dz * -Math.cos(c.yaw) < 0 ? -1 : 1), real, pool * left, slide, half, ds, lean);
      } else if (t.water > 0.03) {
        t.water *= Math.exp(-ds / SPLASH.carry); t.u += ds;
        if (!H.paved(px, pz, y)) { t.from = null; t.pool = pool; continue; }
        const end = { x: px, y: y + 0.012, z: pz, w: t.water * (k > 1 ? 0.75 : 1), u: t.u };
        if (!t.from) t.from = { ...end, w: 0 };   // out of the wet rim of the puddle: no line across its start
        else if (Math.hypot(px - t.from.x, pz - t.from.z) >= SPLASH.lay) { if (Math.abs(end.y - t.from.y) < 0.12) H.track(t.from, end, half); t.from = end; }
      } else t.from = null;
      t.pool = pool;
    }
    feet += t.pool > 0.02 ? 1 : 0; t.x = x; t.z = z;
    // the water a spinning wheel throws back, and the mist after a fast one on a wet street
    if (H.calm) continue;
    if (spin > 0.2 && t.pool > 0.02) { t.mist += dt * 60 * spin * lean; while (t.mist >= 1) { t.mist--; back(c, x, y, z, 4 + 7 * spin, 0.8, true); } }
    else if (k > 1 && real > 8 && !(t.pool > 0.02)) {
      const film = Math.max(H.film(x, z), t.water > 0.25 ? 0.6 * t.water : 0);
      if (film > 0.05 && H.paved(x, z, y)) { t.mist += way * 0.95 * film * unit((real - 8) / 14) * lean; while (t.mist >= 1) { t.mist--; back(c, x, y, z, real * 0.18, film, false); } }
    }
  }
  c.splashAt = (c.splashAt ?? 9) + dt;
  if (hit > 0.05 && c.splashAt > 0.16) { c.splashAt = 0; H.sound(c, hit, own); }   // the two wheels of an axle come in at one time
  return (c.wetFeet = feet / 4);
}
// off the tread of a wheel, backwards and up; jet: a spinning one digs the water out, else a mist that is left behind in the air
function back(c, x, y, z, v, k, jet) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), d = c.v < -0.5 ? -1 : 1, p = { x: x - fx * d * 0.2 + rnd(-0.1, 0.1), y: y + rnd(0.05, 0.25), z: z - fz * d * 0.2 + rnd(-0.1, 0.1), vx: -fx * d * v * rnd(0.5, 1) + rnd(-0.6, 0.6), vy: rnd(0.5, 1.2) + 0.28 * v * (jet ? rnd(0.5, 1.3) : 0.5), vz: -fz * d * v * rnd(0.5, 1) + rnd(-0.6, 0.6), c0: WATER, c1: WATER, floor: y };
  if (jet) H.spray({ ...p, grav: -G, drag: 0.6, life: rnd(0.5, 0.9), len: rnd(0.3, 0.6), w: rnd(0.12, 0.24), s0: 0.6, s1: 1.7, op: 0.75, fin: 0.03, fout: 0.35, frame: Math.random() < 0.5 ? 0 : 1, drop: true });
  else { const fw = c.v * 0.45; H.spray({ ...p, vx: p.vx + fx * fw, vz: p.vz + fz * fw, drag: 1.9, rise: -0.1, wind: 1, life: rnd(0.6, 1.1), s0: 0.3, s1: rnd(0.9, 1.5), grow: 2, roll: rnd(0, 6.28), spin: rnd(-0.6, 0.6), op: 0.13 * k, fin: 0.08, fout: 0.2, frame: 2 }); }
}
