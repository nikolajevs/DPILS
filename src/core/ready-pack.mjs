/* A finished part of the city as a file: whatever the build of it leaves behind — plain objects, lists, maps, typed arrays,
   functions with a maker (made.mjs) — written by pack() when the site is built (tools/ready.mjs) and
   read on a phone: unpack() beside the page (src/core/helper-worker.mjs), restore() in it. What comes out is what went in,
   to the bit, and one object met in two places is one object again.

   The file: 'DPR1', the length of the head, the head, the blocks one after another, all in gzip (the browser unpacks it
   itself). The head: { tree, blocks }.
   tree: a number, a string, true, false and null stand for themselves, everything else is a list that starts with its kind:
     o {…} an object · a … a list · t the array of a block · p a piece of a shared block (as: 1 — a plain list) · r one met before,
     by its number · m … a map · f a function: its maker and what it was given · x what JSON has no word for
   blocks: { t: the type, n: the numbers in it, s: how many columns, q, e, z: its bytes in the file }. An array goes column by
   column: the numbers of a column as whole ones (q: in parts of 1 / q; without it the bits of a float), then how much each
   differs from the one before, then how much that differs from the same one e places before — a kerb of seven points to
   the row repeats every seventh time — and then the lowest bytes of all of them, the next ones, and so on. Indices of
   triangles (e: 'i') are counted back from the highest one so far. All of it makes long runs of zeros of the regular
   geometry of the streets: 128 MB become 10. */
import { remake } from './made.mjs';

const TYPES = { f4: Float32Array, f8: Float64Array, i4: Int32Array, u4: Uint32Array, i2: Int16Array, u2: Uint16Array, i1: Int8Array, u1: Uint8Array };
const typeOf = a => { for (const t in TYPES) if (a instanceof TYPES[t]) return t; throw new Error('no such array in a ready file: ' + a.constructor.name); };
const MAGIC = 0x31525044, OWN = 65536, LIST = 24, POINTS = 1024;   // bytes: a smaller array shares a block; a plain list of so many numbers goes as an array; the grid of the points (src/core/ready.js snap)

/* ---------- writing ---------- */
// an array whose make the writer should know: s columns; q: its numbers are whole parts of 1 / q (where they are not, the bits are kept)
class Known { constructor(a, s, q, index) { Object.assign(this, { a, s, q, index }); } }
const columns = (a, s, q = 0) => new Known(a, s, q, false), triangles = a => new Known(a, 1, 0, true);

// whole parts of 1 / q, all of them, and no −0
const fits = (a, q) => { for (let i = 0; i < a.length; i++) { const x = a[i] * q; if (x !== (x | 0) || Object.is(x, -0)) return false; } return true; };
const t0f = a => a instanceof Float32Array;   // points: x, z, x, z …
function plant(root) {
  const seen = new Map(), blocks = [], pools = {};
  const pooled = (a, as, s = t0f(a) ? 2 : 1) => { const t = typeOf(a), q = t === 'f4' && fits(a, POINTS) ? POINTS : 0, p = pools[t + q + s] ||= { t, n: 0, parts: [], k: new Known(null, s, q, false) }; if (!p.parts.length) blocks.push(p); const at = p.n; p.parts.push(a); p.n += a.length; return ['p', blocks.indexOf(p), at, a.length, ...(as ? [as] : [])]; };
  const array = (a, k) => a.byteLength < OWN && !k?.q ? pooled(a) : ['t', blocks.push({ t: typeOf(a), n: a.length, a, k }) - 1];
  const whole = v => Number.isInteger(v) && v === (v | 0) && !Object.is(v, -0);
  const list = v => (v.every(whole) ? Int32Array : v.every(x => Object.is(Math.fround(x), x)) ? Float32Array : Float64Array).from(v);
  const put = v => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : ['x', Object.is(v, -0) ? '-0' : String(v)];
    if (v === undefined) return ['x', 'undefined'];
    if (typeof v === 'function') { if (!v.made) throw new Error('a function without a maker in a ready file: ' + (v.name || v)); if (seen.has(v)) return ['r', seen.get(v)]; const args = v.made[1].map(put); seen.set(v, seen.size); return ['f', v.made[0], ...args]; }   // numbered after what it was given: it is made of that
    const k = v instanceof Known ? v : null, o = k ? k.a : v;
    if (seen.has(o)) return ['r', seen.get(o)]; seen.set(o, seen.size);
    if (ArrayBuffer.isView(o)) return array(o, k);
    if (Array.isArray(o)) return o.length >= LIST && o.every(x => typeof x === 'number') ? pooled(list(o), 1, 1) : ['a', ...Array.from(o, put)];
    if (o instanceof Map) return ['m', ...[...o].flatMap(e => e.map(put))];
    if (Object.getPrototypeOf(o) !== Object.prototype) throw new Error('not plain data in a ready file: ' + o.constructor?.name);
    return ['o', Object.fromEntries(Object.entries(o).map(([key, x]) => [key, put(x)]))];
  };
  const tree = put(root);
  for (const b of blocks) if (b.parts) { b.a = new TYPES[b.t](b.n); let o = 0; for (const p of b.parts) { b.a.set(p, o); o += p.length; } b.parts = null; }
  return { tree, blocks };
}

const bitsOf = a => (a.BYTES_PER_ELEMENT >= 4 ? new Int32Array(a.buffer, a.byteOffset, a.byteLength >> 2) : Int32Array.from(a));
// the array as columns of whole numbers: { v, s, q }
function numbers({ a, t, k }) {
  if (k?.q && t === 'f4' && fits(a, k.q)) return { v: Int32Array.from(a, x => x * k.q), s: k.s, q: k.q };
  return { v: bitsOf(a), s: (k?.s || 1) * (t === 'f8' ? 2 : 1), q: 0 };
}
const AFTER = 32, TRY = 60000;   // how far back a repeat is looked for, in how many numbers
function cost(d, e) {   // about how many bits a number takes
  const n = Math.min(d.length, TRY), by = new Map(); let far = 0;
  for (let i = 0; i < n; i++) { const x = e && i >= e ? d[i] - d[i - e] : d[i]; if (x > 4096 || x < -4096) far++; else by.set(x, (by.get(x) || 0) + 1); }
  let h = far * 14; for (const c of by.values()) h -= c * Math.log2(c / n); return h / n;
}
const zig = x => ((x << 1) ^ (x >> 31)) >>> 0;
function planes(z, out) { for (let p = 0; p < 4; p++) { const b = new Uint8Array(z.length); let any = 0; for (let i = 0; i < z.length; i++) any |= b[i] = z[i] >>> (8 * p); if (!any && p) return p; out.push(b); } return 4; }
function encode(b) {
  const out = [], head = { t: b.t, n: b.n };
  if (b.k?.index) { const z = new Uint32Array(b.n); let top = 0; for (let i = 0; i < b.n; i++) { const x = b.a[i]; z[i] = zig(top - x); if (x >= top) top = x + 1; } return { head: { ...head, s: 1, e: 'i', p: [planes(z, out)] }, out }; }
  const { v, s, q } = numbers(b), n = v.length / s | 0; if (n * s !== v.length) return encode({ ...b, k: { s: 1, q: 0 } });
  Object.assign(head, { s, q, e: [], p: [] });
  for (let c = 0; c < s; c++) {
    const d = new Int32Array(n), z = new Uint32Array(n); let was = 0; for (let i = 0; i < n; i++) { const x = v[i * s + c]; d[i] = x - was; was = x; }
    let e = 0, best = cost(d, 0); for (let k = 1; k <= AFTER; k++) { const w = cost(d, k); if (w < best - 0.05) { best = w; e = k; } }
    for (let i = 0; i < n; i++) z[i] = zig((i >= e && e ? d[i] - d[i - e] : d[i]) | 0);
    head.e.push(e); head.p.push(planes(z, out));
  }
  return { head, out };
}
const through = async (parts, S) => new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(S)).arrayBuffer());
async function pack(root) {
  const { tree, blocks } = plant(root), heads = [], body = [];
  for (const b of blocks) { const { head, out } = encode(b), z = await through(out, new CompressionStream('gzip')); b.a = null; heads.push({ ...head, z: z.length }); body.push(z); }
  const head = await through([new TextEncoder().encode(JSON.stringify({ tree, blocks: heads }))], new CompressionStream('gzip'));
  return new Uint8Array(await new Blob([Uint32Array.of(MAGIC, head.length), head, ...body]).arrayBuffer());
}

/* ---------- reading ---------- */
// n numbers whose bytes lie in p rows from b[o] on, into z (short loops of one kind each: a phone goes through 33 million numbers here)
function gather(z, b, o, n, p) {
  if (p === 1) for (let i = 0; i < n; i++) z[i] = b[o + i];
  else if (p === 2) for (let i = 0, k = o + n; i < n; i++) z[i] = b[o + i] | b[k + i] << 8;
  else for (let i = 0, k = o + n, l = k + n, m = p > 3 ? l + n : -1; i < n; i++) z[i] = b[o + i] | b[k + i] << 8 | b[l + i] << 16 | (m < 0 ? 0 : b[m + i] << 24);
  for (let i = 0; i < n; i++) { const x = z[i]; z[i] = (x >>> 1) ^ -(x & 1); }
}
function sum(z, n, e) {
  if (e) for (let i = e; i < n; i++) z[i] = (z[i] + z[i - e]) | 0;
  for (let i = 1, x = z[0]; i < n; i++) z[i] = x = (x + z[i]) | 0;
}
function count(a, z, n) { for (let i = 0, top = 0; i < n; i++) { const x = top - z[i]; a[i] = x; if (x >= top) top = x + 1; } }
function scale(v, z, n, s, c, part) { for (let i = 0, j = c; i < n; i++, j += s) v[j] = z[i] * part; }
function lay(v, z, n, s, c) { for (let i = 0, j = c; i < n; i++, j += s) v[j] = z[i]; }
function decode(h, b) {
  const a = new TYPES[h.t](h.n); let o = 0;
  if (h.e === 'i') { const z = new Int32Array(h.n); gather(z, b, 0, h.n, h.p[0]); count(a, z, h.n); return a; }
  const v = h.q || a.BYTES_PER_ELEMENT < 4 ? a : new Int32Array(a.buffer), s = h.s, n = v.length / s, z = new Int32Array(n);
  for (let c = 0; c < s; c++) { gather(z, b, o, n, h.p[c]); o += h.p[c] * n; sum(z, n, h.e[c]); if (h.q) scale(v, z, n, s, c, 1 / h.q); else lay(v, z, n, s, c); }
  return a;
}
// bytes of the file → { tree, arrays }: one block after another, so the memory of it all is never needed twice
async function unpack(bytes) {
  const [magic, n] = new Uint32Array(bytes.slice(0, 8).buffer); if (magic !== MAGIC) throw new Error('not a ready file');
  const get = (from, to) => through([bytes.subarray(from, to)], new DecompressionStream('gzip'));
  const { tree, blocks } = JSON.parse(new TextDecoder().decode(await get(8, 8 + n))), arrays = []; let o = 8 + n;
  for (const h of blocks) { arrays.push(decode(h, await get(o, o + h.z))); o += h.z; }
  return { tree, arrays };
}
const ODD = { undefined, NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity, '-0': -0 };
function restore({ tree, arrays }) {
  const seen = [], keep = v => { seen.push(v); return v; };
  const get = v => {
    if (!Array.isArray(v)) return v;
    switch (v[0]) {
      case 'o': { const o = keep({}), from = v[1]; for (const k in from) o[k] = get(from[k]); return o; }
      case 'a': { const a = keep([]); for (let i = 1; i < v.length; i++) a.push(get(v[i])); return a; }
      case 't': return keep(arrays[v[1]]);
      case 'p': { const a = arrays[v[1]]; return keep(v[4] ? Array.from(a.subarray(v[2], v[2] + v[3])) : a.slice(v[2], v[2] + v[3])); }
      case 'm': { const m = keep(new Map()); for (let i = 1; i < v.length; i += 2) m.set(get(v[i]), get(v[i + 1])); return m; }
      case 'f': return keep(remake(v[1], v.slice(2).map(get)));
      case 'r': return seen[v[1]];
      default: return ODD[v[1]];
    }
  };
  return get(tree);
}

export { columns, pack, restore, triangles, unpack };
