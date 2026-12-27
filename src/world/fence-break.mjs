/* ---------- a fence struck by a car: what breaks it, and how its pieces fly ----------
   Without three.js: the page (src/world/fence-fall.js) draws by it, the game server takes from it which bays may fall
   (src/world/fence-shots.mjs), tools/pole-test.mjs runs it alone.

   A fence is broken bay by bay, from post to post (a gate leaf by leaf). A light one — pickets, boards, wire, sheet on thin
   posts — gives way to a car: breaking a bay takes its energy (kJ, FENCE_KINDS), as a pole does (pole-fall.mjs strikePole),
   and the car goes on with what is left: v' = √(v² − 2·e/m). A car of 1.4 t goes through pickets at 11 km/h, boards
   at 14, sheet at 16, iron bars at 33. Slower, the fence stops it as a wall does; it keeps what it took, so the next
   knock needs less. Concrete panels, slabs, walls, and any fence between masonry piers or on a plinth do not break.

   The pieces (pieces, pose). Boards, pickets and thin concrete come apart (cut) and fly ahead of the car, tumble and lie
   flat; wire, sheet and bars go down in one piece about their foot, pushed along by the bumper. Their way is a formula of
   the time, not a simulation: every piece ends flat on the ground whatever the frame rate. */
import { CAR_SPEC, carVel, toLocal } from '../../server/vehicles.mjs';
import { strikePole } from './pole-fall.mjs';

// e: the energy that breaks a bay (kJ); mat: how it sounds; cut: how the infill comes apart — 'u' into upright pieces, 'v' into level ones, how many
const FENCE_KINDS = {
  pickets: { e: 6.5, mat: 'wood', cut: ['u', 5] }, slats: { e: 9, mat: 'wood', cut: ['v', 5] }, boards: { e: 11, mat: 'wood', cut: ['u', 6] },
  chain: { e: 10, mat: 'mesh' }, mesh: { e: 12, mat: 'mesh' }, weld: { e: 16, mat: 'metal' }, sheet: { e: 14, mat: 'metal', cut: ['u', 2] },
  bars: { e: 60, mat: 'metal' }, rail: { e: 30, mat: 'metal' }, frame: { e: 22, mat: 'metal' }, euro: { e: 35, mat: 'conc', cut: ['v', 4] },
};
const GATE_E = 1.3;   // a leaf of a gate: its frame and hinges take more than a bay of the same infill
/* the energy that breaks a bay of the kind; 0: it does not break. solid: it stands between masonry piers or on a plinth;
   gate: a leaf of a gate */
const bayEnergy = (kind, solid = false, gate = false) => { const K = FENCE_KINDS[kind]; return K && !solid ? K.e * (gate ? GATE_E : 1) : 0; };
// the name of a bay for the server and the other pages: its middle, in tens of centimetres
const bayKey = (x0, z0, x1, z1) => Math.round((x0 + x1) * 5) + ',' + Math.round((z0 + z1) * 5);

/* the part of the line (x0, z0)–(x1, z1) inside the car's box with r metres added round it: [t0, t1], shares of the
   line, or null */
function inBox(c, B, x0, z0, x1, z1, r) {
  const S = CAR_SPEC[c.kind], [ax, az] = toLocal(c, x0, z0), [bx, bz] = toLocal(c, x1, z1), dx = bx - ax, dz = bz - az; let a = 0, b = 1;
  for (const [p, d, lo, hi] of [[ax, dx, S.x0 - r, S.x1 + r], [az, dz, B.off - B.hw - r, B.off + B.hw + r]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return null; continue; }
    const u = (lo - p) / d, v = (hi - p) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); if (a >= b) return null;
  }
  return [a, b];
}
/* the car c (its box B: bodyBox) against a bay, `left` kJ still in it; open: whether nothing goes on from its start and from
   its end, so that a car may run into it there. null — it does not touch it, or only rubs along it;
   else { k: the speed into it, e: the energy it took, torn, v: the speed the car goes on with, px, pz: where, dx, dz: the way
   it was pushed }. Only a knock that breaks it slows the car here: from one that holds the car is stopped as from any wall */
// how far from its body a car already meets a wall (carCollide): a fence is struck from a hair farther, or it would be a wall first
const SKIN = 0.12;
function strikeBay(c, B, x0, z0, x1, z1, r, left, open = [true, true]) {
  const at = inBox(c, B, x0, z0, x1, z1, r + SKIN + 0.01); if (!at) return null;
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) return null;
  let m = (at[0] + at[1]) / 2, nx, nz, e = left;
  const tx = (x1 - x0) / L, tz = (z1 - z0) / L, [ux, uz, w] = carVel(c), vx = ux + w * (z0 + (z1 - z0) * m - c.z), vz = uz - w * (x0 + (x1 - x0) * m - c.x);
  const along = vx * tx + vz * tz, across = vx * tz - vz * tx;   // the speed of the body there along the fence and across it
  if (Math.abs(across) < 0.3 * Math.abs(along)) {   // along the fence, into the end of it: post after post, half as much again a bay
    const end = along > 0 ? at[0] : 1 - at[1]; if (!open[along > 0 ? 0 : 1] || end > 1e-6 || !inBox(c, B, x0, z0, x1, z1, -0.12)) return null;
    m = along > 0 ? 0 : 1; nx = -Math.sign(along) * tx; nz = -Math.sign(along) * tz; e *= 1.5;
  } else { const s = -Math.sign(across); nx = s * tz; nz = -s * tx; }
  const px = x0 + (x1 - x0) * m, pz = z0 + (z1 - z0) * m, hit = strikePole(c, px, pz, nx, nz, e, true);
  return hit && { ...hit, px, pz, dx: -nx, dz: -nz };
}

/* The pieces of a bay broken towards (dx, dz) by a car going on at v m/s, struck at `at` (metres from the middle of the
   bay along it); w, h: its width and height; rnd: () → [0, 1). [{ u0, u1, v0, v1: its part of the infill, shares of the
   width and of the height, fly, … }] — how it goes is read by pose. The first takes the rails with it (rest) */
function pieces(kind, w, h, v, at, rnd = Math.random) {
  const K = FENCE_KINDS[kind], [dir, n] = K?.cut || ['u', 1], out = [], fly = K?.mat === 'wood' || K?.mat === 'conc', q = Math.min(15, Math.max(1.5, v));
  for (let i = 0; i < n; i++) {
    const p = { u0: 0, u1: 1, v0: 0, v1: 1, fly, yaw: 0, side: 0, lift: 0.025 + 0.03 * rnd() + 0.004 * i };
    if (dir === 'u') { p.u0 = i / n; p.u1 = (i + 1) / n; } else { p.v0 = i / n; p.v1 = (i + 1) / n; }
    const near = dir === 'u' ? 1 - 0.5 * Math.min(1, Math.abs(((p.u0 + p.u1) / 2 - 0.5) * w - at) / 1.3) : 0.75 + 0.25 * rnd();   // the pieces off the bumper lag behind
    if (fly) {
      const heavy = K.mat === 'conc' ? 0.45 : 1, half = (p.v1 - p.v0) * h / 2, y0 = (p.v0 + p.v1) / 2 * h;
      p.half = half; p.y0 = y0; p.T = (0.35 + 0.035 * q * (0.6 + rnd() * 0.8)) * (heavy < 1 ? 0.8 : 1);
      p.vy = 4.9 * p.T - (y0 - p.lift) / p.T; p.v = q * near * (0.75 + 0.5 * rnd()) * heavy;
      const turns = q < 5 || heavy < 1 ? 0 : (rnd() * 2) | 0;
      p.th = (rnd() < 0.6 ? 1 : -1) * (Math.PI / 2 + turns * Math.PI); p.yaw = (rnd() - 0.5) * (1 + q * 0.12); p.side = (rnd() - 0.5) * q * 0.35;
      p.slide = p.v * 0.4;
    } else { p.w = Math.min(13, Math.max(2.6, q / 0.62)) * (0.85 + 0.3 * rnd()) * (n > 1 ? near ** 0.5 : 1); p.v = q * 0.3 * (0.7 + 0.6 * rnd()); p.yaw = (rnd() - 0.5) * 0.25; }
    out.push(p);
  }
  return out;
}
// how far a piece goes in all, metres; reach: held back to so much (a house stands there)
const range = p => (p.fly ? p.v * p.T + p.slide / 4 : p.v / 3.5);
/* where the piece is t seconds after the knock: o.th — turned about the line of the fence, its top towards the push; o.s, o.l —
   pushed ahead and aside; o.y — the height of its pivot (the middle of a flying piece, the foot of one that goes down)
   over the ground; o.yaw. Returns whether it lies still */
function pose(p, t, o) {
  if (p.fly) {
    const k = Math.min(1, t / p.T), a = Math.max(0, t - p.T), e = 1 - Math.exp(-4 * a);
    o.th = p.th * k; o.yaw = p.yaw * k; o.s = p.v * Math.min(t, p.T) + p.slide * e / 4; o.l = p.side * Math.min(t, p.T);
    o.y = Math.max(k < 1 ? p.y0 + p.vy * t - 4.9 * t * t : p.lift, p.lift + p.half * Math.abs(Math.cos(o.th)));
    return a > 1.2;
  }
  const flat = Math.PI / 2 - 0.015, e = 1 - Math.exp(-3.5 * t); o.th = Math.min(flat, p.w * t + 4 * t * t);
  o.yaw = p.yaw * o.th / flat; o.s = p.v * e / 3.5; o.l = 0; o.y = p.lift;
  return t > 1.6 && o.th === flat;
}

export { FENCE_KINDS, SKIN, bayEnergy, bayKey, inBox, pieces, pose, range, strikeBay };
