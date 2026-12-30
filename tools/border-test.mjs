/* The quarantine round the city (src/landmarks/border-plan.mjs, border-posts.mjs, border-line.mjs, server/border.mjs), no
   browser needed: node tools/border-test.mjs (npm test runs it). On the server's own model of the city:
   1. the line: one closed ring, shut everywhere by the fence, a post or the boom on the water; nothing of it in a house;
   2. the way: at every manned post the lanes between the blocks take a bus and a man passes on foot;
   3. the wood keeps off the roads, the posts and the city;
   4. the bots: open ground before the line, none behind it, on every side;
   5. the drones of the quarantine by the test clock: the warning, the swarm, its dives; the way back, the short memory, the
      spawn protection, a house, a swarm shot down; along the whole line; beside the raid of «Горячие небеса». */
import { ROAD_W } from '../src/world/road-widths.mjs';
import { EDGE, MAIN, POSTS, RING, WALKWAY, beyond, borderWorld, fencePieces, floats, forest, gaps } from '../src/landmarks/border-plan.mjs';
import { LIGHT, OPEN, SHUTS } from '../src/landmarks/border-posts.mjs';
import { BORDER } from '../server/border.mjs';
import { DRONES, W_EDGE } from '../server/combat.mjs';
import { createGame } from '../server/game.mjs';
import { readFileSync } from 'node:fs';
import { loadWorld } from './city-world.mjs';

let fail = 0;
const ok = (c, name, extra = '') => { console.log((c ? '  ok   ' : '  FAIL ') + name + (c || extra === '' ? '' : ' — ' + extra)); if (!c) fail++; };
const few = l => l.length + ': ' + l.slice(0, 6).join('; '), P = (x, z) => `${x.toFixed(0)}, ${z.toFixed(0)}`, name = p => `${p.kind} ${P(...p.O)}`;
const world = loadWorld(new URL('..', import.meta.url).pathname), FENCE = fencePieces(), WATER = floats(), T = forest(() => false);
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const walk = (a, b, step, f) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let i = 0; i < n; i++) f(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); };
const inHouse = (x, z) => { const b = world.buildingAt(x, z); return b && !b.prop && !b.canopy; };
const grid = (list, size, put) => { const m = new Map(); for (const o of list) for (const k of put(o)) (m.get(k) || m.set(k, []).get(k)).push(o); return m; }, cell = (x, z, c) => Math.floor(x / c) * 1e4 + Math.floor(z / c);
const spread = c => ([ax, az, bx, bz]) => { const out = new Set(); walk([ax, az], [bx, bz], 2, (x, z) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) out.add(cell(x + i * c, z + j * c, c)); }); return out; };

// 1. the line
{
  let len = 0; const open = [], house = [], G = grid(FENCE, 8, spread(8)), holes = [], W = grid(WATER.flatMap(l => l.slice(1).map((b, i) => [...l[i], ...b])), 8, spread(8));
  const shut = (x, z) => (G.get(cell(x, z, 8)) || []).some(p => segD(x, z, ...p) < 0.12) || (W.get(cell(x, z, 8)) || []).some(p => segD(x, z, ...p) < 1.5);
  for (let i = 0; i < RING.length; i++) { const a = RING[i], b = RING[(i + 1) % RING.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); walk(a, b, 0.5, (x, z) => {
    if (shut(x, z)) return; const p = POSTS.find(p => { const [u, v] = p.uv(x, z); return Math.abs(u) < 0.2 && gaps(p).some(([v0, v1]) => v > v0 - 0.6 && v < v1 + 0.6); }); if (!p) open.push(P(x, z)); }); }
  ok(len > 27000 && len < 30000 && RING.every(([x, z]) => { const d = EDGE - Math.max(Math.abs(x), Math.abs(z)); return d > 20 && d < 125; }), `the line: ${(len / 1000).toFixed(1)} km round the city, near the edge of the map`);
  ok(!open.length, `it is shut all the way: fence ${(FENCE.reduce((n, [a, b, c, d]) => n + Math.hypot(c - a, d - b), 0) / 1000).toFixed(1)} km, ${POSTS.length} posts, ${WATER.length} booms on water`, few(open));
  // what stands across a street that is shut leaves no way for a car (a gap of 1.7 m): the outlines on the line
  for (const p of POSTS) if (!p.boom) for (const [v0, v1] of gaps(p)) { let free = 0; for (let v = v0; v <= v1; v += 0.1) { const hit = p.things.some(o => { if (LIGHT.has(o.k)) return false; for (let u = -1.6; u <= 4.6; u += 0.2) { const c = Math.cos(o.turn), s = Math.sin(o.turn), du = u - o.u, dv = v - o.v; if (Math.abs(du * c + dv * s) < o.a + 0.1 && Math.abs(dv * c - du * s) < o.b + 0.1) return true; } return false; }); free = hit ? 0 : free + 0.1; if (free > 1.7) { holes.push(name(p)); break; } } }
  ok(!holes.length, 'no car gets through a street that is shut', few([...new Set(holes)]));
  for (const p of FENCE) walk([p[0], p[1]], [p[2], p[3]], 0.4, (x, z) => { if (inHouse(x, z)) house.push(P(x, z)); });
  for (const p of POSTS) for (const o of p.things) for (const s of [-1, 0, 1]) for (const t of [-1, 0, 1]) { if (OPEN.has(o.k) && !t) continue; const a = o.a * s, b = o.b * t, c = Math.cos(o.turn), n = Math.sin(o.turn), q = p.at(o.u + a * c - b * n, o.v + a * n + b * c); if (inHouse(...q)) house.push(`${name(p)} ${o.k}`); }
  ok(!house.length, 'nothing of it stands in a house', few([...new Set(house)]));
  const kinds = new Set(POSTS.map(p => p.kind)); ok(['main', 'army', 'cont', 'med', 'police', 'small', 'rail', 'live', ...SHUTS].every(k => kinds.has(k)), `${kinds.size} kinds of posts, each somewhere on the map`, [...kinds].join(' '));
}
// 2. the way through the manned posts
{
  const bus = [], foot = [], hit = (p, u, v, r) => p.things.find(o => { if (LIGHT.has(o.k) || o.k === 'arch') return false; const c = Math.cos(o.turn), s = Math.sin(o.turn), du = u - o.u, dv = v - o.v; return Math.abs(du * c + dv * s) < o.a + r && Math.abs(dv * c - du * s) < o.b + r; });
  for (const p of POSTS) if (p.boom) {
    for (const s of [-1, 1]) for (let u = -72; u <= 45; u += 0.5) { const o = hit(p, u, s * p.e / 2, 1.3); if (o) { bus.push(`${name(p)}: ${o.k} at ${o.u}, ${o.v.toFixed(1)}`); break; } }
    if (![-1, 1].some(s => { for (let v = 0; v < p.e + 5; v += 0.1) { let q = true; for (let u = -1; u <= 1 && q; u += 0.25) q = !hit(p, u, s * v, 0.35); if (q && v > p.boom.post) return true; } return false; })) foot.push(name(p));
  }
  ok(!bus.length, 'at every manned post a bus drives down the middle of both lanes', few(bus)); ok(!foot.length, 'and beside the boom there is a gap for people on foot', few(foot));
  let free = true; for (let u = -20; u <= 45; u += 0.5) if (hit(MAIN, u, WALKWAY[0], 0.6)) free = u; ok(free === true, 'the footpath of 18. novembra iela is free', free);
}
// 3. the wood
{
  const w = {}; new Function('window', readFileSync(new URL('../trunks.js', import.meta.url), 'utf8'))(w); new Function('window', readFileSync(new URL('../citydata.js', import.meta.url), 'utf8'))(w);
  const near = T.filter(([x, z]) => beyond(x, z) < 1), inPost = T.filter(([x, z]) => POSTS.some(p => { if (Math.abs(x - p.O[0]) > 60 || Math.abs(z - p.O[1]) > 60) return false; const [u, v] = p.uv(x, z); return p.things.some(o => Math.hypot(u - o.u, v - o.v) < Math.min(o.a, o.b)); }));
  ok(T.length > 20000 && !near.length && !inPost.length, 'the wood stands behind the line all round and keeps off the posts', `${T.length}, ${near.length}, ${inPost.length}`);
  // the trunks as the page left them (trunks.js): behind the line none on a street
  const roads = []; for (const [cls, , d] of w.CITY.l) if (cls <= 4) { let x = 0, z = 0, q = null; for (let i = 0; i + 1 < d.length; i += 2) { x += d[i]; z += d[i + 1]; const c = [x / 10, z / 10]; if (q && Math.max(Math.abs(x), Math.abs(z)) > (EDGE - 130) * 10) roads.push([...q, ...c, ROAD_W[cls] / 2]); q = c; } }
  const G = grid(roads, 20, spread(20)), S = w.TRUNKS, bad = []; let n = 0;
  for (let i = 0; i < S.length; i += 3) { const x = S[i] / 10, z = S[i + 1] / 10; if (!(beyond(x, z) > 1)) continue; n++; if ((G.get(cell(x, z, 20)) || []).some(r => segD(x, z, r[0], r[1], r[2], r[3]) < r[4])) bad.push(P(x, z)); }
  ok(n > 12000 && !bad.length, `${n} trunks behind the line, none on a street`, few(bad));
}
// 4. the bots
{
  const far = [], shut = []; for (const [x, z] of RING.flatMap((a, i) => { const b = RING[(i + 1) % RING.length], out = []; walk(a, b, 12, (x, z) => out.push([x, z])); return out; })) for (const d of [2, 8, 20]) { const n = [[d, 0], [-d, 0], [0, d], [0, -d]].map(([a, b]) => [x + a, z + b]).find(q => beyond(...q) > d * 0.7); if (n && world.walkable(...n)) far.push(P(...n)); }
  ok(!far.length, 'behind the line there is no way for a bot, on no side', few(far));
  for (const p of POSTS) if (p.boom) for (const u of [-8, -11]) if (!world.walkable(...p.at(u, p.e / 2))) shut.push(`${name(p)} at ${u}`);
  ok(!shut.length, 'before it they walk between the blocks of every manned post', few(shut));
}
// 5. the drones of the quarantine
{
  let clock = 1e6; const g = createGame({ world, now: () => clock, name: 'border' });
  const out = [], conn = { send: s => out.push(JSON.parse(s)), close() {} }; conn.handle = g.attach(conn);
  conn.handle.message(JSON.stringify({ t: 'join', name: 'Tester', x: 3440, z: -1090, yaw: 0 })); const p = conn.handle.player, air = g.raid.drones;
  const to = (x, z) => { p.x = x; p.z = z; p.y = world.floorAt(x, z) + 1.7; }, put = (u, v, q = MAIN) => to(...q.at(u, v)), got = t => out.filter(m => m.t === t);
  const run = (ms, until) => { for (let t = 0; t < ms; t += 50) { clock += 50; g.stepDrones(); if (!(clock % 200)) g.stepBorder(); if (until?.()) return t + 50; } return ms; };
  const fresh = (x, z) => { to(0, 0); run(400); air.clear(); p.edge = null; if (!p.alive) g.spawn(p); p.hp = 100; p.protectUntil = 0; to(x, z); out.length = 0; };
  const guards = () => [...air.values()].filter(d => d.duty), dead = () => !p.alive;
  fresh(...MAIN.at(-10, 2)); run(4000); ok(!got('border').length && !air.size && p.hp === 100, 'before the line nothing happens');
  put(6, 2); run(200); ok(got('border')[0]?.on === true && Math.abs(got('border')[0].left - BORDER.warnMs) <= 200, 'over the line: a warning', JSON.stringify(got('border')));
  run(BORDER.warnMs - BORDER.leadMs + 400); const first = guards(); ok(first.length === BORDER.swarm && first.every(d => beyond(d.x, d.z) > 60), 'before the time is out the swarm sets out from behind the line', first.length);
  run(BORDER.leadMs - 800); ok(p.hp === 100 && !got('dboom').length && guards().every(d => d.mode !== 'dive') && guards().some(d => Math.hypot(d.x - p.x, d.z - p.z) < 130), 'they come up to him, none dives yet');
  const t1 = run(6000, () => p.hp < 100); ok(p.alive && got('hurt')[0]?.edge === 1 && p.hp > 0, 'the first blast hurts', `${t1} ms, ${p.hp}`);
  const n1 = got('dboom').length; put(-4, 2); run(3000); ok(got('border').at(-1).on === false && got('dboom').length === n1 && guards().every(d => d.mode !== 'dive'), 'back over the line they let him go');
  p.hp = 100; put(6, 2); run(BORDER.leadMs, () => p.hp < 100); ok(p.hp < 100, 'who comes back at once is not warned anew', p.hp);
  run(9000, dead); const k = got('kill')[0]; ok(!p.alive && k?.w === W_EDGE && k.killer === k.victim && p.kills === 0, 'they kill, by nobody', JSON.stringify(k));
  run(400); ok(got('border').at(-1).on === false, 'and the warning is over'); run(BORDER.hold + 27000); ok(!air.size, 'they wait a little and fly home', air.size);
  fresh(...MAIN.at(6, 2)); p.protectUntil = clock + 20000; run(18000); ok(p.hp === 100 && !got('dboom').length, 'nobody is struck under the protection of the spawn');
  // the swarm shot down: a larger one follows, no coins for it
  fresh(...MAIN.at(6, 2)); run(BORDER.warnMs - 600); const c0 = p.coins; let shot = 0; for (const d of guards()) if (g.raid.shot(d, [d.x, d.y, d.z], p)) shot++;
  ok(shot === BORDER.swarm && !guards().length && p.coins === c0 && !g.raid.raid, 'the swarm can be shot down, for no coins', shot);
  run(BORDER.gapMs + 1000, () => guards().length); ok(guards().length === BORDER.swarm + BORDER.more, 'then a larger one comes', guards().length);
  // everywhere: every manned post, the line all round
  const slow = [], deadly = (x, z, name) => { fresh(x, z); const ms = run(25000, dead); if (p.alive || ms > 20000) slow.push(`${name} ${ms} ms ${p.hp}`); };
  let places = 0; for (const q of POSTS) if (q.tower) { places++; deadly(...q.at(8, q.e / 2), name(q)); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), q = [3482 * Math.cos(a) / m, 3482 * Math.sin(a) / m]; if (beyond(...q) > 2) { places++; deadly(...q, P(...q)); } }
  ok(places > 45 && !slow.length, `over the line at ${places} places round the city nobody lasts 20 s`, few(slow));
  // a house behind the line is no shelter
  const rooms = []; for (let x = -3496; x <= 3496 && rooms.length < 6; x += 8) for (let z = -3496; z <= 3496; z += 8) { if (!(beyond(x, z) > 3) || world.roofOver(x, z) == null || world.buildingAt(x, z) || rooms.some(r => Math.hypot(r[0] - x, r[1] - z) < 300)) continue; rooms.push([x, z]); }
  slow.length = 0; for (const q of rooms) { fresh(...q); run(60000, dead); if (p.alive) slow.push(P(...q) + ' ' + p.hp); } ok(rooms.length > 3 && !slow.length, `nor in ${rooms.length} houses there`, few(slow));
  // beside the raid: its end does not send them home, they are not among its numbers
  fresh(...MAIN.at(-200, 2)); g.dronesStart('waves'); run(DRONES.warnMs + 2000, () => g.raid.raid?.launched); put(6, 2); run(BORDER.warnMs - 400);
  const r = g.raid.pub(); ok(guards().length === BORDER.swarm && r.air === air.size - BORDER.swarm, 'in a raid they are counted apart', JSON.stringify([r.air, air.size]));
  g.dronesStop(); run(200); ok(guards().every(d => d.mode !== 'leave') && [...air.values()].every(d => d.duty || d.mode === 'leave'), 'and its end does not send them home'); g.stop();
}
console.log(fail ? `border-test: ${fail} failed` : 'border-test: all passed'); process.exitCode = fail ? 1 : 0;
