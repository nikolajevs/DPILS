import { FORT_FOUNTAIN } from './monuments.js';
import { fortNearBld } from './houses.mjs';
import { FORT, FT, fortGates, fortIn } from './index.js';
import { konZone } from './konstantin.mjs';
import { FS, fortPoint, fortPrep, fortWalk, fortWingTop } from './works.mjs';
import { BLD, LINES } from '../world/data.js';

/* ---- the ground of the fortress on the page: the heights of works.mjs over the page's houses and streets ---- */
const fortReady = () => fortPrep(FT, BLD.map(b => b.ring), LINES.filter(l => l.cls <= 4), fortGates());
const fortGround = fortWalk;
// the height of the terrain mesh itself (its triangles), for trees and paths laid on it
function fortGridH(x, z) {
  const G = FORT.grid; if (!G) return 0; const fx0 = (x - G.X0) / G.c, fz0 = (z - G.Z0) / G.c, i = Math.floor(fx0), j = Math.floor(fz0);
  if (i < 0 || j < 0 || i >= G.N - 1 || j >= G.N - 1) return 0;
  const fx = fx0 - i, fz = fz0 - j, k = j * G.N + i, H = G.H, a = H[k], b = H[k + 1], d = H[k + G.N], e = H[k + G.N + 1];
  return fx + fz <= 1 ? a + fx * (b - a) + fz * (d - a) : e + (1 - fx) * (d - e) + (1 - fz) * (b - e);
}
function fortNoTree(x, z) { if (!fortIn(x, z, 30) || !FS.SEG) return false; if (konZone(x, z) || fortNearBld(x, z, 2) || Math.hypot(x - FORT_FOUNTAIN[0], z - FORT_FOUNTAIN[1]) < 9) return true; const p = fortPoint(x, z); return (p.b & (8 | 16 | 32)) !== 0 || Math.abs(p.h - p.w) > 0.5; }

export { FS, fortGridH, fortGround, fortNoTree, fortPoint, fortReady, fortWingTop };
