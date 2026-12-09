import { waterAt } from '../world/data.js';
import { terrainH, waterLevel } from '../world/terrain.js';

/* The water a grenade plunges into (server/physics.mjs: the third function of makePhysics), on the page.
   The training game (its server runs in the page, src/game/local.js) and the page's copy of a grenade in it take the
   surface the page draws (src/world/ground.js: waterLevel less 0.1), so the splash is on the drawn water. In the network
   game the copy follows the server's flight, so it takes what the server takes: the raw ground, which the lidar lays flat
   on the water (server/world.mjs). Both ask the same water polygons in the same raster (src/world/water-mask.mjs). */
export const nadeWater = (x, z) => waterAt(x, z) ? waterLevel(x, z) - 0.1 : null;
export const nadeWaterMp = (x, z) => waterAt(x, z) ? terrainH(x, z) : null;
