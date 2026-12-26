/* The places of the pictures in the shader programs (src/render/texture-places.mjs). Run by npm test. */
import assert from 'node:assert/strict';
import { HOME, places } from '../src/render/texture-places.mjs';

const MOST = 16, names = Object.keys(HOME);
assert.equal(new Set(Object.values(HOME)).size, names.length, 'two pictures share a home');
assert.ok(Object.values(HOME).every(h => h >= 0 && h < MOST), 'a home a video card may not have');
assert.ok(Math.min(...Object.values(HOME)) >= 3, 'the first places stay free for what belongs to one mesh: a batch reads three');

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, some = n => Math.floor(rnd() * n);
for (let k = 0; k < 5000; k++) {
  const list = names.filter(() => rnd() < 0.5).map(id => ({ id }));
  for (let i = some(7); i > 0; i--) list.push(rnd() < 0.2 ? { id: 'shadow' + i, size: 1 + some(4) } : { id: 'own' + i });
  list.sort(() => rnd() - 0.5);
  const need = list.reduce((n, u) => n + (u.size || 1), 0), out = places(list, MOST);
  if (!out) { assert.ok(need > MOST || list.some(u => u.size), `${need} places of ${MOST} did not fit`); continue; }   // an array wants its places side by side: such a program stays as three has it
  assert.equal(out.length, list.length); const taken = new Set();
  for (const [u, at] of out) for (let i = 0; i < (u.size || 1); i++) { assert.ok(at + i < MOST && !taken.has(at + i), `the place ${at + i} is given twice`); taken.add(at + i); }
  for (const [u, at] of out) if (HOME[u.id] !== undefined) assert.equal(at, HOME[u.id], `${u.id} is not at home`);
}
assert.equal(places([{ id: 'tLamp' }], 8)[0][1], 0, 'a card with few places: the first free one');
assert.equal(places(Array.from({ length: 9 }, (_, i) => ({ id: 'p' + i })), 8), null);
console.log('places: every program gets its own, what is shared stays at home');
