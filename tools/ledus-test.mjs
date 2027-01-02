/* The ice hall opened (src/ledus/plan.mjs): node tools/ledus-test.mjs [plan] [map]
   As tools/petera-test.mjs: a body of the game (0.45 m round, 1.9 m tall, a step of 0.4 m) goes from the square through the
   foyer onto the ice, up to the stands and the upper rooms, by the outside stairs, out into the yard; the shots go through
   every door and window and not through the walls and the roof; then the same on the game server, with the ways of the bots.
   plan: without the city and its server; map: the floors drawn in letters */
import * as P from '../src/ledus/plan.mjs';
import { lmL, lmW } from '../src/landmarks/frame.mjs';
import { ARC, POTS, SOLIDS } from '../src/ledus/yard-plan.mjs';

const { F, FL, LOW, UP, HU, HV, RINK } = P, plan = P.ledusPlan(), wh = plan.wh(), b = { ring: plan.outer, wh }; let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('  FAIL ' + m); } }, at = (u, v, y) => wh.at(b, ...lmW(F, u, v), y);
const ground = u => P.lerp([[-25, 0.85], [-17, 1.03], [0, 1.12], [70, 1.5]], u);   // as the terrain of the city has it, to 0.06 m

/* the walk over a grid of a quarter of a metre */
const Q = 0.25, R = 0.45, STEP = 0.4, CELLS = new Map(), cell = (i, j) => (i + 50) * 1000 + j + 500;
for (const [ax, az, bx, bz, r, top, bot] of P.stops()) { const [p, q] = [lmL(F, ax, az), lmL(F, bx, bz)], s = [...p, ...q, r, top, bot]; for (let i = Math.floor(Math.min(p[0], q[0]) - 1); i <= Math.max(p[0], q[0]) + 1; i++) for (let j = Math.floor(Math.min(p[1], q[1]) - 1); j <= Math.max(p[1], q[1]) + 1; j++) { const k = cell(i, j); if (!CELLS.has(k)) CELLS.set(k, []); CELLS.get(k).push(s); } }
const inBox = (o, u, v, m) => { const us = o.ring.map(p => p[0]), vs = o.ring.map(p => p[1]); return u > Math.min(...us) - m && u < Math.max(...us) + m && v > Math.min(...vs) - m && v < Math.max(...vs) + m; }, BESIDE = SOLIDS.filter(o => !o.fence);
const FLAT = P.treads.map(t => { const us = t.ring.map(p => p[0]), vs = t.ring.map(p => p[1]); return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs), t.y]; });
const floorOf = (u, v, lim) => Math.max(ground(u), ...FLAT.filter(t => t[4] <= lim && u >= t[0] && u <= t[1] && v >= t[2] && v <= t[3]).map(t => t[4]), wh.stand(...lmW(F, u, v), lim));
function free(u, v, y) {
  for (const s of CELLS.get(cell(Math.floor(u), Math.floor(v))) || []) { if (y >= s[5] - 0.05 || y + 1.9 <= s[6]) continue; const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((u - s[0]) * dx + (v - s[1]) * dz) / l)) : 0; if (Math.hypot(u - s[0] - dx * t, v - s[1] - dz * t) < R + s[4] - 0.02) return false; }
  return !BESIDE.some(o => inBox(o, u, v, R)) && wh.over(...lmW(F, u, v), y) >= y + 1.85;
}
const seen = new Map(), key = (u, v) => Math.round(u / Q) * 4096 + Math.round(v / Q), queue = [[-20, 0, ground(-20)]]; let steps = 0;
while (queue.length) {
  const [u, v, y] = queue.pop(); steps++;
  for (const [du, dv] of [[Q, 0], [-Q, 0], [0, Q], [0, -Q]]) {
    const a = u + du, c = v + dv; if (a < -23 || a > 80 || c < -26 || c > 26) continue; const h = floorOf(a, c, y + STEP); if (h < y - 1.2) continue;
    const k = key(a, c), l = seen.get(k) || []; if (l.some(q => Math.abs(q - h) < 0.3) || !free(a, c, y) || !free(a, c, h)) continue;
    l.push(h); seen.set(k, l); queue.push([a, c, h]);
  }
}
const reach = (u, v, y) => (seen.get(key(u, v)) || []).some(h => h > y - 0.3 && h < y + 0.3), lost = []; let whole = 0;
for (const r of P.rooms.values()) { if (r.stairs) continue; let n = 0, m = 0; for (const a of r.parts) for (let u = Math.ceil(a.u0 / Q) * Q; u < a.u1; u += Q) for (let v = Math.ceil(a.v0 / Q) * Q; v < a.v1; v += Q) { if (!P.holds(a, u, v)) continue; m++; if (reach(u, v, r.y0)) n++; } whole += n; if (n < 0.12 * m) lost.push(`${r.id} (${n} of ${m})`); }
console.log(`the walk: ${steps} steps, ${P.rooms.size} rooms, ${(whole * Q * Q).toFixed(0)} m² of floor`); ok(!lost.length, 'rooms a body does not reach: ' + lost.join(', '));
const S3 = P.rowY(3), places = [[-14.5, 0, LOW, 'the foyer'], [-1.6, 0, FL, 'the podium'], [RINK.u, 0, FL, 'the ice'], [RINK.u - 25, 9, FL, 'the corner of the ice'], [30, -14.75, FL, 'the bench of the players'], [20, 14.9, FL, 'the floor before the stand'], [1.5, 0, UP, 'the gallery behind the goal'], [-1.6, 0, UP, 'the gallery of the foyer'], [68, 0, FL, 'the floor behind the far goal'], [73.5, 4, FL, 'the garage'], [-1, 18.5, UP, 'the head of the stairs in the glass bay'], [-1, -18.5, UP, 'the head of the stairs in the glass bay'], [79, 5, 1.55, 'the yard']];
for (const s of P.SD) { places.push([20, 20.4 * s, UP, 'the walk over the stand ' + s], [20, (P.STAND.v + 2.45) * s, S3, 'the fourth row ' + s]); for (const u of P.STAIR.us) places.push([u + 3.3, 22.4 * s, UP, `the outside stair ${u} ${s}`]); }
for (const [u, v, y, what] of places) ok(reach(u, v, y), 'a body does not reach ' + what);
if (process.argv.includes('map')) for (const y of [FL, UP]) { console.log('floor ' + y); for (let v = -25; v <= 25; v += 0.5) { let s = ''; for (let u = -19; u < 79; u += 0.5) s += (seen.get(key(u, v)) || []).some(h => Math.abs(h - y) < (y === FL ? 0.5 : 0.3)) ? '.' : at(u, v, y + 1.2) ? '#' : ' '; console.log(s); } }

/* no wall for the body stands in a door */
{ const S = P.stops().map(s => [...lmL(F, s[0], s[1]), ...lmL(F, s[2], s[3]), s[4], s[5], s[6]]), cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  for (const d of P.doors) for (const w of [-0.38, 0, 0.38]) { const e = w * d.w, [a, b] = d.ax === null ? [[d.u + d.nu * 0.15 - d.nv * e, d.v + d.nv * 0.15 + d.nu * e], [d.u - d.nu * (d.hi + 0.15) - d.nv * e, d.v - d.nv * (d.hi + 0.15) + d.nu * e]] : d.ax === 'u' ? [[d.lo - 0.15, d.c + e], [d.hi + 0.15, d.c + e]] : [[d.c + e, d.lo - 0.15], [d.c + e, d.hi + 0.15]], s = S.find(s => cross(a, b, [s[0], s[1]], [s[2], s[3]]) && s[4] < d.y0 + 1.7 && s[5] > d.y0 + 0.45 && s[6] < d.y0 + 0.6 && !(s[6] > -9 && s[6] > d.y0 + 0.3)); ok(!s, `a wall stands in the door ${d.ax} ${a.map(x => x.toFixed(1))}: ${s && s.map(x => x.toFixed(2))}`); } }
/* the shots: along the middle of every opening */
for (const d of P.doors) { let shut = 0; for (let i = 0; i <= 12; i++) { const t = 0.02 + (d.hi - d.lo - 0.04) * i / 12; if (d.ax === null ? at(d.u - d.nu * t, d.v - d.nv * t, d.y0 + 1.7) : d.ax === 'u' ? at(d.lo + t, d.c, d.y0 + 1.7) : at(d.c, d.lo + t, d.y0 + 1.7)) shut++; } ok(!shut, `a door is shut: ${d.ax} ${d.lo.toFixed(1)}, ${d.c.toFixed(1)}, ${d.y0}`); }
for (const w of P.wins) { let shut = 0; for (let i = 0; i <= 12; i++) { const t = 0.02 + (w.t + 0.1) * i / 12; if (at(w.u - w.nu * t, w.v - w.nv * t, w.y0 + 0.45 * (w.y1 - w.y0))) shut++; } ok(!shut, `a window is shut: ${w.u.toFixed(1)}, ${w.v.toFixed(1)}, ${w.y0}`); }
// the walls of the hall, the boards and the stands stop a shot; over every point of the inside there is a ceiling and a roof
for (const [u, v, y, what] of [[20, -21.2, 3, 'the wall of the hall'], [20, 21.2, 8, 'the wall of the hall'], [70.5, -5, 8, 'the wall at the back'], [RINK.u, -14.1, 2.2, 'the boards'], [20, 18, 2.5, 'the stand'], [-12.1, -13, 5, 'the front of the wing'], [0.2, 7, 6, 'the wall between the foyer and the hall']]) ok(at(u, v, y), 'a shot goes through ' + what);
for (const [u, v, y, what] of [[RINK.u, -14.1, 3.2, 'over the boards'], [RINK.u, 0, 8, 'over the ice'], [1.5, 0, 5.5, 'the gallery']]) ok(!at(u, v, y), 'a shot is stopped ' + what);
for (let u = -16; u < 76; u += 0.37) for (let v = -19.6; v < 19.7; v += 0.41) {
  if (!P.isOpen(u, v, FL + 0.6, false) || u < 0 && Math.abs(v) > P.BV) continue; const top = P.roofAt(u, v); let y = FL + 0.6, was = null; while (y < top && !was) { was = at(u, v, y); y += 0.1; }
  let hit = 0; for (let h = top - 0.02; h > top - 0.32; h -= 0.05) if (at(u, v, h)) hit++; if (!was || !hit) ok(Math.abs(u - P.PYRAMID.u) < P.PYRAMID.h && Math.abs(v - P.PYRAMID.v) < P.PYRAMID.h, `no roof at ${u.toFixed(1)}, ${v.toFixed(1)} under ${top.toFixed(1)}`);
}
for (const { path } of plan.posts) for (let i = 1; i + 1 < path.length; i++) { const [p, q] = [path[i], path[i + 1]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2); for (let j = 0; j <= n; j++) { const [x, z, y] = p.map((c, k) => c + (q[k] - c) * j / n), [u, v] = lmL(F, x, z), h = floorOf(u, v, FL + y + 0.45); ok(Math.abs(h - FL - y) < 0.35, `the way up at ${u.toFixed(1)}, ${v.toFixed(1)}: the floor ${h.toFixed(2)}, the path ${(FL + y).toFixed(2)}`); ok(free(u, v, h), `the way up at ${u.toFixed(1)}, ${v.toFixed(1)}, ${h.toFixed(1)} goes through a wall`); } }
ok(P.SEATS.reduce((s, a) => s + a[1], 0) === 1234, 'there are not 1 234 seats');

/* the game server: the same hall there; the fence of the yard stops a shot; the ways of the bots */
if (!process.argv.includes('plan')) {
  const { loadWorld } = await import('./city-world.mjs'), { createBrain } = await import('../server/bots.mjs'), world = loadWorld(), W = (u, v) => lmW(F, u, v);
  const look = (a, c) => { const [p, q] = [a, c].map(([u, v, y]) => { const [x, z] = W(u, v); return [x, y, z]; }), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return world.sightPath(p, q.map((x, i) => (x - p[i]) / d), d) > d - 0.3; };
  for (const [a, c, free1, what] of [[[-22, 0, 2.85], [60, 0, 3.15], true, 'from the square through the foyer over the ice'], [[20, 20.4, 6], [20, -20.4, 6], true, 'from stand to stand'], [[20, 25, 3], [20, 10, 3], false, 'through the long wall'], [[RINK.u, 0, 2.2], [RINK.u, 15, 2.2], false, 'through the boards'], [[RINK.u, 0, 4], [RINK.u, 0, 18], false, 'through the roof'], [[11, 24.5, 5.6], [11, 0, 5.6], true, 'through a door of the outside stairs'], [[82, -4, 2.5], [90, -4, 2.5], false, 'through the fence of the yard'], [[77.8, -24, 2.5], [77.8, -17, 2.5], true, 'through the gate of the yard']]) ok(look(a, c) === free1, `a look ${what}: ${free1 ? 'stopped' : 'free'}`);
  for (const [u, v, y] of [[-14.5, 0, LOW], [RINK.u, 0, FL], [73.5, 4, FL], [-9, -12, LOW]]) { const h = world.floorAt(...W(u, v)); ok(Math.abs(h - y) < 0.12, `the floor at ${u}, ${v}: ${h.toFixed(2)}, in the plan ${y}`); }
  for (const [u, v, y, floor] of [[RINK.u, 3, 9, FL], [1.5, 2.8, 6, UP], [-8, 3, 4, LOW]]) { const [x, z] = W(u, v), n = { p: [x, y, z], v: [0.3, 1, 0.2] }; for (let t = 0; t < 6 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); ok(n.p[1] > floor - 0.1 && n.p[1] < floor + 1.4, `a grenade dropped at ${u}, ${v} lies at ${n.p[1].toFixed(2)}, the floor ${floor}`); }
  const brain = createBrain({ world, area: { cx: W(30, 0)[0], cz: W(30, 0)[1], r: 200 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
  for (const [a, c, most, what] of [[[-22, 0], [-8, 3], 25, 'into the foyer'], [[-22, 0], [RINK.u, 0], 75, 'onto the ice'], [[-22, 0], [68.5, 0], 110, 'to the far goal'], [[4.6, -25], [4.6, -18], 25, 'in from the north'], [[78, -25], [68, 2], 60, 'through the yard'], [[67.6, 25], [66, 2], 50, 'in from the south']]) {
    const [p, q] = [W(...a), W(...c)], way = brain.route(...p, ...q); if (!way) { ok(false, `no way for a bot ${what}`); continue; }
    let len = 0, o = p; for (const w of way) { len += Math.hypot(w[0] - o[0], w[1] - o[1]); o = w; } ok(len < most, `the way of a bot ${what} is ${len.toFixed(0)} m`); let up = 0; for (const w of way) if (!world.walkable(...w)) up++; ok(!up, `${up} points of the way ${what} are no place for a bot`);
  }
  for (let i = 0; i < 9; i++) { const a = -0.55 + 1.1 * i / 8, u = ARC.u - 33 * Math.cos(a), v = 33 * Math.sin(a); if (!POTS.some(p => Math.hypot(p[0] - u, p[1] - v) < 1.6)) ok(world.walkable(...W(u, v)), `the square is shut at ${u.toFixed(1)}, ${v.toFixed(1)}`); }
  ok(world.stairPosts().filter(q => q.bld.wh?.at === wh.at).length === plan.posts.length, 'the bots do not know the stairs');
}
console.log(bad ? `${bad} failures` : 'the ice hall: ok'); process.exitCode = bad ? 1 : 0;
