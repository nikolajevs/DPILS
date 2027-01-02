import { ledusPlan } from '../ledus/plan.mjs';
import { peteraPlan } from '../petera/plan.mjs';
import { hutMakers } from '../speedway/hut-plan.mjs';
import { standAPlan, standBPlan } from '../speedway/plan.mjs';
import { unityPlan } from '../unity/plan.mjs';
import { duPlan } from './du-main-plan.mjs';
import { paradesPlan } from './du-parades-plan.mjs';
import { latgolaPlan } from './latgola-plan.mjs';

/* ---------- the landmarks one can walk into ----------
   A house of the cadastre that a landmark draws by hand and whose inside is planned by hand too: the Unity House
   (src/unity/plan.mjs), the hotel «Latgola» (latgola-plan.mjs), the two buildings of the university (du-main-plan.mjs,
   du-parades-plan.mjs; written with plan-kit.mjs), the church of St Peter (src/petera/plan.mjs), the ice hall (src/ledus/plan.mjs),
   the stands and the small houses of the stadium Lokomotīve (src/speedway/plan.mjs, hut-plan.mjs).
   The page (src/buildings/buildings.js) and the game server (server/world.mjs) take the same plans from here. A maker gets
   the records of citydata.js (C.b) and dec, and gives a plan or null (its record is not in the data):

     id       the number of its record
     key      its name, by which the page finds who opens it (open-hand.js)
     house, hand, landmark: true
     outer, inner   the outline it answers for and the part of it that is open inside, flat rings [x, z, …]
     floor, yb      the level of its floor (absolute) and its plinth over the level the house stands at
     h        its height, for what looks at the house as a box
     doors, navs    [{ x, z, nx, nz, w }]: the openings the routes of the bots go through
     drop     the numbers of the other records it draws itself: nothing else stands there
     solids   [{ ring, y, round: [u, v, r] }]: what stands beside it and stops a shot and a body (columns, a bell tower): a flat
              ring, the height of its top; round: a round body in the frame f of the plan
     lows     [{ ring, y }]: the parts of its ground floor lower than floor (heights over it), also a yard within the
              outline (y far under the ground there); the first that holds a point counts. Holes of pits lie under them

   The rest is what houseOpen and houseWalls (src/buildings/houses.mjs) read; or the plan answers itself:

     wh(fa)   its open parts for buildingAt (warehouses.mjs whAt), botWalls(): what the bots keep off [[x0, z0, x1, z1], …] */
const MAKERS = [unityPlan, latgolaPlan, paradesPlan, duPlan, peteraPlan, ledusPlan, standAPlan, standBPlan, ...hutMakers];
function landmarkPlans(records, dec) {
  const out = new Map();
  for (const make of MAKERS) { const p = make(records, dec); if (p) out.set(p.id, p); else console.warn(`${make.name}: no such house in citydata.js`); }
  return out;
}

export { landmarkPlans };
