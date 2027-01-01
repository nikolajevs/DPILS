/* The autopilot of tools/bench.mjs: plays a scene in its page with the keys and the mouse (tools/pilot-page.mjs) and brings back
   every frame of it. What the eyes and the head of a player do is here, ten times a second: the way through the streets is that
   of the bots (server/bots.mjs), a car keeps to the roads of the city, a foe is shot at when nothing stands between.
   Everything is measured on the move: no scene stands still. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* hour: of the city; loop: the corners of a run, again and again; via: the corners of a drive; fight: shoots, throws, dies and comes back where
   the game puts him; events: of the server, the beginning of each while he fights (EVENTS). He is hurt in every scene: when nobody
   has hit him for HIT ms, the nearest bot does */
export const SCENES = {
  run: { title: 'Бег', hour: 13, loop: [[-1487, 1263], [-1240, 1020], [-1100, 1400]] },
  fight: { title: 'Бой на бегу', hour: 13, from: [-1479, 1296], fight: true },
  drive: { title: 'Машина', hour: 13, car: 'car_e60', via: [[-1400, 1160], [-800, 800], [-420, 1230], [-900, 1500], [-1500, 1480]] },
  night: { title: 'Ночной бой', hour: 0.5, from: [-1479, 1296], fight: true },
  events: { title: 'Начало ивентов', hour: 13, from: [-1479, 1296], fight: true, events: ['cargo', 'holy', 'siege', 'drones', 'storm'] },
  death: { title: 'Смерть и возрождение', hour: 13, from: [-1479, 1296], fight: true, events: ['death'] },
};
for (const [k, title] of [['cargo', 'Груз'], ['holy', 'Царь горы'], ['siege', 'Штурм Динабурга'], ['drones', 'Дроны'], ['storm', 'Шторм']]) SCENES[k] = { ...SCENES.events, title, events: [k] };
const HIT = 3000;
/* The moments of an event, each with what begins it and what the server must say then. An event warns, gathers and only then goes off, minutes
   later: here the next moment comes as soon as the last has been looked at for sec seconds. The player signs up for the siege: only who does is carried to
   the fortress under the dome. In the order of SCENES.events none stands in the way of the next */
const EVENTS = {
  cargo: [{ mark: 'Груз: сброс', sec: 8, go: B => B.event('cargo'), is: g => g.cargo }],
  holy: [{ mark: 'Царь горы: начало', sec: 8, go: B => B.event('holy'), is: g => g.holy }],
  siege: [{ mark: 'Штурм: регистрация', sec: 6, go: async B => { const said = B.event('siege'); await sleep(600); await B.page.evaluate(() => document.getElementById('siegeJoinA').click()); return said; }, is: g => g.siege?.phase === 'reg' },
    { mark: 'Штурм: купол над крепостью', sec: 9, go: (B, g) => { if (g.siege) g.siege.until = Date.now(); }, is: g => g.siege?.phase === 'prep' }, { mark: 'Штурм: купол пал', sec: 10, go: (B, g) => { if (g.siege) g.siege.until = Date.now(); }, is: g => g.siege?.phase === 'assault' }],
  drones: [{ mark: 'Дроны: сирена', sec: 5, go: B => B.event('drones'), is: g => g.raid?.raid?.phase === 'warn' }, { mark: 'Дроны: налёт', sec: 12, go: (B, g) => { if (g.raid?.raid) g.raid.raid.t0 = Date.now(); }, is: g => g.raid?.raid?.phase === 'raid' }],
  death: [1, 2, 3].flatMap(i => [{ mark: `Смерть ${i}`, sec: 3.4, go: (B, g) => { const p = B.me(), b = nearest(g, p); p.protectUntil = 0; g.hurt(b || p, p, 1000, 1, 0, b ? [b.x, b.y, b.z] : [p.x, p.y, p.z], [1, 0, 0], 1); }, is: (g, B) => !B.me().alive },
    { mark: `Возрождение ${i}`, sec: 6, go: async B => { for (let k = 0; k < 40 && !B.me()?.alive; k++) await sleep(100); }, is: (g, B) => B.me().alive }]),   // the nearest bot kills him; he comes back where the game puts him, in another district as a rule
  storm: [{ mark: 'Шторм: начало', sec: 12, go: B => B.event('storm'), is: g => g.storm }],
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- the roads, for the car ---------- */
const WIDE = 3, KEEP = [2.6, 2.1, 1.8, 1.4];   // the classes of the streets a car takes (citydata.js l); how far from the middle it keeps, to the right
export function roads(root) {
  const w = {}; new Function('window', readFileSync(path.join(root, 'citydata.js'), 'utf8'))(w);
  const at = new Map(), pts = [], ways = [];   // ways: of each point [the other one, metres, the class]
  const node = (x, z) => { const k = x + ',' + z; let i = at.get(k); if (i === undefined) { at.set(k, i = pts.length); pts.push([x / 10, z / 10]); ways.push([]); } return i; };
  for (const [cls, , d] of w.CITY.l) {
    if (cls > WIDE) continue; let x = 0, z = 0, was = -1;
    for (let i = 0; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; const n = node(x, z); if (was >= 0 && n !== was) { const l = Math.hypot(pts[n][0] - pts[was][0], pts[n][1] - pts[was][1]); ways[n].push([was, l, cls]); ways[was].push([n, l, cls]); } was = n; }
  }
  // only the streets that are joined to one another: a yard of a road cut off from the rest leads nowhere
  const part = new Int32Array(pts.length).fill(-1); let best = -1, most = 0;
  for (let i = 0; i < pts.length; i++) { if (part[i] >= 0) continue; part[i] = i; const q = [i]; for (let h = 0; h < q.length; h++) for (const [n] of ways[q[h]]) if (part[n] < 0) { part[n] = i; q.push(n); } if (q.length > most) { most = q.length; best = i; } }
  return { pts, ways: ways.map((w, i) => (part[i] === best ? w : [])) };
}
const SLOW = [1, 1.1, 1.25, 1.7];   // how much longer a metre of a narrower street is thought to be
function between(G, a, b) {   // the points from a to b, both with them: Dijkstra with a plain heap
  const cost = new Map([[a, 0]]), from = new Map(), done = new Set(), heap = [[0, a]];
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [c, n] = pop(); if (done.has(n)) continue; done.add(n); if (n === b) break;
    for (const [to, l, cls] of G.ways[n]) { const k = c + l * SLOW[cls]; if (k < (cost.get(to) ?? Infinity)) { cost.set(to, k); from.set(to, n); push([k, to]); } }
  }
  if (!done.has(b)) return null; const out = []; for (let n = b; n !== undefined; n = from.get(n)) out.push(n); return out.reverse();
}
/* The way of a car through the corners via, in points at most 8 m apart, on the right side of the road; null: no road joins them */
export function wayByRoad(G, via) {
  const near = ([x, z]) => { let b = -1, d = Infinity; G.pts.forEach((p, i) => { const k = Math.hypot(p[0] - x, p[1] - z); if (k < d && G.ways[i].length) { d = k; b = i; } }); return b; };
  const ids = via.map(near), list = []; for (let i = 1; i < ids.length; i++) { const w = between(G, ids[i - 1], ids[i]); if (!w) return null; list.push(...(list.length ? w.slice(1) : w)); }
  const line = list.filter((n, i) => !(i > 0 && i < list.length - 1 && list[i - 1] === list[i + 1]));   // a corner off the way, there and back by the same street: no turn on the spot
  const out = []; for (let i = 1; i < line.length; i++) {
    const a = G.pts[line[i - 1]], b = G.pts[line[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
    const cls = (G.ways[line[i - 1]].find(w => w[0] === line[i]) || [0, 0, WIDE])[2], n = Math.max(1, Math.ceil(l / 8)), k = KEEP[cls] / l, ox = -(b[1] - a[1]) * k, oz = (b[0] - a[0]) * k;   // x to the east, z to the south: the right hand of (dx, dz) is (−dz, dx)
    for (let j = l > 6 ? 0.5 : 0; j < n; j++) out.push([a[0] + (b[0] - a[0]) * j / n + ox, a[1] + (b[1] - a[1]) * j / n + oz]);
  }
  return out;
}

/* ---------- the record of the game itself (F4, src/game/frame-record.js) ---------- */
export async function recordOn(page) { await page.keyboard.press('F4'); await page.waitForSelector('#frameRec.on', { timeout: 10000 }); }
export async function recordOff(page) {   // its text, the line on the screen first
  await page.keyboard.press('F4'); await page.waitForSelector('#frameRec.done', { timeout: 20000 }); const line = await page.textContent('#frameRec');
  await page.keyboard.press('F4'); await page.waitForFunction(() => window.__copied); return line + '\n\n' + await page.evaluate(() => { const t = window.__copied; window.__copied = ''; return t; });
}

/* ---------- a scene ---------- */
const EYES = 110;   // EYES: how far he notices a foe, m
let G = null, brain = null, spot = null, slice = 6;   // kept from scene to scene: the ground of the routes is judged once

/* B: what the bench lends: { root, page, game, world, me, at, car, life, event, procs, traced, hands: pilot-page.mjs }. o: { scene, sec, late: ms of a frame called late, f4: with the
   record of the game, shot: with a picture }. Gives { scene, title, raw: the frames (recorder), play: what he did, missed: the events that
   did not begin, f4, shot } */
export async function fly(B, o) {
  const S = SCENES[o.scene]; if (!S) throw new Error('no such scene: ' + o.scene + ' (' + Object.keys(SCENES).join(', ') + ')');
  const { page, world, me, hands } = B, game = B.game(), plan = (S.events || []).flatMap(e => EVENTS[e]), sec = plan.reduce((t, m) => t + m.sec, 0) + (plan.length ? 2 : o.sec || 30), missed = [];
  if (!brain) { const { createBrain } = await import(pathToFileURL(path.join(B.root, 'server/bots.mjs')).href); brain = createBrain({ world, get area() { return spot; }, get slice() { return slice; }, players: new Map(), now: () => Date.now(), WEAPONS: [], R: {} }); }
  const field = p => { if (!spot || Math.hypot(p.x - spot.cx, p.z - spot.cz) > 150) spot = { cx: Math.round(p.x / 100) * 100, cz: Math.round(p.z / 100) * 100, r: 700 }; };
  const route = (a, b) => { field({ x: a[0], z: a[1] }); return brain.route(...a, ...b); };

  // the way, before the clock starts: the first look at the ground takes the server a third of a second
  let way = []; slice = 600;
  if (S.car) { G ||= roads(B.root); way = wayByRoad(G, [...S.via, S.via[0]]); if (!way) throw new Error('no road for ' + o.scene); }
  if (S.loop) for (let i = 0; i < S.loop.length; i++) { for (let k = 0; k < 6; k++) { const a = way.at(-1) || S.loop[0], b = S.loop[(i + 1) % S.loop.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 6) break; way.push(...(route(a, b) || [b])); await sleep(1); } }
  slice = 6;

  // to the place, on his feet
  await onFeet(B); B.life(''); const [x, z] = S.car ? way[0] : S.from || S.loop[0], q = way[1] || [x, z - 1], yaw = Math.atan2(q[0] - x, -(q[1] - z)) * 180 / Math.PI;
  if (S.car) { await B.at({ x, z, yaw, hour: S.hour }); await sleep(1200); await B.car(S.car, x, z, yaw); for (let i = 0; i < 5 && !await page.evaluate(() => document.body.classList.contains('driving')); i++) { await sleep(500); await page.keyboard.press('KeyE'); await sleep(500); } if (!await page.evaluate(() => document.body.classList.contains('driving'))) throw new Error('the car did not take him in'); } else { await B.at({ x, z, yaw, hour: S.hour }); await sleep(1800); }
  const tick = await page.evaluate(hands.tick); if (o.f4 !== false) await recordOn(page);

  // and off he goes
  const p0 = me(), sum = { kills: 0, deaths: 0, shots: 0, hits: 0, damage: 0, respawns: 0 }, was = { kills: p0.kills, deaths: p0.deaths, st: { ...p0.st } }, cpu0 = process.cpuUsage(), procs0 = await B.procs(), t0 = Date.now();
  const count = p => { const d = (k, a, b) => { sum[k] += Math.max(0, a - b); }; d('kills', p.kills, was.kills); d('deaths', p.deaths, was.deaths); d('shots', p.st.shots, was.st.shots); d('hits', p.st.hitShots, was.st.hitShots); d('damage', p.st.dmg, was.st.dmg); was.kills = p.kills; was.deaths = p.deaths; was.st = { ...p.st }; };
  B.life(S.fight && !plan.length ? 'mortal' : 'tough'); await page.evaluate(hands.hands); await page.evaluate(hands.recorder, o.late || 25);
  let left = [...way], told = 0, planned = 0, aimed = 0, died = 0, goal = null, off = false, struck = t0; const foesOf = p => [...game.players.values()].filter(b => b !== p && b.alive && b.hp > 0);
  const tell = m => page.evaluate(m => window.__pilot.set(m), m);
  const moments = (async () => {   // the events one after another, while the loop below plays on
    await sleep(plan.length ? 2000 : 0);
    for (const m of plan) {
      if (off) return; await page.evaluate(n => window.__rec.mark(n), m.mark); let said = ''; for (let i = 0; i < 25 && !off; i++) { said = await m.go(B, game); if (typeof said !== 'string' || said === 'ok') break; await sleep(400); }   // the drones of the last one are still flying home
      await sleep(900); if (!m.is(game, B)) missed.push(m.mark + (typeof said === 'string' && said !== 'ok' ? ' (' + said + ')' : '')); await sleep(m.sec * 1000 - 900);
    }
  })().catch(e => missed.push(String(e.message || e).split('\n')[0]));
  if (!S.fight) { await tell({ path: left, car: !!S.car, fight: false }); told = Date.now(); }
  while (Date.now() - t0 < sec * 1000) {
    const p = me(), t = Date.now(); if (!p) { await sleep(200); continue; } count(p);
    if (!p.alive) { died ||= t; goal = null; planned = 0; if (t - died > 3200) { await page.keyboard.press('Enter'); sum.respawns++; died = t - 2000; } await sleep(200); continue; } died = 0;
    if (t - Math.max(struck, p.woundAt || 0) > HIT) { struck = t; const b = nearest(game, p); if (b) { const d = Math.hypot(p.x - b.x, p.z - b.z) || 1; game.hurt(b, p, 18, 0, 0, [b.x, b.y, b.z], [(p.x - b.x) / d, 0, (p.z - b.z) / d], 1); } }
    if (!S.fight) {   // round and round: the way is given again when its end is near
      const n = await page.evaluate(([x, z]) => Math.hypot(window.__city.P.x - x, window.__city.P.z - z), way.at(-1)); if (n < 40 && t - told > 8000) { told = t; await tell({ path: [...way.slice(-4), ...way] }); } await sleep(250); continue;
    }
    const foes = foesOf(p).map(b => [Math.hypot(b.x - p.x, b.z - p.z), b]).sort((a, b) => a[0] - b[0]), msg = { fight: true };
    const seen = foes.slice(0, 8).find(([d, b]) => d < EYES && clear(world, p, b)); if (seen) { const b = seen[1], v = b.pilotAt && t > b.pilotAt[2] ? [(b.x - b.pilotAt[0]) * 1000 / (t - b.pilotAt[2]), (b.z - b.pilotAt[1]) * 1000 / (t - b.pilotAt[2])] : [0, 0]; if (Math.hypot(...v) > 15) v[0] = v[1] = 0; msg.aim = { x: b.x, y: b.y - 0.35, z: b.z, vx: v[0], vz: v[1] }; b.pilotAt = [b.x, b.z, t]; aimed++; } else msg.aim = null;
    const to = foes[0]?.[1]; if (to && (t - planned > 2500 || goal !== to.id)) { planned = t; goal = to.id; msg.path = route([p.x, p.z], [to.x, to.z]) || [[to.x, to.z]]; }
    await tell(msg); await sleep(90);
  }
  off = true; await moments;
  const shot = o.shot === false ? null : undefined, raw = await page.evaluate(() => window.__rec.take()), did = await page.evaluate(() => ({ ...window.__pilot.n })); count(me() || p0);
  const spent = process.cpuUsage(cpu0), cpu = busy(procs0, await B.procs(), (Date.now() - t0) / 1000), pic = shot === null ? null : await page.screenshot({ type: 'jpeg', quality: 80, timeout: 30000 }).catch(() => null);
  await B.traced(); await page.evaluate(() => window.__pilot.stop()); const f4 = o.f4 === false ? '' : await recordOff(page).catch(e => 'Запись игры не получилась: ' + e.message.split('\n')[0]);
  if (plan.length) B.event(''); B.life('');
  return { scene: o.scene, title: S.title, tick, raw, missed, play: { ...sum, damage: Math.round(sum.damage), ...Object.fromEntries(Object.entries(did).map(([k, v]) => [k, Math.round(v)])) }, cpu: { ...cpu, server: +((spent.user + spent.system) / 1e6 / raw.sec).toFixed(2) }, f4, shot: pic && pic.toString('base64') };
}
// the seconds of processor a second, by the kind of the process of the browser
function busy(was, now, sec) {
  const old = new Map(was.map(p => [p.id, p.cpuTime])), out = {}; for (const p of now) { const k = { browser: 'chrome', renderer: 'page', GPU: 'card' }[p.type] || 'other'; out[k] = (out[k] || 0) + (p.cpuTime - (old.get(p.id) || 0)) / sec; }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.toFixed(2)]));
}
const nearest = (game, p) => [...game.players.values()].filter(b => b !== p && b.alive).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
const clear = (world, p, b) => { const dx = b.x - p.x, dy = b.y - 0.35 - p.y, dz = b.z - p.z, d = Math.hypot(dx, dy, dz) || 1; return (world.sightPath || world.freePath)([p.x, p.y, p.z], [dx / d, dy / d, dz / d], d) >= d - 1; };
// out of the car, back from the dead: the next scene begins on his feet
async function onFeet({ page, game, me }) {
  if (await page.evaluate(() => document.body.classList.contains('driving'))) { const p = me(); p.protectUntil = 0; game().hurt(p, p, 1000, 0, 10, [p.x, p.y, p.z]); }
  for (let i = 0; i < 40 && !(me()?.alive); i++) { await sleep(400); await page.keyboard.press('Enter'); }
  await page.waitForFunction(() => { const c = document.getElementById('mpCover'); return !window.__city.MP.dead && (!c || c.hidden || c.classList.contains('out')); }, null, { timeout: 30000 });
}
