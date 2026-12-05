import { DEM } from './air-bridge-dem.js';
import { TERR, terrainH } from './terrain.js';   // a cycle: used at run time only

/* ---------- the ground under the air bridge to Jaunā Forštadte ----------
   The 20 m grid of terrain.js draws the railway yard under the air bridge (src/landmarks/air-bridge.js) as a gentle
   slope. The lidar (LGIA, tile 2443-52-34) has more: Minskas iela and the square at the foot of the T-stair level at
   106.7 m, a bank of 1.5–2 m down to the yard at 104.4–104.6 m, the yard rising slowly to 105.3 m towards Slāvu iela,
   and the ground by the stair to Slāvu iela at 106.5–107 m. A fine patch of the terrain (src/world/terrain.js,
   PATCHES) lays that ground out on a 1 m grid (src/world/air-bridge-dem.js, built by tools/fine-dem.js), smoothed
   over 3 × 3 cells so that the noise of the points does not show; over the last 15 m of the box it fades into the grid.
   The deck of the bridge is flat at 113.73 m (the class-6 points over its axis, 200 m long), 9.2 m over the yard. */
const ABG = { on: false, deck: 0 };
const DECK_ASL = 113.71;   // the top of the deck slab (the lidar's walking surface, 113.73 m, less the paving)
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

/* Called by terrainInit once the grid is final (base: the height terrain.js counts its decimetres from): the patch. */
function airGroundPatch(base) {
  const bin = atob(DEM.h), N = DEM.nx * DEM.nz, D = new Float32Array(N), off = base + TERR.ref;
  for (let k = 0; k < N; k++) D[k] = DEM.base + bin.charCodeAt(k) * DEM.step - off;
  ABG.deck = DECK_ASL - off;
  const at = (i, j) => D[Math.max(0, Math.min(DEM.nz - 1, j)) * DEM.nx + Math.max(0, Math.min(DEM.nx - 1, i))];
  const sm = (i, j) => { let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += at(i + a, j + b); return s / 9; };
  const X0 = DEM.x0 + 1, Z0 = DEM.z0 + 1, nx = DEM.nx - 2, nz = DEM.nz - 2, X1 = X0 + nx - 1, Z1 = Z0 + nz - 1, d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i, z = Z0 + j, gi = Math.round(x - DEM.x0 - 0.5), gj = Math.round(z - DEM.z0 - 0.5);
    const w = fss(Math.min(x - X0, X1 - x, z - Z0, Z1 - z) / 15);
    d[j * nx + i] = (sm(gi, gj) - terrainH(x, z)) * w;
  }
  ABG.on = true;
  return { x0: X0, z0: Z0, s: 1, nx, nz, d, ds: 2 };
}

export { ABG, airGroundPatch };
