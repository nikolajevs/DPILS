import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { rest } from '../core/pause.js';
import { seriesAtlas, seriesMaterial } from '../buildings/series.js';
import { facadeMaterial, groundMaterial, roofMaterial, std } from '../render/materials.js';
import { detailTex, facadeAtlas, facadePhotos } from '../render/textures.js';
import { roofAtlas } from '../render/roof-atlas.js';
import { hook } from '../render/renderer.js';
import { SegGrid } from '../core/geometry.js';
import { lin, pip } from '../core/util.js';
import { HX, HY } from '../core/env.js';
import { inWaterPolys, waterAtRaster, waterRaster } from './water-mask.mjs';

/* ---------- world data kept for map, collisions and lookups ---------- */
const AREAS = [], LINES = [], BLD = [], WATER = [];
const ROAD = new SegGrid(40), COL = new SegGrid(20), BGRID = new Map(), STREAM = new SegGrid(20);
/* the carriageways: the streets and service roads a car drives (line classes 0–4), each segment at the half-width of
   its asphalt (src/world/streets.js fills it). COL tags of the poles the cars meet (src/world/poles.js): POLE_TAG —
   a pole a car knocks down or drives through, the walk is stopped by it as by a wall; POLE_DOWN — a knocked pole lying
   on the ground, nothing stops there */
const CARROAD = new SegGrid(30), POLE_TAG = 6, POLE_DOWN = 7;
const TRAMLINES = [];
// the building whose footprint holds the point and is solid at height y (for the line of fire, the body and the
// walkable grid alike). y defaults to 1 m — a standing body. b.base is the underside of the solid part: a canopy on
// posts (style 12) is open at the ground, so a shot or a walker at 1.7 m passes under it while its roof still stops
// a lofted grenade. b.holes are passages and courtyards cut out of the footprint: not solid, walkable and shootable.
function buildingAt(x, z, y = 1) {
  const l = BGRID.get((Math.floor(x / 60) + 2000) * 4096 + Math.floor(z / 60) + 2000); if (!l) return null;
  for (const id of l) { const b = BLD[id], bb = b.bb;
    if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && y >= (b.base || 0) && pip(x, z, b.ring) && !(b.holes && b.holes.some(h => pip(x, z, h)))) return b; }
  return null;
}
function inBuilding(x, z) { return !!buildingAt(x, z, 1); }   // holes: the passages through a house
function inWater(x, z) { return inWaterPolys(WATER, x, z); }
/* trees must not stand in water: a 4 m raster of the water polygons (0 land, 1 water, 2 by a shore) settles most
   points at once; by a shore the polygons are tested exactly with a metre of margin, streams by their drawn width.
   The raster is src/world/water-mask.mjs, the server builds the same one (server/world.mjs) */
let WMASK = null;
function waterMask() { WMASK = waterRaster(WATER, HX, HY); }   // o: the cells water touches, without the margin of m (the depth grids, src/world/ground.js)
// the point in a river, a lake or a pond (not a stream): the grenade plunges in there (src/game/nades.js, server/physics.mjs)
function waterAt(x, z) { if (!WMASK) { if (!WATER.length) return false; waterMask(); } return waterAtRaster(WMASK, WATER, x, z); }   // no water read yet: none (the raster is not cached empty)
function wetTree(x, z) {
  if (!WMASK) waterMask();
  const W = WMASK, i = Math.floor((x - W.X0) / W.S), j = Math.floor((z - W.Z0) / W.S), v = i >= 0 && j >= 0 && i < W.NX && j < W.NZ ? W.m[j * W.NX + i] : 0;
  if (v === 1) return true;
  if (v === 2 && (inWater(x, z) || inWater(x + 1.2, z) || inWater(x - 1.2, z) || inWater(x, z + 1.2) || inWater(x, z - 1.2))) return true;
  let wet = false; STREAM.near(x, z, 6, (id, d) => { if (d < STREAM.s[id * 6 + 4] + 1.0) wet = true; }); return wet;
}
// (x, z) on a carriageway or within r of its edge
function onCarriage(x, z, r = 0) { let on = false; CARROAD.near(x, z, 16, (id, d) => { if (d < CARROAD.s[id * 6 + 4] + r) on = true; }); return on; }
function onRoad(x, z, margin) { let ok = false; ROAD.near(x, z, 14, (id, d) => { if (d < ROAD.s[id * 6 + 4] + margin) ok = true; }); return ok; }
/* the shore as a contour: the water polygons' outer edges in a segment grid, built once. A capsule that steps into
   deep water is pushed back out along the bank's normal (shorePush) instead of being teleported to where it stood,
   so the walk slides along the shore the way it slides along a wall — the water holds its edge, not a hard revert. */
let SHORE = null;
function shoreGrid() {
  if (SHORE) return SHORE;
  SHORE = new SegGrid(20);
  for (const a of WATER) { const r = a.rings[0], n = r.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; SHORE.add(r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1], 0, 0); } }
  return SHORE;
}
function shorePush(x, z, r) {
  if (!inWater(x, z) || onRoad(x, z, 1.2)) return [x, z];   // a bridge or a ford over the water is walkable
  const G = shoreGrid(); let bd = 1e9, bx = 0, bz = 0, bi = -1;
  G.near(x, z, r + 3, (id, d, px, pz) => { if (d < bd) { bd = d; bx = px; bz = pz; bi = id; } });
  if (bi < 0) return [x, z];
  const s = G.s, o = bi * 6, dx = s[o + 2] - s[o], dz = s[o + 3] - s[o + 1], l = Math.hypot(dx, dz) || 1;
  let nx = -dz / l, nz = dx / l;   // the bank normal, turned to the land side
  if (inWater(x + nx * 0.6, z + nz * 0.6)) { nx = -nx; nz = -nz; }
  const push = Math.max(0, r - bd) + 0.02;
  return [x + nx * push, z + nz * push];
}

let matFac, matRoof, matPlain, matGold, matBank, M_LAND, M_STREAM, M_PAVE, M_DIRT, M_BALLAST, M_ASPH, M_MARK;   // the water's material: src/world/water.js
async function makeMaterials() {
  [STATE.facTex, STATE.facMask, STATE.facPbr, STATE.facNrm] = facadeAtlas(await facadePhotos()); await rest(); [STATE.roofTex, STATE.roofNrm] = await roofAtlas(); await rest();
  const dGrass = detailTex(0), dAsph = detailTex(1), dPave = detailTex(2), dGravel = detailTex(3); await rest();
  matFac = facadeMaterial(); matRoof = roofMaterial(); [STATE.serTex, STATE.serMask, STATE.serPbr, STATE.serNrm] = seriesAtlas(); await rest(); STATE.matSer = seriesMaterial();
  matPlain = std({ vertexColors: true, roughness: 0.85, metalness: 0 }, 'plain');
  matGold = hook(new THREE.MeshStandardMaterial({ color: lin('#e0b048'), metalness: 1, roughness: 0.25 }));
  // the bank writes depth and is drawn before the ground layers (src/world/ground.js): a hill drawn over it then hides
  // the bank behind it, instead of the bank showing through the slope (it used to be a decal tested only against the
  // deep grid, which lies ~0.9 m under the ground). The offset lets the grass win the coincident top edge.
  matBank = std({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }, 'bank');
  M_LAND = groundMaterial(dGrass, 1 / 7, 0.55, 'land'); M_PAVE = groundMaterial(dPave, 1 / 4, 0.5, 'pave'); M_DIRT = groundMaterial(dGrass, 1 / 3, 0.7, 'dirt');
  M_STREAM = groundMaterial(dGrass, 1 / 7, 0.55, 'land-stream');   // the streams drawn as lines: no macro field of the grass on them (it would lay straw and earth over the water)
  M_BALLAST = groundMaterial(dGravel, 1 / 2, 0.6, 'ballast'); M_ASPH = groundMaterial(dAsph, 1 / 4, 0.45, 'asph');
  M_MARK = std({ vertexColors: true, roughness: 0.8, metalness: 0, depthWrite: false }, 'mark'); M_MARK.userData.nearOnly = 1;   // a touch screen draws the markings only as far as the detail of the houses (src/render/near.js)
}

export { AREAS, BGRID, BLD, CARROAD, COL, LINES, M_ASPH, M_BALLAST, M_DIRT, M_LAND, M_MARK, M_PAVE, M_STREAM, ROAD, STREAM, TRAMLINES, WATER, WMASK, buildingAt, inBuilding, inWater, makeMaterials, matBank, matFac, matGold, matPlain, matRoof, onCarriage, onRoad, POLE_DOWN, POLE_TAG, shorePush, waterAt, waterMask, wetTree };
