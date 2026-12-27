/* The church of St Peter opened (src/petera/plan.mjs): node tools/petera-test.mjs
   As tools/unity-test.mjs: a body of the game (0.45 m round, 1.9 m tall, a step of 0.4 m) goes from the terrace through the
   church and up to the choir loft; the shots go through every door and window and not through the walls, the vaults and the
   dome; then the same on the game server, with the ways of the bots. */
import * as P from '../src/petera/plan.mjs';
import { lmL, lmW } from '../src/landmarks/frame.mjs';
import { HEART, KIOSK } from '../src/petera/square-plan.mjs';

const { F, FL, LO, CH } = P, plan = P.peteraPlan(), wh = plan.wh(), b = { ring: plan.outer, wh }; let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('  FAIL ' + m); } }, at = (u, v, y) => wh.at(b, ...lmW(F, u, v), y);

/* the walk over a grid of a quarter of a metre */
const Q = 0.25, R = 0.45, STEP = 0.4, S = P.stops().map(([ax, az, bx, bz, r, top, bot]) => [...lmL(F, ax, az), ...lmL(F, bx, bz), r, top, bot]);
const FLAT = [...P.TERRACE, ...P.treads.map(t => { const us = t.ring.map(p => p[0]), vs = t.ring.map(p => p[1]); return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs), t.y]; })];
const floorOf = (u, v, lim) => Math.max(P.YARD + 0.1, ...FLAT.filter(t => t[4] <= lim && u >= t[0] && u <= t[1] && v >= t[2] && v <= t[3]).map(t => t[4]), wh.stand(...lmW(F, u, v), lim));
function free(u, v, y) {
  for (const s of S) { if (y >= s[5] - 0.05 || y + 1.9 <= s[6] || Math.max(s[0], s[2]) < u - 1 || Math.min(s[0], s[2]) > u + 1 || Math.max(s[1], s[3]) < v - 1 || Math.min(s[1], s[3]) > v + 1) continue; const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((u - s[0]) * dx + (v - s[1]) * dz) / l)) : 0; if (Math.hypot(u - s[0] - dx * t, v - s[1] - dz * t) < R + s[4] - 0.02) return false; }
  return wh.over(...lmW(F, u, v), y) >= y + 1.85;
}
const seen = new Map(), key = (u, v) => Math.round(u / Q) * 4096 + Math.round(v / Q), queue = [[-13, 0, P.YARD + 0.1]]; let steps = 0;
while (queue.length) {
  const [u, v, y] = queue.pop(); steps++;
  for (const [du, dv] of [[Q, 0], [-Q, 0], [0, Q], [0, -Q]]) {
    const a = u + du, c = v + dv; if (a < -15 || a > 41 || c < -17 || c > 17) continue; const h = floorOf(a, c, y + STEP); if (h < y - 1.2) continue;
    const k = key(a, c), l = seen.get(k) || []; if (l.some(q => Math.abs(q - h) < 0.35) || !free(a, c, y) || !free(a, c, h)) continue;
    l.push(h); seen.set(k, l); queue.push([a, c, h]);
  }
}
const reach = (u, v, y) => (seen.get(key(u, v)) || []).some(h => h > y - 0.6 && h < y + 0.9), lost = []; let whole = 0;
for (const r of P.rooms.values()) { let n = 0, m = 0; for (const a of r.parts) for (let u = Math.ceil(a.u0 / Q) * Q; u < a.u1; u += Q) for (let v = Math.ceil(a.v0 / Q) * Q; v < a.v1; v += Q) { m++; if (reach(u, v, r.y0)) n++; } whole += n; if (n < 0.12 * m) lost.push(`${r.id} (${n} of ${m})`); }
console.log(`the walk: ${steps} steps, ${P.rooms.size} rooms, ${(whole * Q * Q).toFixed(0)} m² of floor beside the hall`); ok(!lost.length, 'rooms a body does not reach: ' + lost.join(', '));
for (const [u, v, y, what] of [[-3, 0, FL, 'the portico'], [2.5, -11, FL, 'the porch'], [12.5, 0, FL, 'the hall'], [24.5, 0, FL, 'the hall before the chancel'], [33.75, 2, CH, 'the altar'], [11, 3.5, LO, 'the balcony of the loft'], [31, 14.5, P.YARD, 'the yard behind the sacristy']]) ok(reach(u, v, y), 'a body does not reach ' + what);
if (process.argv.includes('map')) for (const y of [FL, LO]) { console.log('floor ' + y); for (let v = -15; v <= 15; v += 0.5) { let s = ''; for (let u = -14; u < 40; u += 0.25) s += reach(u, v, y) ? '.' : at(u, v, y + 1.2) ? '#' : ' '; console.log(s); } }

/* the shots: along the middle of every opening */
for (const d of P.doors) { if (d.c === 0 && d.y0 === LO) continue; let shut = 0; for (let i = 0; i <= 12; i++) { const p = d.lo + 0.02 + (d.hi - d.lo - 0.04) * i / 12; if (d.ax === 'u' ? at(p, d.c, d.y0 + 1.7) : at(d.c, p, d.y0 + 1.7)) shut++; } ok(!shut, `a door is shut: ${d.ax} ${d.lo.toFixed(1)}, ${d.c}, ${d.y0}`); }
for (const w of P.wins) { let shut = 0; for (let i = 0; i <= 12; i++) { const t = 0.02 + (w.t + 0.2) * i / 12; if (at(w.u - w.nu * t, w.v - w.nv * t, w.y0 + 0.6 * (w.y1 - w.y0))) shut++; } ok(!shut, `a window is shut: ${w.u}, ${w.v}, ${w.y0}`); const s = w.w / 2 + 0.15, q = [w.u - w.nu * 0.4 - w.nv * s, w.v - w.nv * 0.4 + w.nu * s]; ok(at(...q, w.y0 + 0.3), `no wall beside a window at ${w.u.toFixed(1)}, ${w.v.toFixed(1)}`); ok(at(w.u - w.nu * 0.4 - w.nv * (w.w / 2 - 0.08), w.v - w.nv * 0.4 + w.nu * (w.w / 2 - 0.08), w.y1 - 0.1), 'the head of a window is not round'); }
// the vaults and the dome close it: over every point of the inside there is masonry before the open air, and a roof over it
for (let u = 6.4; u < 38; u += 0.31) for (let v = -12.9; v < 13; v += 0.37) {
  if (!P.isOpen(u, v, FL + 0.6, false) || !P.voids.some(a => P.holds(a, u, v))) continue; let y = FL + 0.6, was = null; const top = P.roofAt(u, v); while (y < top && !was) { was = at(u, v, y); y += 0.1; }
  while (y < top - 0.15) { if (!at(u, v, y) && P.voids.every(a => !P.holds(a, u, v) || y < a.y0 || y > a.y1)) { if (Math.abs(Math.hypot(u - P.CU, v) - 7.2) < 0.2) break; ok(false, `open over the ceiling at ${u.toFixed(1)}, ${v.toFixed(1)}, ${y.toFixed(1)}`); break; } y += 0.1; }
  let hit = 0; for (let h = top - 0.02; h > top - 0.32; h -= 0.05) if (at(u, v, h)) hit++; if (!hit && Math.abs(Math.hypot(u - P.CU, v) - 7.2) > 0.2) { ok(false, `no roof at ${u.toFixed(1)}, ${v.toFixed(1)} under ${top.toFixed(1)}`); }
}
for (const { path } of plan.posts) for (let i = 1; i + 1 < path.length; i++) { const [p, q] = [path[i], path[i + 1]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2); for (let j = 0; j <= n; j++) { const [x, z, y] = p.map((c, k) => c + (q[k] - c) * j / n), [u, v] = lmL(F, x, z), h = floorOf(u, v, FL + y + 0.45); ok(u < P.P0 || Math.abs(h - FL - y) < 0.35, `the way up at ${u.toFixed(1)}, ${v.toFixed(1)}: the floor ${h.toFixed(2)}, the path ${(FL + y).toFixed(2)}`); ok(u < P.P0 || free(u, v, h), `the way up at ${u.toFixed(1)}, ${v.toFixed(1)}, ${h.toFixed(1)} goes through a wall`); } }

/* the game server: the same church there, the colonnades and the bell tower stop a shot; the ways of the bots */
if (!process.argv.includes('plan')) {
  const { loadWorld } = await import('./city-world.mjs'), { createBrain } = await import('../server/bots.mjs'), world = loadWorld(), W = (u, v) => lmW(F, u, v);
  const look = (a, c) => { const [p, q] = [a, c].map(([u, v, y]) => { const [x, z] = W(u, v); return [x, y, z]; }), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return world.sightPath(p, q.map((x, i) => (x - p[i]) / d), d) > d - 0.3; };
  const [cu, cv] = P.COLONNADE[3];
  for (const [a, c, free1, what] of [[[-14, 0, 4.2], [24, 0, 4.2], true, 'from the terrace to the altar'], [[-3, 9, 4], [8, 9, 4], false, 'through the wall of the porch'], [[17.3, 0, 4], [17.3, 0, 22], true, 'up into the dome'], [[17.3, 0, 4], [17.3, 0, 27], false, 'through the dome'], [[17.3, -16, 7], [17.3, -8, 7], true, 'through a window of the aisle'], [[15, -16, 7], [15, -8, 7], false, 'through the wall of the aisle'], [[12, 1, 8.2], [26, 0, 4], true, 'from the loft to the chancel'],
    [[cu - 1.5, cv, 5], [cu + 1.5, cv, 5], false, 'through a column of the colonnade'], [[P.BELL.u - 3, P.BELL.v, 4], [P.BELL.u + 3, P.BELL.v, 4], false, 'through the bell tower']]) ok(look(a, c) === free1, `a look ${what}: ${free1 ? 'stopped' : 'free'}`);
  for (const [u, v, y] of [[-3, 0, FL], [15, 0, FL], [33.75, 2, CH], [-9, 0, P.TER]]) { const h = world.floorAt(...W(u, v)); ok(Math.abs(h - y) < 0.12, `the floor at ${u}, ${v}: ${h.toFixed(2)}, in the plan ${y}`); }
  for (const [u, v, y, floor] of [[17.3, 0, 9, FL], [11, 2.8, 8.2, LO], [33.5, 0, 6, CH]]) { const [x, z] = W(u, v), n = { p: [x, y, z], v: [0.3, 1, 0.2] }; for (let t = 0; t < 6 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); ok(n.p[1] > floor - 0.1 && n.p[1] < floor + 1.4, `a grenade dropped at ${u}, ${v} lies at ${n.p[1].toFixed(2)}, the floor ${floor}`); }
  // the square: the heart and the kiosk stop a shot, over the round of the square and its walks one goes freely
  const see = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return world.sightPath([p[0], 2.6, p[1]], [(q[0] - p[0]) / d, 0, (q[1] - p[1]) / d], d) >= d - 0.05; };
  for (const [o, d, what] of [[HEART, 1.05, 'the heart'], [KIOSK, 0, 'the kiosk']]) { const x = o.x - d * Math.cos(o.a), z = o.z - d * Math.sin(o.a), n = [-Math.sin(o.a) * 3, Math.cos(o.a) * 3]; ok(!see([x + n[0], z + n[1]], [x - n[0], z - n[1]]), 'a shot goes through ' + what); }
  for (const [x, z] of [[-1325, 1093], [-1325.5, 1108], [-1320, 1124], [-1309, 1126], [-1305, 1141], [-1300, 1152], [-1284, 1160], [-1256, 1140]]) ok(world.walkable(x, z), `the paving is shut at ${x}, ${z}`);
  const brain = createBrain({ world, area: { cx: W(17, 0)[0], cz: W(17, 0)[1], r: 200 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
  for (const [a, c, most, what] of [[[-14, 0], [12.4, 0], 45, 'into the hall'], [[-14, 0], [33.75, 2], 75, 'to the altar'], [[31, 16.5], [24.5, 0], 45, 'through the sacristy'], [[-14, 0], [2.5, -11], 40, 'into the porch']]) {
    const [p, q] = [W(...a), W(...c)], way = brain.route(...p, ...q); if (!way) { ok(false, `no way for a bot ${what}`); continue; }
    let len = 0, o = p; for (const w of way) { len += Math.hypot(w[0] - o[0], w[1] - o[1]); o = w; } ok(len < most, `the way of a bot ${what} is ${len.toFixed(0)} m`); let up = 0; for (const w of way) if (!world.walkable(...w)) up++; ok(!up, `${up} points of the way ${what} are no place for a bot`);
  }
  ok(world.stairPosts().filter(q => q.bld.wh?.at === wh.at).length === plan.posts.length, 'the bots do not know the stairs');
}
console.log(bad ? `${bad} failures` : 'St Peter: ok'); process.exitCode = bad ? 1 : 0;
