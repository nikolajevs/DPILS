#!/usr/bin/env node
/* Renders views of the city to JPEG files in a headless Chromium, and reports what the page wrote to the console as
   errors or warnings: the check of a change "in the browser" when no screen is at hand (a cloud session).

   Usage: node tools/shots.js <out dir> <time> <view> [<view> …]
     time  0 day, 1 evening, 2 night (the fixed times of the training), or h<hour> — the server's day stopped at that
           hour (0…24, e.g. h5.2 the dawn, h19 the sunset, h20.3 the blue dusk; src/render/lighting.js)
     view  name:x,z,h:tx,tz,th[:fov]
           x, z    the camera in the frame of the city (metres, x east, z south, Vienības laukums ≈ −1487, 1263);
           tx, tz  the point it looks at;
           h, th   heights of the camera and of that point above the ground AT THAT POINT (tx, tz), so both follow
                   the terrain; fov in degrees (60 by default).
   Example: node tools/shots.js shots 0 square:-1440,1300,25:-1487,1263,0:60 bridge:-1760,1640,15:-1690,1712,0
   From the latitude and longitude the page shows in the corner: x = (lon − 26.54) · 62438.48, z = (55.8825 − lat) · 111292.73,
   and a heading c (degrees, 0 north, 90 east) looks along (sin c, −cos c) in x, z.

   If a warm browser (tools/warm.mjs, WARM= its address, http://127.0.0.1:8771 by default) is running and ready, the
   views are taken from its already loaded city — seconds per run, no reload; after changed data/src POST its
   /__warm/reload first. Otherwise it needs a static server at the root of the repository (python3 -m http.server
   8765 --bind 127.0.0.1, or set URL) and Playwright with a Chromium (npm i -D playwright && npx playwright install
   chromium, unless one is installed).
   WebGL runs on the GPU when one is available (tools/browser.js probes the renderer and falls back to SwiftShader
   on machines without a GPU, e.g. CI). On SwiftShader the city takes 3–5 minutes to build and each frame up to a
   few minutes: run one at a time, in the background, and give it time; on the GPU it is tens of seconds. VW and VH
   set the size (1100 × 700). The views are drawn at the level the page picks for this browser: «высокая» at the full
   resolution on SwiftShader and on a video card of its own. LITE=1 draws them as on Intel's built-in graphics (the
   «низкая» of «авто» at 0.75 of the pixels and the lighter geometry, src/render/device.js), LITE=0 as on any other
   computer (on an Intel machine too): the page's localStorage['dpils-lite']. A warm browser takes it at its start. */
'use strict';
const { launchBrowser } = require('./browser.js');
const URL = process.env.URL || 'http://127.0.0.1:8765/index.html';
const WARM = process.env.WARM || 'http://127.0.0.1:8771';

// the warm path: a tools/warm.mjs daemon keeps the city loaded; we only ask it for pictures
async function warmRun(out, t, views) {
  let st = null;
  try { const r = await fetch(WARM + '/__warm/status', { signal: AbortSignal.timeout(1500) }); if (r.ok) st = await r.json(); } catch (e) { /* no warm server */ }
  if (!st || !st.ready) return false;
  await fetch(WARM + '/__warm/errs');   // drop the errors of previous runs
  const w = +(process.env.VW || 1100), vh = +(process.env.VH || 700);
  for (const v of views) {
    const [name, pos, tgt, fov] = v.split(':'), [x, z, h] = pos.split(',').map(Number), [tx, tz, th] = tgt.split(',').map(Number);
    const q = new URLSearchParams({ t, x, z, h, tx, tz, th, fov: +fov || 60, w, vh });
    const r = await fetch(WARM + '/__warm/shot?' + q, { signal: AbortSignal.timeout(600000) });
    if (!r.ok) { console.log('WARM SHOT FAIL ' + name + ': ' + (await r.text()).slice(0, 300)); process.exit(2); }
    require('fs').writeFileSync(`${out}/${name}.jpg`, Buffer.from(await r.arrayBuffer())); console.log('shot', name, '(warm)');
  }
  const errs = await (await fetch(WARM + '/__warm/errs')).json();
  if (errs.length) console.log('CONSOLE:\n' + [...new Set(errs)].slice(0, 100).join('\n'));
  return true;
}

(async () => {
  const [out, t, ...views] = process.argv.slice(2);
  if (!out || t === undefined || !views.length) { console.error('usage: node tools/shots.js <out dir> <time 0|1|2|h<hour>> name:x,z,h:tx,tz,th[:fov] …'); process.exit(1); }
  require('fs').mkdirSync(out, { recursive: true });
  if (await warmRun(out, t, views)) return;
  const { browser: b } = await launchBrowser();
  const p = await b.newPage({ viewport: { width: +(process.env.VW || 1100), height: +(process.env.VH || 700) } });
  const errs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); }); p.on('pageerror', e => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  // the city loads only after a successful auth (src/boot.js waits for src/ui/auth.js authReady): seed an account
  // before the page loads, as tools/shot-items.mjs does
  await p.addInitScript(lite => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); if (lite === '0' || lite === '1') localStorage.setItem('dpils-lite', lite); } catch (e) {} }, process.env.LITE || '');
  await p.goto(URL, { waitUntil: 'load' });
  try { await p.waitForFunction(() => window.__city, null, { timeout: 600000, polling: 500 }); } catch (e) { console.log('LOAD FAIL\n' + errs.join('\n')); await b.close(); process.exit(2); }
  await p.evaluate(t => { document.getElementById('start').hidden = true; document.getElementById('auth').hidden = true; const c = window.__city; c.STATE.started = true; c.showTime(t); c.P.fly = true; document.getElementById('hud').hidden = true; }, t);   // the free camera of the tools: P.fly, no game
  // the city shown at once: outside a fight src/ui/startfx.js fades it out (its observer of the start card runs after the
  // card is hidden, so the class goes on after it)
  await p.evaluate(() => new Promise(r => setTimeout(() => { const v = document.getElementById('view'); v.style.transition = 'none'; v.classList.add('shown'); r(); })));
  for (const v of views) {
    const [name, pos, tgt, fov] = v.split(':'), [x, z, h] = pos.split(',').map(Number), [tx, tz, th] = tgt.split(',').map(Number);
    await p.evaluate(([x, z, h, tx, tz, th, fov]) => { const c = window.__city, P = c.P, g = c.terrainH(tx, tz); P.x = x; P.z = z; P.y = g + h; const dx = tx - x, dz = tz - z;
      P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(g + th - P.y, Math.hypot(dx, dz)); c.camera.fov = fov; c.camera.updateProjectionMatrix(); }, [x, z, h, tx, tz, th, +fov || 60]);
    await p.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n >= 3 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 84, timeout: 600000 }); console.log('shot', name);
  }
  if (errs.length) console.log('CONSOLE:\n' + [...new Set(errs)].slice(0, 100).join('\n'));
  await b.close();
})();
