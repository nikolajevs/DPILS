import { bbox, pip } from '../core/util.js';

/* ---------- raised sidewalks ----------
   The sidewalks are slabs WH above the road (src/world/streets.js lays them, with a kerb along the road edge).
   Everything that walks or stands on them finds the extra height here: walkLift adds it for the player, and the
   lamps, the signal posts, the stop shelters and the tram poles add it where they stand. Each piece of a sidewalk is
   registered as its footprint ring (walkSlab below), cut exactly as it is drawn. */
const WH = 0.13;
/* raised slabs the body stands on: a bus platform, a station platform, a flight of steps. Each is a footprint ring
   at a constant height above the level city (or, for a sidewalk ramped down at a crossing, a function h(x, z) of the
   point); walkH takes the highest one under the point. The walk's step-up
   (src/game/player.js) climbs a rise of up to STEP per substep, so a kerb or a tread is a step, not a wall and not a
   teleport: the feet follow the slab the renderer drew. Register a tread per step for a discrete flight. */
const SLABS = [];
/* Spatial hash of the slab footprints. The sidewalks of the whole city register a ring each (src/world/streets.js),
   so SLABS holds thousands of entries: a linear scan of them on every height query made walkLift ~300× dearer than
   terrainH and froze the bot pathfinder for seconds at the start of a fight (it asks walkable hundreds of thousands
   of times). A slab whose box covers the point is registered in the point's cell, so the query reads one cell, not
   the whole array — the same box-and-pip test, only over the slabs that can possibly cover the point. */
const SCELL = 24, SG = new Map();   // the numbers of the slabs of a cell; fine: below
const skey = (i, j) => (i + 2000) * 4096 + (j + 2000);
// At grade-separated crossings the same footprint can hold slabs on two
// levels. Compare their vertical offsets from the terrain, as used to draw them.
function walkSlab(ring, h, lift = null) {
  const r = ring instanceof Float32Array ? ring : Float32Array.from(ring), bb = bbox(r), id = SLABS.length;
  SLABS.push({ r, h, bb, lift });
  const i0 = Math.floor(bb[0] / SCELL), i1 = Math.floor(bb[2] / SCELL), j0 = Math.floor(bb[1] / SCELL), j1 = Math.floor(bb[3] / SCELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = skey(i, j); let l = SG.get(k); if (!l) SG.set(k, l = { ids: [], fine: [] }); l.ids.push(id); l.fine.length = 0; }
}
/* The ring of a sidewalk has hundreds of points, and pip goes round them all. So a place asked again and again (one leaf of a
   kerb after another, the wheels of a car) gets lists of its own, FINE metres across: of each slab there only the edges that
   can count for a point of that box, those that reach its band of z and are not all to the left of it (pip looks to the
   right). The sums are those of pip, to the last bit. Till then fine holds how often the place was asked. KEPT places have lists at
   a time (a couple of kilobytes each), then all of them start anew. */
const FINE = 6, ROW = SCELL / FINE, ASKED = 6, KEPT = 3000, listed = [];
function finer(l, x0, z0) {
  if (listed.length >= KEPT) { for (const c of listed) c.fine.length = 0; listed.length = 0; } listed.push(l);
  const out = [], x1 = x0 - 0.01, z1 = z0 - 0.01, z2 = z0 + FINE + 0.01;   // a hair wider: x / SCELL is rounded
  for (const id of l.ids) {
    const { r, h, bb, lift } = SLABS[id], n = r.length >> 1, e = []; if (bb[0] > x0 + FINE + 0.01 || bb[2] < x1 || bb[1] > z2 || bb[3] < z1) continue;
    for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1]; if (Math.min(zi, zj) <= z2 && Math.max(zi, zj) >= z1 && Math.max(xi, xj) >= x1) e.push(xi, zi, xj, zj); }
    if (e.length) out.push({ e: Float64Array.from(e), h, bb, lift });
  }
  return out;
}
function within(x, z, e) { let c = false; for (let k = 0; k < e.length; k += 4) { const xi = e[k], zi = e[k + 1], xj = e[k + 2], zj = e[k + 3]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function walkH(x, z, lift = null) {
  const i = Math.floor(x / SCELL), j = Math.floor(z / SCELL), l = SG.get(skey(i, j)); if (!l) return 0;
  const a = Math.min(ROW - 1, Math.floor((x - i * SCELL) / FINE)), b = Math.min(ROW - 1, Math.floor((z - j * SCELL) / FINE)), k = a * ROW + b;
  let f = l.fine[k]; if (typeof f !== 'object') { const n = (f || 0) + 1; f = n > ASKED ? finer(l, i * SCELL + a * FINE, j * SCELL + b * FINE) : null; l.fine[k] = f || n; }
  const s = f || l.ids; let h = 0;
  for (let q = 0; q < s.length; q++) { const sl = f ? s[q] : SLABS[s[q]], bb = sl.bb; if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && (sl.h > h || typeof sl.h === 'function') && (f ? within(x, z, sl.e) : pip(x, z, sl.r))
    && (lift === null || !sl.lift || Math.abs(sl.lift(x, 0, z) - lift) < 0.5)) { const v = typeof sl.h === 'function' ? sl.h(x, z) : sl.h; if (v > h) h = v; } }
  return h;
}

// the slabs with a point in the box, each once: fn(its ring, its height over the ground or the function of it)
function eachSlab(x0, z0, x1, z1, fn) {
  const seen = new Set();
  for (let i = Math.floor(x0 / SCELL); i <= Math.floor(x1 / SCELL); i++) for (let j = Math.floor(z0 / SCELL); j <= Math.floor(z1 / SCELL); j++) for (const id of SG.get(skey(i, j))?.ids || []) {
    if (seen.has(id)) continue; seen.add(id);
    const { r, h, bb } = SLABS[id]; if (bb[2] >= x0 && bb[0] <= x1 && bb[3] >= z0 && bb[1] <= z1) fn(r, h);
  }
}

// for the finished streets (src/world/streets-ready.js)
const slabsReady = { settle(on) { const all = SLABS.splice(0); SG.clear(); for (const { r, h, lift } of all) walkSlab(on(r), h, lift); }, out: () => SLABS.map(({ r, h, lift }) => [r, h, lift]), lay(v) { for (const [r, h, lift] of v) walkSlab(r, h, lift); } };

export { WH, eachSlab, slabsReady, walkH, walkSlab };
