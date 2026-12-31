import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { rest } from '../core/pause.js';
import { seriesMaterial } from '../buildings/series.js';
import { facadeMaterial, groundMaterial, roofMaterial, std } from '../render/materials.js';
import { detailTex } from '../render/textures.js';
import { facadeAtlas, roofAtlas, seriesAtlas } from '../render/atlases.js';
import { skinned } from '../render/wall-grain.js';
import { hook } from '../render/renderer.js';
import { SegGrid } from '../core/geometry.js';
import { lin, pip } from '../core/util.js';
import { HX, HY } from '../core/env.js';
import { whAt } from '../buildings/warehouses.mjs';
import { inWaterPolys, waterAtRaster, waterRaster } from './water-mask.mjs';
import { WH } from './walkgrid.js';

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
// walkable grid alike). y is absolute; without it (null) a standing body. A canopy on posts (style 12, b.base > 0) is
// open at the ground: a walker, a shot, a look pass under its plate, which lies level from b.y0 to b.y (absolute, as it
// is drawn) and stops what comes from above. b.holes are passages and courtyards cut out of the footprint: not solid, walkable and shootable.
// A hollow warehouse (src/buildings/warehouses.mjs) carries wh: its room is open below the ceiling, its gates and doors
// below their lintels, its crates and racks are solid up to their tops (whAt answers for a point in its outline). solid: the footprint as the
// builders place things by (a tree, a lamp, a parked car do not stand in a hall)
function buildingAt(x, z, y = null, solid = false) {
  const l = BGRID.get((Math.floor(x / 60) + 2000) * 4096 + Math.floor(z / 60) + 2000); if (!l) return null;
  for (const id of l) { const b = BLD[id], bb = b.bb;
    if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && !(b.base > 0 && (y == null || y < b.y0)) && pip(x, z, b.ring) && !(b.holes && b.holes.some(h => pip(x, z, h)))) {
      if (b.wh && !solid) { const w = whAt(b, x, z, y); if (!w) continue; return w; }
      return b;
    } }
  return null;
}
function inBuilding(x, z) { return !!buildingAt(x, z, null, true); }   // holes: the passages through a house; a hall counts whole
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
let matFac, matRoof, matPlain, matGold, matBank, M_LAND, M_STREAM, M_PAVE, M_DIRT, M_BALLAST, M_ASPH, M_MARK, M_WALK, M_WALK_ASPH;   // the water's material: src/world/water.js
async function makeMaterials() {
  await facadeAtlas(STATE); await rest(); await roofAtlas(STATE); await rest();
  const dGrass = detailTex(0), dAsph = detailTex(1), dPave = detailTex(2), dGravel = detailTex(3), dEarth = detailTex(4); await rest();
  matFac = facadeMaterial(); matRoof = roofMaterial(); seriesAtlas(STATE); await rest(); STATE.matSer = seriesMaterial();
  matPlain = std({ vertexColors: true, roughness: 0.85, metalness: 0 }, 'plain', s => skinned(s, undefined, undefined, undefined, true));   // the other plain things: concrete, or what their vertices say (src/core/stuff.mjs)
  matGold = hook(new THREE.MeshStandardMaterial({ color: lin('#e0b048'), metalness: 1, roughness: 0.25 }));
  // the bank writes depth and is drawn before the ground layers (src/world/ground.js): a hill drawn over it then hides
  // the bank behind it, instead of the bank showing through the slope (it used to be a decal tested only against the
  // deep grid, which lies ~0.9 m under the ground). The offset lets the grass win the coincident top edge.
  matBank = std({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }, 'bank');
  M_LAND = groundMaterial(dGrass, 1 / 7, 0.55, 'land'); M_PAVE = groundMaterial(dPave, 1 / 4, 0.5, 'pave'); M_DIRT = groundMaterial(dEarth, 1, 0.5, 'dirt');
  M_STREAM = groundMaterial(dGrass, 1 / 7, 0.55, 'land-stream');   // the streams drawn as lines: no macro field of the grass on them (it would lay straw and earth over the water)
  M_BALLAST = groundMaterial(dGravel, 1 / 2, 0.6, 'ballast'); M_ASPH = groundMaterial(dAsph, 1 / 4, 0.45, 'asph');
  M_WALK = groundMaterial(dPave, 1 / 4, 0.5, 'pave', '', null, WH); M_WALK_ASPH = groundMaterial(dAsph, 1 / 4, 0.45, 'asph', '', null, WH);   // the raised sidewalks
  M_MARK = groundMaterial({ userData: { hard: 'paint' } }, 1, 1, 'mark'); M_MARK.userData.nearOnly = 1;   // a touch screen draws the markings only as far as the detail of the houses (src/render/near.js)
}

export { AREAS, BGRID, BLD, CARROAD, COL, LINES, M_ASPH, M_BALLAST, M_DIRT, M_LAND, M_MARK, M_PAVE, M_STREAM, M_WALK, M_WALK_ASPH, ROAD, STREAM, TRAMLINES, WATER, WMASK, buildingAt, inBuilding, inWater, makeMaterials, matBank, matFac, matGold, matPlain, matRoof, onCarriage, onRoad, POLE_DOWN, POLE_TAG, waterAt, waterMask, wetTree };
