/* ---------- the second visit from the phone's own memory ----------
   The service worker of a touch screen (registered by src/core/phone-cache.js; a computer has none). The city data, the
   models, the pictures and the sounds are 30 MB on the way to the lobby, and the browser of a phone throws big files out of
   its cache readily. Here they are kept in Cache Storage, and a file kept is given to the page without a request.

   Which version is the right one is told by the server and by nobody else: assets/files.json, the list «file → version»
   written by the build (vite.config.mjs, tools/file-list.mjs). The version is the tag the server gives with the file (ETag,
   server/compress.mjs versionOf). The list is asked for with every opening of the page, past the browser's cache, and again
   when it is older than LIST_MS: one request instead of one for every file. A file is given from the memory only in the
   version of the list, so a phone cannot stay with an old one, and only an answer with that tag is kept: what came in the
   middle of a deploy goes to the page as it would without this file and is not kept, nor is an answer cut short.
   The files are kept after the page has them, one at a time, from the browser's own cache (force-cache). A copy of every
   answer made while it went to the page (clone), or its bytes read here, cost the tab 100 MB on the first visit, just
   before the city is built.

   Not touched at all: the page itself and its code (index.html, assets/ but for the finished parts of the city), the server of the game (/auth, /stash, /health,
   /leaderboard, /admin, the WebSockets), other addresses, requests of a part of a file. If anything here fails — no list,
   no room, no storage — the request goes to the server as if there were no worker.

   Switched off for everybody by the list itself, at once and without a restart of the server: {"off": true} in
   dist/assets/files.json on the VPS until the next build, PHONE_CACHE=off in the environment of the build for longer.
   The worker then deletes what it has kept and itself (docs/development.md, «Второй вход из памяти телефона»).
   Plain script, no modules: Safari and Firefox had none in a service worker for long. Tested by tools/phone-cache-test.mjs. */
'use strict';
const CACHE = 'dpils-files', LIST = 'assets/files.json', LIST_MS = 5 * 60000;
const LIST_WAIT = 8000, READ_WAIT = 5000;   // how long the files wait for the list, and for the storage, before they go to the server
const KEPT = /^(?:(?:models|textures|sounds)\/.+|assets\/ready-[\w-]+\.bin|(?!sw\.js$)[\w-]+\.js)$/;   // the folders of the build, the finished parts of the city (tools/ready.mjs) and the city data beside the page
const ROOT = new URL('./', self.location.href);

// the path of an address inside the site ('' is the page), or null for another address and for one with a query
function nameOf(url) {
  const u = new URL(url);
  if (u.origin !== ROOT.origin || u.search || !u.pathname.startsWith(ROOT.pathname)) return null;
  try { return decodeURIComponent(u.pathname.slice(ROOT.pathname.length)); } catch (e) { return null; }
}
const urlOf = name => new URL(encodeURI(name), ROOT).href, keyOf = (name, v) => urlOf(name) + '?v=' + v;
const tagOf = r => (/^(?:W\/)?"([0-9a-f]+-[0-9a-f]+)/.exec(r.headers.get('etag') || '') || [])[1];   // the server adds the encoding at the end: -br, -gzip
const within = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('too long')), ms); })]).finally(() => clearTimeout(t)); };

let list = null, listAt = 0, full = false;   // the promise of the list ({ name: version }, null: none came); full: there is no more room
let asked = 0, given = 0;                    // files since the page was opened, and how many of them from the memory
let queue = Promise.resolve();               // the files being kept, one after another
async function askList() {
  const r = await fetch(urlOf(LIST), { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (j.off) { await caches.delete(CACHE); await self.registration.unregister(); return {}; }
  return j.files || {};
}
function files(fresh) {
  if (!list || fresh || Date.now() - listAt > LIST_MS) {
    listAt = Date.now(); full = false;
    list = within(LIST_WAIT, askList()).catch(() => { listAt = Date.now() - LIST_MS + 10000; return null; });   // asked again in ten seconds
  }
  return list;
}
// what the list has no more, or has in another version, is deleted
async function clean(l) {
  if (!l) return;
  const c = await caches.open(CACHE);
  for (const q of await c.keys()) if (l[nameOf(q.url.split('?')[0])] !== new URL(q.url).searchParams.get('v')) await c.delete(q);
}
async function save(name, v) {
  if (full) return;
  try {
    const c = await caches.open(CACHE), key = keyOf(name, v); if (await c.match(key)) return;
    const r = await fetch(urlOf(name), { cache: 'force-cache' });
    if (r.status === 200 && tagOf(r) === v) await c.put(key, r); else r.body?.cancel();
  } catch (e) { if (e && e.name === 'QuotaExceededError') full = true; }
}
async function answer(e, name) {
  let v = ''; asked++;
  try {
    const l = await files(); v = (l && l[name]) || '';
    const kept = v && await within(READ_WAIT, caches.open(CACHE).then(c => c.match(keyOf(name, v))));
    if (kept) { given++; return kept; }
  } catch (err) { v = ''; }
  const r = await fetch(e.request, { cache: 'no-cache' });   // as the server asks for: what the browser itself still has is only checked
  if (v && r.status === 200) e.waitUntil(queue = queue.then(() => save(name, v)));
  return r;
}

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const q = e.request, name = q.method === 'GET' ? nameOf(q.url.split('#')[0]) : null;
  // the page goes to the server by itself; the list is asked for beside it and is there when the page asks for the files
  if (q.mode === 'navigate') {
    if (name === '' || name === 'index.html') { asked = given = 0; e.waitUntil(files(true).then(clean).catch(() => {})); }
    return;
  }
  if (name === null || !KEPT.test(name) || q.headers.has('range')) return;
  e.respondWith(answer(e, name));
});
// the page asks how it goes (countKept in src/core/phone-cache.js)
self.addEventListener('message', e => { if (e.data === 'count' && e.ports[0]) e.ports[0].postMessage({ asked, given }); });
