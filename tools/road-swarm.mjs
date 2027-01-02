#!/usr/bin/env node
/* The road swarm: many cars over the streets of the city, looking for what is hidden in them — bumps, walls nobody sees,
   places where a car shakes, is thrown up or turned off its way. They drive in the built city with the player's own
   physics (tools/road-swarm-page.mjs says how, tools/road-swarm-sense.mjs what they feel), every street both ways, at
   43 and at 97 km/h, as fast as the processor allows. The places found are driven again on purpose, the walls are looked
   at by the video card, the worst are photographed.

   Run: node tools/road-swarm.mjs               the whole city: a quarter of an hour, in the background
        node tools/road-swarm.mjs -1487,1263    only the streets within 150 m of a place (x,z or x,z,r): seconds, to check a repair
     --min=12          minutes of the drive at most; it ends sooner when every street has been driven
     --cars=72  --seed=1
     --no-drive        only the finger along the road and the car stood from kerb to kerb (two minutes)
     --no-look         without the video card: no test of the unseen walls, no pictures
     --again=150       so many of the places the cars felt are driven again on purpose
     --photos=40       so many of the worst places are photographed
     --against=<report.json>   what has gone and what is new since that run
     --out=<dir>       road-swarm/ by default (ignored by git): report.html — the map, the places, the pictures; report.json
   A warm city (tools/warm.mjs, WARM= its address) is used when it is there — after a change POST its /__warm/reload first;
   without one the tool loads the city itself. One browser at a time. */
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from './browser.js';
import { enterView, parseView, preparePage, serveRepo, takeShot, waitCity } from './quick.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), argv = process.argv.slice(2), opt = Object.fromEntries(argv.filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const KNOWN = ['min', 'cars', 'seed', 'no-drive', 'no-look', 'again', 'photos', 'against', 'out']; for (const k of Object.keys(opt)) if (!KNOWN.includes(k)) { console.error(`--${k}? Есть: ${KNOWN.map(o => '--' + o).join(' ')}`); process.exit(1); }
const area = argv.find(a => !a.startsWith('--'))?.split(',').map(Number) ?? null; if (area && (area.length < 2 || area.some(v => !Number.isFinite(v)))) { console.error('Место: x,z или x,z,r'); process.exit(1); }
const num = (k, d) => (opt[k] === undefined ? d : +opt[k]), MIN = num('min', 12), CARS = num('cars', 72), SEED = num('seed', 1), AGAIN = num('again', 150), PHOTOS = num('photos', area ? 12 : 40), OUT = path.resolve(opt.out || path.join(ROOT, 'road-swarm'));
const lonOf = x => (x / 62438.48 + 26.54).toFixed(6), latOf = z => (55.8825 - z / 111292.73).toFixed(6);
const t0 = Date.now(), log = m => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} с] ${m}`);

/* ---------- the city: a warm one, or our own ---------- */
const WARM = process.env.WARM || 'http://127.0.0.1:8771';
async function warmCity() {
  const st = await fetch(WARM + '/__warm/status', { signal: AbortSignal.timeout(1500) }).then(r => (r.ok ? r.json() : null), () => null); if (!st?.ready || st.areas) return null;
  return { from: 'тёплый город ' + WARM, errs: () => fetch(WARM + '/__warm/errs').then(r => r.json()), close: () => {},
    ev: async code => { const { result, error } = await (await fetch(WARM + '/__warm/eval', { method: 'POST', body: code })).json(); if (error) throw Error(error); return result; },
    shot: async v => Buffer.from(await (await fetch(WARM + '/__warm/shot?' + new URLSearchParams({ t: 0, x: v.x, z: v.z, h: v.h, tx: v.tx, tz: v.tz, th: v.th, fov: v.fov, w: 800, vh: 450 }))).arrayBuffer()) };
}
async function ownCity() {
  const srv = await serveRepo(), { browser } = await launchBrowser(), page = await browser.newPage({ viewport: { width: 800, height: 450 } }), errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  log('город грузится…'); await preparePage(page, { still: true }); await page.goto(srv.url, { waitUntil: 'load' });
  try { await waitCity(page); } catch (e) { console.error('Город не загрузился: ' + e.message + '\n' + errs.join('\n')); await browser.close(); process.exit(2); }
  await enterView(page);
  return { from: 'свой браузер', errs: async () => errs, close: async () => { await browser.close(); srv.close(); }, ev: code => page.evaluate(code), shot: v => takeShot(page, '0', v) };
}
const city = await warmCity() || await ownCity(), call = (fn, ...a) => city.ev(`window.__swarm.${fn}(${a.map(v => JSON.stringify(v)).join(',')})`);
log(city.from);
await city.ev(`import('/tools/road-swarm-page.mjs?${t0}').then(m => { window.__swarm = m; })`);

/* ---------- the passes ---------- */
const KINDS = await city.ev('window.__swarm.KINDS'), net = await call('graph', area);
log(`проезжих частей ${net.km} км${area ? `, проверяются только ${net.near} км у ${area.slice(0, 2)}` : ''}`);
const STEP = 9000; for (const [fn, word] of [['feel', 'палец по дороге'], ['squeeze', 'машина от бордюра до бордюра']]) { let pts = 0; for (let at = 0, of = 1; at < of;) { const r = await call(fn, at, STEP); at = r.at; of = r.of; pts += r.pts; } log(`${word}: ${pts.toLocaleString('ru')} точек`); }
if (!opt['no-drive']) {
  const s = await call('start', CARS, SEED); log(`${s.cars} машин, ${s.km} км полос`);
  const until = Date.now() + MIN * 60000; let r, said = 0;
  do { r = await call('run', area ? 4000 : 10000); if (Date.now() - said > 55000) { said = Date.now(); log(`едут: ${r.km} км, проехано ${r.reach.map(v => Math.round(100 * v) + ' %').join(' и ')} улиц, находок ${r.found}`); } } while (r.busy && Date.now() < until);
  log(`проехали ${r.km} км: ${r.reach.map(v => Math.round(100 * v) + ' %').join(' и ')} улиц`);
}
const F = await call('findings'), sum = await call('summary');

/* ---------- the places: what was found within a few steps is one place ---------- */
const WEIGHT = { nan: 120, fall: 110, house: 35, wall: 40, pole: 25, stuck: 30, jolt: 60, roll: 80, launch: 60, swerve: 45, brake: 45, shake: 30, step: 12, steep: 15, water: 40, offroad: 5, deadend: 4, island: 3 }, FELT = new Set(['jolt', 'roll', 'launch', 'swerve', 'brake', 'shake', 'offroad', 'stuck', 'step']);
if (!opt['no-look']) {   // the walls nobody sees
  const W = F.filter(f => f.kind === 'wall' && f.push).sort((a, b) => Math.round(a.x / 300) - Math.round(b.x / 300) || a.z - b.z);
  for (let i = 0; i < W.length; i += 20) { const got = await call('seenAll', W.slice(i, i + 20).map(f => ({ x: f.x, z: f.z, y: f.y, push: f.push, what: { top: f.what?.top } }))); got.forEach((v, k) => { W[i + k].seen = v; }); }
  log(`стен и предметов ${W.length}, не видно ${W.filter(hidden).length}`);
}
function hidden(f) { return f.seen != null && f.seen < 0.1; }
const size = f => { const w = Math.abs(f.worst); return f.kind === 'step' ? WEIGHT.step + 100 * Math.min(w, 0.4) : f.kind === 'shake' ? WEIGHT.shake * Math.min(2, w / 3) : f.kind === 'wall' ? hidden(f) ? 100 : WEIGHT.wall * Math.min(1, 0.3 + w) : WEIGHT[f.kind]; };
const places = [];
for (const f of F.slice().sort((a, b) => size(b) - size(a))) {
  const p = places.find(p => Math.abs(p.x - f.x) < 14 && Math.abs(p.z - f.z) < 14 && Math.abs(p.y - f.y) < 4);
  if (p) p.found.push(f); else places.push({ x: f.x, z: f.z, y: f.y, street: f.street, found: [f] });
}
const score = p => size(p.found[0]) * (p.street === 'проезд без названия' ? 0.6 : 1) + 2 * new Set(p.found.map(f => f.kind)).size + (p.again ? 40 * p.again.felt / Math.max(1, p.again.runs) : 0);
places.sort((a, b) => score(b) - score(a));
if (!opt['no-drive'] && AGAIN) {
  const L = places.filter(p => p.found.some(f => FELT.has(f.kind) && f.cars)).slice(0, AGAIN);
  for (let i = 0; i < L.length; i += 10) (await call('replayAll', L.slice(i, i + 10).map(p => [p.x, p.z]))).forEach((r, k) => { L[i + k].again = r; });
  places.sort((a, b) => score(b) - score(a)); log(`${L.length} мест проехали ещё раз: повторяется ${L.filter(p => p.again.felt).length}`);
}
const yawOf = p => { const f = p.found[0]; return f.push ? Math.atan2(f.push[0], f.push[1]) : p.found.find(q => q.yaw !== undefined)?.yaw ?? 0.7; };
const from = await call('standpoints', places.map(p => ({ x: p.x, z: p.z, y: p.y, yaw: yawOf(p) })));
places.forEach((p, i) => { p.score = +score(p).toFixed(1); p.lat = latOf(p.z); p.lon = lonOf(p.x); p.view = `${p.found[0].kind}:${from[i].map(v => v.toFixed(1))},@${(p.y + 2.6).toFixed(1)}:${p.x},${p.z},@${(p.y + 0.3).toFixed(1)}:60`; });
fs.mkdirSync(path.join(OUT, 'photos'), { recursive: true });
if (!opt['no-look']) { let n = 0; for (const p of places.slice(0, PHOTOS)) { const file = `photos/${String(++n).padStart(3, '0')}.jpg`, shot = await city.shot(parseView(p.view)); fs.writeFileSync(path.join(OUT, file), shot); p.photo = file; } log(`${n} фото`); }

/* ---------- the report ---------- */
const errs = [...new Set(await city.errs())].filter(e => !/^warning|ERR_CONNECTION_REFUSED|WebSocket connection/.test(e)); await city.close();
const count = {}; for (const f of F) count[f.kind] = (count[f.kind] || 0) + 1;
const R = { made: new Date().toISOString(), area, net, drive: { ...sum, roads: undefined }, count, places, errors: errs }, was = opt.against ? JSON.parse(fs.readFileSync(opt.against, 'utf8')) : null;
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(R, null, 1)); fs.writeFileSync(path.join(OUT, 'report.html'), html());
console.log(`\n${places.length} мест:`); for (const k of Object.keys(KINDS)) if (count[k] || was?.count[k]) console.log(`  ${KINDS[k][1].padEnd(44)}${String(count[k] || 0).padStart(5)}${was ? `   было ${was.count[k] || 0}` : ''}`);
console.log(`  ${'из стен — невидимых'.padEnd(44)}${String(F.filter(hidden).length).padStart(5)}${was ? `   было ${was.places.flatMap(p => p.found).filter(hidden).length}` : ''}`);
console.log('\nхудшие (посмотреть: node tools/shots.js shots 0 <вид>):');
for (const p of places.slice(0, 25)) console.log(`  ${String(p.score).padStart(5)}  ${p.street || '—'}  ${p.x}, ${p.z}  ${say(p)}\n         ${p.view}`);
if (sum.hot.length && !area) console.log('\nсамая медленная физика, мс на шаг машины: ' + sum.hot.slice(0, 6).map(h => `${h.ms} у ${h.x}, ${h.z}`).join('; '));
if (errs.length) console.log('\nконсоль страницы:\n  ' + errs.slice(0, 10).join('\n  '));
console.log(`\n${path.join(OUT, 'report.html')}`);

function say(p) { return [...new Map(p.found.map(f => [f.kind, f])).values()].slice(0, 4).map(f => `${KINDS[f.kind][1]}${hidden(f) ? ' (НЕВИДИМА)' : ''}: ${f.info}${f.what?.text ? `, ${f.what.text}` : ''}${f.why ? `, под колесом ${Math.round(100 * f.why.step)} см (${f.why.what})` : ''}`).join(' | ') + (p.again ? ` | повторяется ${p.again.felt} из ${p.again.runs}` : ''); }
function html() {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), hue = k => `hsl(${(KINDS[k][0] * 47) % 360} 80% 55%)`;
  let roads = '', x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const r = sum.roads;
  for (let i = 0; i < r.length; i += 4) { if (area && Math.hypot(r[i] - area[0], r[i + 1] - area[1]) > (area[2] || 150) + 60) continue; roads += `M${r[i]} ${r[i + 1]}L${r[i + 2]} ${r[i + 3]}`; x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  const size = (x1 - x0) / 500, dots = places.map((p, i) => `<circle cx="${p.x}" cy="${p.z}" r="${(size * (1 + p.score / 50)).toFixed(1)}" fill="${hue(p.found[0].kind)}" data-k="${p.found[0].kind}" onclick="go(${i})"><title>${esc(p.street + ' — ' + KINDS[p.found[0].kind][1])}</title></circle>`).join('');
  const cards = places.slice(0, 600).map((p, i) => `<article id="p${i}" data-k="${p.found[0].kind}">${p.photo ? `<img loading="lazy" src="${p.photo}" alt="">` : ''}<h3><i style="background:${hue(p.found[0].kind)}"></i>${esc(p.street || 'без улицы')} <small>${p.score}</small></h3><p>${esc(say(p)).replace(/ \| /g, '<br>')}</p><p class="w"><a href="https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=19/${p.lat}/${p.lon}" target="_blank">${p.lat}, ${p.lon}</a> · x ${p.x}, z ${p.z}<br><code>${p.view}</code></p></article>`).join('');
  const keys = Object.keys(KINDS).filter(k => places.some(p => p.found[0].kind === k)).map(k => `<label><input type="checkbox" checked onchange="tog('${k}',this.checked)"><i style="background:${hue(k)}"></i>${esc(KINDS[k][1])} ${places.filter(p => p.found[0].kind === k).length}</label>`).join('');
  return `<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Рой машин: дороги Даугавпилса</title><style>
:root{color-scheme:dark}body{font:14px/1.45 system-ui;margin:0;display:grid;grid-template-columns:1fr 440px;height:100vh;background:#14171a;color:#e6e3dc}svg{width:100%;height:100vh;background:#0e1012}path{stroke:#4b5157;fill:none;vector-effect:non-scaling-stroke}circle{opacity:.8;cursor:pointer}circle.on{stroke:#fff;stroke-width:3;vector-effect:non-scaling-stroke}aside{overflow:auto;padding:16px}h1{font-size:20px;margin:0 0 4px}h3{font-size:15px;margin:8px 0 2px}small{color:#9aa0a6;font-weight:400}label{display:block}i{display:inline-block;width:10px;height:10px;border-radius:5px;margin:0 6px}article{border-top:1px solid #2b3035;padding:10px 0}article.on{background:#20262b}img{width:100%;border-radius:4px}p{margin:2px 0}.w{color:#9aa0a6;font-size:12px}a{color:#8ab4f8}code{font-size:11px;user-select:all}@media(max-width:800px){body{display:block;height:auto}svg{height:60vh}}</style>
<svg viewBox="${x0 - 20} ${z0 - 20} ${x1 - x0 + 40} ${z1 - z0 + 40}"><path d="${roads}"/>${dots}</svg><aside><h1>Дороги: ${places.length} мест</h1><p>${sum.cars} машин, ${sum.km} км, проехано ${sum.reach.map(v => Math.round(100 * v) + ' %').join(' и ')} улиц на ${sum.pace.join(' и ')} км/ч.</p>${keys}${cards}</aside>
<script>function go(i){document.querySelectorAll('.on').forEach(e=>e.classList.remove('on'));const a=document.getElementById('p'+i);document.querySelectorAll('circle')[i].classList.add('on');if(a){a.classList.add('on');a.scrollIntoView({block:'center'})}}function tog(k,on){document.querySelectorAll('[data-k="'+k+'"]').forEach(e=>e.style.display=on?'':'none')}</script></html>`;
}
