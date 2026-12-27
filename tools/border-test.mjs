/* The quarantine post at the edge of the city (src/landmarks/border-plan.mjs, server/border.mjs), no browser needed:
   node tools/border-test.mjs (npm test runs it). On the server's own model of the city:
   1. the way: the lanes between the blocks take a bus, a man passes the line on the road and on the footpath, nothing of the
      post stands in a house, the wood keeps off the road, the footpath and the fence;
   2. the bots: open ground before the line, none behind it;
   3. the marksman by the test clock: the warning, the shot past him, three hits; the way back, the short memory, the bots,
      the spawn protection. */
import { THINGS, bdAt, bdUV, beyond, fencePieces, forest } from '../src/landmarks/border-plan.mjs';
import { BORDER } from '../server/border.mjs';
import { W_SNIPER } from '../server/combat.mjs';
import { createGame } from '../server/game.mjs';
import { loadWorld } from './city-world.mjs';

let fail = 0;
const ok = (c, name, extra = '') => { console.log((c ? '  ok   ' : '  FAIL ') + name + (c || extra === '' ? '' : ' — ' + extra)); if (!c) fail++; };
const world = loadWorld(new URL('..', import.meta.url).pathname);

// 1. the way
const boxes = THINGS.map(([k, u, v, a, b]) => ({ k, u, v, a, b }));
const free = (u, v, r) => boxes.every(o => Math.abs(u - o.u) > o.a + r || Math.abs(v - o.v) > o.b + r);
{
  let bus = true; for (let u = -70; u <= 45; u += 0.5) for (const v of [-2.75, 2.75]) if (!free(u, v, 1.35)) bus = `${u}, ${v}`;
  ok(bus === true, 'a bus drives down the middle of both lanes, 7 cm to spare and more', bus);
  let foot = true; for (let u = -20; u <= 45; u += 0.5) if (!free(u, -14.4, 0.6)) foot = u;
  ok(foot === true, 'the footpath is free', foot);
  ok([-6, 6].every(s => free(0, s * 0.96, 0.45)), 'between the boom and the block a man goes through');
  const seg = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3); return Array.from({ length: n + 1 }, (_, i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n]); };
  ok(fencePieces().every(p => seg(...p).every(q => { const [u, v] = bdUV(...q); return Math.abs(u) > 3 || Math.abs(v) > 7.9 && Math.abs(v + 14.4) > 1.2; })), 'the fence is open over the road and the footpath');
  const inHouse = q => { const b = world.buildingAt(...q); return b && !b.prop && !b.canopy; };
  ok(!fencePieces().some(p => seg(...p).some(inHouse)) && !boxes.some(o => inHouse(bdAt(o.u, o.v))), 'nothing of it stands in a house');
  const T = forest(), bad = T.filter(([x, z]) => { const [u, v] = bdUV(x, z); return beyond(x, z) < 1 && beyond(x, z) > -Infinity || Math.abs(v) < 9 && u > -110 && u < 140 || Math.abs(v + 14.4) < 2.5 && u > -20 && u < 140; });
  ok(T.length > 700 && !bad.length, `the wood: ${T.length} trees and shrubs, none on the road, the footpath or before the line`, bad.length);
}
// 2. the bots
{
  const near = [], far = []; for (let z = -1290; z < -960; z += 5) for (let x = 3440; x < 3500; x += 3) (beyond(x, z) > 0 ? far : near).push(world.walkable(x, z));
  ok(!far.some(Boolean), 'behind the line there is no way for a bot'); ok(near.filter(Boolean).length > near.length / 2, 'before it there is', near.filter(Boolean).length + ' of ' + near.length);
  ok(world.walkable(...bdAt(-8, 2.75)) && world.walkable(...bdAt(-32, -2.75)), 'and between the blocks on the road');
}
// 3. the marksman
{
  let clock = 1e6; const g = createGame({ world, now: () => clock, name: 'border' });
  const out = [], conn = { send: s => out.push(JSON.parse(s)), close() {} }; conn.handle = g.attach(conn);
  conn.handle.message(JSON.stringify({ t: 'join', name: 'Tester', x: 3440, z: -1090, yaw: 0 })); const p = conn.handle.player;
  const put = (u, v) => { [p.x, p.z] = bdAt(u, v); p.y = world.ground(p.x, p.z) + 1.7; }, run = ms => { for (let t = 0; t < ms; t += 200) { clock += 200; g.stepBorder(); } }, got = t => out.filter(m => m.t === t);
  put(-10, 2); p.protectUntil = 0; out.length = 0; run(4000); ok(!got('border').length && p.hp === 100, 'before the line nothing happens');
  put(6, 2); run(200); ok(got('border')[0]?.on === true && Math.abs(got('border')[0].left - BORDER.warnMs) <= 200, 'over the line: a warning', JSON.stringify(got('border')));
  run(BORDER.warnMs - 600); ok(!got('shot').length, 'no shot till the time is out');
  run(800); ok(got('shot').length === 1 && p.hp === 100 && !got('bhit').length, 'the first shot goes past', got('shot').length + ' ' + p.hp);
  run(BORDER.gapMs); ok(got('shot').length === 2 && p.hp === 100 - BORDER.dmg && got('hurt')[0]?.sniper === 1 && got('bhit').length === 1, 'the second hits', p.hp);
  put(-4, 2); run(3000); ok(got('border').at(-1).on === false && got('shot').length === 2, 'back over the line it stops');
  put(6, 2); run(BORDER.gapMs + 1000); ok(got('shot').length >= 3 && p.hp === 100 - 2 * BORDER.dmg, 'who comes back at once is not warned anew', p.hp);
  run(BORDER.gapMs + 200); const k = got('kill')[0]; ok(!p.alive && k?.w === W_SNIPER && k.killer === k.victim && p.kills === 0, 'the third hit kills, by nobody', JSON.stringify(k));
  ok(got('border').at(-1).on === false, 'and the warning is over');
  g.spawn(p); put(40, -130); out.length = 0; p.protectUntil = clock + 20000; run(BORDER.warnMs + 6000); ok(!got('shot').length, 'nobody is shot under the protection of the spawn'); p.protectUntil = 0;
  run(400); const s = got('shot')[0]; ok(s && Math.hypot(...bdUV(s.o[0], s.o[2])) > 60, 'deep in the wood the shot comes out of the fog', JSON.stringify(s?.o)); g.stop();
}
console.log(fail ? `border-test: ${fail} failed` : 'border-test: all passed'); process.exit(fail ? 1 : 0);
