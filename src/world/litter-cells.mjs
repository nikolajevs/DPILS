/* ---------- the cells of the ground round the eye ----------
   Which of them are laid out, in what order, where what lies on them goes in the buffers of the card, and how far it may be
   seen (src/world/litter.js; no three here: tools/litter-test.mjs drives through it at 200 km/h).
   A disc of cells round the eye is in the buffers, measured from the middle of the eye's cell as it was when they were
   written (origin). They are written again at each step of the eye into another cell, and origin belongs to them alone:
   it used to move with the eye, the buffers some frames later, and in a fast car the leaves of a kerb jumped 4 m onto the
   road and back, several times a second.
   A cell takes a tenth of a millisecond or two to lay out. So that nobody sees it done:
   - a moving eye has the ground ahead of it laid out too (AHEAD), after what is missing now;
   - nothing is seen beyond the nearest cell that is not in the buffers yet, nor beyond the last that found room there: see.
     That sight closes at once and opens in time, so a thing always grows out of nothing at the rim of it. */
export const CELL = 4, EACH = 8;   // metres; the numbers of a thing: x, y, z, size, turn, seed, curl, sort
const KEEP = 1400, AHEAD = [0, 0.25, 0.5, 0.8], HALF = 1.5;   // cells remembered; seconds; more than the half diagonals of two cells, in cells
const CUT = 1e9, FAST = 50, SLOW = 8;   // how fast the sight opens: at another view, till the ground there is laid out, and from then on (faster, it would breathe with every step of a car)
const key = (i, j) => (i + 4096) * 8192 + j + 4096;

/* fill(i, j): what lies in a cell, for each shape a list of numbers, EACH a thing. shapes: { far, cap }, how far each is laid
   out (the share of the reach), the most of it in the buffers; near: up to where a thing counts as a close one, metres */
export function cellsRound(fill, shapes, near, clock = () => performance.now()) {
  const cells = new Map(), disc = [], open = [], gaps = [], origin = { x: 0, y: 0, z: 0 }, run = { x: 0, z: 0 }, laid = shapes.map(() => 0), sight = shapes.map(() => 0);
  let i = NaN, j = NaN, reach = 0, lx = NaN, lz = NaN, next = 0, due = 0, planned = false, stale = 0, late = 0, pace = CUT;   // stale: 1 some more cells are laid out, 2 the disc is another; pace: how fast the sight opens, m/s

  // the eye is at x, z now, dt seconds after the last time
  function move(x, z, R, dt) {
    const dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz), k = Math.min(1, 5 * dt); lx = x; lz = z;
    if (!(d < 12 + 120 * dt)) { run.x = run.z = 0; pace = CUT; } else if (dt > 0 && d < 1 + 120 * dt) { run.x += (dx / dt - run.x) * k; run.z += (dz / dt - run.z) * k; }   // farther than anything drives: another view; a few metres at once: the eye went from a head to behind a car
    const a = Math.floor(x / CELL), b = Math.floor(z / CELL); if (a === i && b === j && R === reach) return;
    if (R !== reach) { const n = Math.floor(R / CELL) + 1; disc.length = 0; for (let p = -n; p <= n; p++) for (let q = -n; q <= n; q++) { const d = Math.hypot(p, q) * CELL; if (d <= R + CELL) disc.push([p, q, d]); } disc.sort((p, q) => p[2] - q[2]); }
    i = a; j = b; reach = R; planned = false; stale = 2;
  }
  // the cells to lay out: those of the disc, nearest first (due of them), then those of the disc as it will be
  function plan() {
    planned = true; open.length = next = due = 0; let a = NaN, b = NaN;
    if (cells.size > KEEP) { const n = 2 * reach / CELL + 2; for (const k of cells.keys()) { if (cells.size <= KEEP * 0.7) break; if (Math.max(Math.abs(Math.floor(k / 8192) - 4096 - i), Math.abs(k % 8192 - 4096 - j)) > n) cells.delete(k); } }
    for (const s of AHEAD) {
      const p = i + Math.round(run.x * s / CELL), q = j + Math.round(run.z * s / CELL); if (p === a && q === b) continue; a = p; b = q;
      for (const [u, v] of disc) { const k = key(a + u, b + v); if (!cells.has(k)) open.push(k); }
      if (!s) due = open.length;
    }
  }
  // lays out what is most wanted, one cell at the least: for so many milliseconds while the disc has gaps, for so many of what is ahead; → how many of the disc are missing still
  function lay(now, then) {
    if (!planned) plan(); const t0 = clock();
    for (let n = 0; next < open.length && (!n || clock() - t0 < (next < due ? now : then));) { const k = open[next++]; if (cells.has(k)) continue; cells.set(k, fill(Math.floor(k / 8192) - 4096, k % 8192 - 4096)); n++; if (next <= due) stale ||= 1; }
    return Math.max(0, due - next);
  }
  // are the buffers to be written: at once for another disc, now and then while cells come in, and when the last of them is there
  const ready = () => stale === 2 || (stale === 1 && (next >= due || ++late > 7));
  // writes them. sets: of each shape { a, b }, two arrays of four numbers a thing; it says there how many (n) and how many are close (close). first: what else goes into the first set
  function pack(sets, y, first) {
    origin.x = (i + 0.5) * CELL; origin.y = y; origin.z = (j + 0.5) * CELL; stale = late = 0;
    sets.forEach((S, k) => {
      const { a, b } = S, most = reach * shapes[k].far + CELL, cap = shapes[k].cap; let n = 0, end = most; S.close = -1;
      const put = (x, y, z, size, turn, seed, curl, sort) => { if (n >= cap) return; const o = 4 * n++; a[o] = x - origin.x; a[o + 1] = y - origin.y; a[o + 2] = z - origin.z; a[o + 3] = size; b[o] = turn; b[o + 1] = seed; b[o + 2] = curl; b[o + 3] = sort; };
      if (!k) first?.(put, origin);
      for (const [p, q, d] of disc) {
        if (d > most) break; if (S.close < 0 && d >= near + HALF * CELL) S.close = n;
        const l = cells.get(key(i + p, j + q))?.[k]; if (!l) continue; if (n + l.length / EACH > cap) { end = d; break; }
        for (let o = 0; o < l.length; o += EACH) put(l[o], l[o + 1], l[o + 2], l[o + 3], l[o + 4], l[o + 5], l[o + 6], l[o + 7]);
      }
      S.n = n; if (S.close < 0) S.close = n; laid[k] = Math.max(0, end - HALF * CELL);   // the eye is anywhere in its cell, a thing anywhere in the first one left out
    });
    gaps.length = 0; for (const [p, q] of disc) if (!cells.has(key(i + p, j + q))) gaps.push((i + p) * CELL, (j + q) * CELL);
  }
  // how far each shape may be seen from x, z, dt seconds after the last time; most: no farther than that
  function see(x, z, dt, most) {
    let gap = Infinity; for (let k = 0; k < gaps.length; k += 2) { const dx = Math.max(gaps[k] - x, 0, x - gaps[k] - CELL), dz = Math.max(gaps[k + 1] - z, 0, z - gaps[k + 1] - CELL); gap = Math.min(gap, dx * dx + dz * dz); }
    gap = Math.min(most, Math.sqrt(gap)); for (let k = 0; k < sight.length; k++) sight[k] = Math.min(gap, laid[k], sight[k] + pace * dt);
    pace = sight[0] < Math.min(most, laid[0]) ? Math.min(pace, FAST) : most < laid[0] ? FAST : SLOW; return sight;
  }
  return { cells, origin, run, move, lay, ready, pack, see };
}
