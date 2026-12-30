// The loot in the open buildings (server/loot-rooms.mjs): from the doors of a building, and from the heads of its stairs
// on the upper storeys, one walks to the places the loot is put at. The stairs themselves: tools/house-test.mjs.
// EVERY=1 node tools/loot-test.mjs goes through the whole city (about two minutes); every 7th building otherwise.
import assert from 'node:assert/strict';
import { loadWorld } from './city-world.mjs';
import { walker } from './loot-walk.mjs';

const EVERY = Math.max(1, +process.env.EVERY || 7), rooms = loadWorld().lootRooms(), { list, find } = rooms;
let seed = 7; const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32;
const tally = {}, lost = []; let places = 0;
for (const [n, h] of list.entries()) {
  if (n % EVERY && !h.listed) continue;
  for (let k = 0; k < h.floors; k++) {
    const T = tally[h.kind + (k ? ' upstairs' : '')] ||= { storeys: 0, places: 0 }; T.storeys++;
    const spots = [find(h, k, rand), find(h, k, rand)].filter(Boolean); if (!spots.length) continue;
    const way = walker(rooms, h, k);
    for (const s of spots) { T.places++; places++; if (!way(s)) lost.push(`${h.id}: ${h.kind}, storey ${k} (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`); }
  }
}
const kinds = {}; for (const h of list) kinds[h.kind] = (kinds[h.kind] || 0) + 1;
console.log('open buildings', kinds, tally);
if (lost.length) console.log('no way to (run tools/loot-places.mjs):\n' + lost.join('\n'));
assert.ok(kinds.house > 4500 && kinds.block > 1000 && kinds.hall > 450 && kinds.shop > 20 && kinds.landmark > 30, 'the open buildings are lost');
assert.ok(lost.length <= places / 300, `${lost.length} of ${places} places one cannot walk to`);
for (const k of ['house', 'house upstairs', 'block', 'block upstairs', 'hall', 'shop', 'landmark', 'landmark upstairs']) assert.ok(tally[k].places > tally[k].storeys, `few places: ${k}`);
