#!/usr/bin/env node
/* Which of the changed files the running game server has in memory (server/deploy/update.sh): the names come one a line on
   stdin, and those that need a restart are printed. The page and its files are read from the disk at every request, so an
   update that touches nothing else goes to the site without a restart, which throws the players out of their fights.
     git diff --no-renames --name-only OLD NEW | node tools/server-files.mjs
   No restart only for what is known to be the page's: the folders and files of PAGE, and the modules of src/ the server does
   not import. Everything else, a new kind of file too, asks for one. tools/server-files-test.mjs starts the server and
   checks that nothing it reads is called the page's here. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = /^(docs|tools|textures|sounds|models|\.github|\.claude|server\/deploy)\/|\.md$|^(index\.html|daugavpils\.html|sw\.js|vite\.config\.mjs|manifest\.webmanifest|\.gitignore|favicon\.\w+|[\w-]+\.png)$/;

// the modules the server is made of: server/index.mjs and all it imports, one through another
function serverModules(root = ROOT) {
  const seen = new Set(), queue = [path.join(root, 'server/index.mjs')];
  while (queue.length) {
    const f = queue.pop(); if (seen.has(f) || !fs.existsSync(f)) continue;
    seen.add(f);
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:\bfrom|\bimport|\bURL\s*\(|\bWorker\s*\()\s*\(?\s*['"`](\.[^'"`]+)['"`]/g)) queue.push(path.resolve(path.dirname(f), m[1]));
  }
  return new Set([...seen].map(f => path.relative(root, f).split(path.sep).join('/')));
}
const needsRestart = (names, modules = serverModules()) => names.filter(n => !(PAGE.test(n) || (n.startsWith('src/') && !modules.has(n))));

export { needsRestart, serverModules };

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const n of needsRestart(fs.readFileSync(0, 'utf8').split('\n').filter(Boolean))) console.log(n);
