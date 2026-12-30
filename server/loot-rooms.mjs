/* The open buildings of the city as places for loot (loot.mjs): every home, block of flats, warehouse, shop, car service
   and landmark one can walk into. A building has slots — how many things it can hold by its size — and find(): a place on
   the floor of one of its storeys, clear of the walls, the shelves, the stairs and the holes in the slabs.
   The rooms of a plan are joined by doorways and its storeys by stairs (tools/house-test.mjs walks them), so in most
   houses any clear place can be walked to. The landmarks and the houses with a part closed off (a room without a doorway,
   a corner behind shelves) have a list of places instead, loot-places.json: tools/loot-places.mjs finds these houses and
   walks to every place it writes down. tools/loot-test.mjs walks through a part of the city.
   The places of a storey are found once, when it is first asked for one, and the later rounds only choose of them. */
import fs from 'node:fs';
import { area2, pip } from '../src/buildings/warehouses.mjs';

const LISTED = JSON.parse(fs.readFileSync(new URL('./loot-places.json', import.meta.url), 'utf8'));   // id → for every storey [x, z, x, z, …]
const ROOM = Array.from({ length: 8 }, (_, i) => [0.6 * Math.cos(i * Math.PI / 4), 0.6 * Math.sin(i * Math.PI / 4)]);   // what has to be free round a thing
const cap = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));

function slotsOf(kind, p, area) {
  if (kind === 'house') return p.floors;
  if (kind === 'block') return cap(Math.max(1, p.cages?.length || 0) * (p.floors > 3 ? 1.5 : 1), 1, 6);
  if (kind === 'hall') return cap(1 + area / 350, 1, 5);
  if (kind === 'shop') return cap(2 + area / 250, 2, 10);
  return cap(3 + area * p.floors / 150, 4, 24);   // a landmark, an arsenal of the fortress, a car service
}

export function openHouses({ plans, houseOf, planFloor, buildingAt, floorAt, walkable, waterAt }) {
  const list = [];
  for (const [id, p] of plans) {
    const b = houseOf(id); if (!b?.wh) continue;
    // a door one can come to: not walled up by a neighbour, not in the water, inside the quarantine. A landmark without a list of doors is known to be open (hand-plans.mjs)
    const out = d => walkable(d.x + d.nx * 1.2, d.z + d.nz * 1.2) || walkable(d.x + d.nx * 2, d.z + d.nz * 2);
    if (!(p.landmark || p.doors.some(out))) continue;
    const kind = p.hand ? 'landmark' : p.house ? p.block ? 'block' : 'house' : p.shop ? 'shop' : 'hall';
    list.push({ id, kind, x: (b.bb[0] + b.bb[2]) / 2, z: (b.bb[1] + b.bb[3]) / 2, slots: slotsOf(kind, p, Math.abs(area2(p.inner))), floors: p.house ? p.floors : 1, listed: LISTED[id], b, p, kept: [] });
  }
  const storeyY = (h, k) => h.b.wh.floor + (h.p.lv ? h.p.lv[k] : k * h.p.fh);

  // a place at (x, z) on storey k: { x, z, y, rise } or null. rise: how high it lies over the floor the page finds there by itself
  function place(h, k, x, z) {
    const { b, p } = h, w = b.wh; if (!pip(x, z, w.inner) || waterAt(x, z)) return null;
    const base = floorAt(x, z), y = k ? storeyY(h, k) : base;
    if (p.house ? !k && Math.abs(base - w.floor) > 0.05 : Math.abs(planFloor(p) - base) > 0.9) return null;   // the steps inside a door, a low yard; a warehouse on a slope: the page has its floor at the high side, over the item
    if (p.house && !buildingAt(x, z, y - 0.05)?.slab) return null;   // the hole of the stairs, a pit
    for (const up of [0.5, 1.5]) { if (buildingAt(x, z, y + up)) return null; for (const [dx, dz] of ROOM) if (buildingAt(x + dx, z + dz, y + up)) return null; }
    if (p.cages?.length) {   // not on the stairs of a block
      const o = p.o, u = (x - o.cx) * o.ux + (z - o.cz) * o.uz, v = -(x - o.cx) * o.uz + (z - o.cz) * o.ux;
      for (const c of p.cages) if (c.q ? u > c.q[0] && u < c.q[2] && v > c.q[1] && v < c.q[3] : Math.abs(u - c.du) < 1.8 && v > Math.min(c.v0, c.v1) && v < Math.max(c.v0, c.v1)) return null;
    }
    return { x, z, y, rise: y - base };
  }

  // the places of storey k: as many as it takes for the rounds to differ, without the nearest to the doors: one has to go in
  const wanted = h => 2 + Math.ceil(1.5 * h.slots / h.floors);
  function placesOf(h, k, rand) {
    const want = wanted(h), bb = h.b.wh.ib, out = [];
    if (h.listed) { const l = h.listed[k] || []; for (let i = 0; i < l.length; i += 2) { const s = place(h, k, l[i], l[i + 1]); if (s) out.push(s); } return out; }
    for (let i = 0; i < want * 12 && out.length <= want; i++) {
      const s = place(h, k, bb[0] + rand() * (bb[2] - bb[0]), bb[1] + rand() * (bb[3] - bb[1])); if (s) out.push(s);
    }
    const far = s => Math.min(1e3, ...h.p.doors.map(d => Math.hypot(d.x - s.x, d.z - s.z)));
    if (out.length > 1) out.splice(out.reduce((a, s, i) => (far(s) < far(out[a]) ? i : a), 0), 1);
    return out;
  }
  // a place on storey k, null: no room on it
  function find(h, k, rand = Math.random) {
    const l = h.kept[k] ||= placesOf(h, k, rand); return l.length ? l[Math.floor(rand() * l.length)] : null;
  }
  return { list, find, place, wanted, storeyY, buildingAt, floorAt };
}
