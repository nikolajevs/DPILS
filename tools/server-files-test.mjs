/* What an update of the site does without a restart of the game server (tools/server-files.mjs), and how the page gets into
   dist/ (tools/page-install.mjs). The server is started for real and tells every file of the project it reads: none of them
   may be called the page's, or it would go on with an old one after a deploy. Run by npm test. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { needsRestart, serverModules } from './server-files.mjs';
import { installPage } from './page-install.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-files-'));
let passed = 0, failed = 0;
const ok = (name, cond) => { if (cond) passed++; else { failed++; console.log(`  FAIL ${name}`); } };

{   // every file the server reads until it listens
  const spy = path.join(TMP, 'spy.mjs');
  fs.writeFileSync(spy, `import fs from 'node:fs'; import { registerHooks, syncBuiltinESMExports } from 'node:module'; import { fileURLToPath } from 'node:url';
    const told = new Set(), tell = f => { try { f = f instanceof URL || String(f).startsWith('file:') ? fileURLToPath(f) : String(f); } catch (e) { return; } if (!told.has(f)) { told.add(f); process.stdout.write('READ ' + f + '\\n'); } };
    for (const k of ['readFileSync', 'openSync', 'createReadStream', 'readFile']) { const own = fs[k]; fs[k] = (f, ...a) => { if (typeof f !== 'number') tell(f); return own(f, ...a); }; }
    const own = fs.promises.readFile; fs.promises.readFile = (f, ...a) => { tell(f); return own(f, ...a); };
    syncBuiltinESMExports(); registerHooks({ load(url, ctx, next) { if (url.startsWith('file:')) tell(url); return next(url, ctx); } });`);
  const port = await new Promise(done => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => done(p)); }); });
  const off = Object.fromEntries(['LEADERBOARD', 'ACCOUNTS', 'EVENTS', 'MODERATION', 'STATIC'].map(k => [k, k === 'STATIC' ? '' : 'off']));
  const p = spawn(process.execPath, ['--import', pathToFileURL(spy).href, 'server/index.mjs'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...off, PORT: String(port), SERVERS: '1', BOTS: '0' } });
  let out = '';
  await new Promise(done => { p.on('close', done); p.stdout.on('data', d => { out += d; if (out.includes('shooter server on')) done(); }); });
  p.kill();
  const read = [...out.matchAll(/^READ (.+)$/gm)].map(m => path.relative(ROOT, m[1]).split(path.sep).join('/')).filter(f => !f.startsWith('..') && !f.startsWith('node_modules/') && !path.isAbsolute(f));
  ok('the server started and told its files', out.includes('shooter server on') && read.includes('server/world.mjs') && read.includes('citydata.js') && read.some(f => f.startsWith('src/')));
  const asks = new Set(needsRestart(read)); for (const f of read) ok(`${f} is read by the server, its change needs a restart`, asks.has(f));
}
{   // what is the page's, and what is not known
  const m = serverModules(), none = ['src/style.css', 'src/main.js', 'index.html', 'sw.js', 'models/new.glb', 'textures/small/a.webp', 'docs/game.md', 'README.md', 'tools/shots.js', 'server/deploy/update.sh', '.github/workflows/ci.yml'];
  ok('the page alone: no restart', !needsRestart(none, m).length);
  for (const f of ['server/game.mjs', 'server/admin.html', 'src/buildings/passage-holes.mjs', 'citydata.js', 'package.json', 'package-lock.json', 'new-data.js', 'new/folder.txt', '*']) ok(`${f}: a restart`, needsRestart([f, ...none], m).length === 1);
}
{   // the page into dist/: the code of the page before stays for a day, index.html comes last and whole
  const at = f => path.join(TMP, f), put = (f, t) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), t); }, has = f => fs.existsSync(at('dist/' + f)), DAY = 86400000;
  const page = (n, now) => { fs.rmSync(at('page'), { recursive: true, force: true }); put(`page/assets/main-${n}.js`, 'code ' + n); put('page/index.html', 'page ' + n); return installPage(at('page'), at('dist'), [], { now }); };
  put('dist/index.html', 'page 0'); put('dist/assets/main-0.js', 'code 0'); put('dist/assets/files.json', '{}');
  await page(1, 1000); ok('the new page', fs.readFileSync(at('dist/index.html'), 'utf8') === 'page 1' && has('assets/main-1.js') && has('assets/files.json') && !has('index.html.new'));
  ok('the code before it stays', has('assets/main-0.js'));
  await page(2, 1000 + DAY); ok('a day later still', has('assets/main-0.js') && has('assets/main-1.js') && has('assets/main-2.js'));
  await page(3, 2000 + DAY); ok('and then goes', !has('assets/main-0.js') && has('assets/main-1.js') && has('assets/main-2.js') && has('assets/main-3.js'));
  await page(1, 3000 + 2 * DAY); ok('a return to a page before', has('assets/main-1.js') && !has('assets/main-2.js') && JSON.parse(fs.readFileSync(at('dist/assets/bundle.json'), 'utf8')).files.join() === 'main-1.js');
  fs.rmSync(at('page/assets'), { recursive: true }); fs.mkdirSync(at('page/assets'));
  ok('a broken build is not put', await installPage(at('page'), at('dist'), []).then(() => false, () => true) && fs.readFileSync(at('dist/index.html'), 'utf8') === 'page 1');
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`files of the server and of the page: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
