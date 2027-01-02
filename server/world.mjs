/* The city for the server: building outlines with heights and the ground, read from the same files the page uses
   (citydata.js, terrain.js, fortress.js), so the server can tell whether a wall stands in the line of fire. The ground is
   the page's: the 5 m grid of the lidar ground points, levelled along the railways and the dams, at the fortress, the
   speedway and the cutting of Latgales iela (src/world/terrain-level.mjs), with its 1 m detail and the patches of the
   crossings, and the earthworks of the fortress on it (src/fortress/works.mjs). What the page changes in the ground goes
   into those modules: a bot stands at the server's height, and online every metre of difference shows him sunk or in the air.
   The holes of a footprint are open as in the page: closed courtyards (the inner rings of the data) and the
   through-passages (проезды) whose openings a model cuts, both from src/buildings/passage-holes.mjs — the very list the
   page's buildingAt uses, so online a bullet, a grenade and a bot pass a courtyard or a passage as in the training game. */
import { trunkIndex } from './ac-visibility.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makePhysics } from './physics.mjs';
import { openHouses } from './loot-rooms.mjs';
import { foliageFromData } from './foliage.mjs';
import { fenceIndex } from '../src/world/fence-shots.mjs';
import { footprintHoles } from '../src/buildings/passage-holes.mjs';
import { CANOPY_SKIP, bboxOf, canopyPlate, floorLevel, footprints, hallWalls, pip as ringPip, rampY, storeyOf, warehousePlans, whAt, whOpen } from '../src/buildings/warehouses.mjs';
import { CAGE_W, LANDING, buildingRecords, houseOpen, housePlans, houseWalls, yardObstacles } from '../src/buildings/houses.mjs';
import { shopBase, shopDoors, shopPlans, shopRamps } from '../src/buildings/shops-plan.mjs';
import { darbaOf } from '../src/buildings/darba-houses.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { FS, fortPond, fortPrep, fortStops, fortY, gateWays, gatesOf, inFort, inGateHouse, noHouse } from '../src/fortress/works.mjs';
import { GUARD_RAILS, RAIL_RADIUS, guardRailPosts } from '../src/world/guard-rails.mjs';
import { OC_RAIL, PARK_WALL, parkWalls } from '../src/world/landmark-fences.mjs';
import { garrisonOf } from './garrison.mjs';
import { fortYardWalls } from '../src/fortress/yard-plan.mjs';
import { handPlans } from '../src/fortress/hall-plans.mjs';
import { lmW } from '../src/landmarks/frame.mjs';
import { landmarkPlans } from '../src/landmarks/hand-plans.mjs';
import { spwPlates, spwPosts } from '../src/speedway/yard-plan.mjs';
import { doorSteps, rampFeet, rampUp, underRamp, yardWays } from '../src/fortress/ramps.mjs';
import { lotWalls, rgSolids } from '../src/landmarks/rigas-street.mjs';
import { at as paradesAt } from '../src/landmarks/parades-street.mjs';
import { vkSolids } from '../src/landmarks/valkas-street.mjs';
import { saSolids } from '../src/landmarks/saules-street.mjs';
import { kvSolids } from '../src/landmarks/valdemara-street.mjs';
import { A as cietoksna, B as cietoksnaWest, ctSolids } from '../src/landmarks/cietoksna-street.mjs';
import { spSolids } from '../src/landmarks/sporta-street.mjs';
import { V as kandavas, kaSolids } from '../src/landmarks/kandavas-street.mjs';
import { viSolids } from '../src/landmarks/viestura-street.mjs';
import { N as vienibas, vnSolids } from '../src/landmarks/vienibas-street.mjs';
import { smSolids } from '../src/landmarks/smilsu-street.mjs';
import { kuSolids } from '../src/landmarks/kaunas-street.mjs';
import { jnSolids } from '../src/landmarks/jatnieku-street.mjs';
import { vaSolids } from '../src/landmarks/varsavas-street.mjs';
import { jeSolids } from '../src/landmarks/jelgavas-street.mjs';
import { pkSolids } from '../src/landmarks/piekrastes-street.mjs';
import { A as stacijas, stSolids } from '../src/landmarks/stacijas-street.mjs';
import { DP_BLOCKS, DP_LOW, DP_WALLS, LAID, Y as POOL, lay, poolAt, poolBed } from '../src/landmarks/dubrovin-plan.mjs';
import { lcSolids } from '../src/landmarks/lacplesa-street.mjs';
import { FUEL_DROP, fuelFences, fuelWorld } from '../src/landmarks/fuel-plan.mjs';
import { depoFences, depoWorld } from '../src/landmarks/depo-plan.mjs';
import { ksWorld } from '../src/landmarks/ksenukai-plan.mjs';
import { beyond, borderWorld } from '../src/landmarks/border-plan.mjs';
import { SERVICE_DROP, serviceWorld } from '../src/landmarks/service-plan.mjs';
import { TV_F, tvFloor, tvWorld } from '../src/landmarks/tv-tower-plan.mjs';
import { detailAt, detailTiles, layGround, terrainDetail, terrainHeights } from '../src/world/terrain-code.mjs';
import { waterAtRaster, waterRaster } from '../src/world/water-mask.mjs';
import { bedDepth, shoreDist, shoreGrid } from '../src/world/water-depth.mjs';
import { karkluPatch } from '../src/world/karklu-profile.mjs';
import { latgalesPatch } from '../src/world/latgales-profile.mjs';
import { detailKeep, levelGround } from '../src/world/terrain-level.mjs';
import { northPatch } from '../src/world/vidzemes-north.mjs';
import { SIDES, covered, nearTunnel, sideBy, tunnelWays, tunnelY } from '../src/world/vidzemes-tunnel.mjs';
import { vidzemesPatch } from '../src/world/vidzemes-profile.mjs';
import { RA, archPatchOffset as patchOffset, archTraceGround, makeRigasArchPatch } from '../src/world/rigas-arch-profile.mjs';
import { dubrovinLawns } from '../src/world/dubrovin-lawns.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const cell = (x, z) => (Math.floor(x / 60) + 2000) * 4096 + Math.floor(z / 60) + 2000;
function pip(x, z, r) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
// a ring of the data: deltas in decimetres → absolute metres (src/core/util.js dec)
function dec(a) { const o = new Float32Array(a.length); let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o[i] = x / 10; o[i + 1] = z / 10; } return o; }

const glob = (f, k) => { try { const s = read(f); return JSON.parse(s.slice(s.indexOf('=', s.indexOf('window.' + k)) + 1).replace(/;\s*$/, '')); } catch (e) { console.log(`world: no ${f} (${e.message})`); return null; } };
// Also used by the clearance tests, without the terrain and navigation grids.
export function loadBuildingPlans() {
  const cs = read('citydata.js'), C = JSON.parse(cs.slice(cs.indexOf('=') + 1).replace(/;\s*$/, ''));
  C.b = buildingRecords(C.b);
  const YD = glob('yards.js', 'YARDS'), FN = glob('fences.js', 'FENCES'), obstacles = yardObstacles(glob('gardens.js', 'GARDENS'), FN, YD);
  const fp = footprints(C.b, dec), halls = warehousePlans(C.b, dec, footprintHoles, fp), homes = housePlans(C.b, dec, footprintHoles, darbaOf, fp, obstacles);
  for (const [id, p] of handPlans(C.b, dec)) homes.set(id, p);   // the arsenals of the fortress and its smithy
  shopDoors(homes, C.b, dec, fp);
  for (const [id, p] of landmarkPlans(C.b, dec)) { halls.delete(id); homes.set(id, p); }   // the landmarks one can walk into
  const shops = shopPlans(C.b, dec, footprintHoles, fp, obstacles);
  return { C, Y: YD, FN, obstacles, halls, homes, shops, other: fp.other };
}

/* The hedges round the cannon fountain in the fortress garden (the altar of the siege) and the fence of the garden leave
   gaps of 2–3 m, too narrow for the 4 m cells of the bots' routes: without these ways no attacker found one to the altar.
   Each runs from the fountain (its bearing, degrees from +x towards +z) through the gaps of all the rings */
const GARDEN = [-2815.6, -442.5];
const GARDEN_WAYS = [298, 30.5, 121.5, 209.5].flatMap(deg => { const nx = Math.cos(deg * Math.PI / 180), nz = Math.sin(deg * Math.PI / 180); return [28, 36, 44, 52, 58].map(r => ({ x: GARDEN[0] + nx * r, z: GARDEN[1] + nz * r, nx, nz, w: 2 })); });

/* The works of the fortress as the page draws them (src/fortress/works.mjs, on the lidar of fortress-relief.js). site: the
   ground of the city, which goes on where they end; zero: that of the page above sea level. ground: both together, and with
   y, the height one asks from, the floor of a passage or the rampart over it, the bridge or the moat under it (over: such
   a place; top: the uppermost of them). A point takes some µs to find among the triangles and a bullet or a look asks for
   one every 0.2 m, so the nodes of a 1 m lattice are kept once asked for and the height is taken between them; by a wall,
   where they differ, the quarters of the metre are kept. stops: the walls a body goes round; ways: the passages of the gates
   (navDoors of the bots); solid: the masonry of a gate beside its passage */
function fortressGround(gates, LAND, site, zero) {
  if (!gates) return { ground: site, top: site, over: () => false, stops: [], ways: [], solid: () => false };
  fortPrep(LAND, gates, zero);
  const L = FS.land, X0 = Math.floor(L.x0) - 1, Z0 = Math.floor(L.z0) - 1, NX = Math.ceil(L.x1) + 2 - X0, NZ = Math.ceil(L.z1) + 2 - Z0, H = new Float32Array(NX * NZ).fill(NaN), steep = new Map();
  const exact = (x, z, y = null) => { const h = fortY(x, z, y); return h === h ? h : site(x, z); }, node = (i, j) => H[j * NX + i] = exact(X0 + i, Z0 + j);
  const over = (x, z) => inFort(x, z, 60) && gates.some(g => { const dx = x - g.f[0], dz = z - g.f[1]; if (dx * dx + dz * dz > g.far * g.far) return false; const u = dx * g.f[2] + dz * g.f[3], s = Math.abs(dz * g.f[2] - dx * g.f[3]); return u > (g.deck ? g.deck[0][0] - 5 : -g.a - 0.5) && u < g.a2 + 0.5 && s < (u < 0 && g.deck ? 10 : g.W + 1); });
  function ground(x, z, y = null) {
    if (!(x > X0 && z > Z0 && x < X0 + NX - 2 && z < Z0 + NZ - 2)) return site(x, z);
    if (y != null && over(x, z)) return exact(x, z, y);
    const gx = x - X0, gz = z - Z0, i = Math.floor(gx), j = Math.floor(gz), k = j * NX + i; let a = H[k], b = H[k + 1], c = H[k + NX], d = H[k + NX + 1];
    if (a !== a) a = node(i, j); if (b !== b) b = node(i + 1, j); if (c !== c) c = node(i, j + 1); if (d !== d) d = node(i + 1, j + 1);
    const fx = gx - i, fz = gz - j;
    if (Math.max(a, b, c, d) - Math.min(a, b, c, d) > 0.9) {
      let t = steep.get(k); if (!t) steep.set(k, t = new Float32Array(16).fill(NaN));
      const u = Math.floor(fx * 4), v = Math.floor(fz * 4), q = v * 4 + u; return t[q] === t[q] ? t[q] : t[q] = exact(X0 + i + (u + 0.5) / 4, Z0 + j + (v + 0.5) / 4);
    }
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
  }
  return { ground, over, top: (x, z) => over(x, z) ? Math.max(ground(x, z), exact(x, z, 1e3)) : ground(x, z), stops: fortStops(), ways: gateWays(), solid: inGateHouse };
}

// pageWalls false: without the walls only the page has (tools/page-walls.mjs, which finds them)
export function loadWorld({ pageWalls = true } = {}) {
  const t0 = Date.now(), { C, Y: YD, FN, obstacles, halls, homes, shops } = loadBuildingPlans();
  const B = [], byId = [], grid = new Map(), FT = glob('fortress.js', 'FORTRESS'), LAND = glob('fortress-relief.js', 'FORT_LAND'), gates = FT && FT.rings && LAND ? gatesOf(FT) : null; let nHoles = 0;
  const file = b => { const bb = b.bb; B.push(b); for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); } return b; };
  const dropped = new Set([...shops.values(), ...homes.values()].flatMap(p => p.drop || []));   // the canopies in the data that a store or a landmark draws itself: the page has nothing solid there
  for (let id = 0; id < C.b.length; id++) {
    const rec = C.b[id], rings = rec.slice(7).filter(r => r && r.length >= 6).map(dec); if (!rings.length || CANOPY_SKIP.has(id) || dropped.has(id) || FUEL_DROP.has(id) || SERVICE_DROP.has(id)) continue;
    const ring = rings[0], holes = footprintHoles(id, rings);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
    if (gates && noHouse(gates, (x0 + x1) / 2, (z0 + z1) / 2)) continue; nHoles += holes.length;   // a gate or a casemate of the fortress: its works say what stands there
    const top = rec[1] / 10, b = { ring, bb: [x0, z0, x1, z1], top, base: 0, holes: holes.length ? holes : null, canopy: rec[0] === 12, kind: rec[0] }; byId[id] = file(b);
  }
  for (const [id, p] of shops) if (p.osm) byId[id] = file({ ring: p.outer, bb: bboxOf(p.outer), top: p.h, base: 0, holes: null, canopy: false });   // a store built after the cadastre extract
  const ts = read('terrain.js'), head = JSON.parse(ts.match(/window\.TERRAIN\s*=\s*(\{.*?\});/)[1]), str = k => { const m = ts.match(new RegExp(`window\\.TERRAIN\\.${k}\\s*=\\s*'([^']*)'`)); return m ? m[1] : null; };
  const T = { ...head, h: str('h'), dm: str('dm'), dh: str('dh') }, q = terrainHeights(T);   // the text of src/world/terrain-code.mjs, as the page reads it
  // the ground the page levels before it builds on it (the railways, the dams, the fortress, the speedway, the cutting of
  // Latgales iela): the same steps on the same grid, and the 1 m detail of the lidar left out there (terrain-level.mjs)
  const keep = new Float32Array(q.length).fill(1); for (const _ of levelGround(T, q, keep, C, dec, LAND));
  const det = terrainDetail(T), D = det ? layGround(T, q, detailTiles(T, det, detailKeep(T, keep)), LAID, lay) : null;
  const raw = (x, z) => {
    let gx = (x - head.x0) / head.step, gz = (z - head.z0) / head.step; gx = Math.max(0, Math.min(head.nx - 1.001, gx)); gz = Math.max(0, Math.min(head.nz - 1.001, gz));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * head.nx + i, a = q[k], b = q[k + 1], c = q[k + head.nx], d = q[k + head.nx + 1];
    return ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) * 0.1;
  };
  const ref = raw(-1487, 1263), baseGround = D ? (x, z) => raw(x, z) + detailAt(D, x, z) - ref : (x, z) => raw(x, z) - ref;
  const arch = makeRigasArchPatch(baseGround), vidzemes = vidzemesPatch(baseGround), karklu = karkluPatch(baseGround);
  const north = northPatch(baseGround), latgales = latgalesPatch(baseGround, ref);
  const site = (x, z) => baseGround(x, z) + patchOffset(arch, x, z) + patchOffset(vidzemes, x, z)
    + patchOffset(karklu, x, z) + patchOffset(north, x, z) + patchOffset(latgales, x, z);
  const works = fortressGround(gates, LAND, site, head.base + ref);   // site: without the works of the fortress
  const PK = glob('parks.js', 'PARKS'), lawns = dubrovinLawns(C, PK, dec, site);
  const lawnLift = (x, z) => !lawns ? 0 : poolAt(x, z) ? POOL.water - site(x, z) : lawns.height(x, z);   // in the fountain of Dubrovin park the surface, as in every water here
  // with y, the height one asks from, the floor of the tunnel by Vidzemes iela or the embankment over it, as in the gates of the fortress
  const ground = (x, z, y = null) => nearTunnel(x, z) ? tunnelY(x, z, y, site(x, z)) : works.ground(x, z, y) + lawnLift(x, z);
  // the water: the polygons of the page (areas of class 0) in the page's own raster (src/world/water-mask.mjs). The lidar
  // grid lies flat on the water's surface, so the ground there is the surface a grenade plunges through (physics.mjs)
  const wpolys = C.a.filter(a => a[0] === 0 && !(LAND && fortPond(dec(a[1])))).map(a => { const rings = a.slice(1).map(dec), r = rings[0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return { rings, bb: [x0, z0, x1, z1] }; });
  const wmask = waterRaster(wpolys, C.hx, C.hy), waterAt = (x, z) => waterAtRaster(wmask, wpolys, x, z), water = (x, z) => waterAt(x, z) ? ground(x, z) : null;
  // a point inside the outline but in a hole (a courtyard, a passage) is open, as in the page's buildingAt (src/world/data.js)
  // a hollow warehouse (src/buildings/warehouses.mjs): its room, gates and crates answer by whAt, as in the page
  let lastCell = -1, lastList;   // a look or a bullet asks step by step along its line: mostly the same cell again
  function buildingAt(x, z, y = null) { const c = cell(x, z); if (c !== lastCell) { lastCell = c; lastList = grid.get(c); } const l = lastList; if (!l) return null; for (const b of l) { const bb = b.bb; if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && !(b.base > 0 && (y == null || y < b.y0)) && pip(x, z, b.ring) && !(b.holes && b.holes.some(h => pip(x, z, h)))) { if (!b.wh) return b; const w = whAt(b, x, z, y); if (w) return w; } } return null; }
  // the halls: their floor a little over the ground in the middle (the page levels it at the highest ground inside), the
  // walls a margin for the bots (walkable), the openings the bots' routes go through (navDoors), and the walls a straight
  // line of a route must not cross (wallCross: the walls are thinner than the samples of a line)
  // the homes (src/buildings/houses.mjs) the same way: their floor on the plinth over the level the house stands at
  // (the page's: the upper side of its outline, at most 2.5 m over its lowest point), their windows and storeys open
  const plans = new Map([...halls, ...homes, ...shops]), hallSegs = new SegGrid(20), navDoors = [], hallGrid = new Map(), tightSegs = new SegGrid(20);   // tightSegs: the walls of a house whose ways are all in its navs (hand-plans.mjs tight): no cell of a route holds one
  function level(ring) {
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < ring.length; i += 2) { const t = site(ring[i], ring[i + 1]); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    return Math.min(hi - 0.15, lo + 2.5);
  }
  const planFloor = p => floorLevel(p, level(p.ring || p.outer), site);   // on the ground of the city, as in the page, also at the foot of a rampart
  for (const b of B) if (b.canopy) Object.assign(b, canopyPlate(b.top, level(b.ring)));   // a canopy on posts, open at the ground
  // the filling stations (src/landmarks/fuel-plan.mjs) as the page builds them: the plates of the canopies, the shops, the
  // pumps and the columns; their numbers come after those of the data
  // the car services (src/landmarks/service-plan.mjs) the same way
  const fuel = fuelWorld(site), repair = serviceWorld(site), depo = depoWorld(site), ks = ksWorld(site), post = borderWorld(site), addB = b => {
    B.push(b); const bb = b.bb ||= bboxOf(b.ring);
    for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); }
    return b;
  };
  for (const p of fuel.plates) addB({ ring: p.ring, top: p.y - p.y0 + p.H, base: p.base, y0: p.y0, y: p.y, holes: null, canopy: true });
  const beside = [...homes.values()].flatMap(p => (p.solids || []).map(o => ({ ...o, f: p.f })));   // the colonnades and the bell tower beside a landmark
  for (const o of beside) addB({ ring: o.ring, top: o.y, y: o.y, base: 0, holes: null, prop: true });
  for (const o of DP_BLOCKS) addB({ ring: o.ring, top: o.y - o.base, y: o.y, base: 0, holes: null, prop: true });   // the steles, the figure of Dubrovins
  for (const p of [...ks.plates, ...post.plates, ...spwPlates()]) addB({ ...p, holes: null, canopy: true });
  const tower = tvWorld(site(TV_F[0], TV_F[1])); for (const p of tower.plates) addB({ ...p });   // the decks of the TV tower (src/landmarks/tv-tower-plan.mjs)
  for (const o of [...fuel.solids, ...repair.solids, ...depo.solids, ...ks.solids, ...post.solids]) addB({ ring: o.ring, bb: o.bb, top: o.ht, y: o.y, base: 0, holes: null, prop: true });
  for (const p of [...fuel.shops, ...repair.halls]) { const id = C.b.length + plans.size; byId[id] = addB({ ring: p.outer, top: p.h, base: 0, holes: null }); plans.set(id, p); }
  for (const [id, p] of plans) {
    const b = byId[id]; if (!b) continue; b.plan = p; let cx = 0, cz = 0; const n = p.inner.length >> 1; for (let i = 0; i < n; i++) { cx += p.inner[2 * i] / n; cz += p.inner[2 * i + 1] / n; }
    if (p.house) {
      if (p.ser || p.hand) {   // a standard block: its walls on the rectangle of its series (the page's BLD ring); an arsenal of the fortress: on its measured outline
        b.ring = p.outer; b.bb = bboxOf(p.outer);
        for (let i = Math.floor(b.bb[0] / 60); i <= Math.floor(b.bb[2] / 60); i++) for (let j = Math.floor(b.bb[1] / 60); j <= Math.floor(b.bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = grid.get(k); if (!l) grid.set(k, l = []); if (!l.includes(b)) l.push(b); }
      }
      const fa = planFloor(p);
      b.wh = p.wh ? p.wh(fa) : houseOpen(p, fa, fa - p.yb); b.walls = p.botWalls ? p.botWalls() : houseWalls(p, hallWalls);
    } else if (p.shop) { const fa = planFloor(p); b.wh = whOpen(p, fa, p.h, shopBase(p, level(p.outer), fa)); b.wh.ways = shopRamps(p, fa, site, plans); b.shop = true; b.walls = hallWalls(p); }
    else { b.wh = whOpen(p, site(cx, cz) + 0.05, p.h); b.walls = hallWalls(p); }
    for (const w of b.walls) { hallSegs.add(w[0], w[1], w[2], w[3], 0, 0); if (p.tight) tightSegs.add(w[0], w[1], w[2], w[3], 0, 0); }
    for (const d of p.doors) navDoors.push({ x: d.x - d.nx * 0.2, z: d.z - d.nz * 0.2, nx: d.nx, nz: d.nz, w: d.w });
    if (p.navs) navDoors.push(...p.navs);   // the arches between its halls
    const m = p.shop ? 16 : 0, bb = [b.bb[0] - m, b.bb[1] - m, b.bb[2] + m, b.bb[3] + m];   // the ramps before a shop
    for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = hallGrid.get(k); if (!l) hallGrid.set(k, l = []); l.push(b); }
  }
  // the walls of the fortress and its gates, for the bots (walkable, wallCross); the passages of the gates among the openings
  const fortStops = new SegGrid(20); for (const w of works.stops) fortStops.add(w[0], w[1], w[2], w[3], w[4], 0);
  navDoors.push(...works.ways, ...GARDEN_WAYS, ...yardWays(), ...tunnelWays());
  const wallBy = (x, z, r) => { let hit = sideBy(x, z, r); if (inFort(x, z, r)) fortStops.near(x, z, r, () => { hit = true; }); tightSegs.near(x, z, r, () => { hit = true; }); return hit; };   // a wall of the fortress, of a tight house or a side of the tunnel within r: a cell of a route is no way through it
  const segX = (ax, az, bx, bz, cx, cz, dx, dz) => { const d1x = bx - ax, d1z = bz - az, d2x = dx - cx, d2z = dz - cz, den = d1x * d2z - d1z * d2x; if (Math.abs(den) < 1e-12) return false; const t = ((cx - ax) * d2z - (cz - az) * d2x) / den, u = ((cx - ax) * d1z - (cz - az) * d1x) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
  function wallCross(x0, z0, x1, z1) {
    if (!plans.size) return false;
    for (const w of SIDES) if (segX(x0, z0, x1, z1, ...w)) return true;
    const seen = new Set(), L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 30));
    if (inFort((x0 + x1) / 2, (z0 + z1) / 2, L / 2)) {
      const S = fortStops.s, m = Math.max(1, Math.ceil(L / 12)); let hit = false;
      for (let k = 0; k < m && !hit; k++) { const t = (k + 0.5) / m; fortStops.near(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, L / m / 2, i => { hit ||= segX(x0, z0, x1, z1, S[6 * i], S[6 * i + 1], S[6 * i + 2], S[6 * i + 3]); }); }
      if (hit) return true;
    }
    for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const b of hallGrid.get((Math.floor(x / 60) + di + 2000) * 4096 + Math.floor(z / 60) + dj + 2000) || []) {
        if (seen.has(b)) continue; seen.add(b); const bb = b.bb;
        if (Math.max(x0, x1) < bb[0] || Math.min(x0, x1) > bb[2] || Math.max(z0, z1) < bb[1] || Math.min(z0, z1) > bb[3]) continue;
        for (const w of b.walls) if (segX(x0, z0, x1, z1, w[0], w[1], w[2], w[3])) return true;
      } }
    return false;
  }
  // the roof over (x, z): the absolute height of the top of the house whose outline holds the point (a courtyard and a
  // passage are open; a canopy on posts does not count), null under the open sky. The drones of the «Горячие небеса»
  // (drones.mjs) keep above it and tell a body in a room from one in the street by it
  function roofOver(x, z) {
    if (covered(x, z)) return site(x, z);   // the tunnel under the railway
    if (works.over(x, z)) { const y = works.top(x, z); if (y > ground(x, z) + 1) return y; }   // the passage of a gate, under the rampart
    if (inFort(x, z)) { const up = rampUp(x, z); if (up != null) return ground(x, z) + up + 0.3; }   // the steps and the terraces of the arsenals
    const l = grid.get(cell(x, z)); if (!l) return null; let top = null;
    for (const b of l) {
      const bb = b.bb; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3] || b.base > 0 || !pip(x, z, b.ring) || (b.holes && b.holes.some(h => pip(x, z, h)))) continue;
      const y = b.wh ? b.wh.roof ? b.wh.roof(x, z) : b.wh.top : ground(x, z) + b.top; if (y != null && (top == null || y > top)) top = y;   // wh.roof: a house of parts of different heights (null: open sky)
    }
    return top;
  }
  /* the house of several storeys round (x, z) as the drones search it from outside (drone-sweep.mjs): its outline, its
     storeys and its open windows — the middle of each, its outward normal, its storey and half its width and height (the
     panes of one opening are one window). null: no such house there, or one with no window. Worked out once a house, when somebody asks */
  const tall = b => b.plan?.house && b.plan.floors > 1;
  function facadeAt(x, z) {
    for (const b of grid.get(cell(x, z)) || []) {
      const bb = b.bb; if (!tall(b) || x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3] || !ringPip(x, z, b.ring) || (b.holes && b.holes.some(h => ringPip(x, z, h)))) continue;
      return facadeOf(b);
    }
    return null;
  }
  function facadeOf(b) {
    if (b.facade !== undefined) return b.facade;
    const p = b.plan, lvl = b.wh.level ?? b.wh.gb ?? b.wh.floor - p.yb, wins = [];   // what the heights of its windows are over (gb: of a plan from the void kit, 0)
    for (const w of p.gaps?.length ? p.gaps : p.wins) {
      const m = (w.s0 + w.s1) / 2, y = (w.y0 + w.y1) / 2, q = { x: w.x1 + w.tx * m, y: lvl + y, z: w.z1 + w.tz * m, nx: w.nx, nz: w.nz, f: storeyOf(p, lvl + y - b.wh.floor), hw: (w.s1 - w.s0) / 2, hh: (w.y1 - w.y0) / 2 };
      const o = wins.find(o => o.nx * q.nx + o.nz * q.nz > 0.7 && Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) < 1.4);
      if (!o) wins.push(q); else { o.hw = Math.max(o.hw, Math.hypot(o.x - q.x, o.z - q.z) + q.hw); o.hh = Math.max(o.hh, Math.abs(o.y - q.y) + q.hh); }
    }
    return b.facade = wins.length ? { ring: p.outer, floors: p.floors, wins } : null;
  }
  // the same for every such house within R of (x, z): a blast there (panes.mjs)
  function facadesNear(x, z, R) {
    const o = new Set();
    for (const cx of new Set([x - R, x + R])) for (const cz of new Set([z - R, z + R])) for (const b of grid.get(cell(cx, cz)) || []) { const bb = b.bb; if (tall(b) && x > bb[0] - R && x < bb[2] + R && z > bb[1] - R && z < bb[3] + R && facadeOf(b)) o.add(b.facade); }
    return o;
  }
  // the floor a body stands on at (x, z): the ground, or the floor of a hall or the ground floor of a home over it. y: the
  // height of its feet, where one ground lies over another (the gates of the fortress)
  function floorAt(x, z, y = null) {
    const g = ground(x, z, y), deck = y != null && y > g + 5 ? tvFloor(tower.plates, x, z, y, ringPip) : null; if (deck != null) return deck;   // up on the TV tower
    const near = hallGrid.get(cell(x, z)) || [];
    for (const b of near) if (b.wh.ways) for (const r of b.wh.ways) if (ringPip(x, z, r.ring)) return rampY(r, x, z);   // the steps in the doorway of an arsenal, the ramps of a shop, also of one into the hall next door
    for (const b of near) { const w = b.wh, ib = w.ib; if (x >= ib[0] && x <= ib[2] && z >= ib[1] && z <= ib[3] && w.floor > g && ringPip(x, z, w.inner)) {
      if (w.ramps) for (const r of w.ramps) if (r.entry && ringPip(x, z, r.ring)) return rampY(r, x, z);   // the steps inside the door of a standard block
      if (w.stand) return Math.max(g, w.stand(x, z, w.floor + 0.5));
      const low = w.lows?.find(q => ringPip(x, z, q.ring)); return low ? Math.max(g, low.y) : w.floor; } }   // lows: a part of the ground floor lower than the rest, a yard within the outline (the gym and the recess of src/landmarks/du-parades-plan.mjs)
    if (inFort(x, z)) { const up = doorSteps(x, z); if (up != null && up > g) return up; }   // the steps before the doors of the artillery arsenal
    return g;
  }
  /* the windows a marksman climbs the stairs to (bots.mjs, as to a roof by a fire ladder): in a house with stair cages
     (houses.mjs), from a door up its cage to an odd storey — its last flight ends on the back landing, where the cage
     opens onto the storey — out through the cage's doorway and straight to a window of that storey with nothing in the
     way. One a house, the first door that has one. path: [x, z, feet] from the foot outside the door to the window */
  let POSTS = null;
  function stairPosts() {
    if (POSTS) return POSTS; POSTS = [];
    for (const [id, p] of plans) {
      const b = byId[id];
      if (p.posts && b?.wh) for (const q of p.posts) {   // a landmark knows its stairs: the path from its door, heights over its floor
        const fa = b.wh.floor, path = q.path.map(([x, z, y], i) => [x, z, i ? fa + y : floorAt(x, z)]), [x, z, g] = path[0], y = fa + q.y, L = Math.hypot(path[1][0] - x, path[1][1] - z) || 1;
        const nx = (x - path[1][0]) / L, nz = (z - path[1][1]) / L;
        POSTS.push({ L: { stairs: true, path, x: x - nx * 1.3, z: z - nz * 1.3, nx, nz, g, yr: y, wt: y, spot: q.spot }, bld: b });
      }
      if (!p.house || !p.block || p.floors < 2 || !b || !b.wh) continue;
      const fa = b.wh.floor, gb = fa - p.yb, fh = p.fh;
      for (let di = 0; di < p.doors.length; di++) {
        const d = p.doors[di], o = d.o || p.o, XZ = (u, v) => [o.cx + o.ux * u - o.uz * v, o.cz + o.uz * u + o.ux * v],   // (d.o: the frame of a wing of a block, houses.mjs kimWings)
          fl = p.flights.filter(f => f.cage === di).sort((a, c) => a.k - c.k), f = fl.length % 2 ? fl.length : fl.length - 1; if (f < 1) continue;
        const path = [], P = (x, z, y) => path.push([x, z, y]), g0 = floorAt(d.x + d.nx * 1.3, d.z + d.nz * 1.3);
        P(d.x + d.nx * 1.3, d.z + d.nz * 1.3, g0); P(d.x + d.nx * 0.1, d.z + d.nz * 0.1, d.lo != null ? gb + d.lo : fa);
        const en = p.flights.find(e => e.entry && Math.hypot(e.cx - d.x, e.cz - d.z) < 2.5);   // the steps inside a standard block's door
        if (en) { P(en.cx - en.ux * en.ha, en.cz - en.uz * en.ha, fa + en.y0); P(en.cx + en.ux * en.ha, en.cz + en.uz * en.ha, fa); }
        for (let k = 0; k < f; k++) { const s = fl[k], hx = s.cx + s.ux * s.ha, hz = s.cz + s.uz * s.ha;
          P(s.cx - s.ux * (s.ha + 0.4), s.cz - s.uz * (s.ha + 0.4), fa + s.y0); P(s.cx - s.ux * s.ha, s.cz - s.uz * s.ha, fa + s.y0); P(hx, hz, fa + s.y1); P(hx + s.ux * 0.6, hz + s.uz * 0.6, fa + s.y1); }
        const du = d.cageU ?? ((d.x - o.cx) * o.ux + (d.z - o.cz) * o.uz), dv = -(d.x - o.cx) * o.uz + (d.z - o.cz) * o.ux, sd = dv > 0 ? 1 : -1, vf = d.cv ? d.cv[1] : -sd * o.b, dc = vf + sd * LANDING / 2, y = fa + f * fh;
        const ex = XZ(du - (CAGE_W + 0.8), dc);   // the flight of an odd count ends in the lane on the left: out on that side
        P(...XZ(du - CAGE_W / 2, dc), y); P(...XZ(du - CAGE_W - 0.06, dc), y); P(ex[0], ex[1], y);
        const free = (x0, z0, x1, z1) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (!ringPip(x, z, p.inner) || buildingAt(x, z, y + 1.0) || buildingAt(x, z, y + 0.3)) return false; } return true; };
        if (!free(ex[0], ex[1], ex[0], ex[1])) continue;
        let best = null, bd = 1e9;
        for (const w of p.wins) {
          const sill = gb + w.y0 - y; if (sill < 0.3 || sill > 1.3 || w.y1 - w.y0 < 1.0) continue;
          const m = (w.s0 + w.s1) / 2, sx = w.x1 + w.tx * m - w.nx * (0.4 + 0.7), sz = w.z1 + w.tz * m - w.nz * (0.4 + 0.7), dd = Math.hypot(sx - ex[0], sz - ex[1]);
          if (dd < bd && free(ex[0], ex[1], sx, sz)) { bd = dd; best = { x: sx, z: sz, yaw: Math.atan2(-w.nx, -w.nz) }; }
        }
        if (!best) continue;
        P(best.x, best.z, y);
        POSTS.push({ L: { stairs: true, path, x: d.x, z: d.z, nx: d.nx, nz: d.nz, g: g0, yr: y, wt: y, spot: best }, bld: b });
        break;
      }
    }
    return POSTS;
  }
  const shore = shoreGrid(wpolys), waterDepth = (x, z) => waterAt(x, z) ? poolAt(x, z) ? POOL.water - poolBed(x, z) : bedDepth(shoreDist(shore, x, z)) : 0;   // the modelled bed under the surface (a drowned car)
  // the fences the shots and the looks cross (src/world/fence-shots.mjs): the same the page draws, over the same ground
  const traceGround = (x, z, y) => archTraceGround(x, z, y, ground(x, z, y));
  const fenceIdx = fenceIndex({ FENCES: FN, YARDS: YD, PARKS: PK, lines: C.l, dec }, traceGround);
  // the highest ground of a square of 4 m, for the looks of the bots (physics.mjs top); under the arch of Rigas iela the
  // ground depends on the height of the asker, so there is none
  const tops = new Map(); let topKey = -1, topY = 0;
  function groundTop(x, z) {
    const i = Math.floor(x / 4), j = Math.floor(z / 4), k = (i + 4096) * 8192 + j + 4096; if (k === topKey) return topY;
    let y = tops.get(k);
    if (y === undefined) {
      y = Math.abs(x - RA.x) < 28 && Math.abs(z - RA.z) < 28 ? Infinity : -Infinity;
      for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) {
        const px = 4 * i + a, pz = 4 * j + b;
        y = Math.max(y, works.top(px, pz) + lawnLift(px, pz) + 0.1);
      }
      tops.set(k, y);
    }
    topKey = k; return topY = y;
  }
  const rampAt = (x, z) => { for (const b of hallGrid.get(cell(x, z)) || []) if (b.shop && b.wh.ways) for (const r of b.wh.ways) if (ringPip(x, z, r.ring)) return rampY(r, x, z); return -Infinity; };
  const physOf = F => makePhysics(buildingAt, traceGround, water, F, groundTop, rampAt), phys = physOf(fenceIdx);
  // the greenery the bots look through (foliage.mjs) and the fire ladders they climb (ladders.js, tools/ladders.js)
  const foliage = foliageFromData(C, glob('lidar-trees.js', 'LIDAR_TREES'), PK, ground, YD);
  const { fences, yard, yards } = obstacles;
  // the low stone walls of the parks and the railing before the Olympic centre (src/world/landmark-fences.mjs): a bot
  // walks round them, as a player is stopped by them (src/landmarks/parks.js, olympic-center.js)
  for (const [ax, az, bx, bz] of parkWalls(PK)) yard.add(ax, az, bx, bz, PARK_WALL.half, 0);
  fences.add(...OC_RAIL, 0, 0);
  // the walls that only the models of the page put up: porches, shelters of the stops, landmarks, rails of the junction
  // (page-walls.json, written by tools/page-walls.mjs). They stand in the way of the bots, not of the bullets
  const ofPage = new SegGrid(20);
  if (pageWalls) { const P = JSON.parse(read('server/page-walls.json')); for (let k = 0; k < P.length; k += 5) { const w = P.slice(k, k + 5).map(v => v / 100); yard.add(...w, 0); if (Math.hypot(w[2] - w[0], w[3] - w[1]) > 0.3) ofPage.add(...w, 0); } }
  // what stands in the yards of the fortress: the tram, the crane truck, the horse (src/fortress/yard-plan.mjs)
  for (const [ax, az, bx, bz, , half, , foot = 0] of fortYardWalls()) if (foot < 1.9) yard.add(ax, az, bx, bz, half, 0);   // under an arch the way is free
  for (const [ax, az, bx, bz] of rampFeet()) yard.add(ax, az, bx, bz, 0.2, 0);   // a bot does not climb the ramps of the arsenals
  for (const o of beside) if (o.round) { const [x, z] = lmW(o.f, o.round[0], o.round[1]); yard.add(x, z, x, z, o.round[2], 0); } else for (let i = 0, n = o.ring.length; i < n; i += 2) yard.add(o.ring[i], o.ring[i + 1], o.ring[(i + 2) % n], o.ring[(i + 3) % n], 0, 0);
  for (const o of [...fuel.solids, ...repair.solids, ...depo.solids, ...ks.solids, ...post.solids]) yard.add(o.cx - o.ux * o.ha, o.cz - o.uz * o.ha, o.cx + o.ux * o.ha, o.cz + o.uz * o.ha, o.hb, 0);   // the pumps and the columns of the filling stations, the signs of the car services, the yards of Depo and K SENUKAI, the quarantine posts
  for (const [ax, az, bx, bz] of [...fuelFences(), ...depoFences()]) yard.add(ax, az, bx, bz, 0.05, 0);
  for (const [ax, az, bx, bz, half] of rgSolids(true)) yard.add(ax, az, bx, bz, half, 0);   // the canals, the beds and the bowls of flowers of Rīgas iela
  for (const [ax, az, bx, bz, half] of vkSolids()) yard.add(ax, az, bx, bz, half, 0);   // the tables of the market on Valkas iela
  for (const [ax, az, bx, bz, half] of spwPosts()) yard.add(ax, az, bx, bz, half, 0);   // the masts and the posts of the canopies of the stadium Lokomotīve
  for (const [ax, az, bx, bz, half] of saSolids()) yard.add(ax, az, bx, bz, half, 0);   // the walls along Saules iela
  for (const [ax, az, bx, bz, half] of [...kvSolids(), ...kaSolids(), ...ctSolids(), ...viSolids(), ...spSolids(), ...vnSolids(), ...stSolids(), ...smSolids(), ...jnSolids(), ...vaSolids(), ...jeSolids(), ...kuSolids(), ...pkSolids()]) yard.add(ax, az, bx, bz, half, 0);   // the containers, cabinets and bins on Krišjāņa Valdemāra, Kandavas, Cietokšņa, Viestura, Sporta, Vienības, Stacijas, Smilšu, Varšavas, Jelgavas, Kauņas and Piekrastes iela, the supports of the heating pipes
  for (const [ax, az, bx, bz, half] of DP_WALLS) yard.add(ax, az, bx, bz, half, 0);   // the fountain and the memorial of Dubrovin park
  for (const [ax, az, bx, bz, half] of lcSolids()) yard.add(ax, az, bx, bz, half, 0);   // the painted wall on Lāčplēša iela
  for (const [ax, az, bx, bz, half] of lotWalls()) yard.add(ax, az, bx, bz, half, 0);   // the fence of the vacant lot at the corner of Viestura iela
  for (const [ax, az, bx, bz, half, top, bottom] of tower.walls) if (bottom < top - 1 && bottom < site(ax, az) + 1) yard.add(ax, az, bx, bz, half, 0);   // the feet of the TV tower, its first ladder, its cables
  // Keep bots and spawns clear of the beams along Daugavas, including the space between posts.
  for (const rail of GUARD_RAILS) {
    const posts = guardRailPosts(rail);
    for (let i = 1; i < posts.length; i++) yard.add(...posts[i - 1], ...posts[i], RAIL_RADIUS, 0);
  }
  /* the tree trunks: every one the page plants (trunks.js, tools/poles.cjs: the lidar's where the page moved them, the
     woods', the ones set by hand) — a bot walks round them, as a player does (src/game/solids.js trunkPush). Without
     the file, the lidar's where the lidar saw them, at 0.3 m */
  const TK = glob('trunks.js', 'TRUNKS');
  let trunks = 0;
  if (TK && TK.length) for (let k = 0; k + 2 < TK.length; k += 3) { yard.add(TK[k] / 10, TK[k + 1] / 10, TK[k] / 10, TK[k + 1] / 10, TK[k + 2] / 100, 0); trunks++; }
  else {
    const LT = glob('lidar-trees.js', 'LIDAR_TREES'), lt = LT && LT.n && LT.d ? Buffer.from(LT.d, 'base64') : null;
    if (lt) for (let k = 0; k + 5 < lt.length; k += 6) { const x = (lt[k] | lt[k + 1] << 8) / 5 - 6600, z = (lt[k + 2] | lt[k + 3] << 8) / 5 - 6600; yard.add(x, z, x, z, 0.3, 0); trunks++; }
  }
  // the poles of the streets (poles.js, tools/poles.cjs: the page's lamps, signals, signs, tram-wire poles): round them, as a player is stopped by them
  let poles = 0;
  const PL = glob('poles.js', 'POLES') || [];
  for (let k = 0; k + 2 < PL.length; k += 3) { yard.add(PL[k], PL[k + 1], PL[k], PL[k + 1], PL[k + 2], 0); poles++; }
  // a filling station or a shop on land below the -2 m that tell water elsewhere (Intergaz, Lidl and Rimi near the fortress), Parādes iela west of Teātra iela and Kandavas iela west of the boulevard, Cietokšņa iela north of Parādes iela, Vienības iela north of Kandavas iela, Stacijas iela past the station of KOOL, Dubrovin park: the map of the water decides there
  const lowLand = [...[400, 480, 560, 640, 720].map(s => paradesAt(s, 0)), ...[-40, 30, 100, 170, 230].map(s => kandavas.at(s, 0)), ...[880, 960, 1040, 1120, 1200, 1280, 1345].map(s => cietoksna.at(s, 0)), ...[60, 140, 220, 300, 380, 460, 540, 620].map(s => cietoksnaWest.at(s, 0)), ...[130, 210, 290, 370, 450].map(s => vienibas.at(s, 0)), ...[1930, 2000, 2070, 2140, 2210, 2280, 2350, 2420].map(s => stacijas.at(s, 0)), ...DP_LOW, ...fuel.stations.map(st => st.S.at), ...[...shops.values()].map(p => { const [x0, z0, x1, z1] = bboxOf(p.outer); return [(x0 + x1) / 2, (z0 + z1) / 2]; })].filter(p => ground(...p) < -1);
  /* a place a body can stand on: open (the ground is no water, no wall, fence, tree or pole holds the point) and BODY clear of
     the houses. nearSolid: a square of 4 m with no house in reach needs no look at them (most of the streets); judged once */
  const BODY = 0.35, NS = 2048, nearHouse = new Uint8Array(NS * NS), AROUND = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.cos(k * Math.PI / 4) * BODY, Math.sin(k * Math.PI / 4) * BODY]);
  function nearSolid(x, z) {
    const i = Math.floor(x / 4), j = Math.floor(z / 4), k = (i + NS / 2) * NS + j + NS / 2; if (i < -NS / 2 || i >= NS / 2 || j < -NS / 2 || j >= NS / 2) return true;
    if (nearHouse[k]) return nearHouse[k] === 1;
    const x0 = i * 4 - BODY, z0 = j * 4 - BODY, x1 = x0 + 4 + 2 * BODY, z1 = z0 + 4 + 2 * BODY; let hit = false;
    for (const [a, c] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) for (const b of grid.get(cell(a, c)) || []) if (!(b.base > 0) && b.bb[0] <= x1 && b.bb[2] >= x0 && b.bb[1] <= z1 && b.bb[3] >= z0) { hit = true; break; }
    nearHouse[k] = hit ? 1 : 2; return hit;
  }
  const walkable = (x, z) => openAt(x, z) && !(nearSolid(x, z) && AROUND.some(([dx, dz]) => buildingAt(x + dx, z + dz)));
  /* the way of a body, BODY wide to each side, along a straight line: does a wall, a fence, a tree or a house stand in it.
     The segments are measured against the whole line at once: point by point the same took ten times as long, and the bots
     ask at every step. In the fortress and by the tunnel, where a height or a ramp decides, it goes point by point */
  const gap2 = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz; let t = l ? ((x - x0) * dx + (z - z0) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const a = x0 + dx * t - x, c = z0 + dz * t - z; return a * a + c * c; };
  function met(G, x0, z0, x1, z1, r, wide) {   // wide: the segments have a half width of their own, up to 2 m with r
    const m = wide ? 2 : r, S = G.s, c = G.cell, ax = Math.min(x0, x1) - m, bx = Math.max(x0, x1) + m, az = Math.min(z0, z1) - m, bz = Math.max(z0, z1) + m;
    for (let i = Math.floor(ax / c), i1 = Math.floor(bx / c); i <= i1; i++) for (let j = Math.floor(az / c), j1 = Math.floor(bz / c); j <= j1; j++) {
      const l = G.m.get((i + 2000) * 4096 + j + 2000); if (!l) continue;
      for (const id of l) {
        const o = id * 6, sx = S[o], sz = S[o + 1], ex = S[o + 2], ez = S[o + 3]; if ((sx < ax && ex < ax) || (sx > bx && ex > bx) || (sz < az && ez < az) || (sz > bz && ez > bz)) continue;
        const k = r + (wide ? S[o + 4] : 0), q = k * k;
        if (gap2(sx, sz, x0, z0, x1, z1) < q) return true;
        if ((sx !== ex || sz !== ez) && (gap2(ex, ez, x0, z0, x1, z1) < q || gap2(x0, z0, sx, sz, ex, ez) < q || gap2(x1, z1, sx, sz, ex, ez) < q || segX(x0, z0, x1, z1, sx, sz, ex, ez))) return true;
      }
    }
    return false;
  }
  // step: one step of a body and not a leg of a route: looked at closer, the tip of a sharp corner of a house is thinner than 0.2 m
  function clearLine(x0, z0, x1, z1, step = false) {
    const L = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (L < 1e-6) return walkable(x1, z1);
    if (L > 16) return clearLine(x0, z0, mx, mz) && clearLine(mx, mz, x1, z1);
    if (inFort(mx, mz, L) || nearTunnel(x0, z0) || nearTunnel(x1, z1)) {
      for (let n = Math.ceil(L / 0.5), i = 0; i <= n; i++) if (!walkable(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false;
      return !wallCross(x0, z0, x1, z1);
    }
    if (met(fences, x0, z0, x1, z1, 0.55, false) || met(hallSegs, x0, z0, x1, z1, BODY, false) || met(yard, x0, z0, x1, z1, 0.45, true)) return false;
    const ux = (x1 - x0) / L * BODY, uz = (z1 - z0) / L * BODY;
    for (let n = Math.ceil(L / (step ? 0.05 : 0.2)), i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (nearSolid(x, z) && (buildingAt(x, z) || buildingAt(x - uz, z + ux) || buildingAt(x + uz, z - ux) || (i === n && buildingAt(x + ux, z + uz)))) return false; }
    return true;
  }
  /* does the straight line of a body's middle go through a wall: a house, the wall of a hall (wallCross), a fence. For the
     steps walkable cannot judge: from a place too near to a wall, and through a door */
  function wallCut(x0, z0, x1, z1, step = false) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / (step ? 0.05 : 0.2)), S = fences.s; let hit = false;
    for (let i = 1; i <= n; i++) if (buildingAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return true;
    for (let k = 0, m = Math.max(1, Math.ceil(L / 12)); k < m && !hit; k++) { const t = (k + 0.5) / m; fences.near(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, L / m / 2, i => { hit ||= segX(x0, z0, x1, z1, S[6 * i], S[6 * i + 1], S[6 * i + 2], S[6 * i + 3]); }); }
    ofPage.near((x0 + x1) / 2, (z0 + z1) / 2, L / 2, i => { const P = ofPage.s; hit ||= segX(x0, z0, x1, z1, P[6 * i], P[6 * i + 1], P[6 * i + 2], P[6 * i + 3]); });
    return hit || wallCross(x0, z0, x1, z1);
  }
  // land with no house on it: what a point has to be before the walls, the fences and the trees round it are asked
  function landAt(x, z) {
    if (beyond(x, z) > -0.6) return false;   // behind the line of the quarantine, all round the city, its drones hunt (border.mjs): no way, no spawn, no loot there
    // The dry moats of the fortress lie under the -2 m that tell water elsewhere: there the map of the water says what is
    // water, and the river beside them is 5.6 m under the zero
    if (inFort(x, z, 260)) return !(buildingAt(x, z) || waterAt(x, z) || ground(x, z) <= -5 || rampUp(x, z) != null && !underRamp(x, z) && doorSteps(x, z) == null);
    return phys.walkable(x, z) || !buildingAt(x, z) && !waterAt(x, z) && lowLand.some(([a, b]) => Math.hypot(x - a, z - b) < 90);
  }
  function openAt(x, z) {
    if (!landAt(x, z)) return false;
    let free = true;
    fences.near(x, z, 0.55, () => { free = false; });
    if (free) hallSegs.near(x, z, 0.35, () => { free = false; });   // the walls of a hall: as wide a berth as the bot's body
    if (free && inFort(x, z)) { fortStops.near(x, z, 0.8, (i, d) => { if (d < fortStops.s[i * 6 + 4] + 0.4) free = false; }); if (free && works.solid(x, z)) free = false; }
    if (free && sideBy(x, z, 0.55)) free = false;
    if (free) yard.near(x, z, 2, (i, d) => { if (d < yard.s[i * 6 + 4] + 0.45) free = false; });
    return free;
  }
  // the open buildings as places for loot (loot-rooms.mjs), shared by all the games
  let rooms; const lootRooms = () => rooms ||= openHouses({ plans, houseOf: id => byId[id], planFloor, buildingAt, floorAt, walkable, waterAt });
  /* the places of the city there is something to go to, for the bots (game.mjs, bots.mjs): the filling stations, the car
     services, the shops, the landmarks one can walk into, the stops of the buses and the trams. k: which, r: how far
     round it one stands, w: how much it draws */
  const doorOf = p => { const d = p.doors[0]; return d ? [d.x + d.nx * 4, d.z + d.nz * 4] : [p.outer[0], p.outer[1]]; }, spots = [], TR = glob('transit.js', 'TRANSIT');
  const spotAt = (k, [x, z], r, weight) => { if (!spots.some(s => s.k === k && Math.hypot(s.x - x, s.z - z) < 25)) spots.push({ k, x, z, r, w: weight }); };
  for (const st of fuel.stations) spotAt('fuel', st.S.at, 26, 5);
  for (const T of repair.services) if (T.halls[0]) spotAt('service', doorOf(T.halls[0]), 26, 5);
  for (const p of shops.values()) spotAt('shop', doorOf(p), 24, 3);
  for (const p of homes.values()) if (p.hand && p.doors.length) spotAt('landmark', doorOf(p), 24, 3);
  for (const s of TR?.stops || []) spotAt('stop', [s[1] / 10, s[2] / 10], 14, 1);
  const garrison = garrisonOf(gates, { walkable, waterAt }, [...[298, 121.5].map(deg => ({ x: GARDEN[0] + 62 * Math.cos(deg * Math.PI / 180), z: GARDEN[1] + 62 * Math.sin(deg * Math.PI / 180) })), ...spots], (x, z) => inFort(x, z, -60));   // the guard of the fortress: its posts and its rounds
  const LD = glob('ladders.js', 'LADDERS') || [], ladders = [];
  for (let i = 0; i + 7 < LD.length; i += 8) ladders.push({ x: LD[i], z: LD[i + 1], nx: LD[i + 2], nz: LD[i + 3], g: LD[i + 4], wt: LD[i + 5], yr: LD[i + 6], pitched: !!LD[i + 7] });
  for (const L of tower.ladders) ladders.push({ ...L, pitched: true });   // no way up for the bots
  console.log(`world: ${B.length} buildings (${nHoles} courtyards and passages open, ${halls.size} hollow warehouses, ${homes.size} hollow homes, ${shops.size} hollow shops), ${wpolys.length} waters, ${q.length} ground points${D ? ` and ${D.n} tiles of 1 m detail` : ''}, ${foliage.count} crowns, ${foliage.hedges} hedges, ${fenceIdx.lines} fence lines and ${fenceIdx.piers} piers, ${foliage.areas} green areas, ${ladders.length} ladders, ${yards} yard things, ${trunks} trunks, ${poles} poles, ${Date.now() - t0} ms`);
  // open water a bot may swim (bots.mjs): not a house, not a hall's wall
  const swimmable = (x, z) => waterAt(x, z) && !buildingAt(x, z);
  const city = { ...phys, fences: fenceIdx, trunkPath: trunkIndex(TK, ground), walkable, openAt, landAt, swimmable, wallCross, wallCut, clearLine, wallBy, navDoors, stairPosts, lootRooms, halls: plans.size, ground, floorAt, roofOver, facadeAt, facadesNear, buildingAt, water, waterAt, waterDepth, foliage, ladders, spots, garrison, count: B.length };
  // the city for one game: the fences that its cars break are broken in it alone (fence-shots.mjs own)
  city.own = () => { const F = fenceIdx.own(); return { ...city, ...physOf(F), walkable, fences: F, city }; };   // walkable: the city's own, with the fences, the walls and the trees; that of the physics knows only the houses
  return city;
}
