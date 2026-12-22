/* The check of src/render/horizon.mjs: what it calls hidden must be hidden. Made-up towns of houses — boxes, L-shapes,
   blocks round a yard, some seen through from near — and a lot of boxes among them; for eyes all over a town, every line
   from an eye within the margins to a point of a hidden box has to pass through a house as it stands. A line that does
   not would be a hole in the picture of the city. In the dense town many houses stand in the way of a line; in the thin
   one mostly a single one does, and the lines past its corners and eaves try the margins themselves. Run by npm test
   (about a second). */
import { BINS, Horizon, SLICES, seenBox } from '../src/render/horizon.mjs';

let seed = 20261222; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
let passed = 0, failed = 0;
const ok = (name, cond, more = '') => { if (cond) passed++; else { failed++; console.log(`  FAIL ${name} ${more}`); } };
const MARGINS = [[2, 1.5], [4, 1.5]], BEYOND = +process.env.BEYOND || 1;   // BEYOND=1.5: eyes past the margins, to see that the test sees a hole

function town(name, SPAN, HOUSES, BOXES, big, EYES, least) {
  const pts = [], at = [0], ring = [0], top = [], open = [];
  for (let h = 0; h < HOUSES; h++) {
    const cx = (rnd() - 0.5) * 2 * SPAN, cz = (rnd() - 0.5) * 2 * SPAN, th = rnd() * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), kind = rnd();
    const a = kind > 0.85 ? 14 + rnd() * 14 : 5 + rnd() * 18, b = kind > 0.85 ? 13 + rnd() * 10 : 4.6 + rnd() * 6;
    const out = kind < 0.5 || kind > 0.85 ? [[-a, -b], [a, -b], [a, b], [-a, b]] : [[-a, -b], [a, -b], [a, 0], [a * 0.1, 0], [a * 0.1, b], [-a, b]];
    const rings = kind > 0.85 ? [out, [[-a + 7, -b + 6.5], [-a + 7, b - 6.5], [a - 7, b - 6.5], [a - 7, -b + 6.5]]] : [out];   // a yard inside: its walls 6.5–7 m thick
    for (const r of rings) { for (const [x, z] of rnd() < 0.5 ? r : r.slice().reverse()) pts.push(cx + c * x - s * z, cz + s * x + c * z); at.push(pts.length / 2); }
    ring.push(at.length - 1); top.push(3 + rnd() * 24); open.push(rnd() < 0.5 ? 120 : 0);
  }
  const H = { n: HOUSES, pts: Float32Array.from(pts), at: Int32Array.from(at), ring: Int32Array.from(ring), top: Float32Array.from(top), open: Float32Array.from(open) };
  const boxes = new Float32Array(6 * BOXES);
  for (let i = 0; i < BOXES; i++) { const x = (rnd() - 0.5) * 2.2 * SPAN, z = (rnd() - 0.5) * 2.2 * SPAN, w = rnd() ** 2 * big, d = rnd() ** 2 * big, y = rnd() < 0.5 ? rnd() * 0.3 : rnd() * 26; boxes.set([x, -1, z, x + w, y, z + d], 6 * i); }

  /* the truth: whether the line from E to P passes through a house below its eaves */
  const inHouse = (h, x, z) => {
    let r = false;
    for (let k = ring[h]; k < ring[h + 1]; k++) { let c = false; for (let a = at[k], b = at[k + 1], i = a, j = b - 1; i < b; j = i++) { const az = pts[2 * j + 1], bz = pts[2 * i + 1]; if ((az > z) !== (bz > z) && x < (pts[2 * i] - pts[2 * j]) * (z - az) / (bz - az) + pts[2 * j]) c = !c; } if (k === ring[h]) r = c; else if (c) r = false; }
    return r;
  };
  const bb = Array.from({ length: HOUSES }, (_, h) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = at[ring[h]]; i < at[ring[h] + 1]; i++) { x0 = Math.min(x0, pts[2 * i]); x1 = Math.max(x1, pts[2 * i]); z0 = Math.min(z0, pts[2 * i + 1]); z1 = Math.max(z1, pts[2 * i + 1]); } return [x0, z0, x1, z1]; });
  function blocked(E, P) {
    const dx = P[0] - E[0], dy = P[1] - E[1], dz = P[2] - E[2];
    for (let h = 0; h < HOUSES; h++) {
      const b = bb[h]; let t0 = 0, t1 = 1;   // the piece of the line over the box of the house
      for (const [o, d, lo, hi] of [[E[0], dx, b[0], b[2]], [E[2], dz, b[1], b[3]]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; continue; } const p = (lo - o) / d, q = (hi - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
      if (t1 <= t0) continue;
      if (open[h] && Math.hypot(Math.max(b[0] - E[0], 0, E[0] - b[2]), Math.max(b[1] - E[2], 0, E[2] - b[3])) <= open[h]) continue;   // seen through
      // where the line crosses the walls: between two crossings it is inside or outside all along
      const ts = [t0, t1];
      for (let k = ring[h]; k < ring[h + 1]; k++) for (let a = at[k], e = at[k + 1], i = a, j = e - 1; i < e; j = i++) {
        const ax = pts[2 * j], az = pts[2 * j + 1], ex = pts[2 * i] - ax, ez = pts[2 * i + 1] - az, det = dx * ez - dz * ex; if (Math.abs(det) < 1e-12) continue;
        const t = ((ax - E[0]) * ez - (az - E[2]) * ex) / det; if (t > t0 && t < t1) ts.push(t);
      }
      ts.sort((p, q) => p - q);
      for (let k = 0; k + 1 < ts.length; k++) { const m = (ts[k] + ts[k + 1]) / 2; if (inHouse(h, E[0] + dx * m, E[2] + dz * m) && Math.min(E[1] + dy * ts[k], E[1] + dy * ts[k + 1]) < top[h]) return true; }
    }
    return false;
  }

  /* the eyes */
  const hz = new Horizon(H, boxes, MARGINS), hidden = new Uint8Array(BOXES), slices = new Float32Array(SLICES.length * BINS);
  let foot = [0, 0], nf = [0, 0], lines = 0, holes = 0, sliceHoles = 0, sliceHid = 0;
  const f = () => { const r = rnd(); return r < 0.35 ? 0 : r > 0.65 ? 1 : rnd(); };   // a corner, or any point
  for (let e = 0; e < EYES; e++) {
    const E = [(rnd() - 0.5) * 1.6 * SPAN, e % 6 === 5 ? 20 + rnd() * 60 : 0.4 + rnd() * 2, (rnd() - 0.5) * 1.6 * SPAN], m = e & 1, [eps, epsY] = MARGINS[m];
    if (E[1] < 30 && Array.from({ length: HOUSES }, (_, h) => inHouse(h, E[0], E[2])).some(v => v)) continue;
    const near = hz.look(...E, m, hidden, slices), list = []; for (let i = 0; i < BOXES; i++) if (hidden[i]) list.push(i);
    if (E[1] < 5) { foot[m] += list.length / BOXES; nf[m]++; }
    const eye = () => { const a = rnd() * Math.PI * 2, r = BEYOND * eps * (rnd() < 0.7 ? 1 : Math.sqrt(rnd())); return [E[0] + r * Math.cos(a), E[1] + BEYOND * epsY * (rnd() < 0.5 ? 1 : rnd() * 2 - 1), E[2] + r * Math.sin(a)]; };
    const out = F => near.some(h => hz.inside(h, F[0], F[2], 0.2));   // the answer does not hold there, and says so
    for (let k = 0; k < 120 && list.length; k++) {
      const b = 6 * list[Math.floor(rnd() * list.length)], P = [boxes[b] + (boxes[b + 3] - boxes[b]) * f(), rnd() < 0.8 ? boxes[b + 4] : -1 + (boxes[b + 4] + 1) * rnd(), boxes[b + 2] + (boxes[b + 5] - boxes[b + 2]) * f()], F = eye();
      if (out(F)) continue;
      lines++; if (!blocked(F, P)) { holes++; if (holes < 3 && BEYOND === 1) console.log('  a hole: eye', F, 'point', P); }
    }
    // the kept horizons: the same for boxes that were not in the list
    for (let k = 0; k < 120; k++) {
      const x = (rnd() - 0.5) * 2 * SPAN, z = (rnd() - 0.5) * 2 * SPAN, w = rnd() * 8, y = rnd() * 8; if (seenBox(slices, ...E, x, z, x + w, z + w, y)) continue;
      const F = eye(); if (out(F)) continue;
      sliceHid++; if (!blocked(F, [x + w * f(), y, z + w * f()])) sliceHoles++;
    }
  }
  const share = foot.map((s, m) => s / Math.max(1, nf[m]));
  ok(`${name}: what is called hidden is hidden`, holes === 0, `${holes} of ${lines} lines reach their point`);
  ok(`${name}: by the kept horizons as well`, sliceHoles === 0, `${sliceHoles} of ${sliceHid}`);
  ok(`${name}: enough was tried`, lines > EYES * 40 && sliceHid > 100, `${lines} lines, ${sliceHid} boxes`);
  ok(`${name}: the houses do hide`, share[0] > least && share[0] > share[1], `${share.map(s => s.toFixed(3))} of the boxes`);
  console.log(`  ${name}: ${lines + sliceHid} lines of sight, ${(100 * share[0]).toFixed(0)} % of the boxes hidden from an eye on foot`);
}
town('a dense town', 900, 1500, 5000, 60, 60, 0.5);
for (let k = 0; k < 6; k++) town('a thin town', 400, 45, 6000, 8, 60, 0.05);

/* ---- the corners of the rule ---- */
const one = (outline, t, o, bx, margins = [[1, 0.5]]) => { const p = Float32Array.from(outline.flat()); return new Horizon({ n: 1, pts: p, at: Int32Array.from([0, outline.length]), ring: Int32Array.from([0, 1]), top: Float32Array.from([t]), open: Float32Array.from([o]) }, Float32Array.from(bx.flat()), margins); };
const WALL = [[50, -40], [60, -40], [60, 40], [50, 40]], FOUR = [[100, 0, -5, 104, 5, 5], [100, 0, -5, 104, 25, 5], [30, 0, -5, 34, 2, 5], [100, 0, 60, 104, 5, 90]], hid = new Uint8Array(4);
one(WALL, 10, 0, FOUR).look(0, 1.7, 0, 0, hid, null);
ok('behind the wall: hidden; over it, before it and beside it: seen', hid.join() === '1,0,0,0', hid.join());
one(WALL, 10, 120, FOUR).look(0, 1.7, 0, 0, hid, null);
ok('a house open near the eye hides nothing', hid.join() === '0,0,0,0', hid.join());
one(WALL, 10, 120, FOUR).look(-80, 1.7, 0, 0, hid, null);
ok('the same house shut from afar does', hid.join() === '1,0,0,0', hid.join());
ok('an eye beside a house is told of it', one(WALL, 10, 0, FOUR.slice(0, 1)).look(49.2, 1.7, 0, 0, hid, null).join() === '0' && hid[0] === 1);
ok('an eye in a house sees all', one(WALL, 10, 0, FOUR.slice(0, 1)).look(55, 1.7, 0, 0, hid, null).length === 0 && hid[0] === 0);

console.log(`horizon-test: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
