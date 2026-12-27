/* The bots of the game server against the walls of the city, and the guard of the fortress (docs/game.md «Боты»). Run by npm test.

   Every step of 64 bots is judged by a test of its own: does the line from where a bot stood to where it stands cross a
   wall, a fence or a thing of a yard? They are pushed about on top of it, as grenades push them. Until 27.12.2026 a game
   judged their steps by the physics of the bullets (world.own() gave its walkable in place of the city's): 240 passages
   through walls a minute. */
import fs from 'node:fs';
import { BOT_HUBS, MUSKET } from '../server/combat.mjs';
import { GUARD } from '../server/garrison.mjs';
import { createGame } from '../server/game.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';

let passed = 0, failed = 0;
const ok = (name, cond, more = '') => { if (cond) passed++; else { failed++; console.log(`  FAIL ${name} ${more}`); } };
const random = Math.random; let seed = 7;
Math.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const W = loadWorld(), O = loadBuildingPlans().obstacles, posts = W.garrison.posts;
const P = JSON.parse(fs.readFileSync(new URL('../server/page-walls.json', import.meta.url))), page = new SegGrid(20);   // the walls only the page has (tools/page-walls.mjs)
for (let k = 0; k < P.length; k += 5) if (Math.hypot(P[k + 2] - P[k], P[k + 3] - P[k + 1]) > 30) page.add(P[k] / 100, P[k + 1] / 100, P[k + 2] / 100, P[k + 3] / 100, 0, 0);
ok('the walls of the page are there', page.s.length / 6 > 2500, page.s.length / 6);
let clock = 1e9;
const g = createGame({ world: W, hubs: BOT_HUBS, level: 'normal', now: () => clock, name: 'walls' });
const bots = () => [...g.players.values()].filter(p => p.bot), guards = () => bots().filter(p => p.bot.guard);
const join = (name, x = -1487, z = 1263) => { const h = g.attach({ send() {}, close() {} }); h.message(JSON.stringify({ t: 'join', name, x, z, yaw: 0 })); return h; };
const crosses = (a, b, c, d, e, f, m, n) => { const x = c - a, z = d - b, u = m - e, v = n - f, den = x * v - z * u; if (Math.abs(den) < 1e-12) return false; const t = ((e - a) * v - (f - b) * u) / den, s = ((e - a) * z - (f - b) * x) / den; return t >= 0 && t <= 1 && s >= 0 && s <= 1; };
function through(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0); let what = '';
  for (let i = 1, n = Math.max(1, Math.ceil(d / 0.05)); i <= n && !what; i++) if (W.buildingAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) what = 'a house';
  if (!what && W.wallCross(x0, z0, x1, z1)) what = 'a wall';
  for (const [G, name] of [[O.fences, 'a fence'], [page, 'a wall of the page']]) if (!what) G.near((x0 + x1) / 2, (z0 + z1) / 2, d, i => { const s = G.s, o = i * 6; if ((s[o] !== s[o + 2] || s[o + 1] !== s[o + 3]) && crosses(x0, z0, x1, z1, s[o], s[o + 1], s[o + 2], s[o + 3])) what = name; });
  if (!what) O.yard.near(x1, z1, 2, (i, e) => { if (e < O.yard.s[i * 6 + 4]) what = 'a thing of a yard'; });
  return what;
}
const at = new Map(), bad = []; let metres = 0;
function step(seconds, push = false) {
  for (let n = 0; n < seconds * 20; n++) {
    clock += 50;
    if (push && n % 40 === 0) for (const b of bots()) if (b.alive && Math.random() < 0.05) { const a = Math.random() * 6.283, v = 4 + Math.random() * 6; b.bot.kx += Math.cos(a) * v; b.bot.kz += Math.sin(a) * v; b.bot.vy = (b.bot.vy || 0) + 2; }
    g.stepBots(0.05); g.stepBullets(); g.stepNades();
    for (const b of bots()) {
      const was = at.get(b.id), climbs = !!(b.bot.lad && b.bot.lad.ph !== 'go'); if (!b.alive) { at.delete(b.id); continue; } at.set(b.id, [b.x, b.z, climbs]);
      if (!was || climbs || was[2]) continue;
      const d = Math.hypot(b.x - was[0], b.z - was[1]); if (d < 1e-6 || d > 1.6) continue;   // farther: he appeared anew
      metres += d; const what = through(was[0], was[1], b.x, b.z); if (what) bad.push(`${what} at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
    }
  }
}

/* ---------- the walls ---------- */
while (g.warmBots(50));
g.setBotTarget(64);
const near = bots().filter(b => !b.bot.guard && !b.bot.lad)[5], person = join('Человек'), H = person.player;
H.x = near.x + 8; H.z = near.z; H.y = W.floorAt(H.x, H.z) + 1.7; H.protectUntil = 1e15;   // somebody to wake them up; he cannot be hurt
step(30, true); step(6);
ok('no bot steps through a wall', !bad.length, `${bad.length} times: ${bad.slice(0, 5).join('; ')}`);
ok('the bots walk', metres > 1500, `${metres.toFixed(0)} m in 36 s`);

/* ---------- the guard of the fortress ---------- */
const onPost = () => guards().filter(p => p.bot.guard.k === 'post' && Math.hypot(posts[p.bot.guard.i].x - p.x, posts[p.bot.guard.i].z - p.z) < 1).length;
ok('a full guard', guards().length === GUARD.max, guards().length);
ok('two at each of the four gates', posts.length === 8 && [0, 1, 2, 3].every(k => posts.filter(p => p.gate === k).length === 2));
ok('they stand on their posts', onPost() >= 7, onPost());
ok('soldiers with a musket and nothing else', guards().every(p => p.char === 'guard' && p.musket && p.wep === MUSKET.w && p.mag.every((n, w) => (w === MUSKET.w ? n <= 1 : !n)) && !p.nades && !p.napalms));
ok('nobody else is one', bots().every(p => !!p.bot.guard === (p.char === 'guard') && !!p.bot.guard === !!p.musket));

// players push out the others, never a guard: neither by joining nor by appearing beside him
const names = () => guards().map(p => p.id).sort().join(), first = names(), crowd = [];
for (let i = 0; i < 57; i++) crowd.push(join('Игрок' + i, posts[i % 8].x + 6, posts[i % 8].z + 6));
ok('58 players: the guard is the same', names() === first, `${guards().length} left`);
ok('58 players: only the guard is left of the bots', bots().length === GUARD.max, bots().length);
ok('they were not moved from their posts', onPost() >= 7, onPost());
crowd.forEach(h => h.close());
ok('the players are gone: 64 again', g.players.size === 64, g.players.size);

// one who falls comes back later than the others, to his post
const fallen = guards().find(p => p.bot.guard.k === 'post'); fallen.alive = false; fallen.diedAt = clock;
fallen.diedAt -= GUARD.backMs - 1000; step(1); ok('a fallen guard is away for a while', !fallen.alive);
step(9); ok('and is back in the fortress', fallen.alive && Math.hypot(fallen.x - W.garrison.area.cx, fallen.z - W.garrison.area.cz) < W.garrison.area.r);

g.stop(); Math.random = random;
console.log(`bot walls: ${passed} passed, ${failed} failed (${metres.toFixed(0)} m walked)`);
if (failed) process.exitCode = 1;
