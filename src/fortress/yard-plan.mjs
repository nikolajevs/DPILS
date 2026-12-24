/* ---------- what stands in the yards and on the squares of the fortress: where, for the page, the bullets and the bots ----------
   The yard of the engineering arsenal has been a museum of technology since 2023: an old RVZ-6 tram, a crane truck on the
   chassis of a ZIL-130, a brick well, beds of grass between brick kerbs. On the square behind the Nicholas gate stands a
   horse wrapped in white cloth, "the Ghost of the Fortress"; on the slope before the artillery arsenal, on a round of
   setts, a steel mortar with a pile of its balls. Places: OpenStreetMap and the aerial photograph of LGIA, sizes: street
   photographs (Mapillary, 2020–2024, only looked at). Drawn by furnish.js. */
import { lmW } from '../landmarks/frame.mjs';

/* Frames are [x, z, dx, dz] as everywhere in the landmarks: u along (dx, dz), v to the side. YARD: the wing on Aleksandra
   iela, its wall to the yard at v = 18, the yard beyond it. */
const YARD = [-2472.1, -395.1, -0.1440, 0.9896];
const along = (u, v) => [...lmW(YARD, u, v), YARD[2], YARD[3]], across = (u, v) => [...lmW(YARD, u, v), -YARD[3], YARD[2]];
const TRAM = { f: [-2508.75, -338.1, 0.1254, 0.9921], box: [-7, 7, -1.3, 1.3], h: 3.1 };   // on its piece of track (OSM way 981626650), its front to +u, the doors to the yard
const TRUCK = { f: across(35, 22.4), box: [-3.45, 3.45, -1.2, 1.2], h: 2.3 };   // its back to the wall
const WELL = { f: along(30.4, 23.6), r: 0.95, h: 0.8 };
// the beds: [u0, u1, v0, v1] in the frame of the yard, their brick kerb 0.4 m high and 0.3 m wide
const BEDS = [[40, 47.5, 25, 28], [21.5, 27, 24.5, 27.5], [74, 80, 24.5, 27.5]], KERB = { h: 0.42, w: 0.3 };
const HORSE = { f: [-2790.8, -178.6, -0.342, 0.94], box: [-1.5, 1.35, -0.45, 0.45], h: 2.6 };
const MORTAR = { f: [-2729.7, -109.3, 0.17, 0.985], r: 2.3, box: [-0.7, 0.6, -0.45, 0.45], h: 2.1 };

/* The straight pieces that stop a body, a bullet and a look: [ax, az, bx, bz, the height over the ground, half the
   thickness, the infill of a fence it is like (src/world/fence-shots.mjs)] */
function fortYardWalls() {
  const out = [], ring = (f, [u0, u1, v0, v1], h, half, kind) => {
    const P = [[u0 + half, v0 + half], [u1 - half, v0 + half], [u1 - half, v1 - half], [u0 + half, v1 - half]].map(([u, v]) => lmW(f, u, v));
    for (let i = 0; i < 4; i++) out.push([...P[i], ...P[(i + 1) % 4], h, half, kind]);
  };
  ring(TRAM.f, TRAM.box, TRAM.h, 0.06, 'steel'); ring(TRUCK.f, TRUCK.box, TRUCK.h, 0.1, 'steel');
  for (const b of BEDS) ring(YARD, b, KERB.h, KERB.w / 2, 'brick');
  const r = WELL.r * 0.72; ring(WELL.f, [-r, r, -r, r], WELL.h, 0.2, 'brick');
  ring(HORSE.f, HORSE.box, HORSE.h, 0.2, 'plaster'); ring(MORTAR.f, MORTAR.box, MORTAR.h, 0.2, 'stone');
  return out;
}

export { BEDS, HORSE, KERB, MORTAR, TRAM, TRUCK, WELL, YARD, fortYardWalls };
