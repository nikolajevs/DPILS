#!/usr/bin/env node
/* poles.js: the poles of the streets as the page builds them (COL entries tagged POLE_TAG of src/world/data.js — the lamps,
   the signals, the signs, the poles of the tram wires, the signs of the stops and the car parks), for the bots of the
   server (server/world.mjs walkable). The page builds them from the streets at load, the server does not: this tool
   loads the city in a headless browser and writes their places down.
   Usage: a static server at the root of the repository (python3 -m http.server 8765 --bind 127.0.0.1, or set URL),
   then node tools/poles.cjs. On SwiftShader the city takes a few minutes to build. Run it again after a change to the
   streets, the lamps, the signals or the stops. */
'use strict';
const fs = require('fs'), path = require('path');
const { launchBrowser } = require('./browser.js');
const URL = process.env.URL || 'http://127.0.0.1:8765/index.html';
(async () => {
  const { browser: b } = await launchBrowser();
  const p = await b.newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  // the city loads only after a successful auth (src/boot.js): seed an account, as tools/shots.js does
  await p.addInitScript(() => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); } catch (e) {} });
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__city, null, { timeout: 1800000, polling: 2000 });
  const out = await p.evaluate(async () => {
    const D = await import('/src/world/data.js'), C = D.COL, r = [];
    for (let i = 0; i < C.s.length / 6; i++) if (C.s[i * 6 + 5] === D.POLE_TAG) r.push(+C.s[i * 6].toFixed(2), +C.s[i * 6 + 1].toFixed(2), +C.s[i * 6 + 4].toFixed(3));
    return r;
  });
  await b.close();
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  const head = fs.readFileSync(path.join(__dirname, '..', 'poles.js'), 'utf8').split('\nwindow.POLES')[0];
  fs.writeFileSync(path.join(__dirname, '..', 'poles.js'), head + '\nwindow.POLES = ' + JSON.stringify(out) + ';\n');
  console.log('poles.js:', out.length / 3, 'poles');
})();
