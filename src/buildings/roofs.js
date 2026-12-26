import { BGRID, BLD, COL } from '../world/data.js';
import { pip } from '../core/util.js';
import { rampY, slabAt, storeyOf } from './warehouses.mjs';

/* ---------- the roofs the body stands on ----------
   A house whose roof the builder knows registers it here (roofSet): the surface over its outline — flat at one
   height, or the slopes of a gable, a hip or the ring of an inset roof up to its flat top — in absolute metres (the
   level the house stands at on its slope included), and the top of its walls (the eaves, or the parapet over a flat
   roof). The walk (src/game/player.js) stands on the highest roof under the feet that is not above them (roofLift),
   and the walls of such a house stop the body only below their top (wallTop): over the parapet the body steps off and
   falls, from a taller roof it drops onto a lower one. The plant on a roof (the lift machine rooms of the 9-storey
   blocks, the vent stacks) is a wall of its own height there. A house the builder does not know (a landmark, a church,
   a canopy) keeps walls as tall as the sky, as before: nobody gets onto it.

   The game server knows the houses by their cadastre height only (server/world.mjs): a body on a roof is above its
   roof line there as long as the drawn roof and the cadastre agree, which is what src/buildings/ladders.js checks
   before it hangs a ladder on a house. */
const RISE = 0.4;   // a roof this much over the feet is still a step up (the walk's STEP)
// the top of each walking-collision segment (COL), absolute; a segment not set here is as tall as the sky
let WT = new Float32Array(0);
function wallTopSet(c0, c1, y) {
  if (c1 <= c0) return;
  if (c1 > WT.length) { const n = new Float32Array(Math.max(c1, WT.length * 2, 1 << 16)).fill(Infinity); n.set(WT); WT = n; }
  WT.fill(y, c0, c1);
}
const wallTop = id => id < WT.length ? WT[id] : Infinity;
/* the underside of a segment, absolute: the parapets of a bridge stand on its deck, and a street, a car or a walker
   under the bridge passes below them (src/world/streets.js bridge). A segment not set here stands on the ground */
let WB = new Float32Array(0);
function wallBottomSet(id, y) {
  if (id >= WB.length) { const n = new Float32Array(Math.max(id + 1, WB.length * 2, 1 << 12)).fill(-Infinity); n.set(WB); WB = n; }
  WB[id] = y;
}
// for the finished streets (src/world/streets-ready.js): the walls of its fences and parapets
const wallsReady = { out: () => ({ WT, WB }), lay(v) { WT = v.WT; WB = v.WB; } };
const wallBottom = id => id < WB.length ? WB[id] : -Infinity;
// Absolute vertical bounds for one collision segment. Deck edges have a bottom, supports end below the road. tag: its
// COL tag (a fence the body climbs over: src/world/climb-tags.mjs)
function wallSegment(ax, az, bx, bz, radius, top, bottom = -Infinity, tag = 0) {
  const id = COL.s.length / 6;
  COL.add(ax, az, bx, bz, radius, tag);
  wallTopSet(id, id + 1, top);
  if (bottom !== -Infinity) wallBottomSet(id, bottom);
}
// the shortest way from (x, z) to the outline r
function edgeDist(r, x, z) {
  let d = 1e9; const n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = r[2 * j], az = r[2 * j + 1], dx = r[2 * i] - ax, dz = r[2 * i + 1] - az, l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const e = Math.hypot(x - ax - t * dx, z - az - t * dz); if (e < d) d = e;
  }
  return d;
}
/* the height of the roof r at (x, z) inside its outline. r.k: 0 flat at r.y; 1 a gable, the ridge r.y along the long
   axis of the box r.o, falling r.tp a metre across; 2 a hip, the ends falling r.es a metre past r.rr from the middle;
   3 an inset roof, rising r.tp a metre from the walls (r.e at the wall line) up to its flat top r.y */
function roofY(r, x, z) {
  if (r.k === 0) return r.y;
  if (r.k === 3) return Math.min(r.y, r.e + edgeDist(r.ring, x, z) * r.tp);
  const o = r.o, dx = x - o.cx, dz = z - o.cz, u = Math.abs(dx * o.ux + dz * o.uz), v = Math.abs(dz * o.ux - dx * o.uz);
  return r.k === 1 ? r.y - v * r.tp : r.y - Math.max(v * r.tp, (u - r.rr) * r.es);
}
/* The builder has drawn house bid with the roof r (heights over the level it stands at, gb absolute), and its walls
   are the COL segments [c0, c1). rings: its outline and courtyards. plant: the boxes on the roof
   [{ cx, cz, ux, uz, ha, hb, y1 }] (half sizes along u and across, the top over the level), walls up there. */
function roofSet(bid, r, gb, c0, c1, rings, plant) {
  const b = BLD[bid], R = { ...r, y: r.y + gb, e: (r.e ?? r.y) + gb, wt: r.wt + gb };
  R.lo = Math.min(R.y, R.e);   // the lowest point of the roof: under it a query need not look further
  if (R.k === 3) R.ring = rings[0];
  b.rf = R; b.rh = rings.length > 1 ? rings.slice(1) : null;   // the courtyards are open below the roof line
  wallTopSet(c0, c1, R.wt);
  if (plant) for (const p of plant) {
    const vx = -p.uz, vz = p.ux, P = (su, sv) => [p.cx + p.ux * su * p.ha + vx * sv * p.hb, p.cz + p.uz * su * p.ha + vz * sv * p.hb];
    const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], s0 = COL.s.length / 6;
    for (let i = 0; i < 4; i++) { const a = q[i], e = q[(i + 1) % 4]; COL.add(a[0], a[1], e[0], e[1], 0, 0); }
    wallTopSet(s0, COL.s.length / 6, p.y1 + gb);
    for (let c = s0; c < COL.s.length / 6; c++) wallBottomSet(c, R.lo);   // it stands on the roof: a hollow house's rooms and stairs under it are free
  }
}
/* The flat tops of small solid things the body can climb onto (src/game/player.js vaultTry): a woodpile, a compost
   box of a yard (src/landmarks/gardens.js). ring: the outline (x, z pairs), y: the top, absolute; their sides are COL
   walls with that top. y0: the underside of one that people walk under (the gallery of the arsenal, src/fortress/ramps.mjs). A grid of TOP_CELL metres; roofLift stands the body on them as on a roof */
const TOPS = new Map(), TOP_CELL = 20;
function topSet(ring, y, y0 = -Infinity) {
  const bb = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ring.length; i += 2) { bb[0] = Math.min(bb[0], ring[i]); bb[1] = Math.min(bb[1], ring[i + 1]); bb[2] = Math.max(bb[2], ring[i]); bb[3] = Math.max(bb[3], ring[i + 1]); }
  const t = { ring, bb, y, y0 };
  for (let i = Math.floor(bb[0] / TOP_CELL); i <= Math.floor(bb[2] / TOP_CELL); i++) for (let j = Math.floor(bb[1] / TOP_CELL); j <= Math.floor(bb[3] / TOP_CELL); j++) {
    const k = (i + 2000) * 4096 + j + 2000; let l = TOPS.get(k); if (!l) TOPS.set(k, l = []); l.push(t);
  }
}
// the things of the storey of a house at the height alt: near (x, z) where they are kept by squares (warehouses.mjs nearLists)
const NOTHING = [];
const thingsAt = (w, x, z, alt) => { const k = storeyOf(w, alt - w.floor); return w.near ? w.near[k].get(Math.floor(x / 4) * 65536 + Math.floor(z / 4)) || NOTHING : w.pf[k]; };
// the highest roof under (x, z) that is not above the feet at alt (absolute), or −Infinity: the body stands on it
function roofLift(x, z, alt) {
  let best = -Infinity; const lim = alt + RISE;
  const tl = TOPS.get((Math.floor(x / TOP_CELL) + 2000) * 4096 + Math.floor(z / TOP_CELL) + 2000);
  if (tl) for (const t of tl) { const bb = t.bb; if (t.y <= lim && t.y > best && x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, t.ring)) best = t.y; }
  const l = BGRID.get((Math.floor(x / 60) + 2000) * 4096 + Math.floor(z / 60) + 2000); if (!l) return best;
  for (let q = 0; q < l.length; q++) {
    const b = BLD[l[q]], r = b.rf, bb = b.bb; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue;
    if (b.wh?.stand) { const y = b.wh.stand(x, z, lim); if (y > best) best = y; continue; }   // a house that knows its own floors (src/unity/plan.mjs)
    if (b.wh) for (const p of b.wh.pf ? thingsAt(b.wh, x, z, alt) : b.wh.props) { const pb = p.bb; if (p.y <= lim && p.y > best && x >= pb[0] && x <= pb[2] && z >= pb[1] && z <= pb[3] && pip(x, z, p.ring)) best = p.y; }   // the crates and racks in a hall (warehouses.mjs)
    if (b.wh && b.wh.house) {   // a home (houses.mjs): the slab of the upper storey round the hole of its stairs, the stairs
      const w = b.wh, ib = w.ib;
      if (x >= ib[0] && x <= ib[2] && z >= ib[1] && z <= ib[3] && pip(x, z, w.inner)) {
        for (const s of w.slabs) if (s.y <= lim && s.y > best && slabAt(s, x, z)) best = s.y;
        if (w.ramps) for (const r of w.ramps) { const rb = r.bb; if (x >= rb[0] && x <= rb[2] && z >= rb[1] && z <= rb[3] && pip(x, z, r.ring)) { const y = rampY(r, x, z); if (y <= lim && y > best) best = y; } }
      }
    }
    if (!r || r.lo > lim) continue;
    const y = roofY(r, x, z); if (y > lim || y <= best) continue;
    if (!pip(x, z, b.ring) || (b.rh && b.rh.some(h => pip(x, z, h)))) continue;
    best = y;
  }
  return best;
}

// the lowest ceiling over the feet at feet (absolute) at (x, z) in a home: the underside of its slab, its top ceiling,
// and that of a landing one walks under; Infinity in the open (a jump does not put the head through the floor upstairs)
function headroom(x, z, feet) {
  let best = Infinity;
  const tl = TOPS.get((Math.floor(x / TOP_CELL) + 2000) * 4096 + Math.floor(z / TOP_CELL) + 2000);
  if (tl) for (const t of tl) { const bb = t.bb; if (t.y0 > feet + 0.3 && t.y0 < best && x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, t.ring)) best = t.y0; }
  const l = BGRID.get((Math.floor(x / 60) + 2000) * 4096 + Math.floor(z / 60) + 2000); if (!l) return best;
  for (let q = 0; q < l.length; q++) {
    const w = BLD[l[q]].wh; if (!w || !w.house) continue; const ib = w.ib;
    if (x < ib[0] || x > ib[2] || z < ib[1] || z > ib[3] || !pip(x, z, w.inner)) continue;
    if (w.over) { best = Math.min(best, w.over(x, z, feet)); continue; }
    if (w.ceil > feet + 0.3 && w.ceil < best) best = w.ceil;
    for (const s of w.slabs) if (s.y0 > feet + 0.3 && s.y0 < best && slabAt(s, x, z)) best = s.y0;
    if (w.ramps) for (const r of w.ramps) if (r.th && r.y1 > feet && x >= r.bb[0] && x <= r.bb[2] && z >= r.bb[1] && z <= r.bb[3] && pip(x, z, r.ring)) { const y = rampY(r, x, z) - r.th; if (y > feet + 0.3 && y < best) best = y; }   // a flight of stairs over the head
  }
  return best;
}
export { RISE, headroom, roofLift, roofSet, roofY, topSet, wallBottom, wallBottomSet, wallSegment, wallTop, wallTopSet, wallsReady };
