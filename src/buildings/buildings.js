import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { due, pause, rest } from '../core/pause.js';
import { loading } from '../ui/loading.js';
import { FORT_PAL, fortDrops, fortIn, fortVoid } from '../fortress/index.js';
import { townOf } from '../fortress/town-houses.mjs';
import { townHouse, townRoof } from '../fortress/town.js';
import { fuelDrops } from '../landmarks/fuel.js';
import { serviceDrops } from '../landmarks/service.js';
import { lmDrops, lmOwns } from '../landmarks/core.js';
import { schClaim } from '../landmarks/schools.js';
import { shopClaim } from '../landmarks/shops.js';
import { band, church, farDoor, flatPlain, flatRoof, gableTrim, hipTrim, newSet, roofFace, tileOf, tiles, vband, wallQuad } from './walls.js';
import { PIECE, SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { lidarOf } from './lidar.js';
import { apartmentEntrance, serBuild, serEntStyle, serEntrance } from './series.js';
import { KitGB, NOPEN, Pen } from './kit.js';
import { kitMesh } from './kit-material.js';
import { nearLod, nearParts } from './near-parts.js';
import { balconyWall } from './balconies.js';
import { houseChimneys, houseStacks, insetChimneys } from './chimneys.js';
import { cornerBoards, garageFront, shedFront } from './gates.js';
import { gutters } from './gutters.js';
import { apronFeet, plinthApron, plinthFace, plinthLedge, plinthOf, plinthOpenings } from './plinths.js';
import { darbaOf } from './darba-houses.mjs';
import { frontOf, frontsDone } from './fronts.js';
import { addMirrorWall } from '../render/mirror.js';
import { addHoledCollision, passageHolesOf } from './passages.js';
import { footprintHoles } from './passage-holes.mjs';
import { CANOPY_SKIP, canopyPlate, edgeGaps, floorLevel, footprints, pip, solidParts, warehousePlans } from './warehouses.mjs';
import { buildingRecords, housePlans, yardObstacles } from './houses.mjs';
import { handPlans } from '../fortress/hall-plans.mjs';
import { landmarkPlans } from '../landmarks/hand-plans.mjs';
import { openLandmark } from '../landmarks/open-hand.js';
import { finishHalls, openHalls } from '../fortress/halls.js';
import { finishPetera } from '../petera/inside.js';
import { finishLedus } from '../ledus/inside.js';
import { finishSpw } from '../speedway/rooms.js';
import { finishUnity } from '../unity/house.js';
import { drawHouse, finishInteriors } from './house-draw.js';
import { drawHall, hallCollision } from './warehouse-draw.js';
import { SHOPS, drawTenantShop, finishShops, openShop } from './shop-draw.js';
import { shopDoors, shopPlans } from './shops-plan.mjs';
import { roofSet } from './roofs.js';
import { ladderEdges, ladderWant } from './ladders.js';
import { releaseGroundSurf } from '../world/ground.js';
import { ovDrops } from '../world/overpass.js';
import { rbDrops } from '../world/bridge-railway.js';
import { BGRID, BLD, COL, matFac, matGold, matPlain, matRoof } from '../world/data.js';
import { BAY, LOGPAL, PLINTH_H, ROOFPAL, SHEDPAL, WALLPAL } from '../world/palette.js';
import { TERR, terrainH } from '../world/terrain.js';
import { scene } from '../render/renderer.js';
import { GB, box, lathe, polyA } from '../core/geometry.js';
import { area2, bbox, dec, edgeN, hb, insetOk, obb, offsetRing, pick, reversed, rnd, sh } from '../core/util.js';
import { C, NAMES } from '../core/env.js';

/* Neighbouring houses share party walls, and their rings cut the shared plane into edges with different endpoints, so
   two facade quads with different window seeds overlap on one plane and z-fight into TV static across the panes (the
   flicker-free "noise" of the evening windows; mip averaging hid it far off). Every house sinks its facade a hair
   inward — a unique 1–7 cm per id — so coplanar walls of different houses never share a depth: the outermost copy wins
   outright, and no copy ever sits flush on the ring plane where the plain bands and doors of a neighbour live. The
   recess stays under the plinth and cornice bands and reads as a shadow line, not a hole; entrance doors move with
   their wall. Duplicated footprints in the data settle the same way. */
const PLANES = new Map();
function facadeSink(id, nx, nz, x1, z1) {
  const k = Math.round(nx * 50) + ',' + Math.round(nz * 50) + ',' + Math.round((nx * x1 + nz * z1) * 20);
  const n = (PLANES.get(k) || 0) + 1; PLANES.set(k, n);
  return sink0(id) + (n - 1) * 0.03;
}
/* The walls sink each along its own normal, so at an inner corner of a house they part, and one looked in between them. How
   far a wall that goes along (tx, tz) to the corner has to run on past it, to a hair behind the next one (E its normal and
   length, w how far it sank): 0 at an outer corner, where they cross */
function innerCorner(tx, tz, nx, nz, wo, [mx, mz, L], w) {
  const c = tx * mx + tz * mz; if (L < 0.05 || c > -0.2) return 0;
  return Math.max(0, Math.min(0.3, (wo * (nx * mx + nz * mz) - w) / c + 0.01));
}
// whether the walls with the normals a and b, one after the other round a house, meet at an outer corner
const turnsOut = (a, b) => a[0] * b[1] - a[1] * b[0] > 0.2;
/* Where a house has no strip of concrete along its foot (plinthApron): at its gates and over its passages (holes) */
function footShut(hall, holes, ring) {
  const gates = hall && hall.doors ? hall.doors.filter(d => d.gate || d.w > 1.7) : []; if (!gates.length && !holes.length) return null;
  const n = ring.length >> 1;
  return (i, s0, s1) => {
    const j = (i + 1) % n, ax = ring[2 * i], az = ring[2 * i + 1], L = Math.hypot(ring[2 * j] - ax, ring[2 * j + 1] - az), tx = (ring[2 * j] - ax) / L, tz = (ring[2 * j + 1] - az) / L;
    for (const d of gates) { const s = (d.x - ax) * tx + (d.z - az) * tz, off = Math.abs((d.z - az) * tx - (d.x - ax) * tz); if (off < 0.4 && s1 > s - d.w / 2 - 0.2 && s0 < s + d.w / 2 + 0.2) return true; }
    for (let q = 0; q <= 4; q++) { const s = s0 + (s1 - s0) * q / 4, x = ax + tx * s - tz * 0.6, z = az + tz * s + tx * 0.6, x2 = ax + tx * s + tz * 0.6, z2 = az + tz * s - tx * 0.6; if (holes.some(h => pip(x, z, h) || pip(x2, z2, h))) return true; }
    return false;
  };
}
const sink0 = id => 0.01 + ((id * 2654435761) % 97) / 97 * 0.06;

// the hollow warehouses (src/buildings/warehouses.mjs) and homes (src/buildings/houses.mjs), planned once for all the
// houses: the server plans the same
const records = buildingRecords(C.b);
let HALLS = null; const SHOP_DROPS = new Set();   // the canopies and the porches of the data that a store or a landmark draws itself
async function planHalls() {
  const fp = footprints(records, dec), obstacles = yardObstacles(window.GARDENS, window.FENCES, window.YARDS); await rest();
  const halls = warehousePlans(records, dec, footprintHoles, fp); await rest();
  const homes = housePlans(records, dec, footprintHoles, darbaOf, fp, obstacles); shopDoors(homes, records, dec, fp); loading.did('планы домов'); await rest();
  for (const [id, p] of shopPlans(records, dec, footprintHoles, fp, obstacles)) { SHOPS.set(id, p); for (const k of p.drop) SHOP_DROPS.add(k); } await rest();
  const marks = landmarkPlans(records, dec); for (const p of marks.values()) for (const k of p.drop || []) SHOP_DROPS.add(k);
  HALLS = new Map([...halls, ...homes, ...SHOPS, ...handPlans(records, dec), ...marks]); await rest();   // the last: the arsenals of the fortress and its smithy, the landmarks one can walk into
}
const hallOf = id => HALLS.get(id);

// a hall or a home a landmark (a school, a shop, a standard block) draws its own way: the server would open it
function lmWarn(id, p) { if (p) console.warn(p.house ? `house ${id} is drawn by a landmark: add it to HSKIP in houses.mjs` : `hall ${id} is drawn by a landmark: add it to SKIP in warehouses.mjs`); }
/* ---------- the details, near the eye only ----------
   Balconies, entrance canopies, the trims and chimneys of the roofs, and the small buildings (sheds, garages, kiosks)
   whole: millions of vertices over the city that only the part round the player shows. The load draws them into
   SINKS (which keep nothing) and keeps for each tile of DT metres the list of the buildings in it;
   detailLod (with the LOD, src/render/post.js) has a tile drawn when the eye comes near (src/landmarks/lazy-tiles.js:
   a few milliseconds a frame) and freed when it goes far. The standard blocks (series.js) draw theirs at the load,
   into the details of the tiles of walls.js, as before. Of these details the smallest (handrails, hinges, the mouths of
   the chimneys) are drawn right round the eye only: near-parts.js. */
const DT = 400, DTILES = new Map(), SINKS = newSet(true);
let DLIST = null;
function detTile(x, z) {
  const i = Math.floor(x / DT), j = Math.floor(z / DT), k = (i + 100) * 1000 + j + 100;
  let t = DTILES.get(k); if (!t) DTILES.set(k, t = { x0: i * DT, z0: j * DT, s: DT, recs: [], m: null });
  return t;
}
function* detailBuild(t) {
  const set = newSet(); set.plain = set.kit;   // the plain faces go in the mesh of the small parts: one draw for both
  const K = new Pen(set.kit), lit = mat => b => { const m = b.take(mat); if (m) m.castShadow = m.receiveShadow = true; return m; };
  const kinds = [[set.fac, lit(matFac)], [set.roof, lit(matRoof)], [set.kit, b => kitMesh(b, true, true)]], take = ([b, mesh]) => { const m = mesh(b); if (m) m.name = 'details'; return m; };
  // handed over together at the end, the walls first: a shed shown as soon as its boards were there stood without its walls for some frames
  const done = kinds.map(() => []);
  for (const r of t.recs) {
    drawLate(r, set, K, NOPEN); yield;
    for (let i = 0; i < kinds.length; i++) if (kinds[i][0].v > PIECE) { done[i].push(take(kinds[i])); yield; }
  }
  for (let i = 0; i < kinds.length; i++) { yield* done[i]; yield take(kinds[i]); }
}
function drawLate(r, set, K, N) { r.set = set; r.K = K; r.N = N; building(r.id, r); r.set = r.K = r.N = null; }
function detailLod(x, z, h, r) { lazyLod(DLIST ||= [...DTILES.values()], x, z, h, r, detailBuild); nearLod(x, z, h, r); }

async function buildBuildings(from, to) {
  for (let id = from; id < to; id++) { if (due()) await pause(); building(id); }
}
/* One building. late: null at the load, which draws all of it but its details (D: balconies, canopies, the trims of
   its roof, chimneys) and, of a small building (flags 4), all of it: those go by tiles drawn near the eye only
   (detailLod below); late: { bid, set, K, N } when a tile draws them — the same code again, its walk, its records and its
   main geometry left out (G is SINKS unless the building is small and whole in the details). K, N: the pens of the
   small parts (kit.js), N of those drawn right round the eye only (near-parts.js), with all the rest in SINKS. */
function building(id, late = null) {
    const rec = records[id], style = rec[0], mh = rec[2] / 10, flags = rec[6]; let h = rec[1] / 10, floors = Math.max(1, rec[5]);
    const rings = []; for (let k = 7; k < rec.length; k++) { let r = dec(rec[k]); if (r.length < 6) continue; const A = area2(r); if ((k === 7) !== (A > 0)) r = reversed(r); rings.push(r); }
    if (!rings.length || SHOP_DROPS.has(id)) return;
    const outer = rings[0], bb = bbox(outer), cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2;
    const fort = !late && fortDrops(outer, bb);   // drawn by buildFortress
    if (!late && (lmDrops(outer, bb) || fort && fortVoid(bb) || fuelDrops(id) || serviceDrops(id) || ovDrops(outer, bb) || rbDrops(outer, bb))) { lmWarn(id, hallOf(id)); if (style === 12 && !CANOPY_SKIP.has(id) && !fuelDrops(id) && !serviceDrops(id)) console.warn(`canopy ${id} is drawn by a landmark: add it to CANOPY_SKIP in warehouses.mjs`); return; }   // drawn by buildLandmarks or buildFortress
    // on a slope a house stands level at the height of its upper side (no more than 2.5 m over its lowest point, the
    // rest goes into the ground), and the foot of its walls reaches down to the ground on the lower side: a plinth
    const hall = hallOf(id), sq = hall && (hall.ser || hall.hand) ? hall.outer : null;
    let gb = 0;
    if (TERR.on) { let lo = 1e9, hi = -1e9; for (let i = 0; i < outer.length; i += 2) { const t = terrainH(outer[i], outer[i + 1]); lo = Math.min(lo, t); hi = Math.max(hi, t); }
      gb = Math.min(hi - 0.15, lo + 2.5);
    }
    // On a steep bank lift the facade and roof with the floor. Otherwise the
    // raised floor can sit above a door lintel or even above the roof.
    const hallFa = hall ? floorLevel(hall, gb, TERR.on ? terrainH : null) : 0;
    if (hall?.house) gb = hallFa - hall.yb;
    if (TERR.on) STATE.GBC = (x, y, z) => { const t = terrainH(x, z); return y <= 0.05 ? Math.min(gb, t) - 0.25 - t - y : gb - t; };
    const name = rec[3] >= 0 ? NAMES[rec[3]] : '';
    // the holes: closed courtyards (the inner rings) and through-passages — the same list the game server builds (server/world.mjs)
    const lmHall = () => lmWarn(id, hall);   // the server would open it
    let bid, ph, c0 = 0, c1 = 0;
    if (late) { bid = late.bid; ph = passageHolesOf(id, outer); }   // drawn again for its details: its records stand
    else {
      BLD.push({ ring: sq || outer, bb: sq ? bbox(sq) : bb, kind: style, top: h, base: 0, holes: footprintHoles(id, rings), shut: !(flags & 4) && mh === 0 }); bid = BLD.length - 1;   // shut: walls from the ground up, drawn at any distance (src/render/occlusion.js)
      if (style === 12) Object.assign(BLD[bid], canopyPlate(h, gb));   // a canopy on posts, open at the ground
      { const bq = BLD[bid].bb; for (let i = Math.floor(bq[0] / 60); i <= Math.floor(bq[2] / 60); i++) for (let j = Math.floor(bq[1] / 60); j <= Math.floor(bq[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = BGRID.get(k); if (!l) BGRID.set(k, l = []); l.push(bid); } }
      if (fort) { BLD[bid].shut = false; if (hall?.hand) openHalls(hall, BLD[bid]); else lmHall(); return; }   // a magazine: solid for the bullets and on the map, its walls for the body are those of the model; an arsenal: open (src/fortress/halls.js)
      ph = passageHolesOf(id, outer); c0 = COL.s.length / 6;   // through-passages (проезды): the openings their model cuts in the footprint
      // a hollow warehouse: its walls round a room, open at the gates (warehouses.mjs); a home, at its doors (houses.mjs)
      if (hall?.landmark) { openLandmark(hall, BLD[bid]); return; }   // drawn by buildLandmarks, its walk and its inside by its plan (src/landmarks/hand-plans.mjs)
      if (hall) hallCollision(hall);
      else if (style !== 12) { if (ph.length) addHoledCollision(rings, ph, COL); else for (const r of rings) { const n = r.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; COL.add(r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1], 0, 0); } } }   // the body collides with the same outline the bullet tests (a tall podium is solid too); a passage opens a walkable tunnel
      c1 = COL.s.length / 6;   // its walls: [c0, c1) of COL, as tall as the sky until the roof is known (roofSet)
      // a store (shops-plan.mjs) whose walls a landmark draws: open, its inside is drawn by shop-draw.js
      const shop = () => { if (!hall?.shop) { lmHall(); return; } openShop(hall, BLD[bid], gb, hallFa, SHOPS); roofSet(bid, { k: 0, y: hall.h - 0.45, wt: hall.h }, gb, c0, c1, rings); };
      if (lmOwns(outer, bb)) { shop(); return; }   // drawn by buildLandmarks
      if (schClaim(id, rec, rings, outer, bb, bid)) { lmHall(); return; }   // a school: its walls and custom roof are drawn by lmSchools
      if (shopClaim(id, rec, rings, outer, bb)) { shop(); return; }   // a supermarket or a part of Ditton nams or Solo: drawn by lmShops
    }
    const small = (flags & 4) !== 0, T = tileOf(cx, cz), seed = Math.floor(rnd(id, 9) * 255);
    // G: the main geometry, D: the details. The details go by tiles drawn near the eye (detailLod), and so does all of a
    // small building but a hollow one or a church; a standard block draws its own as before (serBuild into T)
    const whole = small && !hall && !(style >= 8 && style <= 11), G = late ? (whole ? late.set : SINKS) : whole ? SINKS : small ? T.d : T.m, D = late ? late.set : SINKS, K = late ? late.K : NOPEN, N = late ? late.N : NOPEN;
    let near = false;   // whether it has parts for near-parts.js
    const town = late ? null : townOf(rec);   // a house inside the fortress or on Rīgas iela: its walls as described are built with the fortress (src/fortress/town.js)
    if (town) {
      if (hall) { for (const w of hall.wins) w.tint = hb(town.win?.c || '#d8d4c8'); drawHouse(hall, G, gb, BLD[bid], hallFa, seed); if (hall.doors?.some(d => d.shop)) drawTenantShop(hall, gb, hallFa); }
      const roof = townRoof(G.roof, town, outer, seed);
      Object.assign(BLD[bid], { win: { arow: -1 }, tint: hb(town.wall), fh: town.floors[1] });
      roofSet(bid, roof || { k: 0, y: h, wt: h }, gb, c0, c1, rings);
      townHouse({ T: town, ring: outer, gb, plan: hall, id, roof }); return;
    }
    const sr = !small && !late && serBuild(rec, rings, outer, T, id, seed, hall);   // a standard Soviet block of 5–9 storeys
    if (sr && !sr.hollow) lmHall();   // the server would open it
    if (sr && sr.hollow) { drawHouse(hall, G, gb, BLD[bid], gb + hall.yb, seed); if (hall.doors?.some(d => d.shop)) drawTenantShop(hall, gb, gb + hall.yb); }   // its inside (src/buildings/house-draw.js)
    if (sr) {   // the strip along its foot (plinths.js)
      const P = plinthOf(id, 2, rec[5], [255, 255, 255]); BLD[bid].apron = P.apron;
      if (P.apron) { const shut = footShut(hall, ph, outer), feet = apronFeet(P, outer); nearParts(bb, N => plinthApron(N, P, outer, feet, shut)); }
    }
    if (sr) BLD[bid].win = { arow: -1 };   // its windows are those of its plan (src/game/glass.js)
    if (sr) {   // its roof for the walk, and a ladder on an end wall of a flat roof (src/buildings/ladders.js)
      if (sr.k !== undefined && !ph.length) { roofSet(bid, sr, gb, c0, c1, rings, sr.plant); if (sr.ends && sr.ends.length) ladderWant(bid, sr.ends, c0, c1, sr.len > 50 ? 2 : 1); }
      return;
    }
    const lr = late || { id, bid, front: -1, wo: null, set: null, K: null, N: null };   // its record in the tile of details
    if (!late) detTile(cx, cz).recs.push(lr);
    // special structures
    if (style === 12) { // canopy on posts
      const col = hb('#8f9294'); flatPlain(G.plain, rings, h, col, false); flatPlain(G.plain, rings, h - 0.25, sh(col, 0.7), true); vband(G.plain, outer, h - 0.25, h, col);
      const n = outer.length >> 1, step = Math.max(1, Math.floor(n / 6)); for (let i = 0; i < n; i += step) { const o = offsetRing(outer, -0.3); box(G.plain, o[2 * i], o[2 * i + 1], 1, 0, 0.08, 0.08, 0, h - 0.25, hb('#6c6f72'), false); }
      return;
    }
    if (style === 13) { const r = Math.max(1.5, Math.sqrt(Math.abs(area2(outer)) / Math.PI)); lathe(G.plain, cx, cz, 0, [[r, 0], [r, h], [r * 0.25, h + r * 0.25], [0, h + r * 0.27]], 16, 0, hb('#d3d6d8')); return; }
    if (style === 14) {
      const col = hb('#d6e4df'); vband(G.plain, outer, 0, h, col); const o = obb(outer);
      if (o && o.fill > 0.8) { const rr = o.b * 0.5, P = (su, sv, y) => [o.cx + o.ux * su * o.a - o.uz * sv * o.b, y, o.cz + o.uz * su * o.a + o.ux * sv * o.b];
        roofFace(G.roof, [P(-1, -1, h), P(1, -1, h), P(1, 0, h + rr), P(-1, 0, h + rr)], o.ux, o.uz, hb('#dce9e8'), 6, seed); roofFace(G.roof, [P(-1, 1, h), P(1, 1, h), P(1, 0, h + rr), P(-1, 0, h + rr)], o.ux, o.uz, hb('#dce9e8'), 6, seed);
        polyA(G.plain, [P(-1, -1, h), P(-1, 1, h), P(-1, 0, h + rr)], col, -o.ux, 0, -o.uz); polyA(G.plain, [P(1, -1, h), P(1, 1, h), P(1, 0, h + rr)], col, o.ux, 0, o.uz); }
      else flatRoof(G.roof, rings, h, hb('#dce9e8'), 6, seed);
      return;
    }
    const worship = style >= 8 && style <= 11; let row = worship ? 0 : style;
    /* the heights and the roof the lidar measured (src/buildings/lidar.js): the walls up to the eaves, the floors scaled
       with them where they differ by more than 2.5 m, the shape and the pitch of the roof up to its top. Not for churches
       nor for parts standing on others; a small outbuilding the lidar takes as flat keeps its pitched roof. */
    const lid = mh === 0 && !worship ? lidarOf(id) : null, useLid = !!lid && lid.eave >= 2 && lid.eave <= 120 && (lid.type !== 1 || !small || Math.abs(area2(outer)) >= 30);
    if (useLid && hall && (hall.house || lid.eave < h)) { /* a hall keeps the walls its gates were cut for, a home the storeys of its windows */ }
    else if (useLid) { const h0 = h; h = lid.eave; if (Math.abs(h - h0) > 2.5) floors = Math.max(1, Math.round(floors * h / h0)); }
    let tint = worship ? (style === 8 ? (/Бориса/.test(name) ? hb('#a9c4e4') : hb('#f0ebe0')) : style === 9 ? hb('#f2eee6') : style === 10 ? hb('#a5503a') : hb('#e6dccb'))
      : row === 0 && floors <= 3 && fortIn(cx, cz, -60) ? pick(FORT_PAL, id, 1) : pick(WALLPAL[row], id, 1);   // the barracks and stores of the fortress
    BLD[bid].tint = tint; BLD[bid].fh = floors > 0 ? h / floors : 3;   // the colour and the storey of its walls, for the city in the glass (src/render/mirror-city.js)
    let mat = rec[4] & 15; const pitched = useLid ? lid.type >= 2 : rec[4] >= 16 || worship;
    if (!mat) mat = pitched ? (row === 5 || row === 7 ? [1, 1, 2, 1, 4][Math.floor(rnd(id, 3) * 5)] : row <= 1 ? 2 : 1) : (row === 6 && rnd(id, 3) < 0.5 ? 0 : 5);
    if (worship) mat = 2;
    const DH = darbaOf(cx, cz);   // a private house of Darba iela as photographed (darba-houses.mjs): wall family/colour, roof colour/material
    if (DH) { if (DH.row != null) row = DH.row; if (DH.wall) { tint = hb(DH.wall); BLD[bid].tint = tint; } if (DH.mat != null) mat = DH.mat; }
    /* the facade in the atlas (src/render/facade-atlas.mjs): the style's own row, or a variant of the most common facades —
       the small timber buildings are board sheds (8), a share of the timber houses are of logs (9), the industry is of
       steel sheet (6) or of concrete panels (10, more often the bigger it is), and the small buildings of the garage
       height (2.7 m in citydata.js) are brick garages (11), the gates on their front */
    let arow = row;
    if (!DH && !worship) {
      if (row === 5) arow = small ? 8 : rnd(id, 15) < 0.3 ? 9 : 5;
      else if (row === 6) { const A = Math.abs(area2(outer)); arow = rnd(id, 16) < (A > 1500 ? 0.7 : A > 400 ? 0.5 : 0.25) ? 10 : 6; }
      else if (row === 7 && small && rec[1] === 27) arow = 11;
    }
    if (arow === 8 && rnd(id, 17) < 0.65) tint = pick(SHEDPAL, id, 1);   // most sheds are bare weathered boards, the rest painted
    else if (arow === 9 && rnd(id, 17) < 0.6) tint = pick(LOGPAL, id, 1);
    else if (arow === 11) tint = pick(WALLPAL[rnd(id, 17) < 0.7 ? 2 : 1], id, 1);   // silicate brick, some red
    BLD[bid].tint = tint;
    const front = late ? late.front : lr.front = arow === 7 || arow === 8 || arow === 11 ? frontOf(id, outer, arow === 11, Math.abs(area2(outer))) : -1;   // the wall with the door, the gates (fronts.js)
    const roofTint = worship ? hb(style === 8 ? '#4f7a66' : '#843e30') : DH && DH.roof ? hb(DH.roof) : pick(ROOFPAL[mat], id, 2);
    const plinth = mh > 0 ? 0 : Math.min(arow === 8 ? 0.2 : PLINTH_H[row], h * 0.22), yb = mh > 0 ? mh : plinth;
    const fh = Math.max(1.5, (h - yb) / floors), bay = arow === 11 ? 3.4 : BAY[row], fl = (flags & 1) ? 1 : 0;   // a garage box is ≈ 3.4 m
    if (!late) BLD[bid].win = { arow, yb, fh, bay, floors, gb, sd: seed / 255, shop: fl === 1, front, small, timber: row === 5 };   // the grid of its windows: where a bullet breaks glass (src/game/glass.js)
    // roof form; walk: the roof as the body stands on it, plant: the boxes on it (src/buildings/roofs.js)
    let walk = null; const plant = [], busy = new Set();   // busy: the walls with balconies or entrances (no ladder there)
    let roof = pitched && rings.length === 1 && h - mh > 1.8 ? 'inset' : 'flat', o = null;
    if (roof === 'inset') { o = obb(outer); if (o && o.fill > 0.86 && o.b < 13) roof = (row <= 1 || row === 4) && o.b > 5 ? 'hip' : (rnd(id, 4) < (row === 5 ? 0.25 : 0.45) ? 'hip' : 'gable'); }
    if (worship) { o = o || obb(outer); roof = o && o.fill > 0.7 ? 'gable' : 'flat'; }
    if (useLid && lid.type >= 2 && rings.length === 1) {   // the shape the lidar saw: a gable across the long side turns the box
      o = obb(outer);
      if (o && lid.type <= 4 && o.fill > 0.7) { if (lid.type === 3) o = { ...o, ux: -o.uz, uz: o.ux, a: o.b, b: o.a }; roof = lid.type === 4 ? 'hip' : 'gable'; }
      else roof = 'inset';
    }
    const parapet = roof === 'flat' && !small && floors >= 2, chim = !worship && !small && !mh && (row <= 2 || row === 5) && floors <= 5;
    const pitch = (row === 5 || (row <= 2 && floors <= 2)) ? 0.62 : row === 7 ? 0.38 : 0.48;
    const tanp = useLid && o && (roof === 'gable' || roof === 'hip') ? Math.max(0.12, Math.min(1.6, (lid.top - h) / o.b)) : Math.tan(pitch);   // the ridge at the measured top
    const foot = plinthOf(id, row, floors, tint, small);   // its plinth (plinths.js)
    if (foot.apron && !mh && !late) { near = true; BLD[bid].apron = foot.apron; BLD[bid].feet = apronFeet(foot, outer); }
    if (mh > 0) flatPlain(G.plain, rings, mh, sh(tint, 0.6), true);
    const hallFy = hallFa - gb;
    // walls, balconies, entrances
    const apart = (flags & 2) && floors >= 3 && (row === 2 || row === 3 || row === 4);
    rings.forEach((r, ri) => {
      const n = r.length >> 1, E = [], sunk = [];
      for (let i = 0; i < n; i++) { const e = edgeN(r, i); E.push(e); sunk.push(e[2] < 0.05 ? 0 : late ? late.wo?.[ri * 4096 + i] ?? sink0(id) : facadeSink(id, e[0], e[1], r[2 * i], r[2 * i + 1])); }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, [nx, nz, L] = E[i]; if (L < 0.05) continue;
        const x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1];
        const cnt = Math.max(1, Math.round(L / bay)), blank = L < bay * 0.55 || (small && row !== 5 && L < 2.5) ? 2 : 0;
        const ext = parapet ? 0.6 : 0;
        const wo = sunk[i];
        if (!late && wo !== sink0(id)) (lr.wo ||= {})[ri * 4096 + i] = wo;   // the details drawn later need it (facadeSink counts the planes)
        const U = blank ? L / bay : cnt, V = floors + ext / fh, wf = fl | blank | (ri === 0 && i === front ? 4 : 0) | (hall && hall.house ? 8 : 0), gaps = hall && edgeGaps(hall.doors, x1, z1, x2, z2, L, hallFy);
        // a point of the sunken wall, s metres along it: at an inner corner it runs on to the next wall, sunken too
        const tx = (x2 - x1) / L, tz = (z2 - z1) / L, k = (i + n - 1) % n, e0 = innerCorner(-tx, -tz, nx, nz, wo, E[k], sunk[k]), e1 = innerCorner(tx, tz, nx, nz, wo, E[j], sunk[j]);
        const on = s => (s <= 0 ? -e0 : s >= L ? L + e1 : s), X = s => x1 + tx * on(s) - nx * wo, Z = s => z1 + tz * on(s) - nz * wo;
        if (plinth > 0.05) {   // the plinth: its foot on the outline, its top at the sunken wall (it stood upright, and one looked in over it, under the wall); a hall has none across its openings
          const g = hall && edgeGaps(hall.doors, x1, z1, x2, z2, L, 0);
          const parts = g ? solidParts(g, L) : [[0, L]];
          for (const [s0, s1] of parts) plinthFace(G.fac, foot, seed, x1 + tx * s0, z1 + tz * s0, x1 + tx * s1, z1 + tz * s1, X(s0), Z(s0), X(s1), Z(s1), plinth, nx, nz, s0);
          if (late && !small && plinth > 0.25) {
            plinthOpenings(D.fac, foot, ri * 97 + i, x1, z1, x2, z2, nx, nz, plinth, cnt, g && g.map(q => [q.s0, q.s1]), wo);
            plinthLedge(N, foot, x1, z1, x2, z2, nx, nz, plinth, -wo - 0.01, parts, turnsOut(E[k], E[i]), turnsOut(E[i], E[j]));
          }
        }
        if (!gaps) wallQuad(G.fac, X(0), Z(0), X(L), Z(L), yb, h + ext, nx, nz, tint, 0, U, 0, V, arow, seed, wf);
        else {   // a hall: the wall round its openings, the lintel over each (the facade's grid runs on across them)
          const vy = y => V * (y - yb) / (h + ext - yb);
          // a home's door: the whole cell of the facade round it on the ground storey a plain wall (the window the grid has
          // there would show round the opening)
          const cells = hall.house ? gaps.map(q => { const c = Math.floor(U * (q.s0 + q.s1) / 2 / L); return [c * L / U, (c + 1) * L / U]; }) : [], y2c = Math.min(h + ext, yb + fh);
          for (const [s0, s1] of solidParts(gaps, L)) {
            let cuts = [[s0, s1, false]];
            for (const [a, e] of cells) cuts = cuts.flatMap(([p, q, d]) => d || e <= p || a >= q ? [[p, q, d]] : [[p, Math.max(p, a), false], [Math.max(p, a), Math.min(q, e), true], [Math.min(q, e), q, false]].filter(c => c[1] - c[0] > 1e-3));
            for (const [p, q, d] of cuts) {
              if (!d) { wallQuad(G.fac, X(p), Z(p), X(q), Z(q), yb, h + ext, nx, nz, tint, U * p / L, U * q / L, 0, V, arow, seed, wf); continue; }
              wallQuad(G.fac, X(p), Z(p), X(q), Z(q), yb, y2c, nx, nz, tint, U * p / L, U * q / L, 0, vy(y2c), arow, seed, wf | 2);
              if (h + ext > y2c) wallQuad(G.fac, X(p), Z(p), X(q), Z(q), y2c, h + ext, nx, nz, tint, U * p / L, U * q / L, vy(y2c), V, arow, seed, wf);
            }
          }
          for (const q of gaps) {   // over a home's door a plain wall up to the next storey, not the rest of a window
            const y2 = hall.house ? Math.min(h + ext, yb + fh) : q.top;
            if (y2 > q.top) wallQuad(G.fac, X(q.s0), Z(q.s0), X(q.s1), Z(q.s1), q.top, y2, nx, nz, tint, U * q.s0 / L, U * q.s1 / L, vy(q.top), vy(y2), arow, seed, wf | 2);
            if (h + ext > y2) wallQuad(G.fac, X(q.s0), Z(q.s0), X(q.s1), Z(q.s1), y2, h + ext, nx, nz, tint, U * q.s0 / L, U * q.s1 / L, vy(y2), V, arow, seed, wf);
            if (hall.house) farDoor(G.fac, X(q.s0), Z(q.s0), X(q.s1), Z(q.s1), 0, q.top, nx, nz, seed);
          }
        }
        if (!blank && !small && !late) addMirrorWall(x1 - nx * wo, z1 - nz * wo, x2 - nx * wo, z2 - nz * wo, yb, h, nx, nz);   // a wall with windows: a plane the glass mirror may take (src/render/mirror.js)
        if (apart && ri === 0 && L >= 14 && cnt >= 4) {
          busy.add(i);
          const tx = (x2 - x1) / L, tz = (z2 - z1) / L, bw = L / cnt;
          if (hall?.layout ? !gaps?.length : rnd(id, 20 + i) < 0.6) { // balconies
            near = true;
            if (late) balconyWall(K, N, { id, wall: i, era: row === 4 ? 'new' : row === 3 ? 'panel' : floors <= 4 ? 'fifties' : 'sixties', tint, x1: x1 - nx * wo, z1: z1 - nz * wo, nx, nz, cnt, bw, yb, fh, floors,
              off: Math.floor(rnd(id, 40 + i) * 2), sd: seed / 255, open: !!hall?.house, eaves: roof !== 'flat' });
          } else if (!(hall && hall.house) && rnd(id, 80 + i) < 0.8 && !late) {   // the entrances, as of the standard blocks (a hollow block has its own: house-draw.js)
            const est = serEntStyle(row === 2 ? 'k5' : 'p5', id, 1.5, tint);
            for (let k = 1, q = 0; k < cnt; k += 4, q++) serEntrance(T.d, [x1 + tx * (k + 0.5) * bw - nx * wo, 0, z1 + tz * (k + 0.5) * bw - nz * wo], nx, nz, est, id, i * 16 + k, false, null, q + 1, 0);
          }
        }
        if (ri === 0 && i === front && !blank && !hall) {   // the gates of a garage, the door and the windows of a shed (gates.js)
          near = true;
          const w = { id, x1: x1 - nx * wo, z1: z1 - nz * wo, nx, nz, sink: wo, cnt, bw: L / cnt, yb, fh, h, sd: seed / 255, board: arow === 8, tint, flat: roof === 'flat' };
          if (late) (arow === 11 ? garageFront : shedFront)(K, N, w);
        }
      }
    });
    if (late) { /* its inside is drawn at the load */ }
    else if (hall && hall.house) {
      if (hall.layout) for (const door of hall.doors) if (!door.shop) apartmentEntrance(T.d, hall, door);
      drawHouse(hall, G, gb, BLD[bid], hallFa, seed);
      if (hall.doors?.some(d => d.shop)) drawTenantShop(hall, gb, hallFa);
    }
    else if (hall?.shop) openShop(hall, BLD[bid], gb, hallFa, SHOPS);   // a shopping centre with the plain walls of the city
    else if (hall) drawHall(hall, G, T.d, gb, h, BLD[bid], hallFa);   // its inside: src/buildings/warehouse-draw.js (its gates' shutters among the details of the tile, as before)
    // roofs
    let yS = h, eaveRing = null;   // the height of the eaves and the edge of the roof there
    if (roof === 'gable' || roof === 'hip') {
      const ov = row === 5 || row === 7 ? 0.45 : 0.3, A = o.a + ov, Bq = o.b + ov, yE = h - ov * tanp, yR = h + o.b * tanp, rr = roof === 'hip' ? Math.max(0, A - Bq) : 0;
      yS = yE; walk = roof === 'gable' ? { k: 1, o, tp: tanp, y: yR, e: yE, wt: h } : { k: 2, o, tp: tanp, y: yR, e: yE, rr, es: (yR - yE) / Math.max(0.5, A - rr), wt: h };
      const P = (su, sv, y, a, b2) => [o.cx + o.ux * su * a - o.uz * sv * b2, y, o.cz + o.uz * su * a + o.ux * sv * b2];
      eaveRing = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([su, sv]) => { const p = P(su, sv, 0, A, Bq); return [p[0], p[2]]; });
      const capC = sh(roofTint, mat === 3 ? 0.8 : mat === 2 ? 0.93 : 0.86), fasC = sh(roofTint, 0.74);   // the ridge cap and the boards
      if (roof === 'gable') {
        for (const sv of [-1, 1]) roofFace(G.roof, [P(-1, sv, yE, A, Bq), P(1, sv, yE, A, Bq), P(1, 0, yR, A, 0), P(-1, 0, yR, A, 0)], o.ux, o.uz, roofTint, mat, seed);
        for (const su of [-1, 1]) {
          const t1 = P(su, -1, h, o.a, o.b), t2 = P(su, 1, h, o.a, o.b), t3 = P(su, 0, yR, o.a, 0);
          const v0 = floors, k = [t1, t2, t3].map((p, q) => G.fac.vert(p[0], p[1], p[2], o.ux * su, 0, o.uz * su, tint, q === 0 ? 0 : q === 1 ? 2 * o.b / bay : o.b / bay, q < 2 ? v0 : v0 + (yR - h) / fh, arow, seed, 2));
          // From t1 to t2 and up to the ridge faces -u. Reverse the winding at the +u end.
          if (su < 0) G.fac.tri(k[0], k[1], k[2]); else G.fac.tri(k[0], k[2], k[1]);
        }
        polyA(G.plain, [P(-1, -1, yE, A, Bq), P(1, -1, yE, A, Bq), P(1, 1, yE, A, Bq), P(-1, 1, yE, A, Bq)], sh(tint, 0.55), 0, -1, 0);
        gableTrim(D.plain, P, o.ux, o.uz, o.a, A, Bq, yE, yR, tanp, capC, fasC, sh(tint, 0.55));   // the ridge cap, the boards, the verge soffits (walls.js)
      } else {
        for (const sv of [-1, 1]) roofFace(G.roof, [P(-1, sv, yE, A, Bq), P(1, sv, yE, A, Bq), P(1, 0, yR, rr, 0), P(-1, 0, yR, rr, 0)], o.ux, o.uz, roofTint, mat, seed);
        for (const su of [-1, 1]) roofFace(G.roof, [P(su, -1, yE, A, Bq), P(su, 1, yE, A, Bq), P(su, 0, yR, rr, 0)], -o.uz, o.ux, roofTint, mat, seed);
        polyA(G.plain, [P(-1, -1, yE, A, Bq), P(1, -1, yE, A, Bq), P(1, 1, yE, A, Bq), P(-1, 1, yE, A, Bq)], sh(tint, 0.55), 0, -1, 0);
        hipTrim(D.plain, P, o.ux, o.uz, A, Bq, rr, yE, yR, tanp, walk.es, capC, fasC);
      }
      if (chim) { near = true; if (late) (floors <= 2 ? houseChimneys : houseStacks)(K, N, { id, o, yR, tp: tanp, len: roof === 'hip' ? rr : o.a }); }   // chimneys.js
    } else if (roof === 'inset') {
      const ov = 0.3; let d = Math.min(6, o ? o.b * 0.95 : 4), inner = null;
      for (let k = 0; k < 5 && d > 0.7; k++) { const q = offsetRing(outer, -d); if (insetOk(outer, q)) { inner = q; break; } d *= 0.6; }
      if (inner) {
        const tp = useLid && lid.top > h + 0.3 ? Math.max(0.1, Math.min(1.6, (lid.top - h) / d)) : tanp;   // its top at the measured one
        const eave = eaveRing = offsetRing(outer, ov), yE = h - ov * tp, yT = h + d * tp, n = outer.length >> 1; yS = yE;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = edgeN(outer, i); if (e[2] < 0.05) continue; roofFace(G.roof, [[eave[2 * i], yE, eave[2 * i + 1]], [eave[2 * j], yE, eave[2 * j + 1]], [inner[2 * j], yT, inner[2 * j + 1]], [inner[2 * i], yT, inner[2 * i + 1]]], -e[1], e[0], roofTint, mat, seed); }
        flatRoof(G.roof, [inner], yT, roofTint, mat, seed); walk = { k: 3, tp, e: h, y: yT, wt: h };
        band(G.plain, outer, eave, yE, sh(tint, 0.55), true); vband(D.plain, eave, yE - 0.16, yE, sh(roofTint, 0.74));   // the soffit, the fascia
        if (chim) { near = true; if (late) insetChimneys(K, N, { id, ring: inner, y: yT, big: floors > 2 }); }
      } else roof = 'flat';
    }
    if (roof === 'flat') {
      const rm = mat === 5 || mat === 0 ? mat : 5;   // a flat roof is roll roofing or concrete: tiles, slate or sheet tagged on one take the colour of the rolls too
      flatRoof(G.roof, rings, h + (parapet ? 0.05 : 0), rm === mat || worship || DH?.roof ? roofTint : pick(ROOFPAL[5], id, 2), rm, seed);
      if (small && !worship) flatEdge(D.plain, outer, h, 0.12, h + 0.03 + id % 7 * 0.004, sh(roofTint, 0.82));
      if (parapet) { const q = offsetRing(outer, -0.25), pc = sh(tint, 0.82); vband(G.plain, q, h, h + 0.6, pc, -1); band(G.plain, outer, q, h + 0.6, hb('#8e8b85'), false); }
      if (floors >= 5 && !small) { const oo = o || obb(outer); if (oo) for (let k = 0; k < (oo.a > 30 ? 2 : 1); k++) { const t = oo.a > 30 ? (k ? 0.35 : -0.35) * oo.a : 0;
        if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, e]) => pip(oo.cx + oo.ux * (t + a * 2.2) - oo.uz * e * 1.6, oo.cz + oo.uz * (t + a * 2.2) + oo.ux * e * 1.6, outer))) continue;   // on the roof (not over the yard of an L or a block in steps)
        box(D.plain, oo.cx + oo.ux * t, oo.cz + oo.uz * t, oo.ux, oo.uz, 2.2, 1.6, h, h + 2.4, hb('#a29f97')); plant.push({ cx: oo.cx + oo.ux * t, cz: oo.cz + oo.uz * t, ux: oo.ux, uz: oo.uz, ha: 2.2, hb: 1.6, y1: h + 2.4 }); } }
      walk = { k: 0, y: h + (parapet ? 0.05 : 0), wt: h + (parapet ? 0.6 : 0) };
    }
    // the cornice of a historic façade: under the eaves of a pitched roof, which reach a little beyond it, or the edge of a flat one
    const cornice = (row === 0 || row === 1 || worship) && !small && h > 3, yC = Math.min(h - 0.45, yS - 0.26);
    if (cornice) {
      const cc = row === 1 ? sh(tint, 0.85) : sh(tint, 1.04), q = offsetRing(outer, roof === 'flat' ? 0.3 : 0.22);
      vband(G.plain, q, yC, yS, cc); band(G.plain, outer, q, yC, sh(cc, 0.7), true); band(G.plain, outer, q, yS, cc, false);
    }
    if (arow === 8 && !hall) { near = true; cornerBoards(N, outer, tint, yb, h); }
    if (roof !== 'flat' && !small && !mh && !worship && h > 2) {   // gutters.js
      near = true;
      if (late) gutters(N, { id, outer, eave: eaveRing, only: roof === 'gable' ? (nx, nz) => Math.abs(nz * o.ux - nx * o.uz) > 0.7 : null, y: yS - 0.03, yn: cornice ? yC - 0.05 : yS, old: row === 5, foot: (x, z) => gb - terrainH(x, z) });
    }
    if (foot.ledge && plinth > 0.25) near = true;
    if (late && foot.apron && !mh) plinthApron(N, foot, outer, BLD[bid].feet, footShut(hall, ph, outer));
    if (near && !late) nearParts(bb, N => drawLate(lr, SINKS, NOPEN, N));
    if (worship && o && !late) church(G.plain, STATE.goldGB, style, o, h, o.b * tanp, tint, name);
    // the roof for the walk (src/buildings/roofs.js): not a church's, nor over a passage
    if (walk && !worship && !ph.length && !late) {
      roofSet(bid, walk, gb, c0, c1, rings, plant);
      // a fire ladder (src/buildings/ladders.js): 9 m and more to the eaves, 150 m² and more, a roof not steeper than one in one
      if (!small && h >= 9 && floors >= 3 && Math.abs(area2(outer)) >= 150 && (walk.k === 0 || walk.tp <= 1)) {
        const ob = o || obb(outer); ladderWant(bid, ladderEdges(outer, bay, busy, walk), c0, c1, ob && ob.a > 25 ? 2 : 1);
      }
    }
}
/* The edge of the flat roof of a shed or a garage: the felt or the sheet a hand's breadth out over the walls (o) and
   turned down, y at its lip. */
function flatEdge(b, outer, h, o, y, col) {
  if (b.sink) return;
  const q = offsetRing(outer, o), n = outer.length >> 1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; polyA(b, [[outer[2 * i], h, outer[2 * i + 1]], [outer[2 * j], h, outer[2 * j + 1]], [q[2 * j], y, q[2 * j + 1]], [q[2 * i], y, q[2 * i + 1]]], col, 0, 1, 0); }
  vband(b, q, h - 0.09, y, sh(col, 0.86)); band(b, outer, q, h - 0.09, sh(col, 0.5), true);
}
function finishBuildings() {
  STATE.GBC = null; frontsDone(); releaseGroundSurf();
  for (const t of tiles.values()) {
    for (const [set, list] of [[t.m, t.meshes], [t.d, t.det]]) {
      const ms = [set.fac.mesh(matFac), set.roof.mesh(matRoof), set.plain.mesh(matPlain), set.ser.mesh(STATE.matSer), kitMesh(set.kit)];
      for (const m of ms) if (m) { m.castShadow = m.receiveShadow = true; scene.add(m); list.push(m); }
    }
  }
  const g = STATE.goldGB.mesh(matGold); if (g) { g.castShadow = true; scene.add(g); }
  for (const [B, mat] of [[new GB(true), matFac], [new GB(true), matRoof], [new KitGB(), null]]) {   // the programs of the details (lazy-tiles.js)
    polyA(B, SPECK, [255, 255, 255], 0, 1, 0); const m = mat ? B.mesh(mat) : kitMesh(B); m.castShadow = m.receiveShadow = true; speck(m);
  }
  finishInteriors();   // the insides of the homes, drawn near only (house-draw.js)
  finishShops();   // the insides of the shops (src/buildings/shop-draw.js)
  finishHalls();   // and the halls of the arsenals (src/fortress/halls.js)
  finishUnity();   // the rooms of Vienības nams (src/unity/house.js)
  finishPetera();   // the church of St Peter (src/petera/inside.js)
  finishLedus();   // the ice hall (src/ledus/inside.js)
  finishSpw();   // the stadium Lokomotīve (src/speedway/rooms.js)
}

export { buildBuildings, detailLod, finishBuildings, planHalls };
