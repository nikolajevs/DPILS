// src/core/turns.mjs: the large works that come now and then share the frames out.
import assert from 'node:assert/strict';
import { TURNS, begin, taken, turn } from '../src/core/turns.mjs';

{ // three of them at once: one a frame, and nobody is forgotten
  const at = {}; for (let f = 0; f < 6 && Object.keys(at).length < 3; f++) { begin(false); for (const w of ['sun', 'grass', 'map']) if (!(w in at) && turn(w, 5)) at[w] = f; }
  assert.deepEqual(at, { sun: 0, grass: 1, map: 2 });
}
{ // the picture of the street has every second frame: the others go between, whatever they are
  let sun = 0, worst = 0, last = -1; for (let f = 0; f < 60; f++) { const street = f % 2 === 0; begin(street); assert.equal(taken(), street); if (turn('sun', 2)) { assert.ok(!street, 'with the street in one frame'); worst = Math.max(worst, f - last); last = f; sun++; } }
  assert.equal(sun, 30); assert.equal(worst, 2);
}
{ // patience: the street in every frame (a jump after a jump) does not keep the sun away for ever
  let n = 0; while (true) { begin(true); n++; if (turn('sun', 2)) break; assert.ok(n < 10); } assert.equal(n, 3);
  begin(true); assert.equal(turn('sun', 2), false, 'and the count begins anew');
}
{ // a work that goes on in the same frame is not stopped by itself
  begin(false); assert.ok(turn('build')); assert.ok(turn('build')); assert.ok(taken()); assert.equal(turn('lod', 9), false);
}
{ // behind the dark screen, and with the switch off, everybody goes at once
  begin(true, true); assert.ok(turn('a') && turn('b') && turn('c')); assert.equal(taken(), false); TURNS.off = true; begin(true); assert.ok(turn('a') && turn('b')); assert.equal(taken(), false); TURNS.off = false;
}
console.log('turns: one large work a frame, nobody waits for ever');
