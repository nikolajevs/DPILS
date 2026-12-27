/* ---------- the builders' store Depo, Stacijas iela 129K: what stands where ----------
   Shared by the page (src/landmarks/depo.js) and the game server (server/world.mjs). The store itself is a hall of
   src/buildings/shops-plan.mjs; here are its lines and all that stands round it: the canopies of the front, the wall of the
   yard with the name on it, the stacks of blocks, bricks and bags, the racks under their roofs, the garden store.
   Sources: OpenStreetMap (way 233364462, the wall 964033964, the canopies 964033965 and 964033966), street photographs of
   Mapillary 2020–2025, an aerial photograph for the yard, the lidar of the LGIA for the height (10.8 m).

   The frame: u along the front to the east, v from the front into the yard, metres from the south-western corner O of
   the house. The back wall lies on v = 0, the wings of the front on v = −90.2, its middle part on v = −96.5. */
import { bboxOf, rect } from '../buildings/warehouses.mjs';

const O = [-2029.2, -244.2], U = [0.91, 0.4146], V = [-0.4146, 0.91];
const depoAt = (u, v) => [O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v];
const depoUV = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * V[0] + (z - O[1]) * V[1]];
const FRAME = { o: O, u: U, v: V };

const WALL_H = 6;   // the wall of the yard over the floor of the yard
/* What stands there: [kind, u, v, half its length along u, half its depth along v, height, how it looks].
   wall: the white steel wall; post: a post of a canopy or a gate; stack: goods on pallets; shed: a rack under a roof */
const THINGS = [
  ['wall', -0.65, 13.4, 0.13, 13.3, WALL_H], ['wall', 53.8, 26.7, 54.5, 0.13, WALL_H],
  // the racks under roofs in the west of the yard
  ['shed', 9.8, 7.9, 7, 1.25, 4.3, 'pipe'], ['shed', 10.4, 16.4, 7, 1.25, 4.3, 'timber'],
  // along the wall
  ...[[7, 'timber'], [18, 'brown'], [29, 'yellow'], [40, 'yellow'], [51, 'grey'], [62, 'red'], [73, 'red'], [84, 'blue'], [94, 'white']].map(([u, c], i) => ['stack', u, 23.6, 4.6, 1.3, 1.7 + i % 3 * 0.45, c]),
  // the middle row
  ...[[36, 'brown'], [47, 'yellow'], [58, 'white'], [69, 'white'], [80, 'brick'], [90, 'white']].map(([u, c], i) => ['stack', u, 14.6, 4.2, 1.9, 1.6 + (i + 1) % 3 * 0.5, c]),
  // before the garden store: coils of pipe, cartons
  ['stack', 126, 14, 3.4, 2.2, 1.9, 'coil'], ['stack', 135, 14, 3.4, 2.2, 1.7, 'brown'], ['stack', 126, 22.5, 3.4, 1.8, 1.6, 'grey'], ['stack', 135, 22.5, 3.4, 1.8, 2.1, 'blue'],
  // the garden store: racks with small roofs, tables of plants
  ...[8.5, 14, 19.5].flatMap(v => [['shed', 167, v, 5, 0.9, 3.2, 'garden'], ['shed', 181.5, v, 4.4, 0.9, 3.2, 'garden']]),
  ...[9, 14, 19].map((v, i) => ['stack', 154, v, 4, 0.8, 0.95, 'plant']),
  // under the canopy of the front
  ...[[63, 'brown'], [70, 'white'], [77, 'garden'], [84, 'yellow']].map(([u, c]) => ['stack', u, -91.8, 2.6, 0.7, 1.35, c]),
  ...[59, 66, 73, 80, 87].map(u => ['post', u, -96, 0.09, 0.09, 4.4]), ...[156, 162.5, 169].map(u => ['post', u, -96.2, 0.09, 0.09, 4.4]),
  // the gate of the yard
  ['post', 108.3, 23.4, 0.09, 0.09, 3], ['post', 108.3, 14.6, 0.09, 0.09, 3],
  ['post', 144.6, 7.6, 0.09, 0.09, 3], ['post', 144.6, 1.4, 0.09, 0.09, 3]
];
/* The fences of welded mesh, [u, v, u, v]: they stop a body; one looks and shoots through them. Between the posts at
   u = 108.3 (8.6 m) and u = 144.6 (6 m) the gates stand open */
const MESH = [[108.3, 26.6, 108.3, 23.4], [108.3, 14.6, 108.3, 0.3], [144.6, 1.4, 144.6, 0.3], [144.6, 7.6, 144.6, 26.4], [144.6, 26.4, 193, 26.4], [193, 26.4, 193, 0.2]], MESH_H = 3;
const depoFences = () => MESH.map(([a, b, c, d]) => [...depoAt(a, b), ...depoAt(c, d)]);
// where no tree grows: the house, the yard, the pavement before the front
const depoInside = (x, z) => { const [u, v] = depoUV(x, z); return u > -1.5 && u < 195 && v > -104 && v < 30 && !(u < 48 && v < -78) && !(u < 15 && v < -54 - u * 1.6); };
// the line of the wall in citydata.js (OSM way 964033964), which the wall above stands for: pts flat x, z
const onDepoWall = pts => { for (let i = 0; i + 1 < pts.length; i += 2) { const [u, v] = depoUV(pts[i], pts[i + 1]); if (!(u > -3 && u < 110 && v > -1 && v < 29)) return false; } return pts.length > 3; };

/* All of it over the ground: ground(x, z) the level of the land → { base: the level of the yard, solids: { ring, bb, y, ht, … } } */
function depoWorld(ground) {
  const base = ground(...depoAt(50, 10));
  const solids = THINGS.map(([k, u, v, a, b, ht, look], no) => {
    // its long side along (ux, uz), as the walls of the walk want it
    const turn = b > a, [cx, cz] = depoAt(u, v), [ux, uz] = turn ? V : U, ha = turn ? b : a, hb = turn ? a : b, ring = rect(cx, cz, ux, uz, ha, hb);
    const foot = k === 'wall' ? base : Math.max(ground(cx, cz), ground(cx + ux * ha, cz + uz * ha), ground(cx - ux * ha, cz - uz * ha));
    return { k, look, no, u, v, cx, cz, ux, uz, ha, hb, ht, ring, bb: bboxOf(ring), base: foot, y: foot + ht };
  });
  return { base, solids };
}

export { FRAME, MESH, MESH_H, WALL_H, depoAt, depoFences, depoInside, depoUV, depoWorld, onDepoWall };
