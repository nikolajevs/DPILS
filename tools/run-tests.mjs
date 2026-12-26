#!/usr/bin/env node
/* npm test: runs every tools/*-test.mjs, a few at a time. A new test only needs its file — there is no list to add it to.
   A test runs in a process of its own, except those that import tools/city-world.mjs: reading the city takes longer than
   most of them, so one or two processes read it once and run them one after another.
   The tests must not share anything else: a port is taken free from the system (listen(0)), files go to a directory of
   mkdtemp. What takes time in the game goes by tools/clock.mjs, not by waiting.
   JOBS=1 npm test runs them one after another (to tell a real failure from a slow machine). */
import { fork, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(SELF), '..'), CITY = '--city';
if (process.argv[2] === CITY) cityProcess(); else await main();

async function main() {
  const BROWSER = new Set(['bridge', 'kerb']);   // these need the loaded city of tools/warm.mjs: run by hand
  // the long ones go first, so that none is left alone at the end; the order changes only the time, a test missing here still runs
  const LONG = ['admin', 'combat', 'du', 'unity', 'latgola', 'service', 'house', 'shop', 'fuel', 'car', 'breakdown'];
  const JOBS = Math.max(1, Math.floor(+process.env.JOBS) || Math.min(4, os.availableParallelism()));

  const file = n => path.join(ROOT, 'tools', n + '-test.mjs'), rank = n => LONG.includes(n) ? LONG.indexOf(n) : LONG.length;
  const names = fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('-test.mjs')).map(f => f.slice(0, -'-test.mjs'.length))
    .filter(n => !BROWSER.has(n)).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  const inCity = n => /from '\.\/city-world\.mjs'|import\('\.\/city-world\.mjs'\)/.test(fs.readFileSync(file(n), 'utf8'));
  const city = names.filter(inCity), own = names.filter(n => !city.includes(n)), left = new Set(names), failed = [], start = Date.now();

  // the output is kept until the end of the test: the lines of tests running side by side would mix
  const report = (name, why, ms, out) => {
    left.delete(name); if (why) failed.push(name);
    console.log(`\n${why ? 'FAIL' : 'ok  '} ${name}  ${(ms / 1000).toFixed(1)} s${why ? `  (${why})` : ''}\n${out.trimEnd()}`);
  };
  const runOwn = name => new Promise(done => {
    const t = Date.now(), out = [], p = spawn(process.execPath, [file(name)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => out.push(d));
    p.on('close', (code, signal) => { report(name, code === 0 ? '' : signal || 'exit ' + code, Date.now() - t, Buffer.concat(out).toString()); done(); });
  });
  // a process of the city: it is given the next test when it is done with the last; one that dies takes its test with it, a new one goes on
  const runCity = () => new Promise(done => {
    let name = null, t = 0; const out = [], p = fork(SELF, [CITY], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const next = () => { name = city.shift() ?? null; t = Date.now(); p.send(name); };   // null: no more, it ends
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => out.push(d));
    p.on('message', m => { report(name, m.why, Date.now() - t, m.out); next(); });
    p.on('close', (code, signal) => { if (name) report(name, `the process ended: ${signal || 'exit ' + code}`, Date.now() - t, Buffer.concat(out).toString()); done(name && city.length ? runCity() : undefined); });
    next();
  });

  const tasks = own.map(n => () => runOwn(n)); if (city.length) tasks.splice(JOBS > 1 ? 1 : 0, 0, ...Array(JOBS > 2 ? 2 : 1).fill(runCity));
  await Promise.all(Array.from({ length: JOBS }, async () => { while (tasks.length) await tasks.shift()(); }));

  for (const n of left) failed.push(n);   // never: but a test that did not report is no passed one
  console.log(`\n${names.length - failed.length} of ${names.length} tests passed in ${((Date.now() - start) / 1000).toFixed(1)} s, ${JOBS} at a time`);
  if (failed.length) { console.log('FAILED: ' + failed.join(', ')); process.exitCode = 1; }
}

// the other side of runCity: a test is a module, it fails by a throw or by process.exitCode
function cityProcess() {
  let out = ''; const keep = s => { out += s; return true; };
  process.stdout.write = keep; process.stderr.write = keep;
  const exit = process.exit; process.exit = code => { throw new Error(`process.exit(${code}) would end the tests after this one too: set process.exitCode`); };
  process.on('disconnect', () => exit(0));   // npm test itself was stopped
  process.on('message', async name => {
    if (name === null) exit(0);
    let why = ''; out = ''; process.exitCode = 0;
    try { await import(`./${name}-test.mjs`); if (process.exitCode) why = 'exit ' + process.exitCode; } catch (e) { why = 'error'; out += (e?.stack || e) + '\n'; }
    process.exitCode = 0; process.send({ why, out });
  });
}
