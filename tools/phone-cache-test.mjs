/* The files a phone keeps (sw.js) without a browser: the worker runs in a vm with a server, a storage and a page of the
   test. A kept file is given without a request, a new version always comes from the server, a file that is not of the list
   is not kept, everything of the game's server passes by, and without a list, room or storage the page gets its files as
   before. Run by npm test. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileList } from './file-list.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), CODE = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), SITE = 'https://game.test/';
const tag = text => text.length.toString(16) + '-' + [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16);   // as the server: hex-hex, another for another text
let passed = 0, failed = 0;
const ok = (name, cond) => { if (cond) passed++; else { failed++; console.log(`  FAIL ${name}`); } };

// the server of the test: files { name: text }, the list of their versions made as the build does; the storage outlives the worker
function world(files) {
  const w = { files, list: null, asked: [], store: new Map(), room: Infinity, broken: false, gone: false, now: 0, sw: null };
  w.versions = () => ({ files: Object.fromEntries(Object.entries(w.files).map(([n, t]) => [n, tag(t)])) });
  w.list = w.versions();
  const cache = {
    async match(k) { const r = w.store.get(String(k.url || k)); return r && r.clone(); },
    async put(k, r) { const b = await r.clone().arrayBuffer(); if (b.byteLength > w.room) throw new DOMException('full', 'QuotaExceededError'); w.store.set(k, r); },
    async keys() { return [...w.store.keys()].map(url => ({ url })); },
    async delete(k) { return w.store.delete(String(k.url || k)); }
  };
  const caches = { async open() { if (w.broken) throw new Error('no storage'); return cache; }, async delete() { w.store.clear(); return true; } };
  const fetch = async (q, how = {}) => {
    const url = q.url || q, name = decodeURIComponent(url.slice(SITE.length)); w.asked.push((how.cache === 'force-cache' ? 'again ' : '') + name); if (how.cache !== 'force-cache') w.how = how.cache;
    if (name === 'assets/files.json') { if (!w.list) throw new TypeError('no network'); return new Response(JSON.stringify(w.list)); }
    return name in w.files ? new Response(w.files[name], { headers: { 'content-type': 'text/x-test', 'x-file-size': '6', etag: `W/"${tag(w.files[name])}-br"` } }) : new Response('no', { status: 404 });
  };
  // a new worker over the same storage: the browser stops an idle one and starts it again
  w.start = () => {
    const on = {}, self = { location: { href: SITE + 'sw.js' }, addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {}, clients: { claim() {} }, registration: { async unregister() { w.gone = true; } } };
    vm.runInNewContext(CODE, { self, caches, fetch, URL, Response, setTimeout: (f, ms) => setTimeout(f, ms / 100).unref(), clearTimeout, Date: { now: () => w.now } });
    w.sw = on; return w;
  };
  // a request of the page → { text, passed: the worker did not touch it, net: what the server was asked for }
  w.get = async (url, { mode = 'no-cors', method = 'GET', headers = {} } = {}) => {
    const later = []; let p = null; w.asked = [];
    w.sw.fetch({ request: { url: new URL(url, SITE).href, method, mode, headers: new Headers(headers) }, respondWith: x => { p = x; }, waitUntil: x => { later.push(x); } });
    const again = n => n.startsWith('again '), r = p && await p, text = r && await r.text(), size = r && r.headers.get('x-file-size'), type = r && r.headers.get('content-type');
    for (let i = 0; i < later.length; i++) await later[i];
    return { text, size, type, passed: !p, net: w.asked.filter(n => n !== 'assets/files.json' && !again(n)), kept: w.asked.filter(again).length, lists: w.asked.filter(n => n === 'assets/files.json').length };
  };
  w.open = () => w.get('', { mode: 'navigate' });
  return w.start();
}
const FILES = { 'citydata.js': 'city 1', 'models/small/ak.glb': 'gun 1', 'textures/a b.webp': 'pic 1', 'sounds/shot.mp3': 'bang' };

{   // the first visit fills the memory, the second asks for the list only
  const w = world({ ...FILES }); const nav = await w.open();
  ok('the page itself goes to the server by itself', nav.passed && nav.lists === 1);
  let r = await w.get('citydata.js'); ok('the first visit asks the server', r.text === 'city 1' && r.net.length === 1 && w.how === 'no-cache' && r.lists === 0);
  for (const n in FILES) await w.get(n);
  ok('every file is kept once', w.store.size === 4);
  w.start(); await w.open(); let net = 0; for (const n in FILES) { r = await w.get(n); net += r.net.length + r.lists; ok(`${n} from the memory`, r.text === FILES[n]); }
  ok('the second visit asks for no file', net === 0);
  let told = null; w.sw.message({ data: 'count', ports: [{ postMessage: m => { told = m; } }] }); ok('the page is told how many', told.asked === 4 && told.given === 4);
  r = await w.get('citydata.js'); ok('the size for the loading bar and the type are kept', r.size === '6' && r.type === 'text/x-test');

  // a new version: only the changed file comes, the old copy goes
  w.files['citydata.js'] = 'city 2'; w.list = w.versions(); delete w.list.files['sounds/shot.mp3'];
  await w.open(); ok('the old copies are deleted', w.store.size === 2);
  r = await w.get('citydata.js'); ok('a changed file comes from the server', r.text === 'city 2' && r.net.length === 1);
  r = await w.get('citydata.js'); ok('and is kept again', r.text === 'city 2' && !r.net.length);
  r = await w.get('models/small/ak.glb'); ok('the rest stays', r.text === 'gun 1' && !r.net.length);
  r = await w.get('sounds/shot.mp3'); await w.get('sounds/shot.mp3'); ok('a file out of the list is asked for every time', r.net.length === 1 && w.asked.length === 1 && w.store.size === 3);

  // back to the old version
  w.files['citydata.js'] = 'city 1'; w.list = w.versions(); await w.open(); r = await w.get('citydata.js'); ok('a return to the old version', r.text === 'city 1');
}
{   // a deploy between the list and the file: the new bytes go to the page and are not kept under the old version
  const w = world({ ...FILES }); await w.open(); w.files['citydata.js'] = 'city 2';
  let r = await w.get('citydata.js'); ok('the bytes of the server go to the page', r.text === 'city 2'); ok('they are not kept', w.store.size === 0);
  w.files['citydata.js'] = 'city 1'; r = await w.get('citydata.js'); ok('no wrong bytes later', r.text === 'city 1');
  // a page open for long asks for the list again, one request; the worker started anew too
  w.now += 6 * 60000; w.files['citydata.js'] = 'city 3'; w.list = w.versions(); r = await w.get('citydata.js'); ok('the list is asked again after five minutes', r.lists === 1 && r.text === 'city 3');
  w.files['citydata.js'] = 'city 4'; w.list = w.versions(); w.start(); r = await w.get('citydata.js'); ok('a worker started anew asks for the list', r.lists === 1 && r.text === 'city 4');
}
{   // what is not the worker's
  const w = world({ ...FILES }); await w.open();
  for (const u of ['assets/main-abc.js', 'assets/helper-worker-abc.js', 'auth/me?key=1', 'health', 'stash', 'leaderboard?period=all', 'admin', 'sw.js', 'index.html', 'citydata.js?x=1', 'https://fonts.test/citydata.js', 'manifest.webmanifest']) ok(`${u} is not touched`, (await w.get(u)).passed);
  ok('a post is not touched', (await w.get('citydata.js', { method: 'POST' })).passed);
  ok('a part of a file is not touched', (await w.get('sounds/shot.mp3', { headers: { range: 'bytes=0-1' } })).passed);
  const r = await w.get('models/none.glb'); ok('a missing file is missing', r.text === 'no' && w.store.size === 0);
}
{   // no list, no room, no storage: the files come as before
  let w = world({ ...FILES }); await w.open(); await w.get('citydata.js'); w.list = null; w.start(); await w.open();
  let r = await w.get('citydata.js'); ok('no list: from the server', r.text === 'city 1' && r.net.length === 1); ok('no list: nothing is deleted', w.store.size === 1);
  w.list = w.versions(); w.now += 11000; r = await w.get('citydata.js'); ok('the list came back', !r.net.length && r.text === 'city 1');
  w = world({ ...FILES }); w.room = 2; await w.open(); await w.get('citydata.js'); r = await w.get('citydata.js'); ok('no room: from the server', r.text === 'city 1' && w.store.size === 0 && !r.kept);
  w = world({ ...FILES }); w.broken = true; await w.open(); r = await w.get('citydata.js'); ok('no storage: from the server', r.text === 'city 1');
}
{   // switched off by the list
  const w = world({ ...FILES }); await w.open(); await w.get('citydata.js'); w.list = { off: true }; await w.open();
  ok('off: nothing is kept, the worker goes', w.store.size === 0 && w.gone);
  const r = await w.get('citydata.js'); ok('off: from the server', r.text === 'city 1' && w.store.size === 0);
}
{   // the real list: the worker takes every file of it, and none of the city data is forgotten
  const { STATIC } = await import('../vite.config.mjs'), list = fileList(STATIC, ROOT), w = world({}); w.list = { files: list }; await w.open();
  const boot = JSON.parse(/const FILES = (\[.*?\]);/.exec(fs.readFileSync(path.join(ROOT, 'src/boot.js'), 'utf8'))[1].replaceAll("'", '"'));
  ok('the city data are in the list', boot.length > 10 && boot.every(f => list[f]));
  let left = ''; for (const n in list) if ((await w.get(encodeURI(n))).passed) left = n;
  ok(`${left} is in the list, and the worker does not take it`, !left);
  // the finished parts of the city: those of the page of now, by the names the build gives them
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-list-')), part = 'ready-streets-0123456789.bin'; fs.mkdirSync(dir + '/assets'); fs.writeFileSync(`${dir}/assets/${part}`, 'x'); fs.writeFileSync(dir + '/assets/main-abc.js', 'x');
  const l2 = fileList([], dir, ['main-abc.js', part]); fs.rmSync(dir, { recursive: true });
  ok('a finished part is in the list, the code is not', Object.keys(l2).join() === 'assets/' + part); ok('and the worker takes it', !(await w.get('assets/' + part)).passed);
  ok('sw.js is built', STATIC.includes('sw.js') && !list['sw.js']);
}
console.log(`phone cache: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
