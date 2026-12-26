/* The list «file → version» of the files a phone keeps (sw.js): the build and the deploy write it into
   dist/assets/files.json (placeStatic in tools/page-install.mjs), beside the bundle and not in the root of dist: `npm run build`
   empties the folder, so a list does not outlive the build that wrote it, not even after a return to a version of the
   project without sw.js.
   The version is the one the server puts into the ETag of the file (versionOf: its size and time), so the list is made of
   the files of dist as they lie there, after the copy. */
import { readdirSync, statSync } from 'node:fs';
import { versionOf } from '../server/compress.mjs';

const FOLDERS = /^(models|textures|sounds)(\/|$)/, DATA = /^[\w-]+\.js$/, READY = /^ready-([a-z]+)-[0-9a-f]+\.bin$/;   // what sw.js keeps (KEPT there), READY: the finished parts of the city in assets/ (tools/ready.mjs); the page, the icons and sw.js itself are not in the list
// code: the files of the bundle, of which the finished parts are kept
function fileList(names, dir = '.', code = []) {
  const files = {};
  const add = name => {
    const st = statSync(dir + '/' + name);
    if (st.isDirectory()) { for (const e of readdirSync(dir + '/' + name).sort()) add(name + '/' + e); return; }
    if (!name.endsWith('.md')) files[name] = versionOf(st);
  };
  for (const n of names) if (n !== 'sw.js' && (FOLDERS.test(n) || DATA.test(n))) add(n);
  for (const f of code) if (READY.test(f)) add('assets/' + f);
  return files;
}

export { READY, fileList };
