/* Puts a built page into dist/ of a site that works, so that nobody meets a half of it (server/deploy/update.sh):
     PAGE_OUT=page npm run build               # the bundle alone: page/index.html and page/assets/
     node server/deploy/install-page.mjs page  # into dist/, with the city data, the models and the pictures of this checkout
   `npm run build` by itself empties dist/assets first and fills it at the end: for the half a minute the VPS builds, a visitor
   got the page and 404 for its code. Here the new code lies down beside the old one, and index.html, which asks for it,
   is the last to change, by a rename. The code replaced stays for a day more: the page asks for the code of the city
   only after the login (src/boot.js), and a lobby opened before the deploy still needs its own. dist/assets/bundle.json
   says what is of now and what is old, the server does not compress the old at its start (server/compress.mjs warm).
   warm: the address of a server that goes on without a restart. It is asked for the new code before the page changes, so
   that it is compressed for the first visitor already. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileList } from './file-list.mjs';

const KEEP_MS = 24 * 3600000, LISTS = new Set(['files.json', 'bundle.json']);

// Incremental copy: the static city data and models weigh over 100 MB, and most builds change only src/. A file is
// copied only when the destination is missing, differs in size, or the source was modified after the last copy
// (a fresh copy is always newer than its source, so an unchanged file is skipped on every next build).
function syncFile(src, dest) {
  const s = statSync(src);
  if (s.isDirectory()) { mkdirSync(dest, { recursive: true }); return readdirSync(src).reduce((n, e) => n + syncFile(src + '/' + e, dest + '/' + e), 0); }
  let d = null; try { d = statSync(dest); } catch (e) { /* not copied yet */ }
  if (d && d.size === s.size && s.mtimeMs <= d.mtimeMs) return 0;
  mkdirSync(dirname(dest), { recursive: true }); copyFileSync(src, dest); return 1;
}
// the files that go beside the bundle as they are, then the versions of those the phones keep (sw.js): while the list
// is not there, the phones ask the server. code: the files of the bundle. PHONE_CACHE=off: nothing is kept
function placeStatic(names, dist, code = []) {
  rmSync(dist + '/assets/files.json', { force: true });
  const copied = names.reduce((n, f) => n + syncFile(f, dist + '/' + f), 0);
  mkdirSync(dist + '/assets', { recursive: true });
  writeFileSync(dist + '/assets/files.json', JSON.stringify(process.env.PHONE_CACHE === 'off' ? { off: true } : { files: fileList(names, dist, code) }));
  return copied;
}

async function installPage(page, dist, names, { warm = '', now = Date.now() } = {}) {
  const from = page + '/assets', to = dist + '/assets', files = readdirSync(from).filter(f => !LISTS.has(f));
  if (!files.length || !statSync(page + '/index.html').size) throw new Error(`${page}: not a built page`);
  mkdirSync(to, { recursive: true });
  for (const f of files) if (!existsSync(`${to}/${f}`) || statSync(`${to}/${f}`).size !== statSync(`${from}/${f}`).size) copyFileSync(`${from}/${f}`, `${to}/${f}`);   // the name has the hash of what is inside

  if (warm) for (const f of files) try { await (await fetch(`${warm}/assets/${f}`, { headers: { 'accept-encoding': 'br' }, signal: AbortSignal.timeout(20000) })).arrayBuffer(); } catch (e) { /* the first visitor waits for it then */ }

  let was = {}; try { was = JSON.parse(readFileSync(to + '/bundle.json', 'utf8')).old || {}; } catch (e) { /* the first page put so */ }
  const old = {}, is = new Set(files);
  for (const f of readdirSync(to)) {
    if (is.has(f) || LISTS.has(f)) continue;
    const since = was[f] || now;   // since when it is not of the page any more
    if (now - since > KEEP_MS) rmSync(`${to}/${f}`, { recursive: true, force: true }); else old[f] = since;
  }
  writeFileSync(to + '/bundle.json', JSON.stringify({ files, old }));

  const copied = placeStatic(names, dist, files);
  copyFileSync(page + '/index.html', dist + '/index.html.new'); renameSync(dist + '/index.html.new', dist + '/index.html');
  return { files: files.length, old: Object.keys(old).length, copied };
}

export { installPage, placeStatic };
