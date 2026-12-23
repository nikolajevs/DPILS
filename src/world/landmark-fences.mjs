/* ---------- the walls and railings the landmarks draw, for the body, the shots and the bots ----------
   Two barriers that a landmark draws its own way and the generator of the city's fences leaves to it
   (tools/city-fences.js): the low stone walls of the parks (PARKS.fences of the kind 'wall', src/landmarks/parks.js
   lowWall) and the railing of steel frames along Balvu iela before the Olympic centre (OSM 1213650027,
   src/landmarks/olympic-center.js). One description for the page (the drawing and the body's collision: a body is
   stopped by them and climbs over them, src/world/climb-tags.mjs WALL_TAG), the bullets and the grenades
   (src/world/fence-shots.mjs) and the bots of the game server, who walk round them (server/world.mjs). */
import { OC_F } from '../buildings/passage-holes.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { COVERED, wallCover } from '../landmarks/works-plan.mjs';

// a low wall of a park: its height, half its thickness, how far each straight piece runs past its ends (the corners closed)
const PARK_WALL = { h: 0.6, half: 0.2, over: 0.15 };
// the straight pieces of the low walls of the parks, [ax, az, bx, bz] each, PARK_WALL.over past their ends
function parkWalls(PARKS) {
  const out = [];
  for (const [kind, , p] of PARKS?.fences || []) {
    if (kind !== 'wall') continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L <= 0.05) continue;
      const ux = (bx - ax) / L * PARK_WALL.over, uz = (bz - az) / L * PARK_WALL.over;
      out.push([ax - ux, az - uz, bx + ux, bz + uz]);
    }
  }
  return out;
}
/* The grey walls of OpenStreetMap (citydata.js lines of class 12, src/world/streets.js: 2 m) that lie on a low wall of
   a park for COVERED of their length: the same barrier=wall, which the park draws as it stands (0.6 m). Seven in 2026,
   the stone walls along the steps of the mounds by the TV tower among them (the photographs of Mapillary): there the
   grey wall is not drawn, not shot at, not given way to (tools/city-fences.js). parkWallSkip(PARKS)(pts): pts, the
   line of a grey wall (flat x, z), is one of them. */
function parkWallSkip(PARKS) {
  const grid = new SegGrid(10); let n = 0;
  for (const [ax, az, bx, bz] of parkWalls(PARKS)) { grid.add(ax, az, bx, bz, 0, 0); n++; }
  const on = (x, z) => { let hit = false; grid.near(x, z, 1, () => { hit = true; }); return hit; };
  return pts => n > 0 && wallCover(pts, on) >= COVERED;
}

// the railing before the Olympic centre: 1 m of steel frames from A to B in the frame of the building (LMF.oc: u from
// its middle towards Balvu iela, v along the front); OC_RAIL: the same line in the world [ax, az, bx, bz]
const OC_RAIL_L = [[67.7, 24.4], [58.2, -40.2]], OC_RAIL_H = 1.0;
const OC_RAIL = OC_RAIL_L.flatMap(([u, v]) => [OC_F[0] + u * OC_F[2] - v * OC_F[3], OC_F[1] + u * OC_F[3] + v * OC_F[2]]);

export { OC_RAIL, OC_RAIL_H, OC_RAIL_L, PARK_WALL, parkWallSkip, parkWalls };
