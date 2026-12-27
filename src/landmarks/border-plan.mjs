/* ---------- the edge of the map: the city is closed, a quarantine post on the road out ----------
   Shared by the page (src/landmarks/border.js, src/game/border.js), the game server (server/world.mjs, server/border.mjs)
   and the shader of the fog (src/render/edge-fog.mjs). The first piece of it, a trial: the way out along 18. novembra iela
   in the east, where the street leaves the square of the city at (3500, −1114). Nothing of it stands there in reality.

   The frame of the post: u along the road out of the city, v to the right of who drives out, metres from the middle of the
   road on the line O. Up to the line anybody may go; behind it a warning comes first, then a marksman shoots
   (server/border.mjs). The buses of the timetable drive on through, some 250 a day: both lanes stay open for them between
   the blocks, the booms rise before them (src/landmarks/border.js boomTick). */
import { bboxOf, rect } from '../buildings/warehouses.mjs';

const O = [3460, -1095.6], U = [0.90638, -0.42245], V = [0.42245, 0.90638];
const bdAt = (u, v) => [O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v];
const bdUV = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * V[0] + (z - O[1]) * V[1]];

/* The line, from the north to the south: straight across the road, then along the edge of the map. Its ends turn out to
   the edge. WALKWAY: where the footpath beside the road goes through the fence, [v, half the gap] */
const ROAD_HALF = 5.5, WALKWAY = [-14.4, 1.3], SPAN = 18;
const LINE = [[3457, -1300], [3457, -1160], bdAt(0, -SPAN), bdAt(0, SPAN), [3460, -1040], [3458, -948]];
const Z0 = LINE[0][1], Z1 = LINE[LINE.length - 1][1], EDGE = 3500;
function lineX(z) {
  for (let i = 1; i < LINE.length; i++) { const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i]; if (z <= bz) return ax + (bx - ax) * Math.max(0, (z - az) / (bz - az)); }
  return LINE[LINE.length - 1][0];
}
// how far (m) behind the line a point lies; −Infinity where the edge has no post yet
const beyond = (x, z) => z < Z0 || z > Z1 ? -Infinity : x - lineX(z);

/* What stands there: [kind, u, v, half its length along u, half its depth along v, height, how it looks].
   block: a concrete barrier; stack: two of them one over the other; bags: a wall of sandbags; booth; mast: floodlights on a
   pole; flag; board: a sign on two posts; truck; leg: of the watchtower; tent; crate; gen: a generator; hog: a steel hedgehog */
const block = (u, v, along, look = 0) => ['block', u, v, along ? 1.2 : 0.3, along ? 0.3 : 1.2, 0.85, look];
const both = f => [-1, 1].flatMap(f);
const TOWER = { u: 17, v: 12, half: 1.5, floor: 6.4, wall: 7.5, roof: 9.3 };
const BOOM = { v: [0.55, 5], y: 0.98, post: 5.15 };   // an arm over each lane, from the middle to its post
const THINGS = [
  // the middle of the road, in pieces of three; the sides, narrower every few metres
  ...[-62, -46, -30, -14].flatMap((u, k) => [-2.5, 0, 2.5].map((d, i) => block(u + d, 0, true, (k + i) % 2))),
  ...[-54, -38, -22].flatMap(u => both(s => [block(u, s * 5.95, false, 1)])),
  // at the line: the island between the lanes, the blocks that leave a gap for people on foot
  block(-1.4, 0, true, 1), block(2.2, 0, true, 1), ...both(s => [['block', 0, s * 7.35, 0.3, 0.75, 0.85, 1]]),
  // two nests of sandbags before it
  ...both(s => [['bags', -14.2, s * 10.2, 0.32, 1.7, 1.1], ['bags', -12.9, s * 8.3, 1.2, 0.32, 1.1], ['bags', -12.9, s * 12.1, 1.2, 0.32, 1.1]]),
  ['booth', -4.2, 9.9, 1.5, 1.2, 2.6], ['flag', -8.2, 12.6, 0.06, 0.06, 8.5], ['flag', -8.2, 14.2, 0.06, 0.06, 8.5],
  ['board', -1.2, -10.6, 0.08, 2.25, 3.3, 'stop'], ...both(s => [['board', -96, s * 7.7, 0.06, 0.75, 3.0, 'ahead']]),
  ...both(s => [['mast', -19, s * 8.2, 0.1, 0.1, 9], ['mast', 9, s * 8.2, 0.1, 0.1, 9]]),
  // behind it
  ['truck', 15.5, -9.6, 3.7, 1.25, 2.9], ['tent', 13, -21.5, 4, 2.5, 2.7], ['tent', 24, -21.5, 4, 2.5, 2.7], ['gen', 9.5, 15.5, 1.1, 0.6, 1.35],
  ['crate', 6.6, -12.6, 0.6, 0.45, 0.6], ['crate', 6.7, -11.5, 0.5, 0.5, 1.1], ['crate', 8.1, -12.4, 0.6, 0.4, 0.6], ['crate', 12.8, 16.4, 0.55, 0.45, 0.6],
  ...both(a => both(b => [['leg', TOWER.u + a * TOWER.half, TOWER.v + b * TOWER.half, 0.12, 0.12, TOWER.floor]])),
  ...both(s => [['hog', 23, s * 6.3, 0.6, 0.6, 1.15], ['hog', 26.5, s * 7.2, 0.6, 0.6, 1.15]]),
  ...[-2.5, 0, 2.5].map(d => ['stack', 34 + d, 0, 1.2, 0.3, 1.7]), ...both(s => [6, 8.45, 10.9].map(v => ['stack', 34, s * v, 0.3, 1.2, 1.7])),
];

// the wire fence along the line, without the road and the footpath: pieces [x, z, x, z] of no more than STEP metres
const FENCE_H = 2.1, STEP = 3;
function fencePieces() {
  const runs = [[[EDGE + 12, Z0], LINE[0], LINE[1], LINE[2], bdAt(0, WALKWAY[0] - WALKWAY[1])], [bdAt(0, WALKWAY[0] + WALKWAY[1]), bdAt(0, -12.7)], [bdAt(0, -8.5), bdAt(0, -8.1)], [bdAt(0, 8.1), LINE[3], LINE[4], LINE[5], [EDGE + 12, Z1]]], out = [];
  for (const r of runs) for (let i = 1; i < r.length; i++) {
    const [ax, az] = r[i - 1], [bx, bz] = r[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP)), P = k => [ax + (bx - ax) * k / n, az + (bz - az) * k / n];
    for (let k = 0; k < n; k++) out.push([...P(k), ...P(k + 1)]);
  }
  return out;
}

/* The wood on both sides, from a little before the line to well behind the edge: [x, z, kind (0 pine, 1 broadleaf, 2 birch,
   3 spruce, 4 shrub), height, radius of the crown], as LM_TREES has them (src/landmarks/core.js) */
const rand = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const GAP = 6.3, FAR = 3556, STUB = [[3498, -1118], [3523, -1077]];   // STUB: a driveway that leaves the road behind the edge
const near = ([ax, az], [bx, bz], x, z) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
// where the wood leaves room: the road, the footpath, the post and what the marksman sees from his tower
function bdNoTree(x, z) {
  if (Math.abs(beyond(x, z)) < 1.1) return true;   // the fence
  const [u, v] = bdUV(x, z); if (u < -98 || u > 140 || Math.abs(v) > 40) return false;
  return Math.abs(v) < 9.5 && (u > -66 || u < -94) || Math.abs(v - WALKWAY[0]) < 3 && u > -20 || u > -22 && u < 42 && v > -27 && v < 20 || near(...STUB, x, z) < 5.5;
}
function forest() {
  const out = []; let no = 0;
  for (let z = Z0 - 24; z < Z1 + 24; z += GAP) for (let x = 3450; x < FAR; x += GAP) {
    const k = no++, px = x + (rand(k, 1) - 0.5) * 5, pz = z + (rand(k, 2) - 0.5) * 5, line = lineX(Math.max(Z0, Math.min(Z1, pz))), q = rand(k, 3);
    if (px < line + 1.4 || px > EDGE + 6 && rand(k, 8) < 0.25 || bdNoTree(px, pz)) continue;
    const kind = q < 0.42 ? 0 : q < 0.76 ? 3 : q < 0.94 ? 2 : 1, h = (kind === 1 ? 12 : 14) + 9 * rand(k, 4);
    out.push([px, pz, kind, h, (kind === 0 ? 2 : kind === 3 ? 2.1 : 2.3) + 0.9 * rand(k, 5)]);
    if (rand(k, 6) < 0.42) { const sx = px + 2.2 + rand(k, 7), sz = pz + 1.6; if (sx > line + 1.4 && !bdNoTree(sx, sz)) out.push([sx, sz, 4, 1.1 + 1.6 * rand(k, 9), 0.8 + 0.9 * rand(k, 10)]); }
  }
  return out;
}

/* All of it over the ground: ground(x, z) the level of the land → { solids, plates, boom, eye }. eye: where the marksman's
   muzzle is */
function borderWorld(ground) {
  const solids = THINGS.map(([k, u, v, a, b, ht, look], no) => {
    const turn = b > a, [cx, cz] = bdAt(u, v), [ux, uz] = turn ? V : U, ha = turn ? b : a, hb = turn ? a : b, ring = rect(cx, cz, ux, uz, ha, hb);
    const base = Math.min(ground(cx, cz), ground(cx + ux * ha, cz + uz * ha), ground(cx - ux * ha, cz - uz * ha));
    return { k, look, no, u, v, cx, cz, ux, uz, ha, hb, ht, ring, bb: bboxOf(ring), base, y: base + ht };
  });
  const T = TOWER, [tx, tz] = bdAt(T.u, T.v), foot = ground(tx, tz), ring = rect(tx, tz, ...U, T.half, T.half), bb = bboxOf(ring);
  const plate = (y0, y1) => ({ ring, bb, top: y1, base: y0, y0: foot + y0, y: foot + y1 });
  const boom = [-1, 1].map(s => { const a = bdAt(0, s * BOOM.v[0]), b = bdAt(0, s * BOOM.post); return { s, a, b, y: Math.max(ground(...a), ground(...b)) + BOOM.y + 0.06 }; });
  return { solids, plates: [plate(T.floor - 0.2, T.wall), plate(T.roof - 0.15, T.roof)], boom, tower: { x: tx, z: tz, foot }, eye: [tx - U[0] * (T.half + 0.35), foot + T.wall + 0.32, tz - U[1] * (T.half + 0.35)] };
}

export { BOOM, FENCE_H, LINE, ROAD_HALF, STEP, THINGS, TOWER, U as BD_U, V as BD_V, WALKWAY, Z0, Z1, bdAt, bdNoTree, bdUV, beyond, borderWorld, fencePieces, forest, lineX };
