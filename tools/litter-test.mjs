// src/world/litter-cells.mjs: from a fast car every leaf is drawn where it lies, and none is seen to come or to go.
import assert from 'node:assert/strict';
import { CELL, EACH, cellsRound } from '../src/world/litter-cells.mjs';

const SHAPES = [{ far: 1, cap: 4000 }, { far: 0.5, cap: 60 }], NEAR = 14, REACH = 29, HZ = 60;   // the second has room for a part of what lies there
const smooth = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
function things(i, j, k) {   // what lies in a cell: eight of the first shape, one of the second
  let s = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ k * 977) >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: k ? 1 : 8 }, () => [(i + rnd()) * CELL, 100 + rnd(), (j + rnd()) * CELL]);
}
/* way: [metres a second, a point of the way after so many metres]; cost: ms a cell. Each frame: what is in the buffers lies where
   it was put, and whatever the sight would show is in them. → how far one could see in each frame */
function drive(way, speed, seconds, cost, jump) {
  let ms = 0, laidOut = 0; const fill = (i, j) => { ms += cost; laidOut++; return SHAPES.map((_, k) => things(i, j, k).flatMap(([x, y, z], n) => [x, y, z, 0.07, 0, (n + 0.5) / 16, 0, 0])); };
  const G = cellsRound(fill, SHAPES, NEAR, () => ms), sets = SHAPES.map(({ cap }) => ({ a: new Float32Array(4 * cap), b: new Float32Array(4 * cap) })), seen = []; let longest = 0, packs = 0;
  for (let f = 0; f < seconds * HZ; f++) {
    const [x, z] = way(speed * f / HZ, f), t0 = ms; G.move(x, z, REACH, 1 / HZ); G.lay(1.2, 0.5 + 0.01 * speed); if (G.ready()) { G.pack(sets, 101.5); packs++; }
    longest = Math.max(longest, ms - t0); const sight = G.see(x, z, 1 / HZ, REACH); seen.push(sight[0]);
    sets.forEach((S, k) => {
      const there = new Set(); let close = 0;
      for (let n = 0; n < S.n; n++) {
        const X = S.a[4 * n] + G.origin.x, Y = S.a[4 * n + 1] + G.origin.y, Z = S.a[4 * n + 2] + G.origin.z, i = Math.floor(X / CELL + 1e-6), j = Math.floor(Z / CELL + 1e-6), q = Math.floor(S.b[4 * n + 1] * 16), at = things(i, j, k)[q];
        assert.ok(at && Math.hypot(X - at[0], Y - at[1], Z - at[2]) < 1e-3, `frame ${f}: a thing is drawn at ${X.toFixed(2)}, ${Z.toFixed(2)}, and does not lie there`); there.add(i * 1e6 + j * 10 + q);
        if (n >= S.close && Math.hypot(X - x, Z - z) < NEAR) close++;
      }
      assert.equal(close, 0, `frame ${f}: a near thing is not counted among the near ones`);
      if (f % 3) return; const r = sight[k], c = Math.ceil(r / CELL) + 1, i0 = Math.floor(x / CELL), j0 = Math.floor(z / CELL);
      for (let i = i0 - c; i <= i0 + c; i++) for (let j = j0 - c; j <= j0 + c; j++) things(i, j, k).forEach(([X, , Z], q) => {
        const d = Math.hypot(X - x, Z - z), size = r > 0 ? 1 - smooth(0.65 * r, r, d) : 0; if (size > 0) assert.ok(there.has(i * 1e6 + j * 10 + q), `frame ${f}: a thing ${d.toFixed(1)} m away is missing, the sight goes to ${r.toFixed(1)} m`);
      });
    });
    if (jump && f === jump.at) { const w = way; way = (s, n) => { const [a, b] = w(s, n); return [a + jump.by, b]; }; }
  }
  return { seen, longest, packs, laidOut };
}
const straight = s => [1000.3 + s * 0.5179, -700.2 + s * 0.8554], bend = s => [-1400 + 60 * Math.sin(s / 60), 900 + 60 * Math.cos(s / 60)], FULL = REACH - CELL / 2;

for (const [name, way] of [['straight on', straight], ['round a bend', bend]]) for (const kmh of [5, 60, 120, 200]) {
  const { seen, longest, packs, laidOut } = drive(way, kmh / 3.6, 3, 0.2), least = Math.min(...seen.slice(HZ));
  assert.ok(least >= FULL - 0.01, `${name}, ${kmh} km/h: the ground ahead was not laid out in time, seen to ${least.toFixed(1)} m`);
  assert.ok(longest <= 1.6, `${longest.toFixed(1)} ms in a frame`); console.log(`${name}, ${kmh} km/h: every thing in its place, seen to ${least.toFixed(1)} m, ${laidOut} cells, ${packs} times packed`);
}
{ // a machine far too slow for it: less is seen, but nothing wrong
  const { seen } = drive(straight, 200 / 3.6, 3, 2.5), late = seen.slice(HZ), least = Math.min(...late); assert.ok(least < FULL - 3, 'the slow machine is not slow'); console.log(`a slow machine at 200 km/h: seen to ${least.toFixed(1)} m at the least, nothing missing before it`);
  const most = Math.max(...late.slice(1).map((r, n) => r - late[n])); assert.ok(most <= 50 / HZ + 1e-6, `the sight opened by ${most.toFixed(2)} m in a frame`);
}
{ // set down 500 m away
  const { seen } = drive(straight, 8, 2.5, 0.2, { at: 60, by: 500 }), again = seen.findIndex((r, n) => n > 61 && r >= FULL - 0.01) - 61; assert.ok(seen[62] < FULL && again > 0 && again < HZ, `the ground of another place was laid out in ${again} frames`); console.log(`set down elsewhere: all seen again after ${again} frames`);
}
