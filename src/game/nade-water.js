import { waterAt } from '../world/data.js';
import { terrainH, waterLevel } from '../world/terrain.js';

/* The water a grenade plunges into (server/physics.mjs: the third function of makePhysics), on the page.
   Visual effects use the drawn water level. Flight uses the height from the server's terrain grid. Both ask the same water polygons in the same raster (src/world/water-mask.mjs). */
export const nadeWater = (x, z) => waterAt(x, z) ? waterLevel(x, z) - 0.1 : null;
export const nadeWaterMp = (x, z) => waterAt(x, z) ? terrainH(x, z) : null;
