import { bboxOf, edgeDist, pip } from '../buildings/warehouses.mjs';
import { noise2 } from '../core/hash.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { prWalk } from '../landmarks/parades-street.mjs';
import { roundRoads } from './road-curves.mjs';

/* Dubrovin park. The server and page walk on the same turf, over the lidar surface. Store the distance
   to the paving, not the height: a metre lattice can follow a diagonal path to its edge and still give
   it a shoulder only a few centimetres high. The drawing cuts the same triangles across that shoulder. */
const LIP = 0.38;
function rise(x, z, d) {
  if (d <= 0) return 0;
  // Shallow, occasionally worn almost flush at the edge. Broader swells start behind the lip.
  const roll = Math.min(1, d / LIP), t = Math.min(1, d / 3.8);
  const lip = 0.012 + 0.089 * noise2(x / 4.3, z / 4.3) + 0.018 * noise2(z, x);
  const swell = 0.16 * noise2((x + z) / 11, (z - x) / 11) + 0.065 * noise2(z / 3, x / 3) - 0.035;
  return Math.max(0, lip * roll * (2 - roll) + swell * t * t * (3 - 2 * t));
}

function dubrovinLawns(C, parks, dec) {
  const id = parks?.parks.findIndex(p => p[1] === 'w27078691') ?? -1;
  if (id < 0) return null;
  const ring = parks.parks[id][2], [x0, z0, x1, z1] = bboxOf(ring);
  const points = parks.points.filter(p => p[0] === id), fountain = points.find(p => p[1] === 'fountain');
  const pond = fountain && C.a.filter(a => a[0] === 0).map(a => dec(a[1])).find(r => pip(fountain[2], fountain[3], r));
  if (!pond) return null;   // a tool loading only another part of the city
  const monuments = points.filter(p => p[1] === 'memorial').map(p => [p[2], p[3], p[5] === 'war_memorial' ? 9.5 : 1.65]);

  // parks.js has the original OSM lines for placing furniture. The rendered paving follows the
  // simplified, rounded lines of citydata.js, including the wider walk along Parādes iela.
  const paths = [], grid = new SegGrid(12);
  for (const [cls, name, a] of C.l) {
    if (cls !== 6 && cls !== 15) continue;
    const x = a[0] / 10, z = a[1] / 10;
    if (x < x0 - 25 || x > x1 + 25 || z < z0 - 25 || z > z1 + 25) continue;
    const line = { cls, name, pts: dec(a) }; prWalk(line); paths.push(line);
  }
  for (const _ of roundRoads(paths, {}));
  for (const { pts: p, hw = 1 } of paths) {
    for (let k = 2; k < p.length; k += 2) grid.add(p[k - 2], p[k - 1], p[k], p[k + 1], hw, 0);
  }
  const X = Math.floor(x0), Z = Math.floor(z0), nx = Math.ceil(x1) - X + 1, nz = Math.ceil(z1) - Z + 1;
  const D = new Float32Array(nx * nz).fill(-1), lake = bboxOf(pond);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X + i, z = Z + j;
    if (!pip(x, z, ring)) continue;
    // Run out much more gradually at the park boundary, the water and the monument steps.
    let d = Math.min(4, (edgeDist(ring, x, z) - 1) * 0.22);
    if (x > lake[0] - 12 && x < lake[2] + 12 && z > lake[1] - 12 && z < lake[3] + 12) {
      if (pip(x, z, pond)) continue;
      d = Math.min(d, (edgeDist(pond, x, z) - 0.7) * 0.35);
    }
    for (const [mx, mz, r] of monuments) d = Math.min(d, (Math.hypot(x - mx, z - mz) - r) * 0.27);
    grid.near(x, z, 6, (k, dist) => { d = Math.min(d, dist - grid.s[6 * k + 4] - 0.02); });
    D[j * nx + i] = d;
  }
  // Linear interpolation on the two triangles of each square, diagonal from (1, 0) to (0, 1).
  function distance(x, z) {
    x -= X; z -= Z;
    if (x < 0 || z < 0 || x >= nx - 1 || z >= nz - 1) return -1;
    const i = Math.floor(x), j = Math.floor(z), k = j * nx + i, u = x - i, v = z - j;
    return u + v <= 1 ? D[k] * (1 - u - v) + D[k + 1] * u + D[k + nx] * v
      : D[k + nx + 1] * (u + v - 1) + D[k + 1] * (1 - v) + D[k + nx] * (1 - u);
  }
  return { X, Z, nx, nz, D, height: (x, z) => rise(x, z, distance(x, z)) };
}

export { LIP, dubrovinLawns, rise };
