/* The finished parts of the city (src/core/ready.js): opens the page in a headless Chrome as a phone would, lets it build
   the part, and writes what the part left behind into a file.
     node tools/ready.mjs --make ready                 # ready/ready-ground-<hash>.bin and ready-streets-<hash>.bin, made and checked
     npm run build && node tools/ready.mjs --put dist --from ready   # the files beside the code of the page, their addresses in its index.html
   Both may stand in one command. The files fit only a page of the very same code and city data; the CI
   makes them for every pull request, Deploy puts them into the page (.github/workflows).
   The check: a second page, opened beside the first, takes the parts from their files, and once the last of them lies every
   variable of every module is compared with the page that built them: nothing the build leaves may be missing (streetsOut,
   src/world/streets-ready.js). Two more pages do the same as a computer, and what a computer builds must be the very same
   files. If anything differs, no file is left and the exit code is 1; a page without the file builds the city itself.
   For the names of the variables it looks at a build of its own that is not minified; what is in the file does not depend on that.
   Needs Chrome or Chromium (CHROME_PATH, else the usual places) and no packages: Node talks to it by itself. */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { READY as FILE, fileList } from './file-list.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), LIMIT = 240000, PARTS = ['ground', 'streets'];   // in the order the page lays them (src/main.js)
const TYPE = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm' };

const filesIn = dir => (existsSync(dir) ? readdirSync(dir).filter(f => FILE.test(f)) : []);
// the page with the addresses of the files, instead of those that were there
function addressed(html, files) {
  const code = '<meta name="city-code"'; if (!html.includes(code)) throw new Error('not a page of vite.config.mjs');
  return html.replace(/<meta name="ready-[^>]*>/g, '').replace(code, files.map(n => `<meta name="ready-${FILE.exec(n)[1]}" content="./assets/${n}">`).join('') + code);
}
// the files beside the code of a built page, their addresses in it, and in the list of what the phones keep (sw.js)
function put(page, from) {
  const html = addressed(readFileSync(page + '/index.html', 'utf8'), filesIn(from)), files = filesIn(from), to = page + '/assets/';
  for (const f of filesIn(to)) if (!files.includes(f)) rmSync(to + f);
  for (const f of files) copyFileSync(`${from}/${f}`, to + f);
  if (existsSync(to + 'files.json')) {
    const l = JSON.parse(readFileSync(to + 'files.json', 'utf8')); for (const n in l.files) if (n.startsWith('assets/')) delete l.files[n];
    if (l.files) Object.assign(l.files, fileList([], page, files)); writeFileSync(to + 'files.json', JSON.stringify(l));
  }
  writeFileSync(page + '/index.html', html); return files;
}

/* ---------- the browser ---------- */
function chrome() {
  const seen = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
  if (!seen) throw new Error('no Chrome here: set CHROME_PATH'); return seen;
}
async function open() {
  const dir = mkdtempSync(path.join(tmpdir(), 'dpils-ready-'));
  const p = spawn(chrome(), ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((yes, no) => { let s = ''; p.stderr.on('data', d => { s += d; const m = /listening on (ws:\S+)/.exec(s); if (m) yes(m[1]); }); p.on('exit', c => no(new Error(`Chrome went away (${c}): ${s.slice(-400)}`))); });
  const ws = new WebSocket(url), wait = new Map(), on = new Map(); let id = 0;
  await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = () => no(new Error('Chrome does not answer')); });
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.yes(m.result); } else on.get(m.sessionId)?.(m.method, m.params); };
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => { wait.set(++id, { yes, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return { send, on, close: async () => { p.removeAllListeners('exit'); const gone = new Promise(r => p.on('exit', r)); send('Browser.close').catch(() => {}); const t = setTimeout(() => p.kill('SIGKILL'), 5000); await gone; clearTimeout(t); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* its last process still writes there: a folder of the temporary ones */ } } };
}
/* Runs in the page before its own scripts: a login without a server (as tools/quick.mjs), and the turn of a
   part: the page that built it sends the file; after the last part both stop to be looked at */
function pageSide(visit, last) {
  let seed = 1; Math.random = () => { seed = Math.imul(seed ^ seed >>> 15, seed | 1) + 0x6D2B79F5 | 0; return ((seed ^ seed >>> 14) >>> 0) / 4294967296; };   // the same windows are lit in both,
  Date.now = () => 1.8e12; performance.now = () => 1000;   // the sun stands still,
  window.WebSocket = class { addEventListener() {} send() {} close() {} };   // and nobody counts the attempts to reach a server
  localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' }));
  // nothing is drawn, and the video card (here a program) is given nothing to keep
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap', 'bufferData', 'bufferSubData']) WebGL2RenderingContext.prototype[n] = () => {};
  window.__tool = { lean: true, wait: 120000, async ready(part, laid, make) {
    window.__make = make; const bytes = laid ? '' : await make();
    await fetch(`/ready/${visit}/${part}/${laid ? 'laid' : 'built'}`, { method: 'POST', body: bytes }); if (part === last) return new Promise(() => {});
  } };
}

/* ---------- what the modules hold ----------
   Every variable of the bundle, as a number for each, taken from the scope a function of it carries. An object that two
   variables reach counts for the first of them. Not counted: what belongs to the browser and to three's bookkeeping. */
const WALK = `function () {
  const out = {}, seen = new Set(), arrays = Object.getPrototypeOf(Uint8Array), self = this.object || this;
  const mix = (h, v) => Math.imul(h ^ v, 16777619), f = new Float64Array(1), u = new Int32Array(f.buffer), num = (h, v) => { f[0] = v; return mix(mix(h, u[0]), u[1]); };
  const str = (h, s) => { for (let i = 0; i < s.length; i++) h = mix(h, s.charCodeAt(i)); return h; };
  const bytes = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n = b.byteOffset % 4 ? 0 : b.length >> 2; let h = b.length; if (n) for (const x of new Int32Array(b.buffer, b.byteOffset, n)) h = mix(h, x); for (let i = 4 * n; i < b.length; i++) h = mix(h, b[i]); return h; };
  for (const name of Object.keys(self)) {
    let v; try { v = self[name]; } catch (e) { continue; } if (typeof v === 'function' && !Object.keys(v).length) continue; if (v && (v.isVector2 || v.isVector3 || v.isVector4 || v.isMatrix3 || v.isMatrix4 || v.isQuaternion || v.isColor || v.isBox3)) continue;   // one of three for the sums of its module
    const st = [v]; let h = 7, n = 0;
    while (st.length) { const x = st.pop(), t = typeof x; n++;
      if (t === 'number') { h = num(h, x); continue; } if (t === 'string') { h = str(h, x); continue; } if (x === null || (t !== 'object' && t !== 'function')) { h = str(h, t === 'symbol' ? t : String(x)); continue; }
      if (seen.has(x)) { h = mix(h, 3); continue; } seen.add(x);
      if (x instanceof arrays) { h = mix(h, bytes(x)); continue; }
      if (x instanceof Node || x instanceof ArrayBuffer || x === window || x instanceof WebGL2RenderingContext || x instanceof Promise || x instanceof Worker || x.isWebGLRenderer) { h = mix(h, 5); continue; }
      if (x instanceof Map) { h = mix(h, x.size); for (const e of x) st.push(e[0], e[1]); continue; } if (x instanceof Set) { h = mix(h, x.size); for (const e of x) st.push(e); continue; }
      if (Array.isArray(x)) { h = mix(h, x.length); for (let i = 0; i < x.length; i++) st.push(x[i]); continue; }
      for (const k of Object.keys(x).sort()) { if (k === 'uuid' || k === 'version' || k === 'id' && (x.isObject3D || x.isMaterial || x.isBufferGeometry || x.isTexture)) continue; h = str(h, k); let y; try { y = x[k]; } catch (e) { continue; } st.push(y); } }
    out[name] = [h, n, v === null ? 'null' : v?.constructor?.name || typeof v];
  }
  return JSON.stringify(out);
}`;
async function look(send) {
  const { result: fn } = await send('Runtime.evaluate', { expression: 'window.__make' }), { internalProperties } = await send('Runtime.getProperties', { objectId: fn.objectId, ownProperties: true });
  const { result: scopes } = await send('Runtime.getProperties', { objectId: internalProperties.find(p => p.name === '[[Scopes]]').value.objectId, ownProperties: true }), all = {};
  for (const s of scopes) if (s.value?.objectId && !/Global/.test(s.value.description)) {
    const { result, exceptionDetails } = await send('Runtime.callFunctionOn', { objectId: s.value.objectId, functionDeclaration: WALK, returnByValue: true }); if (exceptionDetails) throw new Error('the look at the modules: ' + JSON.stringify(exceptionDetails).slice(0, 300));
    Object.assign(all, JSON.parse(result.value));
  }
  return all;
}

/* What two pages never have alike: clocks and counters, and arrays a module reuses for its sums (filled by the build only).
   A name that is new here must be such a one: anything a later part of the city reads belongs into the file. */
const APART = new Set(['team', 'peak', 'early', 'SHADER_LOG', 'KEPT', 'pageId', '_object3DId', '_id', 'timer', 'FR', 'KP', 'KP0', 'KPP']);
const plain = name => name.replace(/\$\d+$/, '');   // the bundle numbers a name met in two modules

async function make(out) {
  const page = mkdtempSync(path.join(tmpdir(), 'dpils-page-'));
  const come = new Map(), made = {}, file = {}; for (const p of PARTS) made[p] = new Promise(r => { file[p] = r; });   // the files, once a page has built the parts; who waits for which visit
  const { status, stderr } = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--minify', 'false', '--logLevel', 'warn'], { cwd: ROOT, env: { ...process.env, PAGE_OUT: page }, encoding: 'utf8' }); if (status) throw new Error('the build: ' + stderr);
  const server = createServer((q, r) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html';
    if (q.method === 'POST') { const parts = []; q.on('data', d => parts.push(d)); q.on('end', () => { r.end(); const [, visit, part, how] = name.split('/'); come.get(+visit)?.({ part, how, bytes: Buffer.concat(parts) }); }); return; }
    const part = FILE.exec(name.slice(7)); if (part) { made[part[1]].then(b => r.end(b)); return; }   // the page that takes the parts is opened beside the one that builds them and waits for the files here
    const f = [page, ROOT].map(d => path.join(d, name)).find(p => existsSync(p) && statSync(p).isFile());
    if (!f || name.includes('..')) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', TYPE[name.split('.').pop()] || 'application/octet-stream'); r.end(q.url === '/?finished' ? addressed(readFileSync(f, 'utf8'), PARTS.map(p => `ready-${p}-0.bin`)) : readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${server.address().port}/`, b = await open(), say = s => console.log(`ready: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${s}`);
  // one visit of a phone or of a computer (desk), which takes the finished parts or builds them: → { how: { part: 'built' or 'laid' }, mods }; on(part, bytes): what it built
  let visits = 0; const visit = async (desk, finished, on = () => {}) => {
    const n = ++visits;
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank', newWindow: true }), { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true }), send = (m, p) => b.send(m, p, sessionId), said = [];
    b.on.set(sessionId, (m, p) => { if (m === 'Runtime.exceptionThrown') said.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text); if (m === 'Runtime.consoleAPICalled' && /error|warning/.test(p.type)) said.push(p.args.map(a => a.value ?? a.description).join(' ')); });
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 851, height: 392, deviceScaleFactor: 1, mobile: !desk }); if (!desk) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${pageSide})(${n}, ${JSON.stringify(PARTS.at(-1))})` });
    let t; const v = new Promise((yes, no) => { const how = {}; come.set(n, r => { how[r.part] = r.how; if (r.how === 'built') on(r.part, r.bytes); if (r.part === PARTS.at(-1)) yes({ how }); }); t = setTimeout(() => no(new Error('the page did not come to the part: ' + said.join(' | ').slice(0, 900))), LIMIT); });
    const broken = new Promise((_, no) => { const look = setInterval(async () => { const { result } = await send('Runtime.evaluate', { expression: 'document.getElementById("progress")?.textContent' }).catch(() => ({ result: {} })); if (/^Ошибка|^Не удалось/.test(result.value)) no(new Error(`${result.value} ${said.join(' | ').slice(0, 900)}`)); }, 1000); v.finally(() => clearInterval(look)).catch(() => {}); });
    await send('Page.navigate', { url: at + (finished ? '?finished' : '') }); const r = await Promise.race([v, broken]).finally(() => clearTimeout(t)); r.mods = await look(send); r.said = said; await b.send('Target.closeTarget', { targetId }); return r;
  };
  try {
    const files = {}, all = (v, how) => PARTS.every(p => v.how[p] === how), WHO = ['a phone', 'a computer'];
    // the first page: a phone, whose files these are; the other three beside it
    const built = [visit(0, false, (part, bytes) => { const name = `ready-${part}-${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}.bin`; files[name] = bytes; file[part](bytes); say(`${name}, ${(bytes.length / 1e6).toFixed(1)} MB`); }),
      visit(1, false, async (part, bytes) => { if (!bytes.equals(await made[part])) other.push(part); })], laid = [visit(0, true), visit(1, true)], other = [];
    for (const v of [...built, ...laid]) v.catch(() => {});   // awaited below, one after another
    // a counter that ran differently by chance does not do so twice: a second look before a refusal
    const same = async desk => {
      const A = await built[desk]; if (!all(A, 'built')) throw new Error(`the page of ${WHO[desk]} did not build the parts`);
      let bad = null, names;
      for (let i = 0; i < 2 && (!bad || bad.length); i++) {
        const B = await (i ? visit(desk, true) : laid[desk]); if (!all(B, 'laid')) throw new Error(`the page of ${WHO[desk]} did not take the files (${JSON.stringify(B.how)}): ` + B.said.join(' | ').slice(0, 600));
        names = Object.keys({ ...A.mods, ...B.mods }); bad = (bad || names).filter(k => A.mods[k]?.[0] !== B.mods[k]?.[0] && !APART.has(plain(k)));
        if (bad.length) bad.why = bad.map(k => `  ${k}: ${A.mods[k]?.slice(1).join(' ')} → ${B.mods[k]?.slice(1).join(' ')}`).join('\n');
        if (!i && bad.length) say(`not the same on ${WHO[desk]}, a second look: ${bad.join(' ').slice(0, 300)}`);
      }
      if (bad.length) throw new Error(`variables that are not the same on ${WHO[desk]} when the parts come from their files (src/world/ground-ready.js, streets-ready.js, APART in tools/ready.mjs):\n${bad.why}`);
      say(`the same city from the files on ${WHO[desk]}: ${names.length} variables compared`);
    };
    await Promise.all([same(0), same(1)]);
    if (other.length) throw new Error(`a computer builds other parts than a phone, one file cannot do for both: ${other.join(', ')} (LITE, TOUCH in what streetsOut and groundOut gather)`);
    mkdirSync(out, { recursive: true }); for (const f of filesIn(out)) rmSync(path.join(out, f)); for (const n in files) writeFileSync(path.join(out, n), files[n]);
  } finally { await b.close(); server.close(); server.closeAllConnections(); rmSync(page, { recursive: true, force: true }); }
}

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ''; }, t0 = Date.now(), out = arg('--make'), page = arg('--put'), from = arg('--from') || out;
if (!out && !(page && from) || page && !existsSync(page + '/index.html')) { console.error('node tools/ready.mjs [--make <folder for the files>] [--put <a built page> [--from <folder of the files>]]'); process.exit(2); }
try { if (out) await make(out); if (page) console.log(`ready: in the page: ${put(page, from).join(', ') || 'no files'}`); }
catch (e) { console.error('ready: ' + e.message); process.exit(1); }
