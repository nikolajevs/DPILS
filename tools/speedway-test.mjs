/* The stadium «Lokomotīve» (src/speedway/): node tools/speedway-test.mjs [plan] [map]
   As tools/ledus-test.mjs: a body of the game (0.45 m round, 1.9 m tall, a step of 0.4 m) goes from both streets through the
   entrances to the track's edge, into every room under stand A, up every aisle of both stands, into the cabins over the rows,
   by the ramp, through the paddock into its houses; the shots go through the doors and windows and not through the rows, the
   walls and the roof; then the same on the game server, with the ways of the bots.
   plan: without the city and its server; map: the floors drawn in letters */
import * as P from '../src/speedway/plan.mjs';
import { HUTS, HUT_PLANS, hutMakers } from '../src/speedway/hut-plan.mjs';
import { SOLIDS } from '../src/speedway/yard-plan.mjs';
import { G0, Y } from '../src/speedway/stand-kit.mjs';
import { lmL, lmW } from '../src/landmarks/frame.mjs';
import { inRing } from '../src/landmarks/void-kit.mjs';
import { spwFences } from './speedway-fences.mjs';

const { A, B, F, FL } = P, plans = [P.standAPlan(), P.standBPlan(), ...hutMakers.map(m => m())], houses = plans.map(plan => ({ plan, wh: plan.wh(), ring: Array.from({ length: plan.outer.length / 2 }, (_, i) => lmL(F, plan.outer[2 * i], plan.outer[2 * i + 1])) })); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; if (bad < 60) console.log('  FAIL ' + m); } };
const houseAt = (u, v) => houses.find(h => inRing(h.ring, u, v)), at = (u, v, y) => { const h = houseAt(u, v); return h ? h.wh.at({ ring: h.plan.outer, wh: h.wh }, ...lmW(F, u, v), y) : null; };

/* the walk over a grid of a quarter of a metre, over the whole site */
const Q = 0.25, R = 0.45, STEP = 0.4, CELLS = new Map(), cell = (i, j) => (i + 500) * 1000 + j + 500;
const wall = s => { const [u0, v0, u1, v1, r] = s; for (let i = Math.floor(Math.min(u0, u1) - 1 - r); i <= Math.max(u0, u1) + 1 + r; i++) for (let j = Math.floor(Math.min(v0, v1) - 1 - r); j <= Math.max(v0, v1) + 1 + r; j++) { const k = cell(i, j); if (!CELLS.has(k)) CELLS.set(k, []); CELLS.get(k).push(s); } };
for (const K of [A, B, ...HUTS]) for (const [ax, az, bx, bz, r, top, bot] of K.stops()) wall([...lmL(F, ax, az), ...lmL(F, bx, bz), r, top, bot]);
for (const o of SOLIDS) o.ring.forEach((p, i) => wall([...p, ...o.ring[(i + 1) % o.ring.length], 0, o.y, -9]));
for (const [, h, p] of spwFences()) for (let i = 0; i + 3 < p.length; i += 2) wall([...lmL(F, p[i], p[i + 1]), ...lmL(F, p[i + 2], p[i + 3]), 0.1, Y(h), -9]);
const floorOf = (u, v, lim) => { const h = houseAt(u, v); return Math.max(G0, h ? h.wh.stand(...lmW(F, u, v), lim) : -9); };
function free(u, v, y) {
  for (const s of CELLS.get(cell(Math.floor(u), Math.floor(v))) || []) { if (y >= s[5] - 0.05 || y + 1.9 <= s[6]) continue; const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((u - s[0]) * dx + (v - s[1]) * dz) / l)) : 0; if (Math.hypot(u - s[0] - dx * t, v - s[1] - dz * t) < R + s[4] - 0.02) return false; }
  const h = houseAt(u, v); return !h || h.wh.over(...lmW(F, u, v), y) >= y + 1.85;
}
const seen = new Map(), key = (u, v) => Math.round(u / Q) * 4096 + Math.round(v / Q), queue = [[-2.5, 70, G0]]; let steps = 0;
while (queue.length) {
  const [u, v, y] = queue.pop(); steps++;
  for (const [du, dv] of [[Q, 0], [-Q, 0], [0, Q], [0, -Q]]) {
    const a = u + du, c = v + dv; if (a < -117 || a > 107 || c < -96 || c > 72) continue; const h = floorOf(a, c, y + STEP); if (h < y - 1.2) continue;
    const k = key(a, c), l = seen.get(k) || []; if (l.some(q => Math.abs(q - h) < 0.15) || !free(a, c, y) || !free(a, c, h)) continue;
    l.push(h); seen.set(k, l); queue.push([a, c, h]);
  }
}
const reach = (u, v, y) => (seen.get(key(u, v)) || []).some(h => h > y - 0.3 && h < y + 0.3), lost = []; let whole = 0, n0 = 0;
for (const K of [A, B, ...HUTS]) for (const r of K.rooms.values()) { let n = 0, m = 0; n0++; for (const a of r.parts) for (let u = Math.ceil(a.u0 / Q) * Q; u < a.u1; u += Q) for (let v = Math.ceil(a.v0 / Q) * Q; v < a.v1; v += Q) { m++; if (reach(u, v, r.y0)) n++; } whole += n; if (n < 0.12 * m) lost.push(`${K.name} ${r.id} (${n} of ${m})`); }
console.log(`the walk: ${steps} steps, ${n0} rooms, ${(whole * Q * Q).toFixed(0)} m² of floor in them`); ok(!lost.length, 'rooms a body does not reach: ' + lost.join(', '));
const places = [[0, 45.5, G0, 'the edge of the track before stand A'], [0, -46, G0, 'the edge of the track before stand B'], [-104, 0, G0, 'the paddock'], [-106.5, pit(4), G0, 'a pit box'], [80, -60, G0, 'the yard in the north-east', true], [-90, -70, G0, 'the yards behind the paddock'], [0, -80, G0, 'the car park behind stand B'], [0, -56, FL, 'under stand B'],
  [43, 61, Y(P.TOP), 'the judges'], [4.5, 62, Y(P.TOP), 'the guests'], [-3, 55.5, Y(P.TALK.h), 'the commentators'], [-68.8, 52.2, Y(0.85), 'the middle of the ramp'], [55, 48, Y(1.6), 'the walk at the end of stand A'], [-59.3, -49.4, Y(1.7), 'the walk at the end of stand B']];
function pit(i) { return -18 + 36.4 * (i + 0.5) / 18; }
for (const [u, v, y, what] of places) ok(reach(u, v, y), 'a body does not reach ' + what);
// every row of both stands from its aisles, every aisle up to the walk along the top
for (const K of [A, B]) {
  for (const [a, b] of K.aisles) for (let i = 0; i < K.n; i++) { const m = (a + b) / 2, v = K.D(K.dOf(i) + 0.15); ok([-0.25, 0, 0.25].some(d => reach(m + d, v, Y(K.hOf(i)))) || K === A && i > 11 && Math.abs(m - 36) < 1, `${K.name}: the aisle at ${m.toFixed(1)} is shut at row ${i + 1}`); }
  for (const [a, b, i] of K.seats) { let n = 0, m = 0; for (let u = a + 0.5; u < b - 0.5; u += 0.5) { m++; if (reach(u, K.D(K.dOf(i) + 0.3), Y(K.hOf(i))) || reach(u, K.D(K.dOf(i) + 0.45), Y(K.hOf(i)))) n++; } ok(n > 0.7 * m, `${K.name}: row ${i + 1} from ${a.toFixed(1)} to ${b.toFixed(1)}: ${n} of ${m}`); }
  // from below nobody climbs into the rows
  for (const [k, l] of seen) { const u = Math.floor(k / 4096 + 0.5) * Q; if (l.length > 3) ok(false, `many floors at ${u}`); }
}
if (process.argv.includes('map')) for (const [y, v0, v1] of [[G0, -96, 72], [Y(1.6), 44, 66]]) { console.log('floor ' + y); for (let v = v0; v <= v1; v += 1) { let s = ''; for (let u = -117; u < 107; u += 1) s += (seen.get(key(u, v)) || []).some(h => Math.abs(h - y) < 0.3) ? '.' : at(u, v, y + 1.2) ? '#' : ' '; console.log(String(v).padStart(4) + s); } }

/* the shots: along the middle of every opening, and not through what is built */
for (const K of [A, ...HUTS]) {
  for (const d of K.doors) { let shut = 0; for (let i = 0; i <= 12; i++) { const t = 0.02 + (d.hi - d.lo - 0.04) * i / 12; if (d.ax === 'u' ? at(d.lo + t, d.c, d.y0 + 1.7) : at(d.c, d.lo + t, d.y0 + 1.7)) shut++; } ok(!shut, `${K.name}: a door is shut: ${d.ax} ${d.lo.toFixed(1)}, ${d.c.toFixed(1)}`); }
  for (const w of K.wins) { let shut = 0; for (let i = 0; i <= 12; i++) { const t = 0.02 + (w.t + 0.1) * i / 12; if (at(w.u - w.nu * t, w.v - w.nv * t, w.y0 + 0.45 * (w.y1 - w.y0))) shut++; } ok(!shut, `${K.name}: a window is shut: ${w.u.toFixed(1)}, ${w.v.toFixed(1)}`); }
}
for (const [u, v, h, what] of [[-20, 47.5, 1, 'the front of stand A'], [-20, 56, 1.2, 'the wall of the rooms'], [-20, 55, 5.2, 'a row'], [0, 57, 13.5, 'the roof'], [-20, 61.2, 9.2, 'the breast of stand A'], [0, -48.8, 1, 'the front of stand B'], [-20, -60, 7.3, 'a row of stand B'], [40, 62.8, 10, 'the back of the judges'], [88.4, 46, 3, 'the wall of the jury'], [-97, 55.7, 1, 'the wall of the workshop']]) ok(at(u, v, Y(h)), 'a shot goes through ' + what);
for (const [u, v, h, what] of [[-20, 50, 4, 'over the first rows'], [-20, 59, 2, 'the yard behind the rooms'], [-20, 60.5, 10, 'over the walk along the top'], [0, 56, 13, 'under the roof'], [-20, -58, 2, 'under stand B'], [43, 61, 10, 'the room of the judges'], [-3, 56, 11.2, 'the commentators']]) ok(!at(u, v, Y(h)), 'a shot is stopped ' + what);
for (const h of houses) for (const { path } of h.plan.posts || []) for (let i = 1; i + 1 < path.length; i++) { const [p, q] = [path[i], path[i + 1]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2); for (let j = 0; j <= n; j++) { const [x, z, y] = p.map((c, k) => c + (q[k] - c) * j / n), [u, v] = lmL(F, x, z), g = floorOf(u, v, FL + y + 0.5); ok(Math.abs(g - FL - y) < 0.5, `the way up at ${u.toFixed(1)}, ${v.toFixed(1)}: ${(g - FL).toFixed(2)}, not ${y.toFixed(2)}`); } }

/* the game server: the same stadium there; the ways of the bots */
if (!process.argv.includes('plan')) {
  const { loadWorld } = await import('./city-world.mjs'), { createBrain } = await import('../server/bots.mjs'), world = loadWorld(), W = (u, v) => lmW(F, u, v);
  const look = (a, c) => { const [p, q] = [a, c].map(([u, v, h]) => { const [x, z] = W(u, v); return [x, Y(h), z]; }), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return world.sightPath(p, q.map((x, i) => (x - p[i]) / d), d) > d - 0.3; };
  for (const [a, c, free1, what] of [[[-20, 60.5, 10.2], [-20, -62.5, 10.7], true, 'from stand to stand'], [[-20, 58.5, 1.6], [-20, 40, 1.6], false, 'through stand A'], [[10, -58, 1.6], [10, -40, 1.6], false, 'through the front of stand B'], [[-3.2, 58.5, 1.6], [-3.2, 51, 2.3], true, 'up the way in'], [[0, 56, 12.5], [0, 56, 18], false, 'through the roof'], [[-113, 30, 1], [-117, 30, 1], false, 'through the wall of Arodu iela'], [[-108, 0.9, 1.8], [-98, 0.9, 1.8], true, 'out of a pit box'], [[80, 60, 1.2], [80, 72, 1.2], false, 'through the yellow wall']]) ok(look(a, c) === free1, `a look ${what} is ${free1 ? 'stopped' : 'free'}`);
  for (const [u, v, y] of [[-20, 58, FL], [-20, 55.2, FL], [0, -58, FL], [-94, 52.2, HUT_PLANS[2].floor], [94.8, 46, HUT_PLANS[1].floor]]) { const h = world.floorAt(...W(u, v)); ok(Math.abs(h - y) < 0.12, `the floor at ${u}, ${v}: ${h.toFixed(2)}, in the plan ${y}`); }
  for (const [u, v, y, floor] of [[-20, 60.4, Y(10), Y(P.TOP)], [-20, 52, Y(6), Y(3.5)], [-3.2, 54, Y(1.5), FL]]) { const [x, z] = W(u, v), n = { p: [x, y, z], v: [0.1, 0.5, 0.1] }; for (let t = 0; t < 8 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); ok(n.p[1] > floor - 2.6 && n.p[1] < floor + 1.4, `a grenade dropped at ${u}, ${v} lies at ${n.p[1].toFixed(2)}, the floor ${floor}`); }
  const brain = createBrain({ world, area: { cx: W(0, 0)[0], cz: W(0, 0)[1], r: 260 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
  for (const [a, c, most, what] of [[[-2.5, 72], [-2.5, 60], 20, 'in from Jelgavas iela'], [[-2.5, 72], [-20, 55.5], 50, 'into the trophies'], [[-2.5, 60], [0, 40], 240, 'from the yard of stand A to the track (round by the gate in the bend)'], [[108, -25], [60, -52], 90, 'in from Puškina iela to stand B'], [[108, -13], [95, 10], 60, 'through the blue gate'], [[-120, 41], [-100, 10], 60, 'in from Arodu iela'], [[-100, 30], [-94, 52.5], 45, 'into the workshop'], [[-100, 10], [-106, 20.9], 30, 'into the technical house'], [[95, 20], [91, 31.5], 95, 'into the house of the jury'], [[0, -80], [0, -56], 40, 'from the car park under stand B'], [[108, -25], [0, -58], 140, 'from Puškina iela under stand B'], [[-100, 0], [-100, -35], 60, 'from the paddock to the yards behind it']]) {
    const [p, q] = [W(...a), W(...c)], way = brain.route(...p, ...q); if (!way) { ok(false, `no way for a bot ${what}`); continue; }
    let len = 0, o = p; for (const w of way) { len += Math.hypot(w[0] - o[0], w[1] - o[1]); o = w; } ok(len < most, `the way of a bot ${what} is ${len.toFixed(0)} m`); let up = 0; for (const w of way) if (!world.walkable(...w)) up++; ok(!up, `${up} points of the way ${what} are no place for a bot`);
  }
  const mine = houses.slice(0, 2).map(h => h.plan.posts.length), posts = world.stairPosts().filter(q => houses.slice(0, 2).some(h => q.bld.ring === h.plan.outer || q.bld.plan === h.plan)); ok(posts.length === mine[0] + mine[1], `the bots know ${posts.length} posts of ${mine[0] + mine[1]}`);
}
console.log(bad ? `${bad} failures` : 'the stadium: ok'); process.exitCode = bad ? 1 : 0;
