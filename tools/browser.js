'use strict';
/* Shared headless-browser launch for the tools: GPU first, SwiftShader only as a fallback.

   A headless Chromium CAN use the real GPU (on Windows via ANGLE/D3D11); the old default of these tools was
   SwiftShader, which renders ~1 fps. We now try the GPU first and probe the actual WebGL renderer: if it is a
   software one (SwiftShader/llvmpipe — a CI runner without a video card) or WebGL is unavailable, we relaunch
   with the explicit SwiftShader flags, so the tools keep working everywhere.

   launchBrowser({ args, software, ...launchOpts }) -> { browser, gpu, renderer }
     args      extra Chromium flags, passed through;
     software  true forces SwiftShader — for tests that deliberately check the low-fps behaviour;
     DPILS_GPU=0 in the environment does the same; CHROME_PATH sets the browser executable.
   If the Playwright registry expects a browser build that is not installed ("Executable doesn't exist"), the
   newest installed chromium-* under the Playwright browsers dir is picked instead (full chrome.exe preferred:
   its new headless mode uses the GPU even without flags).

   On hybrid Windows laptops (Intel iGPU + NVIDIA dGPU) the OS hands browsers the power-saving adapter by
   default, so headless would render on the iGPU. Before a GPU launch we pin the Playwright chromium exes to
   the high-performance GPU via the per-app DirectX preference (HKCU\...\UserGpuPreferences, GpuPreference=2 —
   the same switch as Settings > Display > Graphics, no admin rights needed). Only test chromium exes are
   touched, only when no preference exists yet; the user's own browser is left alone. DPILS_GPU_PREF=0 skips
   the pin. A warm browser (tools/warm.mjs) started before the pin keeps its old adapter until restarted. */
const { chromium } = require('playwright');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SW_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SOFTWARE = /SwiftShader|llvmpipe|softpipe|software|Basic Render/i;

function findChrome() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
    : path.join(process.env.HOME || '', '.cache', 'ms-playwright'));
  let best = null, bestN = -1;
  try {
    for (const d of fs.readdirSync(root)) {
      const m = /^chromium-(\d+)$/.exec(d);
      if (!m) continue;
      const exe = process.platform === 'win32'
        ? path.join(root, d, 'chrome-win64', 'chrome.exe')
        : path.join(root, d, 'chrome-linux', 'chrome');
      if (+m[1] > bestN && fs.existsSync(exe)) { best = exe; bestN = +m[1]; }
    }
  } catch (e) { /* no browsers dir */ }
  return best;
}

function preferHighPerfGpu(exes) {
  if (process.platform !== 'win32' || process.env.DPILS_GPU_PREF === '0') return;
  const key = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
  for (const exe of new Set(exes.filter(Boolean))) {
    try {
      if (!fs.existsSync(exe)) continue;
      try { execFileSync('reg', ['query', key, '/v', exe], { stdio: 'ignore' }); continue; } catch (e) { /* no preference yet */ }
      execFileSync('reg', ['add', key, '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f'], { stdio: 'ignore' });
      console.log('browser: pinned to the high-performance GPU (UserGpuPreferences) — ' + exe);
    } catch (e) { /* registry unavailable — keep the OS default adapter */ }
  }
}

async function probeRenderer(browser) {
  const p = await browser.newPage();
  try {
    return await p.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return '';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    });
  } finally { await p.close().catch(() => {}); }
}

/* The game takes the mouse when a fight begins (requestPointerLock). A headless Chromium on Windows takes the real one then:
   it shuts the cursor of whoever sits at the machine into the rectangle of a window nobody sees, and Windows keeps it there
   even after the browser is killed (27.12.2026, tools/bench.mjs). So no page of the tools gets it: the page is told that it
   has the lock, with the event that goes with it, and the cursor stays free. The clipboard is the owner's too: what a page
   copies is kept in window.__copied. Runs in the page before its own scripts. */
function freeMouse() {
  let held = null; const tell = to => { if (held !== to) { held = to; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); } };
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held });
  Element.prototype.requestPointerLock = function () { tell(this); return Promise.resolve(); };
  Document.prototype.exitPointerLock = () => tell(null);
  if (navigator.clipboard) navigator.clipboard.writeText = async t => { window.__copied = t; };
}
function guard(b) {
  const context = b.newContext.bind(b);
  b.newContext = async o => { const c = await context(o); await c.addInitScript(freeMouse); return c; };
  b.newPage = async o => { const c = await b.newContext(o), p = await c.newPage(); p.once('close', () => c.close().catch(() => {})); return p; };   // Playwright's own newPage makes its context past newContext
  return b;
}

async function launchBrowser(opts = {}) {
  const { args = [], software = false, ...rest } = opts;
  const forceSw = software || process.env.DPILS_GPU === '0';
  const exe = rest.executablePath || process.env.CHROME_PATH || undefined;
  const gpuArgs = process.platform === 'win32' ? ['--use-angle=d3d11'] : [];
  if (!forceSw) {
    let expected = ''; try { expected = chromium.executablePath(); } catch (e) { /* older playwright */ }
    preferHighPerfGpu([exe, expected, findChrome()]);
  }
  const tryLaunch = (extra, executablePath) => chromium.launch({ headless: true, ...rest, executablePath, args: [...extra, ...args] });
  const launchAny = async extra => {
    try { return await tryLaunch(extra, exe); }
    catch (e) {
      if (!/Executable doesn't exist/i.test(String(e.message))) throw e;
      const found = findChrome();
      if (!found) throw e;
      return tryLaunch(extra, found);
    }
  };

  let b = null, renderer = '', gpu = false;
  if (!forceSw) {
    b = await launchAny(['--ignore-gpu-blocklist', ...gpuArgs]);
    renderer = await probeRenderer(b).catch(() => '');
    gpu = !!renderer && !SOFTWARE.test(renderer);
    if (!gpu) { await b.close().catch(() => {}); b = null; }   // no usable GPU here — fall back to SwiftShader
  }
  if (!b) {
    b = await launchAny(SW_ARGS);
    renderer = await probeRenderer(b).catch(() => '');
    gpu = false;
  }
  console.log('browser: ' + (gpu ? 'GPU' : 'SwiftShader (software)') + (renderer ? ' — ' + renderer : ''));
  return { browser: guard(b), gpu, renderer };
}

/* The Chrome of the player himself (not the Chromium of the tools), started as Windows starts it: with its sandbox, its own painter of the page,
   its own choice of the video card, none of the switches of Playwright; only the tools listen to it. It lives in a folder of its own
   (profile), never in that of the owner: nothing of his is seen or changed, and what Chrome and the driver have made of the
   shaders stays there from run to run, as with a player who comes back. One at a time in a folder.
   launchChrome({ profile, args, hidden }) -> { browser, context, version, renderer, close }; hidden: without a window */
function chromePath() {
  const own = process.platform === 'win32' ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, 'Google/Chrome/Application/chrome.exe'))
    : ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'];
  return [process.env.CHROME_PATH, ...own].find(p => p && fs.existsSync(p)) || '';
}
async function launchChrome({ profile, args = [], hidden = false }) {
  const exe = chromePath(); if (!exe) throw new Error('Chrome is not installed here (CHROME_PATH sets its place)');
  fs.mkdirSync(profile, { recursive: true }); const told = path.join(profile, 'DevToolsActivePort'); fs.rmSync(told, { force: true });
  const p = spawn(exe, ['--user-data-dir=' + profile, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',   // a window under another one draws on
    ...(hidden ? ['--headless=new'] : ['--start-maximized']), ...args, 'about:blank'], { stdio: 'ignore' });
  let gone = false; p.on('exit', () => { gone = true; }); const stop = () => { if (!gone) p.kill(); }; process.once('exit', stop);
  let at = null; for (let i = 0; i < 150 && !at; i++) { await new Promise(r => setTimeout(r, 200)); if (gone) throw new Error('Chrome has closed at once: another one of the tools is open in ' + profile); try { at = fs.readFileSync(told, 'utf8').split('\n'); } catch (e) { /* not yet */ } }
  if (!at) { stop(); throw new Error('Chrome does not answer'); }
  const browser = await chromium.connectOverCDP(`ws://127.0.0.1:${at[0].trim()}${at[1].trim()}`), context = browser.contexts()[0]; await context.addInitScript(freeMouse);
  const page = await context.newPage(), renderer = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), d = gl && gl.getExtension('WEBGL_debug_renderer_info'); return gl ? String(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''; }); await page.close();
  const close = async () => { try { const c = await browser.newBrowserCDPSession(); await c.send('Browser.close'); } catch (e) { /* closing already */ } for (let i = 0; i < 50 && !gone; i++) await new Promise(r => setTimeout(r, 100)); stop(); };
  return { browser, context, version: browser.version(), renderer, close };
}

module.exports = { chromePath, launchBrowser, launchChrome };
