/* Entry point of the page. The data of the city are plain scripts that set window.CITY, TRANSIT, FORTRESS, FORT_LAND, TERRAIN,
   SCHOOLS, PARKS, LIDAR, LIDAR_TREES, TRAINS, INTERCITY, PARKING, YARDS and FENCES (written by the tools in tools/). They are
   downloaded first, with the megabytes shown on the loading bar, run in their old order, and only then are the modules
   that build the city loaded: they read the data while they are evaluated. */
import './core/errors.js';   // first: it counts the errors of all that follows (the panel of F3)
import './core/hypot.js';
import { PHASE, loading } from './ui/loading.js';
// the login gate is the first stage of the page: it opens here, before the city data are downloaded, so a new visitor
// sees the login screen first and the loading screen only after a successful login.
// auth.js needs no city data (it does not import core/env.js), so it can run this early; main.js imports it too, but
// the module is evaluated once — the gate it opens here stays until the login succeeds. authReady is the same gate
// for the loader: the download below waits for it, so no city file and no build runs before a successful auth.
import { authReady } from './ui/auth.js';
// the start screen's living backdrop: the interactive grid behind the card, and the rule that the 3D city
// stays hidden until a fight is running (src/ui/startfx.js). The grid runs only in the lobby.
import './ui/startfx.js';
import { coarse, readyAt } from './core/ready-at.js';
import { cacheReady, countKept, forget } from './core/phone-cache.js';   // a phone keeps the files below for the next visit (sw.js)

/* The files of the city data, in the order they run. Their sizes are not written here: the total of the bar is the sum
   of what the answers tell. The page kept its own guesses of the sizes for the compressed answers, and they fell
   behind the files: terrain.js grew from 1.9 to 13.8 MB (the relief from the 1 m lidar, 17a4ff6), the guess stayed
   1.92 MB, and the bar ran to the end of the data at a third of the bytes while «… из … МБ» kept growing. */
const FILES = ['citydata.js', 'transit.js', 'fortress.js', 'fortress-relief.js', 'terrain.js', 'schools.js', 'parks.js', 'lidar.js', 'lidar-trees.js', 'trains.js', 'intercity.js', 'parking.js', 'yards.js', 'fences.js', 'gardens.js'];
const mb = n => (n / 1048576).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/* The size of the file of an answer, in the bytes the page gets: x-file-size of the game server (server/index.mjs,
   which sends the data compressed, and the content-length of a compressed answer is the compressed size), else the
   content-length of an answer that is not compressed (the dev servers); 0 when the answer does not tell it. */
function sizeOf(r) {
  const own = +r.headers.get('x-file-size');
  if (own > 0) return own;
  const len = +r.headers.get('content-length');
  return len > 0 && !r.headers.get('content-encoding') ? len : 0;
}
/* The signs of the landmarks are drawn on canvases in Golos Text, with the Latvian letters (Ā, Ē, Ī, Ģ…) of its
   latin-ext part, which nothing on the start card uses. The browser asked for that file only when the first sign was
   drawn, in the middle of the build: the letters of the signs came out in a fallback font, and the font arrived while
   the page was busy, the text of the card laid out anew. The parts the canvases use are asked for with the data, and
   the build waits for them (three seconds at most). */
const loadFonts = () => document.fonts && document.fonts.load
  ? Promise.all(['400', '500', '600'].map(w => document.fonts.load(`${w} 16px "Golos Text"`, 'ĀāČčĒēĢģĪīĶķĻļŅņŠšŪūŽž'))).catch(() => {})
  : Promise.resolve();

/* All the files are asked for at once. The bar starts once every answer has come (their headers come long before the
   bodies, and the bodies are read meanwhile), so its total is known from the start and does not change: the share of
   the bar is the bytes got over the bytes of all the files. If some answer does not tell its size (a server in front
   compressing on the fly), the files share the bar equally, each by its own bytes when its size is known, and the label
   shows the megabytes without a total: never a total that is not true. */
async function download() {
  // a phone that gets the heights finished has no use for their file, a tenth of the download and 15 MB of text (src/world/ground-ready.js)
  if (readyAt('ground')) FILES.splice(FILES.indexOf('terrain.js'), 1);
  const n = FILES.length, got = FILES.map(() => 0), size = FILES.map(() => 0), done = FILES.map(() => false);
  let answered = 0, exact = false, shownAt = 0;
  const update = force => {
    if (answered < n) return;
    const now = performance.now(); if (!force && now - shownAt < 60) return; shownAt = now;
    const g = got.reduce((a, b) => a + b, 0);
    if (exact) { const t = size.reduce((a, b) => a + b, 0); loading.part(g / t, `Загружаю данные города: ${mb(g)} из ${mb(t)} МБ`); return; }
    const f = FILES.reduce((s, _, k) => s + (done[k] ? 1 : size[k] > 0 ? Math.min(1, got[k] / size[k]) : 0), 0) / n;
    loading.part(f, `Загружаю данные города: ${mb(g)} МБ`);
  };
  const one = async (name, k) => {
    const r = await fetch(name);
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    size[k] = sizeOf(r);
    if (++answered === n) { exact = size.every(s => s > 0); update(true); }
    if (!r.body || !r.body.getReader) { const t = await r.text(); got[k] = size[k] = size[k] || t.length; done[k] = true; update(true); return t; }
    const reader = r.body.getReader(), parts = [];
    for (;;) {
      const { done: end, value } = await reader.read(); if (end) break;
      parts.push(value); got[k] += value.length; if (size[k] > 0 && got[k] > size[k]) size[k] = got[k]; update(false);
    }
    size[k] = got[k]; done[k] = true; update(true);
    const all = new Uint8Array(got[k]); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    return new TextDecoder().decode(all);
  };
  return Promise.all(FILES.map((name, k) => one(name, k).catch(async e => { await forget(name); throw e; })));
}

(async () => {
  try {
    await authReady;   // the login gate (src/ui/auth.js): not one file of the city is asked for before it passes
    await cacheReady;
    // the code of the city (main.js), fetched and compiled beside the data: its address in the build is in the page (vite.config.mjs)
    const code = document.querySelector('meta[name="city-code"]'); if (code) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = code.content; document.head.appendChild(l); }
    // the pictures the first step of the build waits for (the facades, the railings and gates): asked for with the data too
    const early = (as, name) => { const l = document.createElement('link'); l.rel = 'preload'; l.as = as; l.crossOrigin = 'anonymous'; l.href = `textures/${name}.webp`; document.head.appendChild(l); };
    if (!coarse()) for (const n of ['wood', 'boards', 'logs', 'metal', 'concrete', 'block', 'plinth', 'plinth_n']) early('image', 'facade_' + n);   // on a phone a helper fetches them itself (src/render/atlases.js)
    early('fetch', 'kit'); early('fetch', 'kit_n');
    const fonts = loadFonts();   // the parts of the font the canvases use, asked for with the data
    await loading.step('Загружаю данные города…', PHASE.data[0], PHASE.data[1], 0, true);
    let texts;
    try { texts = await download(); countKept(); }
    catch (e) { console.error(e); loading.fail('Не удалось загрузить данные города — проверьте подключение к интернету и обновите страницу.'); return; }
    await Promise.race([fonts, new Promise(r => setTimeout(r, 3000))]);
    await loading.step('Читаю данные и загружаю код…', PHASE.code[0], PHASE.code[1], 400);
    FILES.forEach((name, k) => { const s = document.createElement('script'); s.text = texts[k] + '\n//# sourceURL=' + name; document.head.appendChild(s); s.remove(); texts[k] = null; });   // (it has run; left in the page it kept its text)
    texts = null;
    window.__tool?.crop?.();   // only in the tools (tools/quick.mjs): the data cut to the places looked at
    await import('./main.js');
  } catch (e) {
    console.error(e);
    // a module that cannot go on (no WebGL, no data) has already said why on the card
    if (e && e.message === 'the city cannot be built') loading.fail(document.getElementById('progress').textContent);
    else loading.fail('Ошибка при загрузке: ' + (e && e.message || e));
  }
})();
