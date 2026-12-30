import { bboxOf, edgeDist, pip } from '../buildings/warehouses.mjs';
import { noise2 } from '../core/hash.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { clear, dpWalk, floor, lawnAt } from '../landmarks/dubrovin-plan.mjs';
import { prWalk } from '../landmarks/parades-street.mjs';
import { roundRoads } from './road-curves.mjs';

/* Dubrovin park. The server and page walk on the same turf, over the lidar surface. Store the distance
   to the paving, not the height: a metre lattice can follow a diagonal path to its edge and still give
   it a shoulder only a few centimetres high. The drawing cuts the same triangles across that shoulder. */
const LIP = 0.42;
const smooth = t => { t = t < 1 ? t : 1; return t * t * (3 - 2 * t); };
function rise(x, z, d) {
  /* The turf comes up out of the joint of the paving without a step and is worn flush in places. (Rounded over at once
     and as high all along, it looked blown up like a balloon.) Broader swells start behind the lip. */
  const roll = smooth(d / LIP), t = smooth(d / 3.8);
  const lip = 0.055 * noise2(x / 3.1, z / 3.1) + 0.022 * noise2(z / 0.9, x / 0.9);
  const swell = 0.17 * noise2((x + z) / 11, (z - x) / 11) + 0.075 * noise2(z / 3, x / 3) - 0.035;
  return Math.max(0, lip * roll + swell * t);
}

// ground(x, z): the height of the terrain, for what is built there at a height of its own
function dubrovinLawns(C, parks, dec, ground) {
  const id = parks?.parks.findIndex(p => p[1] === 'w27078691') ?? -1;
  if (id < 0) return null;
  const ring = parks.parks[id][2], [x0, z0, x1, z1] = bboxOf(ring);
  const fountain = parks.points.find(p => p[0] === id && p[1] === 'fountain');
  if (!fountain || !C.a.some(a => a[0] === 0 && pip(fountain[2], fountain[3], dec(a[1])))) return null;   // a tool loading only another part of the city

  // parks.js has the original OSM lines for placing furniture. The rendered paving follows the
  // simplified, rounded lines of citydata.js, including the wider walk along Parādes iela.
  const paths = [], grid = new SegGrid(12);
  for (const [cls, name, a] of C.l) {
    if (cls !== 6 && cls !== 15) continue;
    const x = a[0] / 10, z = a[1] / 10;
    if (x < x0 - 25 || x > x1 + 25 || z < z0 - 25 || z > z1 + 25) continue;
    const line = { cls, name, pts: dec(a) }; prWalk(line); if (dpWalk(line)) paths.push(line);
  }
  for (const _ of roundRoads(paths, {}));
  for (const { pts: p, hw = 1 } of paths) {
    for (let k = 2; k < p.length; k += 2) grid.add(p[k - 2], p[k - 1], p[k], p[k + 1], hw, 0);
  }
  const X = Math.floor(x0), Z = Math.floor(z0), nx = Math.ceil(x1) - X + 1, nz = Math.ceil(z1) - Z + 1;
  // D: metres from the paving, or from the end of the park; E: from the paving alone, outside the park NaN
  const D = new Float32Array(nx * nz).fill(-1), E = new Float32Array(nx * nz).fill(NaN);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X + i, z = Z + j;
    if (!pip(x, z, ring)) continue;
    // Run out much more gradually at the park boundary.
    let d = clear(x, z);   // the fountain, the squares, the beds
    grid.near(x, z, 6, (k, dist) => { d = Math.min(d, dist - grid.s[6 * k + 4] - 0.02); });
    E[j * nx + i] = d; D[j * nx + i] = Math.min(d, (edgeDist(ring, x, z) - 1) * 0.22);
  }
  // Linear interpolation on the two triangles of each square, diagonal from (1, 0) to (0, 1).
  function distance(x, z) {
    x -= X; z -= Z;
    if (x < 0 || z < 0 || x >= nx - 1 || z >= nz - 1) return -1;
    const i = Math.floor(x), j = Math.floor(z), k = j * nx + i, u = x - i, v = z - j;
    return u + v <= 1 ? D[k] * (1 - u - v) + D[k + 1] * u + D[k + nx] * v
      : D[k + nx + 1] * (u + v - 1) + D[k + 1] * (1 - v) + D[k + nx] * (1 - u);
  }
  // The turf d metres from the paving. By the fountain it lies over the ground dug away beside the walls.
  function turf(x, z, d) {
    const y = lawnAt(x, z), up = y === y ? Math.max(0, y - ground(x, z)) : 0;
    return up + (d > 0 ? rise(x, z, d) : 0);
  }
  // what one stands on over the terrain: the walk, the steps and the terraces, or the turf
  function height(x, z) {
    const y = floor(x, z); return y === y ? y - ground(x, z) : turf(x, z, distance(x, z));
  }
  function path({ cls, pts, bb }) {
    if (cls !== 6 && cls !== 15 || bb[2] < x0 || bb[0] > x1 || bb[3] < z0 || bb[1] > z1) return false;
    for (let k = 0; k < pts.length; k += 2) if (pip(pts[k], pts[k + 1], ring)) return true;
    return false;
  }
  return { X, Z, nx, nz, D, E, path, height, turf };
}

/* The triangles of the lattice L where its field F lies between the first and the last of the cuts, sliced along each of
   them. One vertex per crossing, shared by the bands and by both triangles: vertex(x, z, F there, other field there). */
function slices({ X, Z, nx, nz }, F, other, cuts, vertex, tri) {
  const n = cuts.length - 1, whole = cuts[n - 1], ids = new Int32Array(F.length).fill(-1), split = new Map(), face = [];
  const x = k => X + k % nx, z = k => Z + Math.floor(k / nx);
  const node = k => ids[k] >= 0 ? ids[k] : (ids[k] = vertex(x(k), z(k), F[k], other[k]));
  function cross(a, b, i) {
    const key = (Math.min(a, b) * F.length + Math.max(a, b)) * cuts.length + i;
    if (split.has(key)) return split.get(key);
    const d = cuts[i], t = (d - F[a]) / (F[b] - F[a]);
    const v = vertex(x(a) + t * (x(b) - x(a)), z(a) + t * (z(b) - z(a)), d, other[a] + t * (other[b] - other[a]));
    split.set(key, v); return v;
  }
  function edge(a, b, i) {
    const lo = cuts[i], hi = cuts[i + 1], u = F[a], v = F[b];
    if (u >= lo && u <= hi) face.push(node(a));
    if (u < lo && v > lo) face.push(cross(a, b, i));
    if (u < hi && v > hi || u > hi && v < hi) face.push(cross(a, b, i + 1));
    if (u > lo && v < lo) face.push(cross(a, b, i));
  }
  function piece(a, b, c) {
    const min = Math.min(F[a], F[b], F[c]), max = Math.max(F[a], F[b], F[c]);
    if (!(max > cuts[0] && min < cuts[n])) return;   // or outside the park
    if (min >= whole && max <= cuts[n]) return tri(node(a), node(b), node(c));
    for (let i = 0; i < n; i++) {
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
// The turf: cut at its foot and up its shoulder, away from the paths the metre mesh. put(x, y, z, d, e): e metres from the paving
function turfMesh(L, put, tri) {
  slices(L, L.D, L.E, [0, 0.14, 0.27, LIP, Infinity], (x, z, d, e) => put(x, L.turf(x, z, d), z, d, e === e ? e : 4), tri);
}
/* The sheet of its edge, flat on the ground: from r metres over the paving to a little under the turf. The grass that has
   crept over the stones and the earth washed out on them are painted on it (src/render/turf.js) */
function rimMesh(L, r, put, tri) {
  slices(L, L.E, L.D, [-r, 0.04], (x, z, e) => put(x, 0, z, e), tri);
}

export { dubrovinLawns, rimMesh, turfMesh };
