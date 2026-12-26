/* ---------- the second visit from the phone's own memory: the side of the page ----------
   Registers sw.js, which keeps the city data, the models, the pictures and the sounds on the phone and gives them back
   without a request while their version is the server's. Only on a touch screen and only in the built game (the dev server
   has no list of versions). The pointer is asked for here and not read from TOUCH (src/render/device.js): that module also
   tries the video card, too early before the login screen.
   cacheReady: the loader (src/boot.js) waits for it before the first file. On the first visit the worker takes the page over
   a moment after it is registered; the files asked for before that would not be kept and would come again on the second
   visit. 1.5 s at most: a browser without service workers, a private window or a slow phone loads the game as before.
   localStorage['dpils-cache'] = '0' removes the worker and what it has kept (the comparisons of the tools).
   KEPT: how many of the first files, up to the end of the city data, came from the memory (the panel of F3). */
const CACHE = 'dpils-files', WAIT = 1500;   // the name is that of sw.js
const KEPT = { asked: 0, given: 0 };
let own = null; try { own = localStorage.getItem('dpils-cache'); } catch (e) { /* no storage */ }

async function start() {
  const sw = navigator.serviceWorker;
  if (!sw || !matchMedia('(pointer: coarse)').matches || !document.querySelector('meta[name="city-code"]')) return;
  if (own === '0') { const r = await sw.getRegistration(); if (r) await r.unregister(); await window.caches.delete(CACHE); return; }
  const taken = new Promise(r => sw.addEventListener('controllerchange', r, { once: true })), had = !!sw.controller;
  const reg = sw.register('sw.js', { updateViaCache: 'none' });
  if (had) { reg.catch(() => {}); return; }
  if ((await reg).active) return;   // a reload past the cache: the browser leaves the worker out of it on purpose
  await taken;
}
const cacheReady = Promise.race([start().catch(() => {}), new Promise(r => setTimeout(r, WAIT))]);

// a file that did not come whole: its kept copy goes, so that the next try asks the server for it
async function forget(name) {
  try { const c = await window.caches.open(CACHE); for (const q of await c.keys()) if (new URL(q.url).pathname.endsWith('/' + name)) await c.delete(q); } catch (e) { /* nothing is kept */ }
}

// asked for as soon as the data are here: the browser stops a worker that has been idle for half a minute, with its counts
function countKept() {
  const w = navigator.serviceWorker && navigator.serviceWorker.controller; if (!w) return;
  const c = new MessageChannel(); c.port1.onmessage = e => { Object.assign(KEPT, e.data); c.port1.close(); };
  w.postMessage('count', [c.port2]);
}

export { KEPT, cacheReady, countKept, forget };
