// src/world/walkgrid.js: the short lists of a place asked often answer like all the slabs asked one by one.
import assert from 'node:assert/strict';
import { pip } from '../src/core/util.js';
import { eachSlab, walkH, walkSlab } from '../src/world/walkgrid.js';

let seed = 11; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), all = [];
function lay(n) {
  for (let k = 0; k < n; k++) {   // blots of many points, bent ones too, across the cells and on both sides of zero
    const cx = 90 * (rnd() - 0.5), cz = 90 * (rnd() - 0.5), R = 1 + 22 * rnd() ** 2, m = 3 + Math.floor(rnd() * 90), wild = rnd(), r = new Float32Array(2 * m);
    for (let i = 0; i < m; i++) { const a = i / m * 2 * Math.PI, d = R * (1 - wild * rnd()); r[2 * i] = rnd() < 0.05 ? Math.round((cx + d * Math.cos(a)) / 6) * 6 : cx + d * Math.cos(a); r[2 * i + 1] = rnd() < 0.05 ? Math.round((cz + d * Math.sin(a)) / 6) * 6 : cz + d * Math.sin(a); }
    const h = rnd() < 0.2 ? (x, z) => 0.1 + 0.001 * (x + z) : Math.round(rnd() * 8) / 20, up = rnd() < 0.3 ? 3 : 0, lift = rnd() < 0.5 ? () => up : null; all.push({ r, h, lift }); walkSlab(r, h, lift);
  }
}
const plain = (x, z, l) => all.reduce((h, s) => (pip(x, z, s.r) && (l === null || !s.lift || Math.abs(s.lift(x, 0, z) - l) < 0.5) ? Math.max(h, typeof s.h === 'function' ? s.h(x, z) : s.h) : h), 0);
let on = 0, n = 0;
const ask = (x, z) => { for (const l of [null, 0, 3]) { const h = walkH(x, z, l); assert.equal(h, plain(x, z, l), `at ${x}, ${z} on the level ${l}`); n++; if (h) on++; } };
for (let round = 0; round < 3; round++) {   // more slabs come where it was asked already, as while the city is built
  lay(12);
  for (let k = 0; k < 6000; k++) ask(110 * (rnd() - 0.5), 110 * (rnd() - 0.5));
  for (const { r } of all) for (let k = 0; k < 40; k++) { const i = Math.floor(rnd() * r.length / 2), x = r[2 * i], z = r[2 * i + 1]; ask(x, z); ask(Math.round(x / 6) * 6, z); ask(x, Math.round(z / 6) * 6 - 1e-9); ask(x + 0.02 * (rnd() - 0.5), z + 0.02 * (rnd() - 0.5)); }
}
for (let k = 0; k < 9; k++) { const r = Float32Array.from([-420, -420, 420, -400 + 9 * k, 400 - 7 * k, 420, -410, 380 + k]), h = 0.1 + k / 40; all.push({ r, h, lift: null }); walkSlab(r, h); }   // more places than have lists at a time
for (let x = -399; x < 400; x += 6.5) for (let z = -399; z < 400; z += 6.5) { const h = plain(x, z, null); for (let k = 0; k < 9; k++) { assert.equal(walkH(x, z), h, `at ${x}, ${z}`); n++; } on++; }
let box = 0; eachSlab(-10, -10, 10, 10, () => box++); assert.ok(box > 0);
console.log(`${n} questions, ${on} of them on a slab: the same height as from all the slabs`);
