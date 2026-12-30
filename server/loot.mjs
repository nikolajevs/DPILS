import { INV, KNIVES, LOOT, LOOT_KNIFE, WEAPONS, W_KNIFE } from './combat.mjs';
import { PLACES } from '../src/ui/places.mjs';

// Keep the mix stable even on small fields. Guns are an incentive to look inside, away from the spawn points.
const SUPPLIES = ['ammo', 'nade', 'med', 'ammo', 'sight', 'optic', 'smoke', 'napalm', 'med', 'ammo', 'nade', 'med', 'smoke', 'ammo', 'mro', 'med'];
const INDOORS = ['ammo', 'med', 'sight', 'nade', 'ammo', 'optic', 'smoke', 'med', 'napalm', 'ammo', 'med', 'ammo', 'med', 'mro', 'nade', 'ammo', 'smoke', 'med'];   // what lies in a room beside the guns (LOOT.gun)
const GUNS = [1, 2, 4, 5, 6, 7];   // shotgun, sniper, machine gun, M4A1, SCAR-L, AR-15
const pick = a => a[Math.floor(Math.random() * a.length)];
export const lootWeapon = kind => kind === 'gun' ? (Math.random() < LOOT_KNIFE ? W_KNIFE + Math.floor(Math.random() * KNIVES.length) : pick(GUNS)) : kind === 'ammo' ? Math.floor(Math.random() * WEAPONS.length) : undefined;

const APART = 18, ROOM_APART = 5;   // m between two things in the open, and on one storey of a building

export function mapLoot(world, area, arena, hubs, count = INV.itemCount) {
  const spots = [], squares = new Map(), sq = v => Math.floor(v / APART) + 5000;
  const add = s => { const k = sq(s.x) * 10000 + sq(s.z); let l = squares.get(k); if (!l) squares.set(k, l = []); l.push(s); spots.push(s); };
  const spaced = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (squares.get((sq(x) + i) * 10000 + sq(z) + j)?.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < APART ** 2)) return false; return true; };
  const inside = (x, z) => !arena || (x - arena.cx) ** 2 + (z - arena.cz) ** 2 < (arena.r - 2) ** 2;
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
      add({ x, z, kind: kind || SUPPLIES[spots.length % SUPPLIES.length] });
    }
    return goal - spots.length;
  }
  /* The open buildings (loot-rooms.mjs), each by its size: every slot is filled with the chance LOOT.fill of its kind of
     building, with a gun by LOOT.gun. In a home every storey has a slot of its own, elsewhere the storey is drawn. home: the bots do not go for it */
  function rooms(most) {
    const { list, find } = world.lootRooms(), goal = spots.length + most;
    let mine = list; if (arena) { mine = list.filter(h => inside(h.x, h.z)); for (let i = mine.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [mine[i], mine[k]] = [mine[k], mine[i]]; } }
    let i = Math.floor(Math.random() * INDOORS.length);
    for (const h of mine) {
      const here = [], L = LOOT[h.kind];
      for (let n = 0; n < h.slots && spots.length < goal; n++) {
        if (Math.random() >= L.fill) continue;
        const s = find(h, h.kind === 'house' ? n : Math.floor(Math.random() * h.floors));
        if (!s || !inside(s.x, s.z) || here.some(q => Math.abs(q.y - s.y) < 1.5 && Math.hypot(q.x - s.x, q.z - s.z) < ROOM_APART)) continue;
        here.push(s); spots.push({ ...s, home: h.kind !== 'hall' && h.kind !== 'shop' || undefined, kind: Math.random() < L.gun ? 'gun' : INDOORS[i++ % INDOORS.length] });
      }
    }
  }
  if (!count) return new Map();
  if (arena) {
    for (const [x, z] of arena.bases.flat()) if (spots.length < count) scatter(x, z, 1, 6, 18);
  } else if (hubs) {
    for (const [, , x, z] of PLACES) {
      const left = scatter(x, z, 1, 9, 24, pick(['med', 'ammo']));
      scatter(x, z, 3 + left, 25, 78);
    }
    for (const h of hubs) if (Math.hypot(h.cx - area.cx, h.cz - area.cz) >= area.r) scatter(h.cx, h.cz, h.loot ?? 12, 0, h.r - 25);
  }
  if ((arena || hubs) && world.lootRooms) rooms(arena ? Math.min(Math.floor(count / 2), count - spots.length) : Infinity);
  if (arena) scatter(area.cx, area.cz, count - spots.length, area.r * 0.2, area.r * 0.85);
  else scatter(area.cx, area.cz, count, 0, area.r - 25);
  const items = new Map();
  for (const s of spots) {
    const id = items.size + 1;
    items.set(id, { ...s, id, w: lootWeapon(s.kind), active: true, respawnAt: 0 });
  }
  return items;
}
