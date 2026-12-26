/* The big meshes of the city cut into tiles (src/render/tiles.mjs): the page and a helper cut the same, nothing is lost and
   the surface over the ground stays where it was. Run by npm test. */
import assert from 'node:assert/strict';
import { groundLift } from '../src/world/ground-lift.mjs';
import { groundShape } from '../src/world/terrain-tris.mjs';
import { boxesOf, runStarts, RUN } from '../src/render/runs.mjs';
import { cutTiles, tileWork } from '../src/render/tiles.mjs';

// a hilly ground of 41 × 41 nodes 50 m apart, in decimetres
const NX = 41, ground = { x0: -1000, z0: -1000, s: 50, nx: NX, nz: NX, ref: 0, det: null, q: Int16Array.from({ length: NX * NX }, (_, k) => Math.round(80 * Math.sin(k % NX / 3) + 60 * Math.cos((k / NX | 0) / 4))) };
const { groundH, fineH } = groundShape(ground, []), SIZE = 500;
// a sheet 1 m over the ground, squares of 90 m from −900 to 900: some lie in one tile, some in two or four
const N = 21, STEP = 90, sheet = () => {
  const P = new Float32Array(3 * N * N), C = new Uint8Array(3 * N * N), I = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = j * N + i; P.set([-900 + i * STEP, 1, -900 + j * STEP], 3 * v); C.set([i * 12, j * 12, 7], 3 * v); if (i < N - 1 && j < N - 1) I.push(v, v + N, v + 1, v + 1, v + N, v + N + 1); }
  return { R: [P, C], S: [3, 3], PQ: 0, index: Uint32Array.from(I), size: SIZE };
};
const run = g => { let q = g.next(); while (!q.done) q = g.next(); return q.value; };
const area = (P, ix) => { let a = 0; for (let t = 0; t < ix.length; t += 3) { const [p, q, r] = [ix[t], ix[t + 1], ix[t + 2]].map(v => 3 * v); a += Math.abs((P[q] - P[p]) * (P[r + 2] - P[p + 2]) - (P[r] - P[p]) * (P[q + 2] - P[p + 2])) / 2; } return a; };

const mine = run(cutTiles(sheet(), groundH));
assert.equal(mine.length, 16, 'the tiles the sheet lies over');
let sum = 0;
for (const { A: [P, C], index } of mine) {
  sum += area(P, index); assert.equal(C.length, P.length); assert.ok(index instanceof Uint16Array);
  const x = Math.floor((Math.min(...P.filter((_, i) => i % 3 === 0)) + 1e-3) / SIZE) * SIZE, z = Math.floor((Math.min(...P.filter((_, i) => i % 3 === 2)) + 1e-3) / SIZE) * SIZE;
  for (let v = 0; v < P.length; v += 3) {
    assert.ok(P[v] >= x - 1e-3 && P[v] <= x + SIZE + 1e-3 && P[v + 2] >= z - 1e-3 && P[v + 2] <= z + SIZE + 1e-3, 'every piece inside its tile');
    // the old surface: between the lifted corners of its square along the diagonal it was cut by
    const fx = Math.min(N - 2, Math.floor((P[v] + 900) / STEP)), fz = Math.min(N - 2, Math.floor((P[v + 2] + 900) / STEP)), a = (P[v] + 900) / STEP - fx, b = (P[v + 2] + 900) / STEP - fz;
    const h = (i, j) => 1 + groundH(-900 + (fx + i) * STEP, -900 + (fz + j) * STEP), was = a + b <= 1 ? h(0, 0) * (1 - a - b) + h(1, 0) * a + h(0, 1) * b : h(1, 1) * (a + b - 1) + h(0, 1) * (1 - a) + h(1, 0) * (1 - b);
    assert.ok(Math.abs(P[v + 1] + groundH(P[v], P[v + 2]) - was) < 1e-3, 'lifted, it is the surface it was');
  }
}
assert.ok(Math.abs(sum - (STEP * (N - 1)) ** 2) < 1, 'nothing lost, nothing twice');

// a helper: the same tiles with the heights in them, their runs and boxes, as src/render/batch.js works them out
const lift = groundLift(ground, groundH, fineH), work = tileWork(ground, []);
for (const slope of ['fine', 'grid', null]) {
  const { tiles } = work({ ...sheet(), lifts: true, bake: { lift: true, slope }, run: RUN });
  assert.equal(tiles.length, mine.length);
  tiles.forEach((t, k) => {
    const P = mine[k].A[0].slice(), n = P.length / 3, L = new Float32Array(n), A = slope ? new Int16Array(2 * n) : null; lift(P, L, A, slope === 'fine', 0, n);
    assert.deepEqual(t.A[0], P); assert.deepEqual(t.A[1], mine[k].A[1]); assert.deepEqual(t.index, mine[k].index); assert.deepEqual(t.L, L); assert.deepEqual(t.N, A);
    assert.deepEqual(t.runs, runStarts(P, t.index, RUN)); assert.deepEqual(t.box, boxesOf(P, t.index, t.runs));
  });
}
const plain = work({ ...sheet(), lifts: false, bake: null, run: 0 }).tiles; assert.deepEqual([...plain[0].runs], [0, plain[0].index.length]); assert.equal(plain[0].L, null);
const given = sheet(); assert.throws(() => work({ ...given, S: null, lifts: true, bake: null, run: RUN })); assert.equal(given.R[0].length, 3 * N * N, 'what it could not do it has still, to give back');
console.log('tiles: ok');
