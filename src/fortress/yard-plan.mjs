/* ---------- what stands in the yards and on the squares of the fortress: where, for the page, the bullets and the bots ----------
   The yard of the engineering arsenal has been a museum of technology since 2023: an old RVZ-6 tram, a crane truck on the
   chassis of a ZIL-130, a fire engine on a ZIL-131, a brick well, beds of grass between brick kerbs. On the square behind the Nicholas gate stands a
   horse wrapped in white cloth, "the Ghost of the Fortress"; on the slope before the artillery arsenal, on a round of
   setts, a steel mortar with a pile of its balls; before the doors of the arsenal troughs of juniper and two old guns. Places: OpenStreetMap and the aerial photograph of LGIA, sizes: street
   photographs (Mapillary, 2020–2024, only looked at). Drawn by furnish.js. */
import { lmW } from '../landmarks/frame.mjs';
import { pip } from '../buildings/warehouses.mjs';
import { COURT_DOOR, GALLERY, RAMPS, SOUTH, YARD_WALL, rampWalls, yardWall } from './ramps.mjs';

/* Frames are [x, z, dx, dz] as everywhere in the landmarks: u along (dx, dz), v to the side. YARD: the wing on Aleksandra
   iela, its wall to the yard at v = 18, the yard beyond it. */
const YARD = [-2472.1, -395.1, -0.1440, 0.9896];
const along = (u, v) => [...lmW(YARD, u, v), YARD[2], YARD[3]], across = (u, v) => [...lmW(YARD, u, v), -YARD[3], YARD[2]];
const TRAM = { f: [-2508.75, -338.1, 0.1254, 0.9921], box: [-7, 7, -1.3, 1.3], h: 3.1 };   // on its piece of track (OSM way 981626650), its front to +u, the doors to the yard
const TRUCK = { f: across(35, 22.4), box: [-3.45, 3.45, -1.2, 1.2], h: 2.3 };   // its back to the wall
const WELL = { f: along(30.4, 23.6), r: 0.95, h: 0.8 };
// the beds: [u0, u1, v0, v1] in the frame of the yard, their brick kerb 0.4 m high and 0.3 m wide
const BEDS = [[40, 47.5, 25, 28], [21.5, 27, 24.5, 27.5], [74, 80, 24.5, 27.5]], KERB = { h: 0.42, w: 0.3 };
const FIRE = { f: [...lmW(SOUTH, 65.5, 4.3), -SOUTH[2], -SOUTH[3]], box: [-3.7, 3.45, -1.22, 1.22], h: 2.7 };   // the fire engine by the south wall, its front to the gate
// by the south end of the west wing: a stair in a cage of black steel to the doors of the upper floor, a truck GAZ-66 beside its landing
const WEST = (u, v) => [...lmW(GALLERY.f, u, v), GALLERY.f[2], GALLERY.f[3]], TOWER = { f: WEST(121.2, -21.1), box: [-4.3, 4.3, -2.5, 2.5], h: 6.6 }, GAZ = { f: WEST(113.1, -22.4), box: [-2.8, 2.8, -1.15, 1.15], h: 2.2 };
const HORSE = { f: [-2790.8, -178.6, -0.342, 0.94], box: [-1.5, 1.35, -0.45, 0.45], h: 2.6 };
const MORTAR = { f: [-2729.7, -109.3, 0.17, 0.985], r: 2.3, box: [-0.7, 0.6, -0.45, 0.45], h: 2.1 };

/* Before the doors of the art centre in the court of the artillery arsenal, in its frame: troughs of granite with juniper
   beside the steps, along the terrace of the café and opposite to it [u0, u1, v0, v1], h over the ground; the parapets of the
   ways for a wheelchair behind the troughs, the stands of the two old guns, the steel posts of the canopy */
const { top: [DOOR0, DOOR1], wing: [WING0, WING1] } = COURT_DOOR, FORECOURT = { f: RAMPS[0].f, beds: [[WING0, DOOR0 - 0.05, -27.4, -25.1], [DOOR1 + 0.05, WING1, -27.4, -25.1], [32, 34, -38, -23.4], [85, 87, -38, -23.4]], h: 0.55,
  walls: [[WING0, DOOR0, -23.7, -23.45], [DOOR1, WING1, -23.7, -23.45]], wall: 1, guns: [[52.4, -28.75, -1], [66.9, -28.75, 1]], posts: [57, 62.5].flatMap(u => [-26.8, -24.5, -22.2].map(v => [u, v])) };

/* The straight pieces that stop a body, a bullet and a look: [ax, az, bx, bz, the height over the ground, half the
   thickness, the infill of a fence it is like (src/world/fence-shots.mjs), the height it begins at if not the ground] */
function fortExhibits() {
  const out = [], ring = (f, [u0, u1, v0, v1], h, half, kind) => {
    const P = [[u0 + half, v0 + half], [u1 - half, v0 + half], [u1 - half, v1 - half], [u0 + half, v1 - half]].map(([u, v]) => lmW(f, u, v));
    for (let i = 0; i < 4; i++) out.push([...P[i], ...P[(i + 1) % 4], h, half, kind]);
    const w = (v1 - v0) / 2, m = (v0 + v1) / 2; if (w > 0.9 && h > 1) out.push([...lmW(f, u0 + w, m), ...lmW(f, u1 - w, m), h, w - 0.4, kind]);   // full to the middle: no place for a bot inside the tram
  };
  ring(TRAM.f, TRAM.box, TRAM.h, 0.06, 'steel'); ring(TRUCK.f, TRUCK.box, TRUCK.h, 0.1, 'steel'); ring(FIRE.f, FIRE.box, FIRE.h, 0.1, 'steel'); ring(GAZ.f, GAZ.box, GAZ.h, 0.1, 'steel'); ring(TOWER.f, TOWER.box, TOWER.h, 0.06, 'mesh');
  for (const b of BEDS) ring(YARD, b, KERB.h, KERB.w / 2, 'brick');
  const r = WELL.r * 0.72; ring(WELL.f, [-r, r, -r, r], WELL.h, 0.2, 'brick');
  const F = FORECOURT; for (const b of F.beds) ring(F.f, b, F.h, 0.15, 'stone'); for (const b of F.walls) out.push([...lmW(F.f, b[0], (b[2] + b[3]) / 2), ...lmW(F.f, b[1], (b[2] + b[3]) / 2), F.wall, 0.12, 'concrete']);
  for (const [u, v] of F.guns) out.push([...lmW(F.f, u - 0.6, v), ...lmW(F.f, u + 0.6, v), 1, 0.25, 'concrete']); for (const [u, v] of F.posts) out.push([...lmW(F.f, u - 0.05, v), ...lmW(F.f, u + 0.05, v), 4.2, 0.08, 'steel']);
  ring(HORSE.f, HORSE.box, HORSE.h, 0.2, 'plaster'); ring(MORTAR.f, MORTAR.box, MORTAR.h, 0.2, 'stone');
  return out;
}
// the paved yard of the museum, between the wings of the arsenal and the wall in the south: no tree stands there
const COURT = [[18.9, -43], [18.5, -18.7], [118, -18.2]].flatMap(([u, v]) => lmW(GALLERY.f, u, v)).concat(lmW(SOUTH, YARD_WALL.end, 0), lmW(SOUTH, 0, 0)), inCourt = (x, z) => pip(x, z, COURT);
// all of them, with the ramps of the arsenals and the south wall of the yard
const fortYardWalls = () => [...fortExhibits(), ...RAMPS.flatMap(rampWalls), ...yardWall()];

export { BEDS, FIRE, FORECOURT, GAZ, HORSE, KERB, MORTAR, TOWER, TRAM, TRUCK, WELL, YARD, fortExhibits, fortYardWalls, inCourt };
