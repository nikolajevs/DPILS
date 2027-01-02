/* ---------- a pole struck by a car: what it takes and how it falls ----------
   Without three.js: src/world/poles.js turns the drawn pole by it, tools/pole-test.mjs runs it alone.

   The knock (strikePole). A pole is steel or concrete let into the ground, not a skittle: its foot bends, and the
   bending takes the energy of the car. tear — the energy (kJ) that breaks it off its foot; the car's own is ½·m·v² of
   its speed into the pole, m the mass the car has at the point that met it (a corner has less: the car turns round it).
   - Less than tear: the pole stops the car as a wall does, all the energy goes into the bent foot. The lean grows with
     it, up to MAXLEAN just short of the break. Past the pole's hold it no longer stands and comes down by itself, slowly,
     about the bent foot; under it the pole stays bent and shakes. The next knock needs only what is left.
   - More: the foot breaks and the car goes on with the energy left, v' = √(v² − 2·tear/m).
   A car of 1.4 t breaks a road sign off at 16 km/h, a stop's sign at 20, a park lamp at 27, a traffic light at 32, a
   steel lamp at 43, a concrete one at 60.

   The fall (Fall). A pole still on its foot is a rod on a hinge that turns heavily: the pull of its weight less the
   hold of the bent steel. One broken off is a free rod: the bumper takes its foot along, its top stays behind by its
   own inertia, and it comes down over the car or behind it, as in the crash tests, meets the car, the ground and the
   houses with its ends, slides and lies. All in metres over the ground at its foot (the shaders lift the drawn pole
   by the terrain). */
import { CAR_SPEC, applyImpulse, bodyBox, carVel, ladenMass, toLocal, toWorld } from '../../server/vehicles.mjs';

// tear: kJ (above); hold: the lean (rad) past which it comes down; m: kg; com: its centre of mass, a share of its height; r: its radius (m)
export const POLE_KINDS = {
  steel: { tear: 100, hold: 0.26, m: 130, com: 0.46, r: 0.09 },      // the lamp of the main streets
  concrete: { tear: 195, hold: 0.16, m: 800, com: 0.44, r: 0.12 },   // the lamp of the side streets
  iron: { tear: 80, hold: 0.24, m: 140, com: 0.42, r: 0.08 },        // the lamp of the fortress
  signal: { tear: 55, hold: 0.3, m: 90, com: 0.6, r: 0.07 },         // a traffic light
  sign: { tear: 22, hold: 0.4, m: 28, com: 0.6, r: 0.045 },          // the sign of a stop
  plate: { tear: 14, hold: 0.45, m: 20, com: 0.65, r: 0.04 },        // a road sign, the P of a car park, a board on two legs
  park: { tear: 40, hold: 0.28, m: 70, com: 0.5, r: 0.07 },          // the lamp of a park, a promenade, a platform
  flag: { tear: 45, hold: 0.24, m: 60, com: 0.42, r: 0.06 },         // a flagpole
  stub: { tear: 18, hold: 0.5, m: 25, com: 0.42, r: 0.06 },           // a bollard, a low signal of the railway
};
const G = 9.8, MAXLEAN = 0.8, BUMPER = 0.55, SCRAPE = 0.3, BACK = 0.12;   // BUMPER: how high the car strikes (m); SCRAPE: the friction along the metal; BACK: the bounce off a pole that stands
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* where the pole of radius r at (x, z) is in the body of car c: [the depth, the normal from the pole into the car on
   the map (nx, nz), the point of the body (px, pz)]; null — clear of it. The face is the one the pole came in by */
export function poleInCar(c, x, z, r) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c), [lx, lz] = toLocal(c, x, z), off = lz - B.off;
  const front = S.x1 + r - lx, rear = lx - S.x0 + r, right = B.hw + r - off, left = off + B.hw + r;
  if (front <= 0 || rear <= 0 || right <= 0 || left <= 0) return null;
  // how the body goes at that point, forward and to the right: the face entered last is the one that struck it
  const u = (c.v || 0) + (c.r || 0) * lz, w = -(c.vl || 0) - (c.r || 0) * lx;
  const tu = Math.abs(u) > 0.2 ? (u > 0 ? front : rear) / Math.abs(u) : Infinity, tw = Math.abs(w) > 0.2 ? (w > 0 ? right : left) / Math.abs(w) : Infinity;
  const near = Math.min(front, rear, right, left);
  let d = near, a = 0, b = 0;   // the normal into the car, forward and to the right
  if (Math.min(tu, tw) < 0.15) { if (tu <= tw) { a = u > 0 ? -1 : 1; d = u > 0 ? front : rear; } else { b = w > 0 ? -1 : 1; d = w > 0 ? right : left; } }
  else if (near === front) a = -1; else if (near === rear) a = 1; else if (near === right) b = -1; else b = 1;
  const px = clamp(lx, S.x0, S.x1), pz = clamp(lz, B.off - B.hw, B.off + B.hw), [ox, oz] = toWorld(c, 0, 0), [qx, qz] = toWorld(c, a, b);
  return [d, qx - ox, qz - oz, ...toWorld(c, a ? (a < 0 ? S.x1 : S.x0) : px, b ? (b < 0 ? B.off + B.hw : B.off - B.hw) : pz)];
}
/* the car c strikes a pole with the energy `left` (kJ) still in its foot (Infinity: nothing breaks it) at the point (px, pz),
   the normal (nx, nz) from the pole into the car. The car takes the knock. Returns { k: the speed into the pole,
   e: the energy it took (kJ), torn, v: the speed the car goes on with into where it stood }; null — it does not go into it.
   light: only a knock that breaks it is given to the car (a fence that holds is a wall: fence-break.mjs) */
export function strikePole(c, px, pz, nx, nz, left, light = false) {
  const S = CAR_SPEC[c.kind], m = ladenMass(c), K = S.wb * S.wb * S.cg * (1 - S.cg);
  const [ux, uz, r] = carVel(c), ax = px - c.x, az = pz - c.z, vx = ux + r * az, vz = uz - r * ax;   // of the body at that point, on the map
  const vn = vx * nx + vz * nz; if (vn > -0.05) return null;
  const rn = az * nx - ax * nz, w = 1 / (1 + rn * rn / K);   // the share of the car's mass at that point
  const have = 0.5 * m * w * vn * vn / 1000, torn = have > left, on = torn ? Math.sqrt((have - left) / have) * -vn : 0;
  if (light && !torn) return { k: -vn, e: have, torn, v: 0 };
  const back = torn ? 0 : -vn > 0.5 ? BACK : 0, jn = (-vn - on) * (1 + back) * w;   // the impulse over the car's mass
  const tx = -nz, tz = nx, rt = az * tx - ax * tz, jt = clamp(-(vx * tx + vz * tz) / (1 + rt * rt / K), -SCRAPE * jn, SCRAPE * jn);
  applyImpulse(c, [jn * nx + jt * tx, jn * nz + jt * tz, (jn * rn + jt * rt) / K]);
  return { k: -vn, e: torn ? left : have, torn, v: on };
}

/* one pole, struck: standing bent ('lean'), coming down about its foot ('hinge'), broken off ('free'), lying ('lie').
   The pose: th off the upright towards (fx, fz), the foot moved by (ox, oy, oz) */
export class Fall {
  constructor(kind, h) {
    Object.assign(this, { K: POLE_KINDS[kind], h, mode: 'stand', took: 0, bx: 0, bz: 0, th: 0, fx: 1, fz: 0, ox: 0, oy: 0, oz: 0, w: 0, t: 0, shake: 0, still: 0, thud: 0 });
  }
  get left() { return this.K.tear - this.took; }   // kJ its foot still holds
  get down() { return this.mode !== 'stand' && this.mode !== 'lean'; }
  // struck towards (dx, dz) by e kJ without breaking off: the foot bends
  bend(dx, dz, e) {
    if (this.down) return;
    const { K } = this, was = Math.hypot(this.bx, this.bz); this.took = Math.min(K.tear, this.took + e);
    const b = MAXLEAN * e / K.tear; this.bx += dx * b; this.bz += dz * b;
    const th = Math.min(MAXLEAN, Math.hypot(this.bx, this.bz)), l = Math.hypot(this.bx, this.bz) || 1;
    if (th > 1e-4) { this.fx = this.bx / l; this.fz = this.bz / l; }
    this.th0 = th; this.t = 0;
    if (th > K.hold) { this.mode = 'hinge'; this.w = 0.12 + 0.9 * Math.max(0, th - was); this.th = Math.max(this.th, K.hold, Math.min(th, 0.45)); }
    else { this.mode = 'lean'; this.shake = Math.min(0.05, 0.012 + 0.4 * b) * Math.min(1, 5 / this.h + 0.3); this.th = th; }
  }
  // its foot broken off by a bumper going on at v towards (dx, dz): a free rod struck near its lower end
  tear(dx, dz, v) {
    if (this.down) return;
    const { K, h } = this, th = Math.min(0.5, Math.hypot(this.bx, this.bz)); this.took = K.tear;
    const n = th > 1e-3 ? [Math.sin(th) * this.bx / Math.hypot(this.bx, this.bz), Math.cos(th), Math.sin(th) * this.bz / Math.hypot(this.bx, this.bz)] : [0, 1, 0];
    const a = K.com * h, I = h * h / 12, s = BUMPER - a, q = (v > 14 ? 14 + 0.2 * (v - 14) : v) / (1 + s * s / I);
    this.mode = 'free'; this.fx = dx; this.fz = dz;
    this.n = n; this.c = [n[0] * a, n[1] * a, n[2] * a];
    this.v = [dx * q, 0, dz * q]; this.o = cross([n[0] * s, n[1] * s, n[2] * s], this.v).map(x => x / I);
    this.t = 0; this.still = 0; this.pose();
  }
  pose() {   // the free rod as th, (fx, fz) and the foot
    const { n, c } = this, a = this.K.com * this.h, q = Math.hypot(n[0], n[2]);
    this.th = Math.acos(clamp(n[1], -1, 1)); if (q > 1e-3) { this.fx = n[0] / q; this.fz = n[2] / q; }
    this.ox = c[0] - n[0] * a; this.oy = c[1] - n[1] * a; this.oz = c[2] - n[2] * a;
  }
  // an impulse (per kg of the rod) at s metres from its centre of mass towards the tip
  push(s, jx, jy, jz) {
    const { n, v, o } = this, I = this.h * this.h / 12; v[0] += jx; v[1] += jy; v[2] += jz;
    const k = cross([n[0] * s, n[1] * s, n[2] * s], [jx, jy, jz]); for (let i = 0; i < 3; i++) o[i] += k[i] / I;
  }
  velAt(s) { const { n, v, o } = this, k = cross(o, [n[0] * s, n[1] * s, n[2] * s]); return [v[0] + k[0], v[1] + k[1], v[2] + k[2]]; }
  // the rod out of what it met at s by the depth d along (x, y, z): moved and turned as an impulse there would
  shift(s, x, y, z, d) {
    const { n, c } = this, I = this.h * this.h / 12, p = [n[0] * s, n[1] * s, n[2] * s], k = cross(p, [x, y, z]), w = 1 + (k[0] * k[0] + k[1] * k[1] + k[2] * k[2]) / I, j = d / w;
    c[0] += x * j; c[1] += y * j; c[2] += z * j; const t = cross([k[0] * j / I, k[1] * j / I, k[2] * j / I], n); norm(n, t);
  }
  // it met something at s whose face looks along (x, y, z) and goes at (ux, uy, uz): the speeds into it stopped, the slide rubbed
  meet(s, x, y, z, ux, uy, uz, e, mu) {
    const { n } = this, I = this.h * this.h / 12, u = this.velAt(s), rx = u[0] - ux, ry = u[1] - uy, rz = u[2] - uz, vn = rx * x + ry * y + rz * z;
    if (vn >= 0) return 0;
    const p = [n[0] * s, n[1] * s, n[2] * s], inv = (a, b, c) => { const k = cross(p, [a, b, c]); return 1 + (k[0] * k[0] + k[1] * k[1] + k[2] * k[2]) / I; };
    const jn = -(1 + (vn < -1 ? e : 0)) * vn / inv(x, y, z); this.push(s, x * jn, y * jn, z * jn);
    const tx = rx - vn * x, ty = ry - vn * y, tz = rz - vn * z, tl = Math.hypot(tx, ty, tz);
    if (tl > 1e-4) { const j = Math.min(mu * jn, tl / inv(tx / tl, ty / tl, tz / tl)); this.push(s, -tx / tl * j, -ty / tl * j, -tz / tl * j); }
    return -vn;
  }
  /* dt on. env: { house(x, z), cars: [{ c, vx, vz, y }] — the cars near, their speed on the map and their height over
     the ground of the foot; x, z — where the foot stood }. Returns the speed of a blow on the ground this step (0: none) */
  step(dt, env) {
    this.t += dt;
    const { K, h } = this;
    if (this.mode === 'lean') {   // bent, it shakes and stands still again
      const f = 2 * Math.PI * Math.min(5, 11 / h), a = this.shake * Math.exp(-1.7 * this.t); this.th = Math.max(0, this.th0 + a * Math.sin(f * this.t));
      if (a < 5e-4) { this.th = this.th0; this.shake = 0; }
      return 0;
    }
    if (this.mode === 'hinge') {
      const flat = Math.PI / 2 - 0.02;
      this.w += 1.5 * G / h * (Math.sin(this.th) - 0.75 * Math.sin(K.hold) * Math.cos(this.th)) * dt; this.th += this.w * dt;
      let blow = 0;
      if (this.th >= flat) { this.th = flat; blow = this.w * h * 0.6; this.w = this.w > 0.3 ? -0.16 * this.w : 0; if (!this.w) this.mode = 'lie'; }
      this.oy = K.r * Math.sin(this.th);
      return blow > 1.2 ? blow : 0;
    }
    if (this.mode !== 'free') return 0;
    let blow = 0;
    const N = Math.max(1, Math.ceil(dt * 240)), q = dt / N, a = K.com * h, { n, c, v, o } = this;
    for (let i = 0; i < N; i++) {
      v[1] -= G * q;
      for (let k = 0; k < 3; k++) c[k] += v[k] * q;
      norm(n, cross(o, n).map(x => x * q)); const on = o[0] * n[0] + o[1] * n[1] + o[2] * n[2]; for (let k = 0; k < 3; k++) o[k] = (o[k] - on * n[k]) * (1 - 0.25 * q);
      // the car: the point of the rod deepest in its lower body or its cabin
      for (const o of env.cars || []) this.meetCar(o, env);
      for (const s of [-a, h - a]) {   // its two ends: on the ground, against a house
        const y = c[1] + n[1] * s, r = K.r;
        if (y < r) { this.shift(s, 0, 1, 0, (r - y) * 0.6); const k = this.meet(s, 0, 1, 0, 0, 0, 0, 0.18, 0.65); if (k > blow) blow = k; }
        const x = env.x + c[0] + n[0] * s, z = env.z + c[2] + n[2] * s, u = this.velAt(s), l = Math.hypot(u[0], u[2]);
        if (l > 0.3 && env.house && env.house(x, z)) { const k = this.meet(s, -u[0] / l, 0, -u[2] / l, 0, 0, 0, 0.15, 0.2); c[0] -= u[0] * q; c[2] -= u[2] * q; if (k > blow) blow = k; }
      }
    }
    const slow = Math.hypot(...v) < 0.25 && Math.hypot(...o) < 0.12 && c[1] < 0.5 + K.r;
    this.still = slow ? this.still + dt : 0; if (this.still > 0.4 || this.t > 12) this.mode = 'lie';
    this.pose();
    return blow > 1.2 ? blow : 0;
  }
  meetCar({ c: car, vx, vz, y }, env) {
    const S = CAR_SPEC[car.kind], { n, c, h, K } = this, a = K.com * h; if (h < 1.2) return;   // a bollard goes under the car: pushed before it, it slid on for 80 m
    if (Math.hypot(env.x + c[0] - car.x, env.z + c[2] - car.z) > h + 3) return;
    const L = S.x1 - S.x0, r = K.r, boxes = [[S.x0, S.x1, S.hw, 0.3, S.belt]]; if (!S.saddle) boxes.push([S.x0 + 0.12 * L, S.x1 - 0.32 * L, S.hw * 0.85, S.belt - 0.1, S.h]);
    let best = 0, bs = 0, bn = null;
    for (let s = -a; s <= h - a; s += 0.2) {
      const py = c[1] + n[1] * s - y; if (py > S.h + r || py < 0.2) continue;
      const [lx, lz] = toLocal(car, env.x + c[0] + n[0] * s, env.z + c[2] + n[2] * s);
      for (const [x0, x1, hw, y0, y1] of boxes) {
        const up = y1 + r - py, f = x1 + r - lx, b = lx - x0 + r, R = hw + r - lz, l = lz + hw + r; if (up <= 0 || py < y0 - r || f <= 0 || b <= 0 || R <= 0 || l <= 0) continue;
        const cab = y0 > 0.5, d = cab ? Math.min(up, R, l) : Math.min(up, f, b, R, l); if (d <= best) continue;   // the sloped glass of the cabin throws it up
        best = d; bs = s; bn = d === up ? [0, 1, 0] : d === R ? [0, 1] : d === l ? [0, -1] : d === f ? [1, 0] : [-1, 0];
      }
    }
    if (!bn) return;
    // on top the sheet is crowned: the pole slides off to the side it lies on, and back
    const top = bn.length === 3; if (top) { this.side ||= toLocal(car, env.x + c[0], env.z + c[2])[1] < 0 ? -1 : 1; bn = [-0.15, 0.4 * this.side]; }
    const [ox, oz] = toWorld(car, 0, 0), [qx, qz] = toWorld(car, bn[0], bn[1]), l = top ? Math.hypot(1, bn[0], bn[1]) : 1, x = (qx - ox) / l, z = (qz - oz) / l, Y = top ? 1 / l : 0;
    this.shift(bs, x, Y, z, Math.min(0.12, best * 0.5)); const k = this.meet(bs, x, Y, z, vx, 0, vz, 0.12, Y ? 0.05 : 0.3);   // the painted sheet is slippery: the car goes out from under it
    if (k > 1.5) this.onCar = Math.max(this.onCar || 0, k);
  }
  /* how high a wheel of radius R rolls over the lying pole at (x, z) (relative to where its foot stood): 0 — beside it */
  bump(x, z, R) {
    if (this.mode !== 'lie' || this.oy > 0.4) return 0;
    const L = this.h * Math.sin(this.th), t = (x - this.ox) * this.fx + (z - this.oz) * this.fz; if (t < 0 || t > L) return 0;
    const d = Math.abs((x - this.ox) * -this.fz + (z - this.oz) * this.fx), r = this.K.r * (1 - 0.4 * t / L), q = (R + r) ** 2 - d * d;
    return q > 0 ? Math.max(0, r + Math.sqrt(q) - R) : 0;
  }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norm(n, d) { n[0] += d[0]; n[1] += d[1]; n[2] += d[2]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
