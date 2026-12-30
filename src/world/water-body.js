import { WATER, onRoad, waterAt } from './data.js';
import { PATCHES, terrainH, walkLift, waterLevel } from './terrain.js';
import { bedDepth, shoreDist, shoreGrid } from './water-depth.mjs';
import { Y as POOL, poolAt, poolBed } from '../landmarks/dubrovin-plan.mjs';

/* ---------- the body of the water: where a swimmer floats and a car sinks ----------
   The surface is the one the page draws (src/world/ground.js: waterLevel less 0.1), the bed the modelled one of
   src/world/water-depth.mjs: the further from the bank, the deeper, down to 4.5 m. The page draws the water over the
   whole outline of OSM, also where its edge runs a few metres up the bank (the ground there writes no depth and the
   water fades in from a line a few metres off the outline, src/world/water.js) — so the water is the outline's, and its
   shelf starts at the outline. Not water: the dry ground of a fine patch that lays out its own bed (the pond of Olimpiskais centrs:
   there the triangles over the bank are not drawn, src/world/ground.js), and a road across the water at its own level —
   a dam, a culvert, a ford, a footbridge in a park a hand over the pond (the walk went over them before, the banks held
   only the deep water off): no room under it to swim. Under a bridge 2 m and more over the water the water is water;
   on its deck, on a pier, a quay or a slip the walk's own ground (walkLift) lies over the ground and the callers keep
   it (wetGround).
   wet(x, z) answers and leaves the surface and the bed of the point in WB, without making an object. */
const WB = { surf: 0, bed: 0, depth: 0 };
let G = null;
const SURF = new Map();   // the surface by cells of 4 m: waterLevel looks round 50 m, so a cell's own is enough
function surfaceAt(x, z) {
  const k = (Math.floor(x / 4) + 4096) * 8192 + Math.floor(z / 4) + 4096; let s = SURF.get(k);
  if (s === undefined) { if (SURF.size > 50000) SURF.clear(); s = waterLevel(Math.floor(x / 4) * 4 + 2, Math.floor(z / 4) * 4 + 2) - 0.1; SURF.set(k, s); }
  return s;
}
// a road over the water at its level: no deck 2 m over the water here nor 3 m round (the edge of a high bridge's road,
// wider than its deck, is the water beside the bridge), by cells of 2 m
const LOW = new Map();
function lowRoad(x, z) {
  const i = Math.floor(x / 2), j = Math.floor(z / 2), k = (i + 8192) * 16384 + j + 8192; let v = LOW.get(k);
  if (v === undefined) {
    const cx = i * 2 + 1, cz = j * 2 + 1; v = true;
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) if (walkLift(cx + dx, cz + dz, null) - terrainH(cx + dx, cz + dz) >= 2) { v = false; break; }
    if (LOW.size > 50000) LOW.clear(); LOW.set(k, v);
  }
  return v;
}
const onBed = (x, z) => PATCHES.some(P => P.bed && x >= P.bb[0] && x <= P.bb[2] && z >= P.bb[1] && z <= P.bb[3]);
function wet(x, z) {
  if (!WATER.length || !waterAt(x, z)) return false;
  if (poolAt(x, z)) { WB.surf = POOL.water; WB.bed = poolBed(x, z); WB.depth = POOL.water - WB.bed; return true; }   // the fountain of Dubrovin park: one wades in it
  const surf = surfaceAt(x, z), g = terrainH(x, z);
  if (g > surf + 0.25 && onBed(x, z)) return false;   // a bank the patch's own bed leaves dry
  if (onRoad(x, z, 0.5) && (g > surf + 1 || lowRoad(x, z))) return false;   // a dam, a ford, a low bridge: the road over the water; or the ground itself, the stream in a culvert under it (Kārklu iela: a footbridge 2.4 m over the water beside the street made a pit in the asphalt)
  if (!G) G = shoreGrid(WATER);
  WB.surf = surf; WB.bed = Math.min(g, surf - bedDepth(shoreDist(G, x, z))); WB.depth = surf - WB.bed;   // a patch's own bed, where it lies deeper
  return true;
}
// the ground of the walk or a wheel at (x, z) with the water's bed under it: g, the ground there without the water
// (walkLift, wheelGround); a deck, a pier or a slip — a walk lifted over the ground — is kept, unless it is overhead:
// more than 2 m over prev, the height the body or the wheel stood at
const overhead = (x, z, g, prev) => g - terrainH(x, z) < 0.25 || (prev != null && g > prev + 2);
function wetGround(x, z, g, prev = null) { return wet(x, z) && overhead(x, z, g, prev) ? Math.min(g, WB.bed) : g; }
export { WB, overhead, wet, wetGround };
