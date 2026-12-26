/* The runs a batch of the city is culled by (src/render/runs.mjs). Run by npm test. */
import assert from 'node:assert/strict';
import { GAP, WIDE, runStarts } from '../src/render/runs.mjs';

const MOST = 3 * 256;
// n triangles, the k-th about the place at(k)
const mesh = (n, at) => { const A = [], ix = []; for (let k = 0; k < n; k++) { const [x, z] = at(k); A.push(x, 0, z, x + 1, 0, z, x, 0, z + 1); ix.push(3 * k, 3 * k + 1, 3 * k + 2); } return [Float32Array.from(A), Uint32Array.from(ix)]; };
const width = ([A], a, b) => { let x0 = Infinity, x1 = -Infinity; for (let v = a; v < b; v++) { x0 = Math.min(x0, A[3 * v]); x1 = Math.max(x1, A[3 * v]); } return x1 - x0; };
const whole = (r, n) => { assert.equal(r[0], 0); assert.equal(r[r.length - 1], 3 * n); for (let i = 1; i < r.length; i++) { assert.ok(r[i] > r[i - 1] && r[i] - r[i - 1] <= MOST && r[i] % 3 === 0); } };

let m = mesh(1000, k => [k % 30, k / 100]), r = runStarts(...m, MOST); whole(r, 1000); assert.deepEqual([...r], [0, 768, 1536, 2304, 3000], 'what lies together: runs of the full length');
m = mesh(40, k => [Math.floor(k / 4) * 700, 0]); r = runStarts(...m, MOST); whole(r, 40); assert.equal(r.length - 1, 10, 'ten things over seven kilometres: ten runs');
m = mesh(400, k => [k, 0]); r = runStarts(...m, MOST); whole(r, 400); for (let i = 1; i < r.length; i++) assert.ok(width(m, r[i - 1], r[i]) <= WIDE, 'a long row is cut by its width');
m = mesh(60000, k => [(k * 7919) % 5000, 0]); r = runStarts(...m, MOST); whole(r, 60000); assert.ok(r.length <= 514, 'no more than FEW runs, however they lie'); 
m = mesh(200000, k => [(k * 7919) % 5000, 0]); r = runStarts(...m, MOST); whole(r, 200000); assert.equal(r.length - 1, Math.ceil(200000 / 256), 'a big one as it was');
m = mesh(2, k => [k * (GAP - 2), 0]); assert.deepEqual([...runStarts(...m, MOST)], [0, 6]); m = mesh(1, () => [0, 0]); assert.deepEqual([...runStarts(...m, MOST)], [0, 3]);
console.log('runs: ok');
