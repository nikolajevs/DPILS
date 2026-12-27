/* ---------- the builders' store K SENUKAI, Kraujas iela 2: what stands where ----------
   Shared by the page (src/landmarks/ksenukai.js) and the game server (server/world.mjs). The store itself is a hall of
   src/buildings/shops-plan.mjs; here are its lines and the yard that runs round it on three sides behind a high wall:
   the wall, the band of panels over it, the roofs of the yard, the racks and the pallets.
   Sources: OpenStreetMap (way 233365477, the walls 837632380 and 837632381, the roof 233365476), street photographs of
   Mapillary 2020–2025, two photographs of the entrance from the owner.

   The frame: u along the front to the east, v out to the car park, metres from the western corner O of the front. The
   front lies on v = 0, the back of the hall on v = −77.9, the back wall of the yard on v = −97.8. */
import { bboxOf, rect } from '../buildings/warehouses.mjs';

const O = [-2093.9, 137.4], U = [0.9197, 0.3927], V = [-0.3927, 0.9197];
const ksAt = (u, v) => [O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v];
const ksUV = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * V[0] + (z - O[1]) * V[1]];
const KS_FRAME = { o: O, u: U, v: V };

const W = 126.5, BACK = -97.8, STRIP = -89.9;   // the yard: its width, its back wall, the edge of the roof along it
const WALL_H = 4.9, BAND = 6.05, TOP = 8.6, ROOF = 8.15;   // the wall, the gap over it up to the band, the top of the band, the roofs
const HALL = [8.69, 118.7, -77.9];              // the hall: from u, to u, its back
/* The drum of the entrance: a circle of the radius R round (u, v); at the ground it has three flat sides, the doors in the
   two slanting ones. FACETS: its corners from the east to the west */
const DRUM = { u: 88.95, v: -0.22, r: 5.05 }, FACETS = [[93.9, 0], [93.8, 1.2], [91.2, 4.3], [86.7, 4.3], [84.1, 1.2], [84.05, 0]];
const DOORS = [[85.4, 2.75], [92.5, 2.75]];     // the middles of the two slanting sides
/* The outline of the hall in decimetres as citydata.js has it (the first corner, then the steps): the corners of the drum of
   the cadastre are too short for a door, three flat sides stand for them (houses.mjs buildingRecords) */
function ksOutline() {
  const P = [[-1984.7, 184], ...FACETS.map(p => ksAt(...p)), [-2085.9, 140.8], [-2058.6, 76.8], [-2048, 72.4], [-1959.3, 110.2], [-1957.3, 119.6]].map(p => p.map(q => Math.round(q * 10)));
  return P.flatMap(([x, z], i) => i ? [x - P[i - 1][0], z - P[i - 1][1]] : [x, z]);
}

/* What stands there: [kind, u, v, half its length along u, half its depth along v, height, how it looks], as in depo-plan.mjs.
   wall: the wall of the yard; rack: a high rack; stack: goods on pallets; cart: the shelter of the trolleys; post: a flag pole */
const THINGS = [
  ['wall', 0, BACK / 2, 0.13, -BACK / 2, WALL_H], ['wall', W / 2, BACK, W / 2 + 0.13, 0.13, WALL_H], ['wall', W, BACK / 2, 0.13, -BACK / 2, WALL_H],
  ['wall', 2.2, -0.13, 2.2, 0.13, WALL_H], ['wall', 125.6, -0.13, 1, 0.13, WALL_H],
  // the racks under the roof along the back
  ...['timber', 'pipe', 'board', 'timber', 'sacks', 'board', 'pipe'].map((c, i) => ['rack', 17 + i * 15.6, -95.6, 6.6, 1.1, 4.4, c]),
  // the pallets along the back of the hall
  ...['brick', 'grey', 'white', 'grey', 'brick', 'yellow'].map((c, i) => ['stack', 34 + i * 12.6, -80.1, 4.2, 1.0, 1.5 + i % 3 * 0.4, c]),
  // the eastern yard, its western half free
  ...['grey', 'white', 'red', 'brown', 'grey'].map((c, i) => ['stack', 125.3, -14 - i * 13, 0.95, 4.6, 1.5 + i % 2 * 0.5, c]),
  // before the glass of the front: the garden goods of the season; the trolleys beside the drum
  ...['plant', 'garden', 'garden', 'white', 'plant', 'garden', 'white', 'garden', 'garden', 'plant'].map((c, i) => ['stack', 42.8 + i * 4.1, 1.7, 1.85, 0.55, c === 'plant' ? 0.95 : 1.2 + i % 3 * 0.15, c]),
  ['cart', 97.9, 2.5, 2.6, 1.1, 2.25],
  // the flags by the way in
  ...[0, 1, 2, 3, 4, 5].map(i => ['post', -7.6 - i * 0.5, 45 - i * 3.4, 0.07, 0.07, 8.5]),
];
/* What hangs over the yard, [u0, u1, v0, v1, from, to] over its level: the bands of panels, the roofs, the canopy in the east */
const OVER = [
  [-0.13, 0.13, BACK, 0, BAND, TOP], [0, W, BACK - 0.13, BACK + 0.13, BAND, TOP], [W - 0.13, W + 0.13, BACK, STRIP, BAND, TOP], [0, HALL[0], -0.26, 0, BAND, TOP],
  [0.13, HALL[0], STRIP, -0.26, ROOF - 0.25, ROOF], [0.13, W - 0.13, BACK + 0.13, STRIP, ROOF - 0.25, ROOF], [HALL[1], W, -24, 0, WALL_H, WALL_H + 0.3],
];
// where no tree grows and no car is parked: the hall, the yard, the pavement before the front
const ksInside = (x, z) => { const [u, v] = ksUV(x, z); return u > -2 && u < W + 2 && v > BACK - 2 && v < 8; };
// the lines of the walls in citydata.js (OSM), which the walls above stand for: pts flat x, z
const onKsWall = pts => {
  for (let i = 0; i + 1 < pts.length; i += 2) { const [u, v] = ksUV(pts[i], pts[i + 1]); if (!(v > -91 && v < 1 && (Math.abs(u) < 1 || Math.abs(u - W) < 1 || Math.abs(v) < 1 && (u < 10 || u > 117)))) return false; }
  return pts.length > 3;
};

/* All of it over the ground: ground(x, z) the level of the land → { base: the level of the yard, solids, plates } */
function ksWorld(ground) {
  const base = ground(...ksAt(6, -20));
  const solids = THINGS.map(([k, u, v, a, b, ht, look], no) => {
    const turn = b > a, [cx, cz] = ksAt(u, v), [ux, uz] = turn ? V : U, ha = turn ? b : a, hb = turn ? a : b, ring = rect(cx, cz, ux, uz, ha, hb);
    const foot = k === 'wall' ? base : Math.max(ground(cx, cz), ground(cx + ux * ha, cz + uz * ha), ground(cx - ux * ha, cz - uz * ha));
    return { k, look, no, u, v, cx, cz, ux, uz, ha, hb, ht, ring, bb: bboxOf(ring), base: foot, y: foot + ht };
  });
  const plates = OVER.map(([u0, u1, v0, v1, y0, y1]) => { const ring = rect(...ksAt((u0 + u1) / 2, (v0 + v1) / 2), ...U, (u1 - u0) / 2, (v1 - v0) / 2); return { ring, bb: bboxOf(ring), top: y1, base: y0, y0: base + y0, y: base + y1 }; });
  return { base, solids, plates };
}

export { BACK, BAND, DOORS, DRUM, FACETS, HALL, KS_FRAME, ROOF, STRIP, TOP, W, WALL_H, ksAt, ksInside, ksOutline, ksUV, ksWorld, onKsWall };
