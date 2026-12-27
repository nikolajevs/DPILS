#!/usr/bin/env node
/* The pictures of the inventory for the phones (textures/small/pics, src/render/small-files.mjs PICS): opens the page as a
   computer does, waits till the city stands and the models are shot (src/game/inv-icons.js), and keeps those very pictures.
   The studio has lights of its own, so the time of day is not on them. A phone that shot them itself
   compiled seventeen shader programs that nothing else draws with.

   Run: node tools/pics.mjs          when a picture is of an older model than the one in models/ (npm test tells), and after
                                     a change of the studio, the views or the sizes in src/game/inv-icons.js

   made-of.json beside them says which model each was shot of. Needs Chromium (tools/browser.js), about a minute. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PICS, picFile } from '../src/render/small-files.mjs';
import { launchBrowser } from './browser.js';
import { preparePage, serveRepo, waitCity } from './quick.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DIR = path.join(ROOT, path.dirname(picFile('g0')));
const mark = f => createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');

const site = await serveRepo(), { browser } = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => console.error('page: ' + e.message));
  await preparePage(page, { still: true }); await page.goto(site.url);
  await waitCity(page);
  const shots = await page.evaluate(async keys => {
    const { makePics, picUrl } = await import('/src/game/inv-icons.js'), out = {};
    await makePics();   // what the page had not shot by then
    for (const k of keys) { const u = picUrl(k); if (u) out[k] = Array.from(new Uint8Array(await (await fetch(u)).arrayBuffer())); }
    return out;
  }, Object.keys(PICS));
  const none = Object.keys(PICS).filter(k => !shots[k]); if (none.length) throw new Error('not shot: ' + none.join(', '));
  fs.mkdirSync(DIR, { recursive: true });
  for (const k in PICS) { fs.writeFileSync(path.join(ROOT, picFile(k)), Buffer.from(shots[k])); console.log(`${picFile(k)}: ${(shots[k].length / 1024).toFixed(1)} KB`); }
  fs.writeFileSync(path.join(DIR, 'made-of.json'), JSON.stringify(Object.fromEntries(Object.entries(PICS).map(([k, f]) => [k, mark(f)])), null, 1) + '\n');
} finally { await browser.close(); site.close(); }
