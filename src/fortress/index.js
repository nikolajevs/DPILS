import { PB, pip } from '../core/util.js';
import { FORT_CIRCLE } from './fort-circle.mjs';
import { dropsOf, fss, gatesOf, noHouse } from './works.mjs';

/* ---------- Daugavpils fortress: ramparts, moats and gates ----------
   The ramparts, the moats, the ravelins and lunettes beyond them and every retaining wall are those of the lidar
   (fortress-relief.js, tools/fort-relief.mjs; relief.mjs reads them, works.mjs tells their heights to the page and to the
   server, ground.js draws them). The lines of OpenStreetMap (fortress.js, tools/fortress.js) say where the walls, the
   gates and the bridge are. The gates and the main buildings are modelled from photographs. */
const FT = window.FORTRESS || null;
const FORT = { ...FORT_CIRCLE, ok: !!(FT && FT.rings && window.FORT_LAND) };
const fortIn = (x, z, m = 0) => FORT.ok && Math.hypot(x - FORT.cx, z - FORT.cz) < FORT.R + m;
// rendered buildings of the fortress (barracks, stores, officers' houses): ochre, yellow and salmon as on the photographs
const FORT_PAL = PB(['#d9c38a', '#e0c98f', '#d6b77c', '#e6cf9b', '#cfae78', '#dba98a', '#d39a7c', '#e3d2a8']);
let FG = null;
const fortGates = () => FG || (FG = FORT.ok ? gatesOf(FT) : []);
const fortDrops = (ring, bb) => FORT.ok && dropsOf(fortGates(), ring, bb);
const fortVoid = bb => noHouse(fortGates(), (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2);   // of those, a gate or a casemate: no house stands there
// walls, city walls and embankments of the fortress are drawn here instead of as generic lines
function fortSkipLine(cls, pts) { if (!FORT.ok || cls < 12 || cls > 14) return false; for (let i = 0; i < pts.length; i += 2) if (fortIn(pts[i], pts[i + 1], 40)) return true; return false; }
// the drive across the yard of the engineers' arsenal: the yard is paved (paving.js), the line stays on the map only
const fortYardLine = (cls, p) => FORT.ok && cls === 4 && Math.hypot(p[0] + 2540.3, p[1] + 303.4) < 1.5 && Math.hypot(p[p.length - 2] + 2508.6, p[p.length - 1] + 388.8) < 1.5;
function fortBridgeLine(pts) {
  if (!FORT.ok) return false; const n = pts.length >> 1, x = (pts[0] + pts[2 * n - 2]) / 2, z = (pts[1] + pts[2 * n - 1]) / 2;
  for (const [m, p] of FT.bridges) if (m === 'wood' && pip(x, z, p)) return true; return false;
}

export { FORT, FORT_PAL, FT, fortBridgeLine, fortDrops, fortGates, fortIn, fortSkipLine, fortVoid, fortYardLine, fss };
