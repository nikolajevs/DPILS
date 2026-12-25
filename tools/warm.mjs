#!/usr/bin/env node
/* A warm headless browser for the view checks: the city is loaded ONCE and kept in memory, every following
   tools/shots.js run only moves the camera and takes pictures — seconds instead of a full load each time.

   Run: node tools/warm.mjs            (one port, WARM_PORT=8771 by default; VW/VH set the viewport)
        AREA=-1487,1263,350 node tools/warm.mjs   only the city within 350 m of that point (x,z,r; more places after a
                                       ';'), without the players and the lobby: the quick check of one place without a
                                       video card (tools/quick.mjs)
   It serves the repository itself (three.js CDN addresses rewritten to node_modules, as in shot-items.mjs),
   loads the page, enters the free camera view (P.fly on, HUD hidden) and answers on the same port:

     GET  /__warm/status          {ready, renderer, errs, areas} — shots.js probes this and uses the warm page when ready
     GET  /__warm/shot?t=0|1|2|h<hour>&x=..&z=..&h=..&tx=..&tz=..&th=..&fov=60[&w=1100&vh=700]   → JPEG of the view
     GET  /__warm/errs            collected console errors/warnings since the last call (and clears them)
     POST /__warm/reload          reload the page (after changed data/src) and enter the free camera view again;
                                  ?area=x,z,r[;…] — with these places instead, ?area=all — with the whole city
     POST /__warm/eval            body: JS expression evaluated in the page, JSON result (for custom checks)

   LITE=1 / LITE=0 set the page's localStorage['dpils-lite'] (src/render/device.js: the built-in Intel graphics' level,
   resolution and lighter geometry, or not), as in tools/shots.js.
   Requests are served one at a time (a single page). State persists between shots: time, camera and whatever
   /__warm/eval changed — POST /__warm/reload returns a clean view. Without a video card a frame is drawn only for a
   picture (STATE.still, tools/quick.mjs): STILL=0 draws them all, to measure the drawing. Stop with Ctrl+C or by killing the process. */
import http from 'node:http';
import { launchBrowser } from './browser.js';
import { areasOf, enterView, inAreas, outside, preparePage, sendFile, stillOn, takeShot, waitCity } from './quick.mjs';

const PORT = +(process.env.WARM_PORT || 8771);
const VW = +(process.env.VW || 1100), VH = +(process.env.VH || 700);
let areas = process.env.AREA ? areasOf(process.env.AREA) : null;

let page = null, ready = false, renderer = '';
const errs = [];
let busy = Promise.resolve();
const serial = fn => { const p = busy.then(fn); busy = p.catch(() => {}); return p; };   // one page — one job at a time

async function shot(q) {
  const n = k => +(q.get(k) || 0);
  await page.setViewportSize({ width: n('w') || VW, height: n('vh') || VH });
  return takeShot(page, q.get('t') || '0', { x: n('x'), z: n('z'), h: q.get('h') || 0, tx: n('tx'), tz: n('tz'), th: q.get('th') || 0, fov: n('fov') || 60 });
}
async function reload(area) {
  if (area) {
    areas = area === 'all' ? null : areasOf(area);
    await page.evaluate(a => localStorage.setItem('dpils-tool-areas', a), JSON.stringify(areas));
  }
  ready = false; errs.length = 0; await page.reload({ waitUntil: 'load' }); await waitCity(page); await enterView(page); ready = true;
}

const body = req => new Promise((res, rej) => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); }); req.on('end', () => res(b)); req.on('error', rej); });
const json = (res, obj, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/__warm/status') return json(res, { ready, renderer, errs: errs.length, areas });
    if (u.pathname === '/__warm/errs') return json(res, errs.splice(0));   // available before ready too: to debug a stuck load
    if (u.pathname.startsWith('/__warm/')) {   // the control endpoints need the loaded city; static files below do not
      if (!ready) return json(res, { error: 'not ready' }, 503);
      if (u.pathname === '/__warm/shot') {
        const [x, z, tx, tz] = ['x', 'z', 'tx', 'tz'].map(k => +u.searchParams.get(k));
        if (areas && !(inAreas(areas, x, z) && inAreas(areas, tx, tz))) return json(res, { error: `the view is outside AREA, nothing is built there: POST /__warm/reload?area=${tx},${tz},350` }, 409);
        const buf = await serial(() => shot(u.searchParams)); res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(buf);
      }
      if (u.pathname === '/__warm/reload' && req.method === 'POST') {
        await serial(() => reload(u.searchParams.get('area')));
        return json(res, { ok: true });
      }
      if (u.pathname === '/__warm/eval' && req.method === 'POST') { const code = await body(req); const result = await serial(() => page.evaluate(code)); return json(res, { result }); }
      return json(res, { error: 'unknown endpoint' }, 404);
    }
  } catch (e) { return json(res, { error: String(e.message || e).slice(0, 500) }, 500); }
  sendFile(u.pathname, res);   // the page itself
});
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));

const launched = await launchBrowser();
renderer = launched.renderer;
page = await launched.browser.newPage({ viewport: { width: VW, height: VH } });
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !outside(areas, m.text())) errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
console.log(`warm: loading ${areas ? 'the places of AREA' : 'the city'} on http://127.0.0.1:${PORT}/ …`);
await preparePage(page, { areas, still: stillOn(launched.gpu) });
await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
try { await waitCity(page); } catch (e) { console.log('warm: LOAD FAIL ' + e.message + '\n' + errs.join('\n')); process.exit(2); }
await enterView(page);
ready = true;
console.log(`warm: ready on http://127.0.0.1:${PORT} (${launched.gpu ? 'GPU' : 'SwiftShader'}) — tools/shots.js will use it automatically`);
