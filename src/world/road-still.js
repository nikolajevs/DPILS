import { SegGrid } from '../core/seg-grid.mjs';
import { NAMES } from '../core/env.js';
import { cutComp, cutTouches } from './cutting.js';
import { ovComp, ovTouches } from './overpass.js';
import { TERR, inPatch } from './terrain.js';

/* Where the streets keep to the axis of the data (road-curves.mjs): what stands there was measured from it. A bend is
   still rounded, but the line leaves its corner by NEAR metres at most, less than the kerb is from what stands behind it;
   on a deck and in the cutting of Latgales iela not at all.
   - within 40 m of a bridge of a street or a railway (its deck, its ramps, the street dug in under it), 8 m of a footbridge;
   - on the fine patches of the ground, along the overpass of 18. novembra iela and in the cutting of Latgales iela;
   - ZONES: x, z, radius — the arch of Rīgas iela, the paved floor by the Unity House (landmarks/vienibas-paving.js),
     the guard rail at the end of Ņekrasova iela;
   - Lielā iela in Grīva and its slip roads: the guard rails stand a hand's width from the asphalt.
   lines: the lines of the city as streets.js has them. → still(x, z, class): how far a line may leave its corner by, m */
const NEAR = 0.25, NEAR_GRIVA = 0.12, NEAR_YARD = 0.5;   // YARD: the lanes and the paths, with nothing along them
const ZONES = [[-1539, 1330, 75], [-1750, 2130, 75]], RAMP = [-1918, 1608, 80], GRIVA = 700;
function stillAxis(lines) {
  if (!TERR.on) return () => Infinity;
  const B = new SegGrid(50), F = new SegGrid(20), G = new SegGrid(40);
  for (const { cls, name, pts, bridge } of lines) {
    const g = bridge && cls < 10 ? (cls === 6 || cls === 7 ? F : B) : cls <= 4 && NAMES[name] === 'Lielā iela' && pts[1] > GRIVA ? G : null; if (!g) continue;
    for (let i = 0; i + 3 < pts.length; i += 2) g.add(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], 0, 0);
  }
  const by = (g, x, z, r) => { let on = false; g.near(x, z, r, () => { on = true; }); return on; };
  // on the profile of the cutting or of the overpass, or within 15 m of it
  const on = (touches, comp, x, z) => { if (!touches([x - 15, z - 15, x + 15, z + 15])) return false; for (const [a, b] of [[0, 0], [15, 0], [-15, 0], [0, 15], [0, -15]]) if (Math.abs(comp(x + a, 0, z + b)) > 0.03) return true; return false; };
  return (x, z, cls) => on(ovTouches, ovComp, x, z) || on(cutTouches, cutComp, x, z) || cls <= 3 && Math.hypot(x - RAMP[0], z - RAMP[1]) < RAMP[2] ? 0 : by(G, x, z, 25) ? NEAR_GRIVA
    : ZONES.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r) || inPatch(x - 5, z - 5, x + 5, z + 5) || by(B, x, z, 40) || by(F, x, z, 8) ? cls >= 4 ? NEAR_YARD : NEAR : Infinity;
}

export { stillAxis };
