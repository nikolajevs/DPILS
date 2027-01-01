#!/usr/bin/env node
/* A real fight on this machine's own video card, kept open to be measured: the page in a headless Chromium without the
   cap of the screen, a game server of its own with 63 bots, a player nobody can hurt, the clock of the city stopped.

   Run: node tools/bench.mjs                    (port BENCH_PORT=8781; VW/VH: the window, 1920×912 by default)
        ROOT=<another worktree> BENCH_PORT=8782 node tools/bench.mjs     the same of another version, to hold against
        DIST=1 …                                the built page (dist/) instead of the sources
        GFX='{"far":5000}' …                   the player's own choices in the graphics (src/render/lighting.js KNOBS)
        CHROME=<folder> …                       the Chrome installed here, in a window, its profile in that folder (HIDDEN=1: no window)
        HOUR=4.27 BOTS=64 LITE=1 CAP=1 DAY=0 COLD=1 ENTRY=1 HEADED=1 … the hour of the city (DAY=0: its clock stands; COLD=1: the driver has seen none of the programs), how many fight, the page of a weak card, 60 frames a second (for the hitches), the first way in traced, a window on the screen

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
     GET  /__bench/firsts               with FIRSTS=1: what the card drew for the first time after the load
     POST /__bench/play[?trace]       body: the steps of a player (see play below; a car too): the frames that came late in each; the trace
                                      of it at /__bench/lasttrace
     GET  /__bench/entry?ms=10000&lobby=4000[&trace]   the page loaded anew, the lobby, «Играть» and so long in the fight: the same rows
     POST /__bench/trace?ms=3000      a trace of Chromium with the process of the video card (chrome://tracing, Perfetto), body: JS run
                                      meanwhile; &reload: from the moment a page loaded anew joins the fight; &hops=x,z,yaw;x,z,yaw: the player put
                                      there one after another, as by respawns
     GET  /__bench/gpu                  what chrome://gpu says of the painter of the page
     POST /__bench/reload             the page loaded anew, the fight joined again: {ms, steps}
     POST /__bench/pilot              body: {scene, sec}: the autopilot plays the scene with the keys and the mouse (tools/pilot.mjs), every frame
                                      of it back; the file is read anew when it has changed. Of all the scenes with a report: tools/play.mjs
     POST /__bench/quit               the browser closed, the bench ended

   One page at a time: two of them share the card, and both numbers are wrong. */
import { spawn } from 'node:child_process';
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import v8 from 'node:v8';
import vm from 'node:vm';
import { WebSocketServer } from 'ws';
import { launchBrowser, launchChrome } from './browser.js';
import * as PAGE_FN from './bench-page.mjs';
import { recordOff, recordOn } from './pilot.mjs';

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
const world = loadWorld(), WEEK = 6048e5;   // a match a week long: its storm comes only when it is called (play: ['event', 'storm'])
let game = null;
function storm() {   // the last twenty minutes of the match begin now
  const t = Date.now(); Object.assign(game.match, { stormAt: t, stormMs: 1.2e6, end: t + 1.2e6 }); game.stepMatch(); return game.storm ? 'ok' : 'no storm';
}
function newGame() {
  game?.stop(); game = createGame({ world, hubs: BOT_HUBS, dac: false, name: 'Замер', day: { len: LEN, offset: dayOff() }, match: { len: WEEK, offset: Date.now() - 1000 }, level: 'normal' });
  game.setBotTarget(+(process.env.BOTS ?? 64));
}
newGame();
const me = () => [...game.players.values()].find(p => !p.bot);
/* near: so many bots kept in front of the player, 7 to 25 m away (/at?near=): the fighters beside him are the dearest things of
   a fight, and by chance there are none */
let near = 0, safe = true, life = '';   // safe: nobody can hurt him; else he is hurt, and healed at once. life, of the autopilot, goes before it: 'mortal' he is hurt and dies as anybody does, 'tough' hurt as anybody, but what is left of his health does not go under 60
setInterval(() => {
  const p = me(); if (!p || life === 'mortal') return; if (life === 'tough') { if (p.alive && p.hp < 60) p.hp = 60; return; } p.hp = 100; p.protectUntil = safe ? Date.now() + 60000 : 0; if (!near) return;
  let i = 0; for (const b of game.players.values()) {
    if (!b.bot || i >= near) continue; if (!b.alive) continue; const a = p.yaw + (i % 5 - 2) * 0.22 + 0.05 * Math.sin(Date.now() / 1500 + i), d = 7 + 18 * i / Math.max(1, near - 1);
    b.x = p.x - Math.sin(a) * d; b.z = p.z - Math.cos(a) * d; b.y = world.ground(b.x, b.z) + 1.7; b.hp = 100; b.protectUntil = Date.now() + 60000; i++;
  }
}, 50);

let browser = null, close = async () => browser?.close(), loaded = 0, steps = [], page = null, ready = false, renderer = '', busy = Promise.resolve();
const errs = [], serial = fn => { const p = busy.then(fn); busy = p.catch(() => {}); return p; };
const body = req => new Promise(res => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => res(b)); });
const json = (res, o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), what = u.pathname;
  try {
    if (what === '/__bench/status') return json(res, { ready, renderer, chrome, errs: errs.length, loaded, steps });
    if (what === '/__bench/errs') return json(res, errs.splice(0));
    if (what === '/__bench/firsts') return json(res, await page.evaluate(() => (window.__firsts || []).splice(0)));
    if (what === '/__bench/quit') { json(res, { ok: true }); await close().catch(() => {}); process.exit(0); }
    if (what.startsWith('/__bench/')) {
      if (!ready) return json(res, { error: 'not ready' }, 503);
      if (what === '/__bench/shot') { const b = await serial(() => page.screenshot({ type: 'png', timeout: 120000 })); res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(b); }
      if (what === '/__bench/frame') return json(res, await serial(() => page.evaluate(PAGE_FN.frame, +u.searchParams.get('ms') || 2000)));
      if (what === '/__bench/record') {
        const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k, +v])), text = await serial(async () => {
          if (q.x !== undefined) { await at(q); await page.waitForTimeout(1500); }
          await recordOn(page); await (q.tx === undefined ? page.waitForTimeout((q.s || 10) * 1000) : page.evaluate(PAGE_FN.walk, { ...q, ms: (q.s || 10) * 1000 })); return recordOff(page);
        });
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(text);
      }
      if (what === '/__bench/play') { const steps = JSON.parse(await body(req)); return json(res, await serial(() => play(steps, u.searchParams.has('trace')))); }
      if (what === '/__bench/entry') return json(res, await serial(() => entry(+u.searchParams.get('ms') || 10000, +u.searchParams.get('lobby') || 4000, u.searchParams.has('trace'))));
      if (what === '/__bench/gpu') return json(res, await serial(async () => { const p = await cx.newPage(); try { await p.goto('chrome://gpu'); await p.waitForTimeout(3000); return await p.evaluate(() => { const all = r => [...r.querySelectorAll('*')].map(e => e.shadowRoot ? all(e.shadowRoot) : '').join('\n') + (r.textContent || ''); return all(document).split('\n').map(l => l.trim()).filter(l => /graphite|skia|raster|overlay|compositing/i.test(l) && l.length < 200).slice(0, 40); }); } finally { await p.close(); } }));
      if (what === '/__bench/draws') return json(res, await serial(() => page.evaluate(PAGE_FN.draws, 30)));
      if (what === '/__bench/same') return json(res, await serial(() => page.evaluate(PAGE_FN.same)));
      if (what === '/__bench/walk') return json(res, await serial(async () => { const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k, +v])); await at(q); await page.waitForTimeout(1500); return page.evaluate(PAGE_FN.walk, q); }));
      if (what === '/__bench/at') return json(res, await serial(() => at(Object.fromEntries(u.searchParams))));
      if (what === '/__bench/eval') { const code = await body(req); return json(res, { result: await serial(() => page.evaluate(code)) }); }
      if (what === '/__bench/profile') { const code = await body(req); return json(res, await serial(() => profile(+u.searchParams.get('ms') || 5000, code))); }
      if (what === '/__bench/spikes') { const code = await body(req); return json(res, await serial(() => spikes(() => page.evaluate(code), +u.searchParams.get('ms') || 16))); }
      if (what === '/__bench/lasttrace') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(lastTrace || '{}'); }
      if (what === '/__bench/trace') { const code = await body(req), b = await serial(() => trace(+u.searchParams.get('ms') || 3000, code, u.searchParams.has('reload'), (u.searchParams.get('hops') || '').split(';').filter(Boolean))); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(b); }
      if (what === '/__bench/reload') return json(res, await serial(enter));
      if (what === '/__bench/pilot') { const o = JSON.parse(await body(req)); return json(res, await serial(() => pilot(o))); }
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
/* A laptop nobody touches turns its screen off after five minutes, and Windows takes no more pictures: Present then holds the
   process of the video card for 0.5–2 s, again and again, and it looks exactly like a freeze of the game (2026-12-27). So the screen stays on
   while the bench runs; the helper goes with it, killed or not */
if (process.platform === 'win32') spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', `Add-Type -Name K -Namespace B -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; [void][B.K]::SetThreadExecutionState([uint32]2147483651); while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { Start-Sleep 3 }`], { stdio: 'ignore', windowsHide: true }).unref();
/* HEADED=1: in a window on the screen, as a player has it: the picture then goes the whole way to the screen (on a laptop from the
   card of the game to the one the screen hangs on). It lies over whatever the owner of the machine does: tell him first */
const HEADED = !!process.env.HEADED;
/* Chrome of a player paints the page (the panels over the city) with Skia Graphite, over a Direct3D of its own; the Chromium of
   the tools still has the older painter unless told, and the freezes of the players could not be seen here (2026-12-30). GANESH=1: the older one */
const GRAPHITE = process.env.GANESH ? [] : ['--enable-skia-graphite', '--enable-features=SkiaGraphite'];
/* CHROME=<folder>: the Chrome installed on the machine, as its owner has it, in a window (HIDDEN=1: without one), with a profile of its own in that
   folder, at the rate of the screen: the nearest to what a player has. tools/play.mjs plays in it */
let cx = null, chrome = '';
const MEASURE = ['--enable-precise-memory-info', '--mute-audio'];
if (process.env.CHROME) {
  const c = await launchChrome({ profile: path.resolve(process.env.CHROME), hidden: !!process.env.HIDDEN, args: [...MEASURE, ...(process.env.HIDDEN ? [`--window-size=${VW},${VH}`] : []), '--enable-features=SkiaGraphite'] });
  browser = c.browser; renderer = c.renderer; close = c.close; cx = c.context; chrome = c.version;
} else {
  const launched = await launchBrowser({ headless: !HEADED, args: ['--no-sandbox', ...(HEADED ? ['--start-maximized', '--mute-audio'] : []), ...FREE, ...GRAPHITE, '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'] });
  browser = launched.browser; renderer = launched.renderer; chrome = browser.version(); cx = await browser.newContext({ viewport: HEADED ? null : { width: VW, height: VH } });
}
page = await cx.newPage();
if (process.env.CHROME) { for (const p of cx.pages()) if (p !== page) await p.close(); const c = await cx.newCDPSession(page); await c.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${PORT}`, storageTypes: 'local_storage' }); await c.detach(); }   // the settings of the last run
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
await page.addInitScript(([lite, gfx]) => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); if (lite) localStorage.setItem('dpils-lite', lite); if (gfx) localStorage.setItem('dpils.gfx', JSON.stringify({ level: 'auto', own: JSON.parse(gfx), fps: 0 })); } catch (e) {} }, [process.env.LITE || '', process.env.GFX || '']);

/* COLD=1: every program is one the driver of the card has never seen, as at the first visit after a new version of the page.
   The driver keeps what it has made of a program on the disk, by its code, and after a few runs of the bench everything is
   there: the first shot, the first blast went smoothly here while they stopped the game of the player for half a second
   (2026-12-27). A number of this run's own goes into every program, in a test that never holds */
if (process.env.COLD) await page.addInitScript(salt => {
  const put = WebGL2RenderingContext.prototype.shaderSource, kinds = new WeakMap(), make = WebGL2RenderingContext.prototype.createShader;
  WebGL2RenderingContext.prototype.createShader = function (t) { const s = make.call(this, t); if (s) kinds.set(s, t); return s; };
  WebGL2RenderingContext.prototype.shaderSource = function (s, src) {
    const at = src.lastIndexOf('void main'), open = at < 0 || !src.startsWith('#version 300') ? -1 : src.indexOf('{', at); if (open > 0) src = src.slice(0, open + 1) + (kinds.get(s) === 0x8b30 ? ` if (gl_FragCoord.x < -${salt}) discard; ` : ` if (float(gl_VertexID) < -${salt}) { gl_Position = vec4(${salt}); return; } `) + src.slice(open + 1);
    put.call(this, s, src);
  };
}, (1 + Math.random() * 1e4).toFixed(5));

/* FIRSTS=1: which programs meet the card for the first time after the load. Asked for and linked is not yet built: Direct3D
   makes a variant of a program at its first draw with vertices of these kinds into a picture of this kind, in the process
   of the card with everything waiting. GET /__bench/firsts: [the second of the page, the program, its vertices, the pictures] of each
   such first since the page was ready (or since the last reading) */
if (process.env.FIRSTS) await page.addInitScript(() => {
  const G = WebGL2RenderingContext.prototype, src = new WeakMap(), of = new WeakMap(), names = new WeakMap(), ids = new WeakMap(), cheap = new Set(), seen = new Set(), out = window.__firsts = []; let gl = null, owner = null, prog = null, vao = null, fb = null, n = 0;
  const id = o => { if (!o) return 0; let k = ids.get(o); if (!k) ids.set(o, k = ++n); return k; }, wrap = (o, f, pre) => { const was = o[f]; o[f] = function (...a) { pre.call(this, a); return was.apply(this, a); }; };
  wrap(G, 'shaderSource', a => src.set(a[0], a[1])); wrap(G, 'attachShader', a => { const l = of.get(a[0]) || []; l.push(a[1]); of.set(a[0], l); });
  wrap(G, 'useProgram', function (a) { prog = a[0]; owner = this; }); wrap(G, 'bindVertexArray', a => { vao = a[0]; }); wrap(G, 'bindFramebuffer', a => { if (a[0] !== 0x8ca8) fb = a[1]; });
  const nameOf = p => { let k = names.get(p); if (!k) { const v = (of.get(p) || []).map(s => src.get(s) || '').join('\n'), g = r => (v.match(r) || [])[1] || ''; k = `${g(/SHADER_TYPE (\w+)/)} ${g(/SHADER_NAME (\S+)/)} ${[...new Set([...v.matchAll(/^#define (USE_\w+|DEPTH_PACKING \d+|NO_\w+|ALPHATEST|DOUBLE_SIDED|FLIP_SIDED)/gm)].map(m => m[1].replace('USE_', '')))].join(' ')} · ${[...v.matchAll(/^\s*(?:uniform|attribute|in) \w+(?: \w+)? (u[A-Z]\w+|a[A-Z]\w+)/gm)].map(m => m[1]).slice(-8).join(' ')}`; names.set(p, k); } return k; };
  const note = c => {
    if (!prog || owner !== c || c.canvas?.id !== 'view' && c.canvas?.width < 300) return; const q = id(prog) + '/' + id(vao) + '/' + id(fb); if (cheap.has(q)) return; cheap.add(q); gl = c;
    const at = [], m = c.getProgramParameter(prog, 0x8b89) || 0; for (let i = 0; i < m; i++) { const a = c.getActiveAttrib(prog, i); if (!a || a.name.startsWith('gl_')) continue; const l = c.getAttribLocation(prog, a.name), on = c.getVertexAttrib(l, 0x8622); at.push(a.name + ':' + (on ? [c.getVertexAttrib(l, 0x8623), c.getVertexAttrib(l, 0x8625).toString(16), c.getVertexAttrib(l, 0x886a) ? 'n' : '', c.getVertexAttrib(l, 0x88fe) ? 'i' : ''].join('') : '-')); }
    let to = 'screen'; if (fb) { to = ''; for (let i = 0; i < 4; i++) { const t = c.getFramebufferAttachmentParameter(0x8ca9, 0x8ce0 + i, 0x8cd0); if (t) to += [c.getFramebufferAttachmentParameter(0x8ca9, 0x8ce0 + i, 0x8211), c.getFramebufferAttachmentParameter(0x8ca9, 0x8ce0 + i, 0x8212)].map(x => x.toString(16)).join('x') + ' '; } to ||= 'depth'; }
    const key = id(prog) + '|' + at.sort().join(' ') + '|' + to; if (seen.has(key)) return; seen.add(key); if (window.__city) out.push([+(performance.now() / 1000).toFixed(2), window.__city.STATE.warmView ? 'covered' : window.__city.STATE.mp ? 'fight' : 'lobby', nameOf(prog), at.join(' '), to]);
  };
  for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) wrap(G, f, function () { note(this); });
  const ge = G.getExtension; G.getExtension = function (n) { const e = ge.call(this, n), c = this; if (e && /multi_draw/i.test(n) && !e.__w) { e.__w = 1; for (const f of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) { const was = e[f]; e[f] = function (...a) { note(c); return was.apply(e, a); }; } } return e; };
});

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
async function spikes(run, least) {
  const cdp = await cx.newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  const result = await run(), { profile: p } = await cdp.send('Profiler.stop'); await cdp.detach();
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
/* What a player does, step by step, and the frames that came late in each: steps ['mark', name], ['wait', ms], ['key', code],
   ['down'], ['up'], ['wheel', dy], ['safe', 0 or 1], ['near', bots], ['pitch', radians], ['js', text], ['die'], ['respawn', the number of
   a place or 'rand'] (after 3.3 s on the screen of the dead), ['fell', 1 in the head] (the nearest bot falls to the player),
   ['move', {x, z, tx, tz}] (from now on he sprints there and back, his head thrown about; {}: only the head; ['move'] stops him),
   ['event', 'holy', 'siege', 'drones', 'cargo', 'storm' or ''] (the ones that go on are stopped, this one begins). Of a page just loaded it tells what the game gets
   ready only when it is first needed. traced: with what the process of the card did in the late ones */
function event(v) {   // those that go on are stopped, this one begins: 'ok', or why not
  for (const stop of ['holyStop', 'siegeStop', 'dronesStop', 'cargoRemove']) game[stop](); if (game.storm) { game.match.n = -1; game.stepMatch(); }
  return v ? ({ holy: () => game.holyStart(), siege: () => game.siegeStart(), drones: () => game.dronesStart(), cargo: () => { game.cargoDrop(); return 'ok'; }, storm })[v]() : 'ok';
}
/* The autopilot: its files are read anew when they have changed, so that it is worked on without another load of the city. cpu: the seconds
   of processor each process of the browser spent a second: the one of the card has a single thread that all the calls of the game go through */
const fresh = f => { const p = path.join(import.meta.dirname, f); return import(pathToFileURL(p).href + '?' + statSync(p).mtimeMs); };
async function pilot(o) {
  const { fly } = await fresh('pilot.mjs'), hands = await fresh('pilot-page.mjs'), cdp = await browser.newBrowserCDPSession(), procs = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const before = errs.length, never = 1e9, TRACE = ['gpu', 'gpu.angle', 'gpu.dawn', 'viz', 'toplevel', 'blink.user_timing', 'devtools.timeline']; near = 0; game.holyNext(never); game.siegeNext(never); game.dronesNext(never); game.cargoNext(never);   // no event but that of the scene
  try {
    if (o.trace) await browser.startTracing(page, { categories: TRACE }); lastTrace = null;
    const play = () => fly({ root: ROOT, page, game: () => game, world, me, at, car, event, hands, procs, traced: async () => { if (o.trace) lastTrace = await browser.stopTracing(); }, life: m => { life = m; const p = me(); if (m && p) p.protectUntil = 0; } }, o), held = o.spikes ? await spikes(play, o.spikes) : null, out = held ? held.result : await play(); if (held) { delete held.result; out.spikes = held; }   // spikes: what the page's processor was busy with in its stretches longer than so many ms
    return { ...out, errs: errs.slice(before).filter(e => !/^warning: (THREE\.WebGLProgram|house |shops: )/.test(e)) };
  } finally { life = ''; safe = true; await cdp.detach().catch(() => {}); await page.evaluate(() => { window.__pilot?.stop(); window.__rec?.take(); }).catch(() => {}); }
}
let lastTrace = null;
async function play(steps, traced) {
  if (traced) await browser.startTracing(page, { categories: ['gpu', 'gpu.angle', 'devtools.timeline', 'blink.user_timing', 'v8', ...(process.env.TRACE || '').split(',').filter(Boolean)] });
  await page.evaluate(PAGE_FN.late);
  for (const [what, v] of steps) {
    if (what === 'mark') await page.evaluate(m => { window.__late.mark = m; performance.mark('STEP ' + m); }, v);
    else if (what === 'wait') await page.waitForTimeout(v); else if (what === 'key') await page.keyboard.press(v);
    else if (what === 'down') await page.mouse.down(); else if (what === 'up') await page.mouse.up(); else if (what === 'wheel') await page.mouse.wheel(0, v);
    else if (what === 'safe') safe = !!v; else if (what === 'near') near = v; else if (what === 'hold') await page.keyboard.down(v); else if (what === 'release') await page.keyboard.up(v); else if (what === 'car') await car(...v);
    else if (what === 'move') { if (v?.x != null) await at({ x: v.x, z: v.z, yaw: 0 }); await page.evaluate(PAGE_FN.move, v || null); }
    else if (what === 'die') { const p = me(); game.hurt(p, p, 1000, 0, 10, [p.x, p.y, p.z]); }
    else if (what === 'respawn') { await page.evaluate(v => { const e = document.getElementById('mpRespawnAt'); e.value = String(v); e.dispatchEvent(new Event('change')); }, v ?? 'rand'); await page.waitForTimeout(3300); await page.keyboard.press('Enter'); }
    else if (what === 'event') { const said = event(v); if (v) console.log('event ' + v + ': ' + said); }
    else if (what === 'fell') { const p = me(), b = [...game.players.values()].filter(q => q.bot && q.alive).sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z))[0]; if (b) { b.protectUntil = 0; game.hurt(p, b, 1000, v ? 1 : 0, 0, [p.x, p.y, p.z], [Math.sin(-p.yaw), 0, -Math.cos(p.yaw)], 1); } }
    else if (what === 'pitch') await page.evaluate(p => { window.__city.P.pitch = p; }, v); else if (what === 'js') await page.evaluate(v);
  }
  await page.evaluate(PAGE_FN.move, null); const out = await lateOut(); safe = true; near = 0;
  if (traced) lastTrace = await browser.stopTracing(); return out;
}
const lateOut = () => page.evaluate(() => { const L = window.__late; L.on = false; return { late: L.list, seen: L.seen }; });
/* The way in, as a player has it: the page loaded anew, some time in the lobby, «Играть», and ms of the fight without
   touching anything. The frames that came late, by what was on the screen (PAGE_FN.late). traced: from the click on */
async function entry(ms, lobby, traced) {
  await load(); await page.click('#chOnline'); await page.waitForTimeout(lobby);
  if (traced) await browser.startTracing(page, { categories: ['gpu', 'gpu.angle', 'devtools.timeline', 'blink.user_timing', 'v8', ...(process.env.TRACE || '').split(',').filter(Boolean)] });
  await page.evaluate(PAGE_FN.late); await page.evaluate(() => { window.__late.mark = 'in'; performance.mark('STEP in'); }); await page.click('#goPlay');
  await page.waitForFunction(() => window.__city.STATE.mp, null, { timeout: 60000, polling: 200 }); await page.waitForTimeout(ms);
  const out = await lateOut(); if (traced) lastTrace = await browser.stopTracing(); ready = true; return out;
}
// a car of this kind brought to (x, z) with its nose on the course yaw (degrees), the player at the driver's door: KeyE is the next step
async function car(kind, x, z, yaw) {
  const p = me(), a = -yaw * Math.PI / 180, own = game.cars.get(p.id); if (own) own.x += 5000;   // the last one is far now, or the server gives no other
  await at({ x: x - Math.cos(a) * 1.7, z: z + Math.sin(a) * 1.7, yaw }); p.car = kind; await page.waitForTimeout(150);
  await page.evaluate(([x, z, yaw]) => { const C = window.__city; C.MP.ws.send(JSON.stringify({ t: 'park', x, y: C.walkLift(x, z), z, yaw, pitch: 0, roll: 0 })); }, [x, z, a]);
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
  await page.waitForFunction(() => {   // and what it was busy with, by the words of its bar: [the step, the second it began]
    const t = (document.getElementById('progress')?.textContent || '').trim(), L = window.__steps ||= []; if (t && L.at(-1)?.[0] !== t) L.push([t, +(performance.now() / 1000).toFixed(1)]); return window.__city || /^Ошибка/.test(t);
  }, null, { timeout: 600000, polling: 100 });
  steps = await page.evaluate(() => window.__steps); return loaded = Date.now() - t0;
}
async function join() {
  await page.click('#chOnline'); await page.click('#goPlay');
  await page.waitForFunction(() => window.__city.STATE.mp, null, { timeout: 60000, polling: 200 });
}
/* What the load has left behind in this process is given back before anything is measured: with 1.4 GB here and 7 in Chrome a laptop of 16 GB began to
   read its paging file in the first seconds of the fight, and the stalls were taken for those of the game (2027-01-01) */
v8.setFlagsFromString('--expose-gc'); const tidy = vm.runInNewContext('gc');
async function enter() { const ms = await load(); await join(); await page.waitForTimeout(2500); await at({ x: -1479, z: 1296, yaw: 326 }); tidy(); ready = true; return { ms }; }
/* ENTRY=1: the very first way in of this browser, traced (its rows are printed, the trace waits at /__bench/lasttrace): what the painter
   of the page has made once it keeps, so a second one in the same browser shows nothing */
const t0 = Date.now(), first = process.env.ENTRY ? await entry(8000, 3000, true) : await enter();
if (process.env.ENTRY) { for (const l of first.late) console.log('late ' + JSON.stringify(l)); await at({ x: -1479, z: 1296, yaw: 326 }); }
console.log(`bench: ready on http://127.0.0.1:${PORT} — ${renderer} — in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
