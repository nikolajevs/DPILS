import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { area2, bbox, edgeN, hb, offsetRing, pip, triangulate } from '../core/util.js';
import { houseBarriers, houseOpen } from '../buildings/houses.mjs';
import { roofSet, topSet, wallSegment } from '../buildings/roofs.js';
import { WALL_T, hallWalls } from '../buildings/warehouses.mjs';
import { floorAdd } from '../buildings/wh-floor.js';
import { scene } from '../render/renderer.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { BGRID, BLD, COL, M_ASPH } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { walkSlab } from '../world/walkgrid.js';
import { BR, frontOf, lookOf } from './fuel-brands.js';
import { fuelMaterial } from './fuel-material.js';
import { K, Pen, level } from './fuel-mesh.js';
import { canopy, details, fence, island, shop, stand, wash } from './fuel-parts.js';
import { FUEL_DROP, KERB, SHOP, fuelFences, fuelWorld, stations } from './fuel-plan.mjs';
import { shopLod, shopTiles } from './fuel-shop.js';
import { fuelSigns } from './fuel-signs.js';
import { lazyLod, speck, SPECK } from './lazy-tiles.js';
import { spwFlag } from './speedway.js';
import { standPost } from '../world/street-posts.js';

/* ---------- the filling stations ----------
   What stands where: fuel-plan.mjs, the same for the page and the game server; how it looks, brand by brand: fuel-brands.js
   and fuel-parts.js; the insides of the shops and of the car washes: fuel-shop.js; the patterns and the signs: fuel-material.js,
   fuel-signs.js. Here the stations are put into the city: what stops a body, a car and a bullet, the kerbs and the floors
   to walk on, the ground, the lamps, the meshes. The canopies are plates in the air, open under them; the pumps, the
   columns, the bins, the containers stop everything up to their tops; the shops are hollow, their doors stand open, and
   so do the gates of the car washes. */
const fuelCen = r => { let x = 0, z = 0; const n = r.length >> 1; for (let i = 0; i < n; i++) { x += r[2 * i]; z += r[2 * i + 1]; } return [x / n, z / n]; };
// a house of the cadastre that a station stands for (by its number in citydata.js)
const fuelDrops = id => FUEL_DROP.has(id);
let PLOTS = null;   // where no tree grows and no car is parked
function fuelNoTree(x, z) {
  PLOTS ||= stations().flatMap(st => [st.plot || offsetRing(Float32Array.from(st.canopy.ring), 4), ...st.shops.map(p => offsetRing(Float32Array.from(p.outer), 1.6))]).map(r => ({ r, bb: bbox(r) }));
  for (const P of PLOTS) if (x >= P.bb[0] && x <= P.bb[2] && z >= P.bb[1] && z <= P.bb[3] && pip(x, z, P.r)) return true; return false;
}

function record(b) {
  const bb = b.bb ||= bbox(b.ring), id = BLD.push(b) - 1;
  for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = BGRID.get(k); if (!l) BGRID.set(k, l = []); l.push(id); }
  return id;
}
const over = y => (x, z) => y - terrainH(x, z);   // a slab level at y, as walkSlab asks for it

/* A shop opened: its record, its walls with the doors open, its floor. The pavement before a door lies level with the floor
   at the wall and comes down to a low kerb; a gate has a ramp (aprons: fuel-parts.js draws the same ones) */
function openShop(p, brand) {
  const fa = p.floor, id = record({ ring: p.outer, kind: 2, top: p.h, base: 0, tint: hb(brand.shop.wall[0]) }), b = BLD[id], c0 = COL.s.length / 6;
  for (const w of hallWalls(p)) COL.add(w[0], w[1], w[2], w[3], 0, 0);
  const c1 = COL.s.length / 6; roofSet(id, { k: 0, y: p.h, wt: p.h + 0.15 }, fa, c0, c1, [p.outer]);
  b.wh = Object.assign(houseOpen(p, fa, fa), { wins: p.wins, gb: fa, ser: true }); houseBarriers(p, fa, wallSegment);
  p.aprons = aprons(p); for (const a of p.aprons) if (!a.ramp) walkSlab(a.ring, (x, z) => a.y(...a.sv(x, z)) - terrainH(x, z));
  floorAdd(p.inner, fa, p.doors, 0, fa, [], p.aprons.filter(a => a.ramp).map(a => ({ d: a.d, out: a.dep, rise: a.rise })));
}
/* { ring, x, z, ux, uz: along the wall, nx, nz: away from it, s0, s1, dep, y(s, v): the level at v metres from the wall } */
function aprons(p) {
  const out = [], put = (d, s0, s1, dep, ramp) => {
    const P = (s, v) => [d.x + d.tx * s + d.nx * v, d.z + d.tz * s + d.nz * v], ring = [[s0, 0], [s1, 0], [s1, dep], [s0, dep]].flatMap(([s, v]) => P(s, v)), foot = s => terrainH(...P(s, dep)), rise = p.floor - foot((s0 + s1) / 2), y0 = 0.3;
    out.push({ d, ring, s0, s1, dep, ramp, rise, P, sv: (x, z) => [(x - d.x) * d.tx + (z - d.z) * d.tz, (x - d.x) * d.nx + (z - d.z) * d.nz], y: (s, v) => { const t = Math.max(0, Math.min(1, ramp ? v / dep : (v - y0) / (dep - y0))), f = ramp ? p.floor - rise : Math.min(p.floor, foot(s) + 0.12); return p.floor + (f - p.floor) * t; } });
  };
  for (const d of p.doors) {
    if (d.gate) { const g = terrainH(d.x + d.nx, d.z + d.nz); put(d, -d.w / 2 - 0.25, d.w / 2 + 0.25, Math.max(0.6, (p.floor - g) * 8), true); continue; }
    if (!d.main) { put(d, -d.w / 2 - 0.35, d.w / 2 + 0.35, 1.2 + Math.max(0, p.floor - terrainH(d.x + d.nx, d.z + d.nz) - 0.2) * 3, false); continue; }
    const [a, b] = frontOf(p, d); put(d, a, b, 1.5 + Math.max(0, p.floor - terrainH(d.x + d.nx * 1.5, d.z + d.nz * 1.5) - 0.25) * 2.5, false);
  }
  return out;
}

/* The joints of the concrete under a canopy: strips of 3 cm along u and across it, about 4 m apart, cut off by the outline */
function joints(ring, ux, uz, put) {
  const n = ring.length >> 1, W = 0.015;
  for (const [ax, az] of [[ux, uz], [-uz, ux]]) {   // the strips run along (ax, az), one beside the other along (-az, ax)
    const uv = Array.from({ length: n }, (_, i) => [ring[2 * i] * ax + ring[2 * i + 1] * az, ring[2 * i + 1] * ax - ring[2 * i] * az]), v0 = Math.min(...uv.map(q => q[1])), v1 = Math.max(...uv.map(q => q[1])), m = Math.max(1, Math.round((v1 - v0) / 4));
    for (let k = 1; k < m; k++) {
      const v = v0 + (v1 - v0) * k / m, cut = []; for (let i = 0; i < n; i++) { const [a, b] = uv[i], [c, d] = uv[(i + 1) % n]; if ((b > v) !== (d > v)) cut.push(a + (c - a) * (v - b) / (d - b)); }
      cut.sort((p, q) => p - q); for (let i = 0; i + 1 < cut.length; i += 2) put([[cut[i], v - W], [cut[i + 1], v - W], [cut[i + 1], v + W], [cut[i], v + W]].flatMap(([a, b]) => [a * ax - b * az, a * az + b * ax]));
    }
  }
}

const TILES = []; let MAT = null;
function* build(t) {   // the small things of a station, near the eye only
  const B = new GB(true), it = details(B, t.st, lookOf(t.st.S)); let done = false;
  while (!done) { const was = STATE.GBC; try { done = it.next().done; } finally { STATE.GBC = was; } yield; }
  const m = B.take(MAT); if (m) { m.name = 'fuel details'; m.castShadow = m.receiveShadow = true; yield m; }
}
function fuelLod(x, z, y) { if (TILES.length) { lazyLod(TILES, x, z, y, 130, build, { margin: 80, keep: 160, reach: 0 }); shopLod(x, z, y); } }

function lmFuel(K0) {
  const sign = fuelSigns(); MAT = fuelMaterial(sign, false); const world = fuelWorld(TERR.on ? terrainH : () => 0), B = new GB(true), FAR = new GB(true), asph = new GB(false), conc = new GB(false);
  for (const p of world.plates) { record({ ring: Float32Array.from(p.ring), kind: 12, top: p.y - p.y0 + p.H, base: p.base, y0: p.y0, y: p.y }); topSet(p.ring, p.y - 0.18, p.y0); }
  for (const o of world.solids) {
    record({ ring: Float32Array.from(o.ring), bb: o.bb, kind: 5, top: o.ht, y: o.y, base: 0, prop: true }); const e = Math.max(0.005, o.ha - o.hb);
    wallSegment(o.cx - o.ux * e, o.cz - o.uz * e, o.cx + o.ux * e, o.cz + o.uz * e, o.hb, o.y); if (['pump', 'bin', 'box', 'cage', 'tank', 'air'].includes(o.k)) topSet(o.ring, o.y);
  }
  for (const [ax, az, bx, bz] of fuelFences()) wallSegment(ax, az, bx, bz, 0, Math.max(terrainH(ax, az), terrainH(bx, bz)) + 2.05, -Infinity, WALL_TAG);   // a body climbs over it
  const ground = (b, ring, col) => { const t0 = triangulate([Float32Array.from(ring)]), { flat, tris } = TERR.on ? subTris(t0.flat, t0.tris, 0.25) : t0, v = b.v; b.ensure(flat.length / 2);
    for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], 0, flat[i + 1], 0, 1, 0, col); for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]); };
  for (const st of world.stations) {
    const { S } = st, A = lookOf(S), bb = bbox(Float32Array.from([...st.canopy.ring, ...st.shops.flatMap(p => p.outer), ...st.washes.flatMap(w => w.ring), ...st.stands.flatMap(o => [o.cx, o.cz])]));
    STATE.GBC = null; ground(asph, st.plot || offsetRing(Float32Array.from(st.canopy.ring), 7), hb('#5d5e60')); for (const c of [st.canopy, ...st.gas, ...st.washes]) ground(conc, c.ring, hb('#8b8881'));
    for (const c of [st.canopy, ...st.washes]) joints(c.ring, c.tx ?? st.islands[0].ux, c.tz ?? st.islands[0].uz, r => ground(conc, r, hb('#4d4c4a')));
    for (const c of [{ ...st.canopy, islands: st.islands }, ...st.gas.map(g => ({ ...g, islands: [g.island], gas: true }))]) {
      const Q = c.gas ? BR.lpg : A; level(c.base, () => canopy(B, c, Q, st, (x, y, z) => addLight(x, y, z, 2)));
      c.islands.forEach((o, i) => { level(o.base, () => island(B, o, Q, i + 1, c)); const n = 8, cap = []; for (const q of [-1, 1]) for (let j = 0; j <= n; j++) { const a = (j / n - 0.5) * Math.PI + (q > 0 ? 0 : Math.PI), s = q * (o.h - o.w) + Math.cos(a) * o.w, v = Math.sin(a) * o.w; cap.push(o.cx + o.ux * s - o.uz * v, o.cz + o.uz * s + o.ux * v); } walkSlab(cap, over(o.base + KERB)); });
    }
    for (const w of st.washes) level(w.base, () => wash(B, w, S.wb ? BR[S.wb] : A, (x, y, z) => addLight(x, y, z, 2)));
    for (const p of st.shops) { const Q = p.brand = p.sp.by ? lookOf(S, p.sp.by) : A; openShop(p, Q); level(p.floor, () => { shop(B, FAR, p, Q); const d = p.doors[0]; addLight(d.x + d.nx * 0.5, 2.95, d.z + d.nz * 0.5, 2); }); shopTiles(p); }
    for (const o of st.stands) level(o.base, () => { if (o.k === 'flag') standPost(o.cx, o.cz, { kind: 'flag', h: o.ht, r: 0.08 }, P => { stand(P.of(MAT, true), o, A); spwFlag(P.plain, o.cx, o.cz, 8.5, [0.94, 0.34], A.flag); }); else stand(B, o, A); });
    if (st.fence) level(Math.max(...Array.from({ length: st.fence.length / 2 }, (_, i) => terrainH(st.fence[2 * i], st.fence[2 * i + 1]))), () => fence(B, st.fence, A));
    TILES.push({ x0: bb[0], z0: bb[1], s: Math.max(bb[2] - bb[0], bb[3] - bb[1]), m: null, st });
  }
  STATE.GBC = null;
  const gm = (b, mat, order) => { const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); } };
  gm(asph, M_ASPH, -37.4); gm(conc, M_ASPH, -33.9);   // the plots under the sidewalks and service roads, the slabs under the canopies over them
  const m = B.mesh(MAT); m.name = 'fuel stations'; m.castShadow = m.receiveShadow = true; scene.add(m);
  const f = FAR.mesh(MAT); if (f) { f.name = 'fuel far glass'; f.receiveShadow = true; f.userData.noProbe = true; scene.add(f); }
  { const D = new GB(true); new Pen(D, 0, 0, 1, 0).face(SPECK.map(([x, y, z]) => [x, z, y]), [0, 0, 1], K('#888888', 0, 0.5)); speck(D.mesh(MAT)); }
  shopTiles(null, sign);
}

export { fuelCen, fuelDrops, fuelLod, fuelNoTree, lmFuel, openShop, record };
