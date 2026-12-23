import { PB, pip } from '../core/util.js';
import { FORT_CIRCLE } from './fort-circle.mjs';
import { FH, dropsOf, fss, gatesOf } from './works.mjs';

/* ---------- Daugavpils fortress: ramparts, moats and gates ----------
   The earthworks come from OpenStreetMap through fortress.js (tools/fortress.js). Retaining walls and embankments
   there have their high side on the left, so closed walls outline raised works (bastions, curtain lunettes,
   counterguards) and the inner rampart is a band between two walls. The ground is raised on the high side of the
   nearest wall or embankment and dug down to the moat bottom along the ditches that OSM draws at the bottom of the
   moats. Heights follow the photographs of the Nicholas gate: the moat bottom 4 m below the town, a fieldstone
   escarp to 1.6 m with a berm behind it, the parapet crest at 5.2 m. The gates are modelled from photographs. */
const FT = window.FORTRESS || null;
const FORT = { ...FORT_CIRCLE, ok: !!(FT && FT.rings) };
const fortIn = (x, z, m = 0) => FORT.ok && Math.hypot(x - FORT.cx, z - FORT.cz) < FORT.R + m;
// rendered buildings of the fortress (barracks, stores, officers' houses): ochre, yellow and salmon as on the photographs
const FORT_PAL = PB(['#d9c38a', '#e0c98f', '#d6b77c', '#e6cf9b', '#cfae78', '#dba98a', '#d39a7c', '#e3d2a8']);
let FG = null;
const fortGates = () => FG || (FG = FORT.ok ? gatesOf(FT) : []);
const fortDrops = (ring, bb) => FORT.ok && dropsOf(fortGates(), ring, bb);
// walls, city walls and embankments of the fortress are drawn here instead of as generic lines
function fortSkipLine(cls, pts) { if (!FORT.ok || cls < 12 || cls > 14) return false; for (let i = 0; i < pts.length; i += 2) if (fortIn(pts[i], pts[i + 1], 40)) return true; return false; }
function fortBridgeLine(pts) {
  if (!FORT.ok) return false; const n = pts.length >> 1, x = (pts[0] + pts[2 * n - 2]) / 2, z = (pts[1] + pts[2 * n - 1]) / 2;
  for (const [m, p] of FT.bridges) if (m === 'wood' && pip(x, z, p)) return true; return false;
}

export { FH, FORT, FORT_PAL, FT, fortBridgeLine, fortDrops, fortGates, fortIn, fortSkipLine, fss };
