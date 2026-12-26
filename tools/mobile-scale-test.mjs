// The resolution slider, LOD and mirrors must all see the same scene with either presentation mode.
import assert from 'node:assert/strict';
import { frameSize } from '../src/render/frame-size.mjs';

const sizes = (w, h, dpr, pr) => {
  const { w: x, h: y, ratio } = frameSize(w, h, dpr, pr, true);
  return [x, y, Math.floor(w * ratio), Math.floor(h * ratio)];
};
assert.deepEqual(sizes(844, 390, 3, 1), [844, 390, 1688, 780]);
assert.deepEqual(sizes(391, 845, 3, 0.75), [293, 633, 586, 1267]);
assert.deepEqual(sizes(844, 390, 1, 2), [844, 390, 844, 390]);
assert.deepEqual(sizes(844, 390, 1.25, 1), [844, 390, 1055, 487]);
assert.deepEqual(sizes(1280, 800, 3, 2), [2560, 1600, 2560, 1600]);

let count = 0;
for (const [w, h] of [[320, 568], [844, 390], [391, 845], [1194, 834], [1920, 1080]]) {
  for (const dpr of [1, 1.25, 1.5, 2, 2.625, 3, 4]) for (let i = 10; i <= 40; ++i) {
    const pr = i / 20, before = Math.min(dpr, pr);
    const off = frameSize(w, h, dpr, pr, false), on = frameSize(w, h, dpr, pr, true);
    assert.deepEqual(off, { w: Math.floor(w * before), h: Math.floor(h * before), ratio: before, upscale: false });
    assert.equal(on.w, off.w); assert.equal(on.h, off.h);
    assert.ok(on.ratio >= before && on.ratio <= Math.min(dpr, before * 2));
    if (on.upscale) {
      assert.ok(Math.floor(w * on.ratio) > on.w && Math.floor(h * on.ratio) > on.h);
      assert.ok(Math.floor(w * on.ratio) * Math.floor(h * on.ratio) <= 1500000);
    } else assert.equal(on.ratio, before);
    count++;
  }
}
console.log(`mobile-scale: ${count} combinations and 5 reference sizes OK`);
