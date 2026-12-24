import { SegGrid } from '../core/seg-grid.mjs';
import { NAMES } from '../core/env.js';
import { cutTouches } from './cutting.js';
import { ovTouches } from './overpass.js';
import { TERR, inPatch } from './terrain.js';

/* Where the streets keep the axis of the data, corners and all (road-curves.mjs): what stands there was measured from it.
   - within 40 m of a bridge of a street or a railway (its deck, its ramps, the street dug in under it), 8 m of a footbridge;
   - on the fine patches of the ground, along the overpass of 18. novembra iela and in the cutting of Latgales iela;
   - ZONES: x, z, radius — the arch of Rīgas iela, the paved floor by the Unity House (landmarks/vienibas-paving.js),
     the guard rail at the end of Ņekrasova iela;
   - Lielā iela in Grīva and its slip roads: the guard rails stand a hand's width from the asphalt.
   lines: the lines of the city as streets.js has them. → still(x, z) */
const ZONES = [[-1918, 1608, 80], [-1539, 1330, 75], [-1750, 2130, 75]], GRIVA = 700;
function stillAxis(lines) {
  if (!TERR.on) return () => false;
  const B = new SegGrid(50), F = new SegGrid(20), G = new SegGrid(40);
  for (const { cls, name, pts, bridge } of lines) {
    const g = bridge && cls < 10 ? (cls === 6 || cls === 7 ? F : B) : cls <= 4 && NAMES[name] === 'Lielā iela' && pts[1] > GRIVA ? G : null; if (!g) continue;
    for (let i = 0; i + 3 < pts.length; i += 2) g.add(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], 0, 0);
  }
  const by = (g, x, z, r) => { let on = false; g.near(x, z, r, () => { on = true; }); return on; };
  return (x, z) => ZONES.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r) || inPatch(x - 5, z - 5, x + 5, z + 5)
    || ovTouches([x, z, x, z]) || cutTouches([x, z, x, z]) || by(B, x, z, 40) || by(F, x, z, 8) || by(G, x, z, 25);
}

export { stillAxis };
