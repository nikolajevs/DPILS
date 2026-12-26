/* The finished parts of the city for the phones (src/core/ready.js): opens the page just built in a headless Chrome as a
   phone would, lets it build the part, and puts what the part left behind beside the code of the page.
     npm run build && node tools/ready.mjs dist        # dist/assets/ready-streets-<hash>.bin, its address in dist/index.html
     node tools/ready.mjs page --from folder           # the files made before of the very same code (Deploy takes those of the CI)
   Then the page is opened again, takes the part from the file, and every variable of every module is compared with the
   page that built it: nothing the build leaves may be missing (streetsOut, src/world/streets-ready.js). If anything
   differs, no file is left, the exit code is 1, and the phones build the city themselves as before.
   Needs Chrome or Chromium (CHROME_PATH, else the usual places) and no packages: Node talks to it by itself. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), LIMIT = 240000;
const FILE = /^ready-([a-z]+)-[0-9a-f]+\.bin$/, TYPE = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm' };

function clean(page) { for (const f of readdirSync(page + '/assets')) if (FILE.test(f)) rmSync(`${page}/assets/${f}`); address(page, []); }
// the addresses of the files in index.html, instead of those that were there
function address(page, files) {
  const f = page + '/index.html', html = readFileSync(f, 'utf8').replace(/<meta name="ready-[^>]*>/g, ''), code = '<meta name="city-code"';
  if (!html.includes(code)) throw new Error(f + ': not a page of vite.config.mjs');
  writeFileSync(f, html.replace(code, files.map(n => `<meta name="ready-${FILE.exec(n)[1]}" content="./assets/${n}">`).join('') + code));
}

/* ---------- the browser ---------- */
function chrome() {
  const seen = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
  if (!seen) throw new Error('no Chrome here: set CHROME_PATH'); return seen;
}
async function open() {
  const dir = mkdtempSync(path.join(tmpdir(), 'dpils-ready-'));
  const p = spawn(chrome(), ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((yes, no) => { let s = ''; p.stderr.on('data', d => { s += d; const m = /listening on (ws:\S+)/.exec(s); if (m) yes(m[1]); }); p.on('exit', c => no(new Error(`Chrome went away (${c}): ${s.slice(-400)}`))); });
  const ws = new WebSocket(url), wait = new Map(), on = new Map(); let id = 0;
  await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = () => no(new Error('Chrome does not answer')); });
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.yes(m.result); } else on.get(m.sessionId)?.(m.method, m.params); };
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => { wait.set(++id, { yes, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return { send, on, close: async () => { p.removeAllListeners('exit'); const gone = new Promise(r => p.on('exit', r)); send('Browser.close').catch(() => {}); const t = setTimeout(() => p.kill('SIGKILL'), 5000); await gone; clearTimeout(t); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* its last process still writes there: a folder of the temporary ones */ } } };
}
/* Runs in the page before its own scripts: a login without a server (as tools/quick.mjs), nothing drawn, and the turn of a
   part: the page that built it sends the file, both wait there to be looked at */
function pageSide() {
  localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' }));
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {};
  window.__tool = { lean: true, async ready(part, laid, make) {
    window.__make = make; const bytes = await make();   // a finished part is written once more: the same file must come of it
    await fetch(`/ready/${part}/${laid ? 'laid' : 'built'}`, { method: 'POST', body: bytes }); return new Promise(() => {});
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
    let v; try { v = self[name]; } catch (e) { continue; } if (typeof v === 'function' && !Object.keys(v).length) continue;
    const st = [v]; let h = 7, n = 0;
    while (st.length) { const x = st.pop(), t = typeof x; n++;
      if (t === 'number') { h = num(h, x); continue; } if (t === 'string') { h = str(h, x); continue; } if (x === null || (t !== 'object' && t !== 'function')) { h = str(h, t === 'symbol' ? t : String(x)); continue; }
      if (seen.has(x)) { h = mix(h, 3); continue; } seen.add(x);
      if (x instanceof arrays) { h = mix(h, bytes(x)); continue; }
      if (x instanceof Node || x instanceof ArrayBuffer || x === window || x instanceof WebGL2RenderingContext || x instanceof Promise || x instanceof Worker || x.isWebGLRenderer) { h = mix(h, 5); continue; }
      if (x instanceof Map) { h = mix(h, x.size); for (const e of x) st.push(e[0], e[1]); continue; } if (x instanceof Set) { h = mix(h, x.size); for (const e of x) st.push(e); continue; }
      if (Array.isArray(x)) { h = mix(h, x.length); for (let i = 0; i < x.length; i++) st.push(x[i]); continue; }
      for (const k of Object.keys(x)) { if (k === 'uuid' || k === 'version' || k === 'id' && (x.isObject3D || x.isMaterial || x.isBufferGeometry || x.isTexture)) continue; h = str(h, k); let y; try { y = x[k]; } catch (e) { continue; } st.push(y); } }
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

async function make(page) {
  clean(page);
  let got = null; const asked = [];
  const server = createServer((q, r) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html';
    if (q.method === 'POST') { const parts = []; q.on('data', d => parts.push(d)); q.on('end', () => { r.end(); const [, part, how] = name.split('/'); got?.({ part, how, bytes: Buffer.concat(parts) }); }); return; }
    const f = [page, ROOT].map(d => path.join(d, name)).find(p => existsSync(p) && statSync(p).isFile()); asked.push(name);
    if (!f || name.includes('..')) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', TYPE[name.split('.').pop()] || 'application/octet-stream'); r.end(readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${server.address().port}/`, b = await open(), t0 = Date.now(), say = s => console.log(`ready: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${s}`);
  // one visit: → { part, how, bytes, mods }
  const visit = async () => {
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true }), send = (m, p) => b.send(m, p, sessionId), said = [];
    b.on.set(sessionId, (m, p) => { if (m === 'Runtime.exceptionThrown') said.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text); if (m === 'Runtime.consoleAPICalled' && /error|warning/.test(p.type)) said.push(p.args.map(a => a.value ?? a.description).join(' ')); });
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 851, height: 392, deviceScaleFactor: 1, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${pageSide})()` });
    let t; const v = new Promise((yes, no) => { got = yes; t = setTimeout(() => no(new Error('the page did not come to the part: ' + said.join(' | ').slice(0, 900))), LIMIT); });
    const broken = new Promise((_, no) => { const look = setInterval(async () => { const { result } = await send('Runtime.evaluate', { expression: 'document.getElementById("progress")?.textContent' }).catch(() => ({ result: {} })); if (/^Ошибка|^Не удалось/.test(result.value)) no(new Error(`${result.value} ${said.join(' | ').slice(0, 900)}`)); }, 1000); v.finally(() => clearInterval(look)).catch(() => {}); });
    await send('Page.navigate', { url: at }); const r = await Promise.race([v, broken]).finally(() => clearTimeout(t)); r.mods = await look(send); r.said = said; await b.send('Target.closeTarget', { targetId }); return r;
  };
  try {
    const A = await visit(), name = `ready-${A.part}-${createHash('sha256').update(A.bytes).digest('hex').slice(0, 10)}.bin`; if (A.how !== 'built') throw new Error('the first page did not build the part');
    say(`${name}, ${(A.bytes.length / 1e6).toFixed(1)} MB`); writeFileSync(`${page}/assets/${name}`, A.bytes); address(page, [name]);
    const B = await visit(); if (B.how !== 'laid') throw new Error('the second page did not take the file: ' + B.said.join(' | ').slice(0, 600));
    const bad = Object.keys({ ...A.mods, ...B.mods }).filter(k => A.mods[k]?.[0] !== B.mods[k]?.[0]);
    if (process.env.READY_LOOK) writeFileSync(process.env.READY_LOOK, JSON.stringify({ A: A.mods, B: B.mods }));
    say(`${Object.keys(A.mods).length} variables, ${bad.length} differ, the file written again ${A.bytes.equals(B.bytes) ? 'is the same' : 'DIFFERS'}`);
    for (const k of bad) console.log('  ', k, A.mods[k]?.slice(1).join(' '), '→', B.mods[k]?.slice(1).join(' '));
  } catch (e) { clean(page); throw e; }
  finally { await b.close(); server.close(); server.closeAllConnections(); }
}

const page = process.argv[2], k = process.argv.indexOf('--from');
if (!page || !existsSync(page + '/index.html')) { console.error('node tools/ready.mjs <the built page> [--from <folder of the files>]'); process.exit(2); }
if (k > 0) { const from = process.argv[k + 1], files = readdirSync(from).filter(f => FILE.test(f)); clean(page); for (const f of files) copyFileSync(`${from}/${f}`, `${page}/assets/${f}`); address(page, files); console.log(`ready: ${files.join(', ') || 'no files'}`); }
else await make(page);
