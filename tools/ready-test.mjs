/* node tools/ready-test.mjs: the file of a finished part (src/core/ready-pack.mjs) gives back what went in, to the bit, and
   its address stands in the page (tools/ready.mjs --put). That the city comes out of it the same: tools/ready.mjs --make. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { known, maker } from '../src/core/made.mjs';
import { columns, pack, restore, triangles, unpack } from '../src/core/ready-pack.mjs';

let passed = 0, failed = 0;
const ok = (what, yes) => { if (yes) passed++; else { failed++; console.log('FAIL', what); } };
const again = async v => restore(await unpack(await pack(v)));
const bits = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength), same = (a, b) => a.constructor === b.constructor && a.length === b.length && bits(a).equals(bits(b));
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

{   // arrays of every kind and size, with and without a grid
  const n = 40000, grid = Float32Array.from({ length: 3 * n }, (_, i) => Math.round((i % 3 === 1 ? 0.12 : i / 7 + rnd()) * 1024) / 1024), wild = Float32Array.from({ length: n }, () => (rnd() - 0.5) * 1e6);
  const index = Uint32Array.from({ length: 3 * n }, (_, i) => Math.max(0, (i / 3 | 0) + [0, 1, -5][i % 3])), v = await again({ grid: columns(grid, 3, 1024), wild: columns(wild, 1, 1024), odd: columns(Float32Array.of(1, 2, 3, 4, 5), 3, 1024), index: triangles(index),
    kinds: [Float64Array.of(1 / 3, -0, NaN, 1e300), Int32Array.of(-2147483648, 2147483647, 0), Uint32Array.of(4294967295, 0), Int16Array.of(-32768, 32767), Uint16Array.of(65535, 1), Int8Array.of(-128, 127), Uint8Array.of(255, 0), new Float32Array(0)] });
  ok('points on the grid', same(v.grid, grid)); ok('numbers off the grid keep their bits', same(v.wild, wild)); ok('an array that is no whole columns', same(v.odd, Float32Array.of(1, 2, 3, 4, 5))); ok('triangles', same(v.index, index));
  ok('every kind of array', same(v.kinds[0], Float64Array.of(1 / 3, -0, NaN, 1e300)) && same(v.kinds[1], Int32Array.of(-2147483648, 2147483647, 0)) && same(v.kinds[2], Uint32Array.of(4294967295, 0)) && same(v.kinds[3], Int16Array.of(-32768, 32767)) && same(v.kinds[4], Uint16Array.of(65535, 1)) && same(v.kinds[5], Int8Array.of(-128, 127)) && same(v.kinds[6], Uint8Array.of(255, 0)) && v.kinds[7].length === 0);
}
{   // plain data: the odd numbers, lists, maps, one object in two places, functions
  const ring = [0.5, 1.25, -3], up = maker('test.up', (a, k) => x => x * k + a[0]), f = up(ring, 3), plain = known('test.plain', x => x + 1);
  const from = { s: 'улица', yes: true, none: null, un: undefined, odd: [-0, NaN, Infinity, -Infinity, 1 / 3, 1e-9], long: Array.from({ length: 100 }, (_, i) => i * 1.5), whole: Array.from({ length: 100 }, (_, i) => i - 50), m: new Map([[3, ring], ['a', { ring }]]), f, g: f, plain };
  const v = await again(from);
  ok('plain values', v.s === 'улица' && v.yes === true && v.none === null && 'un' in v && v.un === undefined); ok('odd numbers', v.odd.every((x, i) => Object.is(x, from.odd[i])));
  ok('long lists stay lists', Array.isArray(v.long) && v.long.every((x, i) => x === i * 1.5) && Array.isArray(v.whole) && v.whole.every((x, i) => x === i - 50));
  ok('a map, and one object is one object again', v.m instanceof Map && v.m.get('a').ring === v.m.get(3)); ok('a function by its maker', v.f(2) === 6.5 && v.f === v.g && v.plain(1) === 2);
  for (const [what, bad] of [['a function without a maker', () => 1], ['an object of a class', new Date(0)]]) ok(what + ' is refused', await pack({ bad }).then(() => false, () => true));
  const bytes = await pack(from); ok('the same file every time', Buffer.from(bytes).equals(Buffer.from(await pack(from))));
  ok('a file cut short is refused', await unpack(bytes.slice(0, bytes.length - 20)).then(() => false, () => true)); ok('another file is refused', await unpack(new Uint8Array(64)).then(() => false, () => true));
}
{   // into a page and out of it
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-ready-test-')), page = dir + '/page', part = 'ready-streets-0123456789.bin', html = () => fs.readFileSync(page + '/index.html', 'utf8'), list = () => JSON.parse(fs.readFileSync(page + '/assets/files.json', 'utf8')).files;
  const put = from => spawnSync(process.execPath, [fileURLToPath(new URL('ready.mjs', import.meta.url)), '--put', page, '--from', dir + '/' + from]).status === 0;
  for (const d of ['page/assets', 'one', 'two', 'none']) fs.mkdirSync(`${dir}/${d}`, { recursive: true });
  const bare = '<head><meta name="city-code" content="./assets/main-a.js">'; fs.writeFileSync(page + '/index.html', bare); fs.writeFileSync(page + '/assets/files.json', '{"files":{"citydata.js":"1-1"}}');
  fs.writeFileSync(`${dir}/one/${part}`, 'one'); fs.writeFileSync(`${dir}/two/ready-streets-abcdef0123.bin`, 'two');
  ok('put: the address, the file, the list of the phones', put('one') && html().includes(`<meta name="ready-streets" content="./assets/${part}"><meta name="city-code"`) && fs.existsSync(`${page}/assets/${part}`) && list()['assets/' + part] && list()['citydata.js']);
  ok('put: another version instead', put('two') && html().includes('abcdef0123') && !html().includes(part) && !fs.existsSync(`${page}/assets/${part}`) && Object.keys(list()).length === 2);
  fs.mkdirSync(dir + '/both'); for (const n of ['ground-0011223344', 'streets-5566778899']) fs.writeFileSync(`${dir}/both/ready-${n}.bin`, n);
  ok('put: two parts', put('both') && html().includes('content="./assets/ready-ground-0011223344.bin"') && html().includes('content="./assets/ready-streets-5566778899.bin"') && !html().includes('abcdef0123') && Object.keys(list()).length === 3);
  ok('put: none, the page as it was', put('none') && html() === bare && Object.keys(list()).length === 1);
  fs.rmSync(dir, { recursive: true });
}
console.log(`ready: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
