/* Vienības nams opened (src/unity/plan.mjs): node tools/unity-test.mjs
   A body of the game (0.45 m round, 1.9 m tall, a step of 0.4 m) goes through the house from the street, over what the page
   puts in its way (stops) and on what it stands on (stand, over): every room must be reached. Then the shots and the looks
   by the same answers as on the server (at): through every door and window, not through the walls and the floors. */
import * as P from '../src/unity/plan.mjs';
import { lmW } from '../src/landmarks/frame.mjs';

const { F, FL } = P, plan = P.unityPlan(), wh = plan.wh(), b = { ring: plan.outer, wh }; let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('  FAIL ' + m); } }, at = (u, v, y) => wh.at(b, ...lmW(F, u, v), y);

/* the walk: a grid of a quarter of a metre over the house and 6 m round it, several floors over one another in a cell */
const Q = 0.25, U0 = -6, V0 = -22, STOPS = P.stops(), G = new Map(), k2 = (i, j) => i * 4096 + j, W0 = lmW(F, 0, 0);
const uv = (x, z) => [(x - W0[0]) * F[2] + (z - W0[1]) * F[3], -(x - W0[0]) * F[3] + (z - W0[1]) * F[2]];
const S = STOPS.map(([ax, az, bx, bz, r, top, bot]) => [...uv(ax, az), ...uv(bx, bz), r, top, bot]);
for (const s of S) { const m = 0.5 + s[4]; for (let i = Math.floor(Math.min(s[0], s[2]) - m); i <= Math.floor(Math.max(s[0], s[2]) + m); i++) for (let j = Math.floor(Math.min(s[1], s[3]) - m); j <= Math.floor(Math.max(s[1], s[3]) + m); j++) { const k = k2(i + 100, j + 100); let l = G.get(k); if (!l) G.set(k, l = []); l.push(s); } }
const R = 0.45, STEP = 0.4, street = (u, v) => (P.indoors(u, v) && !(u > 62 && u < 66 && v > 30) ? -9 : 0.15 + 0.85 * Math.max(0, Math.min(1, u / 80)));
const TREADS = P.treads.map(t => { const us = t.ring.map(p => p[0]), vs = t.ring.map(p => p[1]); return { y: t.y, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }; });
const treadAt = (u, v, lim) => { let y = -9; for (const t of TREADS) if (t.y <= lim && t.y > y && u >= t.u0 && u <= t.u1 && v >= t.v0 && v <= t.v1) y = t.y; const f = P.FRONT; if (u > f.u0 && u < 0 && v > f.v0 && v < f.v1) { const s = Math.min(f.n, Math.floor((u - f.u0) / f.run) + 1) * f.rise; if (s <= lim) y = Math.max(y, s); } return y; };
function floorOf(u, v, lim) { const [x, z] = lmW(F, u, v); return Math.max(street(u, v), treadAt(u, v, lim), wh.stand(x, z, lim)); }
function free(u, v, y) {
  for (const s of G.get(k2(Math.floor(u) + 100, Math.floor(v) + 100)) || []) { if (y >= s[5] - 0.05 || y + 1.9 <= s[6]) continue; const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((u - s[0]) * dx + (v - s[1]) * dz) / l)) : 0; if (Math.hypot(u - s[0] - dx * t, v - s[1] - dz * t) < R + s[4] - 0.02) return false; }
  return !P.indoors(u, v) || wh.over(...lmW(F, u, v), y) >= y + 1.85;
}
const seen = new Map(), queue = [[-5, 10, 0.15]], cellsOf = new Map(); let steps = 0;
while (queue.length) {
  const [u, v, y] = queue.pop(); steps++;
  for (const [du, dv] of [[Q, 0], [-Q, 0], [0, Q], [0, -Q]]) {
    const a = u + du, c = v + dv; if (a < U0 || a > 94 || c < V0 || c > 51) continue; const h = floorOf(a, c, y + STEP); if (h < y - 1.2 && h < -5) continue;
    const key = k2(Math.round((a - U0) / Q), Math.round((c - V0) / Q)), l = seen.get(key) || []; if (l.some(q => Math.abs(q - h) < 0.35) || !free(a, c, y) || !free(a, c, h)) continue;
    l.push(h); seen.set(key, l); queue.push([a, c, h]);
  }
}
const reach = (u, v, y) => (seen.get(k2(Math.round((u - U0) / Q), Math.round((v - V0) / Q))) || []).some(h => h > y - 0.6 && h < y + 1.2);
const lost = []; let whole = 0;
for (const r of P.rooms.values()) { let n = 0, m = 0; for (const a of r.parts) for (let u = Math.ceil(a.u0 / Q) * Q; u < a.u1; u += Q) for (let v = Math.ceil(a.v0 / Q) * Q; v < a.v1; v += Q) if (P.holds(a, u, v)) { m++; if (reach(u, v, r.y0)) n++; } whole += n; if (n < 0.12 * m) lost.push(`${r.id} (${n} of ${m})`); }
console.log(`the walk: ${steps} steps, ${P.rooms.size} rooms, ${(whole * Q * Q).toFixed(0)} m² of floor`); ok(!lost.length, 'rooms a body does not reach: ' + lost.join(', '));
ok(reach(66, 16, 1), 'the courtyard'); ok(reach(64, 38, 0.8), 'the gateway');
if (process.argv.includes('map')) for (const y of [FL[0], FL[1], FL[2], FL[3]]) { console.log('floor ' + y); for (let v = -17; v < 46; v += 0.75) { let s = ''; for (let u = 0; u < 88; u += 0.5) s += reach(Math.round(u * 4) / 4, Math.round(v * 4) / 4, y) ? '.' : at(u, v, y + 1.2) ? '#' : ' '; console.log(s); } }

/* the shots: along the middle of every opening, from half a metre before it to half a metre behind */
for (const d of P.doors) { const n = 12, y = d.y0 + 1.7; let shut = 0; for (let i = 0; i <= n; i++) { const p = d.lo + 0.02 + (d.hi - d.lo - 0.04) * i / n; if (d.ax === 'u' ? at(p, d.c, y) : at(d.c, p, y)) shut++; } ok(!shut, `a door is shut: ${d.ax} ${d.lo.toFixed(1)}, ${d.c}, ${d.y0}`); }
for (const w of P.wins) { if (!w.room) { ok(at(w.u - w.nu * 0.3, w.v - w.nv * 0.3, (w.y0 + w.y1) / 2), 'a blind window lets a shot in'); continue; } let shut = 0; for (let i = 0; i <= 12; i++) { const t = 0.02 + (w.t + 0.3) * i / 12; if (at(w.u - w.nu * t, w.v - w.nv * t, w.y0 + 0.7 * (w.y1 - w.y0))) shut++; } ok(!shut, `a window is shut: ${w.u}, ${w.v}, ${w.y0} (${w.room})`); }
// a wall stops: beside every window, under every floor
for (const w of P.wins) if (w.room && w.ax) { const s = w.w / 2 + 0.12, q = [w.u - w.nu * 0.3 - w.nv * s, w.v - w.nv * 0.3 + w.nu * s]; ok(at(...q, w.y0 + 0.3) || P.isOpen(...q, w.y0 + 0.3), `no wall beside a window at ${w.u}, ${w.v}`); }
for (const r of P.rooms.values()) for (const a of r.parts) { const u = (a.u0 + a.u1) / 2, v = (a.v0 + a.v1) / 2; if (!P.holds(a, u, v)) continue; ok(at(u, v, a.y0 - 0.1), 'no floor under ' + r.id); ok(P.roofAt(u, v) < a.y1 + 0.1 || at(u, v, a.y1 + 0.1), 'no ceiling over ' + r.id); ok(P.roofAt(u, v) > a.y1 + 0.15, 'no roof over ' + r.id); }
// a room is closed: just behind its walls is masonry or another void of the plan, never the open air over a roof
for (const r of P.rooms.values()) { let gap = null; for (const a of r.parts) for (const [p, q, n] of P.edges(a.ring)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0.1; s < L; s += 0.5) for (let y = a.y0 + 0.1; y < a.y1; y += 0.3) { const u = p[0] + (q[0] - p[0]) * s / L + n[0] * 0.03, v = p[1] + (q[1] - p[1]) * s / L + n[1] * 0.03; if (P.isOpen(u, v, y) && !P.voids.some(o => y > o.y0 - 0.02 && y < o.y1 + 0.02 && P.holds(o, u, v))) gap ||= [u, v, y].map(x => +x.toFixed(2)); } } ok(!gap, `the sky shows through a wall of ${r.id} at ${gap}`); }
// the way up of a bot at a window: a body goes along it, the floor is where the path says
for (const { path } of plan.posts) for (let i = 1; i + 1 < path.length; i++) { const [p, q] = [path[i], path[i + 1]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2); for (let j = 0; j <= n; j++) { const [x, z, y] = p.map((c, k) => c + (q[k] - c) * j / n), [u, v] = uv(x, z), h = Math.max(...[-0.02, 0.02].map(e => floorOf(u + e, v, FL[0] + y + 0.45))); ok(Math.abs(h - FL[0] - y) < 0.3, `the way up at ${u.toFixed(1)}, ${v.toFixed(1)}: the floor ${h.toFixed(2)}, the path ${(FL[0] + y).toFixed(2)}`); ok(!P.indoors(u, v) || !at(u, v, h + 1) && !at(u, v, h + 1.7), `the way up is shut at ${u.toFixed(1)}, ${v.toFixed(1)}, ${h.toFixed(1)}`); } }

/* the game server: the same house there; the ways of the bots from the street into it and out into the courtyard */
if (!process.argv.includes('plan')) {
  const { loadWorld } = await import('./city-world.mjs'), { createBrain } = await import('../server/bots.mjs'), world = loadWorld(), W = (u, v) => lmW(F, u, v);
  const look = (a, b) => { const [p, q] = [a, b].map(([u, v, y]) => { const [x, z] = W(u, v); return [x, y, z]; }), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return world.sightPath(p, q.map((c, i) => (c - p[i]) / d), d) > d - 0.3; };
  for (const [a, b, free, what] of [[[-3, 14.65, 2.8], [20, 14.65, 2.8], true, 'from the portico into the theatre'], [[-3, 12.9, 2.8], [6, 12.9, 2.8], false, 'through the wall of the portico'], [[20, 15, 3], [46, 15, 4], true, 'from the hall to the stage'], [[17.4, 14.5, 7.8], [36, 15, 3], true, 'from the balcony to the forestage'], [[20, 15, 3], [20, 15, 13], true, 'up under the ceiling of the hall'], [[82, 25, 3], [82, 25, 6], false, 'through a floor'], [[54.87, -22, 9], [54.87, -10, 9], true, 'in through a window of the concert hall'], [[64, 50, 2], [64, 20, 2], true, 'through the gateway']]) ok(look(a, b) === free, `a look ${what}`);
  for (const [u, v, y] of [[8, 20, FL[0]], [60, -12, FL[0]], [82, 26.5, FL[0]], [66, 16, 1]]) { const h = world.floorAt(...W(u, v)); ok(Math.abs(h - y) < 0.12, `the floor at ${u}, ${v}: ${h.toFixed(2)}, in the plan ${y}`); }
  // a grenade stays on the floor it was thrown on
  for (const [u, v, y, floor] of [[8, 15, 2.5, FL[0]], [60, -12, 7, FL[1]], [82, 27, 10, FL[2]], [14, 14.6, 8, P.TH[1]]]) { const [x, z] = W(u, v), n = { p: [x, y, z], v: [1.5, 1, 1] }; for (let t = 0; t < 6 && !n.rest; t += 1 / 60) world.stepNade(n, 1 / 60, 9.8, null); ok(Math.abs(n.p[1] - floor) < 0.35, `a grenade dropped at ${u}, ${v} lies at ${n.p[1].toFixed(2)}, the floor ${floor}`); }
  const brain = createBrain({ world, area: { cx: W(44, 14)[0], cz: W(44, 14)[1], r: 400 }, players: new Map(), items: new Map(), now: () => 0, WEAPONS: [], R: {}, spares: () => false });
  for (const [a, b, most, what] of [[[-14, 14.65], [8, 14.65], 40, 'into the foyer'], [[-14, 14.65], [20, 15], 60, 'into the theatre'], [[51.6, -24], [53, 0], 45, 'through the shop into the corridor'], [[64, 52], [66, 14], 60, 'into the courtyard'], [[24, -8], [40, -6.4], 40, 'into the foyer of the concert hall'], [[92, 26.4], [82, 26.4], 30, 'into the reading room']]) {
    const [p, q] = [W(...a), W(...b)], way = brain.route(...p, ...q); if (!way) { ok(false, `no way for a bot ${what}`); continue; }
    let len = 0, o = p; for (const w of way) { len += Math.hypot(w[0] - o[0], w[1] - o[1]); o = w; } ok(len < most, `the way of a bot ${what} is ${len.toFixed(0)} m`);
    let up = 0; for (const w of way) if (!world.walkable(...w)) up++; ok(!up, `${up} points of the way ${what} are no place for a bot`);
  }
  ok(world.stairPosts().filter(q => q.bld.wh?.at === wh.at).length === plan.posts.length, 'the bots do not know the stairs');
}
console.log(bad ? `${bad} failures` : 'Vienības nams: ok'); process.exitCode = bad ? 1 : 0;
