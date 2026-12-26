/* A .glb as its two chunks, and what a small version (tools/small-files.mjs) keeps of its source. Without any library:
   npm test reads the files with it too. */
import { createHash } from 'node:crypto';
import { SMALL_SIDE } from '../src/render/small-files.mjs';

function glb(b) {
  if (b.toString('latin1', 0, 4) !== 'glTF') throw new Error('not a .glb');
  const n = b.readUInt32LE(12);
  return { json: JSON.parse(b.toString('utf8', 20, 20 + n)), bin: b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n)) };
}
/* The pieces of the binary chunk in their order: { at, size, view: the buffer view that is the piece, owners: what holds
   its place }. A view packed by meshopt has its place in the extension; its own numbers speak of the unpacked buffer. */
function pieces(json) {
  const by = new Map();
  (json.bufferViews || []).forEach((v, i) => {
    const m = v.extensions && v.extensions.EXT_meshopt_compression, o = m || v; if (o.buffer !== 0) return;
    const at = o.byteOffset || 0, key = at + ':' + o.byteLength;
    if (!by.has(key)) by.set(key, { at, size: o.byteLength, view: i, owners: [] });
    by.get(key).owners.push(o);
  });
  return [...by.values()].sort((a, b) => a.at - b.at);
}
// the mark of a source (or of the few a small version is made of), and the mark a small version carries ('' — none)
const markOf = (...src) => src.reduce((h, b) => h.update(b), createHash('sha1')).digest('hex') + '@' + SMALL_SIDE;
const markIn = small => (/smallOf\W{1,4}([0-9a-f]{40}@\d+)/.exec(small.toString('latin1')) || [])[1] || '';

export { glb, markIn, markOf, pieces };
