/* The list «file → version» of the files a phone keeps (sw.js): the build and the deploy write it into
   dist/assets/files.json (placeStatic in tools/page-install.mjs), beside the bundle and not in the root of dist: `npm run build`
   empties the folder, so a list does not outlive the build that wrote it, not even after a return to a version of the
   project without sw.js.
   The version is the one the server puts into the ETag of the file (versionOf: its size and time), so the list is made of
   the files of dist as they lie there, after the copy. */
import { readdirSync, statSync } from 'node:fs';
import { versionOf } from '../server/compress.mjs';

const FOLDERS = /^(models|textures|sounds)(\/|$)/, DATA = /^[\w-]+\.js$/;   // what sw.js keeps (KEPT there); the page, the icons and sw.js itself are not in the list
function fileList(names, dir = '.') {
  const files = {};
  const add = name => {
    const st = statSync(dir + '/' + name);
    if (st.isDirectory()) { for (const e of readdirSync(dir + '/' + name).sort()) add(name + '/' + e); return; }
    if (!name.endsWith('.md')) files[name] = versionOf(st);
  };
  for (const n of names) if (n !== 'sw.js' && (FOLDERS.test(n) || DATA.test(n))) add(n);
  return files;
}

export { fileList };
