#!/usr/bin/env node
/* npm test: runs every tools/*-test.mjs, a few at a time, each in a process of its own. A new test only needs its file —
   there is no list to add it to. The tests must not share anything: a port is taken free from the system (listen(0)),
   files go to a directory of mkdtemp.
   JOBS=1 npm test runs them one after another (to tell a real failure from a slow machine). */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BROWSER = new Set(['bridge', 'kerb']);   // these need the loaded city of tools/warm.mjs: run by hand
// the long ones go first, so that none is left alone at the end; the order changes only the time, a test missing here still runs
const LONG = ['breakdown', 'combat', 'petrol', 'admin', 'unity', 'du', 'service', 'latgola', 'house', 'fuel', 'shop', 'car', 'fort', 'tunnel'];
const JOBS = Math.max(1, Math.floor(+process.env.JOBS) || Math.min(4, os.availableParallelism()));

const rank = n => LONG.includes(n) ? LONG.indexOf(n) : LONG.length;
const queue = fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('-test.mjs')).map(f => f.slice(0, -'-test.mjs'.length))
  .filter(n => !BROWSER.has(n)).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
const total = queue.length, failed = [], start = Date.now(), secs = t => ((Date.now() - t) / 1000).toFixed(1) + ' s';

// the output is kept until the end of the test: the lines of tests running side by side would mix
const run = name => new Promise(done => {
  const t = Date.now(), out = [], p = spawn(process.execPath, [`tools/${name}-test.mjs`], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => out.push(d));
  p.on('error', e => out.push(Buffer.from(String(e) + '\n')));
  p.on('close', (code, signal) => {
    if (code !== 0) failed.push(name);
    console.log(`\n${code === 0 ? 'ok  ' : 'FAIL'} ${name}  ${secs(t)}${code === 0 ? '' : `  (${signal || 'exit ' + code})`}`);
    process.stdout.write(Buffer.concat(out)); done();
  });
});
const worker = async () => { while (queue.length) await run(queue.shift()); };
await Promise.all(Array.from({ length: JOBS }, worker));

console.log(`\n${total - failed.length} of ${total} tests passed in ${secs(start)}, ${JOBS} at a time`);
if (failed.length) { console.log('FAILED: ' + failed.join(', ')); process.exitCode = 1; }
