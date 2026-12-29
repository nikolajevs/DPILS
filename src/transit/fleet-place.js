import { routeAt } from './route-match.js';
import { fleetAdd } from './fleet.js';

/* ---------- a vehicle on its line ----------
   Every section stands on the real places of its wheels: a body on two bogies or axles goes through two points of the
   line, one behind the other, so its nose hangs out of a bend as it does in life. A section on one bogie hangs on the
   joint with its neighbour; the middle one of a tram stands on its own bogie and carries both ends. The pitch comes from the
   heights under the wheels.
   placeVehicle(car, R, does, row, up, dir): car — of FLEET (fleet.mjs), R — the line (route-match.js), does — { s (its
   nose along the line), v, doors, brake, leaves, comes } (transit.js tripDoes), row — of the boards, up(x, z, dx, dz) — the
   height of the road or the rails there, dir — −1: it goes towards smaller s.
   Returns its sections: { x, y, z, fx, fz (the way it looks), L }, the same objects at every call. */
const O = [0, 0, 0, 0], O2 = [0, 0, 0, 0], OUT = [], SEC = Array.from({ length: 3 }, () => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, yaw: 0, L: 0, k: '', run: 0, turn: 0 }));
const at = (R, s, up, dir) => { routeAt(R, s, O); const l = (Math.hypot(O[2], O[3]) || 1) * dir, dx = O[2] / l, dz = O[3] / l; return [O[0], up(O[0], O[1], dx, dz), O[1], dx, dz]; };
const MIDDLE = [1, 0, 2];   // a tram of three: the middle one stands first, the other two hang on it
const wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
// q looks from b to a, its middle m metres ahead of a
function lay(q, a, b, m) {
  const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], l = Math.hypot(x, y, z) || 1;
  q.fx = x / l; q.fy = y / l; q.fz = z / l; q.x = a[0] + q.fx * m; q.y = a[1] + q.fy * m; q.z = a[2] + q.fz * m; q.yaw = Math.atan2(q.fx, q.fz);
}
const along = (q, m) => [q.x + q.fx * m, q.y + q.fy * m, q.z + q.fz * m];
function placeVehicle(car, R, does, row, up, dir = 1) {
  const { secs, steer } = car.kind, n = secs.length; let front = does.s, mid = -1; OUT.length = 0;
  if (n === 3 && secs[1][2].length === 1) mid = 1;
  for (let i = 0; i < n; i++) { const [k, L, ax, gap] = secs[i], q = SEC[i]; q.k = k; q.L = L; q.gap = gap; q.s = front; q.ax = ax; q.turn = 0; q.run = does.s * dir; front -= (L + gap) * dir; OUT.push(q); }
  for (let j = 0; j < n; j++) {
    const i = mid < 0 ? j : MIDDLE[j], q = SEC[i], [a0, a1] = q.ax, P = at(R, q.s - a0 * dir, up, dir);
    if (a1 !== undefined) {
      const B = at(R, q.s - a1 * dir, up, dir); lay(q, P, B, a0 - q.L / 2);
      if (steer) q.turn = Math.max(-0.75, Math.min(0.75, wrap(Math.atan2(P[3], P[4]) - q.yaw)));
    } else if (i === mid) { const A = at(R, q.s - (a0 - 1) * dir, up, dir), B = at(R, q.s - (a0 + 1) * dir, up, dir); lay(q, A, B, a0 - 1 - q.L / 2); }
    else {   // hangs on its neighbour: the one ahead of it, or, before the middle, the one behind
      const back = i < mid, o = SEC[back ? i + 1 : i - 1], g = (back ? q.gap : o.gap) / 2, J = along(o, back ? o.L / 2 + g : -o.L / 2 - g);
      if (back) lay(q, P, J, a0 - q.L / 2); else { lay(q, J, P, -g - q.L / 2); }
      q.turn = wrap(o.yaw - q.yaw);
    }
  }
  // where it is about to go: by the line a little ahead of its nose and behind it
  routeAt(R, does.s + 15 * dir, O); routeAt(R, does.s - 8 * dir, O2);
  const bend = steer ? wrap(Math.atan2(O[2], O[3]) - Math.atan2(O2[2], O2[3])) : 0;
  const lamps = (does.brake ? 1 : 0) + (does.leaves || bend > 0.6 ? 4 : does.comes || bend < -0.6 ? 2 : 0);
  for (let i = 0; i < n; i++) {
    // a car that runs backwards (the last one of a diesel train: its cab is the tail): turned round, its wheels the other way
    const q = SEC[i], f = secs[i][4] ? -1 : 1, pitch = Math.asin(Math.max(-1, Math.min(1, q.fy)));
    fleetAdd(q.k, q.x, q.y, q.z, f < 0 ? q.yaw + Math.PI : q.yaw, pitch * f, { run: q.run * f, doors: does.doors, turn: q.turn, livery: car.livery, row, no: i ? car.trail : car.no, lamps: lamps + (i ? 8 : 0) + (i < n - 1 ? 16 : 0), seed: (car.seed + i * 0.37) % 1 });
  }
  return OUT;
}
export { placeVehicle };
