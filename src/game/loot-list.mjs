/* The things that lie on the map as the server sends them (hello, round): thousands of them, so a flat list of whole
   numbers, six a thing — id, kind, gun (−1: none), x and z in decimetres, the height over the floor in
   centimetres (−1: in the open; in a building 0 or more). The page and the server (server/game.mjs) read the same list. */
const LOOT_KINDS = ['gun', 'ammo', 'nade', 'smoke', 'napalm', 'med', 'sight', 'mro', 'optic'], N = 6;
function packLoot(items) {
  const out = [];
  for (const it of items) out.push(it.id, LOOT_KINDS.indexOf(it.kind), it.w ?? -1, Math.round(it.x * 10), Math.round(it.z * 10), it.rise == null ? -1 : Math.max(0, Math.round(it.rise * 100)));
  return out;
}
function unpackLoot(list) {
  const out = [];
  for (let i = 0; i + N <= (list?.length || 0); i += N) out.push({ id: list[i], kind: LOOT_KINDS[list[i + 1]], w: list[i + 2] < 0 ? undefined : list[i + 2], x: list[i + 3] / 10, z: list[i + 4] / 10, rise: list[i + 5] < 0 ? undefined : list[i + 5] / 100 });
  return out;
}
export { LOOT_KINDS, packLoot, unpackLoot };
