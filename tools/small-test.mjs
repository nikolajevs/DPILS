/* The small files of a touch screen (src/render/small-files.mjs) against the files they are made of: every model and the
   grain have one, made of the file as it is now, and so does every picture of the inventory; the geometry in it is the model's byte for byte, and no
   picture is left over the size. A model changed without them would reach computers and never the phones. Run by npm test. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GRAIN_FILES, PICS, SMALL_GRAIN, SMALL_SIDE, picFile, smallModel } from '../src/render/small-files.mjs';
import { glb, markIn, markOf, pieces } from './glb.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f));
let passed = 0, failed = 0;
const ok = (name, cond) => { if (cond) passed++; else { failed++; console.log(`  FAIL ${name}`); } };
const HOW = 'npm i --no-save sharp && node tools/small-files.mjs';

const avifSize = b => { const i = b.indexOf('ispe'); return i < 0 ? [0, 0] : [b.readUInt32BE(i + 8), b.readUInt32BE(i + 12)]; };
function webpSize(b) {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
const sizeOf = (mime, b) => mime === 'image/webp' ? webpSize(b) : mime === 'image/avif' ? avifSize(b) : mime === 'image/png' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;

const models = fs.readdirSync(path.join(ROOT, 'models')).filter(f => f.endsWith('.glb')).map(f => 'models/' + f);
for (const [to, ...from] of [[SMALL_GRAIN, ...GRAIN_FILES], ...models.map(f => [smallModel(f), f])]) {
  if (!fs.existsSync(path.join(ROOT, to))) { ok(`${from[0]}: no small version for the phones — ${HOW}`, false); continue; }
  const src = read(from[0]), small = read(to);
  if (markIn(small) !== markOf(...from.map(read))) { ok(`${to} is made of another ${from.join(', ')} — ${HOW}`, false); continue; }
  ok(to, true);
  if (to === SMALL_GRAIN) { ok(`${to}: its four sheets are not half of each side`, webpSize(src).join() === avifSize(small).join()); continue; }
  const a = glb(src), b = glb(small), pa = pieces(a.json), pb = pieces(b.json);
  const pictures = new Map((a.json.images || []).map((im, i) => [im.bufferView, i]));
  ok(`${to}: its pieces are not those of the model`, pa.length === pb.length);
  let same = true, over = 0, cut = 0;
  for (let i = 0; i < pa.length && i < pb.length; i++) {
    const p = pa[i], q = pb[i], x = a.bin.subarray(p.at, p.at + p.size), y = b.bin.subarray(q.at, q.at + q.size);
    if (p.view !== q.view) { same = false; continue; }
    const im = pictures.get(p.view); if (im === undefined) { if (!x.equals(y)) same = false; continue; }
    const [w, h] = sizeOf(a.json.images[im].mimeType, x), [sw, sh] = sizeOf(b.json.images[im].mimeType, y), k = Math.min(1, SMALL_SIDE / Math.max(w, h));
    if (k === 1) { if (!x.equals(y)) same = false; } else cut++;
    if (sw !== Math.max(1, Math.round(w * k)) || sh !== Math.max(1, Math.round(h * k))) over++;
  }
  ok(`${to}: the geometry or a picture that was small already is not the model's`, same);
  ok(`${to}: ${over} of ${cut} pictures are not cut to ${SMALL_SIDE}`, !over);
  // everything but the places of the pieces, the kind of the cut pictures and the mark is as in the model
  const rest = j => { const c = structuredClone(j); delete c.asset.extras; c.buffers[0].byteLength = 0; for (const p of pieces(c)) for (const o of p.owners) o.byteOffset = o.byteLength = 0; for (const im of c.images || []) delete im.mimeType; return JSON.stringify(c); };
  const ra = structuredClone(a.json); ok(`${to}: its description is not the model's`, rest(ra) === rest(b.json));
}
const extra = fs.existsSync(path.join(ROOT, 'models/small')) ? fs.readdirSync(path.join(ROOT, 'models/small')).filter(f => !models.includes('models/' + f)) : [];
ok(`models/small: ${extra.join(', ')} of no model — ${HOW}`, !extra.length);
// the pictures of the inventory: one of every gun and item, shot of the model as it is now, at the size the page shoots it
const SHOOT = 'node tools/pics.mjs', DIR = path.dirname(picFile('g0')), of = fs.existsSync(path.join(ROOT, DIR, 'made-of.json')) ? JSON.parse(read(DIR + '/made-of.json')) : {};
for (const [key, file] of Object.entries(PICS)) {
  if (!fs.existsSync(path.join(ROOT, picFile(key)))) { ok(`${file}: no picture for the phones — ${SHOOT}`, false); continue; }
  ok(`${picFile(key)} is of another ${file} — ${SHOOT}`, of[key] === createHash('sha1').update(read(file)).digest('hex'));
  ok(`${picFile(key)}: not the size of the page's own`, webpSize(read(picFile(key))).join() === (key[0] === 'g' ? '480,150' : '192,192'));
}
console.log(`small files: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
