import { bboxOf, edgeDist, pip } from '../buildings/warehouses.mjs';
import { noise2 } from '../core/hash.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { prWalk } from '../landmarks/parades-street.mjs';
import { roundRoads } from './road-curves.mjs';

/* Dubrovin park. The server and page walk on the same turf, over the lidar surface. Store the distance
   to the paving, not the height: a metre lattice can follow a diagonal path to its edge and still give
   it a shoulder only a few centimetres high. The drawing cuts the same triangles across that shoulder. */
const LIP = 0.32;
function rise(x, z, d) {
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
    // Run out much more gradually at the park boundary and the water.
    let d = Math.min(4, (edgeDist(ring, x, z) - 1) * 0.22);
    if (x > lake[0] - 12 && x < lake[2] + 12 && z > lake[1] - 12 && z < lake[3] + 12) {
      if (pip(x, z, pond)) continue;
      d = Math.min(d, (edgeDist(pond, x, z) - 0.7) * 0.35);
    }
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
  function height(x, z, d = distance(x, z)) {
    if (d <= 0) return 0;
    // Flatten the same turf under the steps without cutting a rim around each monument.
    for (const [mx, mz, r] of monuments) {
      if (Math.abs(x - mx) >= r + 2.5 || Math.abs(z - mz) >= r + 2.5) continue;
      const t = (Math.hypot(x - mx, z - mz) - r) / 2.5;
      if (t <= 0) return 0;
      if (t < 1) return rise(x, z, d) * t * t * (3 - 2 * t);
    }
    return rise(x, z, d);
  }
  function path({ cls, pts, bb }) {
    if (cls !== 6 && cls !== 15 || bb[2] < x0 || bb[0] > x1 || bb[3] < z0 || bb[1] > z1) return false;
    for (let k = 0; k < pts.length; k += 2) if (pip(pts[k], pts[k + 1], ring)) return true;
    return false;
  }
  return { X, Z, nx, nz, D, path, height };
}

/* Slice the triangles at the foot of the turf and twice up its rounded shoulder. One vertex per
   crossing, shared across both bands and both triangles. Away from the paths keep the metre mesh. */
function turfMesh({ X, Z, nx, nz, D, height }, put, tri) {
  const ids = new Int32Array(D.length).fill(-1), cuts = [0, 0.11, LIP, Infinity], split = new Map(), face = [];
  const vertex = (x, z, d) => put(x, height(x, z, d), z, d);
  const x = k => X + k % nx, z = k => Z + Math.floor(k / nx);
  const node = k => ids[k] >= 0 ? ids[k] : (ids[k] = vertex(x(k), z(k), D[k]));
  function cross(a, b, i) {
    const key = (Math.min(a, b) * D.length + Math.max(a, b)) * 3 + i;
    if (split.has(key)) return split.get(key);
    const d = cuts[i], t = (d - D[a]) / (D[b] - D[a]);
    const v = vertex(x(a) + t * (x(b) - x(a)), z(a) + t * (z(b) - z(a)), d);
    split.set(key, v); return v;
  }
  function edge(a, b, i) {
    const lo = cuts[i], hi = cuts[i + 1], u = D[a], v = D[b];
    if (u >= lo && u <= hi) face.push(node(a));
    if (u < lo && v > lo) face.push(cross(a, b, i));
    if (u < hi && v > hi || u > hi && v < hi) face.push(cross(a, b, i + 1));
    if (u > lo && v < lo) face.push(cross(a, b, i));
  }
  function piece(a, b, c) {
    const min = Math.min(D[a], D[b], D[c]), max = Math.max(D[a], D[b], D[c]);
    if (max <= 0) return;
    if (min >= LIP) return tri(node(a), node(b), node(c));
    for (let i = 0; i < 3; i++) {
      if (max <= cuts[i] || min >= cuts[i + 1]) continue;
      face.length = 0; edge(a, b, i); edge(b, c, i); edge(c, a, i);
      for (let j = 2; j < face.length; j++) tri(face[0], face[j - 1], face[j]);
    }
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    piece(k, k + nx, k + 1); piece(k + 1, k + nx, k + nx + 1);
  }
}

export { dubrovinLawns, turfMesh };
