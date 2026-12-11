#!/usr/bin/env node
/* The road swarm: many cars over the carriageways of the city, looking for bugs, lags and broken roads.
   It loads the city in a headless Chromium (as tools/shots.js does) and runs tools/road-swarm-page.mjs in the page:
   first a scan of every carriageway with a standing car, then N cars driving with the player's own physics. The
   findings are written to <out>/report.json and <out>/report.html (a map and a table, worst first) and the first
   ones are printed with the latitude and longitude and a tools/shots.js view to look at them.

   Usage: node tools/road-swarm.mjs [<out dir>]        (default: road-swarm/ — ignored by git)
     CARS=60      the number of cars (the ВАЗ and the УАЗ in turn, each its own pace)
     SIM=240      seconds of the drive (the simulation runs as fast as the CPU allows, not in real time)
     SEED=1       the routes; another seed sends the swarm elsewhere
     SCAN=3       the step of the scan along each carriageway, m (0: no scan)
     SLOW=6       a physics step slower than this many ms is a finding (the lag of the collision)
     URL          the page (default: a static server this script starts on PORT=8779 at the root of the repository)
   On SwiftShader (no GPU) the city takes 3–5 minutes to load; run it in the background. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { launchBrowser } = require('./browser.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'road-swarm'));
const E = process.env, CARS = +(E.CARS || 60), SIM = +(E.SIM || 240), SEED = +(E.SEED || 1), SCAN = +(E.SCAN ?? 3), SLOW = +(E.SLOW || 6);
const lonOf = x => (x / 62438.48 + 26.54).toFixed(6), latOf = z => (55.8825 - z / 111292.73).toFixed(6);

function serve(port) {   // a bare static server at the root of the repository
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
  const s = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok(s)));
}

const t0 = Date.now(), log = m => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s] ${m}`);
const port = +(E.PORT || 8779), srv = E.URL ? null : await serve(port), URL = E.URL || `http://127.0.0.1:${port}/index.html`;
const { browser } = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); }); page.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
await page.addInitScript(() => { try { localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' })); localStorage.setItem('dpils-lite', '1'); } catch (e) { /* no storage */ } });
log('loading the city: ' + URL);
await page.goto(URL, { waitUntil: 'load' });
try { await page.waitForFunction(() => window.__city, null, { timeout: 900000, polling: 1000 }); } catch (e) { console.log('LOAD FAIL ' + String(e).slice(0, 300) + '\n' + errs.join('\n')); await browser.close(); srv?.close(); process.exit(2); }
await page.evaluate(() => { document.getElementById('start').hidden = true; document.getElementById('auth').hidden = true; const c = window.__city; c.STATE.started = true; c.P.fly = true; });
log('city loaded');
await page.evaluate(async () => { window.__swarm = await import('/tools/road-swarm-page.mjs'); });
const g = await page.evaluate(() => window.__swarm.graph());
log(`carriageways: ${g.nodes} nodes, ${(g.mainLen / 1000).toFixed(1)} km in the main network, ${g.islands} islands`);
if (SCAN > 0) { const n = await page.evaluate(s => window.__swarm.scan(s), SCAN); log(`scan: ${n} points along the carriageways`); }
await page.evaluate(([n, s, slow]) => { window.__swarm.start(n, s); }, [CARS, SEED, SLOW]);
const CH = 150;   // 5 s of the drive per call
for (let done = 0; done < SIM * 30; done += CH) {
  const r = await page.evaluate(n => window.__swarm.run(n), CH);
  if (done % (CH * 6) === 0 || done + CH >= SIM * 30) log(`drive: ${r.t.toFixed(0)} / ${SIM} s, ${r.km.toFixed(1)} km driven, ${(r.ms / r.steps).toFixed(3)} ms a car step`);
}
const R = await page.evaluate(() => window.__swarm.report());
const KINDS = await page.evaluate(() => window.__swarm.KINDS);
await browser.close(); srv?.close();

R.findings.sort((a, b) => KINDS[a.kind][0] - KINDS[b.kind][0] || b.n - a.n);
for (const f of R.findings) { f.lat = latOf(f.z); f.lon = lonOf(f.x); f.view = `${f.kind}:${(f.x + 25).toFixed(0)},${(f.z + 25).toFixed(0)},18:${f.x.toFixed(0)},${f.z.toFixed(0)},0`; }
R.errors = errs; R.params = { CARS, SIM, SEED, SCAN, SLOW };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(R, null, 1));
fs.writeFileSync(path.join(OUT, 'report.html'), html(R, KINDS));

const by = {}; for (const f of R.findings) by[f.kind] = (by[f.kind] || 0) + 1;
console.log(`\n${R.cars} cars, ${R.simS} s, ${R.km} km driven, ${R.stepMs} ms a car step; ${errs.length} console errors`);
for (const k of Object.keys(KINDS)) if (by[k]) console.log(`  ${k.padEnd(8)} ${String(by[k]).padStart(5)}  ${KINDS[k][1]}`);
console.log('\nthe worst places (look: node tools/shots.js shots 0 <view>):');
for (const f of R.findings.slice(0, 25)) console.log(`  ${f.kind.padEnd(8)} ×${String(f.n).padEnd(4)} ${f.lat},${f.lon}  ${f.info || ''}  ${f.view}`);
if (R.hot.length) { console.log('\nthe slowest physics (mean ms of a car step in 50 m):'); for (const h of R.hot.slice(0, 8)) console.log(`  ${h.ms} ms  ${latOf(h.z)},${lonOf(h.x)}  (${h.n} steps)`); }
if (errs.length) { console.log('\nconsole errors:'); for (const e of errs.slice(0, 10)) console.log('  ' + e); }
console.log(`\nreport: ${path.join(OUT, 'report.html')}`);

function html(R, K) {
  const C = ['#e11d48', '#be123c', '#7c3aed', '#dc2626', '#ea580c', '#d97706', '#ca8a04', '#0284c7', '#0891b2', '#0d9488', '#65a30d', '#db2777', '#64748b', '#94a3b8', '#a3a3a3'];
  const col = k => C[K[k][0]] || '#666';
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < R.roads.length; i += 5) { x0 = Math.min(x0, R.roads[i], R.roads[i + 2]); x1 = Math.max(x1, R.roads[i], R.roads[i + 2]); z0 = Math.min(z0, R.roads[i + 1], R.roads[i + 3]); z1 = Math.max(z1, R.roads[i + 1], R.roads[i + 3]); }
  let roads = ''; for (let i = 0; i < R.roads.length; i += 5) roads += `M${R.roads[i]} ${R.roads[i + 1]}L${R.roads[i + 2]} ${R.roads[i + 3]}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dots = R.findings.map((f, i) => `<circle cx="${f.x}" cy="${f.z}" r="${8 + Math.min(20, f.n)}" fill="${col(f.kind)}" data-k="${f.kind}" onclick="sel(${i})"><title>${esc(K[f.kind][1] + ' ×' + f.n + ' ' + (f.info || ''))}</title></circle>`).join('');
  const rows = R.findings.map((f, i) => `<tr id="r${i}" data-k="${f.kind}"><td><b style="color:${col(f.kind)}">${f.kind}</b></td><td>${f.n}</td><td>${f.cars.length}</td><td><a href="https://www.openstreetmap.org/?mlat=${f.lat}&mlon=${f.lon}#map=19/${f.lat}/${f.lon}" target="_blank">${f.lat}, ${f.lon}</a></td><td>${f.x}, ${f.z}</td><td>${esc(f.info || K[f.kind][1])}</td><td><code>${f.view}</code></td></tr>`).join('');
  const legend = Object.keys(K).map(k => `<label><input type="checkbox" checked onchange="tog('${k}',this.checked)"> <b style="color:${col(k)}">${k}</b> ${esc(K[k][1])} (${R.findings.filter(f => f.kind === k).length})</label>`).join('<br>');
  return `<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><title>Рой машин: дороги Даугавпилса</title>
<style>body{font:13px system-ui;margin:0;display:flex;height:100vh}#m{flex:1;background:#111}#s{width:46%;overflow:auto;padding:8px}table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #ddd;padding:2px 4px;vertical-align:top}tr.on{background:#fde68a}circle{opacity:.75;cursor:pointer}code{font-size:11px}</style>
<svg id="m" viewBox="${x0 - 50} ${z0 - 50} ${x1 - x0 + 100} ${z1 - z0 + 100}"><path d="${roads}" stroke="#555" stroke-width="5" fill="none"/>${dots}</svg>
<div id="s"><h3>Рой машин: ${R.cars} машин, ${R.simS} с, ${R.km} км, шаг физики ${R.stepMs} мс; находок ${R.findings.length}, ошибок консоли ${R.errors.length}</h3>${legend}
<table><tr><th>что</th><th>раз</th><th>машин</th><th>широта, долгота</th><th>x, z</th><th>подробности</th><th>вид для tools/shots.js</th></tr>${rows}</table></div>
<script>function sel(i){document.querySelectorAll('tr.on').forEach(e=>e.classList.remove('on'));const r=document.getElementById('r'+i);r.classList.add('on');r.scrollIntoView({block:'center'})}
function tog(k,on){document.querySelectorAll('[data-k="'+k+'"]').forEach(e=>e.style.display=on?'':'none')}</script></html>`;
}
