import { boxRing, voidHouse } from '../landmarks/void-kit.mjs';

/* ---------- a stand of the stadium «Lokomotīve»: what both of them are made of ----------
   Written with src/landmarks/void-kit.mjs: the masonry under the walk along the front, over it the open air; the rows are
   slabs on raking beams (things), open from below; what lies under them is cut out by the plan of each stand (plan.mjs).

   The frame is that of the track (SPW_AXIS in src/landmarks/speedway-axis.mjs): u along the straights to Puškina iela, v to
   Jelgavas iela; d: metres from the front of the stand to its back, s: the sign of v that way. Heights h over the track; the
   site stands level at G0 (src/world/terrain-level.mjs).

   makeStand({ name, F, v0: the front, s, u0, u1: the ends of the rows, OUTER, roofAt, ROOFS, top: its highest part,
     walkH, walkD: the walk along the front, its height and depth, n, rise, pitch: the rows (the last is the walk along the top,
     topD deep), voms: [[u0, u1]] the ways in from below, cut: how many rows they cut, aisles: [[u0, u1]],
     skip: [[u0, u1, i0, i1]] where no seats stand in the rows i0…i1 }) */
const G0 = 9.4, FLOOR = 0.05, AIR = 20;   // the ground of the site; the paving under a stand over it; over everything of it, where its open air ends
const Y = h => G0 + h, FL = Y(FLOOR), SKY = Y(AIR);
const SLAB = 0.15, WALL = 0.2, RAIL = 1.05, END = 1.5, BACKSET = 0.28, EPS = 1e-6;
const ord = (a, b) => (a < b ? [a, b] : [b, a]);
// the parts of [a, b] outside the spans
const without = (a, b, spans) => spans.reduce((L, [p, q]) => L.flatMap(([m, n]) => (q <= m + EPS || p >= n - EPS ? [[m, n]] : [[m, p], [q, n]].filter(([x, y]) => y - x > 0.02))), [[a, b]]);

function makeStand({ name, F, v0, s, u0, u1, OUTER, roofAt = () => SKY, ROOFS = [], top, walkH, walkD, n, rise, pitch, topD, voms, cut, aisles, skip = [] }) {
  const KIT = voidHouse({ name, F, OUTER, roofAt, ROOFS, floor: FL, deep: 0.05, low: G0 - 2, high: SKY + 1 }), { walks, block, hollow, slope } = KIT;
  const D = d => v0 + s * d, across = (a, b) => ord(D(a), D(b)), box = (a, b, d0, d1) => boxRing(a, b, ...across(d0, d1));   // d → v; a box by its depths
  const dOf = i => walkD + pitch * i, hOf = i => walkH + rise * (i + 1), BACK = dOf(n - 1) + topD, drop = rise + SLAB;   // where row i begins, how high it is; the back of the stand
  const walk = (a, da, b, db, h0, h1) => walks.push([a, D(da), b, D(db), Y(h0), Y(h1)]);
  const rails = [];   // the railings, for the drawing: { a: [u, v, y], b: [u, v, y], kind }
  // a railing from (a, da) to (b, db) over the height h (h1 at its end)
  function rail(a, da, b, db, h, h1 = h, kind = 'rail', up = RAIL) {
    rails.push({ a: [a, D(da), Y(h)], b: [b, D(db), Y(h1)], kind, up }); const m = Math.abs(h - h1) < 0.01 ? 1 : Math.ceil(Math.abs(h1 - h) / 0.35);
    for (let i = 0; i < m; i++) { const p = i / m, q = (i + 1) / m, hp = h + (h1 - h) * p, hq = h + (h1 - h) * q; walk(a + (b - a) * p, da + (db - da) * p, a + (b - a) * q, da + (db - da) * q, Math.min(hp, hq) - 0.2, Math.max(hp, hq) + up); }
  }
  const seatless = i => skip.filter(([, , i0, i1]) => i >= i0 && i <= i1).map(([a, b]) => [a, b]);
  const openTop = o => ({ top: (u, v) => { const r = roofAt(u, v); return r > SKY - EPS ? SKY : r - 0.3; }, ...o });   // a void up to the sky, or to the roof there

  /* ---------- the rows ---------- */
  const rows = [], seats = [], steps = [], ends = [];   // the slabs [u0, u1, i]; the runs of seats [u0, u1, i]; the half steps of the aisles
  for (let i = 0; i < n; i++) {
    const d0 = dOf(i), d1 = i < n - 1 ? dOf(i + 1) : BACK, h = hOf(i), parts = without(u0, u1, i < cut ? voms : []);
    for (const [a, b] of parts) { block(a, b, ...across(d0, d1), Y(h - drop), Y(h), { low: true, row: i }); rows.push([a, b, i]); }
    // the riser: no step for the body but in the aisles, where half a step leads up
    for (const [a, b] of parts.flatMap(([a, b]) => without(a, b, aisles.map(([p, q]) => [p - 0.1, q + 0.1])))) walk(a, d0 + BACKSET, b, d0 + BACKSET, h - drop, h);   // (an aisle is a little wider for the body than it looks, a row deeper: the body comes up to the riser)
    for (const [a, b] of aisles) { block(Math.max(u0, a - 0.12), Math.min(u1, b + 0.12), ...across(d0 - (i ? pitch / 2 : 0.36), d0 + 0.02), Y(h - rise), Y(h - rise / 2), { low: true, half: i }); steps.push([a, b, i]); }
    if (i < n - 1) for (const [a, b] of without(u0, u1, [...voms.filter(() => i <= cut), ...aisles, ...seatless(i)])) seats.push([a, b, i]);
  }
  // the front of the walk, the sides of the stand, the ways in from below
  const sideRail = (u, i0 = 0, i1 = n - 1) => { for (let i = i0; i <= i1; i++) walk(u, dOf(i), u, i < n - 1 ? dOf(i + 1) : BACK, hOf(i) - drop, hOf(i) + RAIL); rails.push({ a: [u, D(dOf(i0)), Y(hOf(i0))], b: [u, D(dOf(n - 1)), Y(hOf(n - 1))], kind: 'rake', up: RAIL }); if (i1 === n - 1) rails.push({ a: [u, D(dOf(n - 1)), Y(hOf(n - 1))], b: [u, D(BACK), Y(hOf(n - 1))], kind: 'rail', up: RAIL }); };
  const foot = dOf(cut) + 0.35, lintel = hOf(cut) - drop;   // where the steps of a way in begin; its ceiling
  for (const [a, b] of voms) {
    hollow(box(a, b, walkD, dOf(cut)), FL, Y(lintel), { kind: 'room', room: 'way', look: 'way', open: true });
    slope(a, b, ...across(walkD, foot), 'v', -s, FL, Y(walkH), { steps: Math.round((walkH - FLOOR) / 0.165), way: true });
    const up = hOf(cut - 1) + 0.95; for (const u of [a, b - WALL]) block(u, u + WALL, ...across(walkD + 0.05, dOf(cut)), Y(walkH - 0.3), Y(up), { cheek: true });
    block(a, b, ...across(dOf(cut) - 0.02, dOf(cut) + 0.14), Y(hOf(cut) - drop), Y(hOf(cut) + 0.95), { cheek: true });   // the breast over the way in
  }
  /* the stair at an end of the stand, e the way out of it: the walk along the front goes on over the edge, a flight leads down along
     the side of the rows; a wall at the outer edge of it. u from the end: END wide, then the wall */
  function endStair(e) {
    const u = e > 0 ? u1 : u0, w = u + e * END, o = w + e * WALL, air = (a, b, d0, d1, h) => hollow(box(...ord(a, b), d0, d1), h == null ? FL : Y(h), SKY, { kind: 'air' }), run = (walkH - FLOOR) * 1.95;
    air(u, w, 0, walkD, walkH); air(u, w, walkD, BACK + WALL, null); air(w, o, 0, walkD + run + 0.4, walkH + RAIL); air(w, o, walkD + run + 0.4, BACK + WALL, null);
    slope(...ord(u, w), ...across(walkD, walkD + run), 'v', -s, FL, Y(walkH), { steps: Math.round((walkH - FLOOR) / 0.16), way: true }); rail(u + e * 0.06, walkD, u + e * 0.06, walkD + run, walkH, FLOOR);
    ends.push({ e, u, w, o, d: walkD, run });
  }

  /* the raking beams, from under the rows at d0 to their end at d1 behind the back; us: where they stand */
  const beams = []; function beam(u, d0, d1, w = 0.4, th = 0.55) {
    const line = d => walkH + rise - drop + (d - walkD) * rise / pitch, e = dOf(n - 1); beams.push({ u, w, th, d0, e, d1, h0: line(d0), h1: line(e) });
    slope(u - w / 2, u + w / 2, ...across(d0, e), 'v', s, Y(line(d0)), Y(line(e)), { th, beam: true }); block(u - w / 2, u + w / 2, ...across(e, d1), Y(line(e) - th), Y(line(e)), { beam: true });
  }
  const under = d => walkH + rise - drop + (d - walkD) * rise / pitch;   // the foot of the rows over d: where the beams touch them

  /* what the plan of the house answers: as the kit does, but nothing stands on the sky and nothing hangs from it */
  const answers = { at: KIT.at, stand: (x, z, lim) => KIT.stand(x, z, Math.min(lim, SKY - 0.01)), over: (x, z, feet) => { const y = KIT.over(x, z, feet); return y > SKY - 0.02 ? Infinity : y; } };
  return { ...KIT, ...answers, s, v0, D, across, box, dOf, hOf, BACK, drop, walk, rail, rails, rows, seats, steps, beams, beam, under, openTop, sideRail, endStair, ends, foot, lintel, name, top, u0, u1, n, rise, pitch, walkH, walkD, topD, voms, aisles, cut };
}

export { END, EPS, FL, FLOOR, G0, RAIL, SKY, SLAB, WALL, Y, makeStand, ord, without };
