// src/render/first-turn.mjs: what was built unseen goes to the video card a little a frame, what should be seen first.
import assert from 'node:assert/strict';
import { turns } from '../src/render/first-turn.mjs';

const near = { visible: true }, far = { visible: false }, make = (...list) => new Map(list.map(([n, tile, bytes]) => [n, { tile, bytes }])), names = r => [r.shown.map(s => s[0]).join(''), r.going.join('')], never = () => false;
{ // a place of a respawn: 50 MB in pieces of 250 KB do not go in one frame, and all of them go in the end, each once
  const wait = make(...Array.from({ length: 200 }, (_, i) => [i, far, 250e3])), sent = []; let frames = 0;
  while (wait.size) { const { shown, going } = turns(wait, 1.2e6, never); assert.equal(shown.length, 0); assert.ok(going.length >= 1 && going.length <= 5, `${going.length} in a frame`); sent.push(...going); assert.ok(++frames < 1000); }
  assert.equal(frames, 40); assert.deepEqual(sent, Array.from({ length: 200 }, (_, i) => i));
}
{ // he is there already: what should be seen goes before the rest
  const wait = make(['a', far, 1], ['b', near, 1], ['c', far, 1], ['d', near, 1]); assert.deepEqual(names(turns(wait, 3, never)), ['bd', 'a']); assert.deepEqual([...wait.keys()], ['c']);
}
{ // what the eye would see for a frame where nothing is to be seen yet waits; once its tile is shown it goes, in sight or not
  const wait = make(['a', far, 1], ['b', far, 1]), sight = o => o === 'a'; assert.deepEqual(names(turns(wait, 9, sight)), ['', 'b']); assert.deepEqual(names(turns(wait, 9, sight)), ['', '']);
  const w = wait.get('a'); w.tile = near; assert.deepEqual(names(turns(wait, 9, sight)), ['a', '']); assert.equal(wait.size, 0);
}
{ // one larger than the limit of a frame goes all the same, alone
  const wait = make(['big', near, 1e9], ['b', near, 1]); assert.deepEqual(names(turns(wait, 5, never)), ['big', '']); assert.deepEqual(names(turns(wait, 5, never)), ['b', '']); assert.deepEqual(names(turns(wait, 5, never)), ['', '']);
}
console.log('first draw: a little a frame, what should be seen first');
