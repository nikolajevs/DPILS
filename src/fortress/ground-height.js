import { FORT_FOUNTAIN } from './monuments.js';
import { fortNearBld } from './houses.mjs';
import { inCourt } from './yard-plan.mjs';
import { FORT, fortGates, fortIn } from './index.js';
import { cutter } from './ground-cut.mjs';
import { konZone } from './konstantin.mjs';
import { FS, fortPrep, fortY, landY } from './works.mjs';
import { lmL } from '../landmarks/frame.mjs';
import { TERR, lawnLift, terrainH } from '../world/terrain.js';
import { tunnelY } from '../world/vidzemes-tunnel.mjs';

/* ---- the ground of the fortress on the page: the heights of works.mjs over the height grid of the city ----
   Every vertex the page draws is lifted by terrainH in its shader, so what stands on the works is told by its height over
   that: fortGround where a body stands (y: the height it asks from, absolute — the floor of a passage or the rampart over
   it), fortLift the grass itself. Outside the works both are 0. groundH: the ground itself there and everywhere else in
   the city (the floor of the tunnel under the railway by Vidzemes iela told by y as well), absolute, for what flies over it, falls on it or lies on it (a floor, a sidewalk, a bridge: walkLift). */
const zeroOf = () => window.TERRAIN.base + TERR.ref;
const fortReady = () => { if (FORT.ok && !FS.land) fortPrep(window.FORT_LAND, fortGates(), zeroOf()); };
const fortGround = (x, z, y = null) => { if (!FS.land) return 0; const h = fortY(x, z, y); return h === h ? h - terrainH(x, z) : 0; };
const groundH = (x, z, y = null) => { const h = FS.land ? fortY(x, z, y) : NaN; return h === h ? h : tunnelY(x, z, y, terrainH(x, z) + lawnLift(x, z)); };
const fortLift = (x, z) => { if (!FS.land) return 0; const h = landY(x, z); return h === h ? h - terrainH(x, z) : 0; };
// what cuts the sheets of the city along the edge of the works (ground-cut.mjs); null without the works
let cut = null;
const fortCut = () => FS.land ? cut || (cut = cutter(FS.land)) : null;
// no tree on a wall, in a gate and before its portals, in the Konstantin cut, on a building modelled by hand, in the yard of the museum, by the fountain
function fortNoTree(x, z) {
  if (!FS.land || !fortIn(x, z, 90)) return false;
  if (konZone(x, z) || fortNearBld(x, z, 2) || inCourt(x, z) || Math.hypot(x - FORT_FOUNTAIN[0], z - FORT_FOUNTAIN[1]) < 9) return true;
  if (FS.gates.some(g => { const [u, v] = lmL(g.f, x, z); return u > (g.deck ? g.deck[0][0] - 5 : -g.a - 8) && u < (g.cut || g.a2) + 8 && Math.abs(v) < (g.deck ? (u < g.deck[0][0] + 3 ? 10 : 6) : g.pw + 2.5); })) return true;
  const h = landY(x, z); if (h !== h) return false;
  for (const [dx, dz] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) if (Math.abs(landY(x + dx, z + dz) - h) > 1.6) return true;   // a wall within a step
  return false;
}

export { fortCut, fortGround, fortLift, fortNoTree, fortReady, groundH };
