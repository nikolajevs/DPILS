import { HX, HY } from '../core/env.js';
import { laySheets } from './road-sheets.mjs';
import { TERR, terrainH, walkLift } from './terrain.js';
import { walkH } from './walkgrid.js';

/* The carriageway as a height field, like groundSurf for the grass. The asphalt is densified to 0.15 m of the heights
   while the ground layers sag under them on a crest by up to 0.35 m, and the asphalt writes no depth: a skirt footed on
   the drawn ground beside a carriageway stands a third of a metre below the road it meets, and its whole face paints
   over the asphalt as a concrete wall — the kerb blocks and half-metre kerbs of Lielā iela in Grīva. Where a skirt edge
   meets a carriageway its foot follows the road surface instead, a hand below it; over grass it keeps the drawn ground.
   The same index gives car tyres the height of the rendered asphalt between its vertices. */
let RS = null;   // the heights of the asphalt (src/world/road-sheets.mjs)
function buildRoadSurf(b) { if (TERR.on && b.ni) RS = laySheets(b.pos, b.idx, b.ni, terrainH, HX, HY); }
// Absolute height of the asphalt. At crossings on two levels, stay on the deck selected by walkLift.
const roadHeightAt = (px, pz, level = null) => (RS ? RS(px, pz, level) : null);
function wheelGround(x, z, prev) {
  const level = walkLift(x, z, prev);
  if (!RS || walkH(x, z) > 0) return level;   // raised pavement, platforms and steps have their own surface
  return roadHeightAt(x, z, level) ?? level;
}
/* The drawn top under a point, for the contact shade of a car (src/game/car-contact.js): wheelGround's surface, and
   between the asphalt and a pavement, where neither is drawn, the kerb stone. It stands CH = 0.15 astride its line
   0.08 m behind the road edge (src/world/streets.js), 2 cm above the pavement slab (WH = 0.13), so a point with a
   pavement a hand's width on one side and the asphalt on the other is on its top. shadeKind tells what the last point
   was: 0 the ground, 1 the asphalt, 2 a pavement, 3 a kerb. */
let shadeKind = 0;
const KERB_REACH = 0.2, KERB_PROUD = 0.02, AXES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function shadeGround(x, z, prev) {
  const level = walkLift(x, z, prev);
  if (walkH(x, z) > 0) { shadeKind = 2; return level; }
  const road = roadHeightAt(x, z, level);
  if (road !== null) { shadeKind = 1; return road; }
  for (const [dx, dz] of AXES) {
    const wx = x + dx * KERB_REACH, wz = z + dz * KERB_REACH;
    if (walkH(wx, wz) > 0 && roadHeightAt(x - dx * KERB_REACH, z - dz * KERB_REACH, level) !== null) { shadeKind = 3; return walkLift(wx, wz, prev) + KERB_PROUD; }
  }
  shadeKind = 0;
  return level;
}

export { buildRoadSurf, roadHeightAt, shadeGround, shadeKind, wheelGround };
