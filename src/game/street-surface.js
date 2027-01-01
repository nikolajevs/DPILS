import { AREAS, onCarriage } from '../world/data.js';
import { pip } from '../core/util.js';
import { parkingPaved } from '../landmarks/parking.js';
import { terrainH } from '../world/terrain.js';
import { roadHeightAt } from '../world/road-surface.js';
import { walkH } from '../world/walkgrid.js';
import { onBridge } from '../fortress/works.mjs';
import { puddleAt } from '../render/puddles.js';

let squares;
// the surface under a boot or tyre (driveStep's env.road): 1 asphalt (the streets, the car parks, the decks), 2 setts and pavers
// (the sidewalks, the paved squares), 0 off the road
function streetPaved(x, z, y) {
  if (roadHeightAt(x, z, y) !== null || onBridge(x, z, y)) return 1;
  if (walkH(x, z) > 0) return 2;
  const lot = parkingPaved(x, z); if (lot !== null) return lot ? 1 : 0;
  squares ??= AREAS.filter(a => a.cls === 12);
  for (const a of squares) {
    const [x0, z0, x1, z1] = a.bb;
    if (x >= x0 && z >= z0 && x <= x1 && z <= z1 && pip(x, z, a.rings[0]) && !a.rings.slice(1).some(h => pip(x, z, h))) return 2;
  }
  // Landmark bridges draw their own decks, outside the street mesh (that of the Nicholas gate: onBridge).
  return onCarriage(x, z) ? 1 : 0;
}
/* the puddle under a boot or tyre, 0…1, as the ground is drawn (src/render/puddles.js): first whether the noise has one there, which is quick, then
   whether the ground is hard and level. The drive does not feel it: on the plain levels of the graphics the streets have no puddles */
function puddleUnder(x, z, y) {
  if (!puddleAt(x, z)) return 0;
  const s = streetPaved(x, z, y); if (!s) return 0;
  if (Math.abs(y - terrainH(x, z)) > 0.5) return puddleAt(x, z, 0, 0, s === 2);   // the deck of a bridge is level, whatever lies under it
  return puddleAt(x, z, (terrainH(x + 0.75, z) - terrainH(x - 0.75, z)) / 1.5, (terrainH(x, z + 0.75) - terrainH(x, z - 0.75)) / 1.5, s === 2);
}

export { puddleUnder, streetPaved };
