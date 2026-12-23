/* The portraits of the late characters for the cards of the lobby (src/ui/lobby.js): models/portraits/<key>.webp.
   The lobby takes the portraits of its first characters itself, from their models; the others' models come only when they
   are chosen, so their cards show ready pictures. They are taken by the lobby's own code: the page is served with the mark
   `late` of CHARS (src/game/avatar.js) taken off, so it loads every model and shoots every card, and the shots are kept.
   Run after a model in models/ has changed: node tools/portraits.mjs   (Playwright and its Chromium, as tools/shots.js) */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'models/portraits');
const { launchBrowser } = createRequire(import.meta.url)('./browser.js');
const MIME = { js: 'text/javascript', mjs: 'text/javascript', html: 'text/html', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png' };
const src = fs.readFileSync(path.join(ROOT, 'src/game/avatar.js'), 'utf8'), late = [...src.matchAll(/^ {2}'?(\w+)'?: \{ file: .*late: true \}/gm)].map(m => m[1]);
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  const send = b => { r.setHeader('content-type', MIME[f.split('.').pop()] || 'application/octet-stream'); r.end(b); };
  if (u === '/src/game/avatar.js') return send(src.replaceAll(', late: true }', ' }'));
  fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else send(b); });
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const { browser } = await launchBrowser(), page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.addInitScript(() => localStorage.setItem('dpils.account', JSON.stringify({ url: 'local', name: 'portraits', key: 'a'.repeat(32), at: Date.now() })));
await page.goto(`http://127.0.0.1:${srv.address().port}/`);
await page.waitForFunction(() => { const b = document.getElementById('chOnline'); return b && !b.disabled; }, null, { timeout: 300000 });
await page.evaluate(() => document.getElementById('chOnline').click());
fs.mkdirSync(OUT, { recursive: true });
for (const key of late) {
  const data = await page.waitForFunction(async key => {
    const i = [...document.getElementById('mpChar').options].findIndex(o => o.value === key), img = document.querySelectorAll('.char-card img')[i];
    if (!img || !img.src.startsWith('data:')) return null;
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.86);
  }, key, { timeout: 120000 });
  const b = Buffer.from((await data.jsonValue()).split(',')[1], 'base64'); fs.writeFileSync(path.join(OUT, key + '.webp'), b); console.log(key, b.length);
}
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
await browser.close(); srv.close();
