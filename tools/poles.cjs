#!/usr/bin/env node
/* poles.js and trunks.js: the poles of the streets as the page builds them (COL entries tagged POLE_TAG of src/world/data.js — the lamps,
   the signals, the signs, the poles of the tram wires, the signs of the stops and the car parks), for the bots of the
   server (server/world.mjs walkable), and every tree trunk the page plants (src/world/trees.js: the lidar's, moved off the
   houses and the streets, the woods', the ones set by hand) as x, z in decimetres and the radius in centimetres
   (src/game/solids.js trunkR). The page builds them from the streets at load, the server does not: this tool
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
    const T = await import('/src/world/trees.js'), { trunkR } = await import('/src/game/solids.js'), t = [];
    for (const tile of T.treeTiles.values()) { const l = tile.list; for (let i = 0; i < l.length; i += 6) { const R = Math.round(trunkR(l[i + 2], l[i + 3], l[i + 5]) * 100); if (R) t.push(Math.round(l[i] * 10), Math.round(l[i + 1] * 10), R); } }
    return { r, t };
  });
  await b.close();
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  const put = (file, key, list) => { const f = path.join(__dirname, '..', file), head = fs.readFileSync(f, 'utf8').split('\nwindow.' + key)[0]; fs.writeFileSync(f, head + '\nwindow.' + key + ' = ' + JSON.stringify(list) + ';\n'); console.log(file + ':', list.length / 3); };
  put('poles.js', 'POLES', out.r); put('trunks.js', 'TRUNKS', out.t);
})();
