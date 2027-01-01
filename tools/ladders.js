#!/usr/bin/env node
/* The fire ladders of the city for the game server: the page places them when it builds the city (src/buildings/ladders.js
   buildLadders — every wall, fence and lamp of the model takes part, so the server cannot place them by itself), and the
   bots of the server climb them (server/bots.mjs). This tool builds the city in a headless Chromium, takes the ladders
   the page placed and writes them to ladders.js at the root, which server/world.mjs reads.

   Run it again when the ladders move (a change of their rules in ladders.js, of the houses, roofs, fences or lamps):
   node tools/ladders.js   — it needs a static server at the root (URL, http://127.0.0.1:8765/index.html by default:
   python -m http.server 8765 --bind 127.0.0.1) and Playwright with a Chromium, as tools/shots.js.

   The ladders of a landmark (ladderAdd: the TV tower) are not in the file: the server takes them from the plan of the landmark.

   A ladder is 8 numbers: the foot on the face of the wall x, z (m), the outward normal nx, nz, the ground at the foot g,
   the top of the wall wt, the roof behind it yr (absolute heights in the frame of the city, as the server's ground) and
   1 for a pitched roof (the bots keep to the flat ones). */
'use strict';
const fs = require('fs');
const path = require('path');
const { launchBrowser } = require('./browser.js');
const URL = process.env.URL || 'http://127.0.0.1:8765/index.html';

(async () => {
  const { browser: b } = await launchBrowser();
  const p = await b.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(String(e)));
  // the city loads only after a successful auth (src/boot.js waits for src/ui/auth.js authReady): a local account, as tools/shots.js
  await p.addInitScript(() => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); } catch (e) {} });
  await p.goto(URL, { waitUntil: 'load' });
  try { await p.waitForFunction(() => window.__city, null, { timeout: 900000, polling: 500 }); } catch (e) { console.log('LOAD FAIL\n' + errs.join('\n')); await b.close(); process.exit(2); }
  const list = await p.evaluate(async () => {
    const m = await import('/src/buildings/ladders.js');   // the very module the page built them with
    const r = v => Math.round(v * 100) / 100, out = [];
    for (const L of m.LAD) if (!L.own) out.push(r(L.x), r(L.z), r(L.nx), r(L.nz), r(L.g), r(L.wt), r(L.yr), L.pitched ? 1 : 0);
    return out;
  });
  await b.close();
  if (!list.length) { console.log('no ladders came out of the page\n' + errs.join('\n')); process.exit(1); }
  const file = path.join(__dirname, '..', 'ladders.js');
  fs.writeFileSync(file, '/* The fire ladders up to the roofs as the page places them (src/buildings/ladders.js), for the bots of the game server: written by tools/ladders.js.\n   8 numbers a ladder: x, z, nx, nz, g, wt, yr, pitched */\nwindow.LADDERS = ' + JSON.stringify(list) + ';\n');
  console.log(`${list.length / 8} ladders -> ${path.relative(process.cwd(), file)}`);
})().catch(e => { console.error(e); process.exit(1); });
