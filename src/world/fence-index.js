import { dec } from '../core/util.js';
import { archTraceGround } from './rigas-arch-profile.mjs';
import { terrainH } from './terrain.js';
import { fenceIndex } from './fence-shots.mjs';

/* ---------- the fences of the city in the page ----------
   One index (src/world/fence-shots.mjs fenceIndex over the data the page loaded) for the bullets (src/game/impacts.js:
   the marks, the holes, the hidden marker) and the grenades (src/game/nades.js: the flight of the copy and the aim
   arc), standing on the ground the server's stands on (server/world.mjs: the arch of Rīgas iela over the terrain), so
   the copy bounces where the server's grenade does. Built once (~50 ms): in the warm-up of the city (impacts.js
   fxSamples), else at the first use; not before the fences are loaded. pageFences(): the index; lazyFences: its hits
   and nade, building it when first asked (for server/physics.mjs makePhysics, made before the city loads). */
let FI = null;
const EMPTY = { hits: () => [], nade: () => null, lines: 0, piers: 0 };
function pageFences() {
  if (FI) return FI;
  if (!window.FENCES && !window.YARDS) return EMPTY;   // the data is not there yet: build it later
  try { FI = fenceIndex({ FENCES: window.FENCES, YARDS: window.YARDS, PARKS: window.PARKS, SCHOOLS: window.SCHOOLS, lines: window.CITY && window.CITY.l, dec }, (x, z, y) => archTraceGround(x, z, y, terrainH(x, z))); }
  catch (e) { console.warn('fence index:', e); FI = EMPTY; }
  return FI;
}
const lazyFences = { hits: (o, d, len, yAt) => pageFences().hits(o, d, len, yAt), nade: (x0, y0, z0, x1, y1, z1, r) => pageFences().nade(x0, y0, z0, x1, y1, z1, r) };

export { lazyFences, pageFences };
