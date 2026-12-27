#!/usr/bin/env node
/* A real fight on this machine's own video card, kept open to be measured: the page in a headless Chromium without the
   cap of the screen, a game server of its own with 63 bots, a player nobody can hurt, the clock of the city stopped.

   Run: node tools/bench.mjs                    (port BENCH_PORT=8781; VW/VH: the window, 1920×912 by default)
        ROOT=<another worktree> BENCH_PORT=8782 node tools/bench.mjs     the same of another version, to hold against
        DIST=1 …                                the built page (dist/) instead of the sources
        GFX='{"far":5000}' …                   the player's own choices in the graphics (src/render/lighting.js KNOBS)
        HOUR=4.27 BOTS=64 LITE=1 CAP=1 DAY=0 … the hour of the city (DAY=0: its clock stands), how many fight, the page of a weak card, 60 frames a second (for the hitches)

     GET  /__bench/status             {ready, renderer, errs}
     GET  /__bench/errs               the errors and warnings of the console since the last call
     POST /__bench/at?x=&z=&yaw=      the player put there (yaw: the course of the F3 panel, degrees), pitch=, hour=,
                                      near=: so many bots kept in front of him
     GET  /__bench/frame?ms=2000      the frame as it is: the work of the card and of the processor
     GET  /__bench/walk?x=&z=&tx=&tz=[&v=6&ms=20000]   the player runs there with his head turning: how the frames spread
     GET  /__bench/record?s=10        the record of the game itself (F4), standing, or with x=&z=&tx=&tz= on the run: its text
     GET  /__bench/draws              the work of the card on each kind of draw
     GET  /__bench/same               one instant drawn with each switch that puts back an older way: how many points differ
     GET  /__bench/shot               PNG of the screen
     POST /__bench/eval               body: JS evaluated in the page, JSON back
     GET  /__bench/profile?ms=5000    what the page's processor did meanwhile, by function: self and whole time, ms a frame
                                      (POST: a body of JS, a walk say, runs in the page for as long as it takes)
     POST /__bench/spikes?ms=16       body: JS run in the page (a walk) while its processor is watched: every stretch of work longer
                                      than ms, and what it was spent on
     POST /__bench/trace?ms=3000      a trace of Chromium with the process of the video card (chrome://tracing, Perfetto), body: JS run
                                      meanwhile; &reload: from the moment a page loaded anew joins the fight; &hops=x,z,yaw;x,z,yaw: the player put
                                      there one after another, as by respawns
     POST /__bench/reload             the page loaded anew, the fight joined again: {ms, steps}

   One page at a time: two of them share the card, and both numbers are wrong. */
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { launchBrowser } from './browser.js';
import * as PAGE_FN from './bench-page.mjs';

const ROOT = path.resolve(process.env.ROOT || path.resolve(import.meta.dirname, '..')), PAGE = process.env.DIST ? path.join(ROOT, 'dist') : ROOT;
const PORT = +(process.env.BENCH_PORT || 8781), VW = +(process.env.VW || 1920), VH = +(process.env.VH || 912);
const from = f => import(pathToFileURL(path.join(ROOT, f)).href);
const { createGame } = await from('server/game.mjs'), { loadWorld } = await from('server/world.mjs'), { BOT_HUBS } = await from('server/combat.mjs');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };

/* The clock of the city runs as on the site, a day in two hours: the sun and the moon go on, and their shadow maps are drawn
   again and again. DAY=0: a day a thousand years long, the clock stands at HOUR. (It stood always at first, and the numbers
   were better than any player had: 2026-12-27.) */
const LEN = process.env.DAY === '0' ? 3.2e13 : 7.2e6; let hour = +(process.env.HOUR || 4.27);
const dayOff = () => Date.now() - hour / 24 * LEN;
const world = loadWorld();
let game = null;
function newGame() {
  game?.stop(); game = createGame({ world, hubs: BOT_HUBS, dac: false, name: 'Замер', day: { len: LEN, offset: dayOff() }, level: 'normal' });
  game.setBotTarget(+(process.env.BOTS ?? 64));
}
newGame();
const me = () => [...game.players.values()].find(p => !p.bot);
/* near: so many bots kept in front of the player, 7 to 25 m away (/at?near=): the fighters beside him are the dearest things of
   a fight, and by chance there are none */
let near = 0;
setInterval(() => {
  const p = me(); if (!p) return; p.hp = 100; p.protectUntil = Date.now() + 60000; if (!near) return;
  let i = 0; for (const b of game.players.values()) {
    if (!b.bot || i >= near) continue; if (!b.alive) continue; const a = p.yaw + (i % 5 - 2) * 0.22 + 0.05 * Math.sin(Date.now() / 1500 + i), d = 7 + 18 * i / Math.max(1, near - 1);
    b.x = p.x - Math.sin(a) * d; b.z = p.z - Math.cos(a) * d; b.y = world.ground(b.x, b.z) + 1.7; b.hp = 100; b.protectUntil = Date.now() + 60000; i++;
  }
}, 50);

let page = null, ready = false, renderer = '', busy = Promise.resolve();
const errs = [], serial = fn => { const p = busy.then(fn); busy = p.catch(() => {}); return p; };
const body = req => new Promise(res => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => res(b)); });
const json = (res, o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), what = u.pathname;
  try {
    if (what === '/__bench/status') return json(res, { ready, renderer, errs: errs.length });
    if (what === '/__bench/errs') return json(res, errs.splice(0));
    if (what.startsWith('/__bench/')) {
      if (!ready) return json(res, { error: 'not ready' }, 503);
      if (what === '/__bench/shot') { const b = await serial(() => page.screenshot({ type: 'png', timeout: 120000 })); res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(b); }
      if (what === '/__bench/frame') return json(res, await serial(() => page.evaluate(PAGE_FN.frame, +u.searchParams.get('ms') || 2000)));
      if (what === '/__bench/record') {
        const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k, +v])), text = await serial(async () => {
          if (q.x !== undefined) { await at(q); await page.waitForTimeout(1500); }
          await page.keyboard.press('F4'); await page.waitForSelector('#frameRec.on', { timeout: 10000 });
          await (q.tx === undefined ? page.waitForTimeout((q.s || 10) * 1000) : page.evaluate(PAGE_FN.walk, { ...q, ms: (q.s || 10) * 1000 }));
          await page.keyboard.press('F4'); await page.waitForSelector('#frameRec.done', { timeout: 20000 }); const line = await page.textContent('#frameRec');
          await page.keyboard.press('F4'); await page.waitForFunction(() => window.__copied); return line + '\n\n' + await page.evaluate(() => { const t = window.__copied; window.__copied = ''; return t; });
        });
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(text);
      }
      if (what === '/__bench/draws') return json(res, await serial(() => page.evaluate(PAGE_FN.draws, 30)));
      if (what === '/__bench/same') return json(res, await serial(() => page.evaluate(PAGE_FN.same)));
      if (what === '/__bench/walk') return json(res, await serial(async () => { const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k, +v])); await at(q); await page.waitForTimeout(1500); return page.evaluate(PAGE_FN.walk, q); }));
      if (what === '/__bench/at') return json(res, await serial(() => at(Object.fromEntries(u.searchParams))));
      if (what === '/__bench/eval') { const code = await body(req); return json(res, { result: await serial(() => page.evaluate(code)) }); }
      if (what === '/__bench/profile') { const code = await body(req); return json(res, await serial(() => profile(+u.searchParams.get('ms') || 5000, code))); }
      if (what === '/__bench/spikes') { const code = await body(req); return json(res, await serial(() => spikes(code, +u.searchParams.get('ms') || 16))); }
      if (what === '/__bench/trace') { const code = await body(req), b = await serial(() => trace(+u.searchParams.get('ms') || 3000, code, u.searchParams.has('reload'), (u.searchParams.get('hops') || '').split(';').filter(Boolean))); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(b); }
      if (what === '/__bench/reload') return json(res, await serial(enter));
      return json(res, { error: 'unknown endpoint' }, 404);
    }
  } catch (e) { return json(res, { error: String(e.message || e).slice(0, 800) }, 500); }
  if (['/health', '/auth/me', '/stash'].includes(what)) return json(res, what === '/stash' ? { ok: false, error: 'off' } : { ok: true, mode: 'ffa' });
  const p = path.join(PAGE, what === '/' ? 'index.html' : decodeURIComponent(what));
  if (!p.startsWith(PAGE) || !existsSync(p)) { res.writeHead(404); return res.end('nf'); }
  let data = readFileSync(p);
  if (p.endsWith('index.html')) data = data.toString('utf8').replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\//g, '/node_modules/three/');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(data);
});
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));
new WebSocketServer({ server: srv }).on('connection', (ws, req) => {
  if (req.url === '/social') { ws.send('{"t":"off"}'); ws.close(); return; }
  const h = game.attach({ send: s => { if (ws.readyState === 1) ws.send(s); }, close: () => ws.close() });
  ws.on('message', raw => h.message(raw.toString())); ws.on('close', () => h.close());
});

/* Without the cap Chromium draws as fast as it can, for the numbers of a frame; but its process of the card then stands in
   Present for up to half a second now and then, and what waits for it (a read-back, a full queue of calls) looks like a hitch
   of the game. CAP=1: 60 frames a second, the card idle between them, for the hitches. (A window beside the screen is no
   way out: one frame a second.) */
const FREE = process.env.CAP ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
const { browser, renderer: card } = await launchBrowser({ args: ['--no-sandbox', ...FREE, '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'] }); renderer = card;
const cx = await browser.newContext({ viewport: { width: VW, height: VH } }); page = await cx.newPage();
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
await page.addInitScript(([lite, gfx]) => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); if (lite) localStorage.setItem('dpils-lite', lite); if (gfx) localStorage.setItem('dpils.gfx', JSON.stringify({ level: 'auto', own: JSON.parse(gfx), fps: 0 })); } catch (e) {} }, [process.env.LITE || '', process.env.GFX || '']);

async function at(q) {
  if (q.near != null) near = +q.near;
  if (q.hour != null) { hour = +q.hour; await page.evaluate(([f, len]) => window.__city.setCycle(f, len), [hour / 24, LEN]); }
  if (q.x == null) return { ok: true };
  const x = +q.x, z = +q.z, yaw = -(+q.yaw || 0) * Math.PI / 180, p = me();
  const y = await page.evaluate(([x, z, yaw, pitch]) => { const C = window.__city, y = C.walkLift(x, z) + 1.7; Object.assign(C.P, { x, z, y, eye: 1.7, up: 0, vy: 0, yaw, pitch }); return y; }, [x, z, yaw, +q.pitch || 0]);
  if (p) Object.assign(p, { x, z, y, hist: [] });
  return { ok: true, y };
}
async function profile(ms, code) {
  const cdp = await cx.newCDPSession(page), frames = () => page.evaluate(() => window.__city.PERF.frames);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  const f0 = await frames(); await (code ? page.evaluate(code) : page.waitForTimeout(ms)); const n = await frames() - f0, { profile: p } = await cdp.send('Profiler.stop'); await cdp.detach();
  const by = new Map(p.nodes.map(q => [q.id, q])), self = new Map(), up = new Map(); for (const q of p.nodes) for (const c of q.children || []) up.set(c, q.id);
  const name = q => { const f = q.callFrame; return `${f.functionName || '(anonymous)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber + 1}`; }, whole = new Map();
  p.samples.forEach((id, i) => {
    const d = (p.timeDeltas[i] || 0) / 1000, seen = new Set(), own = name(by.get(id)); self.set(own, (self.get(own) || 0) + d);
    for (let q = id; q; q = up.get(q)) { const k = name(by.get(q)); if (!seen.has(k)) { seen.add(k); whole.set(k, (whole.get(k) || 0) + d); } }
  });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, t]) => [a, +(t / n).toFixed(3)]);
  return { frames: n, self: top(self, 60), whole: top(whole, 90) };
}
async function spikes(code, least) {
  const cdp = await cx.newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  const result = await page.evaluate(code), { profile: p } = await cdp.send('Profiler.stop'); await cdp.detach();
  const by = new Map(p.nodes.map(q => [q.id, q])), up = new Map(); for (const q of p.nodes) for (const c of q.children || []) up.set(c, q.id);
  const name = q => `${q.callFrame.functionName || '(anonymous)'} ${q.callFrame.url.split('/').slice(-2).join('/')}:${q.callFrame.lineNumber + 1}`;
  const path = id => { const a = []; for (let q = id; q; q = up.get(q)) a.push(q); return a.reverse(); };   // [root, the outermost, …]
  const out = [], all = []; let t = 0, seg = null;
  const close = () => { if (seg) all.push({ ms: seg.ms, head: seg.from, whole: seg.whole }); if (seg && seg.ms >= least) { const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, v]) => `${v.toFixed(1)} ${a}`); out.push({ at: +seg.at.toFixed(0), ms: +seg.ms.toFixed(1), from: seg.from, whole: top(seg.whole, 26), self: top(seg.self, 8) }); } seg = null; };
  p.samples.forEach((id, i) => {
    const d = (p.timeDeltas[i + 1] ?? 0) / 1000, w = path(id), head = w[1], idle = !head || /^\((idle|program)\)$/.test(by.get(head).callFrame.functionName); t += d;
    if (idle || seg && head !== seg.head && by.get(head).callFrame.functionName !== '(garbage collector)') close();
    if (idle && d < least) return;
    seg ||= { at: t - d, ms: 0, head, from: name(by.get(head)), whole: new Map(), self: new Map() }; seg.ms += d;
    const seen = new Set(); for (const q of w.slice(1)) { const n = name(by.get(q)); if (!seen.has(n)) { seen.add(n); seg.whole.set(n, (seg.whole.get(n) || 0) + d); } }
    const n = name(by.get(id)); seg.self.set(n, (seg.self.get(n) || 0) + d);
  });
  close();
  // what the longest tenth of the frames had more of than a frame in the middle: the time of each function, whole, ms a frame
  const fr = all.filter(s => s.head.startsWith('frame ')).sort((a, b) => a.ms - b.ms), mid = fr.slice(Math.floor(fr.length * 0.3), Math.floor(fr.length * 0.7)), top = fr.slice(Math.floor(fr.length * 0.9));
  const mean = list => { const m = new Map(); for (const s of list) for (const [k, v] of s.whole) m.set(k, (m.get(k) || 0) + v / list.length); return m; }, A = mean(mid), Z = mean(top);
  const more = [...Z].map(([k, v]) => [k, +(v - (A.get(k) || 0)).toFixed(2), +(A.get(k) || 0).toFixed(2)]).sort((a, b) => b[1] - a[1]).slice(0, 60);
  return { result, spikes: out, frames: fr.length, mid: mid.length && +mid[mid.length >> 1].ms.toFixed(1), top: top.length && +top[0].ms.toFixed(1), more };
}
// code: run in the page meanwhile; anew: the page loaded again and the fight joined with the trace running, for what happens in the first minute only
async function trace(ms, code, anew, hops) {
  const start = () => browser.startTracing(page, { categories: ['gpu', 'gpu.angle', 'viz', 'devtools.timeline', 'blink.user_timing'] });
  if (anew) { await load(); await start(); await join(); ready = true; } else await start();
  const jump = async () => { for (const h of hops) { await page.waitForTimeout(ms / (hops.length + 1)); const [x, z, yaw] = h.split(','); await at({ x, z, yaw }); } };
  await Promise.all([page.waitForTimeout(ms), code ? page.evaluate(code) : 0, jump()]); return browser.stopTracing();
}
async function load() {
  ready = false; const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__city || /^Ошибка/.test(document.getElementById('progress')?.textContent || ''), null, { timeout: 600000, polling: 100 });
  return Date.now() - t0;
}
async function join() {
  await page.click('#chOnline'); await page.click('#goPlay');
  await page.waitForFunction(() => window.__city.STATE.mp, null, { timeout: 60000, polling: 200 });
}
async function enter() { const ms = await load(); await join(); await page.waitForTimeout(2500); await at({ x: -1479, z: 1296, yaw: 326 }); ready = true; return { ms }; }
const r = await enter();
console.log(`bench: ready on http://127.0.0.1:${PORT} — ${renderer} — loaded in ${(r.ms / 1000).toFixed(1)} s`);
