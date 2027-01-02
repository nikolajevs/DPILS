#!/usr/bin/env node
/* What the game costs a phone (docs/mobile/): how much it downloads, how much memory of the video card and of the tab it
   takes while it loads, in the lobby and in a fight, how many triangles and calls a frame has. The built game in a headless Chromium that
   says it is a phone: a touch screen of 844 × 390, 3 pixels to a CSS pixel, so the page takes its «низкая» by itself.

   Usage: npm run build && node tools/phone.mjs        about two minutes without a video card
     PACK=0|astc|bc   the pictures as they are, or packed into that format (localStorage 'dpils-pack', src/render/pack.js);
                      astc by default, as a phone has it: a computer's software renderer would not pack by itself
     SHOT=file.jpg    the frame of the fight at the end, without the buttons and panels (minutes more without a video card)
     AGAIN=1          the visits instead of the fight: what the first one downloads, and what the second one does when the
                      browser has thrown its cache out, as phones do; the files the phone keeps itself stay (sw.js)
     CACHE=0          without the files the phone keeps (localStorage 'dpils-cache', src/core/phone-cache.js)
     DIST, PORT       the built game (dist), the port of its server (8790); the page comes through the next port, where
                      what really goes over the network is counted

   Without a video card the big calls are left out: they change none of the numbers and take minutes. For SHOT they are left
   out only while the fight begins: the page has to answer the server in time.
   The megabytes, the triangles and the calls are those of a phone. The seconds and milliseconds are of this machine: compare
   them only with another run on it. One browser at a time: the city takes about 4 GB of memory with it. */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { launchBrowser } from './browser.js';

const ROOT = path.resolve(import.meta.dirname, '..'), PORT = +process.env.PORT || 8790, BASE = `http://127.0.0.1:${PORT + 1}`, AGAIN = process.env.AGAIN === '1', CACHE = process.env.CACHE ?? '1';
const PACK = process.env.PACK ?? 'astc', SHOT = process.env.SHOT || '', data = mkdtempSync(path.join(tmpdir(), 'dpils-phone-'));
const sleep = ms => new Promise(r => setTimeout(r, ms)), mb = b => (b / 1048576).toFixed(b < 1e8 ? 1 : 0).replace('.', ',') + ' МБ';

const file = n => path.join(data, n + '.json');
const server = spawn(process.execPath, ['server/index.mjs'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT: String(PORT), STATIC: process.env.DIST || 'dist', SERVERS: '1', MATCH: 'off', EVENTS: 'off', MODERATION: 'off', DAC_HISTORY: 'off',
  ACCOUNTS: file('accounts'), LEADERBOARD: file('leaders'), TEAMS: file('teams'), STASH: file('stash') } });
let browser = null;
// what goes over the network, by kind: [answers, bytes]. The page itself cannot tell: a file of its service worker looks downloaded to it
let wire = {};
const kindOf = f => /\.glb$/.test(f) ? 'модели' : /\.(webp|avif|png|jpg|svg)$/.test(f) ? 'картинки' : /\.(mp3|ogg|wav|m4a)$/.test(f) ? 'звуки' : /^\/assets\/.*\.(js|css)$/.test(f) ? 'код' : /\.js$/.test(f) && f !== '/sw.js' ? 'данные города' : 'прочее';
http.createServer((q, s) => {
  q.pipe(http.request({ host: '127.0.0.1', port: PORT, path: q.url, method: q.method, headers: q.headers }, a => {
    const k = wire[kindOf(q.url.split('?')[0])] ||= [0, 0]; k[0]++; a.on('data', c => { k[1] += c.length; });
    s.writeHead(a.statusCode, a.headers); a.pipe(s);
  }).on('error', () => s.destroy()));
}).on('upgrade', (q, c, head) => {
  const s = net.connect(PORT, '127.0.0.1', () => { s.write(`GET ${q.url} HTTP/1.1\r\n` + q.rawHeaders.map((h, i) => (i % 2 ? h + '\r\n' : h + ': ')).join('') + '\r\n'); s.write(head); c.pipe(s); s.pipe(c); });
  for (const [a, b] of [[c, s], [s, c]]) { a.on('error', () => b.destroy()); a.on('close', () => b.destroy()); }
}).listen(PORT + 1, '127.0.0.1').unref();
async function stop(code) { if (browser) await browser.close().catch(() => {}); server.kill(); await sleep(300); rmSync(data, { recursive: true, force: true }); process.exit(code); }
server.on('exit', code => { if (code) { console.error('the server did not start: is the port ' + PORT + ' free?'); stop(1); } });

try {
  for (let i = 0; ; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch (e) { /* not yet */ } if (i > 100) throw new Error('no answer from the server'); await sleep(200); }
  const name = 'T' + Math.random().toString(36).slice(2, 9);
  const auth = async (door, body) => (await fetch(BASE + '/auth/' + door, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const acc = await auth('nick', { key: (await auth('register', { email: name + '@example.com', pass: 'test1234' })).key, name });
  const { browser: b, gpu } = await launchBrowser(); browser = b;
  const phone = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const errs = new Set();
  await phone.addInitScript(({ acc, pack, cache, soft, skip }) => {
    localStorage.setItem('dpils.account', JSON.stringify({ name: acc.name, url: location.origin, key: acc.key })); localStorage.setItem('dpils-pack', pack); localStorage.setItem('dpils-cache', cache);
    addEventListener('DOMContentLoaded', () => {   // the steps of the loading screen: [when, its text]
      const el = document.getElementById('progress'), steps = window.__steps = []; if (!el) return;
      new MutationObserver(() => { const t = el.textContent.replace(/[:…].*$/, ''); if (t !== steps.at(-1)?.[1]) steps.push([Date.now(), t]); }).observe(el, { childList: true, characterData: true, subtree: true });
    });
    window.__skip = soft && skip; if (!soft) return;
    const P = WebGL2RenderingContext.prototype, big = 3000;   // the packing of the pictures is small calls and stays
    const wrap = (n, size) => { const f = P[n]; P[n] = function (...a) { if (!window.__skip || size(a) <= big) return f.apply(this, a); }; };
    wrap('drawElements', a => a[1]); wrap('drawArrays', a => a[2]); wrap('drawElementsInstanced', a => a[1] * a[4]); wrap('drawArraysInstanced', a => a[2] * a[3]);
    const get = P.getExtension; P.getExtension = function (n) { const e = get.call(this, n); if (e && n === 'WEBGL_multi_draw') { const f = e.multiDrawElementsWEBGL.bind(e); Object.defineProperty(e, 'multiDrawElementsWEBGL', { value(...a) { if (!window.__skip) f(...a); }, configurable: true }); } return e; };
  }, { acc, pack: PACK, cache: CACHE, soft: !gpu, skip: !SHOT });

  // the memory of the tab: its process without the files it shares (Linux only)
  const cdp = await b.newBrowserCDPSession(), tab = async () => {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo'); let most = 0;
    for (const { type, id } of processInfo) if (type === 'renderer') { try { most = Math.max(most, 1024 * /RssAnon:\s*(\d+)/.exec(readFileSync(`/proc/${id}/status`, 'utf8'))[1]); } catch (e) { /* another system */ } }
    return most;
  };
  // the most it took while the page loaded, and in which step of the loading screen: { most, step }
  const loadPeak = page => {
    const got = []; let on = true;
    (async () => { while (on) { got.push([Date.now(), await tab().catch(() => 0)]); await sleep(100); } })();
    return async () => {
      on = false; const steps = await page.evaluate(() => window.__steps), [at, most] = got.reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0]);
      return { most, step: (steps.filter(s => s[0] <= at).pop() || [0, ''])[1] };
    };
  };
  // the page opened up to the lobby → { page, load: seconds, peak: of the tab till then }
  const open = async name => {
    const page = await phone.newPage(), t0 = Date.now(); wire = {};
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.add(m.text().slice(0, 300)); }); page.on('pageerror', e => errs.add(String(e.stack || e).slice(0, 600)));
    const peakOf = loadPeak(page); await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__city || /Ошибка/.test(document.getElementById('progress')?.textContent || ''), null, { timeout: 1500000, polling: 500 }); const load = (Date.now() - t0) / 1000;
    const peak = await peakOf(), all = Object.entries(wire).sort((a, b) => b[1][1] - a[1][1]), sum = i => all.reduce((a, [, v]) => a + v[i], 0);
    console.log(`${name}: ${mb(sum(1))} (${sum(0)} запросов): ${all.filter(([, v]) => v[1] > 1e4).map(([k, v]) => k + ' ' + mb(v[1])).join(', ')}`);
    return { page, load, peak };
  };
  const { page, load, peak } = await open('скачано до лобби');
  if (AGAIN) {
    await sleep(2000);   // the last files are being written
    await (await phone.newCDPSession(page)).send('Network.clearBrowserCache'); await page.close();
    const second = await open('второй вход, кэш браузера пуст'); console.log(`на этой машине: первый вход ${load.toFixed(0)} с, второй ${second.load.toFixed(0)} с`);
    await stop(0);
  }
  const memory = async () => ({ ...await page.evaluate(() => window.__city.vram()), tab: await tab() });
  const lobby = await memory();
  const began = await page.evaluate(async soft => {
    window.__skip = soft;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    document.querySelector('#chOnline')?.click(); await wait(300); document.querySelector('#goPlay')?.click();
    for (let i = 0; i < 300 && !window.__city.STATE.mp; i++) await wait(200);
    await wait(5000); return !!window.__city.STATE.mp;
  }, !gpu);
  if (!began) throw new Error('the fight did not begin');
  const fight = await memory();
  const frame = await page.evaluate(async () => {
    const c = window.__city, next = () => new Promise(r => requestAnimationFrame(r)); let tris = 0, calls = 0, most = 0, n = 0;
    for (let k = 0; k < 8; k++) { c.P.yaw = k * Math.PI / 4; c.P.pitch = 0; for (let i = 0; i < 4; i++) await next(); const r = c.renderer.info.render; tris += r.triangles; calls += r.calls; most = Math.max(most, r.triangles); n++; }
    return { tris: tris / n, most, calls: calls / n, cpu: c.PERF.cpu, programs: c.renderer.info.programs.length, level: c.GFX.name, at: [Math.round(c.P.x), Math.round(c.P.z)], pack: c.pack, city: c.packCity };
  });
  const mln = v => (v / 1e6).toFixed(2).replace('.', ',') + ' млн';
  console.log(`видеопамять, картинки: лобби ${mb(lobby.tex)}, бой ${mb(fight.tex)}; геометрия: лобби ${mb(lobby.buf)}, бой ${mb(fight.buf)}; всего на пике ${mb(fight.peak)}`);
  if (fight.tab) console.log(`вкладка: на пике загрузки ${mb(peak.most)} («${peak.step}»), лобби ${mb(lobby.tab)}, бой ${mb(fight.tab)}`);
  console.log(`кадр (${frame.level}, бой у ${frame.at.join(', ')}): ${mln(frame.tris)} треугольников, до ${mln(frame.most)}; ${Math.round(frame.calls)} вызовов; программ ${frame.programs}`);
  console.log(`сжатие ${PACK}: картинок моделей ${frame.pack.packed} (${mb(frame.pack.before)} → ${mb(frame.pack.after)}), города ${frame.city.packed} (${mb(frame.city.before)} → ${mb(frame.city.after)})`);
  console.log(`на этой машине: загрузка ${load.toFixed(0)} с, процессор ${frame.cpu.toFixed(1)} мс на кадр`);
  if (SHOT) {
    const jpg = await page.evaluate(() => { window.__skip = false; window.__city.renderFrame(); return document.getElementById('view').toDataURL('image/jpeg', 0.9); });   // read before the browser shows it and lets it go
    writeFileSync(SHOT, Buffer.from(jpg.split(',')[1], 'base64')); console.log('снимок: ' + SHOT);
  }
  const bad = [...errs].filter(e => !/is drawn by a landmark|GL Driver Message|KHR_parallel_shader_compile/.test(e)); if (bad.length) console.log('консоль:\n' + bad.slice(0, 40).join('\n'));
  await stop(0);
} catch (e) { console.error(e); await stop(1); }
