/* The rooms behind a window as a drone flies through them (drone-sweep.mjs): the points of a square net at the height of the
   window, STEP metres apart, that can be reached from it through the doorways, up to FAR metres off. Whatever stands higher than that
   (a wall, a wardrobe, the lintel of a low door) parts them. The house does not change, so the net of a window is worked
   out once, for all the games, a few points at a time (grow): the drone hangs before the window meanwhile. */
import { pip } from '../src/buildings/warehouses.mjs';

const STEP = 0.75, FAR = 14, MOST = 260, IN = 0.9;   // STEP: less than a doorway is wide; IN: the first point, metres inside
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function roomsOf(f, w) {
  return w.rooms ||= { f, w, pts: [], at: new Map(), next: 0, done: false };
}
// some more points of the net: at most n of them looked round from. true: it is whole
export function grow(world, under, R, n) {
  const { w, pts, at } = R;
  const put = (a, b) => {
    const x = w.x - w.nx * (IN + a * STEP) - w.nz * b * STEP, z = w.z - w.nz * (IN + a * STEP) + w.nx * b * STEP;
    if (!pip(x, z, R.f.ring) || !under(x, w.y, z)) return -1;
    at.set(a + ',' + b, pts.length); pts.push({ x, z, a, b, by: [] }); return pts.length - 1;
  };
  if (!pts.length && put(0, 0) < 0) R.done = true;
  while (!R.done && n-- > 0) {
    if (R.next >= pts.length) { R.done = true; break; }
    const i = R.next++, p = pts[i];
    for (const [da, db] of SIDES) {
      const a = p.a + da, b = p.b + db; let j = at.get(a + ',' + b);
      if (a < 0 || Math.hypot(a, b) * STEP > FAR || p.by.includes(j) || (j === undefined && pts.length >= MOST)) continue;
      const x = p.x - w.nx * da * STEP - w.nz * db * STEP, z = p.z - w.nz * da * STEP + w.nx * db * STEP;
      if (world.freePath([p.x, w.y, p.z], [(x - p.x) / STEP, 0, (z - p.z) / STEP], STEP + 0.2) < STEP + 0.2) continue;   // 0.2: not with its nose in the wall
      if (j === undefined && (j = put(a, b)) < 0) continue;
      p.by.push(j); if (!pts[j].by.includes(i)) pts[j].by.push(i);
    }
  }
  return R.done;
}
// the shortest way over the net from the point i to the nearest one good(j) says yes to: the numbers of its points; null: none
export function wayTo(R, i, good) {
  const from = new Int32Array(R.pts.length).fill(-1), q = [i]; from[i] = i;
  for (let k = 0; k < q.length; k++) {
    if (good(q[k])) { const o = []; for (let j = q[k]; j !== i; j = from[j]) o.unshift(j); return o; }
    for (const j of R.pts[q[k]].by) if (from[j] < 0) { from[j] = q[k]; q.push(j); }
  }
  return null;
}
