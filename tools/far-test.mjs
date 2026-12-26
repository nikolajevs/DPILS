/* The check of src/game/far-work.mjs, the far models of the fighters and the cars: on made-up models (a box, a thin barrel, an arm of
   two bones, a sheet with holes) each far model has to stay within a cube of the model it is made of, keep its colour and
   its two sides, hang on the same bones and leave out the holes. Run by npm test (a moment). */
import { farWork } from '../src/game/far-work.mjs';

let passed = 0, failed = 0;
const ok = (name, cond, more = '') => { if (cond) passed++; else { failed++; console.log(`  FAIL ${name} ${more}`); } };
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], CELLS = [0.022, 0.045, 0.09];
const part = o => ({ m: IDENT, nm: I3, index: null, flip: false, j: null, w: null, bone: -1, uv: {}, maps: { c: null, r: null, a: null, e: null }, col: [0.5, 0.25, 0.1], glow: [0, 0, 0], rough: 0.7, metal: 0.2, spec: 1, ao: 1, rm: false, mm: false, cut: 0, opacity: 1, ...o });
// a tube of radius r about the x axis from x0 to x1, in rings of 12, the points spaced by about s
function tube(x0, x1, r, s, skin) {
  const p = [], n = [], j = [], w = [], index = [], R = Math.max(1, Math.round((x1 - x0) / s)), K = 12;
  for (let a = 0; a <= R; a++) for (let k = 0; k < K; k++) {
    const x = x0 + (x1 - x0) * a / R, t = k / K * 2 * Math.PI; p.push(x, r * Math.cos(t), r * Math.sin(t)); n.push(0, Math.cos(t), Math.sin(t));
    if (skin) { const q = Math.max(0, Math.min(1, (x - skin.at) / 0.1 + 0.5)); j.push(3, 7, 0, 0); w.push(1 - q, q, 0, 0); }
    if (a < R) { const b = a * K + k, c = a * K + (k + 1) % K; index.push(b, c, b + K, c, c + K, b + K); }
  }
  return { p: Float32Array.from(p), n: Float32Array.from(n), index: Uint16Array.from(index), j: skin ? Float32Array.from(j) : null, w: skin ? Float32Array.from(w) : null };
}
const box = a => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < a.length; i++) { lo[i % 3] = Math.min(lo[i % 3], a[i]); hi[i % 3] = Math.max(hi[i % 3], a[i]); } return [lo, hi]; };
const run = (parts, skinned = false, unit = 1) => farWork({ cells: CELLS, unit, skinned, parts });

function sound(name, out, src, skinned) {   // what holds for every far model
  out.forEach((g, l) => {
    const n = g.position.length / 3, [lo, hi] = box(src), [a, b] = box(g.position), cell = CELLS[l], t = `${name}, cubes of ${cell} m:`;
    ok(t + ' something is left', g.index.length >= 3 && g.index.length % 3 === 0);
    ok(t + ' every index has its vertex', g.index.every(i => i < n)); ok(t + ' every vertex is used', new Set(g.index).size === n);
    let flat = 0; for (let f = 0; f < g.index.length; f += 3) if (g.index[f] === g.index[f + 1] || g.index[f + 1] === g.index[f + 2] || g.index[f] === g.index[f + 2]) flat++; ok(t + ' no triangle of two corners', !flat);
    ok(t + ' within the model, and no smaller than by a cube', [0, 1, 2].every(k => a[k] >= lo[k] - 1e-6 && b[k] <= hi[k] + 1e-6 && a[k] - lo[k] < cell && hi[k] - b[k] < cell), JSON.stringify([lo, hi, a, b]));
    ok(t + ' normals of length one', Array.from({ length: n }, (_, i) => Math.hypot(...g.normal.subarray(4 * i, 4 * i + 3)) / 127).every(v => Math.abs(v - 1) < 0.02));
    if (skinned) ok(t + ' the shares of the bones add up', Array.from({ length: n }, (_, i) => g.skinWeight.subarray(4 * i, 4 * i + 4).reduce((x, y) => x + y, 0)).every(v => v === 65535)); else ok(t + ' no bones', !g.skinIndex);
  });
  ok(name + ': each coarser than the one before', out.every((g, l) => !l || g.index.length < out[l - 1].index.length), out.map(g => g.index.length / 3).join());
}

{ // a thin barrel: thinner than any cube, yet with two sides
  const s = tube(0, 0.6, 0.008, 0.005), out = run([part(s)]); sound('a barrel', out, s.p);
  ok('a barrel keeps its thickness', out.every(g => { const [a, b] = box(g.position); return b[1] - a[1] > 0.008 && b[2] - a[2] > 0.008; }));
  ok('its colour and surface', out.every(g => g.color.every((v, i) => Math.abs(v - [0.5, 0.25, 0.1][i % 3]) < 1e-6) && g.surf.every((v, i) => Math.abs(v / 255 - [0.7, 0.2, 1, 1][i % 4]) < 0.003) && !g.glow));
}
{ // a wheel with its paint in the vertices: dark from its middle on, light before it; the colour of the material on top
  const s = tube(0, 0.6, 0.2, 0.01), vc = Float32Array.from(s.p, (v, i) => s.p[i - i % 3] < 0.3 ? 1 : 0.1), out = run([part({ ...s, vc })]); sound('a painted wheel', out, s.p);
  ok('the paint of the vertices is kept', out.every((g, l) => g.color.every((v, i) => { const x = g.position[i - i % 3], c = [0.5, 0.25, 0.1][i % 3]; return Math.abs(x - 0.3) < CELLS[l] || Math.abs(v - c * (x < 0.3 ? 1 : 0.1)) < 1e-6; })));
}
{ // an arm of two bones, in a file of another scale
  const s = tube(0, 6, 0.4, 0.05, { at: 3 }), S = 0.1; for (let i = 0; i < s.w.length; i += 4) { const x = s.p[3 * i / 4], q = x > 3.2 ? 1 : x < 2.8 ? 0 : (x - 2.8) / 0.4; s.w[i] = 1 - q; s.w[i + 1] = q; }
  const out = farWork({ cells: CELLS, unit: S, skinned: true, parts: [part(s)] });
  sound('an arm', out.map(g => ({ ...g, position: g.position.map(v => v * S) })), s.p.map(v => v * S), true);
  ok('an arm: each end on its own bone, the elbow on both', out.every(g => { let fine = true, both = 0; for (let i = 0; i < g.position.length / 3; i++) { const x = g.position[3 * i], of = b => [0, 1, 2, 3].reduce((q, k) => q + (g.skinIndex[4 * i + k] === b ? g.skinWeight[4 * i + k] : 0), 0) / 65535; if (x < 1.8 && of(3) < 0.999 || x > 4.2 && of(7) < 0.999) fine = false; if (of(3) > 0.05 && of(7) > 0.05) both++; } return fine && both; }));
}
{ // a stiff piece on a bone, moved and mirrored by its matrix
  const s = tube(0, 0.3, 0.05, 0.01), m = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 0, 1], out = run([part({ ...s, m, nm: [-1, 0, 0, 0, 1, 0, 0, 0, 1], flip: true, bone: 5 })], true);
  const moved = Float32Array.from(s.p, (v, i) => i % 3 === 0 ? 1 - v : i % 3 === 1 ? v + 2 : v); sound('a stiff piece', out, moved, true);
  ok('a stiff piece hangs on its bone', out.every(g => g.skinIndex.every((v, i) => i % 4 || v === 5) && g.skinWeight.every((v, i) => v === (i % 4 ? 0 : 65535))));
  // the faces still look outwards: the normal of a triangle along those of its corners
  ok('a mirrored piece is not turned inside out', out.every(g => { let good = 0, bad = 0; for (let f = 0; f < g.index.length; f += 3) { const [a, b, c] = [0, 1, 2].map(k => g.position.subarray(3 * g.index[f + k], 3 * g.index[f + k] + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; let d = 0; for (let k = 0; k < 3; k++) d += n[k] * (g.normal[4 * g.index[f] + k] + g.normal[4 * g.index[f + 1] + k] + g.normal[4 * g.index[f + 2] + k]); if (d > 1e-9) good++; else if (d < -1e-9) bad++; } return good > 3 * bad; }));
}
{ // a sheet: its left half drawn green by its picture, its right half a hole
  const size = 4, d = new Uint8Array(4 * size * size); for (let i = 0; i < size * size; i++) d.set(i % size < 2 ? [0, 255, 0, 255] : [255, 0, 0, 0], 4 * i);
  const p = [], n = [], uv = [], index = [], K = 40; for (let y = 0; y <= K; y++) for (let x = 0; x <= K; x++) { p.push(x / K, y / K, 0); n.push(0, 0, 1); uv.push(x / K, y / K); if (x < K && y < K) { const a = y * (K + 1) + x; index.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); } }
  const out = run([part({ p: Float32Array.from(p), n: Float32Array.from(n), index: Uint16Array.from(index), uv: { uv: Float32Array.from(uv) }, maps: { c: { d, size, uv: 'uv', m: I3 }, r: null, a: null, e: null }, col: [1, 1, 1], cut: 0.5 })]);
  ok('a sheet: the hole is left out', out.every(g => box(g.position)[1][0] < 0.53), out.map(g => box(g.position)[1][0]).join());
  ok('a sheet: the colour of its picture', out.every(g => g.color.every((v, i) => i % 3 === 1 ? v > 0.99 : v < 0.01)));
}
console.log(`far-test: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
