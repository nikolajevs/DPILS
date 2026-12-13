#!/usr/bin/env node
/* Headless check of the map items and the grenade: joins a test server on loopback, waits for the
   GLB props, walks the camera up to one item of each kind, then shoots the throw phase by phase (pin, ready, wind-up
   with the aim, release) and throws a grenade for real.
   PNGs land in OUT (default ./shots-items), console errors are printed.
   Run: node tools/shot-items.mjs   (playwright + chromium из ms-playwright, как в tools/shots.js) */
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { createGame } from '../server/game.mjs';
import { loadWorld } from '../server/world.mjs';
import { ARENAS } from '../server/arenas.mjs';
import { launchBrowser } from './browser.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = process.env.OUT || path.join(ROOT, '.claude', 'shots-items');   // .claude/ в .gitignore
const PORT = +(process.env.PORT || 8767);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
const srv = http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/health' || u === '/auth/me' || u === '/stash') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(u === '/stash' ? { ok: false, error: 'off' } : { ok: true, mode: 'ffa' }));
  }
  if (u === '/') u = '/index.html';
  const p = path.join(ROOT, u);
  if (!existsSync(p)) { res.writeHead(404); return res.end('nf'); }
  let body = readFileSync(p);
  if (u === '/index.html') body = Buffer.from(body.toString('utf8')
    .replace('https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js', '/node_modules/three/build/three.module.js')
    .replace('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/', '/node_modules/three/examples/jsm/'));
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  res.end(body);
});
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));
mkdirSync(OUT, { recursive: true });
const game = createGame({ world: loadWorld(), arena: ARENAS.center });
const sockets = new WebSocketServer({ server: srv });
sockets.on('connection', (ws, req) => {
  if (req.url === '/social') { ws.send(JSON.stringify({ t: 'off' })); ws.close(); return; }
  const h = game.attach({ send: s => { if (ws.readyState === 1) ws.send(s); }, close: () => ws.close() });
  ws.on('message', raw => h.message(raw.toString()));
  ws.on('close', () => h.close());
});

const { browser } = await launchBrowser({ args: ['--no-sandbox'] });
try {
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const cdp = await page.context().newCDPSession(page);
const shot = async f => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(OUT, f), Buffer.from(data, 'base64')); };
const errs = [];
page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
page.on('pageerror', e => errs.push('PAGE ' + String(e).slice(0, 200)));
page.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
page.on('requestfailed', r => errs.push('FAIL ' + r.url() + ' ' + (r.failure() || {}).errorText));
// Keep the test server in sync with the camera when placing it beside a prop.
await page.exposeFunction('moveTestPlayer', (x, y, z) => {
  const me = [...game.players.values()].find(p => !p.bot);
  Object.assign(me, { x, y, z, hist: [] });
});
// The test server has no accounts. Supply a fixture for the page's login screen.
await page.addInitScript(() => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); } catch (e) {} });
await page.goto('http://127.0.0.1:' + PORT + '/');
await page.waitForFunction(() => window.__city && window.__city.STATE, null, { timeout: 240000, polling: 500 });
await page.click('#chOnline');
await page.click('#goPlay');
await page.waitForFunction(() => window.__city.STATE.mp, null, { timeout: 60000, polling: 500 });
// the props arrived: at least one item carries a shared (GLB) mesh
await page.waitForFunction(() => { let ok = false; window.__city.scene.traverse(o => { if (o.userData && o.userData.shared) ok = true; }); return ok; }, null, { timeout: 90000, polling: 500 });
await page.waitForTimeout(2500);

for (const kind of ['ammo', 'med', 'nade', 'smoke', 'napalm']) {
  const at = await page.evaluate(async k => {
    const C = window.__city; let g = null;
    C.scene.traverse(o => { if (!g && o.userData && o.userData.item === k) g = o; });
    if (!g) return null;
    const x = g.position.x - 1.4, z = g.position.z - 1.4, y = C.terrainH(x, z) + 1.7;
    await window.moveTestPlayer(x, y, z);
    C.P.x = x; C.P.z = z; C.P.y = y; C.P.eye = 1.7; C.P.vy = 0;
    C.P.yaw = Math.atan2(-1.4, -1.4); C.P.pitch = -0.5;   // камера смотрит в (-sin yaw, -cos yaw)
    return [g.position.x, g.position.z];
  }, kind);
  if (!at) { console.log(kind, 'NOT FOUND'); continue; }
  // ждём настоящий кадр после перестановки (на программном рендере кадров почти нет)
  await page.waitForFunction(() => {
    const C = window.__city;
    return Math.hypot(C.camera.position.x - C.P.x, C.camera.position.z - C.P.z) < 0.6;
  }, null, { timeout: 60000, polling: 250 });
  await page.waitForTimeout(1200);
  await shot(`game-${kind}.png`);
  console.log(kind, 'item at', at);
}
// the throw, phase by phase: G takes the grenade in hand; MP.nadePose holds the arms still in one moment of it
// (t: seconds in hand, pw: the charge, rel: seconds since the release) — the pin coming out, held ready, wound up full
// (with the arc and the disc of the blast), the whip of the release. Charging needs the pointer lock, which headless has
// not — set STATE.locked by hand
await page.evaluate(() => {
  window.__city.P.pitch = 0.12; window.__city.STATE.locked = true;
  window.__city.MP.nadePose = { t: 0.1, pw: 0, rel: -1, pwRel: 0 };
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' }));
});
for (const [f, pose] of [['pin', { t: 0.3, pw: 0, rel: -1, pwRel: 0 }], ['ready', { t: 2, pw: 0, rel: -1, pwRel: 0 }], ['windup', { t: 2, pw: 1, rel: -1, pwRel: 0 }], ['release', { t: 9, pw: 0, rel: 0.05, pwRel: 1 }]]) {
  await page.evaluate(p => { window.__city.MP.nadePose = p; }, pose);
  await page.waitForTimeout(2500);
  await shot(`game-nade-${f}.png`);
}
// then a real throw at full charge, caught in flight: held LMB charges (the arcs round the crosshair), release throws
await page.evaluate(() => {
  window.__city.MP.nadePose = null;
  document.querySelector('canvas').dispatchEvent(new MouseEvent('mousedown', { button: 0 }));   // слушатель заряда — на canvas
});
await page.waitForFunction(() => document.getElementById('nadeUi').dataset.full === '1', null, { timeout: 60000, polling: 250 });
await page.evaluate(() => window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })));
const fly = await page.evaluate(() => {
  let n = 0; window.__city.scene.traverse(o => {
    if (!(o.userData && o.userData.shared)) return;
    for (let a = o; a; a = a.parent) if (a.userData && a.userData.item) return;
    n++;
  });
  return n;
});
await shot('game-nade-fly.png');
console.log('flying grenade model meshes:', fly);
// the special grenades: stand by the map item of the kind, wind the throw up (its own arc and disc), throw for real,
// catch the zone it leaves — the smoke screen and the burning patch — and stand in the fire for the burn overlay
const gotoItem = kind => page.evaluate(async k => {
  const C = window.__city; let g = null;
  C.scene.traverse(o => { if (!g && o.userData && o.userData.item === k) g = o; });
  if (!g) return false;
  const x = g.position.x - 2.2, z = g.position.z - 2.2, y = C.terrainH(x, z) + 1.7;
  await window.moveTestPlayer(x, y, z);
  C.P.x = x; C.P.z = z; C.P.y = y; C.P.eye = 1.7; C.P.vy = 0;
  C.P.yaw = Math.atan2(-2.2, -2.2); C.P.pitch = 0.1;
  return true;
}, kind);
for (const [kind, code] of [['smoke', 'KeyB'], ['napalm', 'KeyN']]) {
  if (!await gotoItem(kind)) { console.log(kind, 'item NOT FOUND'); continue; }
  await page.waitForTimeout(1500);
  await page.evaluate(c => {
    window.__city.STATE.locked = true;
    window.__city.MP.nadePose = { t: 2, pw: 1, rel: -1, pwRel: 0, kind: c === 'KeyB' ? 'smoke' : 'napalm' };
    window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
  }, code);
  await page.waitForTimeout(2500);
  await shot(`game-${kind}-windup.png`);
  // a weak throw at the feet: the zone forms right in view (a full-power throw lands far away, possibly out of sight)
  await page.evaluate(() => { window.__city.MP.nadePose = null; window.__city.P.pitch = -0.25; document.querySelector('canvas').dispatchEvent(new MouseEvent('mousedown', { button: 0 })); });
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })));
  await page.waitForTimeout(3500);   // the 2 s fuse, then the zone breathes
  await shot(`game-${kind}-zone.png`);
  console.log(kind, 'zone laid');
  if (kind === 'smoke') {   // the inventory panel (the vest with the three grenade pockets), while the screen still hangs
    await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI' })); });
    await page.waitForTimeout(2500);   // the pictures of the models are shot on the first opening
    await shot('game-inv.png');
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })));
    await page.waitForTimeout(400);
  }
}
// stand in the burning patch: the orange edge of the burn and the fire's hurt
const fire = [...game.zones.values()].find(z => z.kind === 'fire');
if (fire) await page.evaluate(async ({ x, y, z }) => {
  await window.moveTestPlayer(x, y + 1.7, z);
  Object.assign(window.__city.P, { x, z, y: y + 1.7, vy: 0, pitch: -0.15 });
}, { x: fire.x, y: fire.y, z: fire.z });
await page.waitForTimeout(1300);
await shot('game-napalm-burn.png');
console.log('console errors:', errs);
} finally {
  await browser.close();
  game.stop(); sockets.close(); srv.close();
}
