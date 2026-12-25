import { INV, WEAPONS } from './combat.mjs';
import { PLACES } from '../src/ui/places.mjs';

// Keep the mix stable even on small fields. Guns are an incentive to look inside, away from the spawn points.
const SUPPLIES = ['ammo', 'nade', 'med', 'ammo', 'sight', 'optic', 'smoke', 'napalm', 'med', 'ammo', 'nade', 'med', 'smoke', 'ammo', 'mro', 'med'];
const ROOM = ['gun', 'ammo', 'med', 'sight', 'nade', 'ammo', 'optic', 'smoke', 'med', 'napalm', 'ammo', 'med'];
const INDOORS = [...ROOM, ...ROOM.map(k => (k === 'sight' ? 'mro' : k))];   // the two red dots by turns
const GUNS = [1, 2, 4, 5, 6, 7];   // shotgun, sniper, machine gun, M4A1, SCAR-L, AR-15
const pick = a => a[Math.floor(Math.random() * a.length)];
export const lootWeapon = kind => kind === 'gun' ? pick(GUNS) : kind === 'ammo' ? Math.floor(Math.random() * WEAPONS.length) : undefined;

export function mapLoot(world, area, arena, hubs, count = INV.itemCount) {
  const spots = [];
  const inside = (x, z) => !arena || (x - arena.cx) ** 2 + (z - arena.cz) ** 2 < (arena.r - 2) ** 2;
  const spaced = (x, z) => !spots.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < 18 ** 2);
  // Spread the attempts round the circle. If a landmark sits in a pond or on a bridge, search farther along the bank.
  function scatter(cx, cz, n, min, max, kind) {
    const goal = spots.length + n, start = Math.random() * 2 * Math.PI;
    for (let k = 0; spots.length < goal && k < Math.max(192, n * 12); k++) {
      const a = start + k * 2.4, r = Math.sqrt(min ** 2 + Math.random() * (max ** 2 - min ** 2));
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!inside(x, z) || !spaced(x, z) || !world.walkable(x, z) || world.waterAt?.(x, z) || world.roofOver?.(x, z) != null) continue;
      // Leave space to approach on foot, clear of steep banks and the edges of the fortress ramparts.
      const y = world.ground(x, z);
      if (Math.max(Math.abs(world.ground(x - 4, z) - y), Math.abs(world.ground(x + 4, z) - y),
        Math.abs(world.ground(x, z - 4) - y), Math.abs(world.ground(x, z + 4) - y)) > 0.8) continue;
      spots.push({ x, z, kind: kind || SUPPLIES[spots.length % SUPPLIES.length] });
    }
    return goal - spots.length;
  }
  function rooms(candidates, n) {
    const pool = candidates.filter(s => inside(s.x, s.z));
    for (let i = 0; i < n && pool.length;) {
      const k = Math.floor(Math.random() * pool.length), s = pool[k];
      pool[k] = pool[pool.length - 1]; pool.pop();
      if (spaced(s.x, s.z)) spots.push({ ...s, kind: INDOORS[i++ % INDOORS.length] });
    }
  }
  if (!count) return new Map();
  if (arena) {
    for (const [x, z] of arena.bases.flat()) if (spots.length < count) scatter(x, z, 1, 6, 18);
  } else if (hubs) {
    for (const [, , x, z] of PLACES) {
      const left = scatter(x, z, 1, 9, 24, pick(['med', 'ammo']));
      scatter(x, z, 2 + left, 25, 78);
    }
    for (const h of hubs) if (Math.hypot(h.cx - area.cx, h.cz - area.cz) >= area.r) scatter(h.cx, h.cz, h.loot ?? 8, 0, h.r - 25);
  }
  if ((arena || hubs) && world.lootRooms) {
    const { warehouses, upstairs } = world.lootRooms();
    rooms(warehouses, arena ? Math.min(Math.floor(count / 8), count - spots.length) : 128);
    rooms(upstairs, arena ? Math.min(Math.floor(count / 8), count - spots.length) : 256);
  }
  if (arena) scatter(area.cx, area.cz, count - spots.length, area.r * 0.2, area.r * 0.85);
  else scatter(area.cx, area.cz, count, 0, area.r - 25);
  const items = new Map();
  for (const s of spots) {
    const id = items.size + 1;
    items.set(id, { ...s, id, w: lootWeapon(s.kind), active: true, respawnAt: 0 });
  }
  return items;
}
